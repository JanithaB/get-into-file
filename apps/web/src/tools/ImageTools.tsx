import { imagesToPdf } from '@easydoc/pdf'
import { useEffect, useRef, useState } from 'react'
import { recordAnalyticsEvent } from '../lib/analytics'
import { downloadBlob, fileStem, pdfBlob } from '../lib/files'
import { DropArea, ToolLayout, useToolOpen } from './shared'

type ImageItem = { id: string; name: string; bytes: Uint8Array }

async function imageBytes(file: File) {
  if (/jpe?g$/i.test(file.type) || /\.jpe?g$/i.test(file.name)) return new Uint8Array(await file.arrayBuffer())
  if (file.type === 'image/png' || file.name.toLowerCase().endsWith('.png')) return new Uint8Array(await file.arrayBuffer())
  const bitmap = await createImageBitmap(file)
  const canvas = document.createElement('canvas')
  canvas.width = bitmap.width
  canvas.height = bitmap.height
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Could not read that image.')
  context.drawImage(bitmap, 0, 0)
  bitmap.close()
  const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'))
  if (!blob) throw new Error('Could not read that image.')
  return new Uint8Array(await blob.arrayBuffer())
}

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('Could not read that image.'))
    image.src = src
  })
}

export function ImageToPdfTool() {
  useToolOpen('image-to-pdf')
  const [items, setItems] = useState<ImageItem[]>([])
  const [status, setStatus] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function add(files: File[]) {
    const images = files.filter(file => file.type.startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp)$/i.test(file.name))
    if (images.length !== files.length) setError('Some files were skipped. Please choose images.')
    else setError(null)
    setBusy(true)
    try {
      const next = await Promise.all(images.map(async file => ({ id: crypto.randomUUID(), name: file.name, bytes: await imageBytes(file) })))
      setItems(current => [...current, ...next])
      setStatus(null)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not read an image.')
    } finally {
      setBusy(false)
    }
  }

  function move(index: number, to: number) {
    if (to < 0 || to >= items.length) return
    setItems(current => {
      const next = [...current]
      const [item] = next.splice(index, 1)
      next.splice(to, 0, item)
      return next
    })
  }

  async function run() {
    if (!items.length || busy) return
    setBusy(true)
    setError(null)
    recordAnalyticsEvent('image-to-pdf_attempt')
    try {
      const output = await imagesToPdf(items.map(item => item.bytes))
      downloadBlob(pdfBlob(output), 'images.pdf')
      recordAnalyticsEvent('tool_success:image-to-pdf')
      setStatus('Your download has started.')
    } catch (caught) {
      recordAnalyticsEvent('image-to-pdf_failure')
      setError(caught instanceof Error ? caught.message : 'Could not build that PDF.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <ToolLayout eyebrow="Pictures, one file" title="Images into" accent="a PDF." copy="Add images in the order you want them. Each one becomes a page on this device.">
      {(items.length === 0) && <DropArea accept="image/*" multiple busy={busy} title="Drop images here" hint="PNG, JPEG, or other pictures" onFiles={files => void add(files)} />}
      {items.length > 0 && (
        <>
          <ol className="file-list">
            {items.map((item, index) => (
              <li key={item.id} className="file-row">
                <div className="file-meta"><div className="file-name">{item.name}</div></div>
                <div className="file-actions">
                  <button type="button" className="icon-button" aria-label="Move image up" disabled={index === 0 || busy} onClick={() => move(index, index - 1)}>↑</button>
                  <button type="button" className="icon-button" aria-label="Move image down" disabled={index === items.length - 1 || busy} onClick={() => move(index, index + 1)}>↓</button>
                  <button type="button" className="icon-button remove" aria-label="Remove image" disabled={busy} onClick={() => setItems(current => current.filter(file => file.id !== item.id))}>×</button>
                </div>
              </li>
            ))}
          </ol>
          <div className="add-more-row">
            <DropArea accept="image/*" multiple compact busy={busy} title="Add more images" hint="They are added at the end" onFiles={files => void add(files)} />
          </div>
          <div className="tool-footer">
            <div className="privacy-note">
              <strong>Private by design</strong>
              <small>Your images are processed in your browser.</small>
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

export function ResizeTool() {
  useToolOpen('resize-image')
  const [file, setFile] = useState<File | null>(null)
  const [url, setUrl] = useState<string | null>(null)
  const [width, setWidth] = useState(0)
  const [height, setHeight] = useState(0)
  const [ratio, setRatio] = useState(1)
  const [lock, setLock] = useState(true)
  const [status, setStatus] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => () => { if (url) URL.revokeObjectURL(url) }, [url])

  async function open(files: File[]) {
    const next = files[0]
    if (!next) return
    if (!next.type.startsWith('image/')) {
      setError('Please choose an image.')
      return
    }
    setError(null)
    setStatus(null)
    const objectUrl = URL.createObjectURL(next)
    try {
      const image = await loadImage(objectUrl)
      setFile(next)
      setUrl(current => {
        if (current) URL.revokeObjectURL(current)
        return objectUrl
      })
      setWidth(image.naturalWidth)
      setHeight(image.naturalHeight)
      setRatio(image.naturalWidth / image.naturalHeight)
    } catch (caught) {
      URL.revokeObjectURL(objectUrl)
      setError(caught instanceof Error ? caught.message : 'Could not read that image.')
    }
  }

  async function run() {
    if (!url || busy || width < 1 || height < 1) return
    setBusy(true)
    setError(null)
    recordAnalyticsEvent('resize-image_attempt')
    try {
      const image = await loadImage(url)
      const canvas = document.createElement('canvas')
      canvas.width = Math.round(width)
      canvas.height = Math.round(height)
      const context = canvas.getContext('2d')
      if (!context) throw new Error('Could not resize that image.')
      context.drawImage(image, 0, 0, canvas.width, canvas.height)
      const type = file?.type === 'image/png' ? 'image/png' : 'image/jpeg'
      const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, type, 0.92))
      if (!blob) throw new Error('Could not save that image.')
      downloadBlob(blob, `${fileStem(file?.name ?? 'image')}.${type === 'image/png' ? 'png' : 'jpg'}`)
      recordAnalyticsEvent('tool_success:resize-image')
      setStatus('Your download has started.')
    } catch (caught) {
      recordAnalyticsEvent('resize-image_failure')
      setError(caught instanceof Error ? caught.message : 'Could not resize that image.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <ToolLayout eyebrow="A new size" title="Resize" accent="an image." copy="Set the width and height in pixels. The picture stays on this device.">
      {!url && <DropArea accept="image/*" busy={busy} title="Drop an image here" hint="One picture" onFiles={files => void open(files)} />}
      {url && (
        <>
          <img className="image-preview" src={url} alt="" />
          <label className="option-row">
            Width
            <input className="field" type="number" min={1} value={width} onChange={event => {
              const next = Number(event.target.value)
              setWidth(next)
              if (lock) setHeight(Math.max(1, Math.round(next / ratio)))
            }} />
          </label>
          <label className="option-row">
            Height
            <input className="field" type="number" min={1} value={height} onChange={event => {
              const next = Number(event.target.value)
              setHeight(next)
              if (lock) setWidth(Math.max(1, Math.round(next * ratio)))
            }} />
          </label>
          <label className="option-row">
            <input type="checkbox" checked={lock} onChange={event => setLock(event.target.checked)} />
            Keep proportions
          </label>
          <div className="tool-footer">
            <button type="button" className="clear-button" disabled={busy} onClick={() => { setUrl(null); setFile(null); setStatus(null) }}>Remove</button>
            <button type="button" className="merge-button" disabled={busy || width < 1 || height < 1} onClick={() => void run()}>{busy ? 'Working…' : 'Download image'}</button>
          </div>
        </>
      )}
      {error && <div className="status-message error" role="alert">{error}</div>}
      {status && <div className="status-message success" role="status">{status}</div>}
    </ToolLayout>
  )
}

export function CropTool() {
  useToolOpen('crop-image')
  const frameRef = useRef<HTMLDivElement>(null)
  const [file, setFile] = useState<File | null>(null)
  const [url, setUrl] = useState<string | null>(null)
  const [box, setBox] = useState({ x: 0.1, y: 0.1, w: 0.8, h: 0.8 })
  const [status, setStatus] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const drag = useRef<{ x: number; y: number } | null>(null)

  useEffect(() => () => { if (url) URL.revokeObjectURL(url) }, [url])

  async function open(files: File[]) {
    const next = files[0]
    if (!next) return
    if (!next.type.startsWith('image/')) {
      setError('Please choose an image.')
      return
    }
    const objectUrl = URL.createObjectURL(next)
    try {
      await loadImage(objectUrl)
      setFile(next)
      setUrl(current => {
        if (current) URL.revokeObjectURL(current)
        return objectUrl
      })
      setBox({ x: 0.1, y: 0.1, w: 0.8, h: 0.8 })
      setError(null)
      setStatus(null)
    } catch (caught) {
      URL.revokeObjectURL(objectUrl)
      setError(caught instanceof Error ? caught.message : 'Could not read that image.')
    }
  }

  function point(event: React.PointerEvent) {
    const rect = frameRef.current?.getBoundingClientRect()
    if (!rect) return null
    return {
      x: Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width)),
      y: Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height))
    }
  }

  async function run() {
    if (!url || busy) return
    setBusy(true)
    setError(null)
    recordAnalyticsEvent('crop-image_attempt')
    try {
      const image = await loadImage(url)
      const sx = Math.round(box.x * image.naturalWidth)
      const sy = Math.round(box.y * image.naturalHeight)
      const sw = Math.max(1, Math.round(box.w * image.naturalWidth))
      const sh = Math.max(1, Math.round(box.h * image.naturalHeight))
      const canvas = document.createElement('canvas')
      canvas.width = sw
      canvas.height = sh
      const context = canvas.getContext('2d')
      if (!context) throw new Error('Could not crop that image.')
      context.drawImage(image, sx, sy, sw, sh, 0, 0, sw, sh)
      const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'))
      if (!blob) throw new Error('Could not save that image.')
      downloadBlob(blob, `${fileStem(file?.name ?? 'image')}-crop.png`)
      recordAnalyticsEvent('tool_success:crop-image')
      setStatus('Your download has started.')
    } catch (caught) {
      recordAnalyticsEvent('crop-image_failure')
      setError(caught instanceof Error ? caught.message : 'Could not crop that image.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <ToolLayout eyebrow="Keep the part you need" title="Crop" accent="an image." copy="Drag across the picture to choose the area. The crop stays on this device.">
      {!url && <DropArea accept="image/*" busy={busy} title="Drop an image here" hint="One picture" onFiles={files => void open(files)} />}
      {url && (
        <>
          <div
            className="crop-frame"
            ref={frameRef}
            onPointerDown={event => {
              const start = point(event)
              if (!start) return
              drag.current = start
              setBox({ x: start.x, y: start.y, w: 0.01, h: 0.01 })
              event.currentTarget.setPointerCapture(event.pointerId)
            }}
            onPointerMove={event => {
              const start = drag.current
              const current = point(event)
              if (!start || !current) return
              const x = Math.min(start.x, current.x)
              const y = Math.min(start.y, current.y)
              setBox({ x, y, w: Math.max(0.01, Math.abs(current.x - start.x)), h: Math.max(0.01, Math.abs(current.y - start.y)) })
            }}
            onPointerUp={() => { drag.current = null }}
          >
            <img src={url} alt="" />
            <div className="crop-box" style={{ left: `${box.x * 100}%`, top: `${box.y * 100}%`, width: `${box.w * 100}%`, height: `${box.h * 100}%` }} />
          </div>
          <div className="tool-footer">
            <button type="button" className="clear-button" disabled={busy} onClick={() => { setUrl(null); setFile(null); setStatus(null) }}>Remove</button>
            <button type="button" className="merge-button" disabled={busy} onClick={() => void run()}>{busy ? 'Working…' : 'Download image'}</button>
          </div>
        </>
      )}
      {error && <div className="status-message error" role="alert">{error}</div>}
      {status && <div className="status-message success" role="status">{status}</div>}
    </ToolLayout>
  )
}

export function CompressImageTool() {
  useToolOpen('compress-image')
  const [file, setFile] = useState<File | null>(null)
  const [url, setUrl] = useState<string | null>(null)
  const [quality, setQuality] = useState(70)
  const [status, setStatus] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => () => { if (url) URL.revokeObjectURL(url) }, [url])

  async function open(files: File[]) {
    const next = files[0]
    if (!next) return
    if (!next.type.startsWith('image/')) {
      setError('Please choose an image.')
      return
    }
    const objectUrl = URL.createObjectURL(next)
    try {
      await loadImage(objectUrl)
      setFile(next)
      setUrl(current => {
        if (current) URL.revokeObjectURL(current)
        return objectUrl
      })
      setError(null)
      setStatus(null)
    } catch (caught) {
      URL.revokeObjectURL(objectUrl)
      setError(caught instanceof Error ? caught.message : 'Could not read that image.')
    }
  }

  async function run() {
    if (!url || busy) return
    setBusy(true)
    setError(null)
    recordAnalyticsEvent('compress-image_attempt')
    try {
      const image = await loadImage(url)
      const canvas = document.createElement('canvas')
      canvas.width = image.naturalWidth
      canvas.height = image.naturalHeight
      const context = canvas.getContext('2d')
      if (!context) throw new Error('Could not compress that image.')
      context.fillStyle = '#ffffff'
      context.fillRect(0, 0, canvas.width, canvas.height)
      context.drawImage(image, 0, 0)
      const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', quality / 100))
      if (!blob) throw new Error('Could not save that image.')
      downloadBlob(blob, `${fileStem(file?.name ?? 'image')}.jpg`)
      recordAnalyticsEvent('tool_success:compress-image')
      setStatus('Your download has started.')
    } catch (caught) {
      recordAnalyticsEvent('compress-image_failure')
      setError(caught instanceof Error ? caught.message : 'Could not compress that image.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <ToolLayout eyebrow="A lighter picture" title="Compress" accent="an image." copy="Lower quality makes a smaller JPEG. The picture stays on this device.">
      {!url && <DropArea accept="image/*" busy={busy} title="Drop an image here" hint="One picture · Saved as JPEG" onFiles={files => void open(files)} />}
      {url && (
        <>
          <img className="image-preview" src={url} alt="" />
          <label className="option-row">
            Quality
            <input type="range" min={20} max={95} value={quality} onChange={event => setQuality(Number(event.target.value))} />
            <span className="mono">{quality}%</span>
          </label>
          <div className="tool-footer">
            <button type="button" className="clear-button" disabled={busy} onClick={() => { setUrl(null); setFile(null); setStatus(null) }}>Remove</button>
            <button type="button" className="merge-button" disabled={busy} onClick={() => void run()}>{busy ? 'Working…' : 'Download image'}</button>
          </div>
        </>
      )}
      {error && <div className="status-message error" role="alert">{error}</div>}
      {status && <div className="status-message success" role="status">{status}</div>}
    </ToolLayout>
  )
}
