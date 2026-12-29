import { rebindConnections } from './connections.ts'
import { tr, localized } from './i18n.ts'
import { type Item, type Shape, type Point, item, rect, box, bounds, uid } from './model.ts'

export const groupPath = (a: Item) => (a.group ? [a.group, ...(a.subgroups ?? [])] : [])
export const under = (path: string[], root: string[]) => root.every((part, i) => part === path[i])
export const withGroup = (a: Item, path: string[]): Item => ({
  ...a,
  group: path[0],
  subgroups: path.length > 1 ? path.slice(1) : undefined,
})
export function regroup(list: Item[], ids: string[], to: string[], from?: string[]) {
  if (from && under(to, from)) return list
  const selected = new Set(ids)
  const next = list.map((a) =>
    selected.has(a.id) ? withGroup(a, from ? [...to, ...groupPath(a).slice(from.length - 1)] : to) : a,
  )
  return next.some((a) => groupPath(a).length > 96) ? list : next
}
export const shapes = localized(() => ({ rectangle: tr('Rectangle'), line: tr('Line'), arrow: tr('Arrow') }))
export function makeShape(
  kind: Shape,
  start: Point,
  end: Point,
  weight: number,
  color: string,
  snap: boolean,
) {
  let dx = end.x - start.x,
    dy = end.y - start.y
  if (snap) {
    if (kind === 'rectangle') {
      const size = Math.max(Math.abs(dx), Math.abs(dy))
      dx = (dx < 0 ? -1 : 1) * size
      dy = (dy < 0 ? -1 : 1) * size
    } else {
      const angle = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4)
      const len = Math.hypot(dx, dy)
      dx = Math.cos(angle) * len
      dy = Math.sin(angle) * len
    }
  }
  const r = box(start, { x: start.x + dx, y: start.y + dy })
  return item('shape', shapes[kind], rect(r.x, r.y, Math.max(0.01, r.w), Math.max(0.01, r.h)), {
    shape: kind,
    reverseX: dx < 0,
    reverseY: dy < 0,
    color,
    weight,
  })
}

// Position, extents and direction encode both endpoints in the project.
// Derive the handles each time so moving, scaling and reloading stay in sync.
export function shapeHandles(a: Item) {
  const { x, y, w, h } = a
  if (a.shape !== 'rectangle')
    return [
      { x: x + (a.reverseX ? w : 0), y: y + (a.reverseY ? h : 0) },
      { x: x + (a.reverseX ? 0 : w), y: y + (a.reverseY ? 0 : h) },
    ]
  return [
    { x, y },
    { x: x + w, y },
    { x, y: y + h },
    { x: x + w, y: y + h },
    { x: x + w / 2, y },
    { x: x + w / 2, y: y + h },
    { x, y: y + h / 2 },
    { x: x + w, y: y + h / 2 },
  ]
}
export function reshape(a: Item, index: number, delta: Point, snap: boolean): Item {
  const points = shapeHandles(a),
    p = points[index]
  const end = { x: p.x + delta.x, y: p.y + delta.y }
  if (index >= 4) {
    const vertical = index < 6
    const next = vertical
      ? {
          y: Math.min(end.y, points[index ^ 1].y),
          h: Math.max(0.01, Math.abs(end.y - points[index ^ 1].y)),
        }
      : {
          x: Math.min(end.x, points[index ^ 1].x),
          w: Math.max(0.01, Math.abs(end.x - points[index ^ 1].x)),
        }
    return { ...a, ...next }
  }
  const rect = a.shape === 'rectangle'
  const fixed = points[rect ? 3 - index : 1 - index]
  const { x, y, w, h, reverseX, reverseY } = makeShape(a.shape!, fixed, end, a.weight!, a.color!, snap)
  const reverse = !rect && index === 0
  return {
    ...a,
    x,
    y,
    w,
    h,
    reverseX: reverse ? !reverseX : reverseX,
    reverseY: reverse ? !reverseY : reverseY,
  }
}

// A flat asset list keeps copy/reference conversion and asset deduplication
// independent of the number of nested folders.
export function checkParents(list: Item[]) {
  const folders = new Map(list.filter((a) => a.kind === 'box').map((a) => [a.id, a]))
  const valid = new Set<string>()
  for (const a of list) {
    const seen = new Set<string>()
    let key = a.parent
    while (key !== undefined && !valid.has(key)) {
      if (!folders.has(key) || seen.has(key)) throw Error(tr('Invalid Box hierarchy'))
      seen.add(key)
      key = folders.get(key)!.parent
    }
    for (const id of seen) valid.add(id)
  }
}
export function subTree(list: Item[], roots: Set<string>) {
  const children = new Map<string, Item[]>()
  for (const a of list)
    if (a.parent !== undefined) {
      if (!children.has(a.parent)) children.set(a.parent, [])
      children.get(a.parent)!.push(a)
    }
  const ids = new Set(roots)
  for (const id of ids) for (const child of children.get(id) ?? []) ids.add(child.id)
  return list.filter((a) => ids.has(a.id))
}
export function copyTree(
  list: Item[],
  roots: Set<string>,
  offset: number,
  copied?: (from: Item, to: Item) => void,
) {
  const tree = subTree(list, roots)
  const ids = new Map(tree.map((a) => [a.id, uid()]))
  return tree.map((a) => {
    const root = roots.has(a.id)
    const copy = {
      ...a,
      id: ids.get(a.id)!,
      added: Date.now(),
      ...(root
        ? { x: a.x + offset, y: a.y + offset, locked: false, group: undefined, subgroups: undefined }
        : { parent: ids.get(a.parent!) }),
    }
    Object.assign(copy, rebindConnections(a, ids))
    copied?.(a, copy)
    return copy
  })
}
export function transfer(list: Item[], ids: Set<string>, dest?: string) {
  const from = list.filter((i) => ids.has(i.id) && !i.locked)
  if (!from.length) return list
  const moving = new Set(from.map((i) => i.id))
  if (
    dest !== undefined &&
    (!list.some((i) => i.id === dest && i.kind === 'box') || subTree(list, moving).some((i) => i.id === dest))
  )
    return list
  const others = list.filter((i) => !moving.has(i.id))
  const siblings = others.filter((a) => a.parent === dest)
  const b = bounds(siblings),
    f = bounds(from)
  // Keep the relative layout and avoid covering existing contents on drop.
  const x = siblings.length ? b.x + b.w + 24 : 0
  const y = siblings.length ? b.y : 0
  return [...others, ...from.map((a) => ({ ...a, x: x + a.x - f.x, y: y + a.y - f.y, parent: dest }))]
}
