import { describe, expect, it } from 'vitest'
import { ewsEligible, isValidAadhaar, isValidPhone, maskAadhaar, normalizeUdyam, UDYAM_RE, validateVendor, verhoeffValid } from './vendorRules'
import { validAadhaar } from '../test/utils'

const base = async () => ({
  name: 'Asha Patil', business_name: 'Asha Gruh Udyog', nature_of_business: 'Pickles', category_id: '3',
  aadhaar: await validAadhaar(), udyam_number: 'udyam-mh-26-0012345', caste_category: 'open', quota_type: 'general',
  phone: '98765 43210', email: '', consent: true, extra: {},
})

describe('vendor registration rules', () => {
  it('validates Aadhaar with the Verhoeff checksum and masks it', async () => {
    const a = await validAadhaar()
    expect(verhoeffValid(a)).toBe(true)
    expect(isValidAadhaar(`${a.slice(0, 4)} ${a.slice(4, 8)} ${a.slice(8)}`)).toBe(true)
    expect(isValidAadhaar(`${a.slice(0, 11)}${(Number(a[11]) + 1) % 10}`)).toBe(false)
    expect(isValidAadhaar(await validAadhaar('13456789012'))).toBe(false) // never starts with 1
    expect(maskAadhaar(a)).toBe(`XXXX XXXX ${a.slice(-4)}`)
    expect(maskAadhaar('1234')).toBe('')
  })

  it('checks Udyam numbers, phones and EWS eligibility', () => {
    expect(UDYAM_RE.test(normalizeUdyam(' udyam-mh-26-0012345 '))).toBe(true)
    expect(UDYAM_RE.test(normalizeUdyam('UDYAM-MH-26-12345'))).toBe(false)
    expect(isValidPhone('+91 98765-43210')).toBe(true)
    expect(isValidPhone('5876543210')).toBe(false)
    expect(ewsEligible('sc')).toBe(true)
    expect(ewsEligible('open')).toBe(false)
  })

  it('requires an OTP-verified phone and an eligible category for EWS', async () => {
    const form = await base()
    expect(validateVendor(form, [], { otpVerified: true })).toEqual({})
    expect(validateVendor(form, [], { otpVerified: false })).toEqual({ phone: 'otp_required' })
    expect(validateVendor({ ...form, quota_type: 'ews' }, [], { otpVerified: true })).toEqual({ quota_type: 'ews_ineligible' })
    expect(validateVendor({ ...form, quota_type: 'ews', caste_category: 'st' }, [], { otpVerified: true })).toEqual({})
  })

  it('reports every invalid fixed field and required custom questions', async () => {
    const errs = validateVendor(
      { ...(await base()), name: 'A', aadhaar: '123', udyam_number: 'x', category_id: '', consent: false, email: 'bad' },
      [{ key: 'stall_size', type: 'select', required: true }, { key: 'agree', type: 'checkbox', required: true }, { key: 'note', type: 'text' }],
      { otpVerified: true }
    )
    expect(Object.keys(errs).sort()).toEqual(['aadhaar', 'category_id', 'consent', 'email', 'extra.agree', 'extra.stall_size', 'name', 'udyam_number'])
  })
})
