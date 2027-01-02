import { arrange, bounds, pt, rect, type Item, type Layout, type Point, type Rect } from './model.ts'

// Expanded canvases use the same world units as the board. Only their origin
// changes. Freeze the initial bounds until collapse so repositioning a child
// never recenters its siblings or changes the drop zone mid-gesture.
export type Expanded = Map<string, Rect>
export function expandedBoxes(items: Item[]) {
  const open: Expanded = new Map()
  for (const a of items) {
    const b = a.expandedBounds
    if (a.kind === 'box' && b && [b.x, b.y, b.w, b.h].every(Number.isFinite) && b.w >= 0 && b.h >= 0)
      open.set(a.id, b)
  }
  return open
}
// Fit the current Box layout, including temporary changes made while locked.
export function visibleItems(items: Item[], scope?: string, open = expandedBoxes(items)) {
  const roots = items.filter((a) => a.parent === scope)
  if (!open.size) return roots.filter((a) => !a.hidden)
  const contents = new Map<string, Item[]>()
  for (const a of items) {
    if (!a.parent || !open.has(a.parent)) continue
    if (!contents.has(a.parent)) contents.set(a.parent, [])
    contents.get(a.parent)!.push(a)
  }
  return inlineBoxes(roots, contents, open, scope).level
}
type Panel = { box: Item; area: Rect; origin: Point; depth: number }
export type Drop = { ids: Set<string>; parent?: string }

export function inlineBoxes(
  roots: Item[],
  contents: Map<string, Item[]>,
  expanded: Expanded,
  scope?: string,
) {
  const all = expanded.size ? [...roots] : roots
  const panels = new Map<string, Panel>()
  const originals = new Map<string, Item>()
  const pad = 32
  // Append children in parent-first order, even for old files with a different
  // storage order. Hidden subtrees are not projected.
  if (expanded.size)
    for (const box of all) {
      if (box.kind !== 'box' || box.hidden) continue
      const base = expanded.get(box.id)
      if (!base || panels.has(box.id)) continue
      const children = contents.get(box.id) ?? []
      const x = box.x,
        y = box.y + box.h + 12
      const origin = pt(x + pad - base.x, y + pad - base.y)
      let area = rect(x, y, Math.max(box.w, 320, base.w + pad * 2), Math.max(190, base.h + pad * 2))
      const visible = children.filter((a) => !a.hidden)
      if (visible.length) {
        const b = bounds(visible)
        area = bounds([area, rect(origin.x + b.x - pad, origin.y + b.y - pad, b.w + pad * 2, b.h + pad * 2)])
      }
      panels.set(box.id, {
        box,
        origin,
        area,
        depth: panels.size + 1,
      })
      for (const a of children) {
        originals.set(a.id, a)
        all.push({ ...a, x: a.x + origin.x, y: a.y + origin.y })
      }
    }
  const level = all.some((a) => a.hidden) ? all.filter((a) => !a.hidden) : all
  const projected = panels.size ? new Map(all.map((a) => [a.id, a])) : undefined
  // Canvas edits omit hidden layers. Preserve their slots even when a visible
  // sibling is removed, and append newly drawn items above the existing stack.
  function withHidden(edited: Item[]) {
    if (level === all) return edited
    if (edited === level) return all
    const remaining = new Set(edited.map((a) => a.id))
    const result: Item[] = []
    let index = 0
    for (const a of all) {
      if (a.hidden) result.push(a)
      else if (remaining.has(a.id)) result.push(edited[index++])
    }
    while (index < edited.length) result.push(edited[index++])
    return result
  }
  const stack = [...panels.values()].reverse()
  function within(parent: string | undefined, ids: Set<string>) {
    while (parent && panels.has(parent)) {
      if (ids.has(parent)) return true
      parent = panels.get(parent)!.box.parent
    }
    return false
  }
  function rootsOnly(ids: Set<string>) {
    if (!panels.size) return ids
    return new Set([...ids].filter((id) => !within(projected!.get(id)?.parent, ids)))
  }
  function layout(list: Item[], mode: Layout, gap: number, cols: number) {
    if (!panels.size) {
      const changes = arrange(list, mode, gap, cols)
      return { changes, frames: changes }
    }

    // Include the entire visible subtree in the space reserved for an open
    // folder. A nested panel can extend beyond its parent's frozen bounds.
    const occupied = new Map<string, Rect>()
    if (mode !== 'equalW' && mode !== 'equalH') {
      for (const { box, area } of stack) {
        const frame = bounds([box, area, occupied.get(box.id) ?? area])
        occupied.set(box.id, frame)
        if (box.parent && panels.has(box.parent)) {
          const prior = occupied.get(box.parent)
          occupied.set(box.parent, prior ? bounds([prior, frame]) : frame)
        }
      }
    }
    // An ancestor carries its descendants. A selection inside a Box is
    // arranged in its own canvas, never across the boundary of another Box.
    const ids = rootsOnly(new Set(list.map((a) => a.id)))
    const groups = new Map<string | undefined, Item[]>()
    for (const a of list) {
      if (!ids.has(a.id) || a.locked) continue
      const group = groups.get(a.parent) ?? []
      const frame = occupied.get(a.id)
      group.push(frame ? { ...a, ...frame } : a)
      groups.set(a.parent, group)
    }
    const changes: Item[] = []
    const frames: Item[] = []
    for (const group of groups.values()) {
      for (const next of arrange(group, mode, gap, cols)) {
        const frame = occupied.get(next.id)
        const a = projected!.get(next.id)!
        frames.push(next)
        // Only commit the translation of the header. The panel and children
        // follow it automatically and keep their original local coordinates.
        changes.push(frame ? { ...a, x: a.x + (next.x - frame.x), y: a.y + (next.y - frame.y) } : next)
      }
    }
    return { changes, frames }
  }
  function at(p: Point, exclude?: Set<string>) {
    for (const { box, area } of stack) {
      if (box.locked || (exclude && within(box.id, exclude))) continue
      if (p.x >= area.x && p.x <= area.x + area.w && p.y >= area.y && p.y <= area.y + area.h) return box.id
    }
    return scope
  }
  function local(a: Item): Item {
    const origin = a.parent ? panels.get(a.parent)?.origin : undefined
    if (!origin) return a
    if (projected?.get(a.id) === a) return originals.get(a.id)!
    return { ...a, x: a.x - origin.x, y: a.y - origin.y }
  }
  // Commit only the visible portion. Original local coordinates of descendants
  // stay intact when their container moves, including locked children.
  function write(board: Item[], edited: Item[], drop?: Drop, placement?: Point) {
    if (level !== all && !edited.some((a) => a.hidden)) edited = withHidden(edited)
    if (!panels.size)
      return [
        ...board.filter((a) => a.parent !== scope),
        ...edited.map((a) => (a.parent === scope ? a : { ...a, parent: scope })),
      ]
    const peers = board.filter((a) => a.parent !== scope && !originals.has(a.id))
    const dest = placement && at(placement)
    for (const a of edited) {
      const prior = projected?.get(a.id)
      if (drop && within(a.parent, drop.ids)) {
        peers.push(originals.get(a.id) ?? a)
        continue
      }
      const parent = drop?.ids.has(a.id)
        ? drop.parent
        : prior
          ? prior.parent
          : placement
            ? dest
            : at(pt(a.x + a.w / 2, a.y + a.h / 2))
      // Explicitly remove the parent when dragging back to the main canvas.
      peers.push(local(a.parent === parent ? a : { ...a, parent }))
    }
    return peers
  }
  // The transient drag model carries only directly manipulated objects. The
  // display also follows all ancestor translations, without saving them twice.
  function preview(temp: Item[] | null) {
    if (!temp || !panels.size) return { items: temp ?? level, frames: panels }
    // Moving a document inside a panel leaves every panel origin unchanged.
    if (!temp.some((a) => a.kind === 'box' && panels.has(a.id) && a !== projected!.get(a.id)))
      return { items: temp, frames: panels }
    const moved = new Map<string, Point>()
    const frames = new Map(panels)
    const byId = new Map(temp.map((a) => [a.id, a]))
    for (const [id, panel] of panels) {
      const { box, area } = panel
      const next = byId.get(id)
      if (!next) continue
      // Subtract like coordinates first. A rounding residue on a stationary
      // parent would override the actual displacement of its dragged child.
      const delta =
        (box.parent && moved.get(box.parent)) || pt(next.x - box.x, next.y - box.y + (next.h - box.h))
      if (!delta.x && !delta.y) continue
      moved.set(id, delta)
      frames.set(id, { ...panel, area: { ...area, x: area.x + delta.x, y: area.y + delta.y } })
    }
    const items = !moved.size
      ? temp
      : temp.map((a) => {
          const delta = a.parent && moved.get(a.parent)
          const before = projected!.get(a.id)
          return delta && before ? { ...a, x: before.x + delta.x, y: before.y + delta.y } : a
        })
    return { items, frames }
  }
  return { level, all, withHidden, panels, at, within, rootsOnly, layout, local, write, preview }
}
