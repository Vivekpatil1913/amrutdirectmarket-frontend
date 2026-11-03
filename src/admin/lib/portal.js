// Labels and badge tones for the Thet Bajar Peth portal.

export const REG_STATUS = {
  pending: { label: 'Pending review', tone: 'warn' },
  approved: { label: 'Approved', tone: 'ok' },
  waitlisted: { label: 'Waitlisted', tone: 'info' },
  rejected: { label: 'Rejected', tone: 'bad' },
  cancelled: { label: 'Cancelled', tone: 'neutral' },
}

export const SPONSOR_STATUS = {
  draft: { label: 'Draft', tone: 'neutral' },
  pending: { label: 'Awaiting approval', tone: 'warn' },
  approved: { label: 'Approved', tone: 'ok' },
  rejected: { label: 'Rejected', tone: 'bad' },
}

export const EVENT_STATUS = {
  draft: { label: 'Draft', tone: 'neutral' },
  published: { label: 'Published', tone: 'ok' },
  cancelled: { label: 'Cancelled', tone: 'bad' },
}

export const APPROVAL = {
  pending: { label: 'Awaiting approval', tone: 'warn' },
  approved: { label: 'Approved', tone: 'ok' },
  rejected: { label: 'Rejected', tone: 'bad' },
}

export const PHASE = {
  upcoming: { label: 'Upcoming', tone: 'info' },
  live: { label: 'Live', tone: 'ok' },
  completed: { label: 'Completed', tone: 'neutral' },
  cancelled: { label: 'Cancelled', tone: 'bad' },
}

export const QUOTA_LABEL = { general: 'General', ews: 'EWS / Reserved', sponsored: 'Sponsored' }
export const QUOTA_TYPES = ['general', 'ews', 'sponsored']

export const CASTE_LABEL = { open: 'Open', ews: 'EWS', obc: 'OBC', sc: 'SC', st: 'ST', vjnt: 'VJ/NT', sbc: 'SBC' }
export const EWS_ELIGIBLE = ['ews', 'obc', 'sc', 'st', 'vjnt', 'sbc']

export const TIER_LABEL = { title: 'Title sponsor', gold: 'Gold', silver: 'Silver', partner: 'Partner' }

// Form builder field types, in the order the type picker lists them.
export const FIELD_TYPE_LABEL = {
  text: 'Text input',
  email: 'Email',
  phone: 'Phone',
  number: 'Number',
  pan: 'PAN number',
  date: 'Date',
  textarea: 'Text area',
  select: 'Dropdown',
  radio: 'Radio buttons',
  checkbox: 'Checkbox',
  file: 'File upload',
  password: 'Password',
  url: 'Link',
}
// Types whose answers come from a list of options (checkbox: a group when it has options).
export const OPTION_TYPES = ['select', 'radio', 'checkbox']

export const eventTitle = e => e?.title_en || e?.title_mr || (e?.id ? `Event #${e.id}` : '')
export const districtName = d => d?.name_en || d?.name_mr || ''

// "12 Nov – 15 Nov 2026" from plain YYYY-MM-DD strings, never shifted a day.
export function dateRange(start, end) {
  if (!start) return '—'
  const f = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
  const s = new Date(`${start}T00:00:00Z`)
  return !end || end === start ? f.format(s) : f.formatRange(s, new Date(`${end}T00:00:00Z`))
}

// { general: {total, available}, … } → booked / total across quotas.
export function stallTotals(quotas = {}) {
  let total = 0
  let available = 0
  for (const q of Object.values(quotas)) {
    total += q.total
    available += q.available
  }
  return { total, available, booked: total - available }
}
