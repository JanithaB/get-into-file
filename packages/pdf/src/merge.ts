import { PDFDocument } from 'pdf-lib'

export type PdfInput = {
  name: string
  bytes: Uint8Array
}

export async function mergePdfs(
  inputs: PdfInput[],
  onProgress?: (done: number, total: number) => void
): Promise<Uint8Array> {
  if (inputs.length < 2) {
    throw new Error('Add at least two PDF files to merge.')
  }

  const merged = await PDFDocument.create()

  for (let index = 0; index < inputs.length; index += 1) {
    const input = inputs[index]
    let source: PDFDocument
    try {
      source = await PDFDocument.load(input.bytes)
    } catch {
      throw new Error(
        `Could not read "${input.name}". It may be damaged, password-protected, or not a valid PDF.`
      )
    }

    const pages = await merged.copyPages(source, source.getPageIndices())
    pages.forEach(page => merged.addPage(page))
    onProgress?.(index + 1, inputs.length)
  }

  return merged.save()
}
