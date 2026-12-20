import { clamp, rect, type Item, type Rect, type Point } from './model.ts'

// The displayed bounds are the visible portion. Fractions allow every layout,
// resize and clipboard operation to work on that portion without resampling.
export function validCrop(c: Rect) {
  return (
    !!c &&
    [c.x, c.y, c.w, c.h].every(Number.isFinite) &&
    c.x >= 0 &&
    c.y >= 0 &&
    c.w >= 0.009999 &&
    c.h >= 0.009999 &&
    c.x + c.w <= 1.000001 &&
    c.y + c.h <= 1.000001
  )
}
export function uncrop(a: Item): Item {
  const c = a.crop
  if (!c) return a
  const w = a.w / c.w,
    h = a.h / c.h
  return { ...a, x: a.x - c.x * w, y: a.y - c.y * h, w, h, crop: undefined }
}
export function cropped(full: Item, c?: Rect): Item {
  if (!c || (c.x === 0 && c.y === 0 && c.w === 1 && c.h === 1)) return full
  return {
    ...full,
    x: full.x + c.x * full.w,
    y: full.y + c.y * full.h,
    w: full.w * c.w,
    h: full.h * c.h,
    crop: c,
  }
}
export function trimEdge(a: Item, edge: string, dx: number, dy: number, z: number): Item {
  const full = uncrop(a),
    c = a.crop ?? rect(0, 0, 1, 1)
  const minX = Math.min(c.w, Math.max(0.01, 12 / (z * full.w)))
  const minY = Math.min(c.h, Math.max(0.01, 12 / (z * full.h)))
  const l = edge.includes('w') ? clamp(c.x + dx / full.w, 0, c.x + c.w - minX) : c.x
  const r = edge.includes('e') ? clamp(c.x + c.w + dx / full.w, c.x + minX, 1) : c.x + c.w
  const t = edge.includes('n') ? clamp(c.y + dy / full.h, 0, c.y + c.h - minY) : c.y
  const b = edge.includes('s') ? clamp(c.y + c.h + dy / full.h, c.y + minY, 1) : c.y + c.h
  return cropped(full, rect(l, t, r - l, b - t))
}
export function edgeAt(p: Point, r: Rect) {
  const d = Math.min(5, r.w * 0.22, r.h * 0.22)
  if (p.x < r.x - d || p.x > r.x + r.w + d || p.y < r.y - d || p.y > r.y + r.h + d) return ''
  const x = p.x <= r.x + d ? 'w' : p.x >= r.x + r.w - d ? 'e' : ''
  const y = p.y <= r.y + d ? 'n' : p.y >= r.y + r.h - d ? 's' : ''
  return y + x
}
export function cropStyle(c: Rect) {
  return {
    left: (-100 * c.x) / c.w + '%',
    top: (-100 * c.y) / c.h + '%',
    width: 100 / c.w + '%',
    height: 100 / c.h + '%',
  }
}
