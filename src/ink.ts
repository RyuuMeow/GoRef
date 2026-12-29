import { tr } from './i18n.ts'
import { item, pt, rect, strokeSize, type Item, type Point } from './model.ts'
import type { StrokePrefs } from './toolPrefs.ts'

// Smooth by distance travelled on screen, independent of input sample rate.
// Integrate each segment in both directions. Balance the two offsets by
// their arc lengths so straight lines and the two endpoints stay in place.
export function stabilize(path: Point[], amount: number, zoom: number) {
  if (amount <= 0 || path.length < 3) return path
  return smoothPath(path, (12 * (amount / 100) ** 1.5) / zoom)
}

export function smoothPath(path: Point[], radius: number) {
  const result = path.slice()
  const spans = new Float64Array(path.length)
  for (const step of [1, -1]) {
    let x = 0,
      y = 0,
      span = 0
    for (let i = step === 1 ? 1 : path.length - 2; i > 0 && i < path.length - 1; i += step) {
      const p = path[i],
        prev = path[i - step]
      const dx = prev.x - p.x,
        dy = prev.y - p.y
      const d = Math.hypot(dx, dy)
      const retained = Math.exp(-d / radius)
      const segment = radius * (1 - retained)
      const f = d ? segment / d : 0
      x = x * retained + dx * f
      y = y * retained + dy * f
      span = span * retained + segment
      if (step === 1) {
        result[i] = pt(x, y)
        spans[i] = span
      } else {
        const left = spans[i],
          total = left + span
        const offset = result[i]
        result[i] = total
          ? pt(p.x + (offset.x * span + x * left) / total, p.y + (offset.y * span + y * left) / total)
          : p
      }
    }
  }
  return result
}

// One gesture has a stable object ID and captures its brush settings at pen down.
// Only the final, stabilized local points are kept in the project.
export function beginStroke(first: Point, brush: StrokePrefs, amount: number, zoom: number, scale = 1) {
  const path = [first]
  const base = item('ink', tr('Freehand strokes'), rect(0, 0, 1, 1), {
    ...brush,
    ...(scale !== 1 && { strokeScale: scale }),
  })
  function append(p: Point) {
    const last = path[path.length - 1]
    if (p.x !== last.x || p.y !== last.y) path.push(p)
  }
  function draw(): Item {
    return inkWithPath(base, stabilize(path, amount, zoom))
  }
  return { append, draw }
}

// Keep the stroke id and style, even when the refined points have new bounds.
export function inkWithPath(base: Item, points: Point[]): Item {
  const first = points[0]
  let l = first.x,
    r = l,
    t = first.y,
    b = t
  for (const p of points) {
    l = Math.min(l, p.x)
    r = Math.max(r, p.x)
    t = Math.min(t, p.y)
    b = Math.max(b, p.y)
  }
  const size = strokeSize(base)
  const bounds = rect(l - size / 2, t - size / 2, r - l + size, b - t + size)
  const local = points.map((p) => pt(p.x - bounds.x, p.y - bounds.y))
  // Round caps on a zero-length segment make a tap a visible dot.
  if (local.length === 1) local.push(local[0])
  return { ...base, ...bounds, points: local }
}
