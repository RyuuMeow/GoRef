import { type Item, type Sort, sorted } from './model.ts'
import { groupPath, regroup, under } from './objects.ts'

export type Branch = {
  title: string
  path: string[]
  members: string[]
  rows: (Item | Branch)[]
  groups: Map<string, Branch>
}
export type Slot = { path: string[]; ref?: string; after: boolean }
export type LayerAction = 'front' | 'back' | 'raise' | 'lower'

// Project arrays paint back to front. Library rows read front to back.
// Keep sibling groups together, including when the source is an older board.
export function layerTree(ordered: Item[], hidden: Item[] = []) {
  const branch = (title: string, path: string[]): Branch => ({
    title,
    path,
    members: [],
    rows: [],
    groups: new Map(),
  })
  const tree = branch('', [])
  function insert(item: Item, visible: boolean) {
    let node = tree
    for (const g of groupPath(item)) {
      let next = node.groups.get(g)
      if (!next) {
        if (!visible) return
        next = branch(g, [...node.path, g])
        node.groups.set(g, next)
        node.rows.push(next)
      }
      next.members.push(item.id)
      node = next
    }
    if (visible) node.rows.push(item)
  }
  ordered.forEach((a) => insert(a, true))
  hidden.forEach((a) => insert(a, false))
  return tree
}

function flatten(node: Branch): Item[] {
  return node.rows.flatMap((row) => ('members' in row ? flatten(row) : [row]))
}

function bands(list: Item[]) {
  return [list.filter((a) => a.kind !== 'box'), list.filter((a) => a.kind === 'box')]
}

export function topLayers(list: Item[]) {
  return bands(list).flatMap((band) => {
    band.reverse()
    return band.some((a) => a.group) ? flatten(layerTree(band)) : band
  })
}
export function orderedItems(list: Item[], sort: Sort, reverse: boolean) {
  if (sort !== 'order') return sorted(list, sort, reverse)
  const top = topLayers(list)
  return reverse ? top.reverse() : top
}

export function moveLayers(list: Item[], ids: string[], slot: Slot, from?: string[]): Item[] {
  const set = new Set(ids)
  if (!set.size || (from && under(slot.path, from))) return list
  const top = topLayers(list)
  const rest = top.filter((a) => !set.has(a.id))
  const moving = top.filter((a) => set.has(a.id))
  if (!moving.length || moving.some((a) => a.locked)) return list
  if (
    from &&
    (moving.some((a) => !under(groupPath(a), from)) ||
      rest.some((a) => under(groupPath(a), [...slot.path, from[from.length - 1]])))
  )
    return list
  let at = slot.after ? rest.length : 0
  if (slot.ref) {
    at = rest.findIndex((a) => a.id === slot.ref)
    if (at < 0) return list
    if (slot.after) at++
  }
  const placed = regroup(moving, ids, slot.path, from)
  if (placed === moving) return list
  rest.splice(at, 0, ...placed)
  const next = bands(rest).flat().reverse()
  return next.every(
    (a, i) =>
      list[i].id === a.id &&
      a.group === list[i].group &&
      JSON.stringify(a.subgroups) === JSON.stringify(list[i].subgroups),
  )
    ? list
    : next
}

// Each fully selected group moves as one sibling. Partial selections only
// reorder their own siblings and never silently leave their group.
export function layerCommand(list: Item[], selected: Set<string>, action: LayerAction) {
  if (list.some((a) => a.locked && selected.has(a.id))) return list
  let changed = false
  function reorder(node: Branch) {
    const active = (row: Item | Branch) =>
      'members' in row ? row.members.every((id) => selected.has(id)) : selected.has(row.id)
    for (const row of node.rows) if ('members' in row && !active(row)) reorder(row)
    const rows = node.rows
    if (action === 'front' || action === 'back') {
      const picked = rows.filter(active),
        other = rows.filter((row) => !active(row))
      const next = action === 'front' ? [...picked, ...other] : [...other, ...picked]
      if (next.some((a, i) => a !== rows[i])) changed = true
      node.rows = next
    } else {
      const step = action === 'raise' ? -1 : 1
      for (let i = step === -1 ? 1 : rows.length - 2; i >= 0 && i < rows.length; i -= step) {
        if (active(rows[i]) && !active(rows[i + step])) {
          const tmp = rows[i]
          rows[i] = rows[i + step]
          rows[i + step] = tmp
          changed = true
        }
      }
    }
  }
  const result = bands(list).flatMap((band) => {
    const tree = layerTree(band.reverse())
    reorder(tree)
    return flatten(tree)
  })
  return changed ? result.reverse() : list
}
