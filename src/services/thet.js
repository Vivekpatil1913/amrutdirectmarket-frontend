import { call } from './site.js'

// Bajar Peth public API: events, live stall availability, the stall booking
// form and the visitor counter.

export const fetchThetBajar = signal => call('/public/thet-bajar', { signal })
export const fetchEvent = (id, signal) => call(`/public/events/${id}`, { signal })
export const fetchSlots = (id, signal) => call(`/public/events/${id}/slots`, { signal, cache: 'no-store' })
export const fetchRegistrationForm = signal => call('/public/forms/vendor_registration', { signal })

// A booking is multipart: the answers as a JSON `payload` and one file per
// file field, named by the field's key.
export function submitRegistration(payload, files = {}) {
  const body = new FormData()
  body.append('payload', JSON.stringify(payload))
  for (const [key, file] of Object.entries(files)) if (file) body.append(key, file, file.name)
  return call('/public/registrations', { method: 'POST', body })
}

export const countVisit = () => call('/public/visits', { method: 'POST' })
