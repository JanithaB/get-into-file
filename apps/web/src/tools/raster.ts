import { pdfFromJpegs } from '@easydoc/pdf'
import { openPdf } from '../workspace/pdfView'

async function canvasBlob(canvas: HTMLCanvasElement, type: string, quality?: number) {
  const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, type, quality))
  if (!blob) throw new Error('Could not encode this page.')
  return new Uint8Array(await blob.arrayBuffer())
}

export async function rasterizePdf(
  bytes: Uint8Array,
  options: { scale: number; type: 'image/jpeg' | 'image/png'; quality?: number },
  onProgress?: (done: number, total: number) => void
) {
  const task = openPdf(bytes)
  try {
    const pdf = await task.promise
    const pages: { bytes: Uint8Array; width: number; height: number }[] = []
    for (let index = 1; index <= pdf.numPages; index += 1) {
      onProgress?.(index - 1, pdf.numPages)
      const page = await pdf.getPage(index)
      const base = page.getViewport({ scale: 1 })
      let scale = options.scale
      const pixels = base.width * scale * base.height * scale
      if (pixels > 8_000_000) scale *= Math.sqrt(8_000_000 / pixels)
      const viewport = page.getViewport({ scale })
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.ceil(viewport.width))
      canvas.height = Math.max(1, Math.ceil(viewport.height))
      const context = canvas.getContext('2d', { alpha: options.type === 'image/png' })
      if (!context) throw new Error('Could not prepare this page.')
      if (options.type === 'image/jpeg') {
        context.fillStyle = '#ffffff'
        context.fillRect(0, 0, canvas.width, canvas.height)
      }
      await page.render({ canvasContext: context, viewport }).promise
      pages.push({
        bytes: await canvasBlob(canvas, options.type, options.quality),
        width: base.width,
        height: base.height
      })
      page.cleanup()
      canvas.width = 0
      canvas.height = 0
    }
    onProgress?.(pdf.numPages, pdf.numPages)
    return pages
  } catch (error) {
    if (error instanceof Error && error.name === 'PasswordException') {
      throw new Error('Could not read this PDF. It may be damaged, password-protected, or not a valid PDF.')
    }
    throw error
  } finally {
    await task.destroy()
  }
}

export async function compressPdf(bytes: Uint8Array, level: number, onProgress?: (done: number, total: number) => void) {
  const clamped = Math.min(100, Math.max(0, level))
  const pages = await rasterizePdf(bytes, {
    scale: (180 - clamped) / 72,
    type: 'image/jpeg',
    quality: 0.94 - clamped * 0.0042
  }, onProgress)
  return pdfFromJpegs(pages)
}
