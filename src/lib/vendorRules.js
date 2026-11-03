// Stall registration rules. The server applies the same rules
// (backend src/modules/registrations/registrations.schema.js, lib/identity.js).

const D = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 2, 3, 4, 0, 6, 7, 8, 9, 5],
  [2, 3, 4, 0, 1, 7, 8, 9, 5, 6],
  [3, 4, 0, 1, 2, 8, 9, 5, 6, 7],
  [4, 0, 1, 2, 3, 9, 5, 6, 7, 8],
  [5, 9, 8, 7, 6, 0, 4, 3, 2, 1],
  [6, 5, 9, 8, 7, 1, 0, 4, 3, 2],
  [7, 6, 5, 9, 8, 2, 1, 0, 4, 3],
  [8, 7, 6, 5, 9, 3, 2, 1, 0, 4],
  [9, 8, 7, 6, 5, 4, 3, 2, 1, 0],
]
const P = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 5, 7, 6, 2, 8, 3, 0, 9, 4],
  [5, 8, 0, 3, 7, 9, 6, 1, 4, 2],
  [8, 9, 1, 6, 0, 4, 3, 5, 2, 7],
  [9, 4, 5, 3, 1, 2, 6, 8, 7, 0],
  [4, 2, 8, 6, 5, 7, 3, 9, 0, 1],
  [2, 7, 9, 3, 8, 0, 6, 4, 1, 5],
  [7, 0, 4, 6, 9, 1, 3, 2, 5, 8],
]

export function verhoeffValid(digits) {
  let c = 0
  const rev = String(digits).split('').reverse()
  for (let i = 0; i < rev.length; i += 1) c = D[c][P[i % 8][Number(rev[i])]]
  return c === 0
}

export const digitsOnly = v => String(v ?? '').replace(/\D/g, '')

export const isValidAadhaar = v => {
  const d = digitsOnly(v)
  return /^[2-9]\d{11}$/.test(d) && verhoeffValid(d)
}

// Shown instead of the number once entered: only the last four digits.
export const maskAadhaar = v => {
  const d = digitsOnly(v)
  return d.length === 12 ? `XXXX XXXX ${d.slice(-4)}` : ''
}

export const UDYAM_RE = /^UDYAM-[A-Z]{2}-\d{2}-\d{7}$/
export const normalizeUdyam = v => String(v ?? '').trim().toUpperCase().replace(/\s+/g, '')

export const normalizePhone = v => String(v ?? '').replace(/[\s-]/g, '').replace(/^\+91/, '')
export const isValidPhone = v => /^[6-9]\d{9}$/.test(normalizePhone(v))

export const CASTE_CATEGORIES = ['open', 'ews', 'obc', 'sc', 'st', 'vjnt', 'sbc']
export const EWS_ELIGIBLE = ['ews', 'obc', 'sc', 'st', 'vjnt', 'sbc']
export const ewsEligible = caste => EWS_ELIGIBLE.includes(caste)

// Returns { field: errorKey } for the fixed fields plus `extra.<key>` for the
// form-builder questions. Messages come from the active language.
export function validateVendor(form, customFields = [], { otpVerified }) {
  const e = {}
  if (form.name.trim().length < 2) e.name = 'name'
  if (form.business_name.trim().length < 2) e.business_name = 'business_name'
  if (form.nature_of_business.trim().length < 3) e.nature_of_business = 'nature_of_business'
  if (!form.category_id) e.category_id = 'category_id'
  if (!isValidAadhaar(form.aadhaar)) e.aadhaar = 'aadhaar'
  if (!UDYAM_RE.test(normalizeUdyam(form.udyam_number))) e.udyam_number = 'udyam_number'
  if (!form.caste_category) e.caste_category = 'caste_category'
  if (!['general', 'ews'].includes(form.quota_type)) e.quota_type = 'quota_type'
  else if (form.quota_type === 'ews' && !ewsEligible(form.caste_category)) e.quota_type = 'ews_ineligible'
  if (!isValidPhone(form.phone)) e.phone = 'phone'
  else if (!otpVerified) e.phone = 'otp_required'
  if (form.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) e.email = 'email'
  if (!form.consent) e.consent = 'consent'
  for (const f of customFields) {
    const v = form.extra?.[f.key]
    if (!f.required) continue
    const empty = f.type === 'checkbox' ? v !== true : v === undefined || v === null || String(v).trim() === ''
    if (empty) e[`extra.${f.key}`] = 'required'
  }
  return e
}
