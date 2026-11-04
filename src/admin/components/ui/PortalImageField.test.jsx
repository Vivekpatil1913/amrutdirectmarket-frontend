import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { PortalImageField } from './PortalImageField'
import { api } from '../../api/client.js'

vi.mock('../../api/client.js', () => ({ api: { upload: vi.fn() } }))

const MB = 1024 * 1024
const file = (type, bytes) => {
  const f = new File(['x'], 'photo', { type })
  Object.defineProperty(f, 'size', { value: bytes })
  return f
}

function pick(chosen) {
  const onChange = vi.fn()
  const { container } = render(
    <PortalImageField id="cover" label="Photo" value={{ media_id: null, url: '' }} onChange={onChange}
      maxMb={3} types="image/jpeg,image/png,image/webp" typesLabel="JPG, PNG or WebP" />
  )
  fireEvent.change(container.querySelector('input[type="file"]'), { target: { files: [chosen] } })
  return onChange
}

describe('PortalImageField limits', () => {
  it('refuses another image type before uploading', () => {
    pick(file('image/gif', 1000))
    expect(screen.getByText('Choose a JPG, PNG or WebP image')).toBeInTheDocument()
    expect(api.upload).not.toHaveBeenCalled()
  })

  it('refuses a photo over the size limit before uploading', () => {
    pick(file('image/webp', 3 * MB + 1))
    expect(screen.getByText('Images can be at most 3 MB')).toBeInTheDocument()
    expect(api.upload).not.toHaveBeenCalled()
  })

  it('uploads a photo within the limits', async () => {
    api.upload.mockResolvedValue({ data: { media_id: 7, url: '/uploads/media/a.webp' } })
    const onChange = pick(file('image/webp', 3 * MB))
    await vi.waitFor(() => expect(onChange).toHaveBeenCalledWith({ media_id: 7, url: '/uploads/media/a.webp' }))
  })
})
