// Stall booking rules. The form is built from the form-builder definition;
// the server applies the same rules (backend
// src/modules/registrations/registrations.schema.js, forms/forms.service.js).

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
  const s = String(v ?? '')
  const d = digitsOnly(s)
  return /^[\d\s]*$/.test(s) && /^[2-9]\d{11}$/.test(d) && verhoeffValid(d)
}

// Shown instead of the number once entered: only the last four digits.
export const maskAadhaar = v => {
  const d = digitsOnly(v)
  return d.length === 12 ? `XXXX XXXX ${d.slice(-4)}` : ''
}

export const UDYAM_RE = /^UDYAM-[A-Z]{2}-\d{2}-\d{7}$/
export const normalizeUdyam = v => String(v ?? '').trim().toUpperCase().replace(/\s+/g, '')
export const PAN_RE = /^[A-Z]{5}[0-9]{4}[A-Z]$/

export const normalizePhone = v => String(v ?? '').replace(/[\s-]/g, '').replace(/^\+91/, '')
export const isValidPhone = v => /^[6-9]\d{9}$/.test(normalizePhone(v))
const isEmail = v => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(v).trim())
const isHttpUrl = v => {
  try {
    return ['http:', 'https:'].includes(new URL(v).protocol)
  } catch {
    return false
  }
}

export const CASTE_CATEGORIES = ['open', 'ews', 'obc', 'sc', 'st', 'vjnt', 'sbc']
export const EWS_ELIGIBLE = ['ews', 'obc', 'sc', 'st', 'vjnt', 'sbc']
// EWS / reserved categories give their caste name and certificate.
export const ewsEligible = caste => EWS_ELIGIBLE.includes(caste)

export const FILE_TYPES = ['application/pdf', 'image/jpeg', 'image/png']
export const FILE_ACCEPT = '.pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png'

// Whether a field is mandatory for these answers. The caste name and
// certificate are mandatory for EWS / reserved categories only.
export function isRequired(field, values) {
  if (field.key === 'caste_name' || field.key === 'caste_certificate') return ewsEligible(values.caste_category)
  return Boolean(field.required)
}

// Fields shown for these answers: enabled ones, and the caste details only
// once a category that needs them is chosen.
export const visibleFields = (fields, values) =>
  fields.filter(f => f.enabled !== false && !((f.key === 'caste_name' || f.key === 'caste_certificate') && !ewsEligible(values.caste_category)))

const blank = v => v === undefined || v === null || (Array.isArray(v) ? v.length === 0 : String(v).trim() === '')

// One answer's error key, or null. Keys are looked up in the active
// language's error messages (t.tbp.book.errors).
function fieldError(f, value, file, values, maxMb) {
  if (f.type === 'file') {
    if (!file) return isRequired(f, values) ? (f.system ? f.key : 'required') : null
    if (!FILE_TYPES.includes(file.type)) return 'fileType'
    if (file.size > maxMb * 1024 * 1024) return 'fileSize'
    return null
  }
  if (f.type === 'checkbox' && !f.options?.length && f.key !== 'product_categories') {
    return isRequired(f, values) && value !== true ? 'required' : null
  }
  if (blank(value)) return isRequired(f, values) ? (f.system ? f.key : 'required') : null
  const v = String(value).trim()
  switch (f.key) {
    case 'name':
    case 'business_name':
    case 'caste_name':
      return v.length < 2 ? f.key : null
    case 'aadhaar':
      return isValidAadhaar(value) ? null : 'aadhaar'
    case 'udyam_number':
      return UDYAM_RE.test(normalizeUdyam(value)) ? null : 'udyam_number'
    default:
  }
  switch (f.type) {
    case 'email':
      return isEmail(v) ? null : 'email'
    case 'phone':
      return isValidPhone(v) ? null : 'phone'
    case 'pan':
      return PAN_RE.test(v.toUpperCase()) ? null : 'pan'
    case 'number':
      return /^-?\d+(\.\d+)?$/.test(v) ? null : 'number'
    case 'date':
      return /^\d{4}-\d{2}-\d{2}$/.test(v) ? null : 'date'
    case 'url':
      return isHttpUrl(v) ? null : 'url'
    case 'password':
      return v.length >= 8 ? null : 'password'
    case 'select':
    case 'radio':
      return f.options?.length && !f.options.some(o => o.value === v) ? 'option' : null
    default:
      return null
  }
}

// Returns { key: errorKey } for the visible fields (custom ones as
// `extra.<key>`, as the server reports them) plus the declaration.
export function validateBooking(fields, values, files, { maxMb = 5 } = {}) {
  const e = {}
  for (const f of visibleFields(fields, values)) {
    const err = fieldError(f, values[f.key], files[f.key], values, maxMb)
    if (err) e[f.system ? f.key : `extra.${f.key}`] = err
  }
  if (!values.consent) e.consent = 'consent'
  return e
}

// The JSON payload for the API: system fields at the top level, custom
// answers under `extra`; files travel separately.
export function bookingPayload(fields, values, { eventId, lang }) {
  const payload = { event_id: eventId, extra: {}, consent: values.consent === true, language: lang, website: values.website ?? '' }
  for (const f of visibleFields(fields, values)) {
    if (f.type === 'file') continue
    let v = values[f.key]
    if (f.key === 'aadhaar') v = digitsOnly(v)
    else if (f.key === 'udyam_number') v = normalizeUdyam(v)
    else if (f.type === 'phone') v = normalizePhone(v)
    else if (f.key === 'product_categories') v = (v ?? []).map(Number)
    else if (typeof v === 'string') v = v.trim()
    if (f.system) payload[f.key] = v ?? ''
    else payload.extra[f.key] = v ?? (f.type === 'checkbox' ? (f.options?.length ? [] : false) : '')
  }
  return payload
}
