import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Pencil, Plus, RefreshCw, RotateCcw, Search, Trash2 } from 'lucide-react'
import { api, fieldErrors } from '../../api/client.js'
import { useDebounce, useList, useMutation } from '../../hooks/useApi.js'
import { useAdminAuth } from '../../context/AdminAuthContext.jsx'
import { usePortal } from '../../context/PortalContext.jsx'
import { DataTable } from '../../components/ui/DataTable.jsx'
import { ConfirmModal, Modal } from '../../components/ui/Modal.jsx'
import { Badge, Switch } from '../../components/ui/Badge.jsx'
import { PortalImageField } from '../../components/ui/PortalImageField.jsx'
import { useToast } from '../../components/ui/Toast.jsx'
import { PageHeader, Tabs } from '../../components/ui/ViewRow.jsx'
import { dateRange, districtName, EVENT_STATUS, eventTitle, PHASE, QUOTA_LABEL, QUOTA_TYPES, stallTotals } from '../../lib/portal.js'

const today = () => new Date().toISOString().slice(0, 10)
const EMPTY = {
  district_id: '', title_mr: '', title_en: '', description_mr: '', description_en: '', venue_mr: '', venue_en: '',
  start_date: '', end_date: '', status: 'draft', registration_open: true, cover: { media_id: null, url: '' },
  quotas: { general: 0, ews: 0, sponsored: 0 },
}

// Mirrors the server's event rules (backend events.service.js).
export function validateEvent(form, { needDistrict }) {
  const e = {}
  if (needDistrict && !form.district_id) e.district_id = 'Choose the district'
  if (!form.title_mr.trim()) e.title_mr = 'Marathi title is required'
  if (!form.venue_mr.trim()) e.venue_mr = 'Venue is required'
  if (!form.start_date) e.start_date = 'Start date is required'
  if (!form.end_date) e.end_date = 'End date is required'
  else if (form.start_date && form.end_date < form.start_date) e.end_date = 'End date cannot be before the start date'
  for (const q of QUOTA_TYPES) {
    const n = Number(form.quotas[q])
    if (!Number.isInteger(n) || n < 0) e[`quotas.${q}`] = 'Enter a whole number of stalls (0 or more)'
  }
  return e
}

export default function Events() {
  const toast = useToast()
  const { isManager } = useAdminAuth()
  const { districts, myDistrict } = usePortal()
  const [params, setParams] = useSearchParams()
  const [tab, setTab] = useState('active')
  const [page, setPage] = useState(1)
  const [limit, setLimit] = useState(10)
  const [search, setSearch] = useState('')
  const [phase, setPhase] = useState('')
  const [status, setStatus] = useState('')
  const [district, setDistrict] = useState('')
  const [sort, setSort] = useState({ key: 'start_date', order: 'desc' })
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(EMPTY)
  const [errors, setErrors] = useState({})
  const [confirm, setConfirm] = useState(null)
  const { mutate, loading: saving } = useMutation()
  const debounced = useDebounce(search)
  const trash = tab === 'trash'

  const { data, meta, loading, error, refetch } = useList('/admin/events', {
    page, limit, search: debounced, phase, status, district, sort: sort.key, order: sort.order, trash: trash ? 'true' : '',
  })

  const set = (k, v) => {
    setForm(f => ({ ...f, [k]: v }))
    setErrors(e => ({ ...e, [k]: undefined }))
  }
  const setQuota = (q, v) => {
    setForm(f => ({ ...f, quotas: { ...f.quotas, [q]: v } }))
    setErrors(e => ({ ...e, [`quotas.${q}`]: undefined }))
  }

  function openNew() {
    setEditing(null)
    setForm({ ...EMPTY, start_date: today(), end_date: today() })
    setErrors({})
    setFormOpen(true)
  }

  // /admin/portal/events?new=1 (from the overview) opens the form directly.
  useEffect(() => {
    if (params.get('new')) {
      openNew()
      setParams({}, { replace: true })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function openEdit(row) {
    setEditing(row)
    setForm({
      district_id: row.district_id, title_mr: row.title_mr, title_en: row.title_en,
      description_mr: row.description_mr, description_en: row.description_en, venue_mr: row.venue_mr, venue_en: row.venue_en,
      start_date: row.start_date, end_date: row.end_date, status: row.status, registration_open: row.registration_open,
      cover: { media_id: row.cover_media_id, url: row.cover_url || '' },
      quotas: Object.fromEntries(QUOTA_TYPES.map(q => [q, row.quotas?.[q]?.total ?? 0])),
    })
    setErrors({})
    setFormOpen(true)
  }

  async function save(e) {
    e?.preventDefault()
    const errs = validateEvent(form, { needDistrict: !isManager })
    if (Object.keys(errs).length) {
      setErrors(errs)
      return
    }
    const { cover, ...rest } = form
    const body = {
      ...rest,
      district_id: isManager ? null : Number(form.district_id),
      cover_media_id: cover.media_id,
      quotas: Object.fromEntries(QUOTA_TYPES.map(q => [q, Number(form.quotas[q])])),
    }
    await mutate(async () => {
      try {
        if (editing) await api.put(`/admin/events/${editing.id}`, body)
        else await api.post('/admin/events', body)
        toast.show(editing ? 'Event updated' : 'Event created', 'ok')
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
        if (type === 'delete') await api.del(`/admin/events/${row.id}`)
        else await api.post(`/admin/events/${row.id}/restore`)
        toast.show(type === 'delete' ? 'Event deleted' : 'Event restored', 'ok')
        setConfirm(null)
        refetch()
      } catch (err) {
        toast.show(err.message, 'bad')
        setConfirm(null)
      }
    })
  }

  const field = (key, label, input, { required, note } = {}) => (
    <div className={`a-field ${errors[key] ? 'has-error' : ''}`}>
      <label className={`a-label ${required ? 'a-label-required' : ''}`} htmlFor={`ev-${key}`}>{label}</label>
      {input}
      {errors[key] ? <span className="a-field-error">{errors[key]}</span> : note ? <span className="a-field-note">{note}</span> : null}
    </div>
  )
  const text = (key, props = {}) => (
    <input id={`ev-${key}`} className="a-input" value={form[key]} onChange={e => set(key, e.target.value)} {...props} />
  )

  const columns = [
    {
      key: 'title_en',
      label: 'Event',
      sortable: true,
      render: (_, r) => (
        <>
          <span className="td-bold">{eventTitle(r)}</span>
          <span className="a-row-sub">{r.venue_en || r.venue_mr}{isManager ? '' : ` · ${r.district_name_en}`}</span>
        </>
      ),
    },
    { key: 'start_date', label: 'Dates', sortable: true, render: (_, r) => <span className="a-text-sm">{dateRange(r.start_date, r.end_date)}</span> },
    {
      key: 'phase',
      label: 'Status',
      render: (_, r) => (
        <div className="a-flex a-gap-1" style={{ flexWrap: 'wrap' }}>
          <Badge tone={EVENT_STATUS[r.status].tone}>{EVENT_STATUS[r.status].label}</Badge>
          {r.status === 'published' && <Badge tone={PHASE[r.phase].tone}>{PHASE[r.phase].label}</Badge>}
          {!r.registration_open && <Badge tone="neutral">Registration closed</Badge>}
        </div>
      ),
    },
    {
      key: 'quotas',
      label: 'Stalls (free / total)',
      render: q => (
        <div className="pt-quota-cell">
          {QUOTA_TYPES.filter(k => q?.[k]?.total).map(k => (
            <span key={k} className={q[k].available === 0 ? 'pt-full' : ''}>{QUOTA_LABEL[k]}: {q[k].available}/{q[k].total}</span>
          ))}
          {!stallTotals(q).total && <span className="a-text-muted">No stalls</span>}
        </div>
      ),
    },
    { key: 'applicants', label: 'Applicants', render: v => <span className="td-bold">{v}</span> },
  ]

  const held = q => (editing ? (editing.quotas?.[q]?.total ?? 0) - (editing.quotas?.[q]?.available ?? 0) : 0)

  return (
    <>
      <PageHeader
        title="Events & Stall Inventory"
        desc={isManager ? `Exhibitions in ${districtName(myDistrict)} and their General, EWS and Sponsored stall quotas.` : 'Exhibitions in every district and their stall quotas.'}
      />
      <Tabs value={tab} onChange={v => { setTab(v); setPage(1) }} tabs={[{ value: 'active', label: 'Events' }, { value: 'trash', label: 'Deleted' }]} />
      <DataTable
        columns={columns}
        rows={data}
        loading={loading}
        error={error}
        onRetry={refetch}
        meta={meta}
        onPage={setPage}
        onPageSize={n => { setLimit(n); setPage(1) }}
        sort={sort}
        onSort={(key, order) => setSort({ key, order })}
        emptyText={trash ? 'No deleted events' : 'No events yet'}
        toolbar={
          <>
            <div className="a-search-wrap">
              <Search className="a-search-icon" size={16} />
              <input className="a-search" placeholder="Search title or venue…" value={search} onChange={e => { setSearch(e.target.value); setPage(1) }} aria-label="Search" />
            </div>
            <select className="a-select" value={phase} onChange={e => { setPhase(e.target.value); setPage(1) }} aria-label="Filter by phase">
              <option value="">Any time</option>
              {Object.entries(PHASE).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </select>
            <select className="a-select" value={status} onChange={e => { setStatus(e.target.value); setPage(1) }} aria-label="Filter by status">
              <option value="">All statuses</option>
              {Object.entries(EVENT_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </select>
            {!isManager && (
              <select className="a-select" value={district} onChange={e => { setDistrict(e.target.value); setPage(1) }} aria-label="Filter by district">
                <option value="">All districts</option>
                {districts.map(d => <option key={d.id} value={d.id}>{d.name_en}</option>)}
              </select>
            )}
            <div className="a-toolbar-right">
              <button type="button" className="a-btn a-btn-ghost" onClick={refetch}><RefreshCw size={16} /> Refresh</button>
              {!trash && <button type="button" className="a-btn a-btn-primary" onClick={openNew}><Plus size={16} /> New event</button>}
            </div>
          </>
        }
        actions={row => trash ? (
          <button type="button" className="a-action-btn success" onClick={() => setConfirm({ type: 'restore', row })} title="Restore" aria-label="Restore"><RotateCcw size={15} /></button>
        ) : (
          <>
            <button type="button" className="a-action-btn" onClick={() => openEdit(row)} title="Edit" aria-label="Edit"><Pencil size={15} /></button>
            <button type="button" className="a-action-btn danger" onClick={() => setConfirm({ type: 'delete', row })} title="Delete" aria-label="Delete"><Trash2 size={15} /></button>
          </>
        )}
      />

      <Modal
        open={formOpen}
        size="lg"
        onClose={() => !saving && setFormOpen(false)}
        title={editing ? `Edit ${eventTitle(editing)}` : 'New event'}
        footer={
          <>
            <button type="button" className="a-btn a-btn-ghost" onClick={() => setFormOpen(false)} disabled={saving}>Cancel</button>
            <button type="submit" form="event-form" className="a-btn a-btn-primary" disabled={saving}>{saving ? 'Saving…' : editing ? 'Save changes' : 'Create event'}</button>
          </>
        }
      >
        <form id="event-form" className="a-form-section" onSubmit={save} noValidate>
          {!isManager && field('district_id', 'District', (
            <select id="ev-district_id" className="a-input" value={form.district_id} onChange={e => set('district_id', e.target.value)}>
              <option value="">Choose a district</option>
              {districts.filter(d => d.is_active).map(d => <option key={d.id} value={d.id}>{d.name_en}</option>)}
            </select>
          ), { required: true })}
          <div className="a-form-grid a-form-grid-2">
            {field('title_mr', 'Title (Marathi)', text('title_mr', { maxLength: 160 }), { required: true })}
            {field('title_en', 'Title (English)', text('title_en', { maxLength: 160 }))}
            {field('venue_mr', 'Venue (Marathi)', text('venue_mr', { maxLength: 200 }), { required: true })}
            {field('venue_en', 'Venue (English)', text('venue_en', { maxLength: 200 }))}
            {field('start_date', 'Start date', text('start_date', { type: 'date' }), { required: true })}
            {field('end_date', 'End date', text('end_date', { type: 'date', min: form.start_date || undefined }), { required: true })}
          </div>
          {field('description_mr', 'Description (Marathi)', <textarea id="ev-description_mr" className="a-input a-textarea" rows={3} maxLength={2000} value={form.description_mr} onChange={e => set('description_mr', e.target.value)} />)}
          {field('description_en', 'Description (English)', <textarea id="ev-description_en" className="a-input a-textarea" rows={3} maxLength={2000} value={form.description_en} onChange={e => set('description_en', e.target.value)} />)}

          <fieldset className="pt-fieldset">
            <legend>Stall inventory quotas</legend>
            <p className="a-field-note" style={{ marginTop: 0 }}>
              Public applicants book General or EWS stalls; Sponsored stalls are allocated from the Applicants page.
              A quota cannot go below the stalls already allocated; raising it moves waitlisted applicants in.
            </p>
            <div className="a-form-grid a-form-grid-3">
              {QUOTA_TYPES.map(q => field(`quotas.${q}`, QUOTA_LABEL[q], (
                <input id={`ev-quotas.${q}`} type="number" min={held(q)} max={10000} className="a-input" value={form.quotas[q]} onChange={e => setQuota(q, e.target.value)} />
              ), { note: editing ? `${held(q)} allocated` : undefined }))}
            </div>
          </fieldset>

          <PortalImageField id="ev-cover" label="Cover image" value={form.cover} onChange={v => set('cover', v)} error={errors.cover_media_id} hint="Shown on the event card and booking page." />

          <div className="a-form-grid a-form-grid-2">
            {field('status', 'Status', (
              <select id="ev-status" className="a-input" value={form.status} onChange={e => set('status', e.target.value)}>
                {Object.entries(EVENT_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
              </select>
            ), { note: 'Only published events appear on the website.' })}
            <div className="a-field">
              <span className="a-label">Registration</span>
              <div className="a-flex-center a-gap-2">
                <Switch on={form.registration_open} onToggle={() => set('registration_open', !form.registration_open)} />
                <span className="a-text-sm a-text-muted">{form.registration_open ? 'Open for stall bookings' : 'Closed'}</span>
              </div>
            </div>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        open={!!confirm}
        onClose={() => setConfirm(null)}
        onConfirm={runConfirm}
        loading={saving}
        title={confirm?.type === 'restore' ? 'Restore event' : 'Delete event'}
        message={`${confirm?.type === 'restore' ? 'Restore' : 'Delete'} “${eventTitle(confirm?.row)}”?`}
        subMessage={confirm?.type === 'restore' ? undefined : 'Events that already have applications cannot be deleted — set them to Cancelled instead.'}
        confirmLabel={confirm?.type === 'restore' ? 'Restore' : 'Delete'}
        busyLabel={confirm?.type === 'restore' ? 'Restoring…' : 'Deleting…'}
        tone={confirm?.type === 'restore' ? 'primary' : 'danger'}
      />
    </>
  )
}
