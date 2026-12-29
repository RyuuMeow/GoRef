import { routeBounds } from './routes.ts'
import type { Board, Item, Rect, View } from './model.ts'
import { colorFormats, pinCard } from './paint.ts'

// Work in the uncropped frame. A small crop can still show a 1:1 portion of a large image.
export function previewPixels(item: Item, zoom: number, density: number) {
  const w = item.w / (item.crop?.w ?? 1)
  const h = item.h / (item.crop?.h ?? 1)
  return Math.ceil(Math.max(w, h) * zoom * density)
}

// The Box front uses a 200 x 132 layout. Its 178 x 53 strip has 5-unit
// gutters. object-fit: cover scales the short axis too, including hidden pixels.
export function coverPixels(item: Item, count: number, scale: number, density: number) {
  const slot = (178 - 5 * (count - 1)) / count
  const ratio = item.naturalW && item.naturalH ? item.naturalW / item.naturalH : 1
  return Math.ceil(Math.max(slot, 53 * ratio, slot / ratio, 53) * scale * density)
}

export function modelEdge(pixels: number, limit: number, adaptive: boolean) {
  // Keep the desktop quality preset at normal sizes. Throttle small overview tiles.
  if (!adaptive) return limit
  for (const size of [192, 256, 384, 512, 576, 768, 1024]) {
    if (size >= pixels) return Math.min(size, limit)
  }
  return limit
}

export function imageEdge(item: Item, pixels: number) {
  if (
    !item.asset ||
    !item.naturalW ||
    !item.naturalH ||
    !/\.(png|jpe?g|bmp|avif|webp)$/i.test(item.asset.name)
  )
    return 0
  const edge = Math.max(item.naturalW, item.naturalH)
  if (!Number.isFinite(edge) || edge < 2048 || pixels > 1536 || edge < pixels * 2) return 0
  // Halve the source dimensions so that the preview uses the same levels as
  // the original image. Fixed widths can filter fine detail twice.
  let size = Math.floor(edge / 2)
  while (size > 256 && size >= pixels * 2) size = Math.floor(size / 2)
  return Math.min(size, 1536)
}

// Cap retained item references on very large boards. Snapshots share immutable
// items and original files, so charging each snapshot for all media overcounts.
export function appendHistory(past: Board[], current: Board) {
  let left = 240_000 - current.items.length
  let start = past.length
  while (start > 0 && past.length - start < 59) {
    left -= past[start - 1].items.length
    if (left < 0) break
    start--
  }
  return [...past.slice(start), current]
}

// Keep the live transform exact. Only the region used to mount objects advances
// in steps. The extra half-step on either side covers the full viewport even
// at a boundary, including the normal offscreen margin.
export function planeRegion(view: View, screen: Rect, panning: boolean): Rect {
  const x = screen.x - view.x
  const y = screen.y - view.y
  if (!panning) return { ...screen, x, y }
  const step = 256
  const start = (v: number) => Math.round(v / step) * step - step / 2
  return { x: start(x), y: start(y), w: screen.w + step, h: screen.h + step }
}

// Preserve painter order, including boxes.
// Very large shapes and media that can play off screen stay in the always-checked list.
export function viewportIndex(layers: Item[], labels?: Map<string, Rect>) {
  if (layers.length < 256) return
  const cells = new Map<string, number[]>()
  const fixed: number[] = []
  const cell = (n: number) => Math.floor(n / 512)
  layers.forEach((item, i) => {
    const a = item.colorPin ? (labels?.get(item.id) ?? pinCard(item, colorFormats)) : routeBounds(item)
    const x0 = cell(a.x),
      x1 = cell(a.x + a.w),
      y0 = cell(a.y),
      y1 = cell(a.y + a.h)
    if (
      item.kind === 'video' ||
      item.kind === 'audio' ||
      (x1 - x0 + 1) * (y1 - y0 + 1) > 16 ||
      ![x0, x1, y0, y1].every(Number.isSafeInteger)
    ) {
      fixed.push(i)
      return
    }
    for (let x = x0; x <= x1; x++)
      for (let y = y0; y <= y1; y++) {
        const key = x + ',' + y
        const bucket = cells.get(key)
        if (bucket) bucket.push(i)
        else cells.set(key, [i])
      }
  })
  return (view: View, r: Rect) => {
    const x0 = cell((r.x - view.x) / view.z),
      x1 = cell((r.x + r.w - view.x) / view.z)
    const y0 = cell((r.y - view.y) / view.z),
      y1 = cell((r.y + r.h - view.y) / view.z)
    if (
      ![x0, x1, y0, y1].every(Number.isSafeInteger) ||
      (x1 - x0 + 1) * (y1 - y0 + 1) > Math.min(1024, layers.length)
    )
      return layers
    const candidates = new Set(fixed)
    for (let x = x0; x <= x1; x++)
      for (let y = y0; y <= y1; y++) {
        const bucket = cells.get(x + ',' + y)
        if (bucket) for (const i of bucket) candidates.add(i)
        if (candidates.size > layers.length / 2) return layers
      }
    return [...candidates].sort((a, b) => a - b).map((i) => layers[i])
  }
}
