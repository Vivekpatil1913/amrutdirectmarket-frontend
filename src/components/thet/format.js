// Date and number helpers for the Thet Bajar Peth components.

const LOCALE = { mr: 'mr-IN', en: 'en-IN' }

// "12 – 15 Nov 2026"; a single day when start and end match. Dates arrive as
// plain YYYY-MM-DD strings and are formatted in UTC so they never shift a day.
export function fmtDateRange(start, end, lang) {
  if (!start) return ''
  const f = new Intl.DateTimeFormat(LOCALE[lang] || 'en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
  const s = new Date(`${start}T00:00:00Z`)
  const e = new Date(`${(end || start)}T00:00:00Z`)
  return start === (end || start) ? f.format(s) : f.formatRange(s, e)
}

// Free public stalls (general + EWS) of an event's quotas.
export function publicAvailability(quotas = {}) {
  const g = quotas.general ?? { total: 0, available: 0 }
  const e = quotas.ews ?? { total: 0, available: 0 }
  return { available: g.available + e.available, total: g.total + e.total }
}
