import { useRef, useState } from 'react'
import { CheckCircle2, Download, FileSpreadsheet, RotateCcw, Upload } from 'lucide-react'
import { api } from '../../api/client.js'
import { runSheetImport } from '../../lib/sheetImport.js'
import { Modal } from './Modal.jsx'
import { Badge } from './Badge.jsx'

export const IMPORT_ACCEPT = '.xlsx,.xls,.csv'
export const IMPORT_MAX_MB = 5
const EXTENSIONS = ['.xlsx', '.xls', '.csv']

const STATUS = {
  imported: { label: 'Imported', tone: 'ok' },
  ready: { label: 'Ready', tone: 'ok' },
  skipped: { label: 'Skipped', tone: 'warn' },
  failed: { label: 'Failed', tone: 'bad' },
}
const rowStatus = (r, dryRun) => (dryRun && r.status === 'imported' ? 'ready' : r.status)
export const rowDetails = r => (r.errors?.length ? r.errors.map(e => `${e.column}: ${e.message}`).join('; ') : r.message || '')

// A file chosen for import: refused here when its type or size is wrong.
export function checkImportFile(file) {
  if (!file) return 'Choose an Excel or CSV file'
  const ext = (file.name.match(/\.[^.]+$/)?.[0] || '').toLowerCase()
  if (!EXTENSIONS.includes(ext)) return 'Choose an Excel (.xlsx, .xls) or CSV file'
  if (file.size > IMPORT_MAX_MB * 1024 * 1024) return `The file can be at most ${IMPORT_MAX_MB} MB`
  return ''
}

const csvCell = v => {
  const s = String(v ?? '')
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

// The summary as a CSV (UTF-8 with BOM so Excel shows Marathi correctly).
export function reportCsv(summary) {
  const lines = [['Row', 'Status', 'Record', 'Details']]
  for (const r of summary.rows) lines.push([r.row, STATUS[rowStatus(r, summary.dry_run)].label, r.title, rowDetails(r)])
  return `﻿${lines.map(l => l.map(csvCell).join(',')).join('\r\n')}\r\n`
}

function saveText(text, name) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

// The message for a failed import. A 403 without the API's own error code
// is the site's firewall (an HTML page), not a permission the API refused.
export function importErrorMessage(err) {
  if (err?.status === 403 && !err.code) {
    return 'The request was blocked by the website firewall (HTTP 403) before it reached the server. Try again; if it keeps happening, report it to the site administrator.'
  }
  return err?.details?.[0]?.message || err?.message || 'The import failed'
}

// Bulk import from an Excel / CSV sheet: download the sample template, pick
// a file, validate or import it, then review a row-by-row summary.
// The file is read in the browser and sent as JSON (see lib/sheetImport.js);
// `sheetName` is the sheet read when the workbook has several.
// `fields` renders extra inputs (e.g. the target event); `extra` holds their
// values, sent with the rows; `extraError` gates the buttons.
export function BulkImportModal({
  open, onClose, onImported, title, noun, importPath, templatePath, templateName, sheetName, intro, fields, extra = {}, extraError = '',
}) {
  const [file, setFile] = useState(null)
  const [fileError, setFileError] = useState('')
  const [validateOnly, setValidateOnly] = useState(false)
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState(0)
  const [error, setError] = useState('')
  const [summary, setSummary] = useState(null)
  const [filter, setFilter] = useState('')
  const [downloading, setDownloading] = useState(false)
  // The rows already sent for this file by a "Validate only" run.
  const [staged, setStaged] = useState(null)
  const input = useRef(null)

  function reset() {
    setFile(null)
    setStaged(null)
    setFileError('')
    setError('')
    setSummary(null)
    setFilter('')
    setProgress(0)
    if (input.current) input.current.value = ''
  }

  function close() {
    if (busy) return
    reset()
    setValidateOnly(false)
    onClose()
  }

  function choose(f) {
    setSummary(null)
    setError('')
    setStaged(null)
    setFile(f || null)
    setFileError(f ? checkImportFile(f) : '')
  }

  async function template() {
    setDownloading(true)
    setError('')
    try {
      await api.download(templatePath, templateName)
    } catch (err) {
      setError(err.message)
    } finally {
      setDownloading(false)
    }
  }

  async function run(dryRun) {
    const problem = checkImportFile(file)
    if (problem) {
      setFileError(problem)
      return
    }
    if (extraError) return
    setBusy(true)
    setError('')
    setProgress(0)
    try {
      // The event chosen for a dry run is the one the import uses.
      const { summary: result, upload } = await runSheetImport({
        importPath, file, sheetName, dryRun, extra, onProgress: setProgress,
        upload: staged && staged.extraKey === JSON.stringify(extra) ? staged : null,
      })
      setStaged(upload ? { ...upload, extraKey: JSON.stringify(extra) } : null)
      setSummary(result)
      setFilter(result.failed || result.skipped ? 'problems' : '')
      if (!dryRun && result.imported) onImported?.(result)
    } catch (err) {
      setError(importErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const dryRun = summary?.dry_run
  const shown = (summary?.rows || []).filter(r => (
    !filter ? true : filter === 'problems' ? r.status !== 'imported' : r.status === filter
  ))
  const filters = summary ? [
    ['', `All (${summary.total})`],
    ['problems', `Needs attention (${summary.skipped + summary.failed})`],
    ['imported', `${dryRun ? 'Ready' : 'Imported'} (${summary.imported})`],
    ['skipped', `Skipped (${summary.skipped})`],
    ['failed', `Failed (${summary.failed})`],
  ] : []

  const footer = summary ? (
    <>
      <button type="button" className="a-btn a-btn-ghost" onClick={() => saveText(reportCsv(summary), `${noun}-import-report.csv`)}>
        <Download size={16} /> Download report
      </button>
      <button type="button" className="a-btn a-btn-secondary" onClick={reset}><RotateCcw size={16} /> Another file</button>
      {dryRun && summary.imported > 0 ? (
        <button type="button" className="a-btn a-btn-primary" onClick={() => run(false)} disabled={busy}>
          {busy ? 'Importing…' : `Import ${summary.imported} ${noun}`}
        </button>
      ) : (
        <button type="button" className="a-btn a-btn-primary" onClick={close}>Done</button>
      )}
    </>
  ) : (
    <>
      <button type="button" className="a-btn a-btn-ghost" onClick={close} disabled={busy}>Cancel</button>
      <button type="button" className="a-btn a-btn-primary" onClick={() => run(validateOnly)} disabled={busy || !file || !!fileError || !!extraError}>
        <Upload size={16} /> {busy ? (progress > 0 && progress < 100 ? `Sending rows… ${progress}%` : progress ? 'Processing…' : 'Reading file…') : validateOnly ? 'Validate file' : `Import ${noun}`}
      </button>
    </>
  )

  return (
    <Modal open={open} onClose={close} title={title} size="xl" footer={footer}>
      {!summary ? (
        <div className="a-form-section">
          {intro}
          <div className="pt-import-template">
            <FileSpreadsheet size={28} aria-hidden="true" />
            <div>
              <span className="td-bold">Sample template (.xlsx)</span>
              <span className="a-row-sub">Headings, two example rows, the valid options and instructions. Replace the examples with your own rows.</span>
            </div>
            <button type="button" className="a-btn a-btn-secondary" onClick={template} disabled={downloading}>
              <Download size={16} /> {downloading ? 'Preparing…' : 'Download sample template'}
            </button>
          </div>

          {fields}

          <div className={`a-field ${fileError ? 'has-error' : ''}`}>
            <label className="a-label a-label-required" htmlFor="bulk-import-file">Excel or CSV file</label>
            <label
              className={`pt-dropzone ${file ? 'has-file' : ''}`}
              onDragOver={e => e.preventDefault()}
              onDrop={e => { e.preventDefault(); choose(e.dataTransfer.files?.[0]) }}
            >
              <input
                ref={input}
                id="bulk-import-file"
                type="file"
                accept={IMPORT_ACCEPT}
                className="pt-dropzone-input"
                onChange={e => choose(e.target.files?.[0])}
              />
              <Upload size={22} aria-hidden="true" />
              {file ? (
                <span><strong>{file.name}</strong> · {Math.max(1, Math.round(file.size / 1024))} KB — click to choose another</span>
              ) : (
                <span>Drop a file here or <strong>click to choose</strong> · .xlsx, .xls or .csv, up to {IMPORT_MAX_MB} MB and 1000 rows</span>
              )}
            </label>
            {fileError && <span className="a-field-error">{fileError}</span>}
          </div>

          <label className="a-checkbox-label">
            <input type="checkbox" className="a-checkbox" checked={validateOnly} onChange={e => setValidateOnly(e.target.checked)} />
            Validate only — check every row without saving anything
          </label>
          {error && <p className="a-notice a-notice-bad" role="alert">{error}</p>}
        </div>
      ) : (
        <div className="a-form-section">
          {dryRun ? (
            <p className="a-notice a-notice-info">Validation only — nothing was saved. {summary.imported ? `Import the ${summary.imported} valid row(s) with the button below, or fix the file and check it again.` : 'Fix the rows below and check the file again.'}</p>
          ) : summary.imported > 0 ? (
            <p className="a-notice a-notice-ok"><CheckCircle2 size={16} /> {summary.imported} {noun} imported{summary.batch ? <> as batch <strong className="pt-mono">{summary.batch}</strong></> : ''} — marked “Bulk imported” in the list.{summary.skipped + summary.failed ? ' Rows that were skipped or failed are listed below; fix them in a new file to import them.' : ''}</p>
          ) : (
            <p className="a-notice a-notice-warn">Nothing was imported. Fix the rows below and try again.</p>
          )}
          {error && <p className="a-notice a-notice-bad" role="alert">{error}</p>}
          <div className="a-stat-grid pt-import-stats">
            <div className="a-stat-tile"><span className="a-stat-label">Rows processed</span><span className="a-stat-value">{summary.total}</span></div>
            <div className="a-stat-tile"><span className="a-stat-label">{dryRun ? 'Ready to import' : 'Imported'}</span><span className="a-stat-value pt-ok">{summary.imported}</span></div>
            <div className="a-stat-tile"><span className="a-stat-label">Skipped (duplicate / conflict)</span><span className="a-stat-value pt-warn">{summary.skipped}</span></div>
            <div className="a-stat-tile"><span className="a-stat-label">Failed (validation)</span><span className="a-stat-value pt-bad">{summary.failed}</span></div>
          </div>
          <div className="pt-import-filters" role="tablist" aria-label="Filter rows">
            {filters.map(([k, label]) => (
              <button key={k || 'all'} type="button" role="tab" aria-selected={filter === k} className={`a-btn a-btn-sm ${filter === k ? 'a-btn-primary' : 'a-btn-ghost'}`} onClick={() => setFilter(k)}>{label}</button>
            ))}
          </div>
          <div className="a-table-scroll pt-import-table">
            <table className="a-table">
              <thead>
                <tr><th>Row</th><th>Status</th><th>Record</th><th>Details</th></tr>
              </thead>
              <tbody>
                {shown.map(r => {
                  const s = STATUS[rowStatus(r, dryRun)]
                  return (
                    <tr key={r.row}>
                      <td className="td-bold">{r.row}</td>
                      <td><Badge tone={s.tone}>{s.label}</Badge></td>
                      <td>{r.title || <span className="a-text-muted">—</span>}</td>
                      <td>
                        {r.errors?.length ? (
                          <ul className="pt-import-errors">
                            {r.errors.map((e, i) => <li key={i}><strong>{e.column}:</strong> {e.message}</li>)}
                          </ul>
                        ) : <span className="a-text-sm">{r.message}</span>}
                      </td>
                    </tr>
                  )
                })}
                {!shown.length && <tr><td colSpan={4} className="a-text-muted">No rows</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </Modal>
  )
}
