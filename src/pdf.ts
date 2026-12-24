import { getDocument, GlobalWorkerOptions, type PDFDocumentLoadingTask } from 'pdfjs-dist'
import worker from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { tr } from './i18n'
import { png } from './bake'
import type { Item } from './model'
import { source } from './storage'

GlobalWorkerOptions.workerSrc = worker
// Copies use the same local URL. Keep the parsed file only during use and a short
// grace period for adjacent pages. Finished page canvases belong to the tiles.
type Entry = { task: PDFDocumentLoadingTask; users: number; timer?: number }
const files = new Map<string, Entry>()
function acquire(url: string) {
  let entry = files.get(url)
  if (!entry) {
    const base = new URL(import.meta.env.BASE_URL + 'assets/pdf/', location.href).href
    const task = getDocument({
      url,
      isEvalSupported: false,
      useWasm: false,
      useSystemFonts: true,
      cMapUrl: base + 'cmaps/',
      cMapPacked: true,
      standardFontDataUrl: base + 'standard_fonts/',
      maxImageSize: 32000000,
    })
    entry = { task, users: 0 }
    files.set(url, entry)
  }
  const file = entry
  file.users++
  clearTimeout(file.timer)
  return {
    ready: file.task.promise,
    release() {
      if (--file.users === 0)
        file.timer = window.setTimeout(() => {
          files.delete(url)
          void file.task.destroy().catch(() => {})
        }, 2000)
    },
  }
}
export function pdfError(e: unknown) {
  return e instanceof Error && e.name === 'PasswordException'
    ? tr('Password-protected PDF')
    : tr('Unable to read PDF')
}
export async function measurePDF(url: string, signal?: AbortSignal, strict = false) {
  signal?.throwIfAborted()
  const file = acquire(url)
  try {
    const pdf = await file.ready
    const page = await pdf.getPage(1)
    const { width, height } = page.getViewport({ scale: 1 })
    if (!(width > 0 && height > 0 && Number.isFinite(width + height))) throw Error()
    const w = Math.min(480, (600 * width) / height)
    return { pages: pdf.numPages, page: 1, w, h: (w * height) / width }
  } catch (e) {
    signal?.throwIfAborted()
    if (strict) throw e
    // A failed document still has a tile with the normal relink action.
    return { pages: 1, page: 1, w: 360, h: 460 }
  } finally {
    file.release()
  }
}
export async function renderPDF(
  url: string,
  number: number,
  width: number,
  height: number,
  signal: AbortSignal,
) {
  signal.throwIfAborted()
  const file = acquire(url)
  try {
    const pdf = await file.ready
    signal.throwIfAborted()
    const page = await pdf.getPage(number)
    signal.throwIfAborted()
    const bounds = page.getViewport({ scale: 1 })
    const viewport = page.getViewport({ scale: Math.min(width / bounds.width, height / bounds.height) })
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(viewport.width))
    canvas.height = Math.max(1, Math.round(viewport.height))
    const rendering = page.render({ canvas, viewport })
    const cancel = () => rendering.cancel()
    signal.addEventListener('abort', cancel, { once: true })
    try {
      await rendering.promise
      return canvas
    } finally {
      signal.removeEventListener('abort', cancel)
      page.cleanup()
    }
  } catch (e) {
    signal.throwIfAborted()
    throw Error(pdfError(e))
  } finally {
    file.release()
  }
}
export async function pageCanvas(a: Item, signal: AbortSignal, edge = 3072) {
  const url = source(a)
  if (!url) throw Error(tr('Asset not found'))
  const scale = Math.min(edge / Math.max(a.w, a.h), Math.sqrt(6e6 / a.w / a.h))
  const width = Math.max(1, Math.round(a.w * scale)),
    height = Math.max(1, Math.round(a.h * scale))
  const page = await renderPDF(url, a.page!, width, height, signal)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  canvas.getContext('2d')!.drawImage(page, (width - page.width) / 2, (height - page.height) / 2)
  return canvas
}
export async function capturePDF(a: Item, signal: AbortSignal) {
  return png(await pageCanvas(a, signal), a.name.replace(/\.pdf$/i, '') + ' - ' + a.page)
}
