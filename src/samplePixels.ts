import { invoke } from '@tauri-apps/api/core'
import { desktop } from './storage.ts'
import { clamp, type Point } from './model.ts'
import { hexOf } from './paint.ts'

// All sampling stays in this editor. Hold one frame for the gesture so the
// loupe never reads its own magnified pixels, and no screen sharing is needed.
export const cells = 13
const half = Math.floor(cells / 2)
export type ReadPixels = (p: Point) => { image: ImageData; hex: string }

function tile(image: ImageData) {
  const i = 4 * (half * cells + half)
  const d = image.data
  if (!d[i + 3]) throw Error('No pixel')
  return { image, hex: hexOf([d[i], d[i + 1], d[i + 2]]) }
}

async function windowFrame(board: HTMLElement): Promise<ReadPixels> {
  const rect = board.getBoundingClientRect()
  const data = await invoke<ArrayBuffer>('sample_window')
  const [w, h] = new Uint32Array(data, 0, 2)
  const bgra = new Uint8Array(data, 8)
  if (!w || !h || bgra.length !== w * h * 4) throw Error('Invalid window frame')
  return (p) => {
    const x = Math.floor(((rect.left + p.x) * w) / innerWidth)
    const y = Math.floor(((rect.top + p.y) * h) / innerHeight)
    const pixels = new ImageData(cells, cells)
    for (let j = 0; j < cells; j++) {
      for (let i = 0; i < cells; i++) {
        const k = 4 * (clamp(y + j - half, 0, h - 1) * w + clamp(x + i - half, 0, w - 1))
        const at = 4 * (j * cells + i)
        pixels.data[at] = bgra[k + 2]
        pixels.data[at + 1] = bgra[k + 1]
        pixels.data[at + 2] = bgra[k]
        pixels.data[at + 3] = 255
      }
    }
    return tile(pixels)
  }
}

const external = (src: string) => /^https?:/.test(src) && new URL(src).origin !== location.origin

// Draw decoded photos directly. Besides avoiding large base64 copies, this
// prevents WebKit from returning the background before nested images load.
// Leave interleaved, overlapping DOM content to the browser compositor.
function photoLayers(board: HTMLElement, rect: DOMRect, ratio: number) {
  // Match the pixel-snapped image edges used by the browser at fractional zoom.
  const snap = (n: number) => Math.round(n * ratio) / ratio
  const photos = new Map<Element, (ctx: CanvasRenderingContext2D) => void>()
  const covered = Array.from(board.querySelectorAll('.nameTag,.pinInfo'), (el) => el.getBoundingClientRect())
  const nodes = Array.from(
    board.querySelectorAll<HTMLElement>('.canvasPlane > .node,.canvasPlane > .inlineBox'),
  ).sort((a, b) => Number(a.style.zIndex) - Number(b.style.zIndex))
  for (const node of nodes.reverse()) {
    const box = node.getBoundingClientRect()
    if (box.right < rect.left || box.left > rect.right || box.bottom < rect.top || box.top > rect.bottom)
      continue
    const img =
      node.classList.contains('image') &&
      node.querySelector<HTMLImageElement>(':scope > img, .cropSource > img')
    if (
      !img ||
      !img.naturalWidth ||
      external(img.src) ||
      covered.some(
        (r) => r.left < box.right && r.right > box.left && r.top < box.bottom && r.bottom > box.top,
      )
    ) {
      covered.push(box)
      continue
    }
    const source = img.getBoundingClientRect()
    const width = snap(source.right) - snap(source.left)
    const height = snap(source.bottom) - snap(source.top)
    const flip = node.classList.contains('flip')
    const gray = !!img.style.filter && img.style.filter !== 'none'
    const radius = node.classList.contains('named') ? [0, 7, 7, 7] : 7
    photos.set(node, (ctx) => {
      ctx.save()
      ctx.beginPath()
      ctx.roundRect(box.left, box.top, box.width, box.height, radius)
      ctx.clip()
      ctx.translate(snap(flip ? source.right : source.left), snap(source.top))
      if (flip) ctx.scale(-1, 1)
      if (gray && !('filter' in CanvasRenderingContext2D.prototype)) {
        // Safari versions without canvas filters still support CSS grayscale.
        const layer = document.createElement('canvas')
        const scale = Math.min(1, 4096 / Math.max(img.naturalWidth, img.naturalHeight))
        layer.width = Math.max(1, Math.round(img.naturalWidth * scale))
        layer.height = Math.max(1, Math.round(img.naturalHeight * scale))
        const part = layer.getContext('2d')!
        part.drawImage(img, 0, 0, layer.width, layer.height)
        const pixels = part.getImageData(0, 0, layer.width, layer.height)
        const d = pixels.data
        for (let i = 0; i < d.length; i += 4)
          d[i] = d[i + 1] = d[i + 2] = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]
        part.putImageData(pixels, 0, 0)
        ctx.drawImage(layer, 0, 0, width, height)
      } else {
        if (gray) ctx.filter = 'grayscale(1)'
        ctx.drawImage(img, 0, 0, width, height)
      }
      ctx.restore()
    })
  }
  return photos
}

export async function samplePixels(board: HTMLElement): Promise<ReadPixels> {
  if (desktop) {
    try {
      return await windowFrame(board)
    } catch {
      // Use the web renderer if the window manager cannot provide a frame.
    }
  }
  const { toSvg } = await import('html-to-image')
  const rect = board.getBoundingClientRect()
  const ratio = Math.min(devicePixelRatio, Math.sqrt(16777216 / (rect.width * rect.height)))
  const photos = photoLayers(board, rect, ratio)
  let embeddedMedia = false
  const unavailable: DOMRect[] = []
  const svg = await toSvg(board, {
    skipFonts: true,
    style: { position: 'relative', inset: 'auto' },
    filter(node) {
      if (!(node instanceof Element)) return true
      if (photos.has(node) || node.matches('.backgroundMedia, .nameTag[hidden]')) return false
      if (node.matches('.node')) {
        const r = node.getBoundingClientRect()
        if (r.right < rect.left || r.left > rect.right || r.bottom < rect.top || r.top > rect.bottom)
          return false
      }
      if (node instanceof HTMLVideoElement && node.readyState < 2) return false
      if (
        node instanceof HTMLIFrameElement ||
        ((node instanceof HTMLImageElement || node instanceof HTMLVideoElement) && external(node.src))
      ) {
        unavailable.push(node.getBoundingClientRect())
        return false
      }
      if (node.matches('img,canvas,video')) embeddedMedia = true
      return true
    },
  })
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(rect.width * ratio)
  canvas.height = Math.round(rect.height * ratio)
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  async function decode() {
    const image = new Image()
    image.src = svg
    await image.decode()
    return image
  }
  // WebKit schedules nested images inside foreignObject on the first paint,
  // even after decode(). Prime the SVG before reading any pixels.
  if (!('chrome' in window) && embeddedMedia) {
    ctx.drawImage(await decode(), 0, 0, canvas.width, canvas.height)
    await new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done())))
  }
  ctx.drawImage(await decode(), 0, 0, canvas.width, canvas.height)
  ctx.scale(canvas.width / rect.width, canvas.height / rect.height)
  ctx.translate(-rect.left, -rect.top)
  for (const draw of [...photos.values()].reverse()) draw(ctx)
  return (p) => {
    const x = rect.left + p.x,
      y = rect.top + p.y
    if (unavailable.some((r) => x >= r.left && x < r.right && y >= r.top && y < r.bottom))
      throw Error('External content')
    return tile(
      ctx.getImageData(
        Math.floor((p.x * canvas.width) / rect.width) - half,
        Math.floor((p.y * canvas.height) / rect.height) - half,
        cells,
        cells,
      ),
    )
  }
}
