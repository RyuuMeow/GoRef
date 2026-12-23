/// <reference types="vite/client" />
import documentStyles from './documents.css?inline'
import { invoke } from '@tauri-apps/api/core'
import { desktop } from './storage.ts'
import { clamp, type Point } from './model.ts'
import { hexOf } from './paint.ts'

// Only read the board, never the overlaid loupe or other applications.
export const cells = 13
const half = Math.floor(cells / 2)
export type Pixel = { image: ImageData; hex: string }
type ReadPixels = (p: Point) => Pixel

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

type Layer = {
  node: HTMLElement
  box: DOMRect
  card?: DOMRect
  image?: HTMLImageElement
  source?: DOMRect
  swatches?: { color: string; r: DOMRect }[]
}
const intersects = (a: DOMRect, b: DOMRect, gap = 0) =>
  a.left < b.right + gap && a.right > b.left - gap && a.top < b.bottom + gap && a.bottom > b.top - gap

function photo(node: HTMLElement) {
  if (!node.classList.contains('image')) return
  const img = node.querySelector<HTMLImageElement>(':scope > img, .cropSource > img')
  if (img?.naturalWidth && !external(img.src)) return img
}

function grayscale({ data: d }: ImageData) {
  for (let i = 0; i < d.length; i += 4)
    d[i] = d[i + 1] = d[i + 2] = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]
}

// Use the decoded, displayed image including the crop offset and snapped edges.
function drawPhoto(
  ctx: CanvasRenderingContext2D,
  node: HTMLElement,
  img: HTMLImageElement,
  ratio: number,
  gray: boolean,
  source = img.getBoundingClientRect(),
) {
  const snap = (n: number) => Math.round(n * ratio) / ratio
  const width = snap(source.right) - snap(source.left)
  const height = snap(source.bottom) - snap(source.top)
  const flip = node.classList.contains('flip')
  ctx.translate(snap(flip ? source.right : source.left), snap(source.top))
  if (flip) ctx.scale(-1, 1)
  if (gray && !('filter' in CanvasRenderingContext2D.prototype)) {
    const layer = document.createElement('canvas')
    const scale = Math.min(1, 4096 / Math.max(img.naturalWidth, img.naturalHeight))
    layer.width = Math.max(1, Math.round(img.naturalWidth * scale))
    layer.height = Math.max(1, Math.round(img.naturalHeight * scale))
    const part = layer.getContext('2d')!
    part.drawImage(img, 0, 0, layer.width, layer.height)
    const pixels = part.getImageData(0, 0, layer.width, layer.height)
    grayscale(pixels)
    part.putImageData(pixels, 0, 0)
    ctx.drawImage(layer, 0, 0, width, height)
  } else {
    if (gray) ctx.filter = 'grayscale(1)'
    ctx.drawImage(img, 0, 0, width, height)
  }
}

// The usual case needs just 13 x 13 physical pixels. Near edges, shadows,
// transparent pixels or overlapping labels leave compositing to the browser.
function direct(ctx: CanvasRenderingContext2D, layer: Layer, area: DOMRect, ratio: number) {
  const { node, box } = layer
  if (area.left < box.left || area.right > box.right || area.top < box.top || area.bottom > box.bottom) return
  if (
    (area.left < box.left + 7 || area.right > box.right - 7) &&
    (area.top < box.top + 7 || area.bottom > box.bottom - 7)
  )
    return
  const img = (layer.image ??= photo(node))
  if (!img && !node.classList.contains('palette')) return
  ctx.resetTransform()
  ctx.clearRect(0, 0, cells, cells)
  ctx.setTransform(ratio, 0, 0, ratio, -area.left * ratio, -area.top * ratio)
  if (img) {
    drawPhoto(ctx, node, img, ratio, false, (layer.source ??= img.getBoundingClientRect()))
  } else {
    const swatches = (layer.swatches ??= Array.from(
      node.querySelectorAll<HTMLElement>('[data-swatch]'),
      (swatch) => ({ r: swatch.getBoundingClientRect(), color: swatch.style.backgroundColor }),
    ))
    for (const { r, color } of swatches) {
      if (!intersects(r, area)) continue
      const x = Math.round(r.left * ratio)
      ctx.fillStyle = color
      ctx.fillRect(x / ratio, area.top, (Math.round(r.right * ratio) - x) / ratio, area.height)
    }
  }
  const pixels = ctx.getImageData(0, 0, cells, cells)
  for (let i = 3; i < pixels.data.length; i += 4) if (pixels.data[i] !== 255) return
  if (img?.style.filter.includes('grayscale')) grayscale(pixels)
  return tile(pixels)
}

export function samplePixels(board: HTMLElement, exclude?: Set<string>) {
  const keep = (node: HTMLElement) => !node.dataset.item || !exclude?.has(node.dataset.item)
  const rect = board.getBoundingClientRect()
  const ratio = devicePixelRatio
  const layers: Layer[] = Array.from(
    board.querySelectorAll<HTMLElement>('.canvasPlane > .node,.canvasPlane > .inlineBox'),
  )
    .filter(keep)
    .sort((a, b) => Number(a.style.zIndex) - Number(b.style.zIndex))
    .reverse()
    .map((node) => ({
      node,
      box: node.getBoundingClientRect(),
      card: node.querySelector('.pinInfo')?.getBoundingClientRect(),
    }))
  const labels = Array.from(board.querySelectorAll<HTMLElement>('.nameTag'))
    .filter(keep)
    .map((node) => ({
      node,
      box: node.getBoundingClientRect(),
    }))
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = cells
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  let native: Promise<ReadPixels | undefined> | undefined
  let cached: { layers: Set<Element>; frame: Promise<ReadPixels>; ready?: ReadPixels } | undefined
  let last: { p: Point; pixel: Pixel | Promise<Pixel> } | undefined
  function read(p: Point): Pixel | Promise<Pixel> {
    const area = new DOMRect(
      (Math.floor((p.x + rect.left) * ratio) - half) / ratio,
      (Math.floor((p.y + rect.top) * ratio) - half) / ratio,
      cells / ratio,
      cells / ratio,
    )
    const near = ({ box, card }: Layer) => intersects(box, area, 10) || (!!card && intersects(card, area, 22))
    const first = layers.find(near)
    if (ctx && first && !first.card && !labels.some(near)) {
      try {
        const pixel = direct(ctx, first, area, ratio)
        if (pixel) return pixel
      } catch {
        // A protected image cannot be read through a canvas.
        canvas.width = cells
      }
    }
    // Never capture a window with a moving pin or the loupe on top.
    if (desktop && !exclude && !last) native = windowFrame(board).catch(() => undefined)
    if (native) return native.then((frame) => (frame ? frame(p) : composite(p, area)))
    return composite(p, area)
  }
  function composite(p: Point, area: DOMRect): Pixel | Promise<Pixel> {
    const prev = cached
    const covered = ({ node, box, card }: Layer) =>
      prev?.layers.has(node) || (!intersects(box, area, 10) && (!card || !intersects(card, area, 22)))
    if (prev && layers.every(covered) && labels.every(covered))
      return prev.ready ? prev.ready(p) : prev.frame.then((read) => read(p))

    // Include adjacent layers up front. Crossing the same edge repeatedly
    // should cost a pixel read, not another serialization of the board.
    const near = ({ box, card }: Layer) =>
      intersects(box, area, 128) || (!!card && intersects(card, area, 140))
    const nearby = layers.filter(near)
    const tags = labels.filter(near)
    const include = new Set<Element>([...nearby, ...tags].map((l) => l.node))
    const frame = webFrame(
      board,
      include,
      nearby,
      tags.map((t) => t.box),
    )
    cached = { layers: include, frame }
    return frame.then((read) => {
      if (cached?.frame === frame) cached.ready = read
      return read(p)
    })
  }
  return (p: Point) => {
    if (!last || p.x !== last.p.x || p.y !== last.p.y) last = { p, pixel: read(p) }
    return last.pixel
  }
}

// WebKit can return the background before images embedded in SVG load.
// Draw unobstructed photos separately, in their original stacking order.
function photoLayers(layers: Layer[], covered: DOMRect[], ratio: number) {
  const photos = new Map<Element, (ctx: CanvasRenderingContext2D) => void>()
  for (const { node, box, card } of layers) {
    if (card) covered.push(card)
    const img = photo(node)
    if (!img || covered.some((r) => intersects(r, box))) {
      covered.push(box)
      continue
    }
    const radius = node.classList.contains('named') ? [0, 7, 7, 7] : 7
    photos.set(node, (ctx) => {
      ctx.save()
      ctx.beginPath()
      ctx.roundRect(box.left, box.top, box.width, box.height, radius)
      ctx.clip()
      drawPhoto(ctx, node, img, ratio, img.style.filter.includes('grayscale'))
      ctx.restore()
    })
  }
  return photos
}

// Markdown is already sanitized. Reuse its CSS and only the visible blocks,
// instead of expanding every computed property on every word in the file.
// The detached copy must account for the scroll offset lost in SVG.
function visibleNote(text: HTMLElement) {
  const page = text.parentElement!
  const blocks = text.children
  const top = page.scrollTop
  const bottom = top + page.clientHeight
  const copy = text.cloneNode(false) as HTMLElement
  const style = getComputedStyle(text)
  for (const key of ['--mint', '--edge', '--field', '--sub', '--note-width'])
    copy.style.setProperty(key, style.getPropertyValue(key))
  let lo = 0,
    hi = blocks.length
  while (lo < hi) {
    const mid = (lo + hi) >>> 1
    const block = blocks[mid] as HTMLElement
    if (block.offsetTop + block.offsetHeight < top) lo = mid + 1
    else hi = mid
  }
  for (let i = lo; i < blocks.length; i++) {
    const block = blocks[i] as HTMLElement
    if (block.offsetTop > bottom) break
    if (i === lo) copy.style.transform = 'translateY(' + (block.offsetTop - text.offsetTop - top) + 'px)'
    copy.appendChild(block.cloneNode(true))
  }
  if (!blocks.length) copy.textContent = text.textContent
  return copy
}

async function webFrame(
  board: HTMLElement,
  include: Set<Element>,
  layers: Layer[],
  labels: DOMRect[],
): Promise<ReadPixels> {
  const { toSvg } = await import('html-to-image')
  const rect = board.getBoundingClientRect()
  const ratio = Math.min(devicePixelRatio, Math.sqrt(16777216 / (rect.width * rect.height)))
  const photos = photoLayers(layers, labels, ratio)
  let embeddedMedia = false
  const unavailable: DOMRect[] = []
  const notes: HTMLElement[] = []
  let svg = await toSvg(board, {
    skipFonts: true,
    style: { position: 'relative', inset: 'auto' },
    filter(node) {
      if (!(node instanceof Element)) return true
      if (
        photos.has(node) ||
        node.matches('.mdLines,.backgroundMedia,.nameTag[hidden],.frame,.snapGuide,.marquee,.shapeHandle')
      )
        return false
      if (node instanceof HTMLElement && node.classList.contains('mdText')) {
        notes.push(visibleNote(node))
        return false
      }
      if (node.matches('.node,.inlineBox,.nameTag') && !include.has(node)) return false
      if (node.matches('.videoStill') && !node.parentElement?.classList.contains('showStill')) return false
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
  if (notes.length) {
    const data = decodeURIComponent(svg.slice(svg.indexOf(',') + 1))
    const doc = new DOMParser().parseFromString(data, 'image/svg+xml')
    const style = doc.createElementNS('http://www.w3.org/2000/svg', 'style')
    style.textContent = '.mdText * {box-sizing:border-box}' + documentStyles
    doc.documentElement.prepend(style)
    doc.querySelectorAll('.mdPage').forEach((el, i) => el.appendChild(notes[i]))
    svg = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(doc))
  }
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
