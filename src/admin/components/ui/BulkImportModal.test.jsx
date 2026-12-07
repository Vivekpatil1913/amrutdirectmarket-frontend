import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { BulkImportModal, checkImportFile, reportCsv } from './BulkImportModal'
import { api } from '../../api/client.js'

vi.mock('../../api/client.js', () => ({ api: { upload: vi.fn(), download: vi.fn() } }))

const MB = 1024 * 1024
const file = (name, bytes = 1000) => {
  const f = new File(['x'], name)
  Object.defineProperty(f, 'size', { value: bytes })
  return f
}

const SUMMARY = {
  dry_run: false, total: 3, imported: 1, skipped: 1, failed: 1,
  rows: [
    { row: 2, status: 'imported', title: 'Asha Patil · Asha Gruh Udyog', message: 'TBP-0001-ABC123 · Pending review' },
    { row: 3, status: 'skipped', title: 'Asha Patil', message: 'Already registered in "Pune Peth" (10-12-2026) on overlapping dates' },
    { row: 4, status: 'failed', title: 'Ravi', errors: [{ column: 'Aadhaar Number', message: 'Enter a valid 12-digit Aadhaar number' }, { column: 'Mobile Number', message: 'Enter a valid 10-digit mobile number' }] },
  ],
}

function open(props = {}) {
  const onImported = vi.fn()
  const view = render(
    <BulkImportModal open onClose={() => {}} onImported={onImported} title="Bulk Import Applicants" noun="applicants"
      importPath="/admin/registrations/import" templatePath="/admin/registrations/import/template" templateName="t.xlsx" {...props} />
  )
  return { ...view, onImported }
}

describe('bulk import', () => {
  it('accepts .xlsx, .xls and .csv up to 5 MB only', () => {
    expect(checkImportFile(file('a.xlsx'))).toBe('')
    expect(checkImportFile(file('a.XLS'))).toBe('')
    expect(checkImportFile(file('a.csv'))).toBe('')
    expect(checkImportFile(file('a.pdf'))).toMatch(/Excel/)
    expect(checkImportFile(file('a.xlsx', 6 * MB))).toMatch(/5 MB/)
  })

  it('writes a CSV report with every row and its reasons', () => {
    const csv = reportCsv(SUMMARY)
    expect(csv.startsWith('﻿Row,Status,Record,Details')).toBe(true)
    expect(csv).toContain('3,Skipped,Asha Patil,"Already registered in ""Pune Peth"" (10-12-2026) on overlapping dates"')
    expect(csv).toContain('4,Failed,Ravi,Aadhaar Number: Enter a valid 12-digit Aadhaar number; Mobile Number: Enter a valid 10-digit mobile number')
  })

  it('downloads the template, uploads the file with the chosen event and shows the summary', async () => {
    api.upload.mockResolvedValueOnce({ data: SUMMARY })
    const { container, onImported } = open({ extra: { event_id: '7' } })
    fireEvent.click(screen.getByRole('button', { name: /Download sample template/ }))
    expect(api.download).toHaveBeenCalledWith('/admin/registrations/import/template', 't.xlsx')

    fireEvent.change(container.querySelector('input[type="file"]'), { target: { files: [file('people.xlsx')] } })
    fireEvent.click(screen.getByRole('button', { name: /Import applicants/ }))
    await waitFor(() => expect(screen.getByText('Rows processed')).toBeInTheDocument())

    const sent = api.upload.mock.calls[0][1]
    expect(sent.get('dry_run')).toBe('false')
    expect(sent.get('event_id')).toBe('7')
    expect(onImported).toHaveBeenCalled()
    // Problem rows first, with field-level messages.
    expect(screen.getByText(/on overlapping dates/)).toBeInTheDocument()
    expect(screen.getByText('Aadhaar Number:')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('tab', { name: 'All (3)' }))
    expect(screen.getByText('TBP-0001-ABC123 · Pending review')).toBeInTheDocument()
  })

  it('validates only, then imports the valid rows', async () => {
    api.upload.mockResolvedValueOnce({ data: { ...SUMMARY, dry_run: true } }).mockResolvedValueOnce({ data: SUMMARY })
    const { container, onImported } = open()
    fireEvent.change(container.querySelector('input[type="file"]'), { target: { files: [file('people.csv')] } })
    fireEvent.click(screen.getByRole('checkbox'))
    fireEvent.click(screen.getByRole('button', { name: /Validate file/ }))
    await waitFor(() => expect(screen.getByText(/nothing was saved/)).toBeInTheDocument())
    expect(onImported).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Import 1 applicants' }))
    await waitFor(() => expect(onImported).toHaveBeenCalled())
    expect(api.upload.mock.calls.at(-1)[1].get('dry_run')).toBe('false')
  })

  it('refuses another file type before uploading', () => {
    api.upload.mockClear()
    const { container } = open()
    fireEvent.change(container.querySelector('input[type="file"]'), { target: { files: [file('notes.pdf')] } })
    expect(screen.getByText(/Choose an Excel/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Import applicants/ })).toBeDisabled()
  })
})
