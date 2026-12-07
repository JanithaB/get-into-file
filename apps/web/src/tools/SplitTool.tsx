import { inspectPdf, parsePageGroups, splitPdf } from '@easydoc/pdf'
import { useState } from 'react'
import { recordAnalyticsEvent } from '../lib/analytics'
import { downloadBlob, fileStem, pdfBlob, zipFiles } from '../lib/files'
import { DropArea, ToolLayout, isPdf, useToolOpen } from './shared'

export function SplitTool() {
  useToolOpen('split')
  const [name, setName] = useState('')
  const [bytes, setBytes] = useState<Uint8Array | null>(null)
  const [count, setCount] = useState(0)
  const [everyPage, setEveryPage] = useState(true)
  const [ranges, setRanges] = useState('')
  const [status, setStatus] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function open(files: File[]) {
    const file = files[0]
    if (!file) return
    if (!isPdf(file)) {
      setError('Please choose a PDF file.')
      return
    }
    setBusy(true)
    setError(null)
    setStatus(null)
    try {
      const next = new Uint8Array(await file.arrayBuffer())
      const info = await inspectPdf(next)
      if (info.pageCount < 2) throw new Error('This PDF needs at least two pages to split.')
      setBytes(next)
      setName(file.name)
      setCount(info.pageCount)
      setRanges(`1-${Math.ceil(info.pageCount / 2)}, ${Math.ceil(info.pageCount / 2) + 1}-${info.pageCount}`)
    } catch (caught) {
      setBytes(null)
      setError(caught instanceof Error ? caught.message : 'Could not open that PDF.')
    } finally {
      setBusy(false)
    }
  }

  async function run() {
    if (!bytes || busy) return
    setBusy(true)
    setError(null)
    recordAnalyticsEvent('split_attempt')
    try {
      const groups = everyPage
        ? Array.from({ length: count }, (_, index) => [index + 1])
        : parsePageGroups(ranges, count)
      const outputs = await splitPdf(bytes, groups)
      const stem = fileStem(name)
      if (outputs.length === 1) {
        downloadBlob(pdfBlob(outputs[0]), `${stem}.pdf`)
      } else {
        const archive = zipFiles(outputs.map((data, index) => ({ name: `${stem}-${index + 1}.pdf`, data })))
        downloadBlob(new Blob([archive], { type: 'application/zip' }), `${stem}-split.zip`)
      }
      recordAnalyticsEvent('tool_success:split')
      setStatus(outputs.length === 1 ? 'Your download has started.' : `${outputs.length} PDFs are in the download.`)
    } catch (caught) {
      recordAnalyticsEvent('split_failure')
      setError(caught instanceof Error ? caught.message : 'Could not split that PDF.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <ToolLayout eyebrow="One file, several pieces" title="Split a PDF" accent="where you choose." copy="Separate every page, or give ranges such as 1-2, 3-5. The pieces stay on this device.">
      {!bytes && <DropArea accept="application/pdf,.pdf" busy={busy} title="Drop a PDF here" hint="One PDF · At least two pages" onFiles={files => void open(files)} />}
      {bytes && (
        <>
          <div className="file-area-top">
            <div>
              <h3>{name}</h3>
              <p>{count} pages</p>
            </div>
            <button type="button" className="clear-button" disabled={busy} onClick={() => { setBytes(null); setStatus(null); setError(null) }}>Remove</button>
          </div>
          <label className="option-row">
            <input type="radio" name="split-mode" checked={everyPage} onChange={() => setEveryPage(true)} />
            Every page
          </label>
          <label className="option-row">
            <input type="radio" name="split-mode" checked={!everyPage} onChange={() => setEveryPage(false)} />
            Ranges
            <input className="field" value={ranges} disabled={everyPage} onChange={event => setRanges(event.target.value)} aria-label="Page ranges" />
          </label>
          <div className="tool-footer">
            <div className="privacy-note">
              <strong>Private by design</strong>
              <small>Your file is processed in your browser.</small>
            </div>
            <button type="button" className="merge-button" disabled={busy} onClick={() => void run()}>{busy ? 'Working…' : 'Download'}</button>
          </div>
        </>
      )}
      {error && <div className="status-message error" role="alert">{error}</div>}
      {status && <div className="status-message success" role="status">{status}</div>}
    </ToolLayout>
  )
}
