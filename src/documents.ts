import type { Item } from './model.ts'

export type Topic = { label: string; parent: number; folded?: boolean }
export const maxNote = 2 * 1024 * 1024
export const maxTopics = 1024
export const maxDepth = 32
export function validTopics(nodes?: Topic[]) {
  if (!Array.isArray(nodes) || !nodes.length || nodes.length > maxTopics) return false
  const depth: number[] = []
  for (const [i, node] of nodes.entries()) {
    if (
      !node ||
      typeof node.label !== 'string' ||
      node.label.length > 256 ||
      !Number.isInteger(node.parent) ||
      (i === 0 ? node.parent !== -1 : node.parent < 0 || node.parent >= i) ||
      (node.folded !== undefined && typeof node.folded !== 'boolean')
    )
      return false
    depth[i] = i === 0 ? 0 : depth[node.parent] + 1
    if (depth[i] > maxDepth) return false
  }
  return true
}
export function validDocument(a: Item) {
  if (!isDocument(a)) return true
  if (a.crop || a.src) return false
  if (a.kind === 'pdf')
    return (
      !!a.asset &&
      /\.pdf$/i.test(a.asset.name) &&
      Number.isSafeInteger(a.pages) &&
      Number.isSafeInteger(a.page) &&
      a.page! >= 1 &&
      a.page! <= a.pages!
    )
  if (a.asset) return false
  return a.kind === 'markdown'
    ? typeof a.text === 'string' && a.text.length <= maxNote
    : validTopics(a.topics)
}
export function isDocument(a: Item) {
  return a.kind === 'pdf' || a.kind === 'markdown' || a.kind === 'mindmap'
}
// Parent indices always point backwards, so descendants can be removed in one pass.
export function removeBranch(nodes: Topic[], index: number) {
  if (index <= 0 || !nodes[index]) return nodes
  const indices: number[] = [],
    result: Topic[] = []
  nodes.forEach((node, i) => {
    if (i === index || (i && indices[node.parent] === undefined)) return
    indices[i] = result.length
    result.push({ ...node, parent: i ? indices[node.parent] : -1 })
  })
  return result
}
// Always keep parents before children in the saved array, including when
// an earlier branch is attached to a newer topic. Preserve sibling order.
export function canAttach(nodes: Topic[], index: number, parent: number) {
  if (!nodes[index] || index <= 0 || !nodes[parent] || nodes[index].parent === parent) return false
  for (let i = parent; i >= 0; i = nodes[i].parent) if (i === index) return false
  return true
}
export function moveBranch(nodes: Topic[], index: number, parent: number) {
  if (!canAttach(nodes, index, parent)) return
  const branch = new Set([index])
  nodes.forEach((n, i) => {
    if (branch.has(n.parent)) branch.add(i)
  })
  const order = nodes.map((_, i) => i).filter((i) => !branch.has(i)).concat([...branch])
  const ids: number[] = []
  order.forEach((n, i) => (ids[n] = i))
  const topics = order.map((i) => ({
    ...nodes[i],
    ...(i === parent && { folded: false }),
    parent: !i ? -1 : ids[i === index ? parent : nodes[i].parent],
  }))
  return { topics, current: ids[index] }
}
export function layoutTopics(nodes: Topic[]) {
  const children = nodes.map(() => [] as number[])
  nodes.forEach(({ parent }, i) => {
    if (i) children[parent].push(i)
  })
  const points: { i: number; x: number; y: number; branch: boolean }[] = []
  let rows = 0,
    columns = 1
  function visit(i: number, depth: number): number {
    const point = { i, x: depth * 200 + 12, y: 0, branch: !!children[i].length }
    points.push(point)
    columns = Math.max(columns, depth + 1)
    if (nodes[i].folded || !point.branch) point.y = rows++ * 68 + 34
    else {
      const ys = children[i].map((k) => visit(k, depth + 1))
      point.y = (ys[0] + ys[ys.length - 1]) / 2
    }
    return point.y
  }
  visit(0, 0)
  return { points, width: columns * 200, height: rows * 68 }
}
export function toggleFormat(text: string, start: number, end: number, mark: string, block = false) {
  const from = block && start > 0 ? text.lastIndexOf('\n', start - 1) + 1 : start
  const to = block ? text.indexOf('\n', Math.max(start, end - 1)) : end
  const stop = to < 0 ? text.length : to
  const value = text.slice(from, stop)
  if (block) {
    const lines = value.split('\n'),
      remove = lines.every((s) => s.startsWith(mark))
    const next = lines.map((s) => (remove ? s.slice(mark.length) : mark + s)).join('\n')
    return { text: text.slice(0, from) + next + text.slice(stop), start: from, end: from + next.length }
  }
  const remove =
    from >= mark.length &&
    text.slice(from - mark.length, from) === mark &&
    text.slice(stop, stop + mark.length) === mark
  const next = remove
    ? text.slice(0, from - mark.length) + value + text.slice(stop + mark.length)
    : text.slice(0, from) + mark + value + mark + text.slice(stop)
  const offset = remove ? -mark.length : mark.length
  return { text: next, start: from + offset, end: stop + offset }
}
