import { useEffect, useState } from 'react'
import { ArrowDown, ArrowUp, Lock, Plus, Save, Trash2, X } from 'lucide-react'
import { api } from '../../api/client.js'
import { useMutation, useResource } from '../../hooks/useApi.js'
import { Badge, Switch } from '../../components/ui/Badge.jsx'
import { useToast } from '../../components/ui/Toast.jsx'
import { PageHeader } from '../../components/ui/ViewRow.jsx'
import { FIELD_TYPE_LABEL, OPTION_TYPES } from '../../lib/portal.js'

// Keys a custom field may not use: the built-in (system) fields and request
// plumbing (backend forms.service.js RESERVED).
const RESERVED = [
  'name', 'business_name', 'nature_of_business', 'product_categories', 'aadhaar', 'caste_category', 'caste_name',
  'caste_certificate', 'phone', 'email', 'udyam_number',
  'event_id', 'quota_type', 'category_id', 'consent', 'language', 'extra', 'website', 'payload', 'dm_notes',
]
const KEY_RE = /^[a-z][a-z0-9_]{1,39}$/
const VALUE_RE = /^[a-z0-9_-]{1,40}$/
const MAX_CUSTOM = 40

// What the form gets its options from, for built-in fields without their own.
const BUILT_IN_SOURCE = {
  product_categories: 'Options are the published product categories (Market Content → Categories).',
  caste_category: 'Options are the caste categories (Open, EWS, OBC, SC, ST, VJ/NT, SBC).',
  caste_name: 'Asked, and mandatory, only for EWS / reserved categories.',
  caste_certificate: 'Asked, and mandatory, only for EWS / reserved categories. PDF, JPG or PNG.',
  aadhaar: 'Digits only, checksum-verified, stored encrypted.',
}

const keyFrom = label =>
  label.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').replace(/^(\d)/, 'f_$1').slice(0, 40)

const blankField = () => ({
  key: '', label_mr: '', label_en: '', type: 'text', required: false, enabled: true, placeholder: '', options: [], system: false, locked: false,
})

// Options are edited for custom choice fields and the nature of business.
const hasOptions = f => (f.system ? f.key === 'nature_of_business' : OPTION_TYPES.includes(f.type))

// Mirrors the server's definition rules; returns { "fields.0.key": message }.
export function validateDefinition(title, fields) {
  const e = {}
  if (!title.trim()) e.title = 'Title is required'
  const seen = new Set()
  fields.forEach((f, i) => {
    const p = `fields.${i}`
    if (!f.system) {
      if (!KEY_RE.test(f.key)) e[`${p}.key`] = 'Start with a letter; use lowercase letters, numbers and _ (2–40)'
      else if (RESERVED.includes(f.key)) e[`${p}.key`] = 'This key is used by a built-in field'
      else if (seen.has(f.key)) e[`${p}.key`] = 'Each field needs a unique key'
    }
    seen.add(f.key)
    if (!f.label_mr.trim()) e[`${p}.label_mr`] = 'Marathi label is required'
    if (hasOptions(f)) {
      if (!f.options.length && (f.type === 'select' || f.type === 'radio')) {
        e[`${p}.options`] = `A ${FIELD_TYPE_LABEL[f.type].toLowerCase()} field needs at least one option`
      }
      const values = new Set()
      f.options.forEach((o, j) => {
        if (!VALUE_RE.test(o.value) || !o.label_mr.trim()) e[`${p}.options`] = `Option ${j + 1} needs a value (a-z, 0-9, - _) and a Marathi label`
        else if (values.has(o.value)) e[`${p}.options`] = 'Option values must be unique'
        values.add(o.value)
      })
    }
  })
  return e
}

// Super admin form builder for the stall booking form: every field, built-in
// and custom, in the order the website shows them. Built-in fields map to
// the booking record — locked ones are always mandatory; the others can be
// made optional or hidden. Custom fields can be added, edited, reordered,
// removed and made mandatory. The server validates answers against this
// same definition.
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
  const setType = (i, type) => change(fs => fs.map((f, n) => (n === i ? { ...f, type, options: OPTION_TYPES.includes(type) ? f.options : [] } : f)))

  async function save() {
    const errs = validateDefinition(title, fields)
    if (Object.keys(errs).length) {
      setErrors(errs)
      toast.show('Fix the highlighted fields', 'bad')
      return
    }
    await mutate(async () => {
      try {
        const res = await api.put('/admin/forms/vendor_registration', {
          title: title.trim(),
          fields: fields.map(({ locked, system, ...f }) => ({ ...f, max: f.max ? Number(f.max) : undefined })),
        })
        setFields(res.data.fields.map(f => ({ ...blankField(), ...f })))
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
  const customCount = fields.filter(f => !f.system).length

  return (
    <>
      <PageHeader title="Form Builder" desc="Manage the fields of the public Stall Booking form: add fields, edit or reorder existing ones and choose which are mandatory.">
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
            <div key={f.system ? f.key : `c-${i}`} className={`a-card a-panel a-mt-1${f.enabled === false ? ' pt-field-off' : ''}`} data-testid={`field-${f.key || i}`}>
              <div className="a-panel-head a-flex-between">
                <h2 className="a-panel-title a-flex-center a-gap-2">
                  {i + 1}. {f.label_en || f.label_mr || 'New field'}
                  {f.system && <Badge tone={f.locked ? 'info' : 'neutral'}>{f.locked ? <><Lock size={11} /> Built-in · mandatory</> : 'Built-in'}</Badge>}
                </h2>
                <div className="a-flex a-gap-1">
                  <button type="button" className="a-action-btn" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Move ${f.label_en || f.label_mr || 'field'} up`}><ArrowUp size={15} /></button>
                  <button type="button" className="a-action-btn" onClick={() => move(i, 1)} disabled={i === fields.length - 1} aria-label={`Move ${f.label_en || f.label_mr || 'field'} down`}><ArrowDown size={15} /></button>
                  {!f.system && (
                    <button type="button" className="a-action-btn danger" onClick={() => change(fs => fs.filter((_, n) => n !== i))} aria-label={`Remove ${f.label_en || f.label_mr || 'field'}`}><Trash2 size={15} /></button>
                  )}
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
                      onChange={e => update(i, { label_en: e.target.value, ...(!f.system && (!f.key || f.key === keyFrom(f.label_en)) ? { key: keyFrom(e.target.value) } : {}) })}
                    />
                  </div>
                  <div className={`a-field ${errors[`fields.${i}.key`] ? 'has-error' : ''}`}>
                    <label className="a-label a-label-required" htmlFor={`fb-${i}-key`}>Key</label>
                    <input id={`fb-${i}-key`} className="a-input" maxLength={40} value={f.key} readOnly={f.system} onChange={e => update(i, { key: e.target.value.toLowerCase() })} />
                    {errors[`fields.${i}.key`] ? err(`fields.${i}.key`) : <span className="a-field-note">{f.system ? 'Built-in fields keep their key.' : 'Stored with each booking; avoid changing it once bookings arrive.'}</span>}
                  </div>
                  <div className="a-field">
                    <label className="a-label" htmlFor={`fb-${i}-type`}>Field type</label>
                    <select id={`fb-${i}-type`} className="a-input" value={f.type} disabled={f.system} onChange={e => setType(i, e.target.value)}>
                      {Object.entries(FIELD_TYPE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                    </select>
                  </div>
                  {!f.system && !['checkbox', 'radio', 'select', 'file', 'date'].includes(f.type) && (
                    <div className="a-field">
                      <label className="a-label" htmlFor={`fb-${i}-ph`}>Placeholder</label>
                      <input id={`fb-${i}-ph`} className="a-input" maxLength={120} value={f.placeholder} onChange={e => update(i, { placeholder: e.target.value })} />
                    </div>
                  )}
                </div>
                {BUILT_IN_SOURCE[f.key] && f.system && <p className="a-field-note">{BUILT_IN_SOURCE[f.key]}</p>}
                <div className="a-flex-center a-gap-4" style={{ flexWrap: 'wrap' }}>
                  <label className="a-flex-center a-gap-2">
                    <Switch
                      on={f.required}
                      disabled={f.locked || f.enabled === false}
                      onToggle={() => update(i, { required: !f.required })}
                      label={`${f.label_en || f.label_mr || 'Field'} mandatory`}
                    />
                    <span className="a-text-sm">{f.locked ? 'Always mandatory' : f.required ? 'Mandatory' : 'Optional'}</span>
                  </label>
                  {f.system && !f.locked && (
                    <label className="a-flex-center a-gap-2">
                      <Switch
                        on={f.enabled !== false}
                        onToggle={() => update(i, { enabled: f.enabled === false, required: f.enabled === false ? f.required : false })}
                        label={`Show ${f.label_en || f.label_mr}`}
                      />
                      <span className="a-text-sm">{f.enabled === false ? 'Hidden on the form' : 'Shown on the form'}</span>
                    </label>
                  )}
                </div>
                {hasOptions(f) && (
                  <div className={`a-field a-mt-1 ${errors[`fields.${i}.options`] ? 'has-error' : ''}`}>
                    <span className="a-label">Options{f.type === 'checkbox' ? ' (leave empty for a single tick box)' : ''}</span>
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

          <button type="button" className="a-btn a-btn-secondary a-mt-1" onClick={() => change(fs => [...fs, blankField()])} disabled={customCount >= MAX_CUSTOM}>
            <Plus size={16} /> Add field
          </button>
        </div>

        <aside className="a-form-side">
          <div className="a-card a-panel">
            <div className="a-panel-head"><h2 className="a-panel-title">Preview</h2><p className="a-panel-desc">The Stall Booking popup on the website, in order.</p></div>
            <div className="a-panel-body">
              <ol className="pt-preview">
                {fields.filter(f => f.enabled !== false).map(f => (
                  <li key={f.key || f.label_mr}>
                    <strong>{f.label_en || f.label_mr || 'Untitled'}</strong>
                    {(f.required || f.locked) && <span className="a-text-muted"> *</span>}
                    <span className="a-row-sub">
                      {FIELD_TYPE_LABEL[f.type]}
                      {f.options.length ? `: ${f.options.map(o => o.label_en || o.label_mr).join(', ')}` : ''}
                    </span>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </aside>
      </div>
    </>
  )
}
