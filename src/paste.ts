import { rebindConnections } from './connections.ts'
import { bounds, item, uid, type Item, type Point } from './model.ts'
import { subTree } from './objects.ts'
import { maxNote } from './documents.ts'
import { tr } from './i18n.ts'

// Clipboard data can only be read during the paste event, before awaiting
// the native object clipboard or loading the Markdown parser.
export function clipboardMarkdown(data: DataTransfer) {
  for (const type of data.types) {
    if (!/^(?:web )?(?:text|application)\/(?:x-)?markdown(?:;|$)/i.test(type)) continue
    const source = data.getData(type)
    if (source.trim()) return source
  }
}

export async function pastedNote(raw: string, explicit: boolean) {
  // Keep the parser lazy for ordinary sentences and bare URLs. Only the
  // actual Markdown grammar decides whether a potential marker is meaningful.
  if (!explicit && (!/[#>*_`~\[|\r\n+-]|^\s*\d+[.)]\s/.test(raw) || /^https?:\/\/\S+$/i.test(raw.trim())))
    return
  const text = raw.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
  const { detectMarkdown, measureNote } = await import('./markdown.ts')
  const tokens = explicit ? undefined : detectMarkdown(text.slice(0, maxNote))
  if (!explicit && !tokens) return
  if (text.length > maxNote || new Blob([text]).size > maxNote) throw Error(tr('Markdown exceeds 2 MB'))
  const name = text.trimStart().split('\n', 1)[0].replace(/^#{1,6}\s+/, '').trim().slice(0, 60)
  return item('markdown', name || 'Markdown', { x: 0, y: 0, ...measureNote(text, tokens) }, { text })
}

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
    Object.assign(copy, rebindConnections(a, ids))
    return copy
  })
  return { copies, roots }
}
