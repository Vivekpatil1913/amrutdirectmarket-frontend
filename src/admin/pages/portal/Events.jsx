import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { FileSpreadsheet, Pencil, Plus, RefreshCw, RotateCcw, Search, Trash2 } from 'lucide-react'
import { api, fieldErrors } from '../../api/client.js'
import { useDebounce, useList, useMutation } from '../../hooks/useApi.js'
import { useAdminAuth } from '../../context/AdminAuthContext.jsx'
import { usePortal } from '../../context/PortalContext.jsx'
import { DataTable } from '../../components/ui/DataTable.jsx'
import { ConfirmModal, Modal } from '../../components/ui/Modal.jsx'
import { Badge, Switch } from '../../components/ui/Badge.jsx'
import { EVENT_PHOTO, PortalImageField } from '../../components/ui/PortalImageField.jsx'
import { useToast } from '../../components/ui/Toast.jsx'
import { BulkImportModal } from '../../components/ui/BulkImportModal.jsx'
import { SourceBadge } from '../../components/ui/SourceBadge.jsx'
import { PageHeader, Tabs } from '../../components/ui/ViewRow.jsx'
import {
  APPROVAL, dateRange, districtName, EVENT_STATUS, eventTitle, PHASE, QUOTA_LABEL, QUOTA_TYPES, stallTotals,
} from '../../lib/portal.js'

const today = () => new Date().toISOString().slice(0, 10)
const NO_IMAGE = { media_id: null, url: '' }
const EMPTY = {
  district_id: '', title_mr: '', title_en: '', description_mr: '', description_en: '', venue_mr: '', venue_en: '',
  city_mr: '', city_en: '', start_date: '', end_date: '', event_time: '', venue_map_link: '', contact_phone: '',
  sponsor_name: '', sponsor_logo: NO_IMAGE, total_stalls: '', ews: 0, sponsored: 0,
  status: 'published', registration_open: true, cover: NO_IMAGE,
}

const isWhole = v => v !== '' && Number.isInteger(Number(v)) && Number(v) >= 0
const isHttpUrl = v => {
  try {
    return ['http:', 'https:'].includes(new URL(v).protocol)
  } catch {
    return false
  }
}

// Mirrors the server's "Create Event (Bajar Peth)" rules (backend events.service.js).
export function validateEvent(form, { needDistrict }) {
  const e = {}
  if (needDistrict && !form.district_id) e.district_id = 'Choose the district'
  if (!form.title_mr.trim()) e.title_mr = 'Event name is required'
  if (!form.start_date) e.start_date = 'From date is required'
  if (!form.end_date) e.end_date = 'To date is required'
  else if (form.start_date && form.end_date < form.start_date) e.end_date = 'The to date cannot be before the from date'
  if (!form.venue_mr.trim()) e.venue_mr = 'Event venue is required'
  if (!form.venue_map_link.trim()) e.venue_map_link = 'Venue map link is required'
  else if (!isHttpUrl(form.venue_map_link.trim())) e.venue_map_link = 'Enter a valid http(s) link'
  if (!isWhole(form.total_stalls) || Number(form.total_stalls) < 1) e.total_stalls = 'Enter the number of stalls (at least 1)'
  for (const q of ['ews', 'sponsored']) if (!isWhole(form[q])) e[`quotas.${q}`] = 'Enter a whole number (0 or more)'
  if (!e.total_stalls && !e['quotas.ews'] && !e['quotas.sponsored'] && Number(form.ews) + Number(form.sponsored) > Number(form.total_stalls)) {
    e['quotas.ews'] = 'Reserved and sponsored stalls cannot exceed the stall availability'
  }
  if (!form.event_time.trim()) e.event_time = 'Time of event is required'
  if (!/^[6-9]\d{9}$/.test(form.contact_phone.replace(/[\s-]/g, '').replace(/^\+91/, ''))) e.contact_phone = 'Enter a valid 10-digit mobile number'
  return e
}

// "Create Event (Bajar Peth)": district managers create their district's
// events, which reach the website once approved by a divisional manager or
// super admin; those two
// admins manage every district's events (theirs need no approval).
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
  const [approval, setApproval] = useState('')
  const [source, setSource] = useState('')
  const [district, setDistrict] = useState('')
  const [sort, setSort] = useState({ key: 'start_date', order: 'desc' })
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(EMPTY)
  const [errors, setErrors] = useState({})
  const [confirm, setConfirm] = useState(null)
  const [importing, setImporting] = useState(false)
  const { mutate, loading: saving } = useMutation()
  const debounced = useDebounce(search)
  const trash = tab === 'trash'

  const { data, meta, loading, error, refetch } = useList('/admin/events', {
    page, limit, search: debounced, phase, approval, source, district, sort: sort.key, order: sort.order, trash: trash ? 'true' : '',
  })

  const set = (k, v) => {
    setForm(f => ({ ...f, [k]: v }))
    setErrors(e => ({ ...e, [k]: undefined, ...(k === 'ews' || k === 'sponsored' ? { [`quotas.${k}`]: undefined } : {}) }))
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
    const total = q => row.quotas?.[q]?.total ?? 0
    setForm({
      district_id: row.district_id, title_mr: row.title_mr, title_en: row.title_en,
      description_mr: row.description_mr, description_en: row.description_en, venue_mr: row.venue_mr, venue_en: row.venue_en,
      city_mr: row.city_mr, city_en: row.city_en, start_date: row.start_date, end_date: row.end_date, event_time: row.event_time,
      venue_map_link: row.venue_map_link, contact_phone: row.contact_phone, sponsor_name: row.sponsor_name,
      sponsor_logo: { media_id: row.sponsor_logo_media_id, url: row.sponsor_logo_url || '' },
      total_stalls: String(QUOTA_TYPES.reduce((n, q) => n + total(q), 0)), ews: total('ews'), sponsored: total('sponsored'),
      status: row.status, registration_open: row.registration_open,
      cover: { media_id: row.cover_media_id, url: row.cover_url || '' },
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
    const { cover, sponsor_logo, ews, sponsored, ...rest } = form
    const body = {
      ...rest,
      district_id: isManager ? null : Number(form.district_id),
      cover_media_id: cover.media_id,
      sponsor_logo_media_id: sponsor_logo.media_id,
      total_stalls: Number(form.total_stalls),
      quotas: { ews: Number(ews), sponsored: Number(sponsored) },
    }
    await mutate(async () => {
      try {
        if (editing) await api.put(`/admin/events/${editing.id}`, body)
        else await api.post('/admin/events', body)
        toast.show(
          isManager ? 'Event sent for approval' : editing ? 'Event updated' : 'Event created',
          'ok'
        )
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
          <span className="pt-title-line"><span className="td-bold">{eventTitle(r)}</span><SourceBadge record={r} /></span>
          <span className="a-row-sub">
            {[r.venue_en || r.venue_mr, r.city_en || r.city_mr, isManager ? '' : r.district_name_en].filter(Boolean).join(' · ')}
          </span>
        </>
      ),
    },
    {
      key: 'start_date',
      label: 'Dates',
      sortable: true,
      render: (_, r) => (
        <>
          <span className="a-text-sm">{dateRange(r.start_date, r.end_date)}</span>
          {r.event_time && <span className="a-row-sub">{r.event_time}</span>}
        </>
      ),
    },
    {
      key: 'approval_status',
      label: 'Approval',
      render: (v, r) => (
        <>
          <Badge tone={APPROVAL[v].tone}>{APPROVAL[v].label}</Badge>
          {v === 'rejected' && r.review_note && <span className="a-row-sub td-truncate" title={r.review_note}>{r.review_note}</span>}
        </>
      ),
    },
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
  const general = Math.max(0, Number(form.total_stalls || 0) - Number(form.ews || 0) - Number(form.sponsored || 0))
  const title = isManager ? 'Create Event (Bajar Peth)' : 'Events & Stall Inventory'

  return (
    <>
      <PageHeader
        title={title}
        desc={isManager
          ? `Create the Bajar Peth events of ${districtName(myDistrict)}. A new or edited event appears on the website for stall bookings once it is approved.`
          : 'Bajar Peth events in every district, their approval and stall availability.'}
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
              <input className="a-search" placeholder="Search name or venue…" value={search} onChange={e => { setSearch(e.target.value); setPage(1) }} aria-label="Search" />
            </div>
            <select className="a-select" value={approval} onChange={e => { setApproval(e.target.value); setPage(1) }} aria-label="Filter by approval">
              <option value="">Any approval</option>
              {Object.entries(APPROVAL).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </select>
            <select className="a-select" value={source} onChange={e => { setSource(e.target.value); setPage(1) }} aria-label="Filter by source">
              <option value="">All sources</option>
              <option value="bulk_import">Bulk imported</option>
              <option value="manual">Manual entry</option>
            </select>
            <select className="a-select" value={phase} onChange={e => { setPhase(e.target.value); setPage(1) }} aria-label="Filter by phase">
              <option value="">Any time</option>
              {Object.entries(PHASE).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </select>
            {!isManager && (
              <select className="a-select" value={district} onChange={e => { setDistrict(e.target.value); setPage(1) }} aria-label="Filter by district">
                <option value="">All districts</option>
                {districts.map(d => <option key={d.id} value={d.id}>{d.name_en}</option>)}
              </select>
            )}
            <div className="a-toolbar-right">
              <button type="button" className="a-btn a-btn-ghost" onClick={refetch}><RefreshCw size={16} /> Refresh</button>
              {!trash && <button type="button" className="a-btn a-btn-secondary" onClick={() => setImporting(true)}><FileSpreadsheet size={16} /> Bulk Import Events</button>}
              {!trash && <button type="button" className="a-btn a-btn-primary" onClick={openNew}><Plus size={16} /> Create event</button>}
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
        title={editing ? `Edit ${eventTitle(editing)}` : 'Create Event (Bajar Peth)'}
        footer={
          <>
            <button type="button" className="a-btn a-btn-ghost" onClick={() => setFormOpen(false)} disabled={saving}>Cancel</button>
            <button type="submit" form="event-form" className="a-btn a-btn-primary" disabled={saving}>
              {saving ? 'Saving…' : isManager ? 'Submit for approval' : editing ? 'Save changes' : 'Create event'}
            </button>
          </>
        }
      >
        <form id="event-form" className="a-form-section" onSubmit={save} noValidate>
          {isManager && editing?.approval_status === 'approved' && (
            <p className="a-notice a-notice-warn">Saving changes sends this event back for approval; it leaves the website until a super admin approves it again. Bookings already made are kept.</p>
          )}
          {editing?.approval_status === 'rejected' && editing.review_note && (
            <p className="a-notice a-notice-bad">Rejected: {editing.review_note}</p>
          )}
          <div className="a-form-grid a-form-grid-2">
            {field('title_mr', 'Event name (Marathi)', text('title_mr', { maxLength: 160 }), { required: true })}
            {field('title_en', 'Event name (English)', text('title_en', { maxLength: 160 }))}
            {field('start_date', 'From date', text('start_date', { type: 'date' }), { required: true })}
            {field('end_date', 'To date', text('end_date', { type: 'date', min: form.start_date || undefined }), { required: true })}
            {field('venue_mr', 'Event venue (Marathi)', text('venue_mr', { maxLength: 200 }), { required: true })}
            {field('venue_en', 'Event venue (English)', text('venue_en', { maxLength: 200 }))}
            {isManager
              ? field('district_id', 'District name', <input id="ev-district_id" className="a-input" value={districtName(myDistrict)} readOnly />, { required: true, note: 'Your district' })
              : field('district_id', 'District name', (
                <select id="ev-district_id" className="a-input" value={form.district_id} onChange={e => set('district_id', e.target.value)}>
                  <option value="">Choose a district</option>
                  {districts.filter(d => d.is_active).map(d => <option key={d.id} value={d.id}>{d.name_en}</option>)}
                </select>
              ), { required: true })}
            {field('city_mr', 'City / taluka', text('city_mr', { maxLength: 100 }), { note: 'Shown on the event card' })}
            {field('venue_map_link', 'Venue map link', text('venue_map_link', { type: 'url', maxLength: 500, placeholder: 'https://maps.google.com/…' }), { required: true })}
            {field('event_time', 'Time of event', text('event_time', { maxLength: 80, placeholder: 'e.g. 10:00 AM – 8:00 PM' }), { required: true })}
            {field('contact_phone', 'Mobile number', text('contact_phone', { type: 'tel', inputMode: 'numeric', maxLength: 14 }), { required: true, note: 'Contact for stall enquiries' })}
            {field('sponsor_name', 'Sponsor name', text('sponsor_name', { maxLength: 150 }))}
          </div>

          <div className="a-form-grid a-form-grid-2">
            <PortalImageField id="ev-sponsor_logo" label="Sponsor logo" value={form.sponsor_logo} onChange={v => set('sponsor_logo', v)} error={errors.sponsor_logo_media_id} hint="Shown in the sponsors marquee once the event is approved." />
            <PortalImageField id="ev-cover" label="Upload event photo" value={form.cover} onChange={v => set('cover', v)} error={errors.cover_media_id} maxMb={EVENT_PHOTO.maxMb} types={EVENT_PHOTO.accept} typesLabel={EVENT_PHOTO.label} uploadPath={EVENT_PHOTO.uploadPath} hint={`${EVENT_PHOTO.hint}. HEIC / HEIF photos are converted to JPEG. Shown on the event cards, highlights, booking popup and success stories; without one the AMRUT Bajar Peth banner is used.`} />
          </div>

          <fieldset className="pt-fieldset">
            <legend>Stall availability</legend>
            <div className="a-form-grid a-form-grid-3">
              {field('total_stalls', 'Stall availability', (
                <input id="ev-total_stalls" type="number" min={1} max={10000} className="a-input" value={form.total_stalls} onChange={e => set('total_stalls', e.target.value)} />
              ), { required: true, note: `${general} general stall(s)${editing ? ` · ${held('general')} booked` : ''}` })}
              {field('quotas.ews', `of which ${QUOTA_LABEL.ews}`, (
                <input id="ev-quotas.ews" type="number" min={held('ews')} max={10000} className="a-input" value={form.ews} onChange={e => set('ews', e.target.value)} />
              ), { note: editing ? `${held('ews')} booked` : 'For EWS / reserved categories' })}
              {field('quotas.sponsored', `of which ${QUOTA_LABEL.sponsored}`, (
                <input id="ev-quotas.sponsored" type="number" min={held('sponsored')} max={10000} className="a-input" value={form.sponsored} onChange={e => set('sponsored', e.target.value)} />
              ), { note: editing ? `${held('sponsored')} allocated` : 'Allocated from Applicants' })}
            </div>
            {errors['quotas.general'] && <span className="a-field-error">{errors['quotas.general']}</span>}
            <p className="a-field-note">The website shows the stalls still free on the event card and counts down with every booking.</p>
          </fieldset>

          {field('description_mr', 'Event highlights / description (Marathi)', <textarea id="ev-description_mr" className="a-input a-textarea" rows={3} maxLength={2000} value={form.description_mr} onChange={e => set('description_mr', e.target.value)} />)}
          {field('description_en', 'Event highlights / description (English)', <textarea id="ev-description_en" className="a-input a-textarea" rows={3} maxLength={2000} value={form.description_en} onChange={e => set('description_en', e.target.value)} />)}

          <div className="a-form-grid a-form-grid-2">
            {field('status', 'Status', (
              <select id="ev-status" className="a-input" value={form.status} onChange={e => set('status', e.target.value)}>
                {Object.entries(EVENT_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
              </select>
            ), { note: 'Published and approved events appear on the website.' })}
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

      <BulkImportModal
        open={importing}
        onClose={() => setImporting(false)}
        onImported={s => { toast.show(`${s.imported} event(s) imported`, 'ok'); refetch() }}
        title="Bulk Import Events"
        noun="events"
        importPath="/admin/events/import"
        templatePath="/admin/events/import/template"
        templateName="bajar-peth-events-template.xlsx"
        sheetName="Events"
        intro={(
          <p className="a-field-note" style={{ marginTop: 0 }}>
            Create many events at once from an Excel sheet with the same fields as <strong>Create event</strong>.
            {isManager
              ? ` Events are created in ${districtName(myDistrict)} and sent for approval.`
              : ' Your events are approved at once.'}
            {' '}The same event name and venue may repeat on <em>different</em> dates; a row matching an existing event on the same or overlapping dates is skipped as a duplicate.
          </p>
        )}
      />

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
