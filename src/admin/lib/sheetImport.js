import { api } from '../api/client.js'

// Bulk Excel / CSV import, read in the browser and sent as JSON.
//
// The live site sits behind a firewall that refuses any request body over
// 8 KB, so a spreadsheet cannot be uploaded as a file. Instead the sheet is
// read here into a grid of cell text — exactly as the server reads a file —
// and sent as small JSON requests (the same API client, token and headers as
// every other admin call): the cells in pieces to `<importPath>/chunks`, then
// one small request to `<importPath>` that runs the import on them. The
// server applies every check of a file upload and returns the same summary.

export const IMPORT_MAX_ROWS = 1000
const SPARE_ROWS = 10 // title lines and the headings above the data
// Bytes of segments per request: with the request's other fields well under
// the firewall's 8 KB.
export const CHUNK_BYTES = 6000

export class SheetError extends Error {}
const tooManyRows = () => new SheetError(`A file can hold at most ${IMPORT_MAX_ROWS} rows; split it into smaller files`)

const headerKey = v => String(v ?? '').toLowerCase().replace(/[^a-z0-9]/g, '')
const pad = n => String(n).padStart(2, '0')

// A number cell as the digits it holds: Excel keeps 12-digit Aadhaar and
// 10-digit mobile numbers exactly, even when it shows them as 2.34568E+11.
function numberText(v) {
  if (Number.isInteger(v)) return Number.isSafeInteger(v) ? String(v) : BigInt(Math.round(v)).toString()
  return String(v)
}

// A cell's value as trimmed text; date cells as YYYY-MM-DD from Excel's day
// number, with no time-zone shift. (Same rules as the server's reader.)
export function cellText(XLSX, cell) {
  if (!cell || cell.v === undefined || cell.v === null) return ''
  if (cell.t === 'n') {
    if (cell.z && XLSX.SSF.is_date(cell.z)) {
      const d = XLSX.SSF.parse_date_code(cell.v)
      if (d) return `${d.y}-${pad(d.m)}-${pad(d.d)}`
    }
    return numberText(cell.v)
  }
  if (cell.t === 'd' && cell.v instanceof Date) {
    const d = cell.v
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
  }
  if (cell.t === 'b') return cell.v ? 'TRUE' : 'FALSE'
  if (cell.t === 'e') return ''
  return String(cell.v).replace(/ /g, ' ').trim()
}

function readFile(file, as) {
  if (as === 'text' && file.text) return file.text()
  if (as === 'buffer' && file.arrayBuffer) return file.arrayBuffer()
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(r.result)
    r.onerror = () => reject(r.error)
    if (as === 'text') r.readAsText(file, 'utf-8')
    else r.readAsArrayBuffer(file)
  })
}

// The workbook's sheet named `sheetName` (or its first) as a grid:
// [{ row, cells }] for every row holding a value, `row` being the sheet's
// 1-based row number and `cells` the text of each column (0 = column A).
export function workbookGrid(XLSX, wb, sheetName) {
  const name = (sheetName && wb.SheetNames.find(n => headerKey(n) === headerKey(sheetName))) || wb.SheetNames[0]
  const sheet = name && wb.Sheets[name]
  if (!sheet || !sheet['!ref']) throw new SheetError('The file has no rows')
  const range = XLSX.utils.decode_range(sheet['!ref'])
  const grid = []
  for (let r = range.s.r; r <= range.e.r; r += 1) {
    const cells = []
    for (let c = range.s.c; c <= range.e.c; c += 1) {
      const v = cellText(XLSX, sheet[XLSX.utils.encode_cell({ r, c })])
      if (v !== '') cells[c] = v
    }
    if (cells.length) grid.push({ row: r + 1, cells: Array.from(cells, v => v ?? '') })
    if (grid.length > IMPORT_MAX_ROWS + SPARE_ROWS) throw tooManyRows()
  }
  if (!grid.length) throw new SheetError('The file has no rows')
  return grid
}

// Reads an .xlsx / .xls / .csv file into a grid (see workbookGrid). CSV is
// read as UTF-8 text with every value kept as typed (Marathi, Aadhaar).
export async function readSheetGrid(file, { sheetName } = {}) {
  const XLSX = await import('xlsx')
  const csv = /\.csv$/i.test(file.name)
  let wb
  try {
    wb = csv
      ? XLSX.read(String(await readFile(file, 'text')).replace(/^﻿/, ''), { type: 'string', raw: true, dense: false })
      : XLSX.read(new Uint8Array(await readFile(file, 'buffer')), { type: 'array', cellDates: false, cellNF: true, dense: false })
  } catch {
    throw new SheetError('The file could not be read. Save it as .xlsx, .xls or .csv and try again.')
  }
  return workbookGrid(XLSX, wb, sheetName)
}

const bytes = v => new TextEncoder().encode(JSON.stringify(v)).length

// Splits a grid into pieces of segments ([{ row, col, cells }]) of at most
// `budget` bytes of JSON each: whole rows when they fit, otherwise cell by
// cell, and a very long cell in several pieces (the server joins pieces of
// the same row and column in the order they arrive).
export function packSegments(grid, budget = CHUNK_BYTES) {
  const chunks = []
  let cur = []
  let used = 2
  const push = seg => {
    const n = bytes(seg) + 1
    if (cur.length && used + n > budget) {
      chunks.push(cur)
      cur = []
      used = 2
    }
    cur.push(seg)
    used += n
  }
  for (const { row, cells } of grid) {
    if (bytes({ row, col: 0, cells }) + 3 <= budget) {
      push({ row, col: 0, cells })
      continue
    }
    cells.forEach((text, col) => {
      if (text === '') return
      if (bytes({ row, col, cells: [text] }) + 3 <= budget) {
        push({ row, col, cells: [text] })
        return
      }
      const chars = Array.from(text)
      let i = 0
      while (i < chars.length) {
        let n = Math.min(chars.length - i, 2000)
        while (n > 1 && bytes({ row, col, cells: [chars.slice(i, i + n).join('')] }) + 3 > budget) n = Math.floor(n / 2)
        push({ row, col, cells: [chars.slice(i, i + n).join('')] })
        i += n
      }
    })
  }
  if (cur.length) chunks.push(cur)
  return chunks
}

// Sends the grid's pieces; returns the upload id the import request names.
export async function stageGrid(importPath, grid, onProgress) {
  const chunks = packSegments(grid)
  let uploadId
  for (let i = 0; i < chunks.length; i += 1) {
    const res = await api.post(`${importPath}/chunks`, uploadId ? { upload_id: uploadId, segments: chunks[i] } : { segments: chunks[i] })
    uploadId = res.data.upload_id
    onProgress?.(Math.round(((i + 1) / chunks.length) * 100))
  }
  return uploadId
}

// Runs an import (or a dry run) of `file`. `upload` is what an earlier call
// returned for the same file ({ uploadId }), so importing after "Validate
// only" sends nothing again. Returns { summary, upload }.
export async function runSheetImport({ importPath, file, sheetName, dryRun, extra = {}, upload, onProgress }) {
  const fields = { file_name: file.name, dry_run: !!dryRun }
  for (const [k, v] of Object.entries(extra)) if (v !== '' && v != null) fields[k] = v

  const stage = async () => {
    const grid = await readSheetGrid(file, { sheetName })
    return { uploadId: await stageGrid(importPath, grid, onProgress) }
  }
  let staged = upload?.uploadId ? upload : await stage()
  if (staged === upload) onProgress?.(100) // nothing to send: the server is working
  let res
  try {
    res = await api.post(importPath, { ...fields, upload_id: staged.uploadId })
  } catch (err) {
    // Expired (kept for a day) or already imported: send the file again once.
    if (err.code !== 'IMPORT_UPLOAD_NOT_FOUND' || !upload?.uploadId) throw err
    staged = await stage()
    res = await api.post(importPath, { ...fields, upload_id: staged.uploadId })
  }
  // After a real import the server has dropped the pieces.
  return { summary: res.data, upload: dryRun ? staged : null }
}
