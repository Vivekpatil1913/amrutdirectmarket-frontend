import { describe, expect, it } from 'vitest'
import {
  bookingPayload, ewsEligible, isValidAadhaar, isValidPhone, maskAadhaar, normalizeUdyam, UDYAM_RE, validateBooking, verhoeffValid, visibleFields,
} from './vendorRules'
import { validAadhaar } from '../test/utils'
import { BOOKING_FIELDS, custom } from '../test/bookingForm'

const base = async () => ({
  name: 'Asha Patil', business_name: 'Asha Gruh Udyog', nature_of_business: 'artisan', product_categories: ['3'],
  aadhaar: await validAadhaar(), caste_category: 'open', phone: '98765 43210', consent: true,
})
const pdf = (size = 1000) => ({ name: 'c.pdf', type: 'application/pdf', size })

describe('stall booking rules', () => {
  it('validates Aadhaar with the Verhoeff checksum, digits only, and masks it', async () => {
    const a = await validAadhaar()
    expect(verhoeffValid(a)).toBe(true)
    expect(isValidAadhaar(`${a.slice(0, 4)} ${a.slice(4, 8)} ${a.slice(8)}`)).toBe(true)
    expect(isValidAadhaar(`${a.slice(0, 11)}${(Number(a[11]) + 1) % 10}`)).toBe(false)
    expect(isValidAadhaar(`${a.slice(0, 11)}x`)).toBe(false)
    expect(isValidAadhaar(await validAadhaar('13456789012'))).toBe(false) // never starts with 1
    expect(maskAadhaar(a)).toBe(`XXXX XXXX ${a.slice(-4)}`)
    expect(maskAadhaar('1234')).toBe('')
  })

  it('checks Udyam numbers, phones and EWS eligibility', () => {
    expect(UDYAM_RE.test(normalizeUdyam(' udyam-mh-26-0012345 '))).toBe(true)
    expect(isValidPhone('+91 98765-43210')).toBe(true)
    expect(isValidPhone('5876543210')).toBe(false)
    expect(ewsEligible('sc')).toBe(true)
    expect(ewsEligible('open')).toBe(false)
  })

  it('requires the core fields and the declaration', () => {
    expect(validateBooking(BOOKING_FIELDS, { product_categories: [] }, {})).toEqual({
      name: 'name', business_name: 'business_name', nature_of_business: 'nature_of_business',
      product_categories: 'product_categories', aadhaar: 'aadhaar', caste_category: 'caste_category', phone: 'phone', consent: 'consent',
    })
  })

  it('asks reserved categories for the caste name and a valid certificate', async () => {
    const v = { ...(await base()), caste_category: 'sc' }
    expect(visibleFields(BOOKING_FIELDS, await base()).map(f => f.key)).not.toContain('caste_certificate')
    expect(visibleFields(BOOKING_FIELDS, v).map(f => f.key)).toContain('caste_certificate')
    expect(validateBooking(BOOKING_FIELDS, v, {})).toEqual({ caste_name: 'caste_name', caste_certificate: 'caste_certificate' })
    expect(validateBooking(BOOKING_FIELDS, { ...v, caste_name: 'Mahar' }, { caste_certificate: { name: 'x.exe', type: 'application/x-msdownload', size: 9 } }))
      .toEqual({ caste_certificate: 'fileType' })
    expect(validateBooking(BOOKING_FIELDS, { ...v, caste_name: 'Mahar' }, { caste_certificate: pdf(6 * 1024 * 1024) }, { maxMb: 5 }))
      .toEqual({ caste_certificate: 'fileSize' })
    expect(validateBooking(BOOKING_FIELDS, { ...v, caste_name: 'Mahar' }, { caste_certificate: pdf() })).toEqual({})
  })

  it('validates every custom field type and reports it as extra.<key>', async () => {
    const opts = [{ value: 'a', label_mr: 'a' }]
    const fields = [
      ...BOOKING_FIELDS, custom('q_email', 'email'), custom('q_pan', 'pan'), custom('q_url', 'url'), custom('q_pw', 'password'),
      custom('q_radio', 'radio', { options: opts }), custom('q_checks', 'checkbox', { options: opts }), custom('q_tick', 'checkbox'),
      custom('q_file', 'file'), custom('q_opt', 'number', { required: false }),
    ]
    const v = { ...(await base()), q_email: 'x', q_pan: 'abc', q_url: 'ftp://x', q_pw: 'short', q_radio: 'z', q_checks: [], q_tick: false, q_opt: 'n' }
    expect(validateBooking(fields, v, {})).toEqual({
      'extra.q_email': 'email', 'extra.q_pan': 'pan', 'extra.q_url': 'url', 'extra.q_pw': 'password', 'extra.q_radio': 'option',
      'extra.q_checks': 'required', 'extra.q_tick': 'required', 'extra.q_file': 'required', 'extra.q_opt': 'number',
    })
  })

  it('builds the API payload: system fields on top, answers under extra, no hidden fields', async () => {
    const fields = [...BOOKING_FIELDS, custom('stall_size', 'select', { options: [{ value: 'small', label_mr: 'लहान' }] })]
    const v = { ...(await base()), aadhaar: '2345 6789 0124', caste_name: 'ignored for open', stall_size: 'small', email: 'not shown' }
    const p = bookingPayload(fields, v, { eventId: 7, lang: 'en' })
    expect(p).toMatchObject({
      event_id: 7, name: 'Asha Patil', nature_of_business: 'artisan', product_categories: [3], aadhaar: '234567890124',
      caste_category: 'open', phone: '9876543210', consent: true, language: 'en', extra: { stall_size: 'small' },
    })
    expect(p).not.toHaveProperty('caste_name')
    expect(p).not.toHaveProperty('email')
  })
})
