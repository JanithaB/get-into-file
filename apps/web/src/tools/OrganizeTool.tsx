import { inspectPdf } from '@easydoc/pdf'
import { useEffect, useRef, useState } from 'react'
import { recordAnalyticsEvent } from '../lib/analytics'
import { Workspace } from '../workspace/Workspace'

type Status = { type: 'error'; text: string } | null

function isPdf(file: File) {
  return file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')
}

export function OrganizeTool() {
  const inputRef = useRef<HTMLInputElement>(null)
  const [dragOver, setDragOver] = useState(false)
  const [status, setStatus] = useState<Status>(null)
  const [opening, setOpening] = useState(false)
  const [session, setSession] = useState<{ name: string; bytes: Uint8Array } | null>(null)

  useEffect(() => {
    recordAnalyticsEvent('tool_open:organize')
  }, [])

  async function openFile(file: File | undefined) {
    if (!file || opening) return
    if (!isPdf(file)) {
      setStatus({ type: 'error', text: 'Please choose a PDF file.' })
      return
    }
    setOpening(true)
    setStatus(null)
    try {
      const bytes = new Uint8Array(await file.arrayBuffer())
      await inspectPdf(bytes)
      setSession({ name: file.name, bytes })
    } catch (error) {
      setStatus({
        type: 'error',
        text: error instanceof Error ? error.message : 'Could not open that PDF.'
      })
    } finally {
      setOpening(false)
      if (inputRef.current) inputRef.current.value = ''
    }
  }

  return (
    <section className="tool-section">
      <div className="hero">
        <div className="eyebrow"><span className="eyebrow-dot" /> Pages, in your order</div>
        <h1>Arrange the<br /><span>pages.</span></h1>
        <p className="hero-copy">Open a PDF to rotate, reorder, duplicate, or remove pages. The file stays on this device.</p>
      </div>
      <div className="tool-card">
        <div
          className={`drop-zone${dragOver ? ' drag-over' : ''}`}
          role="button"
          tabIndex={0}
          onClick={() => inputRef.current?.click()}
          onKeyDown={event => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault()
              inputRef.current?.click()
            }
          }}
          onDragEnter={event => {
            event.preventDefault()
            setDragOver(true)
          }}
          onDragOver={event => {
            event.preventDefault()
            setDragOver(true)
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={event => {
            event.preventDefault()
            setDragOver(false)
            void openFile(event.dataTransfer.files[0])
          }}
        >
          <h3>{opening ? 'Opening…' : 'Drop a PDF here'}</h3>
          <p>or <button type="button" className="text-button" onClick={event => { event.stopPropagation(); inputRef.current?.click() }}>browse files</button></p>
          <span className="file-hint">One PDF at a time · Nothing is uploaded</span>
        </div>
        <input
          ref={inputRef}
          type="file"
          accept="application/pdf,.pdf"
          hidden
          onChange={event => void openFile(event.target.files?.[0])}
        />
        {status && <div className={`status-message ${status.type}`} role="alert">{status.text}</div>}
      </div>
      <p className="below-note">No account needed. Page changes stay in this browser until you download.</p>
      {session && (
        <Workspace
          name={session.name}
          bytes={session.bytes}
          onBack={() => setSession(null)}
        />
      )}
    </section>
  )
}
