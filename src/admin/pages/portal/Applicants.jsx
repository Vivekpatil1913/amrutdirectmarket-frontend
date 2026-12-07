import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { BadgeCheck, Download, Eye, FileSpreadsheet, FileText, KeyRound, Plus, RefreshCw, Search, Trash2 } from 'lucide-react'
import { api, fieldErrors } from '../../api/client.js'
import { useDebounce, useList, useMutation, useResource } from '../../hooks/useApi.js'
import { useAdminAuth } from '../../context/AdminAuthContext.jsx'
import { usePortal } from '../../context/PortalContext.jsx'
import { DataTable } from '../../components/ui/DataTable.jsx'
import { ConfirmModal, Modal } from '../../components/ui/Modal.jsx'
import { Badge, Switch } from '../../components/ui/Badge.jsx'
import { useToast } from '../../components/ui/Toast.jsx'
import { BulkImportModal } from '../../components/ui/BulkImportModal.jsx'
import { ENTRY_SOURCE_LABEL, SourceBadge } from '../../components/ui/SourceBadge.jsx'
import { PageHeader, ViewRow } from '../../components/ui/ViewRow.jsx'
import { fmtStamp } from '../../lib/format.js'
import { CASTE_LABEL, dateRange, EWS_ELIGIBLE, eventTitle, QUOTA_LABEL, QUOTA_TYPES, REG_STATUS } from '../../lib/portal.js'
import { digitsOnly, isValidAadhaar, isValidPhone, normalizePhone, normalizeUdyam, UDYAM_RE } from '../../../lib/vendorRules.js'

export const RegBadge = ({ status }) => <Badge tone={REG_STATUS[status]?.tone}>{REG_STATUS[status]?.label ?? status}</Badge>

// Status changes offered from each status. Moves into Pending / Approved take
// a stall (refused by the server when none is free); moves out release one.
const NEXT = {
  pending: ['approved', 'waitlisted', 'rejected', 'cancelled'],
  approved: ['pending', 'rejected', 'cancelled'],
  waitlisted: ['approved', 'pending', 'rejected', 'cancelled'],
  rejected: ['pending', 'waitlisted'],
  cancelled: ['pending', 'waitlisted'],
}
const ACTION_LABEL = { approved: 'Approve', pending: 'Back to pending', waitlisted: 'Move to waitlist', rejected: 'Reject', cancelled: 'Cancel booking' }

const EMPTY_NEW = {
  event_id: '', quota_type: 'sponsored', name: '', business_name: '', nature_of_business: '', product_categories: [],
  aadhaar: '', udyam_number: '', caste_category: 'open', caste_name: '', phone: '', email: '', dm_notes: '',
}

// The applicant-entry rules (backend registrations.schema.js, manager mode);
// `phoneRequired` follows the form builder.
export function validateNew(f, { phoneRequired = true } = {}) {
  const e = {}
  if (!f.event_id) e.event_id = 'Choose an event'
  if (f.name.trim().length < 2) e.name = 'Name must contain at least 2 characters'
  if (f.business_name.trim().length < 2) e.business_name = 'Business name is required'
  if (!f.nature_of_business) e.nature_of_business = 'Choose the nature of business'
  if (!f.product_categories.length) e.product_categories = 'Choose at least one product category'
  if (!isValidAadhaar(f.aadhaar)) e.aadhaar = 'Enter a valid 12-digit Aadhaar number (digits only)'
  if (f.udyam_number && !UDYAM_RE.test(normalizeUdyam(f.udyam_number))) e.udyam_number = 'Enter a valid Udyam number (UDYAM-XX-00-0000000)'
  if (EWS_ELIGIBLE.includes(f.caste_category) && f.caste_name.trim().length < 2) e.caste_name = 'Caste name is required for EWS / reserved categories'
  if (f.phone ? !isValidPhone(f.phone) : phoneRequired) e.phone = 'Enter a valid 10-digit mobile number'
  if (f.quota_type === 'ews' && !EWS_ELIGIBLE.includes(f.caste_category)) e.quota_type = 'EWS stalls need an eligible category'
  return e
}

const FILE_LABEL = { caste_certificate: 'Caste certificate' }
const answer = v => (Array.isArray(v) ? v.join(', ') : typeof v === 'boolean' ? (v ? 'Yes' : 'No') : String(v ?? ''))

function Detail({ id, onClose, onChanged }) {
  const toast = useToast()
  const { can } = useAdminAuth()
  const { data: r, setData, loading, error } = useResource(id ? `/admin/registrations/${id}` : null)
  const [notes, setNotes] = useState('')
  const [aadhaar, setAadhaar] = useState('')
  const { mutate, loading: busy } = useMutation()

  useEffect(() => {
    setNotes(r?.dm_notes ?? '')
    setAadhaar('')
  }, [r?.id, r?.dm_notes])

  async function patch(body, done) {
    await mutate(async () => {
      try {
        const res = await api.patch(`/admin/registrations/${id}`, body)
        setData(res.data)
        const promoted = res.data.promoted_ids?.length
        toast.show(done + (promoted ? ` — ${promoted} waitlisted applicant(s) moved into the freed stall` : ''), 'ok')
        onChanged()
      } catch (err) {
        toast.show(err.message, 'bad')
      }
    })
  }

  async function reveal() {
    try {
      const res = await api.post(`/admin/registrations/${id}/reveal-aadhaar`)
      setAadhaar(res.data.aadhaar)
    } catch (err) {
      toast.show(err.message, 'bad')
    }
  }

  async function download(key) {
    try {
      await api.download(`/admin/registrations/${id}/files/${key}`, `${r.reference_no}-${key}`)
    } catch (err) {
      toast.show(err.message, 'bad')
    }
  }

  const extra = Object.entries(r?.extra ?? {})
  const files = Object.entries(r?.files ?? {})
  return (
    <Modal open={!!id} onClose={onClose} title={r ? `${r.reference_no} · ${r.name}` : 'Application'} size="lg">
      {loading && !r ? <p className="a-text-muted">Loading…</p> : error ? <p className="a-field-error">{error}</p> : r && (
        <>
          <div className="a-flex-between a-gap-2" style={{ flexWrap: 'wrap', marginBottom: '1rem' }}>
            <div className="a-flex-center a-gap-2">
              <RegBadge status={r.status} />
              <Badge tone="info">{QUOTA_LABEL[r.quota_type]}</Badge>
              {r.waitlist_position && <Badge tone="neutral">#{r.waitlist_position} on the waitlist</Badge>}
            </div>
            <div className="a-flex a-gap-2" style={{ flexWrap: 'wrap' }}>
              {NEXT[r.status].map(s => (
                <button key={s} type="button" disabled={busy}
                  className={`a-btn a-btn-sm ${s === 'approved' ? 'a-btn-primary' : s === 'rejected' || s === 'cancelled' ? 'a-btn-danger' : 'a-btn-secondary'}`}
                  onClick={() => patch({ status: s }, `Application ${REG_STATUS[s].label.toLowerCase()}`)}>
                  {ACTION_LABEL[s]}
                </button>
              ))}
            </div>
          </div>
          <div className="a-detail-grid">
            <div>
              <ViewRow label="Event">{r.event_title_en || r.event_title_mr} · {r.district_name_en}</ViewRow>
              <ViewRow label="Business">{r.business_name}</ViewRow>
              <ViewRow label="Nature of business">{r.nature_of_business}</ViewRow>
              <ViewRow label="Product categories" empty={!r.category_label}>{r.category_label}</ViewRow>
              <ViewRow label="Caste category">{CASTE_LABEL[r.caste_category] ?? r.caste_category}</ViewRow>
              <ViewRow label="Caste name" empty={!r.caste_name}>{r.caste_name}</ViewRow>
              <ViewRow label="Mobile" empty={!r.phone}>
                {r.phone} {r.source === 'manager' && <Badge tone="neutral">Entered by manager</Badge>}
              </ViewRow>
              <ViewRow label="Email" empty={!r.email}>{r.email}</ViewRow>
              {extra.map(([k, v]) => <ViewRow key={k} label={k.replace(/_/g, ' ')} empty={answer(v) === ''}>{answer(v)}</ViewRow>)}
              {files.length > 0 && (
                <ViewRow label="Documents">
                  <ul className="pt-files">
                    {files.map(([k, f]) => (
                      <li key={k}>
                        <FileText size={14} /> <span>{FILE_LABEL[k] ?? k.replace(/_/g, ' ')}</span>
                        <span className="a-text-muted a-text-sm">{f.original_name} · {Math.max(1, Math.round(f.size_bytes / 1024))} KB</span>
                        <button type="button" className="a-btn a-btn-ghost a-btn-sm" onClick={() => download(k)} title="Downloads are recorded in the activity log">
                          <Download size={14} /> Download
                        </button>
                      </li>
                    ))}
                  </ul>
                </ViewRow>
              )}
            </div>
            <div>
              <ViewRow label="Aadhaar">
                <span className="pt-mono">{aadhaar || r.aadhaar_masked}</span>
                {can('superadmin') && !aadhaar && (
                  <button type="button" className="a-btn a-btn-ghost a-btn-sm" onClick={reveal} title="Shows the full number; the view is recorded in the activity log">
                    <KeyRound size={14} /> Reveal
                  </button>
                )}
              </ViewRow>
              {r.udyam_number && (
                <ViewRow label="Udyam number">
                  <span className="pt-mono">{r.udyam_number}</span>
                  <div className="a-flex-center a-gap-2 a-mt-1">
                    <Switch on={r.udyam_verified} disabled={busy} label="Udyam verified" onToggle={() => patch({ udyam_verified: !r.udyam_verified }, r.udyam_verified ? 'Udyam marked unverified' : 'Udyam marked verified')} />
                    <span className="a-text-sm">{r.udyam_verified ? <><BadgeCheck size={14} /> Verified</> : 'Not verified yet'}</span>
                  </div>
                </ViewRow>
              )}
              <ViewRow label="Applied">{fmtStamp(r.created_at)}</ViewRow>
              <ViewRow label="Source">
                <span className="pt-title-line">
                  {ENTRY_SOURCE_LABEL[r.entry_source] ?? 'Manual entry'}
                  <SourceBadge record={r} />
                  {r.import_batch && <span className="pt-mono a-text-sm">{r.import_batch}</span>}
                </span>
              </ViewRow>
              <ViewRow label="Last reviewed" empty={!r.reviewed_at}>{fmtStamp(r.reviewed_at)} · {r.reviewed_by_name}</ViewRow>
              <div className="a-field a-mt-1">
                <label className="a-label" htmlFor="ap-notes">Manager notes</label>
                <textarea id="ap-notes" className="a-input a-textarea" rows={3} maxLength={2000} value={notes} onChange={e => setNotes(e.target.value)} />
                <button type="button" className="a-btn a-btn-secondary a-btn-sm a-mt-1" disabled={busy || notes === r.dm_notes} onClick={() => patch({ dm_notes: notes }, 'Notes saved')}>Save notes</button>
              </div>
            </div>
          </div>
        </>
      )}
    </Modal>
  )
}

// Real-time applicant CRM: every application in the manager's district
// (all districts for a super admin), filterable by event, status and quota.
export default function Applicants() {
  const toast = useToast()
  const { isManager } = useAdminAuth()
  const { districts } = usePortal()
  const [params] = useSearchParams()
  const [page, setPage] = useState(1)
  const [limit, setLimit] = useState(10)
  const [search, setSearch] = useState('')
  const [event, setEvent] = useState(params.get('event') || '')
  const [status, setStatus] = useState(params.get('status') || '')
  const [quota, setQuota] = useState('')
  const [source, setSource] = useState('')
  const [district, setDistrict] = useState('')
  const [sort, setSort] = useState({ key: 'created_at', order: 'desc' })
  const [viewing, setViewing] = useState(null)
  const [confirm, setConfirm] = useState(null)
  const [adding, setAdding] = useState(false)
  const [form, setForm] = useState(EMPTY_NEW)
  const [errors, setErrors] = useState({})
  const [importing, setImporting] = useState(false)
  const [importEvent, setImportEvent] = useState('')
  const { mutate, loading: busy } = useMutation()
  const debounced = useDebounce(search)

  const events = useResource('/admin/events?limit=100&sort=start_date&order=desc')
  const categories = useResource('/public/categories')
  const bookingForm = useResource('/public/forms/vendor_registration')
  const formField = key => bookingForm.data?.fields?.find(f => f.key === key)
  const natures = formField('nature_of_business')?.options ?? []
  const phoneRequired = formField('phone') ? formField('phone').enabled !== false && formField('phone').required : true
  const { data, meta, loading, error, refetch } = useList('/admin/registrations', {
    page, limit, search: debounced, event, status, quota, source, district, sort: sort.key, order: sort.order,
  })

  // New applications keep arriving; refresh the list every 30 seconds.
  useEffect(() => {
    const timer = window.setInterval(() => document.visibilityState !== 'hidden' && refetch(), 30000)
    return () => window.clearInterval(timer)
  }, [refetch])

  const reset = fn => v => { fn(v); setPage(1) }
  const setF = (k, v) => {
    setForm(f => ({ ...f, [k]: v }))
    setErrors(e => ({ ...e, [k]: undefined }))
  }

  async function addApplicant(e) {
    e.preventDefault()
    const errs = validateNew(form, { phoneRequired })
    if (Object.keys(errs).length) {
      setErrors(errs)
      return
    }
    await mutate(async () => {
      try {
        const res = await api.post('/admin/registrations', {
          ...form,
          event_id: Number(form.event_id),
          product_categories: form.product_categories.map(Number),
          aadhaar: digitsOnly(form.aadhaar),
          phone: normalizePhone(form.phone),
          udyam_number: normalizeUdyam(form.udyam_number),
          caste_name: EWS_ELIGIBLE.includes(form.caste_category) ? form.caste_name.trim() : '',
        })
        toast.show(`Added ${res.data.reference_no} (${REG_STATUS[res.data.status].label})`, 'ok')
        setAdding(false)
        setForm(EMPTY_NEW)
        refetch()
      } catch (err) {
        setErrors(fieldErrors(err))
        toast.show(err.details?.[0]?.message || err.message, 'bad')
      }
    })
  }

  async function remove() {
    await mutate(async () => {
      try {
        await api.del(`/admin/registrations/${confirm.id}`)
        toast.show('Application deleted; its stall was released', 'ok')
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
      label: 'Applicant',
      sortable: true,
      render: (v, r) => (
        <>
          <span className="pt-title-line"><span className="td-bold">{v}</span><SourceBadge record={r} /></span>
          <span className="a-row-sub">{r.business_name} · {r.phone}</span>
        </>
      ),
    },
    { key: 'reference_no', label: 'Reference', render: v => <span className="pt-mono a-text-sm">{v}</span> },
    { key: 'event_id', label: 'Event', render: (_, r) => <span className="a-text-sm">{r.event_title_en || r.event_title_mr}{isManager ? '' : ` · ${r.district_name_en}`}</span> },
    { key: 'quota_type', label: 'Stall', render: v => QUOTA_LABEL[v] },
    { key: 'aadhaar_masked', label: 'Aadhaar', render: v => <span className="pt-mono a-text-sm">{v}</span> },
    {
      key: 'caste_category',
      label: 'Category',
      render: (v, r) => (
        <span className="a-flex-center a-gap-1">
          {CASTE_LABEL[v] ?? v}
          {r.files?.caste_certificate && <FileText size={14} aria-label="Caste certificate uploaded" />}
        </span>
      ),
    },
    { key: 'status', label: 'Status', sortable: true, render: v => <RegBadge status={v} /> },
    { key: 'created_at', label: 'Applied', sortable: true, render: v => <span className="a-text-sm">{fmtStamp(v)}</span> },
  ]

  const field = (key, label, input, required = true) => (
    <div className={`a-field ${errors[key] ? 'has-error' : ''}`}>
      <label className={`a-label ${required ? 'a-label-required' : ''}`} htmlFor={`na-${key}`}>{label}</label>
      {input}
      {errors[key] && <span className="a-field-error">{errors[key]}</span>}
    </div>
  )
  const input = (key, props = {}) => <input id={`na-${key}`} className="a-input" value={form[key]} onChange={e => setF(key, e.target.value)} {...props} />

  return (
    <>
      <PageHeader title="Applicants" desc="Stall applications in real time. Approving, rejecting or waitlisting keeps the stall inventory exact." />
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
        emptyText="No applications match these filters"
        toolbar={
          <>
            <div className="a-search-wrap">
              <Search className="a-search-icon" size={16} />
              <input className="a-search" placeholder="Search name, business, phone, reference…" value={search} onChange={e => reset(setSearch)(e.target.value)} aria-label="Search" />
            </div>
            <select className="a-select" value={event} onChange={e => reset(setEvent)(e.target.value)} aria-label="Filter by event">
              <option value="">All events</option>
              {(events.data || []).map(ev => <option key={ev.id} value={ev.id}>{eventTitle(ev)}</option>)}
            </select>
            <select className="a-select" value={status} onChange={e => reset(setStatus)(e.target.value)} aria-label="Filter by status">
              <option value="">All statuses</option>
              {Object.entries(REG_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </select>
            <select className="a-select" value={source} onChange={e => reset(setSource)(e.target.value)} aria-label="Filter by source">
              <option value="">All sources</option>
              <option value="bulk_import">Bulk imported</option>
              <option value="manual">Manual entry</option>
              <option value="online">Online booking</option>
            </select>
            <select className="a-select" value={quota} onChange={e => reset(setQuota)(e.target.value)} aria-label="Filter by stall type">
              <option value="">All stall types</option>
              {QUOTA_TYPES.map(q => <option key={q} value={q}>{QUOTA_LABEL[q]}</option>)}
            </select>
            {!isManager && (
              <select className="a-select" value={district} onChange={e => reset(setDistrict)(e.target.value)} aria-label="Filter by district">
                <option value="">All districts</option>
                {districts.map(d => <option key={d.id} value={d.id}>{d.name_en}</option>)}
              </select>
            )}
            <div className="a-toolbar-right">
              <button type="button" className="a-btn a-btn-ghost" onClick={refetch}><RefreshCw size={16} /> Refresh</button>
              <button type="button" className="a-btn a-btn-secondary" onClick={() => { setImportEvent(event || ''); setImporting(true) }}><FileSpreadsheet size={16} /> Bulk Import Applicants</button>
              <button type="button" className="a-btn a-btn-primary" onClick={() => { setForm(EMPTY_NEW); setErrors({}); setAdding(true) }}><Plus size={16} /> Add applicant</button>
            </div>
          </>
        }
        actions={row => (
          <>
            <button type="button" className="a-action-btn" onClick={() => setViewing(row.id)} title="View" aria-label="View"><Eye size={15} /></button>
            <button type="button" className="a-action-btn danger" onClick={() => setConfirm(row)} title="Delete" aria-label="Delete"><Trash2 size={15} /></button>
          </>
        )}
      />

      <Detail id={viewing} onClose={() => setViewing(null)} onChanged={refetch} />

      <Modal
        open={adding}
        size="lg"
        onClose={() => !busy && setAdding(false)}
        title="Add an applicant"
        footer={
          <>
            <button type="button" className="a-btn a-btn-ghost" onClick={() => setAdding(false)} disabled={busy}>Cancel</button>
            <button type="submit" form="new-applicant" className="a-btn a-btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Add applicant'}</button>
          </>
        }
      >
        <form id="new-applicant" className="a-form-section" onSubmit={addApplicant} noValidate>
          <p className="a-field-note" style={{ marginTop: 0 }}>
            For applicants you have verified in person — typically a sponsor’s nominee for a Sponsored stall. Check their documents offline.
          </p>
          <div className="a-form-grid a-form-grid-2">
            {field('event_id', 'Event', (
              <select id="na-event_id" className="a-input" value={form.event_id} onChange={e => setF('event_id', e.target.value)}>
                <option value="">Choose an event</option>
                {(events.data || []).filter(ev => ev.status !== 'cancelled').map(ev => <option key={ev.id} value={ev.id}>{eventTitle(ev)}</option>)}
              </select>
            ))}
            {field('quota_type', 'Stall type', (
              <select id="na-quota_type" className="a-input" value={form.quota_type} onChange={e => setF('quota_type', e.target.value)}>
                {QUOTA_TYPES.map(q => <option key={q} value={q}>{QUOTA_LABEL[q]}</option>)}
              </select>
            ))}
            {field('name', 'Full name', input('name', { maxLength: 100 }))}
            {field('business_name', 'Business name', input('business_name', { maxLength: 150 }))}
            {field('nature_of_business', 'Nature of business', (
              <select id="na-nature_of_business" className="a-input" value={form.nature_of_business} onChange={e => setF('nature_of_business', e.target.value)}>
                <option value="">Choose</option>
                {natures.map(o => <option key={o.value} value={o.value}>{o.label_en || o.label_mr}</option>)}
              </select>
            ))}
            {field('aadhaar', 'Aadhaar number', input('aadhaar', { inputMode: 'numeric', maxLength: 12, autoComplete: 'off', onChange: e => setF('aadhaar', digitsOnly(e.target.value).slice(0, 12)) }))}
            {field('caste_category', 'Caste category', (
              <select id="na-caste_category" className="a-input" value={form.caste_category} onChange={e => setF('caste_category', e.target.value)}>
                {Object.entries(CASTE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            ))}
            {EWS_ELIGIBLE.includes(form.caste_category) && field('caste_name', 'Caste name', input('caste_name', { maxLength: 100 }))}
            {field('phone', 'Mobile number', input('phone', { type: 'tel', maxLength: 14 }), phoneRequired)}
            {field('udyam_number', 'Udyam Registration Number', input('udyam_number', { maxLength: 24, placeholder: 'UDYAM-MH-00-0000000' }), false)}
            {field('email', 'Email', input('email', { type: 'email', maxLength: 160 }), false)}
          </div>
          <fieldset className={`pt-fieldset ${errors.product_categories ? 'has-error' : ''}`} aria-describedby={errors.product_categories ? 'na-cats-error' : undefined}>
            <legend className="a-label-required">Product categories</legend>
            <div className="pt-checks">
              {(categories.data || []).map(c => (
                <label key={c.id} className="a-flex-center a-gap-1">
                  <input
                    type="checkbox"
                    checked={form.product_categories.includes(String(c.id))}
                    onChange={e => setF('product_categories', e.target.checked
                      ? [...form.product_categories, String(c.id)]
                      : form.product_categories.filter(x => x !== String(c.id)))}
                  />
                  {c.name_en || c.name_mr}
                </label>
              ))}
            </div>
            {errors.product_categories && <span className="a-field-error" id="na-cats-error">{errors.product_categories}</span>}
          </fieldset>
          {field('dm_notes', 'Notes', <textarea id="na-dm_notes" className="a-input a-textarea" rows={2} maxLength={2000} value={form.dm_notes} onChange={e => setF('dm_notes', e.target.value)} />, false)}
        </form>
      </Modal>

      <BulkImportModal
        open={importing}
        onClose={() => setImporting(false)}
        onImported={s => { toast.show(`${s.imported} applicant(s) imported`, 'ok'); refetch() }}
        title="Bulk Import Applicants"
        noun="applicants"
        importPath="/admin/registrations/import"
        templatePath={`/admin/registrations/import/template${importEvent ? `?event_id=${importEvent}` : ''}`}
        templateName="bajar-peth-applicants-template.xlsx"
        sheetName="Applicants"
        extra={{ event_id: importEvent }}
        intro={(
          <p className="a-field-note" style={{ marginTop: 0 }}>
            Add many verified applicants at once, with the same fields as <strong>Add applicant</strong>. Each takes a free stall of its type or joins the waitlist.
            A person (same Aadhaar or mobile number) can apply once per event and cannot be in two events on the same or overlapping dates; such rows are skipped.
          </p>
        )}
        fields={(
          <div className="a-field">
            <label className="a-label" htmlFor="bulk-import-event">Event</label>
            <select id="bulk-import-event" className="a-input" value={importEvent} onChange={e => setImportEvent(e.target.value)}>
              <option value="">Use the Event ID / Event Name column of each row</option>
              {(events.data || []).filter(ev => ev.status !== 'cancelled').map(ev => (
                <option key={ev.id} value={ev.id}>{eventTitle(ev)} · {dateRange(ev.start_date, ev.end_date)}{isManager ? '' : ` · ${ev.district_name_en}`}</option>
              ))}
            </select>
            <span className="a-field-note">Rows that name no event of their own are added to this event. Rows with an Event ID or Event Name column use that event.</span>
          </div>
        )}
      />

      <ConfirmModal
        open={!!confirm}
        onClose={() => setConfirm(null)}
        onConfirm={remove}
        loading={busy}
        title="Delete application"
        message={`Delete ${confirm?.reference_no} from ${confirm?.name}?`}
        subMessage="A stall it holds is released and the next waitlisted applicant moves in."
      />
    </>
  )
}
