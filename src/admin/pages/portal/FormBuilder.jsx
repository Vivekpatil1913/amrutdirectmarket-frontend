import { useEffect, useState } from 'react'
import { ArrowDown, ArrowUp, Plus, Save, Trash2, X } from 'lucide-react'
import { api } from '../../api/client.js'
import { useMutation, useResource } from '../../hooks/useApi.js'
import { Switch } from '../../components/ui/Badge.jsx'
import { useToast } from '../../components/ui/Toast.jsx'
import { PageHeader } from '../../components/ui/ViewRow.jsx'
import { FIELD_TYPE_LABEL } from '../../lib/portal.js'

// Keys of the built-in registration fields (backend forms.service.js).
const RESERVED = [
  'event_id', 'quota_type', 'name', 'business_name', 'nature_of_business', 'category_id', 'aadhaar',
  'udyam_number', 'caste_category', 'phone', 'email', 'otp_token', 'consent', 'language', 'extra', 'website',
]
const KEY_RE = /^[a-z][a-z0-9_]{1,39}$/
const VALUE_RE = /^[a-z0-9_-]{1,40}$/

const keyFrom = label =>
  label.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').replace(/^(\d)/, 'f_$1').slice(0, 40)

const blankField = () => ({ key: '', label_mr: '', label_en: '', type: 'text', required: false, options: [] })

// Mirrors the server's definition rules; returns { "fields.0.key": message }.
export function validateDefinition(title, fields) {
  const e = {}
  if (!title.trim()) e.title = 'Title is required'
  const seen = new Set()
  fields.forEach((f, i) => {
    const p = `fields.${i}`
    if (!KEY_RE.test(f.key)) e[`${p}.key`] = 'Start with a letter; use lowercase letters, numbers and _ (2–40)'
    else if (RESERVED.includes(f.key)) e[`${p}.key`] = 'This key is used by a built-in field'
    else if (seen.has(f.key)) e[`${p}.key`] = 'Each field needs a unique key'
    seen.add(f.key)
    if (!f.label_mr.trim()) e[`${p}.label_mr`] = 'Marathi label is required'
    if (f.type === 'select') {
      if (!f.options.length) e[`${p}.options`] = 'A dropdown needs at least one option'
      f.options.forEach((o, j) => {
        if (!VALUE_RE.test(o.value) || !o.label_mr.trim()) e[`${p}.options`] = `Option ${j + 1} needs a value (a-z, 0-9, - _) and a Marathi label`
      })
    }
  })
  return e
}

// Super admin form builder: custom questions appended to the public stall
// registration form after the built-in fields. Answers are validated by the
// server against this same definition.
export default function FormBuilder() {
  const toast = useToast()
  const { data, loading, error } = useResource('/admin/forms/vendor_registration')
  const [title, setTitle] = useState('')
  const [fields, setFields] = useState([])
  const [errors, setErrors] = useState({})
  const [dirty, setDirty] = useState(false)
  const { mutate, loading: saving } = useMutation()

  useEffect(() => {
    if (!data) return
    setTitle(data.title)
    setFields(data.fields.map(f => ({ ...blankField(), ...f })))
  }, [data])

  const change = fn => {
    setFields(fn)
    setDirty(true)
    setErrors({})
  }
  const update = (i, patch) => change(fs => fs.map((f, n) => (n === i ? { ...f, ...patch } : f)))
  const move = (i, d) => change(fs => {
    const next = [...fs]
    ;[next[i], next[i + d]] = [next[i + d], next[i]]
    return next
  })

  async function save() {
    const errs = validateDefinition(title, fields)
    if (Object.keys(errs).length) {
      setErrors(errs)
      toast.show('Fix the highlighted fields', 'bad')
      return
    }
    await mutate(async () => {
      try {
        await api.put('/admin/forms/vendor_registration', {
          title: title.trim(),
          fields: fields.map(f => ({ ...f, max: f.max ? Number(f.max) : undefined })),
        })
        setDirty(false)
        toast.show('Form saved — the website shows it immediately', 'ok')
      } catch (err) {
        const out = {}
        for (const d of err.details || []) out[d.field] = d.message
        setErrors(out)
        toast.show(err.details?.[0]?.message || err.message, 'bad')
      }
    })
  }

  if (loading && !data) return <p className="a-text-muted">Loading…</p>
  if (error) return <div className="a-notice a-notice-bad"><span className="a-notice-title">{error}</span></div>

  const err = k => errors[k] && <span className="a-field-error">{errors[k]}</span>

  return (
    <>
      <PageHeader title="Form Builder" desc="Add questions to the public stall registration form. Built-in fields (name, Aadhaar, Udyam, OTP …) are always included.">
        <button type="button" className="a-btn a-btn-primary" onClick={save} disabled={saving || !dirty}><Save size={16} /> {saving ? 'Saving…' : 'Save form'}</button>
      </PageHeader>

      <div className="a-form-layout">
        <div className="a-form-main">
          <div className="a-card a-panel">
            <div className="a-panel-body">
              <div className={`a-field a-mt-1 ${errors.title ? 'has-error' : ''}`}>
                <label className="a-label a-label-required" htmlFor="fb-title">Form title</label>
                <input id="fb-title" className="a-input" maxLength={120} value={title} onChange={e => { setTitle(e.target.value); setDirty(true) }} />
                {err('title')}
              </div>
            </div>
          </div>

          {fields.map((f, i) => (
            <div key={i} className="a-card a-panel a-mt-1">
              <div className="a-panel-head a-flex-between">
                <h2 className="a-panel-title">Question {i + 1}{f.label_en || f.label_mr ? ` — ${f.label_en || f.label_mr}` : ''}</h2>
                <div className="a-flex a-gap-1">
                  <button type="button" className="a-action-btn" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Move up"><ArrowUp size={15} /></button>
                  <button type="button" className="a-action-btn" onClick={() => move(i, 1)} disabled={i === fields.length - 1} aria-label="Move down"><ArrowDown size={15} /></button>
                  <button type="button" className="a-action-btn danger" onClick={() => change(fs => fs.filter((_, n) => n !== i))} aria-label="Remove question"><Trash2 size={15} /></button>
                </div>
              </div>
              <div className="a-panel-body">
                <div className="a-form-grid a-form-grid-2 a-mt-1">
                  <div className={`a-field ${errors[`fields.${i}.label_mr`] ? 'has-error' : ''}`}>
                    <label className="a-label a-label-required" htmlFor={`fb-${i}-mr`}>Label (Marathi)</label>
                    <input id={`fb-${i}-mr`} className="a-input" maxLength={120} value={f.label_mr} onChange={e => update(i, { label_mr: e.target.value })} />
                    {err(`fields.${i}.label_mr`)}
                  </div>
                  <div className="a-field">
                    <label className="a-label" htmlFor={`fb-${i}-en`}>Label (English)</label>
                    <input
                      id={`fb-${i}-en`}
                      className="a-input"
                      maxLength={120}
                      value={f.label_en}
                      onChange={e => update(i, { label_en: e.target.value, ...(!f.key || f.key === keyFrom(f.label_en) ? { key: keyFrom(e.target.value) } : {}) })}
                    />
                  </div>
                  <div className={`a-field ${errors[`fields.${i}.key`] ? 'has-error' : ''}`}>
                    <label className="a-label a-label-required" htmlFor={`fb-${i}-key`}>Key</label>
                    <input id={`fb-${i}-key`} className="a-input" maxLength={40} value={f.key} onChange={e => update(i, { key: e.target.value.toLowerCase() })} />
                    {errors[`fields.${i}.key`] ? err(`fields.${i}.key`) : <span className="a-field-note">Stored with each application; avoid changing it once applications arrive.</span>}
                  </div>
                  <div className="a-field">
                    <label className="a-label" htmlFor={`fb-${i}-type`}>Type</label>
                    <select id={`fb-${i}-type`} className="a-input" value={f.type} onChange={e => update(i, { type: e.target.value })}>
                      {Object.entries(FIELD_TYPE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                    </select>
                  </div>
                </div>
                <div className="a-flex-center a-gap-2">
                  <Switch on={f.required} onToggle={() => update(i, { required: !f.required })} />
                  <span className="a-text-sm">{f.required ? 'Required' : 'Optional'}</span>
                </div>
                {f.type === 'select' && (
                  <div className={`a-field a-mt-1 ${errors[`fields.${i}.options`] ? 'has-error' : ''}`}>
                    <span className="a-label">Options</span>
                    {f.options.map((o, j) => (
                      <div key={j} className="pt-option-row">
                        <input className="a-input" placeholder="value" aria-label={`Option ${j + 1} value`} value={o.value} onChange={e => update(i, { options: f.options.map((x, n) => (n === j ? { ...x, value: e.target.value.toLowerCase() } : x)) })} />
                        <input className="a-input" placeholder="Marathi label" aria-label={`Option ${j + 1} Marathi label`} value={o.label_mr} onChange={e => update(i, { options: f.options.map((x, n) => (n === j ? { ...x, label_mr: e.target.value } : x)) })} />
                        <input className="a-input" placeholder="English label" aria-label={`Option ${j + 1} English label`} value={o.label_en} onChange={e => update(i, { options: f.options.map((x, n) => (n === j ? { ...x, label_en: e.target.value } : x)) })} />
                        <button type="button" className="a-action-btn danger" aria-label={`Remove option ${j + 1}`} onClick={() => update(i, { options: f.options.filter((_, n) => n !== j) })}><X size={15} /></button>
                      </div>
                    ))}
                    <button type="button" className="a-btn a-btn-ghost a-btn-sm" onClick={() => update(i, { options: [...f.options, { value: '', label_mr: '', label_en: '' }] })}><Plus size={14} /> Add option</button>
                    {err(`fields.${i}.options`)}
                  </div>
                )}
              </div>
            </div>
          ))}

          <button type="button" className="a-btn a-btn-secondary a-mt-1" onClick={() => change(fs => [...fs, blankField()])} disabled={fields.length >= 30}>
            <Plus size={16} /> Add question
          </button>
        </div>

        <aside className="a-form-side">
          <div className="a-card a-panel">
            <div className="a-panel-head"><h2 className="a-panel-title">Preview</h2><p className="a-panel-desc">Shown under “More details” on the website.</p></div>
            <div className="a-panel-body">
              {fields.length === 0 ? (
                <p className="a-text-muted a-text-sm a-mt-1">No custom questions — the form has only the built-in fields.</p>
              ) : (
                <ol className="pt-preview">
                  {fields.map((f, i) => (
                    <li key={i}>
                      <strong>{f.label_en || f.label_mr || 'Untitled'}</strong>
                      {f.required && <span className="a-text-muted"> *</span>}
                      <span className="a-row-sub">{FIELD_TYPE_LABEL[f.type]}{f.type === 'select' ? `: ${f.options.map(o => o.label_en || o.label_mr).join(', ')}` : ''}</span>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </div>
        </aside>
      </div>
    </>
  )
}
