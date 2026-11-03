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
import { TIER_LABEL } from '../../lib/portal.js'

// Super admin moderation queue: sponsors district managers have sent for
// approval, oldest request first.
export default function SponsorQueue() {
  const toast = useToast()
  const [page, setPage] = useState(1)
  const [review, setReview] = useState(null) // { row, decision }
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const { mutate, loading: busy } = useMutation()
  const list = useList('/admin/sponsors', { status: 'pending', page, limit: 10 })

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
        await api.post(`/admin/sponsors/${review.row.id}/review`, { decision: review.decision, note: note.trim() })
        toast.show(review.decision === 'approved' ? `${review.row.name} is now live on the website` : `${review.row.name} was sent back`, 'ok')
        setReview(null)
        list.refetch()
      } catch (err) {
        setError(fieldErrors(err).note || err.message)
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
            {r.description && <span className="a-row-sub td-truncate" title={r.description}>{r.description}</span>}
          </div>
        </div>
      ),
    },
    { key: 'district_name_en', label: 'District', render: v => v || 'Statewide' },
    {
      key: 'requested_by_name',
      label: 'Requested',
      render: (v, r) => (
        <>
          <span>{v || '—'}</span>
          <span className="a-row-sub">{fmtStamp(r.requested_at)}</span>
        </>
      ),
    },
    {
      key: 'website',
      label: 'Website',
      render: v => v ? <a href={v} target="_blank" rel="noopener noreferrer" className="a-flex-center a-gap-1">{new URL(v).hostname} <ExternalLink size={12} /></a> : '—',
    },
  ]

  return (
    <>
      <PageHeader title="Sponsor Approvals" desc="Approve or send back the sponsors district managers have proposed. Approved sponsors appear on the website.">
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
        emptyText="No sponsors are waiting for approval"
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
        title={review?.decision === 'approved' ? `Approve ${review?.row.name}` : `Reject ${review?.row.name}`}
        footer={
          <>
            <button type="button" className="a-btn a-btn-ghost" onClick={() => setReview(null)} disabled={busy}>Cancel</button>
            <button type="button" className={`a-btn ${review?.decision === 'approved' ? 'a-btn-primary' : 'a-btn-danger'}`} onClick={submit} disabled={busy}>
              {busy ? 'Saving…' : review?.decision === 'approved' ? 'Approve' : 'Reject'}
            </button>
          </>
        }
      >
        <div className={`a-field ${error ? 'has-error' : ''}`}>
          <label className={`a-label ${review?.decision === 'rejected' ? 'a-label-required' : ''}`} htmlFor="review-note">
            {review?.decision === 'approved' ? 'Note (optional)' : 'Reason shown to the district manager'}
          </label>
          <textarea id="review-note" className="a-input a-textarea" rows={3} maxLength={500} value={note} onChange={e => { setNote(e.target.value); setError('') }} />
          {error && <span className="a-field-error">{error}</span>}
        </div>
      </Modal>
    </>
  )
}
