import { useState } from 'react'
import { recordAnalyticsEvent } from '../lib/analytics'
import { downloadBlob, fileStem, zipFiles } from '../lib/files'
import { rasterizePdf } from './raster'
import { DropArea, ToolLayout, isPdf, useToolOpen } from './shared'

export function PdfToImagesTool() {
  useToolOpen('pdf-to-images')
  const [name, setName] = useState('')
  const [bytes, setBytes] = useState<Uint8Array | null>(null)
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
    recordAnalyticsEvent('pdf-to-images_attempt')
    try {
      const pages = await rasterizePdf(bytes, { scale: 2, type: 'image/png' }, (done, total) => setProgress(`Page ${done} of ${total}`))
      const stem = fileStem(name)
      if (pages.length === 1) {
        const image = pages[0].bytes
        const copy = new Uint8Array(image.byteLength)
        copy.set(image)
        downloadBlob(new Blob([copy], { type: 'image/png' }), `${stem}.png`)
        setStatus('Your download has started.')
      } else {
        const archive = zipFiles(pages.map((page, index) => ({ name: `${stem}-${index + 1}.png`, data: page.bytes })))
        downloadBlob(new Blob([archive], { type: 'application/zip' }), `${stem}-images.zip`)
        setStatus(`${pages.length} images are in the download.`)
      }
      recordAnalyticsEvent('tool_success:pdf-to-images')
    } catch (caught) {
      recordAnalyticsEvent('pdf-to-images_failure')
      setError(caught instanceof Error ? caught.message : 'Could not turn that PDF into images.')
    } finally {
      setProgress(null)
      setBusy(false)
    }
  }

  return (
    <ToolLayout eyebrow="A picture of each page" title="PDF to" accent="images." copy="Each page becomes a PNG. Several pages download together. Nothing is uploaded.">
      {!bytes && <DropArea accept="application/pdf,.pdf" busy={busy} title="Drop a PDF here" hint="One PDF · PNG pages" onFiles={open} />}
      {bytes && (
        <>
          <div className="file-area-top">
            <div>
              <h3>{name}</h3>
              <p>{progress ?? 'Ready to render the pages.'}</p>
            </div>
            <button type="button" className="clear-button" disabled={busy} onClick={() => { setBytes(null); setStatus(null); setError(null) }}>Remove</button>
          </div>
          <div className="tool-footer">
            <div className="privacy-note">
              <strong>Private by design</strong>
              <small>Your file is processed in your browser.</small>
            </div>
            <button type="button" className="merge-button" disabled={busy} onClick={() => void run()}>{busy ? 'Working…' : 'Download images'}</button>
          </div>
        </>
      )}
      {error && <div className="status-message error" role="alert">{error}</div>}
      {status && <div className="status-message success" role="status">{status}</div>}
    </ToolLayout>
  )
}
