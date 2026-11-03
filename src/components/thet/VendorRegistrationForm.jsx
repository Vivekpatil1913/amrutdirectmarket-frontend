import { useRef, useState } from 'react'
import Icon from '../ui/Icon'
import { useLanguage } from '../../i18n/LanguageContext'
import { sendOtp, submitRegistration, verifyOtp } from '../../services/thet'
import {
  CASTE_CATEGORIES, digitsOnly, ewsEligible, isValidPhone, maskAadhaar, normalizePhone, normalizeUdyam, validateVendor,
} from '../../lib/vendorRules'
import '../sections/RegistrationCTA.css'
import './thet.css'

const INITIAL = {
  name: '', business_name: '', nature_of_business: '', category_id: '', aadhaar: '', udyam_number: '',
  caste_category: '', quota_type: 'general', phone: '', email: '', consent: false, extra: {}, website: '',
}
const ORDER = ['name', 'business_name', 'nature_of_business', 'category_id', 'aadhaar', 'udyam_number', 'caste_category', 'quota_type', 'phone', 'email']

function Field({ id, label, required, optional, error, hint, children }) {
  return (
    <div className="field">
      <label className="field__label" htmlFor={id}>
        {label}
        {required ? <span className="field__req" aria-hidden="true"> *</span> : <span className="field__opt"> {optional}</span>}
      </label>
      {children}
      {error ? (
        <p className="field__error" id={`${id}-error`}>
          <Icon name="alert" size={14} />
          {error}
        </p>
      ) : hint ? (
        <p className="field__hint">{hint}</p>
      ) : null}
    </div>
  )
}

// Stall application: applicant and business details, Aadhaar (masked) and
// Udyam numbers, caste category, the stall quota, an OTP-verified mobile
// number and any questions added in the super admin form builder.
export default function VendorRegistrationForm({ event, slots, categories, customFields = [], onSubmitted }) {
  const { t, lang, num } = useLanguage()
  const ui = t.tbp.book
  const [form, setForm] = useState(INITIAL)
  const [errors, setErrors] = useState({})
  const [showAadhaar, setShowAadhaar] = useState(false)
  const [otp, setOtp] = useState({ requestId: null, code: '', token: null, phone: '', devCode: '', busy: false, error: '' })
  const [sending, setSending] = useState(false)
  const [failure, setFailure] = useState('')
  const [done, setDone] = useState(null)
  const formRef = useRef(null)

  const otpVerified = Boolean(otp.token) && otp.phone === normalizePhone(form.phone)
  const errText = key => (errors[key] ? ui.errors[errors[key]] ?? errors[key] : null)

  function set(key, value) {
    setForm(f => {
      const next = { ...f, [key]: value }
      // Picking a category that is not EWS-eligible moves the choice back to general.
      if (key === 'caste_category' && f.quota_type === 'ews' && !ewsEligible(value)) next.quota_type = 'general'
      return next
    })
    setErrors(e => (e[key] ? { ...e, [key]: null } : e))
  }
  const setExtra = (key, value) => {
    setForm(f => ({ ...f, extra: { ...f.extra, [key]: value } }))
    setErrors(e => ({ ...e, [`extra.${key}`]: null }))
  }

  const control = key => ({
    id: `vr-${key}`,
    name: key,
    'aria-invalid': errors[key] ? 'true' : undefined,
    'aria-describedby': errors[key] ? `vr-${key}-error` : undefined,
  })

  function failMessage(err) {
    if (err.status === 0) return ui.errors.network
    if (err.status === 429) return err.message || ui.errors.rate
    return null
  }

  async function requestOtp() {
    if (!isValidPhone(form.phone)) {
      setErrors(e => ({ ...e, phone: 'phone' }))
      return
    }
    setOtp(o => ({ ...o, busy: true, error: '' }))
    try {
      const res = await sendOtp(normalizePhone(form.phone))
      setOtp({ requestId: res.request_id, code: '', token: null, phone: '', devCode: res.dev_code || '', busy: false, error: '', sent: true })
    } catch (err) {
      setOtp(o => ({ ...o, busy: false, error: failMessage(err) || err.details?.[0]?.message || err.message }))
    }
  }

  async function confirmOtp() {
    if (!/^\d{6}$/.test(otp.code)) {
      setOtp(o => ({ ...o, error: ui.errors.code }))
      return
    }
    setOtp(o => ({ ...o, busy: true, error: '' }))
    try {
      const phone = normalizePhone(form.phone)
      const res = await verifyOtp({ request_id: otp.requestId, phone, code: otp.code })
      setOtp(o => ({ ...o, token: res.otp_token, phone, busy: false, error: '' }))
      setErrors(e => ({ ...e, phone: null }))
    } catch (err) {
      setOtp(o => ({ ...o, busy: false, error: failMessage(err) || err.details?.[0]?.message || err.message }))
    }
  }

  function focusFirst(errs) {
    const first = [...ORDER, ...customFields.map(f => `extra.${f.key}`), 'consent'].find(k => errs[k])
    if (first) formRef.current?.querySelector(`[name="${first}"]`)?.focus()
  }

  async function submit(ev) {
    ev.preventDefault()
    if (sending) return
    setFailure('')
    const errs = validateVendor(form, customFields, { otpVerified })
    if (Object.keys(errs).length) {
      setErrors(errs)
      focusFirst(errs)
      return
    }
    setSending(true)
    try {
      const res = await submitRegistration({
        event_id: event.id,
        quota_type: form.quota_type,
        name: form.name.trim(),
        business_name: form.business_name.trim(),
        nature_of_business: form.nature_of_business.trim(),
        category_id: Number(form.category_id),
        aadhaar: digitsOnly(form.aadhaar),
        udyam_number: normalizeUdyam(form.udyam_number),
        caste_category: form.caste_category,
        phone: otp.phone,
        otp_token: otp.token,
        email: form.email.trim(),
        extra: form.extra,
        consent: form.consent,
        language: lang,
        website: form.website,
      })
      setDone(res)
      onSubmitted?.()
    } catch (err) {
      const server = {}
      for (const d of err.details || []) {
        if (d.field === 'aadhaar' && err.status === 409) server.aadhaar = 'duplicate'
        else if (d.field === 'phone') server.phone = 'otp_required'
        else if (d.field) server[d.field] = d.message
      }
      // A used or expired token cannot be retried; ask for a fresh OTP.
      if (server.phone) setOtp({ requestId: null, code: '', token: null, phone: '', devCode: '', busy: false, error: '' })
      if (Object.keys(server).length) {
        setErrors(server)
        focusFirst(server)
      } else {
        setFailure(failMessage(err) || ui.errors.submit)
      }
    } finally {
      setSending(false)
    }
  }

  function reset() {
    setForm(INITIAL)
    setErrors({})
    setOtp({ requestId: null, code: '', token: null, phone: '', devCode: '', busy: false, error: '' })
    setDone(null)
  }

  if (done) {
    const waitlisted = done.status === 'waitlisted'
    return (
      <div className="register__done tb-done" role="status" tabIndex={-1}>
        <span className="register__done-icon">
          <Icon name={waitlisted ? 'clock' : 'checkCircle'} size={28} />
        </span>
        <h3>{waitlisted ? ui.doneWaitlist : ui.doneTitle}</h3>
        <p>{waitlisted ? ui.doneWaitText : ui.doneText}</p>
        <p className="tb-done__ref">
          {ui.reference}: <strong data-testid="reference">{done.reference_no}</strong>
        </p>
        <button type="button" className="btn btn--ghost" onClick={reset}>{ui.another}</button>
      </div>
    )
  }

  const quota = key => slots?.quotas?.[key] ?? { total: 0, available: 0 }
  const chosenFull = quota(form.quota_type).available === 0
  const label = f => (lang === 'en' && f.label_en) || f.label_mr

  return (
    <form className="register__form tb-form" ref={formRef} onSubmit={submit} noValidate aria-busy={sending}>
      {/* Honeypot: hidden from people, tempting to bots. */}
      <div className="sr-only" aria-hidden="true">
        <input tabIndex={-1} autoComplete="off" name="website" value={form.website} onChange={e => set('website', e.target.value)} />
      </div>

      <fieldset className="tb-fieldset">
        <legend>{ui.sections.applicant}</legend>
        <div className="register__fields">
          <Field id="vr-name" label={ui.labels.name} required error={errText('name')}>
            <input {...control('name')} className="input" autoComplete="name" maxLength={100} value={form.name} onChange={e => set('name', e.target.value)} />
          </Field>
          <Field id="vr-business_name" label={ui.labels.business_name} required error={errText('business_name')}>
            <input {...control('business_name')} className="input" autoComplete="organization" maxLength={150} value={form.business_name} onChange={e => set('business_name', e.target.value)} />
          </Field>
          <Field id="vr-nature_of_business" label={ui.labels.nature_of_business} required error={errText('nature_of_business')}>
            <input {...control('nature_of_business')} className="input" maxLength={200} value={form.nature_of_business} onChange={e => set('nature_of_business', e.target.value)} />
          </Field>
          <Field id="vr-category_id" label={ui.labels.category_id} required error={errText('category_id')}>
            <select {...control('category_id')} className="input" value={form.category_id} onChange={e => set('category_id', e.target.value)}>
              <option value="">{ui.choose}</option>
              {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </Field>
        </div>
      </fieldset>

      <fieldset className="tb-fieldset">
        <legend>{ui.sections.identity}</legend>
        <div className="register__fields">
          <Field id="vr-aadhaar" label={ui.labels.aadhaar} required error={errText('aadhaar')} hint={maskAadhaar(form.aadhaar) ? `${maskAadhaar(form.aadhaar)} · ${ui.hints.aadhaar}` : ui.hints.aadhaar}>
            <div className="tb-input-row">
              <input
                {...control('aadhaar')}
                className="input"
                type={showAadhaar ? 'text' : 'password'}
                inputMode="numeric"
                autoComplete="off"
                maxLength={14}
                value={form.aadhaar}
                onChange={e => set('aadhaar', e.target.value.replace(/[^\d\s]/g, ''))}
              />
              <button type="button" className="btn btn--ghost btn--sm" onClick={() => setShowAadhaar(s => !s)} aria-pressed={showAadhaar} aria-controls="vr-aadhaar">
                {showAadhaar ? ui.hide : ui.show}
              </button>
            </div>
          </Field>
          <Field id="vr-udyam_number" label={ui.labels.udyam_number} required error={errText('udyam_number')} hint={ui.hints.udyam}>
            <input {...control('udyam_number')} className="input tb-upper" autoComplete="off" maxLength={24} placeholder="UDYAM-MH-00-0000000" value={form.udyam_number} onChange={e => set('udyam_number', e.target.value)} />
          </Field>
          <Field id="vr-caste_category" label={ui.labels.caste_category} required error={errText('caste_category')}>
            <select {...control('caste_category')} className="input" value={form.caste_category} onChange={e => set('caste_category', e.target.value)}>
              <option value="">{ui.choose}</option>
              {CASTE_CATEGORIES.map(c => <option key={c} value={c}>{ui.castes[c]}</option>)}
            </select>
          </Field>
        </div>
      </fieldset>

      <fieldset className="tb-fieldset" aria-describedby={errors.quota_type ? 'vr-quota_type-error' : undefined}>
        <legend>{ui.sections.stall}</legend>
        <div className="tb-quota" role="radiogroup" aria-label={ui.labels.quota_type}>
          {['general', 'ews'].filter(k => quota(k).total > 0).map(k => {
            const disabled = k === 'ews' && !ewsEligible(form.caste_category)
            const q = quota(k)
            return (
              <label key={k} className={`tb-quota__opt${form.quota_type === k ? ' is-on' : ''}${disabled ? ' is-disabled' : ''}`}>
                <input type="radio" name="quota_type" value={k} checked={form.quota_type === k} disabled={disabled} onChange={() => set('quota_type', k)} />
                <span className="tb-quota__name">{ui[k]}</span>
                <span className={q.available ? 'tb-left' : 'tb-full'}>{q.available ? ui.of(num(q.available), num(q.total)) : ui.full}</span>
              </label>
            )
          })}
        </div>
        <p className="field__hint">{ui.ewsNote}</p>
        {errors.quota_type && (
          <p className="field__error" id="vr-quota_type-error"><Icon name="alert" size={14} />{errText('quota_type')}</p>
        )}
      </fieldset>

      <fieldset className="tb-fieldset">
        <legend>{ui.sections.contact}</legend>
        <div className="register__fields">
          <Field id="vr-phone" label={ui.labels.phone} required error={errText('phone')}>
            <div className="tb-input-row">
              <input
                {...control('phone')}
                className="input"
                type="tel"
                inputMode="numeric"
                autoComplete="tel-national"
                maxLength={14}
                value={form.phone}
                readOnly={otpVerified}
                onChange={e => set('phone', e.target.value)}
              />
              {otpVerified ? (
                <span className="tb-verified"><Icon name="checkCircle" size={16} /> {ui.verified}</span>
              ) : (
                <button type="button" className="btn btn--ghost btn--sm" onClick={requestOtp} disabled={otp.busy}>
                  {otp.requestId ? ui.resendOtp : ui.sendOtp}
                </button>
              )}
            </div>
          </Field>
          <Field id="vr-email" label={ui.labels.email} optional={ui.optional} error={errText('email')}>
            <input {...control('email')} className="input" type="email" autoComplete="email" maxLength={160} value={form.email} onChange={e => set('email', e.target.value)} />
          </Field>
          {otp.requestId && !otpVerified && (
            <Field id="vr-otp" label={ui.labels.otp} required error={otp.error || null} hint={otp.devCode ? ui.devCode(otp.devCode) : ui.otpSent}>
              <div className="tb-input-row">
                <input
                  id="vr-otp"
                  name="otp"
                  className="input"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  value={otp.code}
                  onChange={e => setOtp(o => ({ ...o, code: e.target.value.replace(/\D/g, ''), error: '' }))}
                />
                <button type="button" className="btn btn--primary btn--sm" onClick={confirmOtp} disabled={otp.busy}>{ui.verifyOtp}</button>
              </div>
            </Field>
          )}
          {!otp.requestId && otp.error && <p className="field__error"><Icon name="alert" size={14} />{otp.error}</p>}
        </div>
      </fieldset>

      {customFields.length > 0 && (
        <fieldset className="tb-fieldset">
          <legend>{ui.sections.more}</legend>
          <div className="register__fields">
            {customFields.map(f => {
              const key = `extra.${f.key}`
              const id = `vr-x-${f.key}`
              const common = { id, name: key, 'aria-invalid': errors[key] ? 'true' : undefined, 'aria-describedby': errors[key] ? `${id}-error` : undefined }
              const value = form.extra[f.key] ?? (f.type === 'checkbox' ? false : '')
              if (f.type === 'checkbox') {
                return (
                  <div key={f.key} className="register__wide">
                    <label className="check">
                      <input type="checkbox" {...common} checked={value} onChange={e => setExtra(f.key, e.target.checked)} />
                      <span>{label(f)}{f.required && <span className="field__req" aria-hidden="true"> *</span>}</span>
                    </label>
                    {errors[key] && <p className="field__error" id={`${id}-error`}><Icon name="alert" size={14} />{errText(key)}</p>}
                  </div>
                )
              }
              return (
                <Field key={f.key} id={id} label={label(f)} required={f.required} optional={ui.optional} error={errText(key)}>
                  {f.type === 'select' ? (
                    <select {...common} className="input" value={value} onChange={e => setExtra(f.key, e.target.value)}>
                      <option value="">{ui.choose}</option>
                      {f.options.map(o => <option key={o.value} value={o.value}>{label(o)}</option>)}
                    </select>
                  ) : f.type === 'textarea' ? (
                    <textarea {...common} className="input" rows={3} maxLength={f.max ?? 1000} value={value} onChange={e => setExtra(f.key, e.target.value)} />
                  ) : (
                    <input
                      {...common}
                      className="input"
                      type={f.type === 'number' ? 'number' : f.type === 'date' ? 'date' : 'text'}
                      maxLength={f.type === 'text' ? f.max ?? 200 : undefined}
                      value={value}
                      onChange={e => setExtra(f.key, e.target.value)}
                    />
                  )}
                </Field>
              )
            })}
          </div>
        </fieldset>
      )}

      <div className="register__wide">
        <label className="check">
          <input type="checkbox" {...control('consent')} checked={form.consent} onChange={e => set('consent', e.target.checked)} />
          <span>{ui.labels.consent}</span>
        </label>
        {errors.consent && <p className="field__error" id="vr-consent-error"><Icon name="alert" size={14} />{errText('consent')}</p>}
      </div>

      {failure && (
        <p className="register__notice register__notice--error" role="alert">
          <Icon name="alert" size={18} />
          {failure}
        </p>
      )}

      <button type="submit" className="btn btn--primary btn--lg register__submit" disabled={sending}>
        <Icon name={chosenFull ? 'clock' : 'send'} size={18} />
        {sending ? ui.sending : chosenFull ? ui.submitWaitlist : ui.submit}
      </button>
    </form>
  )
}
