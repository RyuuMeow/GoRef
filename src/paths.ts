import { lineRoute, labelWidth } from './routes.ts'
import { uncrop } from './crop.ts'
import { inkScale, strokeSize, intersects, type Item, type Point, type Rect } from './model.ts'
export function rectangleFill(a: Item) {
  return a.shape === 'rectangle' && a.fill && !a.fill.endsWith('00') ? a.fill : undefined
}
export function strokePattern(a: Item) {
  const w = strokeSize(a)
  return a.pattern === 'dashed'
    ? [4 * w, 2.5 * w].join(' ')
    : a.pattern === 'dotted'
      ? [0, 2.5 * w].join(' ')
      : undefined
}
export function shapePaths(a: Item) {
  if (a.shape === 'rectangle') return { d: 'M0 0 H' + a.w + ' V' + a.h + ' H0 Z', head: '' }
  const { d, head } = lineRoute(a)
  return { d, head }
}

// Both arguments are in board coordinates. Clip the marquee to the visible
// crop before testing the original path so a cut edge never becomes a stroke.
export function marqueeHits(a: Item, area: Rect) {
  if (a.kind !== 'shape' && a.kind !== 'ink') return intersects(a, area)
  let left = area.x,
    top = area.y,
    right = left + area.w,
    bottom = top + area.h
  if (a.crop) {
    left = Math.max(left, a.x)
    top = Math.max(top, a.y)
    right = Math.min(right, a.x + a.w)
    bottom = Math.min(bottom, a.y + a.h)
    if (left > right || top > bottom) return false
  }
  const full = uncrop(a)
  const scale = inkScale(a)
  const radius = strokeSize(a) / 2
  // Transform the marquee once, even for a long, resized pen stroke.
  left = (left - full.x) / scale
  top = (top - full.y) / scale
  right = (right - full.x) / scale
  bottom = (bottom - full.y) / scale
  if (a.kind === 'shape' && a.shape === 'rectangle') {
    const dx = Math.max(0, -right, left - full.w)
    const dy = Math.max(0, -bottom, top - full.h)
    if (dx * dx + dy * dy > radius * radius) return false
    if (rectangleFill(a)) return true
    return left <= radius || top <= radius || right >= full.w - radius || bottom >= full.h - radius
  }

  // Treat dashed and dotted paths as continuous strokes for selection.
  const hit = (p: Point, q: Point) => {
    if (
      Math.max(p.x, q.x) < left - radius ||
      Math.min(p.x, q.x) > right + radius ||
      Math.max(p.y, q.y) < top - radius ||
      Math.min(p.y, q.y) > bottom + radius
    )
      return false
    // Project onto the segment normal to reject the empty sides of a diagonal.
    const dx = q.x - p.x,
      dy = q.y - p.y
    const distance = Math.abs(dx * (top + bottom - 2 * p.y) - dy * (left + right - 2 * p.x))
    const span = Math.abs(dx) * (bottom - top) + Math.abs(dy) * (right - left)
    return distance <= span + 2 * radius * Math.hypot(dx, dy)
  }
  if (a.kind === 'ink') {
    const points = a.points ?? []
    if (
      right < -radius ||
      bottom < -radius ||
      left > full.w / scale + radius ||
      top > full.h / scale + radius
    )
      return false
    for (let i = 1; i < points.length; i++) if (hit(points[i - 1], points[i])) return true
    return false
  }
  const { points, end, wings, label } = lineRoute(full)
  if (full.lineLabel) {
    const s = full.strokeScale ?? 1
    const half = (labelWidth(full.lineLabel) * s) / 2
    if (
      left <= label.x + half &&
      right >= label.x - half &&
      top <= label.y + 14 * s &&
      bottom >= label.y - 14 * s
    )
      return true
  }
  return points.some((p, i) => i > 0 && hit(points[i - 1], p)) || wings.some((wing) => hit(end, wing))
}
