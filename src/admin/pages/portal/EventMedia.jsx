import { useEffect, useRef, useState } from 'react'
import { ImagePlus, Loader2, Trash2 } from 'lucide-react'
import { api } from '../../api/client.js'
import { useResource } from '../../hooks/useApi.js'
import { usePortal } from '../../context/PortalContext.jsx'
import { ConfirmModal } from '../../components/ui/Modal.jsx'
import { useToast } from '../../components/ui/Toast.jsx'
import { PageHeader } from '../../components/ui/ViewRow.jsx'
import { mediaUrl } from '../../../services/config.js'
import { eventTitle } from '../../lib/portal.js'

const TYPES = 'image/jpeg,image/png,image/webp,image/gif'

// Media CMS for district managers: photo galleries of their events, shown on
// each event's public page.
export default function EventMedia() {
  const toast = useToast()
  const { meta } = usePortal()
  const events = useResource('/admin/events?limit=100&sort=start_date&order=desc')
  const [eventId, setEventId] = useState('')
  const [caption, setCaption] = useState('')
  const [uploading, setUploading] = useState(null)
  const [confirm, setConfirm] = useState(null)
  const input = useRef(null)
  const gallery = useResource(eventId ? `/admin/event-media?event_id=${eventId}` : null)
  const maxMb = meta?.uploadMaxMb ?? 5

  useEffect(() => {
    if (!eventId && events.data?.length) setEventId(String(events.data[0].id))
  }, [events.data, eventId])

  async function upload(e) {
    const files = [...(e.target.files || [])]
    e.target.value = ''
    let added = 0
    for (const [i, file] of files.entries()) {
      if (file.size > maxMb * 1024 * 1024) {
        toast.show(`${file.name} is larger than ${maxMb} MB`, 'bad')
        continue
      }
      setUploading({ n: i + 1, of: files.length, pct: 0 })
      try {
        const fd = new FormData()
        fd.append('file', file)
        fd.append('event_id', eventId)
        fd.append('caption', caption)
        await api.upload('/admin/event-media/upload', fd, pct => setUploading({ n: i + 1, of: files.length, pct }))
        added += 1
      } catch (err) {
        toast.show(`${file.name}: ${err.message}`, 'bad')
      }
    }
    setUploading(null)
    if (added) {
      toast.show(`${added} photo(s) added to the gallery`, 'ok')
      setCaption('')
      gallery.refetch()
    }
  }

  async function remove() {
    try {
      await api.del(`/admin/event-media/${confirm.id}`)
      toast.show('Photo removed from the gallery', 'ok')
      setConfirm(null)
      gallery.refetch()
    } catch (err) {
      toast.show(err.message, 'bad')
    }
  }

  return (
    <>
      <PageHeader title="Event Media" desc="Photo galleries for your events. JPEG, PNG, WebP or GIF up to the size limit." />
      <div className="a-card a-panel">
        <div className="a-panel-body">
          <div className="a-form-grid a-form-grid-3 a-mt-1">
            <div className="a-field">
              <label className="a-label" htmlFor="em-event">Event</label>
              <select id="em-event" className="a-input" value={eventId} onChange={e => setEventId(e.target.value)}>
                {(events.data || []).map(ev => <option key={ev.id} value={ev.id}>{eventTitle(ev)}</option>)}
              </select>
            </div>
            <div className="a-field">
              <label className="a-label" htmlFor="em-caption">Caption for new photos</label>
              <input id="em-caption" className="a-input" maxLength={300} value={caption} onChange={e => setCaption(e.target.value)} />
            </div>
            <div className="a-field" style={{ alignSelf: 'end' }}>
              <button type="button" className="a-btn a-btn-primary" disabled={!eventId || uploading} onClick={() => input.current?.click()}>
                {uploading ? <><Loader2 size={16} className="a-spin" /> Uploading {uploading.n}/{uploading.of} · {uploading.pct}%</> : <><ImagePlus size={16} /> Add photos</>}
              </button>
              <input ref={input} type="file" accept={TYPES} multiple hidden onChange={upload} />
            </div>
          </div>
        </div>
      </div>

      {!events.loading && !events.data?.length && (
        <div className="a-card a-mt-1"><div className="a-empty-state"><p className="a-empty-title">Create an event first</p></div></div>
      )}

      {eventId && (
        <div className="pt-gallery a-mt-1">
          {gallery.loading && !gallery.data ? (
            <p className="a-text-muted">Loading…</p>
          ) : gallery.data?.length ? (
            gallery.data.map(p => (
              <figure key={p.id} className="pt-photo">
                <img src={mediaUrl(p.url)} alt={p.caption} loading="lazy" />
                <figcaption>
                  <span>{p.caption || <span className="a-text-muted">No caption</span>}</span>
                  <button type="button" className="a-action-btn danger" onClick={() => setConfirm(p)} title="Remove" aria-label="Remove photo"><Trash2 size={15} /></button>
                </figcaption>
              </figure>
            ))
          ) : (
            <div className="a-card"><div className="a-empty-state"><p className="a-empty-title">No photos in this gallery yet</p></div></div>
          )}
        </div>
      )}

      <ConfirmModal
        open={!!confirm}
        onClose={() => setConfirm(null)}
        onConfirm={remove}
        title="Remove photo"
        message="Remove this photo from the event gallery?"
        subMessage="It disappears from the event page."
        confirmLabel="Remove"
        busyLabel="Removing…"
      />
    </>
  )
}
