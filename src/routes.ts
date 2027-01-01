import { outward, shift } from './connections.ts'
import { pt, rect, inkScale, strokeSize, type Item, type Rect, type Point } from './model.ts'

const length = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y)
const halfway = (a: Point, b: Point) => pt((a.x + b.x) / 2, (a.y + b.y) / 2)
const xy = (p: Point) => p.x + ' ' + p.y
const opposite = (n: Point) => pt(-n.x, -n.y)
function elbow(a: Point, b: Point, u: Point, v: Point, reach: number) {
  // Leave both ports in their outward direction. Facing ports share one
  // middle leg, parallel ports turn outside their common edge.
  const horizontal = !!u.x
  const corner = (p: Point, q: Point) => (horizontal ? pt(q.x, p.y) : pt(p.x, q.y))
  const facing = (p: Point, q: Point, n: Point) => (q.x - p.x) * n.x + (q.y - p.y) * n.y > 0
  const first = shift(a, u, reach),
    last = shift(b, v, reach)
  if (horizontal !== !!v.x) {
    const k = corner(a, b)
    if (facing(a, k, u) && facing(b, k, v)) return [a, k, b]
    return [a, first, corner(last, first), last, b]
  }
  if (u.x === v.x && u.y === v.y) {
    const far = facing(first, last, u) ? last : first
    return [a, corner(a, far), corner(b, far), b]
  }
  const m = halfway(a, b)
  if (facing(a, b, u)) return [a, corner(a, m), corner(b, m), b]
  return [a, first, corner(m, first), corner(m, last), last, b]
}

function elbowLabel(points: Point[], scale: number) {
  let score = -Infinity
  let label = points[0]
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1],
      b = points[i]
    const rank =
      Math.min(114, length(a, b) / scale) - Math.abs(i - points.length / 2) * 32 + (a.y === b.y ? 12 : 0)
    if (rank > score) {
      label = halfway(a, b)
      score = rank
    }
  }
  return label
}

// Geometry is local to the unscaled line. The path, arrowhead, caption,
// clipboard and hit tests use the same route even when endpoints reverse.
export function lineRoute(a: Item) {
  const scale = a.strokeScale ?? 1
  const start = pt(a.reverseX ? a.w : 0, a.reverseY ? a.h : 0)
  const end = pt(a.w - start.x, a.h - start.y)
  const axis = a.w >= a.h ? pt(Math.sign(end.x - start.x), 0) : pt(0, Math.sign(end.y - start.y))
  const u = a.startAnchor ? outward[a.startAnchor.side] : axis
  const v = a.endAnchor ? outward[a.endAnchor.side] : opposite(axis)
  const span = length(start, end)
  let points = [start, end],
    label = halfway(start, end),
    tangent = start
  let d = 'M' + xy(start) + ' L' + xy(end)
  if (a.routing === 'curve') {
    const reach = Math.min(220 * scale, Math.max(18 * scale, span * 0.45))
    const p = shift(start, u, reach),
      q = shift(end, v, reach)
    // Freehand horizontal and vertical curves should still look curved.
    if (!a.startAnchor && !a.endAnchor && Math.min(a.w, a.h) < span * 0.25) {
      if (axis.x) p.y = q.y = -reach * 0.6
      else p.x = q.x = reach * 0.6
    }
    tangent = q
    d = 'M' + xy(start) + ' C' + xy(p) + ' ' + xy(q) + ' ' + xy(end)
    const sample = (t: number) => {
      const r = 1 - t
      const at = (k: 'x' | 'y') =>
        r ** 3 * start[k] + 3 * r * r * t * p[k] + 3 * r * t * t * q[k] + t ** 3 * end[k]
      return pt(at('x'), at('y'))
    }
    label = sample(0.5)
    points = Array.from({ length: 33 }, (_, i) => sample(i / 32))
  } else if (a.routing === 'elbow') {
    points = elbow(start, end, u, v, Math.min(52 * scale, Math.max(16 * scale, span * 0.18))).filter(
      (p, i, ps) => !i || length(p, ps[i - 1]) > 0.0001,
    )
    tangent = points.at(-2) ?? start
    label = elbowLabel(points, scale)
    d = 'M' + points.map(xy).join(' L')
  }
  const angle = Math.atan2(end.y - tangent.y, end.x - tangent.x)
  const size = Math.min(span * 0.4, Math.max(9, (a.weight ?? 3) * 4) * scale)
  const wing = (r: number) => pt(end.x - size * Math.cos(r), end.y - size * Math.sin(r))
  const wings = a.shape === 'arrow' ? [wing(angle - 0.52), wing(angle + 0.52)] : []
  return {
    d,
    points,
    label,
    wings,
    end,
    head: wings.length ? ' M' + xy(wings[0]) + ' L' + xy(end) + ' L' + xy(wings[1]) : '',
  }
}
export function labelWidth(label: string) {
  return Math.min(
    340,
    Math.max(40, 18 + Array.from(label).reduce((w, c) => w + (/[^\x00-\xff]/.test(c) ? 15 : 9), 0)),
  )
}
export function routeBounds(a: Item) {
  if ((!a.lineLabel && (!a.routing || a.routing === 'straight')) || a.crop) return a
  const { points, label } = lineRoute(a)
  let left = 0,
    top = 0,
    right = a.w,
    bottom = a.h
  for (const p of points) {
    left = Math.min(left, p.x)
    top = Math.min(top, p.y)
    right = Math.max(right, p.x)
    bottom = Math.max(bottom, p.y)
  }
  if (a.lineLabel) {
    const scale = a.strokeScale ?? 1
    const half = (labelWidth(a.lineLabel) * scale) / 2
    left = Math.min(left, label.x - half)
    top = Math.min(top, label.y - 14 * scale)
    right = Math.max(right, label.x + half)
    bottom = Math.max(bottom, label.y + 14 * scale)
  }
  return { x: a.x + left, y: a.y + top, w: right - left, h: bottom - top }
}

// A horizontal or vertical line can have a stored extent of 0.01 units.
// Include its stroke and both arrow wings when framing a selection.
export function paintedBounds(a: Item): Rect {
  const r = routeBounds(a)
  if (a.crop || (a.kind !== 'shape' && a.kind !== 'ink')) return r
  const pen = strokeSize(a) * inkScale(a)
  const margin = pen / 2 + (a.shape === 'arrow' ? Math.max(9 * (a.strokeScale ?? 1), 4 * pen) : 0)
  return rect(r.x - margin, r.y - margin, r.w + 2 * margin, r.h + 2 * margin)
}
