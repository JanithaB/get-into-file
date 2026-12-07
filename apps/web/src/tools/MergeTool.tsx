import { mergePdfs } from '@easydoc/pdf'
import { formatBytes } from '@easydoc/shared'
import { useEffect, useRef, useState } from 'react'
import { recordAnalyticsEvent } from '../lib/analytics'

type Item = { id: string; file: File }

type Status = { type: 'info' | 'error' | 'success'; text: string } | null

function isPdf(file: File) {
  return file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')
}

export function MergeTool() {
  const inputRef = useRef<HTMLInputElement>(null)
  const [files, setFiles] = useState<Item[]>([])
  const [status, setStatus] = useState<Status>(null)
  const [merging, setMerging] = useState(false)
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)
  const [dragOver, setDragOver] = useState(false)
  const dragIndex = useRef<number | null>(null)

  useEffect(() => {
    recordAnalyticsEvent('tool_open:merge')
  }, [])

  function addFiles(list: FileList | File[] | null) {
    const incoming = Array.from(list ?? [])
    const accepted = incoming.filter(isPdf)
    const rejected = incoming.length - accepted.length
    if (accepted.length) {
      setFiles(current => [
        ...current,
        ...accepted.map(file => ({ id: crypto.randomUUID(), file }))
      ])
    }
    if (rejected) {
      setStatus({
        type: 'error',
        text: `${rejected} file${rejected === 1 ? ' was' : 's were'} skipped. Please choose PDF files only.`
      })
    } else if (accepted.length) {
      setStatus(null)
    }
    if (inputRef.current) inputRef.current.value = ''
  }

  function move(from: number, to: number) {
    if (to < 0 || to >= files.length || from === to) return
    setFiles(current => {
      const next = [...current]
      const [item] = next.splice(from, 1)
      next.splice(to, 0, item)
      return next
    })
  }

  async function merge() {
    if (merging || files.length < 2) return
    setMerging(true)
    setStatus(null)
    setProgress({ done: 0, total: files.length })
    recordAnalyticsEvent('merge_attempt')
    try {
      const inputs = await Promise.all(
        files.map(async item => ({
          name: item.file.name,
          bytes: new Uint8Array(await item.file.arrayBuffer())
        }))
      )
      const output = await mergePdfs(inputs, (done, total) => setProgress({ done, total }))
      const blob = new Blob([output.slice().buffer], { type: 'application/pdf' })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = 'merged-document.pdf'
      link.click()
      setTimeout(() => URL.revokeObjectURL(url), 30_000)
      recordAnalyticsEvent('merge_success')
      recordAnalyticsEvent('tool_success:merge')
      setStatus({
        type: 'success',
        text: `Your ${files.length} PDF files have been combined and the download has started.`
      })
    } catch (error) {
      recordAnalyticsEvent('merge_failure')
      setStatus({
        type: 'error',
        text: error instanceof Error ? error.message : 'Something went wrong while merging your PDFs.'
      })
      setProgress(null)
    } finally {
      setMerging(false)
    }
  }

  const total = files.reduce((sum, item) => sum + item.file.size, 0)

  return (
    <section className="tool-section">
      <div className="hero">
        <div className="eyebrow"><span className="eyebrow-dot" /> Your documents, together</div>
        <h1>All your PDFs.<br /><span>One simple file.</span></h1>
        <p className="hero-copy">Arrange your files, merge them in the order you choose, and download the combined PDF. The files stay on this device.</p>
      </div>

      <div className="tool-card">
        <div className="tool-heading">
          <div className="tool-icon" aria-hidden="true">▤</div>
          <div>
            <h2>Merge PDF files</h2>
            <p>Upload two or more PDF documents to get started.</p>
          </div>
        </div>

        <div
          className={`drop-zone${dragOver ? ' drag-over' : ''}${files.length ? ' hidden' : ''}`}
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
            addFiles(event.dataTransfer.files)
          }}
        >
          <h3>Drop your PDF files here</h3>
          <p>or <button type="button" className="text-button" onClick={event => { event.stopPropagation(); inputRef.current?.click() }}>browse files</button></p>
          <span className="file-hint">PDF files only · Select multiple files</span>
        </div>
        <input
          ref={inputRef}
          type="file"
          accept="application/pdf,.pdf"
          multiple
          hidden
          onChange={event => addFiles(event.target.files)}
        />

        {files.length > 0 && (
          <div className="file-area">
            <div className="file-area-top">
              <div>
                <h3>Your files <span className="file-count">{files.length}</span></h3>
                <p>Drag to reorder, or use the arrows.</p>
              </div>
              <button type="button" className="clear-button" onClick={() => { setFiles([]); setStatus(null); setProgress(null) }} disabled={merging}>
                Remove all
              </button>
            </div>
            <ol className="file-list">
              {files.map((item, index) => (
                <li
                  key={item.id}
                  className="file-row"
                  draggable={!merging}
                  onDragStart={() => { dragIndex.current = index }}
                  onDragOver={event => event.preventDefault()}
                  onDrop={() => {
                    if (dragIndex.current !== null) move(dragIndex.current, index)
                    dragIndex.current = null
                  }}
                >
                  <span className="pdf-badge">PDF</span>
                  <div className="file-meta">
                    <div className="file-name" title={item.file.name}>{item.file.name}</div>
                    <div className="file-size">{formatBytes(item.file.size)}</div>
                  </div>
                  <div className="file-actions">
                    <button type="button" className="icon-button" aria-label="Move file up" disabled={index === 0 || merging} onClick={() => move(index, index - 1)}>↑</button>
                    <button type="button" className="icon-button" aria-label="Move file down" disabled={index === files.length - 1 || merging} onClick={() => move(index, index + 1)}>↓</button>
                    <button type="button" className="icon-button remove" aria-label="Remove file" disabled={merging} onClick={() => setFiles(current => current.filter(file => file.id !== item.id))}>×</button>
                  </div>
                </li>
              ))}
            </ol>
            <div className="add-more-row">
              <button type="button" className="add-more-button" disabled={merging} onClick={() => inputRef.current?.click()}>+ Add more PDFs</button>
              <span className="total-size">{formatBytes(total)}</span>
            </div>
          </div>
        )}

        {status && <div className={`status-message ${status.type}`} role="status">{status.text}</div>}
        {progress && (
          <div className="progress-wrap">
            <div className="progress-track">
              <div className="progress-bar" style={{ width: `${Math.round((progress.done / progress.total) * 100)}%` }} />
            </div>
            <span>{merging ? `Processing ${progress.done} of ${progress.total}` : 'Your merged PDF is ready.'}</span>
          </div>
        )}

        <div className="tool-footer">
          <div className="privacy-note">
            <strong>Private by design</strong>
            <small>Your files are processed in your browser.</small>
          </div>
          <button type="button" className="merge-button" disabled={files.length < 2 || merging} onClick={() => void merge()}>
            {merging ? 'Merging…' : 'Merge PDFs →'}
          </button>
        </div>
      </div>
      <p className="below-note">No account needed. No file uploads. The merge happens on this device.</p>
    </section>
  )
}
