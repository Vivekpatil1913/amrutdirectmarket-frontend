import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { BulkImportModal, checkImportFile, importErrorMessage, reportCsv } from './BulkImportModal'
import { runSheetImport } from '../../lib/sheetImport.js'
import { api } from '../../api/client.js'

vi.mock('../../api/client.js', () => ({ api: { download: vi.fn() } }))
vi.mock('../../lib/sheetImport.js', () => ({ runSheetImport: vi.fn() }))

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

  it('downloads the template, sends the file with the chosen event and shows the summary', async () => {
    runSheetImport.mockReset().mockResolvedValueOnce({ summary: SUMMARY, upload: null })
    const { container, onImported } = open({ extra: { event_id: '7' }, sheetName: 'Applicants' })
    fireEvent.click(screen.getByRole('button', { name: /Download sample template/ }))
    expect(api.download).toHaveBeenCalledWith('/admin/registrations/import/template', 't.xlsx')

    fireEvent.change(container.querySelector('input[type="file"]'), { target: { files: [file('people.xlsx')] } })
    fireEvent.click(screen.getByRole('button', { name: /Import applicants/ }))
    await waitFor(() => expect(screen.getByText('Rows processed')).toBeInTheDocument())

    const sent = runSheetImport.mock.calls[0][0]
    expect(sent).toMatchObject({ importPath: '/admin/registrations/import', sheetName: 'Applicants', dryRun: false, extra: { event_id: '7' }, upload: null })
    expect(sent.file.name).toBe('people.xlsx')
    expect(onImported).toHaveBeenCalled()
    // Problem rows first, with field-level messages.
    expect(screen.getByText(/on overlapping dates/)).toBeInTheDocument()
    expect(screen.getByText('Aadhaar Number:')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('tab', { name: 'All (3)' }))
    expect(screen.getByText('TBP-0001-ABC123 · Pending review')).toBeInTheDocument()
  })

  it('validates only, then imports the valid rows', async () => {
    runSheetImport.mockReset()
      .mockResolvedValueOnce({ summary: { ...SUMMARY, dry_run: true }, upload: { uploadId: 'u1' } })
      .mockResolvedValueOnce({ summary: SUMMARY, upload: null })
    const { container, onImported } = open()
    fireEvent.change(container.querySelector('input[type="file"]'), { target: { files: [file('people.csv')] } })
    fireEvent.click(screen.getByRole('checkbox'))
    fireEvent.click(screen.getByRole('button', { name: /Validate file/ }))
    await waitFor(() => expect(screen.getByText(/nothing was saved/)).toBeInTheDocument())
    expect(onImported).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Import 1 applicants' }))
    await waitFor(() => expect(onImported).toHaveBeenCalled())
    // The import reuses the rows the validation sent.
    expect(runSheetImport.mock.calls[0][0]).toMatchObject({ dryRun: true, upload: null })
    expect(runSheetImport.mock.calls[1][0]).toMatchObject({ dryRun: false, upload: { uploadId: 'u1' } })
  })

  it('refuses another file type before uploading', () => {
    runSheetImport.mockClear()
    const { container } = open()
    fireEvent.change(container.querySelector('input[type="file"]'), { target: { files: [file('notes.pdf')] } })
    expect(screen.getByText(/Choose an Excel/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Import applicants/ })).toBeDisabled()
  })

  it('explains a firewall block and shows the server\'s own messages', async () => {
    expect(importErrorMessage({ status: 403 })).toMatch(/blocked by the website firewall/)
    expect(importErrorMessage({ status: 403, code: 'FORBIDDEN', message: 'You do not have permission' })).toBe('You do not have permission')
    expect(importErrorMessage({ status: 422, details: [{ message: 'The column headings were not found' }] })).toBe('The column headings were not found')

    runSheetImport.mockReset().mockRejectedValueOnce(Object.assign(new Error('Request failed (HTTP 403)'), { status: 403, details: [] }))
    const { container } = open()
    fireEvent.change(container.querySelector('input[type="file"]'), { target: { files: [file('people.xlsx')] } })
    fireEvent.click(screen.getByRole('button', { name: /Import applicants/ }))
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(/website firewall/))
  })
})
