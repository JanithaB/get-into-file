import { degrees, PDFDocument } from 'pdf-lib'

const UNREADABLE = 'Could not read this PDF. It may be damaged, password-protected, or not a valid PDF.'

async function load(bytes: Uint8Array) {
  try {
    return await PDFDocument.load(bytes)
  } catch {
    throw new Error(UNREADABLE)
  }
}

function pageAt(doc: PDFDocument, index: number) {
  if (index < 0 || index >= doc.getPageCount()) {
    throw new Error('That page is no longer in the file.')
  }
  return doc.getPage(index)
}

export async function inspectPdf(bytes: Uint8Array) {
  const doc = await load(bytes)
  return { pageCount: doc.getPageCount() }
}

export async function rotatePage(bytes: Uint8Array, index: number) {
  const doc = await load(bytes)
  const page = pageAt(doc, index)
  const angle = ((page.getRotation().angle % 360) + 360) % 360
  page.setRotation(degrees((angle + 90) % 360))
  return doc.save()
}

export async function duplicatePage(bytes: Uint8Array, index: number) {
  const doc = await load(bytes)
  pageAt(doc, index)
  const [copy] = await doc.copyPages(doc, [index])
  doc.insertPage(index + 1, copy)
  return doc.save()
}

export async function deletePage(bytes: Uint8Array, index: number) {
  const doc = await load(bytes)
  if (doc.getPageCount() < 2) {
    throw new Error('A PDF needs at least one page.')
  }
  pageAt(doc, index)
  doc.removePage(index)
  return doc.save()
}

export async function insertBlankPage(bytes: Uint8Array, afterIndex: number) {
  const doc = await load(bytes)
  const count = doc.getPageCount()
  if (count === 0) {
    doc.insertPage(0, [612, 792])
    return doc.save()
  }

  const reference = pageAt(doc, Math.min(Math.max(afterIndex, 0), count - 1))
  const rotation = ((reference.getRotation().angle % 360) + 360) % 360
  const swapped = rotation === 90 || rotation === 270
  const width = swapped ? reference.getHeight() : reference.getWidth()
  const height = swapped ? reference.getWidth() : reference.getHeight()
  const insertAt = Math.min(Math.max(afterIndex, 0) + 1, count)
  doc.insertPage(insertAt, [width, height])
  return doc.save()
}

export async function movePage(bytes: Uint8Array, from: number, to: number) {
  const doc = await load(bytes)
  const count = doc.getPageCount()
  pageAt(doc, from)
  pageAt(doc, to)
  if (from === to) return bytes

  const order = Array.from({ length: count }, (_, index) => index)
  const [moved] = order.splice(from, 1)
  order.splice(to, 0, moved)

  const next = await PDFDocument.create()
  const pages = await next.copyPages(doc, order)
  pages.forEach(page => next.addPage(page))
  return next.save()
}
