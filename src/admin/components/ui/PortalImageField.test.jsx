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

describe('PortalImageField event photos', () => {
  const EVENT = { maxMb: 10, accept: '.jpeg,.jpg,.png,.webp,.heic,.heif,image/jpeg,image/png,image/webp,image/heic,image/heif' }
  const named = (name, type, bytes = 1000) => {
    const f = new File(['x'], name, { type })
    Object.defineProperty(f, 'size', { value: bytes })
    return f
  }
  function pickEvent(chosen) {
    const onChange = vi.fn()
    const { container } = render(
      <PortalImageField id="cover" label="Photo" value={{ media_id: null, url: '' }} onChange={onChange}
        maxMb={EVENT.maxMb} types={EVENT.accept} typesLabel="JPEG, JPG, PNG, WebP, HEIC or HEIF" uploadPath="/admin/event-media/photo" />
    )
    const input = container.querySelector('input[type="file"]')
    fireEvent.change(input, { target: { files: [chosen] } })
    return { onChange, input }
  }

  it('offers the six formats in the file picker', () => {
    const { input } = pickEvent(named('a.jpg', 'image/jpeg'))
    expect(input.getAttribute('accept')).toBe(EVENT.accept)
  })

  it.each([
    ['a.jpeg', 'image/jpeg'], ['b.JPG', 'image/jpeg'], ['c.png', 'image/png'], ['d.webp', 'image/webp'],
    ['e.heic', 'image/heic'], ['f.HEIF', 'image/heif'], ['IMG_0001.HEIC', ''],
  ])('uploads %s', async (name, type) => {
    api.upload.mockReset()
    api.upload.mockResolvedValue({ data: { media_id: 9, url: '/uploads/media/x.jpg' } })
    const { onChange } = pickEvent(named(name, type))
    await vi.waitFor(() => expect(onChange).toHaveBeenCalledWith({ media_id: 9, url: '/uploads/media/x.jpg' }))
    expect(api.upload.mock.calls[0][0]).toBe('/admin/event-media/photo')
  })

  it.each([['anim.gif', 'image/gif'], ['doc.pdf', 'application/pdf'], ['photo.gif', 'image/png'], ['x.bmp', '']])('refuses %s', (name, type) => {
    api.upload.mockReset()
    pickEvent(named(name, type))
    expect(screen.getByText('Choose a JPEG, JPG, PNG, WebP, HEIC or HEIF image')).toBeInTheDocument()
    expect(api.upload).not.toHaveBeenCalled()
  })

  it('refuses a photo over 10 MB', () => {
    api.upload.mockReset()
    pickEvent(named('big.heic', 'image/heic', 10 * MB + 1))
    expect(screen.getByText('Images can be at most 10 MB')).toBeInTheDocument()
    expect(api.upload).not.toHaveBeenCalled()
  })
})
