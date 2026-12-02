import { useEffect, useRef, useState } from 'react'
import { ImagePlus, Loader2, X } from 'lucide-react'
import { api } from '../../api/client.js'
import { mediaUrl } from '../../../services/config.js'

const TYPES = 'image/jpeg,image/png,image/webp,image/gif'

// Event photos (covers and gallery): JPEG, JPG, PNG, WebP, HEIC and HEIF, up
// to 10 MB. The server converts HEIC / HEIF to JPEG so every browser can show
// it. The accept list names the extensions too, because Windows browsers give
// HEIC files no MIME type.
export const EVENT_PHOTO = {
  maxMb: 10,
  extensions: ['.jpeg', '.jpg', '.png', '.webp', '.heic', '.heif'],
  mimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'image/heic-sequence', 'image/heif-sequence'],
  accept: '.jpeg,.jpg,.png,.webp,.heic,.heif,image/jpeg,image/png,image/webp,image/heic,image/heif',
  label: 'JPEG, JPG, PNG, WebP, HEIC or HEIF',
  hint: 'Supported formats: JPEG, JPG, PNG, WebP, HEIC, HEIF (Max 10 MB)',
  uploadPath: '/admin/event-media/photo',
}

const extOf = name => (/\.[^.]+$/.exec(name || '')?.[0] ?? '').toLowerCase()
const isHeif = file => ['.heic', '.heif'].includes(extOf(file.name)) || /^image\/hei[cf]/.test(file.type)

// Whether a picked file is one of the allowed types. `types` is a comma list
// of MIME types and/or .extensions; a file passes on either, except that its
// extension, when the list names extensions, must be one of them.
export function fileAllowed(file, types) {
  const list = types.split(',').map(s => s.trim().toLowerCase()).filter(Boolean)
  const exts = list.filter(s => s.startsWith('.'))
  const mimes = list.filter(s => !s.startsWith('.'))
  const ext = extOf(file.name)
  if (exts.length && !exts.includes(ext)) return false
  if (!file.type || file.type === 'application/octet-stream') return exts.includes(ext)
  return mimes.includes(file.type.toLowerCase()) || (!mimes.length && exts.includes(ext))
}

// Image picker for portal forms (event covers, sponsor logos). Uploads go
// through the portal's own media endpoint, which district managers may use;
// the value is { media_id, url }. A browser-viewable photo is previewed the
// moment it is picked; a HEIC / HEIF one once the server has converted it.
export function PortalImageField({ id, label, value, onChange, error, hint, maxMb = 5, types = TYPES, typesLabel, uploadPath = '/admin/event-media/upload' }) {
  const input = useRef(null)
  const [progress, setProgress] = useState(null)
  const [failure, setFailure] = useState('')
  const [preview, setPreview] = useState('')

  useEffect(() => () => preview && URL.revokeObjectURL(preview), [preview])

  async function pick(e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    if (!fileAllowed(file, types)) {
      setFailure(`Choose a ${typesLabel ?? 'JPG, PNG, WebP or GIF'} image`)
      return
    }
    if (file.size > maxMb * 1024 * 1024) {
      setFailure(`Images can be at most ${maxMb} MB`)
      return
    }
    setFailure('')
    setProgress(0)
    if (!isHeif(file) && typeof URL.createObjectURL === 'function') setPreview(URL.createObjectURL(file))
    try {
      const fd = new FormData()
      fd.append('file', file)
      const res = await api.upload(uploadPath, fd, setProgress)
      onChange({ media_id: res.data.media_id, url: res.data.url })
    } catch (err) {
      setFailure(err.message)
    } finally {
      setProgress(null)
      setPreview('')
    }
  }

  const shown = preview || (value?.url ? mediaUrl(value.url) : '')
  const message = error || failure
  return (
    <div className={`a-field ${message ? 'has-error' : ''}`}>
      <span className="a-label" id={`${id}-label`}>{label}</span>
      <div className="a-flex-center a-gap-3" style={{ flexWrap: 'wrap' }}>
        {shown ? (
          <img src={shown} alt="" data-testid={`${id}-preview`} style={{ width: 96, height: 72, objectFit: 'cover', borderRadius: 10, border: '1px solid var(--a-line)', opacity: preview ? 0.7 : 1 }} />
        ) : (
          <div style={{ width: 96, height: 72, borderRadius: 10, border: '1px dashed var(--a-line-strong)', display: 'grid', placeItems: 'center', color: 'var(--a-muted)' }}>
            {progress !== null ? <Loader2 size={20} className="a-spin" /> : <ImagePlus size={20} />}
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
