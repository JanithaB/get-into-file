import { useState } from 'react'
import { recordAnalyticsEvent } from '../lib/analytics'
import { downloadBlob, fileStem, pdfBlob } from '../lib/files'
import { compressPdf } from './raster'
import { DropArea, ToolLayout, isPdf, useToolOpen } from './shared'

export function CompressTool() {
  useToolOpen('compress')
  const [name, setName] = useState('')
  const [bytes, setBytes] = useState<Uint8Array | null>(null)
  const [level, setLevel] = useState(60)
  const [progress, setProgress] = useState<string | null>(null)
  const [status, setStatus] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  function open(files: File[]) {
    const file = files[0]
    if (!file) return
    if (!isPdf(file)) {
      setError('Please choose a PDF file.')
      return
    }
    setError(null)
    setStatus(null)
    setName(file.name)
    void file.arrayBuffer().then(buffer => setBytes(new Uint8Array(buffer)))
  }

  async function run() {
    if (!bytes || busy) return
    setBusy(true)
    setError(null)
    setStatus(null)
    recordAnalyticsEvent('compress_attempt')
    try {
      const output = await compressPdf(bytes, level, (done, total) => setProgress(`Page ${done} of ${total}`))
      downloadBlob(pdfBlob(output), `${fileStem(name)}-compressed.pdf`)
      recordAnalyticsEvent('tool_success:compress')
      setStatus('Your download has started. The pages are now pictures, so the text can no longer be selected.')
    } catch (caught) {
      recordAnalyticsEvent('compress_failure')
      setError(caught instanceof Error ? caught.message : 'Could not compress that PDF.')
    } finally {
      setProgress(null)
      setBusy(false)
    }
  }

  return (
    <ToolLayout eyebrow="A smaller file" title="Compress" accent="the PDF." copy="Higher compression makes a smaller file by redrawing each page as a picture. The work stays on this device.">
      {!bytes && <DropArea accept="application/pdf,.pdf" busy={busy} title="Drop a PDF here" hint="One PDF · Text will no longer be selectable" onFiles={open} />}
      {bytes && (
        <>
          <div className="file-area-top">
            <div>
              <h3>{name}</h3>
              <p>{progress ?? 'Choose how hard to compress.'}</p>
            </div>
            <button type="button" className="clear-button" disabled={busy} onClick={() => { setBytes(null); setStatus(null); setError(null) }}>Remove</button>
          </div>
          <label className="option-row">
            Compression
            <input type="range" min={0} max={100} value={level} onChange={event => setLevel(Number(event.target.value))} aria-valuetext={`${level}%`} />
            <span className="mono">{level}%</span>
          </label>
          <div className="tool-footer">
            <div className="privacy-note">
              <strong>Private by design</strong>
              <small>Your file is processed in your browser.</small>
            </div>
            <button type="button" className="merge-button" disabled={busy} onClick={() => void run()}>{busy ? 'Working…' : 'Download PDF'}</button>
          </div>
        </>
      )}
      {error && <div className="status-message error" role="alert">{error}</div>}
      {status && <div className="status-message success" role="status">{status}</div>}
    </ToolLayout>
  )
}
