import { imageSize } from './exportLayout.ts'
import { drawFileTile, filePreview, cachedFilePreview } from './filePreview'
import { isDocument } from './documents'
import { bounds, type Rect, type Board, type Item } from './model.ts'
import { topLayers } from './layers.ts'
import { paintVectors, raster } from './clipboard.ts'
import { words } from './output.ts'
import { previewPixels } from './performance.ts'
import { resolution } from './framing.ts'
import { initialPose } from './orbit.ts'
import { source } from './storage.ts'

const EDGE = 512
type Drawable = HTMLImageElement | HTMLCanvasElement | HTMLVideoElement
function fallback(a: Item, ctx: CanvasRenderingContext2D) {
  const { w, h } = a
  const folder = a.kind === 'box'
  ctx.fillStyle = folder ? a.color || '#80b7ec' : '#c3d2e3'
  if (folder) ctx.fillRect(0, 0, w * 0.46, h * 0.2)
  ctx.fillRect(0, folder ? h * 0.1 : 0, w, folder ? h * 0.9 : h)
  ctx.fillStyle = '#183554'
  ctx.font = '600 ' + Math.min(w * 0.14, h * 0.3) + 'px "Segoe UI",sans-serif'
  ctx.fillText(a.name, w * 0.07, h * 0.75, w * 0.86)
}

// Only use decoded canvas media and local project images. Never visit a URL or
// instantiate a 3D renderer just to save a thumbnail.
async function localImage(a: Item) {
  if (a.kind !== 'image' || !a.asset) return
  const url = source(a)
  if (!url) return
  const image = new Image()
  image.crossOrigin = 'anonymous'
  image.src = url
  try {
    await image.decode()
    return image
  } catch {
    return
  }
}
// Read a suspended clip at its saved playhead without waking the board player.
async function pausedFrame(a: Item, time: number) {
  const video = document.createElement('video')
  try {
    video.muted = true
    video.crossOrigin = 'anonymous'
    await new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => reject(Error('Video frame timed out')), 5000)
      video.onerror = () => {
        clearTimeout(timeout)
        reject(video.error)
      }
      const done = () => {
        clearTimeout(timeout)
        resolve()
      }
      video.onloadedmetadata = () => {
        if (time > 0) {
          video.onseeked = done
          video.currentTime = time
        } else if (video.readyState >= 2) done()
        else video.onloadeddata = done
      }
      video.src = source(a)!
    })
    const frame = document.createElement('canvas')
    frame.width = video.videoWidth
    frame.height = video.videoHeight
    frame.getContext('2d')!.drawImage(video, 0, 0)
    return frame
  } finally {
    video.removeAttribute('src')
    video.load()
  }
}
// A canvas export must use source pixels even when the editor is showing a
// reduced tile. Resolve one item at a time instead of retaining a second board.
async function exportMedia(a: Item, media: Drawable | undefined, scale: number, board: Board) {
  if (!a.asset || a.asset.missing) return media
  if (media instanceof HTMLVideoElement && media.dataset.pausedAt !== undefined)
    return pausedFrame(a, Number(media.dataset.pausedAt))
  const edge = previewPixels(a, scale, 1)
  if (media instanceof HTMLImageElement && Math.max(media.naturalWidth, media.naturalHeight) >= edge)
    return media
  if (a.kind === 'image') {
    if (media instanceof HTMLImageElement && media.src === source(a)) return media
    return (await localImage(a)) ?? media
  }
  if (a.kind === 'model') {
    const studio = await import('./studio.ts')
    const canvas = document.createElement('canvas')
    Object.assign(canvas, resolution(Math.min(4096, edge), a.modelRatio))
    await studio.drawPose(
      a.asset,
      source(a)!,
      a.pose ?? initialPose,
      canvas,
      new AbortController().signal,
      a.light,
      board.canvas,
      a.modelRatio,
    )
    return canvas
  }
  return media
}

export async function boardCanvas(
  board: Board,
  background = false,
  edge = EDGE,
  transparent = false,
  frame?: Rect,
  margin = frame ? 0 : 8,
) {
  const items = topLayers(board.items.filter((a) => !a.parent && !a.hidden)).reverse()
  if (!items.length) return
  const r = frame ?? bounds(items)
  const { width, height, scale } = imageSize(r, edge, margin)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = getComputedStyle(document.querySelector('.board') ?? document.body).backgroundColor
  if (ctx.fillStyle === 'rgba(0, 0, 0, 0)') ctx.fillStyle = '#e4e6e9'
  if (!transparent) ctx.fillRect(0, 0, canvas.width, canvas.height)
  if (frame && margin) {
    ctx.beginPath()
    ctx.rect(margin, margin, r.w * scale, r.h * scale)
    ctx.clip()
  }
  ctx.translate(margin, margin)
  ctx.scale(scale, scale)
  ctx.translate(-r.x, -r.y)
  const nodes = new Map(
    [...document.querySelectorAll<HTMLElement>('.node[data-item]')].map((n) => [n.dataset.item, n]),
  )
  const images = new Map<string, Drawable>()
  const missing: Item[] = []
  for (const a of items) {
    if (!['video', 'image', 'model'].includes(a.kind)) continue
    const n = background ? undefined : nodes.get(a.id)
    // Project thumbnails may reuse a parked frame. Full-size exports still
    // resolve the original file at data-paused-at via exportMedia.
    const still = edge <= EDGE && n?.querySelector<HTMLCanvasElement>('.showStill .videoStill')
    const media = still || n?.querySelector<Drawable>('video,img,canvas')
    if (
      media instanceof HTMLVideoElement
        ? media.readyState >= 2 || (edge > EDGE && media.dataset.pausedAt !== undefined)
        : media instanceof HTMLImageElement
          ? media.naturalWidth
          : media
    )
      images.set(a.id, media!)
    else if (a.kind === 'image' && edge <= EDGE && missing.length < 48) missing.push(a)
  }
  const timeout = 400
  const deadline = performance.now() + timeout
  const worker = async () => {
    while (missing.length && performance.now() < deadline) {
      const a = missing.shift()!
      const image = await localImage(a)
      if (image) images.set(a.id, image)
    }
  }
  if (missing.length)
    await Promise.race([
      Promise.all(Array.from({ length: 4 }, worker)),
      new Promise((resolve) => setTimeout(resolve, timeout)),
    ])
  const scratch = document.createElement('canvas')
  for (const a of items) {
    if (Math.max(a.w, a.h) * scale < 0.4) continue
    if (frame && ['shape', 'ink', 'palette'].includes(a.kind)) {
      paintVectors(ctx, [a], scale)
      continue
    }
    // A tight crop can cover only a few pixels of a huge object.
    const drawScale = frame ? Math.min(scale, 4096 / Math.max(a.w, a.h)) : scale
    ctx.save()
    ctx.translate(a.x, a.y)
    try {
      if (a.kind === 'file') {
        const image =
          edge > EDGE
            ? await filePreview(a)
            : (cachedFilePreview(a) ?? nodes.get(a.id)?.querySelector<HTMLImageElement>('.fileTile img'))
        drawFileTile(ctx, a, image)
        continue
      }
      if (a.kind === 'audio') {
        const path = background
          ? undefined
          : nodes.get(a.id)?.querySelector('.audioPeaks path')?.getAttribute('d')
        if (!path) {
          fallback(a, ctx)
          continue
        }
        ctx.fillStyle = '#f8fafc'
        ctx.fillRect(0, 0, a.w, a.h)
        ctx.translate(0.03 * a.w, 0.07 * a.h)
        ctx.scale((a.w * 0.94) / 365, (a.h * 0.86) / 48)
        ctx.strokeStyle = '#0767c7'
        ctx.lineWidth = 1.7
        ctx.stroke(new Path2D(path))
        continue
      }
      const image =
        isDocument(a) && edge > EDGE && !a.asset?.missing
          ? await (
              await import('./documentExport')
            ).documentCanvas(a, Math.max(128, Math.ceil(Math.max(a.w, a.h) * drawScale)))
          : a.kind === 'text'
            ? words(a, frame ? drawScale : Math.min(scale * 2, 2))
            : ['shape', 'ink', 'palette'].includes(a.kind)
              ? raster([a])
              : edge > EDGE
                ? await exportMedia(a, images.get(a.id), drawScale, board)
                : images.get(a.id)
      if (!image) {
        fallback(a, ctx)
        continue
      }
      const crop = ['image', 'model', 'video'].includes(a.kind) ? a.crop : undefined
      const w =
        image instanceof HTMLVideoElement
          ? image.videoWidth
          : image instanceof HTMLImageElement
            ? image.naturalWidth
            : image.width
      const h =
        image instanceof HTMLVideoElement
          ? image.videoHeight
          : image instanceof HTMLImageElement
            ? image.naturalHeight
            : image.height
      // Isolate cross-origin frames so a blocked image cannot taint the whole board.
      scratch.width = Math.max(1, Math.ceil(a.w * drawScale))
      scratch.height = Math.max(1, Math.ceil(a.h * drawScale))
      const part = scratch.getContext('2d', { willReadFrequently: true })!
      if (a.kind === 'model' && board.canvas?.modelBackground) {
        part.fillStyle = board.canvas.modelBackground
        part.fillRect(0, 0, scratch.width, scratch.height)
      }
      if (a.flip) {
        part.translate(scratch.width, 0)
        part.scale(-1, 1)
      }
      if (a.grayscale) part.filter = 'grayscale(1)'
      const x = crop ? (a.flip ? 1 - crop.x - crop.w : crop.x) : 0
      part.drawImage(
        image,
        x * w,
        (crop?.y ?? 0) * h,
        (crop?.w ?? 1) * w,
        (crop?.h ?? 1) * h,
        0,
        0,
        scratch.width,
        scratch.height,
      )
      part.getImageData(0, 0, 1, 1)
      ctx.drawImage(scratch, 0, 0, a.w, a.h)
    } catch {
      fallback(a, ctx)
    } finally {
      ctx.restore()
    }
  }
  return canvas
}
export async function boardPreview(board: Board, background = false) {
  const canvas = await boardCanvas(board, background)
  if (!canvas) return
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
  if (!blob || blob.size > 1_100_000) return
  return await new Promise<string | undefined>((resolve) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result).split(',')[1])
    reader.onerror = () => resolve(undefined)
    reader.readAsDataURL(blob)
  })
}
