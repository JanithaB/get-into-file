import { deletePage, duplicatePage, insertBlankPage, movePage, rotatePage } from '@easydoc/pdf'
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { createPortal } from 'react-dom'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import { recordAnalyticsEvent } from '../lib/analytics'
import { isRenderCancel, openPdf, renderPdfPage } from './pdfView'

type Session = { history: Uint8Array[]; cursor: number }

const HISTORY_LIMIT = 20

function downloadName(name: string) {
  const trimmed = name.trim() || 'document'
  return trimmed.toLowerCase().endsWith('.pdf') ? trimmed : `${trimmed}.pdf`
}

function clampScale(value: number) {
  return Math.min(4, Math.max(0.25, Math.round(value * 100) / 100))
}

export function Workspace({
  name,
  bytes,
  onBack
}: {
  name: string
  bytes: Uint8Array
  onBack: () => void
}) {
  const [session, setSession] = useState<Session>({ history: [bytes], cursor: 0 })
  const [title, setTitle] = useState(name)
  const [active, setActive] = useState(0)
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null)
  const [pageCount, setPageCount] = useState(0)
  const [pagePoints, setPagePoints] = useState({ width: 612, height: 792 })
  const [mode, setMode] = useState<'fit-width' | 'fit-page' | 'manual'>('fit-width')
  const [manual, setManual] = useState(1)
  const [matSize, setMatSize] = useState({ width: 0, height: 0 })
  const [railOpen, setRailOpen] = useState(true)
  const [menuIndex, setMenuIndex] = useState<number | null>(null)
  const [dropIndex, setDropIndex] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const [downloaded, setDownloaded] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [coords, setCoords] = useState<{ x: number; y: number } | null>(null)
  const matRef = useRef<HTMLDivElement>(null)
  const sheetRef = useRef<HTMLCanvasElement>(null)
  const dragFrom = useRef<number | null>(null)
  const current = session.history[session.cursor]

  const fitWidth = Math.min(4, pagePoints.width > 0 ? Math.max(matSize.width - 64, 160) / pagePoints.width : 1)
  const fitPage = Math.min(fitWidth, pagePoints.height > 0 ? Math.max(matSize.height - 64, 160) / pagePoints.height : fitWidth)
  const scale = mode === 'manual' ? manual : mode === 'fit-page' ? fitPage : fitWidth
  const zoomLabel = `${Math.round((Number.isFinite(scale) ? scale : 1) * 100)}%`

  useEffect(() => {
    const root = document.getElementById('root')
    root?.setAttribute('inert', '')
    return () => root?.removeAttribute('inert')
  }, [])

  useEffect(() => {
    let cancelled = false
    const loading = openPdf(current)
    loading.promise.then(doc => {
      if (cancelled) return
      setPdf(doc)
      setPageCount(doc.numPages)
      setLoadError(null)
      setActive(index => Math.min(index, Math.max(doc.numPages - 1, 0)))
    }).catch(() => {
      if (!cancelled) {
        setPdf(null)
        setPageCount(0)
        setLoadError('Could not open this PDF. It may be damaged or password-protected.')
      }
    })
    return () => {
      cancelled = true
      loading.destroy()
      setPdf(null)
    }
  }, [current])

  useEffect(() => {
    const mat = matRef.current
    if (!mat) return
    const observer = new ResizeObserver(() => {
      setMatSize({ width: mat.clientWidth, height: mat.clientHeight })
    })
    observer.observe(mat)
    setMatSize({ width: mat.clientWidth, height: mat.clientHeight })
    return () => observer.disconnect()
  }, [loadError, pageCount])

  useEffect(() => {
    if (!pdf || pageCount === 0) return
    let cancelled = false
    pdf.getPage(active + 1).then(page => {
      if (cancelled) return
      const viewport = page.getViewport({ scale: 1 })
      setPagePoints({ width: viewport.width, height: viewport.height })
      page.cleanup()
    }).catch(() => {
      if (!cancelled) setLoadError('Could not read this page.')
    })
    return () => {
      cancelled = true
    }
  }, [pdf, active, pageCount])

  useEffect(() => {
    const canvas = sheetRef.current
    if (!pdf || !canvas || pageCount === 0 || matSize.width === 0) return
    const signal = { cancelled: false, task: null as null | { cancel: () => void } }
    renderPdfPage(pdf, active, canvas, scale, signal).catch(error => {
      if (!signal.cancelled && !isRenderCancel(error)) setLoadError('Could not draw this page.')
    })
    return () => {
      signal.cancelled = true
      signal.task?.cancel()
    }
  }, [pdf, active, scale, pageCount, matSize.width])

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const target = event.target
      if (!(target instanceof Element)) return
      if (target.closest('input, textarea, [role="menu"]')) return
      const meta = event.ctrlKey || event.metaKey
      if (meta && event.key.toLowerCase() === 'z') {
        event.preventDefault()
        if (event.shiftKey) redo()
        else undo()
        return
      }
      if (meta && event.key.toLowerCase() === 'y') {
        event.preventDefault()
        redo()
        return
      }
      if (event.key === 'ArrowDown' || event.key === 'ArrowRight' || event.key === 'PageDown') {
        event.preventDefault()
        setActive(index => Math.min(pageCount - 1, index + 1))
      }
      if (event.key === 'ArrowUp' || event.key === 'ArrowLeft' || event.key === 'PageUp') {
        event.preventDefault()
        setActive(index => Math.max(0, index - 1))
      }
      if (event.key === 'Escape') setMenuIndex(null)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  })

  function commit(next: Uint8Array, select: number) {
    setSession(currentSession => {
      const base = currentSession.history.slice(0, currentSession.cursor + 1)
      let history = [...base, next]
      if (history.length > HISTORY_LIMIT) history = history.slice(history.length - HISTORY_LIMIT)
      return { history, cursor: history.length - 1 }
    })
    setActive(select)
    setDownloaded(false)
    setMenuIndex(null)
  }

  function undo() {
    if (session.cursor === 0) return
    setSession(currentSession => ({ ...currentSession, cursor: currentSession.cursor - 1 }))
    setDownloaded(false)
  }

  function redo() {
    if (session.cursor >= session.history.length - 1) return
    setSession(currentSession => ({ ...currentSession, cursor: currentSession.cursor + 1 }))
    setDownloaded(false)
  }

  async function edit(work: () => Promise<Uint8Array>, select: (countHint: number) => number) {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      const next = await work()
      commit(next, select(pageCount))
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'That page change did not work.')
    } finally {
      setBusy(false)
    }
  }

  function download() {
    const fileName = downloadName(title)
    const copy = new Uint8Array(current.byteLength)
    copy.set(current)
    const url = URL.createObjectURL(new Blob([copy], { type: 'application/pdf' }))
    const link = document.createElement('a')
    link.href = url
    link.download = fileName
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 30_000)
    setDownloaded(true)
    recordAnalyticsEvent('tool_success:organize')
  }

  function onSheetPointer(event: ReactPointerEvent<HTMLCanvasElement>) {
    const rect = event.currentTarget.getBoundingClientRect()
    if (rect.width === 0 || rect.height === 0) return
    const x = ((event.clientX - rect.left) / rect.width) * pagePoints.width
    const y = ((event.clientY - rect.top) / rect.height) * pagePoints.height
    setCoords({ x: Math.round(x), y: Math.round(y) })
  }

  const canUndo = session.cursor > 0
  const canRedo = session.cursor < session.history.length - 1

  return createPortal(
    <div className="workspace" aria-busy={busy}>
      <header className="workspace-bar">
        <div className="workspace-cluster">
          <button type="button" className="workspace-button" onClick={onBack} aria-label="Back to files">←</button>
          <input
            className="workspace-title"
            aria-label="Download name"
            value={title}
            onChange={event => {
              setTitle(event.target.value)
              setDownloaded(false)
            }}
          />
          <span className="workspace-status" role="status">{downloaded ? 'Downloaded' : 'On this device'}</span>
        </div>
        <div className="workspace-cluster center">
          <button type="button" className="workspace-button" onClick={undo} disabled={!canUndo || busy}>Undo</button>
          <button type="button" className="workspace-button" onClick={redo} disabled={!canRedo || busy}>Redo</button>
          <button type="button" className="zoom-button" onClick={() => {
            const base = mode === 'manual' ? manual : scale
            setManual(clampScale(base - 0.1))
            setMode('manual')
          }} aria-label="Zoom out" disabled={pageCount === 0}>−</button>
          <span className="mono workspace-coords" aria-live="polite">{zoomLabel}</span>
          <button type="button" className="zoom-button" onClick={() => {
            const base = mode === 'manual' ? manual : scale
            setManual(clampScale(base + 0.1))
            setMode('manual')
          }} aria-label="Zoom in" disabled={pageCount === 0}>+</button>
          <button type="button" className={`zoom-button${mode === 'manual' && manual === 1 ? ' active' : ''}`} onClick={() => { setManual(1); setMode('manual') }}>100%</button>
          <button type="button" className={`zoom-button${mode === 'fit-width' ? ' active' : ''}`} onClick={() => setMode('fit-width')}>Fit width</button>
          <button type="button" className={`zoom-button${mode === 'fit-page' ? ' active' : ''}`} onClick={() => setMode('fit-page')}>Fit page</button>
        </div>
        <div className="workspace-cluster">
          <button type="button" className="rail-toggle" aria-expanded={railOpen} onClick={() => setRailOpen(open => !open)}>
            {railOpen ? 'Hide pages' : 'Show pages'}
          </button>
          <span className="mono workspace-coords">{pageCount === 0 ? '0 / 0' : `${active + 1} / ${pageCount}`}</span>
          <span className="mono workspace-coords workspace-xy">{coords ? `x ${coords.x}  y ${coords.y}` : 'x —  y —'}</span>
          <button type="button" className="workspace-download" onClick={download} disabled={busy || pageCount === 0 || Boolean(loadError)}>Download</button>
        </div>
      </header>
      {error && <p className="workspace-alert" role="alert">{error}</p>}
      <div className="workspace-body">
        <aside className={`workspace-rail${railOpen ? '' : ' collapsed'}`} aria-label="Pages" inert={railOpen ? undefined : true}>
          <div className="workspace-rail-scroll">
            {Array.from({ length: pageCount }, (_, index) => (
              <PageThumb
                key={`${session.cursor}-${index}`}
                pdf={pdf}
                index={index}
                active={index === active}
                menuOpen={menuIndex === index}
                dropTarget={dropIndex === index}
                busy={busy}
                onSelect={() => setActive(index)}
                onToggleMenu={() => setMenuIndex(currentIndex => currentIndex === index ? null : index)}
                onCloseMenu={() => setMenuIndex(null)}
                onRotate={() => void edit(() => rotatePage(current, index), () => index)}
                onDuplicate={() => void edit(() => duplicatePage(current, index), () => index + 1)}
                onDelete={() => void edit(() => deletePage(current, index), count => Math.min(index, Math.max(count - 2, 0)))}
                canDelete={pageCount > 1}
                onDragStart={() => { dragFrom.current = index }}
                onDragOver={() => setDropIndex(index)}
                onDrop={() => {
                  const from = dragFrom.current
                  dragFrom.current = null
                  setDropIndex(null)
                  if (from === null || from === index) return
                  void edit(() => movePage(current, from, index), () => index)
                }}
              />
            ))}
          </div>
          <button
            type="button"
            className="insert-page"
            disabled={busy || Boolean(loadError)}
            aria-label={pageCount === 0 ? 'Insert a blank page' : `Insert a blank page after page ${active + 1}`}
            onClick={() => void edit(
              () => insertBlankPage(current, pageCount === 0 ? -1 : active),
              () => (pageCount === 0 ? 0 : active + 1)
            )}
          >
            + Insert page
          </button>
        </aside>
        <div className="workspace-mat" ref={matRef}>
          {loadError && <p className="workspace-note" role="alert">{loadError}</p>}
          {!loadError && pageCount === 0 && pdf && <p className="workspace-note">This file has no pages.</p>}
          {!loadError && pageCount > 0 && (
            <div className="workspace-sheet">
              <canvas
                ref={sheetRef}
                aria-label={`Page ${active + 1}`}
                onPointerMove={onSheetPointer}
                onPointerLeave={() => setCoords(null)}
              />
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  )
}

function PageThumb({
  pdf,
  index,
  active,
  menuOpen,
  dropTarget,
  busy,
  onSelect,
  onToggleMenu,
  onCloseMenu,
  onRotate,
  onDuplicate,
  onDelete,
  canDelete,
  onDragStart,
  onDragOver,
  onDrop
}: {
  pdf: PDFDocumentProxy | null
  index: number
  active: boolean
  menuOpen: boolean
  dropTarget: boolean
  busy: boolean
  onSelect: () => void
  onToggleMenu: () => void
  onCloseMenu: () => void
  onRotate: () => void
  onDuplicate: () => void
  onDelete: () => void
  canDelete: boolean
  onDragStart: () => void
  onDragOver: () => void
  onDrop: () => void
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const cardRef = useRef<HTMLDivElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const [visible, setVisible] = useState(active)

  useEffect(() => {
    const card = cardRef.current
    if (!card) return
    const observer = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) setVisible(true)
    })
    observer.observe(card)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (active) cardRef.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [active])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!pdf || !canvas || !visible) return
    const signal = { cancelled: false, task: null as { cancel: () => void } | null }
    pdf.getPage(index + 1).then(page => {
      if (signal.cancelled) return
      const base = page.getViewport({ scale: 1 })
      page.cleanup()
      return renderPdfPage(pdf, index, canvas, 148 / base.width, signal)
    }).catch(error => {
      if (!signal.cancelled && !isRenderCancel(error)) return
    })
    return () => {
      signal.cancelled = true
      signal.task?.cancel()
    }
  }, [pdf, index, visible])

  useEffect(() => {
    if (!menuOpen) return
    menuRef.current?.querySelector('button')?.focus()
    function onPointerDown(event: PointerEvent) {
      if (!cardRef.current?.contains(event.target as Node)) onCloseMenu()
    }
    window.addEventListener('pointerdown', onPointerDown)
    return () => window.removeEventListener('pointerdown', onPointerDown)
  }, [menuOpen, onCloseMenu])

  return (
    <div
      ref={cardRef}
      id={`page-thumb-${index}`}
      className={`thumb${active ? ' active' : ''}${dropTarget ? ' drop-target' : ''}`}
      draggable={!busy}
      onDragStart={onDragStart}
      onDragOver={event => {
        event.preventDefault()
        onDragOver()
      }}
      onDrop={event => {
        event.preventDefault()
        onDrop()
      }}
    >
      <button type="button" className="thumb-select" onClick={onSelect} aria-current={active ? 'page' : undefined} aria-label={`Page ${index + 1}`}>
        <canvas ref={canvasRef} />
      </button>
      <span className="mono thumb-index">{index + 1}</span>
      <button type="button" className="thumb-actions" aria-expanded={menuOpen} aria-haspopup="menu" aria-label={`Actions for page ${index + 1}`} onClick={onToggleMenu}>···</button>
      {menuOpen && (
        <div ref={menuRef} className="thumb-menu" role="menu" onKeyDown={event => { if (event.key === 'Escape') onCloseMenu() }}>
          <button type="button" role="menuitem" onClick={onRotate}>Rotate 90°</button>
          <button type="button" role="menuitem" onClick={onDuplicate}>Duplicate</button>
          <button type="button" role="menuitem" onClick={onDelete} disabled={!canDelete}>Delete</button>
        </div>
      )}
    </div>
  )
}
