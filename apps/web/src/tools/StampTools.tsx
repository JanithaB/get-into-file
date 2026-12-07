import { addPageNumbers, inspectPdf, watermarkPdf } from '@easydoc/pdf'
import { useState } from 'react'
import { recordAnalyticsEvent } from '../lib/analytics'
import { downloadBlob, fileStem, pdfBlob } from '../lib/files'
import { DropArea, ToolLayout, isPdf, useToolOpen } from './shared'

export function WatermarkTool() {
  return <StampTool mode="watermark" />
}

export function PageNumbersTool() {
  return <StampTool mode="numbers" />
}

function StampTool({ mode }: { mode: 'watermark' | 'numbers' }) {
  const id = mode === 'watermark' ? 'watermark' : 'page-numbers'
  useToolOpen(id)
  const [name, setName] = useState('')
  const [bytes, setBytes] = useState<Uint8Array | null>(null)
  const [count, setCount] = useState(0)
  const [text, setText] = useState('DRAFT')
  const [startAt, setStartAt] = useState(1)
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
      if (info.pageCount === 0) throw new Error('This PDF has no pages.')
      setBytes(next)
      setName(file.name)
      setCount(info.pageCount)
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
    recordAnalyticsEvent(`${id}_attempt`)
    try {
      const output = mode === 'watermark' ? await watermarkPdf(bytes, text) : await addPageNumbers(bytes, startAt)
      downloadBlob(pdfBlob(output), `${fileStem(name)}.pdf`)
      recordAnalyticsEvent(`tool_success:${id}`)
      setStatus('Your download has started.')
    } catch (caught) {
      recordAnalyticsEvent(`${id}_failure`)
      setError(caught instanceof Error ? caught.message : 'Could not update that PDF.')
    } finally {
      setBusy(false)
    }
  }

  const details = mode === 'watermark'
    ? { eyebrow: 'A quiet mark', title: 'Watermark', accent: 'every page.', copy: 'The words are placed in the middle of each page. The file stays on this device.' }
    : { eyebrow: 'Count the sheets', title: 'Number', accent: 'the pages.', copy: 'A page number is added at the bottom center of each page.' }

  return (
    <ToolLayout eyebrow={details.eyebrow} title={details.title} accent={details.accent} copy={details.copy}>
      {!bytes && <DropArea accept="application/pdf,.pdf" busy={busy} title="Drop a PDF here" hint="One PDF · Nothing is uploaded" onFiles={files => void open(files)} />}
      {bytes && (
        <>
          <div className="file-area-top">
            <div>
              <h3>{name}</h3>
              <p>{count} {count === 1 ? 'page' : 'pages'}</p>
            </div>
            <button type="button" className="clear-button" disabled={busy} onClick={() => { setBytes(null); setStatus(null); setError(null) }}>Remove</button>
          </div>
          {mode === 'watermark' ? (
            <label className="option-row">
              Text
              <input className="field" value={text} onChange={event => setText(event.target.value)} aria-label="Watermark text" />
            </label>
          ) : (
            <label className="option-row">
              Start at
              <input className="field" type="number" value={startAt} onChange={event => setStartAt(Number(event.target.value))} aria-label="First page number" />
            </label>
          )}
          <div className="tool-footer">
            <div className="privacy-note">
              <strong>Private by design</strong>
              <small>Your file is processed in your browser.</small>
            </div>
            <button type="button" className="merge-button" disabled={busy || (mode === 'watermark' && !text.trim())} onClick={() => void run()}>
              {busy ? 'Working…' : 'Download PDF'}
            </button>
          </div>
        </>
      )}
      {error && <div className="status-message error" role="alert">{error}</div>}
      {status && <div className="status-message success" role="status">{status}</div>}
    </ToolLayout>
  )
}
