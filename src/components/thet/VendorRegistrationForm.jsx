import { useRef, useState } from 'react'
import Icon from '../ui/Icon'
import { useLanguage } from '../../i18n/LanguageContext'
import { submitRegistration } from '../../services/thet'
import {
  bookingPayload, CASTE_CATEGORIES, digitsOnly, FILE_ACCEPT, isRequired, maskAadhaar, validateBooking, visibleFields,
} from '../../lib/vendorRules'
import '../sections/RegistrationCTA.css'
import './thet.css'

const INITIAL = { product_categories: [], consent: false, website: '' }
// Wide fields span both columns of the form grid.
const WIDE = new Set(['textarea', 'radio', 'checkbox', 'file'])

function Field({ id, label, required, optional, error, hint, children, wide, group }) {
  const Label = group ? 'legend' : 'label'
  const Wrap = group ? 'fieldset' : 'div'
  return (
    <Wrap className={`field${wide ? ' register__wide' : ''}${group ? ' tb-group' : ''}`} {...(group ? { 'aria-describedby': error ? `${id}-error` : undefined } : {})}>
      <Label className="field__label" {...(group ? { id: `${id}-label` } : { htmlFor: id })}>
        {label}
        {required ? <span className="field__req" aria-hidden="true"> *</span> : <span className="field__opt"> {optional}</span>}
      </Label>
      {children}
      {error ? (
        <p className="field__error" id={`${id}-error`}>
          <Icon name="alert" size={14} />
          {error}
        </p>
      ) : hint ? (
        <p className="field__hint">{hint}</p>
      ) : null}
    </Wrap>
  )
}

// The stall booking form, built from the form-builder definition: the core
// fields (name, business, nature of business, product categories, Aadhaar,
// caste category with caste name and certificate for EWS / reserved
// categories), the optional system fields the super admin enabled, and any
// custom questions, in the configured order.
export default function VendorRegistrationForm({ event, slots, fields, categories, maxMb = 5, onSubmitted, onCancel }) {
  const { t, lang } = useLanguage()
  const ui = t.tbp.book
  const [values, setValues] = useState(INITIAL)
  const [files, setFiles] = useState({})
  const [errors, setErrors] = useState({})
  const [showAadhaar, setShowAadhaar] = useState(false)
  const [sending, setSending] = useState(false)
  const [failure, setFailure] = useState('')
  const [done, setDone] = useState(null)
  const formRef = useRef(null)

  const label = f => (lang === 'en' && f.label_en) || f.label_mr
  const errKey = f => (f.system ? f.key : `extra.${f.key}`)
  const errText = key => {
    const e = errors[key]
    if (!e) return null
    const msg = ui.errors[e]
    return typeof msg === 'function' ? msg(maxMb) : msg ?? e
  }
  const clear = key => setErrors(e => (e[key] ? { ...e, [key]: null } : e))

  const set = (f, value) => {
    setValues(v => ({ ...v, [f.key]: value }))
    clear(errKey(f))
  }
  const setFile = (f, file) => {
    setFiles(fs => ({ ...fs, [f.key]: file ?? null }))
    clear(errKey(f))
  }

  function focusFirst(errs) {
    const first = [...visibleFields(fields, values).map(errKey), 'consent'].find(k => errs[k])
    if (first) formRef.current?.querySelector(`[name="${first}"]`)?.focus()
  }

  async function submit(ev) {
    ev.preventDefault()
    if (sending) return
    setFailure('')
    const errs = validateBooking(fields, values, files, { maxMb })
    if (Object.keys(errs).length) {
      setErrors(errs)
      focusFirst(errs)
      return
    }
    setSending(true)
    try {
      const shown = new Set(visibleFields(fields, values).map(f => f.key))
      const upload = Object.fromEntries(Object.entries(files).filter(([k, f]) => f && shown.has(k)))
      const res = await submitRegistration(bookingPayload(fields, values, { eventId: event.id, lang }), upload)
      setDone(res)
      onSubmitted?.(res)
    } catch (err) {
      const server = {}
      for (const d of err.details || []) {
        if (d.field === 'aadhaar' && err.status === 409) server.aadhaar = 'duplicate'
        else if (d.field) server[d.field] = d.message
      }
      if (Object.keys(server).length && !server.event_id) {
        setErrors(server)
        focusFirst(server)
      } else {
        setFailure(err.status === 0 ? ui.errors.network : err.status === 429 ? err.message || ui.errors.rate : server.event_id ? ui.closed : ui.errors.submit)
      }
    } finally {
      setSending(false)
    }
  }

  function reset() {
    setValues(INITIAL)
    setFiles({})
    setErrors({})
    setDone(null)
  }

  if (done) {
    const waitlisted = done.status === 'waitlisted'
    return (
      <div className="register__done tb-done" role="status">
        <span className="register__done-icon">
          <Icon name={waitlisted ? 'clock' : 'checkCircle'} size={28} />
        </span>
        <h3>{waitlisted ? ui.doneWaitlist : ui.doneTitle}</h3>
        <p>{waitlisted ? ui.doneWaitText : ui.doneText}</p>
        <p className="tb-done__ref">
          {ui.reference}: <strong data-testid="reference">{done.reference_no}</strong>
        </p>
        <div className="tb-form__actions">
          <button type="button" className="btn btn--ghost" onClick={reset}>{ui.another}</button>
          <button type="button" className="btn btn--primary" onClick={onCancel}>{ui.close}</button>
        </div>
      </div>
    )
  }

  const full = slots?.state === 'waitlist'

  function control(f) {
    const key = errKey(f)
    const id = `vr-${f.key}`
    const err = errText(key)
    const a11y = { id, name: key, 'aria-invalid': err ? 'true' : undefined, 'aria-describedby': err ? `${id}-error` : undefined }
    const value = values[f.key] ?? ''
    const props = { label: label(f), required: isRequired(f, values), optional: ui.optional, error: err, id }

    // Groups of options: checkboxes and radio buttons.
    const options =
      f.key === 'product_categories'
        ? categories.map(c => ({ value: String(c.id), label: c.name }))
        : (f.options ?? []).map(o => ({ value: o.value, label: label(o) }))
    if (f.key === 'product_categories' || (f.type === 'checkbox' && options.length) || f.type === 'radio') {
      const multi = f.type === 'checkbox'
      const chosen = multi ? (Array.isArray(value) ? value.map(String) : []) : String(value)
      return (
        <Field key={f.key} {...props} group wide hint={f.key === 'product_categories' ? ui.hints.product_categories : null}>
          <div className="tb-options" role={multi ? undefined : 'radiogroup'} aria-labelledby={`${id}-label`}>
            {options.map((o, i) => (
              <label key={o.value} className="tb-option">
                <input
                  type={multi ? 'checkbox' : 'radio'}
                  name={key}
                  value={o.value}
                  id={i === 0 ? id : undefined}
                  aria-invalid={a11y['aria-invalid']}
                  checked={multi ? chosen.includes(o.value) : chosen === o.value}
                  onChange={e =>
                    set(f, multi ? (e.target.checked ? [...chosen, o.value] : chosen.filter(x => x !== o.value)) : o.value)
                  }
                />
                <span>{o.label}</span>
              </label>
            ))}
          </div>
        </Field>
      )
    }

    if (f.type === 'checkbox') {
      return (
        <div key={f.key} className="register__wide">
          <label className="check">
            <input type="checkbox" {...a11y} checked={value === true} onChange={e => set(f, e.target.checked)} />
            <span>{label(f)}{isRequired(f, values) && <span className="field__req" aria-hidden="true"> *</span>}</span>
          </label>
          {props.error && <p className="field__error" id={`${id}-error`}><Icon name="alert" size={14} />{props.error}</p>}
        </div>
      )
    }

    if (f.type === 'file') {
      const file = files[f.key]
      return (
        <Field key={f.key} {...props} wide hint={ui.hints.file(maxMb)}>
          <div className="tb-file">
            <input
              {...a11y}
              className="tb-file__input"
              type="file"
              accept={FILE_ACCEPT}
              onChange={e => setFile(f, e.target.files?.[0])}
            />
            {file && (
              <span className="tb-file__name">
                <Icon name="checkCircle" size={16} /> {file.name}
                <button type="button" className="btn btn--ghost btn--sm" onClick={() => {
                  setFile(f, null)
                  const input = formRef.current?.querySelector(`#${id}`)
                  if (input) input.value = ''
                }}>{ui.removeFile}</button>
              </span>
            )}
          </div>
        </Field>
      )
    }

    if (f.key === 'aadhaar') {
      // No maxLength on the input: a pasted "2345 6789 0123" must keep all 12
      // digits, so other characters are dropped and the digits capped here.
      const masked = maskAadhaar(value)
      return (
        <Field key={f.key} {...props} hint={masked ? `${masked} · ${ui.hints.aadhaar}` : ui.hints.aadhaar}>
          <div className="tb-input-row">
            <input
              {...a11y}
              className="input"
              type={showAadhaar ? 'text' : 'password'}
              inputMode="numeric"
              pattern="[0-9]*"
              autoComplete="off"
              value={value}
              onChange={e => set(f, digitsOnly(e.target.value).slice(0, 12))}
            />
            <button type="button" className="btn btn--ghost btn--sm" onClick={() => setShowAadhaar(s => !s)} aria-pressed={showAadhaar} aria-controls={id}>
              {showAadhaar ? ui.hide : ui.show}
            </button>
          </div>
        </Field>
      )
    }

    if (f.type === 'select') {
      const opts = f.key === 'caste_category' ? CASTE_CATEGORIES.map(c => ({ value: c, label: ui.castes[c] })) : options
      return (
        <Field key={f.key} {...props} hint={f.key === 'caste_category' ? ui.hints.caste : null}>
          <select {...a11y} className="input" value={value} onChange={e => set(f, e.target.value)}>
            <option value="">{ui.choose}</option>
            {opts.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </Field>
      )
    }

    if (f.type === 'textarea') {
      return (
        <Field key={f.key} {...props} wide>
          <textarea {...a11y} className="input" rows={3} maxLength={f.max ?? 2000} placeholder={f.placeholder || undefined} value={value} onChange={e => set(f, e.target.value)} />
        </Field>
      )
    }

    const input = {
      email: { type: 'email', autoComplete: 'email', maxLength: 160 },
      phone: { type: 'tel', inputMode: 'numeric', autoComplete: 'tel-national', maxLength: 16 },
      number: { type: 'text', inputMode: 'decimal', maxLength: 30 },
      pan: { type: 'text', className: 'input tb-upper', maxLength: 10, autoComplete: 'off' },
      date: { type: 'date' },
      password: { type: 'password', autoComplete: 'new-password', maxLength: 128 },
      url: { type: 'url', inputMode: 'url', maxLength: 500 },
    }[f.type] ?? { type: 'text', maxLength: f.max ?? (f.key === 'name' ? 100 : 200) }
    const auto = { name: 'name', business_name: 'organization' }[f.key]
    const hint = f.key === 'udyam_number' ? ui.hints.udyam : ui.hints[f.type] && typeof ui.hints[f.type] === 'string' ? ui.hints[f.type] : null
    return (
      <Field key={f.key} {...props} hint={hint}>
        <input
          {...a11y}
          className={f.key === 'udyam_number' ? 'input tb-upper' : 'input'}
          autoComplete={auto}
          placeholder={f.placeholder || (f.key === 'udyam_number' ? 'UDYAM-MH-00-0000000' : undefined)}
          {...input}
          value={value}
          onChange={e => set(f, e.target.value)}
        />
      </Field>
    )
  }

  return (
    <form className="register__form tb-form" ref={formRef} onSubmit={submit} noValidate aria-busy={sending}>
      {/* Honeypot: hidden from people, tempting to bots. */}
      <div className="sr-only" aria-hidden="true">
        <input tabIndex={-1} autoComplete="off" name="website" value={values.website} onChange={e => setValues(v => ({ ...v, website: e.target.value }))} />
      </div>

      <div className="register__fields">{visibleFields(fields, values).map(control)}</div>

      <div className="register__wide">
        <label className="check">
          <input
            type="checkbox"
            id="vr-consent"
            name="consent"
            aria-invalid={errors.consent ? 'true' : undefined}
            aria-describedby={errors.consent ? 'vr-consent-error' : undefined}
            checked={values.consent}
            onChange={e => {
              setValues(v => ({ ...v, consent: e.target.checked }))
              clear('consent')
            }}
          />
          <span>{ui.declaration}</span>
        </label>
        {errors.consent && <p className="field__error" id="vr-consent-error"><Icon name="alert" size={14} />{errText('consent')}</p>}
      </div>

      {failure && (
        <p className="register__notice register__notice--error" role="alert">
          <Icon name="alert" size={18} />
          {failure}
        </p>
      )}

      <div className="tb-form__actions">
        <button type="button" className="btn btn--ghost" onClick={onCancel} disabled={sending}>
          {ui.cancel}
        </button>
        <button type="submit" className="btn btn--primary" disabled={sending}>
          <Icon name={full ? 'clock' : 'send'} size={18} />
          {sending ? ui.sending : full ? ui.submitWaitlist : ui.submit}
        </button>
      </div>
      {full && <p className="field__hint">{ui.fullHint}</p>}
    </form>
  )
}
