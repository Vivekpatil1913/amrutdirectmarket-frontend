import { describe, expect, it, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import VendorRegistrationForm from './VendorRegistrationForm'
import { mockApi, renderSite, validAadhaar } from '../../test/utils'
import { BOOKING_FIELDS, custom } from '../../test/bookingForm'

const EVENT = { id: 7, title: 'Pune Bajar Peth' }
const CATEGORIES = [{ id: 3, name: 'Processed food' }, { id: 4, name: 'Textiles' }]
const slots = (general, ews = 2) => ({
  quotas: { general: { total: 5, available: general }, ews: { total: 2, available: ews } },
  available: general + ews,
  total: 7,
  state: general + ews ? 'open' : 'waitlist',
})

function setup({ slotState = slots(3), fields = BOOKING_FIELDS, api = {} } = {}) {
  const calls = mockApi({
    'POST /public/registrations': { reference_no: 'TBP-0007-ABC123', status: 'pending', available: 2 },
    ...api,
  })
  const onSubmitted = vi.fn()
  const onCancel = vi.fn()
  renderSite(
    <VendorRegistrationForm event={EVENT} slots={slotState} fields={fields} categories={CATEGORIES} onSubmitted={onSubmitted} onCancel={onCancel} />
  )
  return { calls, onSubmitted, onCancel, user: userEvent.setup() }
}

async function fillValid(user, { caste = 'open' } = {}) {
  await user.type(screen.getByLabelText(/^Name of individual/), 'Asha Patil')
  await user.type(screen.getByLabelText(/^Name of business/), 'Asha Gruh Udyog')
  await user.selectOptions(screen.getByLabelText(/^Nature of business/), 'artisan')
  await user.click(screen.getByRole('checkbox', { name: 'Processed food' }))
  await user.click(screen.getByRole('checkbox', { name: 'Textiles' }))
  await user.type(screen.getByLabelText(/^Aadhaar number/), await validAadhaar())
  await user.selectOptions(screen.getByLabelText(/^Caste category/), caste)
  await user.type(screen.getByLabelText(/^Mobile number/), '9876543210')
  await user.click(screen.getByLabelText(/information I have given is true/))
}

const submitted = calls => {
  const body = calls.find(c => c.path === '/public/registrations').body
  return { payload: JSON.parse(body.get('payload')), body }
}

describe('VendorRegistrationForm', () => {
  it('shows the mandatory fields, with Cancel and Submit', () => {
    const { onCancel } = setup()
    for (const label of [/^Name of individual/, /^Name of business/, /^Nature of business/, /^Aadhaar number/, /^Caste category/]) {
      expect(screen.getByLabelText(label)).toBeInTheDocument()
    }
    expect(screen.getByRole('group', { name: /Product category/ })).toBeInTheDocument()
    expect(screen.queryByLabelText(/^Email/)).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Submit' })).toBeInTheDocument()
    screen.getByRole('button', { name: 'Cancel' }).click()
    expect(onCancel).toHaveBeenCalled()
  })

  it('shows field errors and sends nothing when the form is invalid', async () => {
    const { calls, user } = setup()
    await user.click(screen.getByRole('button', { name: 'Submit' }))
    expect(screen.getByText('Name is required.')).toBeInTheDocument()
    expect(screen.getByText('Choose at least one product category.')).toBeInTheDocument()
    expect(screen.getByText('Enter a valid 12-digit Aadhaar number (digits only).')).toBeInTheDocument()
    expect(screen.getByText('Choose a caste category.')).toBeInTheDocument()
    expect(screen.getByLabelText(/^Name of individual/)).toHaveFocus()
    expect(calls).toHaveLength(0)
  })

  it('accepts digits only for Aadhaar, masks it and shows only its last four digits', async () => {
    const { user } = setup()
    const input = screen.getByLabelText(/^Aadhaar number/)
    expect(input).toHaveAttribute('type', 'password')
    expect(input).toHaveAttribute('inputmode', 'numeric')
    const a = await validAadhaar()
    await user.type(input, `${a.slice(0, 4)}ab-${a.slice(4)}`)
    expect(input).toHaveValue(a)
    expect(screen.getByText(new RegExp(`XXXX XXXX ${a.slice(-4)}`))).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Show' }))
    expect(input).toHaveAttribute('type', 'text')

    // A formatted number pasted in one go keeps all twelve digits.
    await user.clear(input)
    await user.click(input)
    await user.paste(`${a.slice(0, 4)} ${a.slice(4, 8)} ${a.slice(8)}`)
    expect(input).toHaveValue(a)
  })

  it('submits the booking as multipart and shows the reference', async () => {
    const { calls, user, onSubmitted } = setup()
    await fillValid(user)
    await user.click(screen.getByRole('button', { name: 'Submit' }))
    expect(await screen.findByTestId('reference')).toHaveTextContent('TBP-0007-ABC123')
    const { payload } = submitted(calls)
    expect(payload).toMatchObject({
      event_id: 7, name: 'Asha Patil', nature_of_business: 'artisan', product_categories: [3, 4], caste_category: 'open',
      phone: '9876543210', consent: true, language: 'en',
    })
    expect(payload.aadhaar).toMatch(/^\d{12}$/)
    expect(payload).not.toHaveProperty('caste_name')
    expect(onSubmitted).toHaveBeenCalled()
  })

  it('asks EWS / reserved categories for the caste name and certificate, and uploads it', async () => {
    const { calls } = setup()
    // Lets a file the input's accept list would filter out reach the form's own check.
    const user = userEvent.setup({ applyAccept: false })
    expect(screen.queryByLabelText(/^Caste certificate/)).not.toBeInTheDocument()
    await fillValid(user, { caste: 'sc' })
    await user.click(screen.getByRole('button', { name: 'Submit' }))
    expect(screen.getByText('Enter the caste name.')).toBeInTheDocument()
    expect(screen.getByText('Upload the caste certificate.')).toBeInTheDocument()

    await user.type(screen.getByLabelText(/^Caste name/), 'Mahar')
    const bad = new File(['MZ'], 'virus.exe', { type: 'application/x-msdownload' })
    await user.upload(screen.getByLabelText(/^Caste certificate/), bad)
    await user.click(screen.getByRole('button', { name: 'Submit' }))
    expect(screen.getByText('Only PDF, JPG or PNG files.')).toBeInTheDocument()

    const pdf = new File(['%PDF-1.4'], 'certificate.pdf', { type: 'application/pdf' })
    await user.upload(screen.getByLabelText(/^Caste certificate/), pdf)
    expect(screen.getByText('certificate.pdf')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Submit' }))
    await screen.findByTestId('reference')
    const { payload, body } = submitted(calls)
    expect(payload).toMatchObject({ caste_category: 'sc', caste_name: 'Mahar' })
    expect(body.get('caste_certificate').name).toBe('certificate.pdf')
  })

  it('offers the waitlist when no stall is free and reports the waitlisted result', async () => {
    const { user } = setup({
      slotState: slots(0, 0),
      api: { 'POST /public/registrations': { reference_no: 'TBP-0007-FFF000', status: 'waitlisted', available: 0 } },
    })
    await fillValid(user)
    await user.click(screen.getByRole('button', { name: 'Submit for the waitlist' }))
    expect(await screen.findByText('You are on the waitlist')).toBeInTheDocument()
  })

  it('renders form-builder questions of every type and enforces required ones', async () => {
    const opts = [{ value: 'small', label_mr: 'लहान', label_en: 'Small' }, { value: 'large', label_mr: 'मोठा', label_en: 'Large' }]
    const fields = [
      ...BOOKING_FIELDS,
      custom('stall_size', 'radio', { label_en: 'Stall size', options: opts }),
      custom('pan', 'pan', { label_en: 'PAN number' }),
      custom('site', 'url', { label_en: 'Website', required: false }),
      custom('notes', 'textarea', { label_en: 'Notes', required: false }),
      custom('when', 'date', { label_en: 'Start date' }),
    ]
    const { calls, user } = setup({ fields })
    expect(screen.getByLabelText(/^Start date/)).toHaveAttribute('type', 'date')
    expect(screen.getByLabelText(/^Website/)).toHaveAttribute('type', 'url')
    await fillValid(user)
    await user.click(screen.getByRole('button', { name: 'Submit' }))
    expect(screen.getAllByText('This field is required.')).toHaveLength(3)
    await user.click(screen.getByRole('radio', { name: 'Large' }))
    await user.type(screen.getByLabelText(/^PAN number/), 'abc')
    await user.type(screen.getByLabelText(/^Start date/), '2026-12-01')
    await user.click(screen.getByRole('button', { name: 'Submit' }))
    expect(screen.getByText('Enter a valid PAN (e.g. ABCDE1234F).')).toBeInTheDocument()
    await user.clear(screen.getByLabelText(/^PAN number/))
    await user.type(screen.getByLabelText(/^PAN number/), 'ABCDE1234F')
    await user.click(screen.getByRole('button', { name: 'Submit' }))
    await screen.findByTestId('reference')
    expect(submitted(calls).payload.extra).toEqual({ stall_size: 'large', pan: 'ABCDE1234F', site: '', notes: '', when: '2026-12-01' })
  })

  it('shows a duplicate Aadhaar from the server against the field', async () => {
    const { user } = setup({
      api: { 'POST /public/registrations': { status: 409, error: { code: 'CONFLICT', details: [{ field: 'aadhaar', message: 'dup' }] } } },
    })
    await fillValid(user)
    await user.click(screen.getByRole('button', { name: 'Submit' }))
    await waitFor(() => expect(screen.getByText(/already exists for this exhibition/)).toBeInTheDocument())
  })
})
