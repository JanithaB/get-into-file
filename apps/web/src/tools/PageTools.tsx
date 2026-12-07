import { deletePages, extractPages, inspectPdf, rotatePages } from '@easydoc/pdf'
import { useState } from 'react'
import { recordAnalyticsEvent } from '../lib/analytics'
import { downloadBlob, fileStem, pdfBlob } from '../lib/files'
import { DropArea, PagePicks, ToolLayout, isPdf, useToolOpen } from './shared'

type Mode = 'delete' | 'extract' | 'rotate'

const copy: Record<Mode, { id: string; eyebrow: string; title: string; accent: string; text: string; button: string }> = {
  delete: {
    id: 'delete',
    eyebrow: 'Leave the rest',
    title: 'Remove the',
    accent: 'pages you do not need.',
    text: 'Pick the pages to drop. The rest stay in order, on this device.',
    button: 'Download PDF'
  },
  extract: {
    id: 'extract',
    eyebrow: 'Just those pages',
    title: 'Pull out',
    accent: 'the pages you want.',
    text: 'Choose the pages to keep. They are saved as a new PDF, in the order you pick them.',
    button: 'Download PDF'
  },
  rotate: {
    id: 'rotate',
    eyebrow: 'Turn the page',
    title: 'Rotate',
    accent: 'the pages you choose.',
    text: 'Select pages and a turn. The new file downloads when it is ready.',
    button: 'Download PDF'
  }
}

export function DeleteTool() {
  return <PageTool mode="delete" />
}

export function ExtractTool() {
  return <PageTool mode="extract" />
}

export function RotateTool() {
  return <PageTool mode="rotate" />
}

function PageTool({ mode }: { mode: Mode }) {
  const details = copy[mode]
  useToolOpen(details.id)
  const [name, setName] = useState('')
  const [bytes, setBytes] = useState<Uint8Array | null>(null)
  const [count, setCount] = useState(0)
  const [selected, setSelected] = useState<number[]>([])
  const [turns, setTurns] = useState(1)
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
      setSelected(mode === 'rotate' ? Array.from({ length: info.pageCount }, (_, index) => index + 1) : [])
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
    recordAnalyticsEvent(`${details.id}_attempt`)
    try {
      const output = mode === 'delete'
        ? await deletePages(bytes, selected)
        : mode === 'extract'
          ? await extractPages(bytes, selected)
          : await rotatePages(bytes, selected, turns)
      downloadBlob(pdfBlob(output), `${fileStem(name)}.pdf`)
      recordAnalyticsEvent(`tool_success:${details.id}`)
      setStatus('Your download has started.')
    } catch (caught) {
      recordAnalyticsEvent(`${details.id}_failure`)
      setError(caught instanceof Error ? caught.message : 'That change did not work.')
    } finally {
      setBusy(false)
    }
  }

  const blocked = !bytes || selected.length === 0 || (mode === 'delete' && selected.length === count)

  return (
    <ToolLayout eyebrow={details.eyebrow} title={details.title} accent={details.accent} copy={details.text}>
      {!bytes && <DropArea accept="application/pdf,.pdf" busy={busy} title="Drop a PDF here" hint="One PDF · Nothing is uploaded" onFiles={files => void open(files)} />}
      {bytes && (
        <>
          <div className="file-area-top">
            <div>
              <h3>{name}</h3>
              <p>{count} {count === 1 ? 'page' : 'pages'}. {mode === 'delete' ? 'Selected pages are removed.' : 'Selected pages are used.'}</p>
            </div>
            <button type="button" className="clear-button" disabled={busy} onClick={() => { setBytes(null); setSelected([]); setStatus(null); setError(null) }}>Remove</button>
          </div>
          <PagePicks count={count} selected={selected} onChange={setSelected} />
          {mode === 'rotate' && (
            <label className="option-row">
              Turn
              <select value={turns} onChange={event => setTurns(Number(event.target.value))}>
                <option value={1}>90° clockwise</option>
                <option value={2}>180°</option>
                <option value={3}>270° clockwise</option>
              </select>
            </label>
          )}
          <div className="tool-footer">
            <div className="privacy-note">
              <strong>Private by design</strong>
              <small>Your file is processed in your browser.</small>
            </div>
            <button type="button" className="merge-button" disabled={blocked || busy} onClick={() => void run()}>
              {busy ? 'Working…' : details.button}
            </button>
          </div>
        </>
      )}
      {error && <div className="status-message error" role="alert">{error}</div>}
      {status && <div className="status-message success" role="status">{status}</div>}
    </ToolLayout>
  )
}
