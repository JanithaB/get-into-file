import { getDocument, GlobalWorkerOptions, type PDFDocumentProxy } from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'

GlobalWorkerOptions.workerSrc = workerUrl

export function openPdf(bytes: Uint8Array) {
  return getDocument({ data: bytes.slice() })
}

export async function renderPdfPage(
  pdf: PDFDocumentProxy,
  pageIndex: number,
  canvas: HTMLCanvasElement,
  scale: number,
  signal: { cancelled: boolean; task: { cancel: () => void } | null }
) {
  const page = await pdf.getPage(pageIndex + 1)
  if (signal.cancelled) {
    page.cleanup()
    return
  }
  const dpr = window.devicePixelRatio || 1
  const viewport = page.getViewport({ scale: scale * dpr })
  const css = page.getViewport({ scale })
  canvas.width = Math.max(1, Math.floor(viewport.width))
  canvas.height = Math.max(1, Math.floor(viewport.height))
  canvas.style.width = `${css.width}px`
  canvas.style.height = `${css.height}px`
  const context = canvas.getContext('2d')
  if (!context) {
    page.cleanup()
    return
  }
  const task = page.render({ canvasContext: context, viewport })
  signal.task = task
  try {
    await task.promise
  } finally {
    page.cleanup()
  }
}

export function isRenderCancel(error: unknown) {
  return error instanceof Error && error.name === 'RenderingCancelledException'
}
