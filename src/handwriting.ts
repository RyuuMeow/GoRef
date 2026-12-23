import { inkWithPath, smoothPath } from './ink.ts'
import { clamp, pt, type Item } from './model.ts'

type Glyph = { strokes: Item[]; right: number; top: number; bottom: number }
type Row = { center: number; height: number; strokes: Item[] }

// Use tall strokes to locate lines before assigning accents, dots and crossbars.
// Work in the local coordinates of one Box at a time.
function rows(strokes: Item[]) {
  const lines: Row[] = []
  for (const a of strokes.sort((a, b) => b.h - a.h)) {
    const center = a.y + a.h / 2
    let closest: Row | undefined
    let distance = Infinity
    for (const row of lines) {
      const dy = Math.abs(center - row.center)
      if (dy < distance && dy < row.height * 0.64) {
        closest = row
        distance = dy
      }
    }
    if (closest) closest.strokes.push(a)
    else lines.push({ center, height: a.h, strokes: [a] })
  }
  return lines
}

function median(values: number[]) {
  values.sort((a, b) => a - b)
  const m = Math.floor(values.length / 2)
  return (values[m] + values[values.length - 1 - m]) / 2
}

// Smooth by distance, preserving corners and endpoints. Ease nearly straight
// stems and crossbars towards their axis without straightening curved letters.
function refineStroke(a: Item, height: number, baseline: number, shift: number, scale: number) {
  const path = a.points!
  const first = path[0],
    last = path[path.length - 1]
  const dx = last.x - first.x,
    dy = last.y - first.y
  const length = Math.hypot(dx, dy)
  const radius = Math.min(height * 0.055, Math.max(a.w, a.h) * 0.09)
  const smoothed = smoothPath(path, radius)
  const straight =
    length > height * 0.2 &&
    path.every((p) => Math.abs((p.x - first.x) * dy - (p.y - first.y) * dx) <= length * length * 0.065)
  const vertical = straight && Math.abs(dx) < length * 0.13
  const horizontal = straight && Math.abs(dy) < length * 0.13
  let moved = false
  const points = path.map((p, i) => {
    const q = smoothed[i]
    const x = p.x + (q.x - p.x) * 0.65
    const y = p.y + (q.y - p.y) * 0.65
    const sx = vertical ? x + ((first.x + last.x) / 2 - x) * 0.48 : x
    const sy = horizontal ? y + ((first.y + last.y) / 2 - y) * 0.48 : y
    const aligned = sy + shift + (sy + a.y - baseline) * (scale - 1)
    if (Math.abs(sx - p.x) + Math.abs(aligned - p.y) > height * 0.0001) moved = true
    return pt(a.x + sx, a.y + aligned)
  })
  return moved ? inkWithPath(a, points) : a
}

function align(group: Glyph[], height: number, updates: Map<string, Item>) {
  // Never align the strokes inside a character independently. Keep short
  // punctuation, ascenders and descenders out of dissimilar height groups.
  const bodies = group.filter((g) => g.bottom - g.top > height * 0.4)
  for (const glyph of group) {
    const h = glyph.bottom - glyph.top
    const peers = bodies.filter(
      (g) =>
        Math.abs(g.bottom - glyph.bottom) < height * 0.24 &&
        Math.min(h, g.bottom - g.top) >= Math.max(h, g.bottom - g.top) * 0.74,
    )
    let shift = 0,
      scale = 1
    if (peers.length > 1 && bodies.includes(glyph)) {
      const baseline = median(peers.map((g) => g.bottom))
      const target = median(peers.map((g) => g.bottom - g.top))
      shift = clamp((baseline - glyph.bottom) * 0.75, -height * 0.12, height * 0.12)
      scale = clamp(1 + (target / h - 1) * 0.6, 0.91, 1.09)
    }
    for (const stroke of glyph.strokes) {
      const next = refineStroke(stroke, height, glyph.bottom, shift, scale)
      if (stroke !== next) updates.set(stroke.id, next)
    }
  }
}

// Only the fresh ink from this pause is eligible. Keep separate paths, styles,
// ownership and z order so every stroke remains editable and erasable.
export function refineHandwriting(items: Item[], ids: ReadonlySet<string>) {
  const boxes = new Map<string | undefined, Item[]>()
  for (const a of items) {
    if (!ids.has(a.id) || a.kind !== 'ink' || a.locked || !a.points?.length || !a.weight) continue
    const strokes = boxes.get(a.parent) ?? []
    strokes.push(a)
    boxes.set(a.parent, strokes)
  }
  const updates = new Map<string, Item>()
  for (const strokes of boxes.values()) {
    for (const { height, strokes: line } of rows(strokes)) {
      let group: Glyph[] = []
      for (const a of line.sort((a, b) => a.x - b.x)) {
        const prev = group.at(-1)
        if (prev && a.x - prev.right < height * 0.055) {
          prev.right = Math.max(prev.right, a.x + a.w)
          prev.top = Math.min(prev.top, a.y)
          prev.bottom = Math.max(prev.bottom, a.y + a.h)
          prev.strokes.push(a)
        } else {
          if (prev && a.x - prev.right > height * 1.8) {
            align(group, height, updates)
            group = []
          }
          group.push({ strokes: [a], right: a.x + a.w, top: a.y, bottom: a.y + a.h })
        }
      }
      align(group, height, updates)
    }
  }
  return updates.size ? items.map((a) => updates.get(a.id) ?? a) : items
}
