import { uncrop } from './crop.ts'
import { inkScale, intersects, pt, type Item, type Point, type Rect } from './model.ts'
export function strokePattern(a: Item) {
  const w = a.weight ?? 3
  return a.pattern === 'dashed'
    ? [4 * w, 2.5 * w].join(' ')
    : a.pattern === 'dotted'
      ? [0, 2.5 * w].join(' ')
      : undefined
}
// Use the same endpoints and arrow wings for drawing and marquee selection.
function linePoints(a: Item) {
  const start = pt(a.reverseX ? a.w : 0, a.reverseY ? a.h : 0)
  const end = pt(a.w - start.x, a.h - start.y)
  if (a.shape !== 'arrow') return { start, end }
  const angle = Math.atan2(end.y - start.y, end.x - start.x)
  const length = Math.min(Math.hypot(a.w, a.h) * 0.4, Math.max(9, (a.weight ?? 3) * 4))
  const wing = (angle: number) => pt(end.x - length * Math.cos(angle), end.y - length * Math.sin(angle))
  return { start, end, wings: [wing(angle - 0.52), wing(angle + 0.52)] }
}
export function shapePaths(a: Item) {
  if (a.shape === 'rectangle') return { d: 'M0 0 H' + a.w + ' V' + a.h + ' H0 Z', head: '' }
  const { start, end, wings } = linePoints(a)
  const coords = (p: Point) => p.x + ' ' + p.y
  return {
    d: 'M' + coords(start) + ' L' + coords(end),
    head: wings ? ' M' + coords(wings[0]) + ' L' + coords(end) + ' L' + coords(wings[1]) : '',
  }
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
  const radius = (a.weight ?? 3) / 2
  // Transform the marquee once, even for a long, resized pen stroke.
  left = (left - full.x) / scale
  top = (top - full.y) / scale
  right = (right - full.x) / scale
  bottom = (bottom - full.y) / scale
  if (a.kind === 'shape' && a.shape === 'rectangle') {
    const dx = Math.max(0, -right, left - full.w)
    const dy = Math.max(0, -bottom, top - full.h)
    if (dx * dx + dy * dy > radius * radius) return false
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
  const { start, end, wings } = linePoints(full)
  return hit(start, end) || !!wings?.some((wing) => hit(end, wing))
}
