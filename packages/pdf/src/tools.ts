import { PDFDocument, StandardFonts, degrees, rgb } from 'pdf-lib'
import { inspectPdf } from './pages'

const UNREADABLE = 'Could not read this PDF. It may be damaged, password-protected, or not a valid PDF.'

async function load(bytes: Uint8Array) {
  try {
    return await PDFDocument.load(bytes)
  } catch {
    throw new Error(UNREADABLE)
  }
}

function assertPages(pages: number[], pageCount: number) {
  if (pages.length === 0) throw new Error('Choose at least one page.')
  for (const page of pages) {
    if (!Number.isInteger(page) || page < 1 || page > pageCount) {
      throw new Error(`Page ${page} is not in this PDF.`)
    }
  }
}

async function copyPages(bytes: Uint8Array, pages: number[]) {
  const doc = await load(bytes)
  assertPages(pages, doc.getPageCount())
  const next = await PDFDocument.create()
  const copied = await next.copyPages(doc, pages.map(page => page - 1))
  copied.forEach(page => next.addPage(page))
  return next.save()
}

export function parsePageGroups(input: string, pageCount: number) {
  const groups = input.split(',').map(part => part.trim()).filter(Boolean)
  if (groups.length === 0) throw new Error('Enter the pages to split, such as 1-2, 3-5.')
  return groups.map(group => {
    const match = group.match(/^(\d+)(?:\s*-\s*(\d+))?$/)
    if (!match) throw new Error(`“${group}” is not a page or a range.`)
    const start = Number(match[1])
    const end = match[2] ? Number(match[2]) : start
    if (end < start) throw new Error(`“${group}” goes backwards.`)
    const pages = Array.from({ length: end - start + 1 }, (_, index) => start + index)
    assertPages(pages, pageCount)
    return pages
  })
}

export async function splitPdf(bytes: Uint8Array, groups: number[][]) {
  if (groups.length === 0) throw new Error('Choose how to split this PDF.')
  const { pageCount } = await inspectPdf(bytes)
  groups.forEach(group => assertPages(group, pageCount))
  const files: Uint8Array[] = []
  for (const group of groups) files.push(await copyPages(bytes, group))
  return files
}

export async function extractPages(bytes: Uint8Array, pages: number[]) {
  return copyPages(bytes, pages)
}

export async function deletePages(bytes: Uint8Array, pages: number[]) {
  const { pageCount } = await inspectPdf(bytes)
  assertPages(pages, pageCount)
  const removing = new Set(pages)
  const keep = Array.from({ length: pageCount }, (_, index) => index + 1).filter(page => !removing.has(page))
  if (keep.length === 0) throw new Error('A PDF needs at least one page.')
  return copyPages(bytes, keep)
}

export async function rotatePages(bytes: Uint8Array, pages: number[], quarterTurns: number) {
  const doc = await load(bytes)
  assertPages(pages, doc.getPageCount())
  const delta = ((quarterTurns % 4) + 4) % 4 * 90
  for (const pageNumber of pages) {
    const page = doc.getPage(pageNumber - 1)
    const angle = ((page.getRotation().angle % 360) + 360) % 360
    page.setRotation(degrees((angle + delta) % 360))
  }
  return doc.save()
}

export async function watermarkPdf(bytes: Uint8Array, text: string) {
  const label = text.trim()
  if (!label) throw new Error('Enter the watermark text.')
  const doc = await load(bytes)
  if (doc.getPageCount() === 0) throw new Error('This PDF has no pages.')
  const font = await doc.embedFont(StandardFonts.Helvetica)
  for (const page of doc.getPages()) {
    const width = page.getWidth()
    const height = page.getHeight()
    let size = Math.min(width, height) / 12
    while (size > 10 && font.widthOfTextAtSize(label, size) > width * 0.8) size -= 1
    const textWidth = font.widthOfTextAtSize(label, size)
    page.drawText(label, {
      x: (width - textWidth) / 2,
      y: height / 2,
      size,
      font,
      color: rgb(0.62, 0.58, 0.52)
    })
  }
  return doc.save()
}

export async function addPageNumbers(bytes: Uint8Array, startAt: number) {
  if (!Number.isInteger(startAt)) throw new Error('The starting number has to be a whole number.')
  const doc = await load(bytes)
  if (doc.getPageCount() === 0) throw new Error('This PDF has no pages.')
  const font = await doc.embedFont(StandardFonts.Helvetica)
  doc.getPages().forEach((page, index) => {
    const label = String(startAt + index)
    const size = 11
    const textWidth = font.widthOfTextAtSize(label, size)
    page.drawText(label, {
      x: (page.getWidth() - textWidth) / 2,
      y: 28,
      size,
      font,
      color: rgb(0.09, 0.09, 0.08)
    })
  })
  return doc.save()
}

export async function pdfFromJpegs(pages: { bytes: Uint8Array; width: number; height: number }[]) {
  if (pages.length === 0) throw new Error('This PDF has no pages.')
  const doc = await PDFDocument.create()
  for (const page of pages) {
    const image = await doc.embedJpg(page.bytes)
    const output = doc.addPage([page.width, page.height])
    output.drawImage(image, { x: 0, y: 0, width: page.width, height: page.height })
  }
  return doc.save()
}

export async function imagesToPdf(images: Uint8Array[]) {
  if (images.length === 0) throw new Error('Add at least one image.')
  const doc = await PDFDocument.create()
  for (const bytes of images) {
    let embedded
    try {
      embedded = await doc.embedPng(bytes)
    } catch {
      try {
        embedded = await doc.embedJpg(bytes)
      } catch {
        throw new Error('Use a PNG or JPEG image.')
      }
    }
    const maxEdge = 792
    const scale = Math.min(1, maxEdge / Math.max(embedded.width, embedded.height))
    const width = embedded.width * scale
    const height = embedded.height * scale
    const page = doc.addPage([width, height])
    page.drawImage(embedded, { x: 0, y: 0, width, height })
  }
  return doc.save()
}
