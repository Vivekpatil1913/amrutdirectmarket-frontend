import { call } from './site.js'

// Thet Bajar Peth public API: events, live stall availability, OTP and the
// stall registration form.

export const fetchThetBajar = signal => call('/public/thet-bajar', { signal })
export const fetchEvent = (id, signal) => call(`/public/events/${id}`, { signal })
export const fetchSlots = (id, signal) => call(`/public/events/${id}/slots`, { signal, cache: 'no-store' })
export const fetchRegistrationForm = signal => call('/public/forms/vendor_registration', { signal })

const post = (path, payload) => call(path, { method: 'POST', body: JSON.stringify(payload) })
export const sendOtp = phone => post('/public/otp/send', { phone })
export const verifyOtp = payload => post('/public/otp/verify', payload)
export const submitRegistration = payload => post('/public/registrations', payload)
