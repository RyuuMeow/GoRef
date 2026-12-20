import { bounds, uid, type Item, type Point } from './model.ts'
import { subTree } from './objects.ts'

export function rebindMedia(tree: Item[], keys: Record<string, string>) {
  return tree.map((a) => (a.asset ? { ...a, asset: { ...a.asset, id: keys[a.asset.id] } } : a))
}

export function captureTree(items: Item[], selected: Set<string>) {
  const tree = subTree(items, selected)
  return tree.map((a) => (selected.has(a.id) ? { ...a, parent: undefined } : a))
}
export function pasteTree(tree: Item[], peers: Item[], parent: string | undefined, at: Point) {
  const ids = new Map(tree.map((a) => [a.id, uid()]))
  const used = new Set(peers.map((a) => a.group).filter(Boolean))
  const groups = new Map<string, string>()
  const rect = bounds(tree.filter((a) => a.parent === undefined))
  const dx = at.x - (rect.x + rect.w / 2),
    dy = at.y - (rect.y + rect.h / 2)
  const roots: string[] = []
  const copies = tree.map((a) => {
    const copy = { ...a, id: ids.get(a.id)!, added: Date.now() }
    if (a.parent !== undefined) copy.parent = ids.get(a.parent)
    else {
      roots.push(copy.id)
      copy.parent = parent
      copy.x += dx
      copy.y += dy
      copy.locked = false
      if (a.group) {
        if (!groups.has(a.group)) {
          let name = a.group,
            i = 1
          while (used.has(name)) name = a.group + ' (' + ++i + ')'
          used.add(name)
          groups.set(a.group, name)
        }
        copy.group = groups.get(a.group)
      }
    }
    return copy
  })
  return { copies, roots }
}
