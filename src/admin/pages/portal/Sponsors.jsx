import { useState } from 'react'
import { Pencil, Plus, RefreshCw, Search, Send, Trash2 } from 'lucide-react'
import { api, fieldErrors } from '../../api/client.js'
import { useDebounce, useList, useMutation, useResource } from '../../hooks/useApi.js'
import { useAdminAuth } from '../../context/AdminAuthContext.jsx'
import { usePortal } from '../../context/PortalContext.jsx'
import { DataTable } from '../../components/ui/DataTable.jsx'
import { ConfirmModal, Modal } from '../../components/ui/Modal.jsx'
import { Badge } from '../../components/ui/Badge.jsx'
import { PortalImageField } from '../../components/ui/PortalImageField.jsx'
import { useToast } from '../../components/ui/Toast.jsx'
import { PageHeader } from '../../components/ui/ViewRow.jsx'
import { fmtStamp } from '../../lib/format.js'
import { mediaUrl } from '../../../services/config.js'
import { eventTitle, SPONSOR_STATUS, TIER_LABEL } from '../../lib/portal.js'

const EMPTY = {
  name: '', tier: 'partner', website: '', description: '', contact_name: '', contact_phone: '',
  event_id: '', district_id: '', logo: { media_id: null, url: '' }, display_order: 0,
}

export const SponsorBadge = ({ status }) => <Badge tone={SPONSOR_STATUS[status]?.tone}>{SPONSOR_STATUS[status]?.label}</Badge>

function validate(f) {
  const e = {}
  if (!f.name.trim()) e.name = 'Sponsor name is required'
  if (f.website && !/^https?:\/\/\S+$/i.test(f.website.trim())) e.website = 'Enter a valid http(s) URL'
  if (f.contact_phone && !/^\+?[0-9][0-9 -]{5,19}$/.test(f.contact_phone.trim())) e.contact_phone = 'Enter a valid phone number'
  return e
}

// Local sponsors. A district manager drafts a sponsor and requests super admin
// approval; only approved sponsors appear in the website's sponsor marquee.
export default function Sponsors() {
  const toast = useToast()
  const { isManager } = useAdminAuth()
  const { districts } = usePortal()
  const [page, setPage] = useState(1)
  const [limit, setLimit] = useState(10)
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(EMPTY)
  const [errors, setErrors] = useState({})
  const [confirm, setConfirm] = useState(null)
  const { mutate, loading: busy } = useMutation()
  const debounced = useDebounce(search)
  const events = useResource('/admin/events?limit=100&sort=start_date&order=desc')
  const { data, meta, loading, error, refetch } = useList('/admin/sponsors', { page, limit, search: debounced, status })

  const set = (k, v) => {
    setForm(f => ({ ...f, [k]: v }))
    setErrors(e => ({ ...e, [k]: undefined }))
  }

  function open(row) {
    setEditing(row)
    setForm(row ? {
      name: row.name, tier: row.tier, website: row.website, description: row.description, contact_name: row.contact_name,
      contact_phone: row.contact_phone, event_id: row.event_id ?? '', district_id: row.district_id ?? '',
      logo: { media_id: row.logo_media_id, url: row.logo_url || '' }, display_order: row.display_order,
    } : EMPTY)
    setErrors({})
    setFormOpen(true)
  }

  async function save(e) {
    e.preventDefault()
    const errs = validate(form)
    if (Object.keys(errs).length) {
      setErrors(errs)
      return
    }
    const { logo, ...rest } = form
    const body = {
      ...rest,
      event_id: form.event_id ? Number(form.event_id) : null,
      district_id: form.district_id ? Number(form.district_id) : null,
      logo_media_id: logo.media_id,
    }
    await mutate(async () => {
      try {
        const res = editing ? await api.put(`/admin/sponsors/${editing.id}`, body) : await api.post('/admin/sponsors', body)
        const backToDraft = editing?.status === 'approved' && res.data.status === 'draft'
        toast.show(backToDraft ? 'Saved — the change needs super admin approval again' : editing ? 'Sponsor updated' : 'Sponsor saved as draft', backToDraft ? 'info' : 'ok')
        setFormOpen(false)
        refetch()
      } catch (err) {
        setErrors(fieldErrors(err))
        toast.show(err.details?.[0]?.message || err.message, 'bad')
      }
    })
  }

  async function runConfirm() {
    const { type, row } = confirm
    await mutate(async () => {
      try {
        if (type === 'request') await api.post(`/admin/sponsors/${row.id}/request-approval`)
        else await api.del(`/admin/sponsors/${row.id}`)
        toast.show(type === 'request' ? 'Approval requested from the super admin' : 'Sponsor deleted', 'ok')
        setConfirm(null)
        refetch()
      } catch (err) {
        toast.show(err.message, 'bad')
      }
    })
  }

  const columns = [
    {
      key: 'name',
      label: 'Sponsor',
      render: (v, r) => (
        <div className="a-flex-center a-gap-2">
          {r.logo_url && <img src={mediaUrl(r.logo_url)} alt="" className="pt-logo" />}
          <div>
            <span className="td-bold">{v}</span>
            <span className="a-row-sub">{TIER_LABEL[r.tier]}{r.event_id ? ` · ${r.event_title_en || r.event_title_mr}` : ''}</span>
          </div>
        </div>
      ),
    },
    ...(isManager ? [] : [{ key: 'district_name_en', label: 'District', render: v => v || 'Statewide' }]),
    {
      key: 'status',
      label: 'Approval',
      render: (v, r) => (
        <>
          <SponsorBadge status={v} />
          {v === 'rejected' && r.review_note && <span className="a-row-sub" title={r.review_note}>“{r.review_note}”</span>}
          {v === 'pending' && <span className="a-row-sub">Requested {fmtStamp(r.requested_at)}</span>}
        </>
      ),
    },
    { key: 'updated_at', label: 'Updated', render: v => <span className="a-text-sm">{fmtStamp(v)}</span> },
  ]

  const field = (key, label, input, { required, note } = {}) => (
    <div className={`a-field ${errors[key] ? 'has-error' : ''}`}>
      <label className={`a-label ${required ? 'a-label-required' : ''}`} htmlFor={`sp-${key}`}>{label}</label>
      {input}
      {errors[key] ? <span className="a-field-error">{errors[key]}</span> : note ? <span className="a-field-note">{note}</span> : null}
    </div>
  )
  const input = (key, props = {}) => <input id={`sp-${key}`} className="a-input" value={form[key]} onChange={e => set(key, e.target.value)} {...props} />
  const locked = isManager && editing?.status === 'pending'

  return (
    <>
      <PageHeader title="Local Sponsors" desc="Sponsors you add stay private until a super admin approves them." />
      <DataTable
        columns={columns}
        rows={data}
        loading={loading}
        error={error}
        onRetry={refetch}
        meta={meta}
        onPage={setPage}
        onPageSize={n => { setLimit(n); setPage(1) }}
        emptyText="No sponsors yet"
        toolbar={
          <>
            <div className="a-search-wrap">
              <Search className="a-search-icon" size={16} />
              <input className="a-search" placeholder="Search sponsors…" value={search} onChange={e => { setSearch(e.target.value); setPage(1) }} aria-label="Search" />
            </div>
            <select className="a-select" value={status} onChange={e => { setStatus(e.target.value); setPage(1) }} aria-label="Filter by approval">
              <option value="">Any approval state</option>
              {Object.entries(SPONSOR_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </select>
            <div className="a-toolbar-right">
              <button type="button" className="a-btn a-btn-ghost" onClick={refetch}><RefreshCw size={16} /> Refresh</button>
              <button type="button" className="a-btn a-btn-primary" onClick={() => open(null)}><Plus size={16} /> Add sponsor</button>
            </div>
          </>
        }
        actions={row => (
          <>
            {(row.status === 'draft' || row.status === 'rejected') && (
              <button type="button" className="a-btn a-btn-secondary a-btn-sm" onClick={() => setConfirm({ type: 'request', row })}>
                <Send size={14} /> Request Super Admin Approval
              </button>
            )}
            <button type="button" className="a-action-btn" onClick={() => open(row)} title="Edit" aria-label="Edit" disabled={isManager && row.status === 'pending'}><Pencil size={15} /></button>
            <button type="button" className="a-action-btn danger" onClick={() => setConfirm({ type: 'delete', row })} title="Delete" aria-label="Delete"><Trash2 size={15} /></button>
          </>
        )}
      />

      <Modal
        open={formOpen}
        size="lg"
        onClose={() => !busy && setFormOpen(false)}
        title={editing ? `Edit ${editing.name}` : 'New sponsor'}
        footer={
          <>
            <button type="button" className="a-btn a-btn-ghost" onClick={() => setFormOpen(false)} disabled={busy}>Cancel</button>
            <button type="submit" form="sponsor-form" className="a-btn a-btn-primary" disabled={busy || locked}>{busy ? 'Saving…' : 'Save'}</button>
          </>
        }
      >
        <form id="sponsor-form" className="a-form-section" onSubmit={save} noValidate>
          {isManager && editing?.status === 'approved' && (
            <div className="a-notice a-notice-warn"><span className="a-notice-title">This sponsor is live. Saving changes takes it off the website until a super admin approves it again.</span></div>
          )}
          {locked && <div className="a-notice a-notice-info"><span className="a-notice-title">Awaiting super admin review — it cannot be edited until then.</span></div>}
          <div className="a-form-grid a-form-grid-2">
            {field('name', 'Sponsor name', input('name', { maxLength: 150 }), { required: true })}
            {field('tier', 'Tier', (
              <select id="sp-tier" className="a-input" value={form.tier} onChange={e => set('tier', e.target.value)}>
                {Object.entries(TIER_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            ))}
            {field('website', 'Website', input('website', { type: 'url', maxLength: 300, placeholder: 'https://' }))}
            {field('event_id', 'Sponsoring event', (
              <select id="sp-event_id" className="a-input" value={form.event_id} onChange={e => set('event_id', e.target.value)}>
                <option value="">All events / not specific</option>
                {(events.data || []).filter(ev => isManager || !form.district_id || ev.district_id === Number(form.district_id)).map(ev => <option key={ev.id} value={ev.id}>{eventTitle(ev)}</option>)}
              </select>
            ))}
            {!isManager && field('district_id', 'District', (
              <select id="sp-district_id" className="a-input" value={form.district_id} onChange={e => set('district_id', e.target.value)}>
                <option value="">Statewide</option>
                {districts.map(d => <option key={d.id} value={d.id}>{d.name_en}</option>)}
              </select>
            ))}
            {field('contact_name', 'Contact person', input('contact_name', { maxLength: 100 }))}
            {field('contact_phone', 'Contact phone', input('contact_phone', { type: 'tel', maxLength: 20 }))}
          </div>
          {field('description', 'Description', <textarea id="sp-description" className="a-input a-textarea" rows={3} maxLength={600} value={form.description} onChange={e => set('description', e.target.value)} />)}
          <PortalImageField id="sp-logo" label="Logo" value={form.logo} onChange={v => set('logo', v)} error={errors.logo_media_id} hint="Shown in the website’s sponsor marquee. A transparent PNG works best." />
        </form>
      </Modal>

      <ConfirmModal
        open={!!confirm}
        onClose={() => setConfirm(null)}
        onConfirm={runConfirm}
        loading={busy}
        title={confirm?.type === 'request' ? 'Request super admin approval' : 'Delete sponsor'}
        message={confirm?.type === 'request' ? `Send “${confirm?.row?.name}” for approval?` : `Delete “${confirm?.row?.name}”?`}
        subMessage={confirm?.type === 'request' ? 'It cannot be edited while it is being reviewed. Once approved it appears on the website.' : 'It is removed from the website and from this list.'}
        confirmLabel={confirm?.type === 'request' ? 'Request approval' : 'Delete'}
        busyLabel={confirm?.type === 'request' ? 'Sending…' : 'Deleting…'}
        tone={confirm?.type === 'request' ? 'primary' : 'danger'}
      />
    </>
  )
}
