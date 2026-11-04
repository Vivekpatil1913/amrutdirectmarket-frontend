import { useRef, useState } from 'react'
import { ImagePlus, Loader2, X } from 'lucide-react'
import { api } from '../../api/client.js'
import { mediaUrl } from '../../../services/config.js'

const TYPES = 'image/jpeg,image/png,image/webp,image/gif'

// Image picker for portal forms (event covers, sponsor logos). Uploads go
// through the portal's own media endpoint, which district managers may use;
// the value is { media_id, url }.
export function PortalImageField({ id, label, value, onChange, error, hint, maxMb = 5, types = TYPES, typesLabel, uploadPath = '/admin/event-media/upload' }) {
  const input = useRef(null)
  const [progress, setProgress] = useState(null)
  const [failure, setFailure] = useState('')

  async function pick(e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    if (!types.split(',').includes(file.type)) {
      setFailure(`Choose a ${typesLabel ?? 'JPG, PNG, WebP or GIF'} image`)
      return
    }
    if (file.size > maxMb * 1024 * 1024) {
      setFailure(`Images can be at most ${maxMb} MB`)
      return
    }
    setFailure('')
    setProgress(0)
    try {
      const fd = new FormData()
      fd.append('file', file)
      const res = await api.upload(uploadPath, fd, setProgress)
      onChange({ media_id: res.data.media_id, url: res.data.url })
    } catch (err) {
      setFailure(err.message)
    } finally {
      setProgress(null)
    }
  }

  const message = error || failure
  return (
    <div className={`a-field ${message ? 'has-error' : ''}`}>
      <span className="a-label" id={`${id}-label`}>{label}</span>
      <div className="a-flex-center a-gap-3" style={{ flexWrap: 'wrap' }}>
        {value?.url ? (
          <img src={mediaUrl(value.url)} alt="" style={{ width: 96, height: 72, objectFit: 'cover', borderRadius: 10, border: '1px solid var(--a-line)' }} />
        ) : (
          <div style={{ width: 96, height: 72, borderRadius: 10, border: '1px dashed var(--a-line-strong)', display: 'grid', placeItems: 'center', color: 'var(--a-muted)' }}>
            <ImagePlus size={20} />
          </div>
        )}
        <button type="button" className="a-btn a-btn-secondary a-btn-sm" onClick={() => input.current?.click()} disabled={progress !== null} aria-describedby={`${id}-label`}>
          {progress !== null ? <><Loader2 size={14} className="a-spin" /> {progress}%</> : value?.url ? 'Replace image' : 'Upload image'}
        </button>
        {value?.url && progress === null && (
          <button type="button" className="a-btn a-btn-ghost a-btn-sm" onClick={() => onChange({ media_id: null, url: '' })}>
            <X size={14} /> Remove
          </button>
        )}
        <input ref={input} id={id} type="file" accept={types} onChange={pick} hidden />
      </div>
      {message ? <span className="a-field-error">{message}</span> : hint ? <span className="a-field-note">{hint}</span> : null}
    </div>
  )
}
