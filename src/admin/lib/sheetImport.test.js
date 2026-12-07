import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as XLSX from 'xlsx'
import { CHUNK_BYTES, IMPORT_MAX_ROWS, packSegments, readSheetGrid, runSheetImport, workbookGrid } from './sheetImport.js'
import { api } from '../api/client.js'

vi.mock('../api/client.js', () => ({ api: { post: vi.fn() } }))

const xlsxFile = (sheets, name = 'f.xlsx') => {
  const wb = XLSX.utils.book_new()
  for (const [sheetName, ws] of sheets) XLSX.utils.book_append_sheet(wb, ws, sheetName)
  return new File([XLSX.write(wb, { type: 'array', bookType: name.endsWith('.xls') ? 'biff8' : 'xlsx' })], name)
}

// How the server joins segments back into a grid (lib/spreadsheet.js).
function join(chunks) {
  const rows = new Map()
  for (const seg of chunks.flat()) {
    const line = rows.get(seg.row) ?? []
    seg.cells.forEach((v, i) => { line[seg.col + i] = (line[seg.col + i] ?? '') + v })
    rows.set(seg.row, line)
  }
  return [...rows].sort((a, b) => a[0] - b[0]).map(([row, line]) => ({ row, cells: Array.from(line, v => v ?? '') }))
}

describe('reading a sheet in the browser', () => {
  it('keeps every digit, reads date cells without a time shift and keeps sheet row numbers', async () => {
    const ws = XLSX.utils.aoa_to_sheet([['Title line'], [], ['Name', 'Aadhaar', 'From', 'Open', 'Mobile'], ['  Asha Patil ', 234567890123, 46400, true, '09822012345']])
    ws.C4 = { t: 'n', v: 46400, z: 'dd-mm-yyyy' }
    const file = xlsxFile([['Other', XLSX.utils.aoa_to_sheet([['x', 'y']])], ['Applicants', ws]])
    const grid = await readSheetGrid(file, { sheetName: 'applicants' })
    expect(grid).toEqual([
      { row: 1, cells: ['Title line'] },
      { row: 3, cells: ['Name', 'Aadhaar', 'From', 'Open', 'Mobile'] },
      { row: 4, cells: ['Asha Patil', '234567890123', '2027-01-13', 'TRUE', '09822012345'] },
    ])
    // Without the named sheet, the first one.
    expect((await readSheetGrid(file, { sheetName: 'Events' }))[0].cells).toEqual(['x', 'y'])
  })

  it('reads CSV as UTF-8 text with values as typed (Marathi, long numbers, a byte-order mark)', async () => {
    const csv = new File(['﻿नाव,Aadhaar,Date\r\nआशा पाटील,234567890123,10/12/2026\r\n'], 'a.csv', { type: 'text/csv' })
    expect(await readSheetGrid(csv)).toEqual([
      { row: 1, cells: ['नाव', 'Aadhaar', 'Date'] },
      { row: 2, cells: ['आशा पाटील', '234567890123', '10/12/2026'] },
    ])
  })

  it('reads .xls too; refuses unreadable, empty and oversized sheets', async () => {
    expect(await readSheetGrid(xlsxFile([['S', XLSX.utils.aoa_to_sheet([['a', 'b'], [1, 2]])]], 'old.xls'))).toEqual([
      { row: 1, cells: ['a', 'b'] }, { row: 2, cells: ['1', '2'] },
    ])
    await expect(readSheetGrid(new File([new Uint8Array([0x50, 0x4b, 3, 4, 1, 2, 3])], 'x.xlsx'))).rejects.toThrow(/could not be read/)
    await expect(readSheetGrid(xlsxFile([['S', XLSX.utils.aoa_to_sheet([])]]))).rejects.toThrow(/no rows/)
    const big = XLSX.utils.aoa_to_sheet(Array.from({ length: IMPORT_MAX_ROWS + 20 }, (_, i) => [`r${i}`]))
    expect(() => workbookGrid(XLSX, { SheetNames: ['S'], Sheets: { S: big } })).toThrow(/at most 1000 rows/)
  })
})

describe('sending in pieces', () => {
  it('keeps every request under the firewall limit and loses nothing, even a very long Marathi cell', () => {
    const grid = [
      { row: 1, cells: ['Event Name (Marathi) *', 'Description'] },
      ...Array.from({ length: 300 }, (_, i) => ({ row: i + 2, cells: [`बाजार पेठ ${i}`, 'Short text', '', '9822012345'] })),
      { row: 400, cells: ['मोठा', 'मराठी वर्णन '.repeat(800), 'x'.repeat(9000)] },
    ]
    const chunks = packSegments(grid)
    expect(chunks.length).toBeGreaterThan(5)
    for (const c of chunks) {
      const body = JSON.stringify({ upload_id: '00000000-0000-4000-8000-000000000000', segments: c })
      expect(new TextEncoder().encode(body).length).toBeLessThanOrEqual(CHUNK_BYTES + 100)
      expect(new TextEncoder().encode(body).length).toBeLessThan(8000)
    }
    expect(join(chunks)).toEqual(grid)
  })
})

describe('runSheetImport', () => {
  beforeEach(() => api.post.mockReset())
  const file = () => xlsxFile([['Events', XLSX.utils.aoa_to_sheet([['Name', 'Date'], ['A', '01-01-2027'], ['B', '02-01-2027']])]])

  it('sends the pieces, then imports them as JSON with the chosen options', async () => {
    api.post.mockImplementation(async (path = '') => { return path.endsWith('/chunks') ? { data: { upload_id: 'u1' } } : { data: { dry_run: true, imported: 2 } } })
    const progress = vi.fn()
    const r = await runSheetImport({ importPath: '/admin/events/import', file: file(), sheetName: 'Events', dryRun: true, extra: { event_id: 7, empty: '' }, onProgress: progress })
    expect(api.post.mock.calls[0]).toEqual(['/admin/events/import/chunks', { segments: [{ row: 1, col: 0, cells: ['Name', 'Date'] }, { row: 2, col: 0, cells: ['A', '01-01-2027'] }, { row: 3, col: 0, cells: ['B', '02-01-2027'] }] }])
    expect(api.post.mock.calls[1]).toEqual(['/admin/events/import', { file_name: 'f.xlsx', dry_run: true, event_id: 7, upload_id: 'u1' }])
    expect(progress).toHaveBeenLastCalledWith(100)
    expect(r).toEqual({ summary: { dry_run: true, imported: 2 }, upload: { uploadId: 'u1' } })

    // Importing after the dry run sends no rows again; the upload is then gone.
    api.post.mockClear()
    const real = await runSheetImport({ importPath: '/admin/events/import', file: file(), dryRun: false, upload: r.upload })
    expect(api.post.mock.calls).toEqual([['/admin/events/import', { file_name: 'f.xlsx', dry_run: false, upload_id: 'u1' }]])
    expect(real.upload).toBe(null)
  })

  it('sends the file again once when the earlier upload expired', async () => {
    const gone = Object.assign(new Error('expired'), { code: 'IMPORT_UPLOAD_NOT_FOUND', status: 404 })
    api.post
      .mockRejectedValueOnce(gone)
      .mockResolvedValueOnce({ data: { upload_id: 'u2' } })
      .mockResolvedValueOnce({ data: { imported: 2 } })
    const r = await runSheetImport({ importPath: '/x', file: file(), dryRun: false, upload: { uploadId: 'old' } })
    expect(api.post.mock.calls.map(c => [c[0], c[1].upload_id])).toEqual([['/x', 'old'], ['/x/chunks', undefined], ['/x', 'u2']])
    expect(r.summary.imported).toBe(2)
  })
})
