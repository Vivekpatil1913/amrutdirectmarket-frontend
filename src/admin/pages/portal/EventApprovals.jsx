import { useState } from 'react'
import { Check, ExternalLink, RefreshCw, X } from 'lucide-react'
import { api, fieldErrors } from '../../api/client.js'
import { useList, useMutation } from '../../hooks/useApi.js'
import { DataTable } from '../../components/ui/DataTable.jsx'
import { Modal } from '../../components/ui/Modal.jsx'
import { useToast } from '../../components/ui/Toast.jsx'
import { PageHeader } from '../../components/ui/ViewRow.jsx'
import { fmtStamp } from '../../lib/format.js'
import { mediaUrl } from '../../../services/config.js'
import { dateRange, eventTitle, QUOTA_LABEL, QUOTA_TYPES } from '../../lib/portal.js'

// Approval queue for divisional managers and super admins: events district
// managers created or changed,
// oldest submission first. Approved events appear on the website for stall
// bookings (with their sponsor in the marquee); rejected ones go back to the
// district manager with the reason.
export default function EventApprovals() {
  const toast = useToast()
  const [page, setPage] = useState(1)
  const [review, setReview] = useState(null) // { row, decision }
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const { mutate, loading: busy } = useMutation()
  const list = useList('/admin/events', { approval: 'pending', sort: 'submitted_at', order: 'asc', page, limit: 10 })

  function start(row, decision) {
    setReview({ row, decision })
    setNote('')
    setError('')
  }

  async function submit() {
    if (review.decision === 'rejected' && !note.trim()) {
      setError('Give the district manager a reason')
      return
    }
    await mutate(async () => {
      try {
        await api.post(`/admin/events/${review.row.id}/review`, { decision: review.decision, note: note.trim() })
        toast.show(
          review.decision === 'approved' ? `${eventTitle(review.row)} is now open for stall bookings` : `${eventTitle(review.row)} was sent back`,
          'ok'
        )
        setReview(null)
        list.refetch()
      } catch (err) {
        setError(fieldErrors(err).note || err.message)
      }
    })
  }

  const columns = [
    {
      key: 'title_en',
      label: 'Event',
      render: (_, r) => (
        <div className="a-flex-center a-gap-2">
          {r.cover_url && <img src={mediaUrl(r.cover_url)} alt="" className="pt-logo" />}
          <div>
            <span className="td-bold">{eventTitle(r)}</span>
            <span className="a-row-sub">{[r.venue_en || r.venue_mr, r.city_en || r.city_mr, r.district_name_en].filter(Boolean).join(' · ')}</span>
            {r.venue_map_link && (
              <a href={r.venue_map_link} target="_blank" rel="noopener noreferrer" className="a-flex-center a-gap-1 a-text-sm">Venue map <ExternalLink size={12} /></a>
            )}
          </div>
        </div>
      ),
    },
    {
      key: 'start_date',
      label: 'When',
      render: (_, r) => (
        <>
          <span className="a-text-sm">{dateRange(r.start_date, r.end_date)}</span>
          <span className="a-row-sub">{r.event_time}</span>
        </>
      ),
    },
    {
      key: 'quotas',
      label: 'Stalls',
      render: (q, r) => (
        <div className="pt-quota-cell">
          <span className="td-bold">{r.total_stalls} total</span>
          {QUOTA_TYPES.filter(k => q?.[k]?.total).map(k => <span key={k}>{QUOTA_LABEL[k]}: {q[k].total}</span>)}
        </div>
      ),
    },
    {
      key: 'sponsor_name',
      label: 'Sponsor',
      render: (v, r) => v ? (
        <div className="a-flex-center a-gap-2">
          {r.sponsor_logo_url && <img src={mediaUrl(r.sponsor_logo_url)} alt="" className="pt-logo" />}
          <span>{v}</span>
        </div>
      ) : '—',
    },
    {
      key: 'submitted_at',
      label: 'Submitted',
      render: (v, r) => (
        <>
          <span>{r.created_by_name || '—'}</span>
          <span className="a-row-sub">{fmtStamp(v)} · {r.contact_phone}</span>
        </>
      ),
    },
  ]

  return (
    <>
      <PageHeader title="Event Approvals" desc="Approve or send back the events district managers have created. Approved events appear on the website for stall bookings.">
        <button type="button" className="a-btn a-btn-ghost" onClick={list.refetch}><RefreshCw size={16} /> Refresh</button>
      </PageHeader>
      <DataTable
        columns={columns}
        rows={list.data}
        loading={list.loading}
        error={list.error}
        onRetry={list.refetch}
        meta={list.meta}
        onPage={setPage}
        emptyText="No events are waiting for approval"
        actions={row => (
          <>
            <button type="button" className="a-btn a-btn-primary a-btn-sm" onClick={() => start(row, 'approved')}><Check size={14} /> Approve</button>
            <button type="button" className="a-btn a-btn-danger a-btn-sm" onClick={() => start(row, 'rejected')}><X size={14} /> Reject</button>
          </>
        )}
      />
      <Modal
        open={!!review}
        onClose={() => !busy && setReview(null)}
        title={`${review?.decision === 'approved' ? 'Approve' : 'Reject'} ${eventTitle(review?.row)}`}
        footer={
          <>
            <button type="button" className="a-btn a-btn-ghost" onClick={() => setReview(null)} disabled={busy}>Cancel</button>
            <button type="button" className={`a-btn ${review?.decision === 'approved' ? 'a-btn-primary' : 'a-btn-danger'}`} onClick={submit} disabled={busy}>
              {busy ? 'Saving…' : review?.decision === 'approved' ? 'Approve' : 'Reject'}
            </button>
          </>
        }
      >
        {review?.decision === 'approved' && (
          <p className="a-field-note" style={{ marginTop: 0 }}>
            The event will be listed under Upcoming Events with a Book a Stall button{review.row.sponsor_name ? `, and ${review.row.sponsor_name} joins the sponsors marquee` : ''}.
          </p>
        )}
        <div className={`a-field ${error ? 'has-error' : ''}`}>
          <label className={`a-label ${review?.decision === 'rejected' ? 'a-label-required' : ''}`} htmlFor="ev-review-note">
            {review?.decision === 'approved' ? 'Note (optional)' : 'Reason shown to the district manager'}
          </label>
          <textarea id="ev-review-note" className="a-input a-textarea" rows={3} maxLength={500} value={note} onChange={e => { setNote(e.target.value); setError('') }} />
          {error && <span className="a-field-error">{error}</span>}
        </div>
      </Modal>
    </>
  )
}
