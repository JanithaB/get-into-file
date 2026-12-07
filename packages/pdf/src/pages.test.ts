import { PDFDocument } from 'pdf-lib'
import { describe, expect, it } from 'vitest'
import { deletePage, duplicatePage, insertBlankPage, inspectPdf, movePage, rotatePage } from './pages'

async function sample() {
  const doc = await PDFDocument.create()
  doc.addPage([120, 100])
  doc.addPage([200, 100])
  doc.addPage([300, 100])
  return doc.save()
}

describe('page operations', () => {
  it('reports how many pages can be read', async () => {
    const bytes = await sample()
    await expect(inspectPdf(bytes)).resolves.toEqual({ pageCount: 3 })
  })

  it('names an unreadable file', async () => {
    await expect(inspectPdf(new Uint8Array([1, 2, 3]))).rejects.toThrow(/password-protected/i)
  })

  it('rotates a page by 90 degrees', async () => {
    const output = await rotatePage(await sample(), 1)
    const doc = await PDFDocument.load(output)
    expect(doc.getPage(1).getRotation().angle).toBe(90)
    expect(doc.getPage(0).getRotation().angle).toBe(0)
  })

  it('duplicates a page directly after the original', async () => {
    const output = await duplicatePage(await sample(), 0)
    const doc = await PDFDocument.load(output)
    expect(doc.getPageCount()).toBe(4)
    expect(doc.getPage(0).getWidth()).toBe(120)
    expect(doc.getPage(1).getWidth()).toBe(120)
    expect(doc.getPage(2).getWidth()).toBe(200)
  })

  it('deletes the chosen page and keeps the last page', async () => {
    const once = await deletePage(await sample(), 1)
    const doc = await PDFDocument.load(once)
    expect(doc.getPageCount()).toBe(2)
    expect(doc.getPage(0).getWidth()).toBe(120)
    expect(doc.getPage(1).getWidth()).toBe(300)

    const last = await deletePage(once, 1)
    expect((await PDFDocument.load(last)).getPageCount()).toBe(1)
    await expect(deletePage(last, 0)).rejects.toThrow(/at least one page/i)
  })

  it('inserts a blank page after the active page', async () => {
    const output = await insertBlankPage(await sample(), 0)
    const doc = await PDFDocument.load(output)
    expect(doc.getPageCount()).toBe(4)
    expect(doc.getPage(1).getWidth()).toBe(120)
    expect(doc.getPage(1).getHeight()).toBe(100)
    expect(doc.getPage(2).getWidth()).toBe(200)
  })

  it('matches a rotated page when inserting a blank one', async () => {
    const rotated = await rotatePage(await sample(), 0)
    const output = await insertBlankPage(rotated, 0)
    const doc = await PDFDocument.load(output)
    expect(doc.getPage(1).getWidth()).toBe(100)
    expect(doc.getPage(1).getHeight()).toBe(120)
  })

  it('reorders pages to the dropped index', async () => {
    const output = await movePage(await sample(), 0, 2)
    const doc = await PDFDocument.load(output)
    expect(doc.getPage(0).getWidth()).toBe(200)
    expect(doc.getPage(1).getWidth()).toBe(300)
    expect(doc.getPage(2).getWidth()).toBe(120)
  })
})
