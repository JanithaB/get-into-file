import { PDFDocument } from 'pdf-lib'
import { describe, expect, it } from 'vitest'
import { mergePdfs } from './merge'

async function page(width: number) {
  const doc = await PDFDocument.create()
  doc.addPage([width, 100])
  return doc.save()
}

describe('mergePdfs', () => {
  it('copies pages in the given order', async () => {
    const first = await page(120)
    const secondDoc = await PDFDocument.create()
    secondDoc.addPage([200, 100])
    secondDoc.addPage([300, 100])
    const second = await secondDoc.save()

    const output = await mergePdfs([
      { name: 'a.pdf', bytes: first },
      { name: 'b.pdf', bytes: second }
    ])

    const merged = await PDFDocument.load(output)
    expect(merged.getPageCount()).toBe(3)
    expect(merged.getPage(0).getWidth()).toBe(120)
    expect(merged.getPage(1).getWidth()).toBe(200)
    expect(merged.getPage(2).getWidth()).toBe(300)
  })

  it('rejects a single file', async () => {
    const only = await page(100)
    await expect(mergePdfs([{ name: 'only.pdf', bytes: only }])).rejects.toThrow(/at least two/i)
  })

  it('names the file that could not be read', async () => {
    const valid = await page(100)
    await expect(
      mergePdfs([
        { name: 'ok.pdf', bytes: valid },
        { name: 'broken.pdf', bytes: new Uint8Array([1, 2, 3]) }
      ])
    ).rejects.toThrow(/broken\.pdf/)
  })
})
