import { useState } from 'react'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { api, fieldErrors } from '../../api/client.js'
import { useMutation } from '../../hooks/useApi.js'
import { usePortal } from '../../context/PortalContext.jsx'
import { ConfirmModal, Modal } from '../../components/ui/Modal.jsx'
import { Badge, Switch } from '../../components/ui/Badge.jsx'
import { useToast } from '../../components/ui/Toast.jsx'
import { PageHeader } from '../../components/ui/ViewRow.jsx'

const EMPTY = { code: '', name_mr: '', name_en: '', lat: '', lng: '', is_active: true }

function validate(f) {
  const e = {}
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(f.code)) e.code = 'Lowercase letters, numbers and single hyphens'
  if (!f.name_mr.trim()) e.name_mr = 'Marathi name is required'
  if (!f.name_en.trim()) e.name_en = 'English name is required'
  const lat = Number(f.lat)
  const lng = Number(f.lng)
  if (f.lat === '' || !(lat >= 15.5 && lat <= 22.1)) e.lat = 'Latitude must be within Maharashtra (15.5 – 22.1)'
  if (f.lng === '' || !(lng >= 72.5 && lng <= 80.95)) e.lng = 'Longitude must be within Maharashtra (72.5 – 80.95)'
  return e
}

// Super admin: the district list behind the maps, manager assignment and
// event districts.
export default function Districts() {
  const toast = useToast()
  const { districts, reload } = usePortal()
  const [editing, setEditing] = useState(null) // null | 'new' | row
  const [form, setForm] = useState(EMPTY)
  const [errors, setErrors] = useState({})
  const [confirm, setConfirm] = useState(null)
  const { mutate, loading: busy } = useMutation()

  const set = (k, v) => {
    setForm(f => ({ ...f, [k]: v }))
    setErrors(e => ({ ...e, [k]: undefined }))
  }

  function open(row) {
    setEditing(row ?? 'new')
    setForm(row ? { ...row, lat: String(row.lat), lng: String(row.lng) } : EMPTY)
    setErrors({})
  }

  async function save(e) {
    e.preventDefault()
    const errs = validate(form)
    if (Object.keys(errs).length) {
      setErrors(errs)
      return
    }
    const body = { ...form, lat: Number(form.lat), lng: Number(form.lng) }
    await mutate(async () => {
      try {
        if (editing === 'new') await api.post('/admin/districts', body)
        else await api.put(`/admin/districts/${editing.id}`, body)
        toast.show('District saved', 'ok')
        setEditing(null)
        reload()
      } catch (err) {
        setErrors(fieldErrors(err))
        toast.show(err.details?.[0]?.message || err.message, 'bad')
      }
    })
  }

  async function remove() {
    await mutate(async () => {
      try {
        await api.del(`/admin/districts/${confirm.id}`)
        toast.show('District deleted', 'ok')
        setConfirm(null)
        reload()
      } catch (err) {
        toast.show(err.message, 'bad')
        setConfirm(null)
      }
    })
  }

  const field = (key, label, props = {}) => (
    <div className={`a-field ${errors[key] ? 'has-error' : ''}`}>
      <label className="a-label a-label-required" htmlFor={`di-${key}`}>{label}</label>
      <input id={`di-${key}`} className="a-input" value={form[key]} onChange={e => set(key, e.target.value)} {...props} />
      {errors[key] && <span className="a-field-error">{errors[key]}</span>}
    </div>
  )

  return (
    <>
      <PageHeader title="Districts" desc="Maharashtra’s districts with their map coordinates. Inactive districts cannot get new events.">
        <button type="button" className="a-btn a-btn-primary" onClick={() => open(null)}><Plus size={16} /> Add district</button>
      </PageHeader>
      <div className="a-card">
        <div className="a-table-scroll">
          <table className="a-table">
            <thead>
              <tr><th>District</th><th>Code</th><th>Coordinates</th><th>Status</th><th style={{ textAlign: 'right' }}>Actions</th></tr>
            </thead>
            <tbody>
              {districts.map(d => (
                <tr key={d.id}>
                  <td><span className="td-bold">{d.name_en}</span><span className="a-row-sub">{d.name_mr}</span></td>
                  <td className="pt-mono a-text-sm">{d.code}</td>
                  <td className="a-text-sm">{d.lat.toFixed(3)}, {d.lng.toFixed(3)}</td>
                  <td><Badge tone={d.is_active ? 'ok' : 'neutral'}>{d.is_active ? 'Active' : 'Inactive'}</Badge></td>
                  <td className="td-actions">
                    <button type="button" className="a-action-btn" onClick={() => open(d)} title="Edit" aria-label={`Edit ${d.name_en}`}><Pencil size={15} /></button>
                    <button type="button" className="a-action-btn danger" onClick={() => setConfirm(d)} title="Delete" aria-label={`Delete ${d.name_en}`}><Trash2 size={15} /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        open={!!editing}
        onClose={() => !busy && setEditing(null)}
        title={editing === 'new' ? 'New district' : `Edit ${editing?.name_en}`}
        footer={
          <>
            <button type="button" className="a-btn a-btn-ghost" onClick={() => setEditing(null)} disabled={busy}>Cancel</button>
            <button type="submit" form="district-form" className="a-btn a-btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
          </>
        }
      >
        <form id="district-form" className="a-form-section" onSubmit={save} noValidate>
          <div className="a-form-grid a-form-grid-2">
            {field('name_mr', 'Name (Marathi)', { maxLength: 80 })}
            {field('name_en', 'Name (English)', { maxLength: 80 })}
            {field('code', 'Code', { maxLength: 40 })}
            <div />
            {field('lat', 'Latitude', { inputMode: 'decimal' })}
            {field('lng', 'Longitude', { inputMode: 'decimal' })}
          </div>
          <div className="a-flex-center a-gap-2">
            <Switch on={form.is_active} onToggle={() => set('is_active', !form.is_active)} />
            <span className="a-text-sm">{form.is_active ? 'Active' : 'Inactive'}</span>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        open={!!confirm}
        onClose={() => setConfirm(null)}
        onConfirm={remove}
        loading={busy}
        title="Delete district"
        message={`Delete ${confirm?.name_en}?`}
        subMessage="Only possible while it has no events or managers; otherwise deactivate it."
      />
    </>
  )
}
