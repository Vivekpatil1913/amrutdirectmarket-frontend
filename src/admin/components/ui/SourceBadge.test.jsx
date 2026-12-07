import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { SourceBadge } from './SourceBadge'

describe('SourceBadge', () => {
  it('marks bulk-imported records, with the batch on hover', () => {
    render(<SourceBadge record={{ is_imported: true, import_batch: 'IMP-20261207-4F9A2C' }} />)
    const badge = screen.getByText('Bulk imported')
    expect(badge).toHaveAttribute('title', 'Added by Bulk Excel Import · batch IMP-20261207-4F9A2C')
  })

  it('shows nothing for manual entries, online bookings and older records without the field', () => {
    for (const record of [{ is_imported: false, import_batch: '' }, {}, null, undefined]) {
      const { container, unmount } = render(<SourceBadge record={record} />)
      expect(container).toBeEmptyDOMElement()
      unmount()
    }
  })
})
