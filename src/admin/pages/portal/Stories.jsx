import { useState } from 'react'
import { Check, Pencil, Plus, Trash2, X } from 'lucide-react'
import { api, fieldErrors } from '../../api/client.js'
import { useList, useMutation, useResource } from '../../hooks/useApi.js'
import { useAdminAuth } from '../../context/AdminAuthContext.jsx'
import { DataTable } from '../../components/ui/DataTable.jsx'
import { ConfirmModal, Modal } from '../../components/ui/Modal.jsx'
import { Badge } from '../../components/ui/Badge.jsx'
import { PortalImageField } from '../../components/ui/PortalImageField.jsx'
import { useToast } from '../../components/ui/Toast.jsx'
import { PageHeader } from '../../components/ui/ViewRow.jsx'
import { fmtStamp } from '../../lib/format.js'
import { eventTitle } from '../../lib/portal.js'
import { mediaUrl } from '../../../services/config.js'

const STORY_MAX = 100
const EMPTY = { event_id: '', story_mr: '', story_en: '', image: { media_id: null, url: '' } }
const TONE = { pending: 'warn', approved: 'ok', rejected: 'danger' }
const LABEL = { pending: 'Pending approval', approved: 'Approved', rejected: 'Rejected' }

// Success stories of completed events. District managers write them and they
// wait for approval, as does any change; divisional managers and super admins
// approve or send them back, and only approved stories reach the website.
export default function Stories() {
  const { canApprove } = useAdminAuth()
  const toast = useToast()
  const [approval, setApproval] = useState('')
  const [page, setPage] = useState(1)
  const [editing, setEditing] = useState(null) // 'new' or a story
  const [form, setForm] = useState(EMPTY)
  const [errors, setErrors] = useState({})
  const [review, setReview] = useState(null) // { row, decision }
  const [note, setNote] = useState('')
  const [removing, setRemoving] = useState(null)
  const { mutate, loading: busy } = useMutation()
  const list = useList('/admin/success-stories', { approval, page, limit: 10 })
  const events = useResource('/admin/events?phase=completed&limit=100')

  const set = (key, value) => setForm(f => ({ ...f, [key]: value }))
  const open = row => {
    setEditing(row ?? 'new')
    setForm(row ? { event_id: row.event_id, story_mr: row.story_mr, story_en: row.story_en, image: row.image ?? EMPTY.image } : EMPTY)
    setErrors({})
  }

  async function save(e) {
    e.preventDefault()
    const body = { event_id: Number(form.event_id), story_mr: form.story_mr, story_en: form.story_en, image_media_id: form.image.media_id }
    await mutate(async () => {
      try {
        if (editing === 'new') await api.post('/admin/success-stories', body)
        else await api.put(`/admin/success-stories/${editing.id}`, body)
        toast.show(canApprove ? 'Story saved' : 'Story sent for approval', 'ok')
        setEditing(null)
        list.refetch()
      } catch (err) {
        setErrors(fieldErrors(err))
      }
    })
  }

  async function decide() {
    if (review.decision === 'rejected' && !note.trim()) {
      setErrors({ note: 'Give the district manager a reason' })
      return
    }
    await mutate(async () => {
      try {
        await api.post(`/admin/success-stories/${review.row.id}/review`, { decision: review.decision, note: note.trim() })
        toast.show(review.decision === 'approved' ? 'Story approved' : 'Story sent back', 'ok')
        setReview(null)
        list.refetch()
      } catch (err) {
        setErrors({ note: fieldErrors(err).note || err.message })
      }
    })
  }

  async function remove() {
    await mutate(async () => {
      await api.del(`/admin/success-stories/${removing.id}`)
      toast.show('Story deleted', 'ok')
      setRemoving(null)
      list.refetch()
    })
  }

  const columns = [
    {
      key: 'story_en',
      label: 'Story',
      render: (_, r) => (
        <div className="a-flex-center a-gap-2">
          {r.image?.url && <img src={mediaUrl(r.image.url)} alt="" className="pt-logo" />}
          <div>
            <span className="td-bold">{r.title_en || r.title_mr}</span>
            <span className="a-row-sub">{r.story_en || r.story_mr}</span>
          </div>
        </div>
      ),
    },
    { key: 'district_name_en', label: 'District' },
    {
      key: 'approval_status',
      label: 'Status',
      render: (v, r) => (
        <>
          <Badge tone={TONE[v]}>{LABEL[v]}</Badge>
          {r.review_note && <span className="a-row-sub">{r.review_note}</span>}
        </>
      ),
    },
    {
      key: 'submitted_at',
      label: 'Submitted',
      render: (v, r) => (
        <>
          <span>{r.created_by_name || '—'}</span>
          <span className="a-row-sub">{fmtStamp(v)}</span>
        </>
      ),
    },
  ]

  const counted = key => `${form[key].length}/${STORY_MAX}`
  const storyField = (key, label) => (
    <div className={`a-field ${errors[key] ? 'has-error' : ''}`}>
      <label className="a-label" htmlFor={`st-${key}`}>{label}</label>
      <input id={`st-${key}`} className="a-input" maxLength={STORY_MAX} value={form[key]} onChange={e => set(key, e.target.value)} />
      {errors[key] ? <span className="a-field-error">{errors[key]}</span> : <span className="a-field-note">{counted(key)}</span>}
    </div>
  )

  return (
    <>
      <PageHeader title="Success Stories" desc="Short stories from completed events, shown on the home page once approved.">
        <button type="button" className="a-btn a-btn-primary" onClick={() => open()}><Plus size={16} /> Add story</button>
      </PageHeader>

      <DataTable
        columns={columns}
        rows={list.data}
        loading={list.loading}
        error={list.error}
        onRetry={list.refetch}
        meta={list.meta}
        onPage={setPage}
        emptyText="No success stories yet"
        toolbar={(
          <select className="a-select" value={approval} onChange={e => { setApproval(e.target.value); setPage(1) }} aria-label="Filter by status">
            <option value="">All statuses</option>
            {Object.entries(LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        )}
        actions={row => (
          <>
            {canApprove && row.approval_status !== 'approved' && (
              <button type="button" className="a-btn a-btn-primary a-btn-sm" onClick={() => { setReview({ row, decision: 'approved' }); setNote(''); setErrors({}) }}><Check size={14} /> Approve</button>
            )}
            {canApprove && row.approval_status !== 'rejected' && (
              <button type="button" className="a-btn a-btn-danger a-btn-sm" onClick={() => { setReview({ row, decision: 'rejected' }); setNote(''); setErrors({}) }}><X size={14} /> Reject</button>
            )}
            <button type="button" className="a-btn a-btn-ghost a-btn-sm" onClick={() => open(row)} aria-label="Edit story"><Pencil size={14} /></button>
            <button type="button" className="a-btn a-btn-ghost a-btn-sm" onClick={() => setRemoving(row)} aria-label="Delete story"><Trash2 size={14} /></button>
          </>
        )}
      />

      <Modal
        open={!!editing}
        onClose={() => !busy && setEditing(null)}
        title={editing === 'new' ? 'Add success story' : 'Edit success story'}
        footer={(
          <>
            <button type="button" className="a-btn a-btn-ghost" onClick={() => setEditing(null)} disabled={busy}>Cancel</button>
            <button type="submit" form="story-form" className="a-btn a-btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
          </>
        )}
      >
        <form id="story-form" onSubmit={save}>
          {!canApprove && editing !== 'new' && <p className="a-notice a-notice-warn">Saving changes sends this story back for approval.</p>}
          <div className={`a-field ${errors.event_id ? 'has-error' : ''}`}>
            <label className="a-label a-label-required" htmlFor="st-event">Completed event</label>
            <select id="st-event" className="a-input" value={form.event_id} onChange={e => set('event_id', e.target.value)}>
              <option value="">Choose an event</option>
              {(events.data || []).map(e => <option key={e.id} value={e.id}>{eventTitle(e)} · {e.district_name_en}</option>)}
            </select>
            {errors.event_id && <span className="a-field-error">{errors.event_id}</span>}
          </div>
          {storyField('story_mr', 'Story (Marathi)')}
          {storyField('story_en', 'Story (English)')}
          <PortalImageField
            id="st-image"
            label="Photo"
            value={form.image}
            onChange={v => set('image', v)}
            error={errors.image_media_id}
            uploadPath="/admin/success-stories/upload"
            maxMb={3}
            types="image/jpeg,image/png,image/webp"
            typesLabel="JPG, PNG or WebP"
            hint="JPG, PNG or WebP, up to 3 MB; stored as WebP. Without one, the event photo is used."
          />
        </form>
      </Modal>

      <Modal
        open={!!review}
        onClose={() => !busy && setReview(null)}
        title={review?.decision === 'approved' ? 'Approve story' : 'Reject story'}
        footer={(
          <>
            <button type="button" className="a-btn a-btn-ghost" onClick={() => setReview(null)} disabled={busy}>Cancel</button>
            <button type="button" className={`a-btn ${review?.decision === 'approved' ? 'a-btn-primary' : 'a-btn-danger'}`} onClick={decide} disabled={busy}>
              {busy ? 'Saving…' : review?.decision === 'approved' ? 'Approve' : 'Reject'}
            </button>
          </>
        )}
      >
        <div className={`a-field ${errors.note ? 'has-error' : ''}`}>
          <label className="a-label" htmlFor="st-note">{review?.decision === 'approved' ? 'Note (optional)' : 'Reason shown to the district manager'}</label>
          <textarea id="st-note" className="a-input a-textarea" rows={3} maxLength={500} value={note} onChange={e => setNote(e.target.value)} />
          {errors.note && <span className="a-field-error">{errors.note}</span>}
        </div>
      </Modal>

      <ConfirmModal
        open={!!removing}
        onClose={() => setRemoving(null)}
        onConfirm={remove}
        title="Delete this story?"
        message="It will no longer appear on the website."
        confirmLabel="Delete"
        loading={busy}
      />
    </>
  )
}
