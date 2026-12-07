import { useEffect, useRef, useState, type ReactNode } from 'react'
import { recordAnalyticsEvent } from '../lib/analytics'

export function useToolOpen(toolId: string) {
  useEffect(() => {
    recordAnalyticsEvent(`tool_open:${toolId}`)
  }, [toolId])
}

export function ToolLayout({
  eyebrow,
  title,
  accent,
  copy,
  children
}: {
  eyebrow: string
  title: string
  accent: string
  copy: string
  children: ReactNode
}) {
  return (
    <section className="tool-section">
      <div className="hero">
        <div className="eyebrow"><span className="eyebrow-dot" /> {eyebrow}</div>
        <h1>{title}<br /><span>{accent}</span></h1>
        <p className="hero-copy">{copy}</p>
      </div>
      <div className="tool-card">{children}</div>
      <p className="below-note">No account needed. This stays on your device.</p>
    </section>
  )
}

export function DropArea({
  accept,
  multiple,
  busy,
  title,
  hint,
  compact,
  onFiles
}: {
  accept: string
  multiple?: boolean
  busy: boolean
  title: string
  hint: string
  compact?: boolean
  onFiles: (files: File[]) => void
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [dragOver, setDragOver] = useState(false)

  return (
    <>
      <div
        className={`drop-zone${compact ? ' compact' : ''}${dragOver ? ' drag-over' : ''}`}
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
          onFiles(Array.from(event.dataTransfer.files))
        }}
      >
        <h3>{busy ? 'Working…' : title}</h3>
        <p>or <button type="button" className="text-button" onClick={event => { event.stopPropagation(); inputRef.current?.click() }}>browse files</button></p>
        <span className="file-hint">{hint}</span>
      </div>
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        multiple={multiple}
        hidden
        onChange={event => {
          onFiles(Array.from(event.target.files ?? []))
          event.target.value = ''
        }}
      />
    </>
  )
}

export function PagePicks({
  count,
  selected,
  onChange
}: {
  count: number
  selected: number[]
  onChange: (pages: number[]) => void
}) {
  const chosen = new Set(selected)
  function toggle(page: number) {
    onChange(chosen.has(page) ? selected.filter(item => item !== page) : [...selected, page].sort((a, b) => a - b))
  }
  return (
    <div className="page-picks">
      <button type="button" className="text-button" onClick={() => onChange(Array.from({ length: count }, (_, index) => index + 1))}>All</button>
      <button type="button" className="text-button" onClick={() => onChange([])}>None</button>
      {Array.from({ length: count }, (_, index) => {
        const page = index + 1
        const on = chosen.has(page)
        return (
          <button key={page} type="button" className={`page-pick${on ? ' on' : ''}`} aria-pressed={on} onClick={() => toggle(page)}>
            {page}
          </button>
        )
      })}
    </div>
  )
}

export function isPdf(file: File) {
  return file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')
}
