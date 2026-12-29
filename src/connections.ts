import { pt, type Anchor, type Item, type Point, type Rect, type Side } from './model.ts'

export const sides: Side[] = ['top', 'right', 'bottom', 'left']
export const outward = { top: pt(0, -1), right: pt(1, 0), bottom: pt(0, 1), left: pt(-1, 0) }
export const isLine = (a: Item) => a.kind === 'shape' && (a.shape === 'line' || a.shape === 'arrow')
export const connectable = (a: Item) => !isLine(a) && a.kind !== 'ink'
export function port(r: Rect, side: Side) {
  const n = outward[side]
  return pt(r.x + ((1 + n.x) * r.w) / 2, r.y + ((1 + n.y) * r.h) / 2)
}
export function validAnchor(a?: Anchor) {
  return a === undefined || (!!a && typeof a.id === 'string' && !!a.id && sides.includes(a.side))
}
export function rebindConnections(a: Item, ids: Map<string, string>) {
  const remap = (anchor: Anchor) => {
    const id = ids.get(anchor.id)
    return id ? { id, side: anchor.side } : undefined
  }
  return {
    ...(a.startAnchor && { startAnchor: remap(a.startAnchor) }),
    ...(a.endAnchor && { endAnchor: remap(a.endAnchor) }),
  }
}
export function ends(a: Item) {
  return [
    pt(a.x + (a.reverseX ? a.w : 0), a.y + (a.reverseY ? a.h : 0)),
    pt(a.x + (a.reverseX ? 0 : a.w), a.y + (a.reverseY ? 0 : a.h)),
  ]
}
// Resolve in one pass per board revision. Only the line owns the links, so
// any number of lines can share a port, with no back references or recursion.
export function resolveConnections(items: Item[]) {
  if (!items.some((a) => a.startAnchor || a.endAnchor)) return items
  const byId = new Map(items.map((a) => [a.id, a]))
  let changed = false
  const result = items.map((a) => {
    if (!isLine(a) || (!a.startAnchor && !a.endAnchor)) return a
    const points = ends(a)
    function resolve(anchor: Anchor | undefined, i: number) {
      if (!anchor) return
      const target = byId.get(anchor.id)
      if (!target || !connectable(target) || target.parent !== a.parent) return
      points[i] = port(target, anchor.side)
      return anchor
    }
    const startAnchor = resolve(a.startAnchor, 0),
      endAnchor = resolve(a.endAnchor, 1)
    const [p, q] = points
    const x = Math.min(p.x, q.x),
      y = Math.min(p.y, q.y)
    const w = Math.max(0.01, Math.abs(q.x - p.x)),
      h = Math.max(0.01, Math.abs(q.y - p.y))
    const reverseX = q.x < p.x,
      reverseY = q.y < p.y
    if (
      startAnchor === a.startAnchor &&
      endAnchor === a.endAnchor &&
      x === a.x &&
      y === a.y &&
      w === a.w &&
      h === a.h &&
      reverseX === !!a.reverseX &&
      reverseY === !!a.reverseY
    )
      return a
    changed = true
    return { ...a, x, y, w, h, reverseX, reverseY, startAnchor, endAnchor }
  })
  return changed ? result : items
}

export type Nearby = { target: Item; side: Side; point: Point; snap: boolean }
export function nearestPort(
  items: Item[],
  p: Point,
  z: number,
  exclude?: string,
  parent?: { id?: string },
  stickyOnly = false,
): Nearby | undefined {
  const radius = (stickyOnly ? 34 : 20) / z
  let best: Nearby | undefined,
    distance = Infinity
  for (let i = items.length - 1; i >= 0; i--) {
    const a = items[i]
    if (
      a.id === exclude ||
      (parent && a.parent !== parent.id) ||
      !connectable(a) ||
      (stickyOnly && (!a.paper || a.locked))
    )
      continue
    if (p.x < a.x - radius || p.y < a.y - radius || p.x > a.x + a.w + radius || p.y > a.y + a.h + radius)
      continue
    for (const side of sides) {
      const point = port(a, side)
      const d = Math.hypot(p.x - point.x, p.y - point.y)
      if (d >= distance) continue
      if (stickyOnly) {
        const n = outward[side]
        const normal = (p.x - point.x) * n.x + (p.y - point.y) * n.y
        if (
          normal < -Math.min(25 / z, (n.x ? a.w : a.h) * 0.35) ||
          Math.abs((p.y - point.y) * n.x - (p.x - point.x) * n.y) > (n.x ? a.h : a.w) / 2 + 12 / z
        )
          continue
      }
      best = { target: a, side, point, snap: d * z <= 16 }
      distance = d
    }
  }
  return best
}
export const anchorFor = (p?: Nearby): Anchor | undefined =>
  p?.snap ? { id: p.target.id, side: p.side } : undefined
export const shift = (p: Point, n: Point, d: number) => pt(p.x + n.x * d, p.y + n.y * d)
export function branchOffset(items: Item[], anchor: Anchor) {
  const n = outward[anchor.side]
  let before = 0,
    after = 0
  for (const a of items) {
    for (const [i, ref] of [a.startAnchor, a.endAnchor].entries()) {
      if (ref?.id !== anchor.id || ref.side !== anchor.side) continue
      const [p, q] = ends(a)
      const d = (n.x ? q.y - p.y : q.x - p.x) * (i === 0 ? 1 : -1)
      if (d <= 0) before++
      else after++
    }
  }
  return !before && !after ? 0 : before <= after ? -1 : 1
}
