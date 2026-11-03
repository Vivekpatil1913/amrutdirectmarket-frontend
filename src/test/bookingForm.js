// The stall booking form definition as GET /public/forms/vendor_registration
// returns it by default (backend forms.service.js normalizeFields).
const sys = (key, type, label_en, extra = {}) => ({
  key, type, label_mr: label_en, label_en, required: true, enabled: true, placeholder: '', options: [], system: true, locked: true, ...extra,
})

export const NATURES = [
  { value: 'artisan', label_mr: 'कारागीर', label_en: 'Artisan / handicrafts' },
  { value: 'food_processing', label_mr: 'अन्न प्रक्रिया', label_en: 'Food processing' },
]

export const BOOKING_FIELDS = [
  sys('name', 'text', 'Name of individual'),
  sys('business_name', 'text', 'Name of business'),
  sys('nature_of_business', 'select', 'Nature of business', { options: NATURES }),
  sys('product_categories', 'checkbox', 'Product category'),
  sys('aadhaar', 'number', 'Aadhaar number'),
  sys('caste_category', 'select', 'Caste category'),
  sys('caste_name', 'text', 'Caste name'),
  sys('caste_certificate', 'file', 'Caste certificate'),
  sys('phone', 'phone', 'Mobile number', { locked: false }),
  sys('email', 'email', 'Email', { locked: false, required: false, enabled: false }),
  sys('udyam_number', 'text', 'Udyam Registration Number', { locked: false, required: false, enabled: false }),
]

export const custom = (key, type, extra = {}) => ({
  key, type, label_mr: key, label_en: key, required: true, enabled: true, placeholder: '', options: [], system: false, locked: false, ...extra,
})
