import { describe, expect, it, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import VendorRegistrationForm from './VendorRegistrationForm'
import { mockApi, renderSite, validAadhaar } from '../../test/utils'

const EVENT = { id: 7, title: 'Pune Thet Bajar Peth' }
const CATEGORIES = [{ id: 3, name: 'Processed food' }, { id: 4, name: 'Textiles' }]
const slots = (general, ews = 2) => ({
  quotas: { general: { total: 5, available: general }, ews: { total: 2, available: ews } },
  available: general + ews,
  total: 7,
  state: general + ews ? 'open' : 'waitlist',
})

function setup({ slotState = slots(3), fields = [], api = {} } = {}) {
  const calls = mockApi({
    'POST /public/otp/send': { request_id: '11111111-1111-4111-8111-111111111111', dev_code: '123456' },
    'POST /public/otp/verify': body => (body.code === '123456' ? { otp_token: body.request_id } : { status: 422, error: { details: [{ field: 'code', message: 'Incorrect code' }] } }),
    'POST /public/registrations': { reference_no: 'TBP-0007-ABC123', status: 'pending', available: 2 },
    ...api,
  })
  const onSubmitted = vi.fn()
  renderSite(<VendorRegistrationForm event={EVENT} slots={slotState} categories={CATEGORIES} customFields={fields} onSubmitted={onSubmitted} />)
  return { calls, onSubmitted, user: userEvent.setup() }
}

async function fillValid(user) {
  await user.type(screen.getByLabelText(/^Full name/), 'Asha Patil')
  await user.type(screen.getByLabelText(/^Business name/), 'Asha Gruh Udyog')
  await user.type(screen.getByLabelText(/^Nature of business/), 'Homemade pickles')
  await user.selectOptions(screen.getByLabelText(/^Product category/), '3')
  await user.type(screen.getByLabelText(/^Aadhaar number/), await validAadhaar())
  await user.type(screen.getByLabelText(/^Udyam Registration Number/), 'UDYAM-MH-26-0012345')
  await user.selectOptions(screen.getByLabelText(/^Caste category/), 'open')
  await user.type(screen.getByLabelText(/^Mobile number/), '9876543210')
  await user.click(screen.getByLabelText(/information I have given is true/))
}

async function verifyPhone(user, code = '123456') {
  await user.click(screen.getByRole('button', { name: 'Send OTP' }))
  await user.type(await screen.findByLabelText(/^OTP code/), code)
  await user.click(screen.getByRole('button', { name: 'Verify' }))
}

describe('VendorRegistrationForm', () => {
  it('shows field errors and sends nothing when the form is invalid', async () => {
    const { calls, user } = setup()
    await user.click(screen.getByRole('button', { name: 'Submit application' }))
    expect(screen.getByText('Name is required.')).toBeInTheDocument()
    expect(screen.getByText('Enter a valid 12-digit Aadhaar number.')).toBeInTheDocument()
    expect(screen.getByText(/valid Udyam Registration Number/)).toBeInTheDocument()
    expect(screen.getByText('Enter a valid 10-digit mobile number.')).toBeInTheDocument()
    expect(screen.getByLabelText(/^Full name/)).toHaveFocus()
    expect(calls).toHaveLength(0)
  })

  it('masks the Aadhaar number and shows only its last four digits', async () => {
    const { user } = setup()
    const input = screen.getByLabelText(/^Aadhaar number/)
    expect(input).toHaveAttribute('type', 'password')
    const a = await validAadhaar()
    await user.type(input, a)
    expect(screen.getByText(new RegExp(`XXXX XXXX ${a.slice(-4)}`))).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Show' }))
    expect(input).toHaveAttribute('type', 'text')
  })

  it('requires OTP verification before submitting', async () => {
    const { calls, user } = setup()
    await fillValid(user)
    await user.click(screen.getByRole('button', { name: 'Submit application' }))
    expect(screen.getByText('Verify your mobile number with the OTP.')).toBeInTheDocument()
    expect(calls).toHaveLength(0)
  })

  it('rejects a wrong OTP, then verifies, submits and shows the reference', async () => {
    const { calls, user, onSubmitted } = setup()
    await fillValid(user)
    await verifyPhone(user, '000000')
    expect(await screen.findByText('Incorrect code')).toBeInTheDocument()
    await user.clear(screen.getByLabelText(/^OTP code/))
    await user.type(screen.getByLabelText(/^OTP code/), '123456')
    await user.click(screen.getByRole('button', { name: 'Verify' }))
    expect(await screen.findByText('Mobile number verified')).toBeInTheDocument()
    expect(screen.getByLabelText(/^Mobile number/)).toHaveAttribute('readonly')

    await user.click(screen.getByRole('button', { name: 'Submit application' }))
    expect(await screen.findByTestId('reference')).toHaveTextContent('TBP-0007-ABC123')
    const submitted = calls.find(c => c.path === '/public/registrations').body
    expect(submitted).toMatchObject({
      event_id: 7, quota_type: 'general', category_id: 3, udyam_number: 'UDYAM-MH-26-0012345',
      phone: '9876543210', otp_token: '11111111-1111-4111-8111-111111111111', consent: true, language: 'en',
    })
    expect(submitted.aadhaar).toMatch(/^\d{12}$/)
    expect(onSubmitted).toHaveBeenCalled()
  })

  it('allows the EWS quota only for eligible categories', async () => {
    const { user } = setup()
    const ews = screen.getByRole('radio', { name: /EWS \/ Reserved/ })
    expect(ews).toBeDisabled()
    await user.selectOptions(screen.getByLabelText(/^Caste category/), 'sc')
    expect(ews).toBeEnabled()
    await user.click(ews)
    expect(ews).toBeChecked()
    await user.selectOptions(screen.getByLabelText(/^Caste category/), 'open')
    expect(screen.getByRole('radio', { name: /General/ })).toBeChecked()
  })

  it('offers the waitlist when the chosen quota is full and reports the waitlisted result', async () => {
    const { user } = setup({
      slotState: slots(0, 0),
      api: { 'POST /public/registrations': { reference_no: 'TBP-0007-FFF000', status: 'waitlisted', available: 0 } },
    })
    expect(screen.getAllByText('Waitlist / Full', { selector: '.tb-full' })).toHaveLength(2)
    await fillValid(user)
    await verifyPhone(user)
    await screen.findByText('Mobile number verified')
    await user.click(screen.getByRole('button', { name: 'Apply for the waitlist' }))
    expect(await screen.findByText('You are on the waitlist')).toBeInTheDocument()
  })

  it('renders form-builder questions and enforces required ones', async () => {
    const fields = [{ key: 'stall_size', label_mr: 'स्टॉल आकार', label_en: 'Stall size', type: 'select', required: true, options: [{ value: 'small', label_mr: 'लहान', label_en: 'Small' }] }]
    const { calls, user } = setup({ fields })
    await fillValid(user)
    await verifyPhone(user)
    await screen.findByText('Mobile number verified')
    await user.click(screen.getByRole('button', { name: 'Submit application' }))
    expect(screen.getByText('This field is required.')).toBeInTheDocument()
    await user.selectOptions(screen.getByLabelText(/^Stall size/), 'small')
    await user.click(screen.getByRole('button', { name: 'Submit application' }))
    await screen.findByTestId('reference')
    expect(calls.find(c => c.path === '/public/registrations').body.extra).toEqual({ stall_size: 'small' })
  })

  it('shows a duplicate Aadhaar from the server against the field', async () => {
    const { user } = setup({
      api: { 'POST /public/registrations': { status: 409, error: { code: 'CONFLICT', details: [{ field: 'aadhaar', message: 'dup' }] } } },
    })
    await fillValid(user)
    await verifyPhone(user)
    await screen.findByText('Mobile number verified')
    await user.click(screen.getByRole('button', { name: 'Submit application' }))
    await waitFor(() => expect(screen.getByText(/already exists for this exhibition/)).toBeInTheDocument())
  })
})
