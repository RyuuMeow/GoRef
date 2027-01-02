import { bounds, box, intersects, world, type Item, type Point, type Rect, type View } from './model.ts'
import { paintedBounds } from './routes.ts'

export type ImageOptions = {
  format: 'png' | 'jpg' | 'webp'
  edge: number
  margin: number
  transparent: boolean
}

export function dragFrame(from: Point, to: Point, view: View) {
  return box(world(from, view), world(to, view))
}

export function exportFrame(items: Item[], region?: Rect) {
  const list = region ? items.filter((a) => intersects(paintedBounds(a), region)) : items
  return { items: list, frame: region ?? bounds(list.map(paintedBounds)) }
}

// Render small selections at a readable size, independent of view zoom or
// display DPI. The Windows clipboard bitmap supports up to 2048 px per side.
export function clipboardEdge(frame: Rect) {
  return Math.min(2048, Math.max(1024, Math.ceil(Math.max(frame.w, frame.h) * 2)))
}

// The long edge includes the border. Keep the border outside the crop so
// neighboring objects cannot leak into an exported region.
export function imageSize(r: Rect, edge: number, margin: number) {
  const scale = (edge - 2 * margin) / Math.max(Number.EPSILON, r.w, r.h)
  const size = (d: number) => Math.min(edge, Math.max(1, Math.ceil(d * scale - 1e-8)) + 2 * margin)
  return { width: size(r.w), height: size(r.h), scale }
}

export function fileStem(value: string) {
  const clean =
    Array.from(value.normalize('NFC').replace(/[\x00-\x1f\\/:*?"<>|]/g, '_'))
      .slice(0, 75)
      .join('')
      .replace(/^[ .]+|[ .]+$/g, '') || 'GoRef'
  return /^(con|aux|prn|nul|com\d|lpt\d) *(\.|$)/i.test(clean) ? '_' + clean : clean
}

export function uniqueNames() {
  const used = new Set<string>()
  return (value: string) => {
    const dot = value.lastIndexOf('.')
    const ext = dot >= 0 && /^\.[a-z0-9]{1,12}$/i.test(value.slice(dot)) ? value.slice(dot) : ''
    const base = fileStem(ext ? value.slice(0, dot) : value)
    let name = base + ext
    for (let i = 2; used.has(name.toLowerCase()); i++) name = base + ' (' + i + ')' + ext
    used.add(name.toLowerCase())
    return name
  }
}
