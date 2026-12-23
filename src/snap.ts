import { bounds, clamp, pt, rect, type Item, type Point, type Rect } from './model.ts'
import { reshape, shapeHandles } from './objects.ts'

type Edge = 0 | 1
type Sides = Partial<Record<Axis, Edge>>

export type Guide = { axis: 'x' | 'y'; value: number; from: number; to: number; gap?: number }
type Candidate = { offset: number; target: Rect; value: number; distance: number }

// One set of candidates for the entire gesture, in board coordinates.
export function snapGroup(items: Item[], ids: string[], labels?: ReadonlyMap<string, Rect>) {
  const frameOf = (a: Item) => labels?.get(a.id) ?? a
  const selected = new Set(ids)
  const moving = items.filter((a) => selected.has(a.id) && !a.locked)
  if (!moving.length) return
  return {
    ids: new Set(moving.map((a) => a.id)),
    frame: bounds(moving.map(frameOf)),
    others: items.filter((a) => !selected.has(a.id)).map(frameOf),
    boxes: items.filter((a) => a.kind === 'box' && !a.locked && !selected.has(a.id)).reverse(),
  }
}

function closest(frame: Rect, others: Rect[], axis: Axis, tolerance: number, edge?: Edge) {
  // A resize can move only one edge per axis. The midpoint moves half as far.
  const matches =
    edge === undefined
      ? pairs
      : [
          [edge, 0],
          [edge, 1],
          [edge, 0.5],
          [0.5, 0.5],
        ]
  const side = axis === 'x' ? 'w' : 'h'
  const cross = axis === 'x' ? 'y' : 'x'
  const span = axis === 'x' ? 'h' : 'w'
  let best: Candidate | undefined
  for (const other of others) {
    const distance = Math.max(
      0,
      frame[cross] - other[cross] - other[span],
      other[cross] - frame[cross] - frame[span],
    )
    for (const [a, b] of matches) {
      const value = other[axis] + other[side] * b
      let offset = value - (frame[axis] + frame[side] * a)
      if (edge !== undefined && a === 0.5) offset *= 2
      if (Math.abs(offset) > tolerance) continue
      if (offset === 0 && distance === 0) return { offset, target: other, value, distance }
      if (
        !best ||
        Math.abs(offset) < Math.abs(best.offset) ||
        (Math.abs(offset) === Math.abs(best.offset) && distance < best.distance)
      )
        best = { offset, target: other, value, distance }
    }
  }
  return best
}
const pairs = [
  [0, 0],
  [1, 1],
  [0.5, 0.5],
  [0, 1],
  [1, 0],
]
type Axis = 'x' | 'y'
type Snap = { offset: number; guides: (final: Rect) => Guide[] }

// Only consider consecutive neighbours in the same row or column. Two linear
// scans avoid comparing all pairs on every pointer event.
function equalGaps(
  frame: Rect,
  others: Rect[],
  axis: Axis,
  tolerance: number,
  edge?: Edge,
): Snap | undefined {
  const size = axis === 'x' ? 'w' : 'h',
    cross = axis === 'x' ? 'y' : 'x',
    span = axis === 'x' ? 'h' : 'w'
  const end = (r: Rect) => r[axis] + r[size]
  const overlaps = (a: Rect, b: Rect) => a[cross] + a[span] > b[cross] && b[cross] + b[span] > a[cross]
  function neighbour(r: Rect, before: boolean) {
    let best: Rect | undefined
    for (const b of others) {
      if (b === r || !overlaps(frame, b) || !overlaps(r, b)) continue
      if (
        before
          ? end(b) <= r[axis] && (!best || end(b) > end(best))
          : b[axis] >= end(r) && (!best || b[axis] < best[axis])
      )
        best = b
    }
    return best
  }
  const left = neighbour(frame, true),
    right = neighbour(frame, false)
  let best: Snap | undefined
  function tryGap(offset: number, a: Rect, b: Rect, c: Rect) {
    if (Math.abs(offset) > tolerance || (best && Math.abs(offset) >= Math.abs(best.offset))) return
    const first = (r: Rect) => r[axis] + (r === frame && edge !== 1 ? offset : 0)
    const last = (r: Rect) => end(r) + (r === frame && edge !== 0 ? offset : 0)
    const gap = first(b) - last(a)
    if (gap < 1e-6) return
    const guides = (final: Rect): Guide[] => {
      const trio = [a, b, c].map((r) => (r === frame ? final : r))
      const low = Math.max(...trio.map((r) => r[cross]))
      const high = Math.min(...trio.map((r) => r[cross] + r[span]))
      if (high <= low) return []
      return trio.slice(0, 2).map((r) => ({
        axis: cross,
        value: (low + high) / 2,
        from: end(r),
        to: end(r) + gap,
        gap,
      }))
    }
    if (overlaps(a, c)) best = { offset, guides }
  }
  if (left && right) {
    // Translating closes one gap while opening the other. Resizing changes just one.
    const difference = right[axis] - end(frame) - (frame[axis] - end(left))
    tryGap(edge === undefined ? difference / 2 : difference, left, frame, right)
  }
  if (left && edge !== 1) {
    const first = neighbour(left, true)
    if (first) tryGap(end(left) + left[axis] - end(first) - frame[axis], first, left, frame)
  }
  if (right && edge !== 0) {
    const last = neighbour(right, false)
    if (last) tryGap(right[axis] - end(frame) - (last[axis] - end(right)), frame, right, last)
  }
  return best
}

function objectSnap(
  frame: Rect,
  others: Rect[],
  axis: Axis,
  tolerance: number,
  edge?: Edge,
): Snap | undefined {
  if (!others.length) return
  const align = closest(frame, others, axis, tolerance, edge)
  const gap = others.length > 1 ? equalGaps(frame, others, axis, tolerance, edge) : undefined
  if (gap && (!align || Math.abs(gap.offset) <= Math.abs(align.offset) + 1e-8)) return gap
  if (!align) return
  const cross = axis === 'x' ? 'y' : 'x',
    span = axis === 'x' ? 'h' : 'w'
  return {
    offset: align.offset,
    guides: (final) => [
      {
        axis,
        value: align.value,
        from: Math.min(final[cross], align.target[cross]),
        to: Math.max(final[cross] + final[span], align.target[cross] + align.target[span]),
      },
    ],
  }
}
const gridOffset = (v: number, step: number) => (step > 0 ? Math.round(v / step) * step - v : 0)
export function snapMove(start: Rect, delta: Point, others: Rect[], zoom: number, step: number) {
  const frame = { ...start, x: start.x + delta.x, y: start.y + delta.y }
  const tolerance = 6 / zoom
  // Alignment only needs overlap on one axis (plus tolerance). Equal gaps
  // require overlap on the other axis. Keep both strips, even off screen.
  const candidates =
    others.length < 128
      ? others
      : others.filter(
          (r) =>
            (r.x - (frame.x + frame.w) <= tolerance && frame.x - (r.x + r.w) <= tolerance) ||
            (r.y - (frame.y + frame.h) <= tolerance && frame.y - (r.y + r.h) <= tolerance),
        )
  const x = objectSnap(frame, candidates, 'x', tolerance)
  const y = objectSnap(frame, candidates, 'y', tolerance)
  const dx = x?.offset ?? gridOffset(frame.x, step)
  const dy = y?.offset ?? gridOffset(frame.y, step)
  const final = { ...frame, x: frame.x + dx, y: frame.y + dy }
  const guides = [...(x?.guides(final) ?? []), ...(y?.guides(final) ?? [])]
  return { delta: pt(delta.x + dx, delta.y + dy), guides }
}

// For a proportional resize there is only one degree of freedom. Compare
// corrections in scale space to avoid a tiny change on the short side
// pulling the long side across the canvas.
function snapEdges(
  frame: Rect,
  sides: Sides,
  others: Rect[],
  zoom: number,
  step: number,
  uniform?: { min: number; max: number },
) {
  function match(axis: Axis, length: number) {
    const edge = sides[axis]
    if (edge === undefined || length <= 0) return
    const tolerance = (6 / zoom) * (uniform ? length / Math.max(frame.w, frame.h) : 1)
    const hit = objectSnap(frame, others, axis, tolerance, edge)
    if (!hit && !step) return
    const offset = hit?.offset ?? gridOffset(frame[axis] + edge * length, step)
    const size = length + (edge ? offset : -offset)
    if (size < -1e-9) return
    const factor = Math.max(size, 0.01) / length
    if (uniform && (factor < uniform.min || factor > uniform.max)) return
    return { factor, hit }
  }
  const x = match('x', frame.w),
    y = match('y', frame.h)
  let sx = x?.factor ?? 1,
    sy = y?.factor ?? 1
  if (uniform) {
    // Object alignment beats grid rounding, then the closest valid scale wins.
    const choices = [x, y].filter((c) => c !== undefined)
    choices.sort(
      (a, b) => Number(!!b.hit) - Number(!!a.hit) || Math.abs(a.factor - 1) - Math.abs(b.factor - 1),
    )
    const factor = choices[0]?.factor ?? 1
    sx = sides.x === undefined ? 1 : factor
    sy = sides.y === undefined ? 1 : factor
  }
  const final = rect(
    frame.x + (sides.x === 0 ? frame.w * (1 - sx) : 0),
    frame.y + (sides.y === 0 ? frame.h * (1 - sy) : 0),
    frame.w * sx,
    frame.h * sy,
  )
  const guides: Guide[] = []
  if (x?.hit && Math.abs(x.factor - sx) < 1e-9) guides.push(...x.hit.guides(final))
  if (y?.hit && Math.abs(y.factor - sy) < 1e-9) guides.push(...y.hit.guides(final))
  return { final, guides, factor: sx }
}

export function snapResize(
  start: Rect,
  corner: number,
  delta: Point,
  others: Rect[],
  zoom: number,
  step: number,
) {
  const x = corner % 2 === 0 ? 0 : 1,
    y = corner < 2 ? 0 : 1
  const anchor = pt(start.x + (1 - x) * start.w, start.y + (1 - y) * start.h)
  const min = Math.max(0.005, 12 / (zoom * Math.max(start.w, start.h)))
  const scale = clamp(
    1 +
      ((x ? delta.x : -delta.x) * start.w + (y ? delta.y : -delta.y) * start.h) /
        (start.w ** 2 + start.h ** 2),
    min,
    100,
  )
  const frame = rect(
    anchor.x - (1 - x) * start.w * scale,
    anchor.y - (1 - y) * start.h * scale,
    start.w * scale,
    start.h * scale,
  )
  const snap = snapEdges(frame, { x, y }, others, zoom, step, { min: min / scale, max: 100 / scale })
  return { anchor, scale: scale * snap.factor, guides: snap.guides }
}

export function snapReshape(
  a: Item,
  index: number,
  delta: Point,
  shift: boolean,
  others: Rect[],
  zoom: number,
  step: number,
) {
  const next = reshape(a, index, delta, shift)
  const handles = shapeHandles(a)
  const fixed = handles[index >= 4 ? index ^ 1 : a.shape === 'rectangle' ? 3 - index : 1 - index]
  const p = handles[index]
  const sides: Sides = {}
  if (index < 4 || index >= 6) sides.x = p.x + delta.x < fixed.x ? 0 : 1
  if (index < 6) sides.y = p.y + delta.y < fixed.y ? 0 : 1
  const constrained = shift && index < 4
  if (constrained && next.w <= 0.01) delete sides.x
  if (constrained && next.h <= 0.01) delete sides.y
  const { final, guides } = snapEdges(
    next,
    sides,
    others,
    zoom,
    step,
    constrained ? { min: 0.01 / Math.max(next.w, next.h), max: Infinity } : undefined,
  )
  return { item: { ...next, ...final }, guides }
}
