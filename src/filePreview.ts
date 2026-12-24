import { fileFormat, type Item } from './model.ts'
import { browserFile, source } from './storage.ts'
import type { PreviewData, PreviewRequest } from './filePreviews/formats.ts'

type Snapshot = HTMLImageElement | null
// Copies and library thumbnails share a snapshot. A reload always gets a new
// native handle, even when the name and byte count did not change.
const cache = new Map<string, Promise<Snapshot>>()
const ready = new Map<string, Snapshot>()
const lanes: Promise<void>[] = [Promise.resolve(), Promise.resolve()]
let lane = 0

function extract(request: PreviewRequest, signal?: AbortSignal) {
  return new Promise<PreviewData>((resolve) => {
    const worker = new Worker(new URL('./filePreviews/worker.ts', import.meta.url), { type: 'module' })
    const stop = () => finish(undefined)
    const timer = window.setTimeout(stop, 10000)
    function finish(data: PreviewData) {
      clearTimeout(timer)
      worker.terminate()
      signal?.removeEventListener('abort', stop)
      resolve(data)
    }
    signal?.addEventListener('abort', stop, { once: true })
    worker.onmessage = ({ data }: MessageEvent<PreviewData>) => finish(data)
    worker.onerror = worker.onmessageerror = stop
    try {
      worker.postMessage(request)
    } catch {
      stop()
    }
  })
}

async function snapshot(a: Item, signal?: AbortSignal, compositeOnly = false): Promise<Snapshot> {
  const asset = a.asset
  if (!asset || asset.missing || signal?.aborted) return null
  const format = fileFormat(asset.name)
  const file = browserFile(asset.id) ?? source(a)
  if (!format || !file) return null
  const data = await extract({ format, file, size: asset.size, compositeOnly }, signal)
  if (!data || signal?.aborted) return null
  let canvas = document.createElement('canvas')
  if (data === 'pdf') {
    // PDF.js can load an entire PDF-compatible AI file, including its private
    // Illustrator data. Avoid unbounded reads on very large source projects.
    if (asset.size > 128 * 1024 * 1024) return null
    const { renderPDF } = await import('./pdf')
    canvas = await renderPDF(
      source(a)!,
      1,
      768,
      768,
      signal ? AbortSignal.any([signal, AbortSignal.timeout(12000)]) : AbortSignal.timeout(12000),
    )
  } else if (data instanceof Blob) {
    const image = await createImageBitmap(data).catch(() => null)
    // A JPEG can have a valid header but corrupt pixels. Try the separate composite once.
    if (!image) return format === 'psd' && !compositeOnly ? snapshot(a, signal, true) : null
    try {
      const scale = Math.min(1, 768 / Math.max(image.width, image.height))
      canvas.width = Math.max(1, Math.round(image.width * scale))
      canvas.height = Math.max(1, Math.round(image.height * scale))
      canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height)
    } finally {
      image.close()
    }
  } else {
    canvas.width = data.width
    canvas.height = data.height
    canvas.getContext('2d')!.putImageData(new ImageData(data.rgba, data.width, data.height), 0, 0)
  }
  // A small encoded image can be reused by the DOM and export even after eviction.
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', 0.94))
  if (!blob) return null
  const image = new Image()
  image.src = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })
  await image.decode()
  return image
}

export function pruneFilePreviews(remove: (id: string) => boolean) {
  for (const id of ready.keys()) if (remove(id)) ready.delete(id)
  for (const id of cache.keys()) if (remove(id)) cache.delete(id)
}

export function cachedFilePreview(a: Item) {
  if (!a.asset || a.asset.missing) return null
  return ready.get(a.asset.id)
}

export function filePreview(a: Item, signal?: AbortSignal): Promise<Snapshot> {
  if (!a.asset || a.asset.missing) return Promise.resolve(null)
  const id = a.asset.id
  const cached = ready.get(id)
  if (cached !== undefined) {
    ready.delete(id)
    ready.set(id, cached)
    return Promise.resolve(cached)
  }
  const pending = cache.get(id)
  if (pending) return pending
  const i = lane++ % lanes.length
  const job: Promise<Snapshot> = lanes[i]
    .then(() => (cache.get(id) === job ? snapshot(a, signal) : null))
    .catch(() => null)
  cache.set(id, job)
  lanes[i] = job.then((image) => {
    if (cache.get(id) !== job) return
    cache.delete(id)
    if (signal?.aborted) return
    ready.set(id, image)
    if (ready.size > 48) ready.delete(ready.keys().next().value!)
  })
  return job
}

// Project covers, canvas exports and older GoRef copies use a flattened tile.
// Normal project saves keep the original asset, never this raster.
export function drawFileTile(ctx: CanvasRenderingContext2D, a: Item, image?: HTMLImageElement | null) {
  const style = getComputedStyle(document.documentElement)
  const accent = style.getPropertyValue('--mint')
  const { w, h } = a
  ctx.save()
  ctx.beginPath()
  ctx.roundRect(0, 0, w, h, 7)
  ctx.clip()
  ctx.fillStyle = style.getPropertyValue('--panel')
  ctx.fillRect(0, 0, w, h)
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'center'
  if (image?.naturalWidth && !a.asset?.missing) {
    const scale = Math.min(w / image.naturalWidth, h / image.naturalHeight)
    const width = image.naturalWidth * scale,
      height = image.naturalHeight * scale
    ctx.drawImage(image, (w - width) / 2, (h - height) / 2, width, height)
  } else {
    ctx.fillStyle = style.getPropertyValue('--text')
    ctx.font = '600 ' + Math.min(18, w * 0.08, h * 0.08) + 'px sans-serif'
    ctx.fillText(a.name, w / 2, h / 2, 0.82 * w)
  }
  ctx.lineWidth = 2 * Math.max(1.5, Math.min(h * 0.014, w * 0.022, 6))
  ctx.strokeStyle = accent
  ctx.stroke()
  const font = Math.min(0.12 * w, 0.24 * h, Math.max(11, Math.min(21, 0.063 * h)))
  ctx.fillStyle = accent
  ctx.beginPath()
  const format = fileFormat(a.asset?.name ?? '')?.toUpperCase() ?? ''
  const badge = format === 'BLEND' ? 5.4 : 4.6
  ctx.moveTo(w - font * badge, h)
  ctx.lineTo(w - font * (badge - 0.8), h - font * 1.72)
  ctx.lineTo(w, h - font * 1.72)
  ctx.lineTo(w, h)
  ctx.fill()
  ctx.fillStyle = style.getPropertyValue('--ink')
  ctx.font = '700 ' + font + 'px sans-serif'
  ctx.fillText(format, w - (badge / 2 - 0.22) * font, h - 0.86 * font)
  ctx.restore()
}
