import { PDFDocument, degrees } from 'pdf-lib'
import { describe, expect, it } from 'vitest'
import { addPageNumbers, deletePages, extractPages, parsePageGroups, rotatePages, splitPdf, watermarkPdf } from './tools'

async function sample() {
  const doc = await PDFDocument.create()
  doc.addPage([120, 100])
  doc.addPage([200, 100])
  doc.addPage([300, 100])
  return doc.save()
}

describe('pdf tools', () => {
  it('parses page groups', () => {
    expect(parsePageGroups('1-2, 3', 3)).toEqual([[1, 2], [3]])
  })

  it('rejects a range that leaves the file', () => {
    expect(() => parsePageGroups('1-4', 3)).toThrow(/not in this PDF/)
  })

  it('splits into the requested groups', async () => {
    const files = await splitPdf(await sample(), [[1, 2], [3]])
    expect(files).toHaveLength(2)
    const first = await PDFDocument.load(files[0])
    const second = await PDFDocument.load(files[1])
    expect(first.getPageCount()).toBe(2)
    expect(first.getPage(0).getWidth()).toBe(120)
    expect(second.getPage(0).getWidth()).toBe(300)
  })

  it('deletes the chosen pages and keeps one', async () => {
    const output = await deletePages(await sample(), [2])
    const doc = await PDFDocument.load(output)
    expect(doc.getPageCount()).toBe(2)
    expect(doc.getPage(1).getWidth()).toBe(300)
    await expect(deletePages(await sample(), [1, 2, 3])).rejects.toThrow(/at least one page/)
  })

  it('extracts pages in the chosen order', async () => {
    const output = await extractPages(await sample(), [3, 1])
    const doc = await PDFDocument.load(output)
    expect(doc.getPage(0).getWidth()).toBe(300)
    expect(doc.getPage(1).getWidth()).toBe(120)
  })

  it('rotates only the chosen pages', async () => {
    const output = await rotatePages(await sample(), [2], 2)
    const doc = await PDFDocument.load(output)
    expect(doc.getPage(1).getRotation().angle).toBe(180)
    expect(doc.getPage(0).getRotation().angle).toBe(0)
  })

  it('stamps a watermark and page numbers without dropping pages', async () => {
    const bytes = await sample()
    const marked = await watermarkPdf(bytes, 'DRAFT')
    const numbered = await addPageNumbers(bytes, 4)
    expect((await PDFDocument.load(marked)).getPageCount()).toBe(3)
    expect((await PDFDocument.load(numbered)).getPageCount()).toBe(3)
    expect(marked).not.toEqual(bytes)
  })

  it('turns an existing rotation further', async () => {
    const doc = await PDFDocument.create()
    const page = doc.addPage([100, 80])
    page.setRotation(degrees(90))
    const output = await rotatePages(await doc.save(), [1], 1)
    expect((await PDFDocument.load(output)).getPage(0).getRotation().angle).toBe(180)
  })
})