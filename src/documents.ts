import type { Item } from './model.ts'

export type Topic = { label: string; parent: number; folded?: boolean }
export const maxNote = 2 * 1024 * 1024
export const maxTopics = 1024
export const maxDepth = 32

// A wheel notch is usually a line/page event or one large pixel event.
// Treat a stream of smaller touchpad deltas and its momentum as one turn.
export function pageWheel() {
  let last = -Infinity,
    direction = 0,
    distance = 0,
    turned = false
  return ({ deltaMode, deltaY, timeStamp }: Pick<WheelEvent, 'deltaMode' | 'deltaY' | 'timeStamp'>) => {
    const step = Math.sign(deltaY)
    if (!step) return 0
    if (timeStamp - last > 160 || step !== direction) {
      distance = 0
      turned = false
    }
    last = timeStamp
    direction = step
    if (deltaMode || (distance === 0 && Math.abs(deltaY) >= 80)) {
      turned = true
      return step
    }
    distance += Math.abs(deltaY)
    if (turned || distance < 28) return 0
    turned = true
    return step
  }
}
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
    ? typeof a.text === 'string' &&
        a.text.length <= maxNote &&
        (a.noteWidth === undefined ||
          (Number.isFinite(a.noteWidth) && a.noteWidth >= 160 && a.noteWidth <= 8192))
    : validTopics(a.topics)
}

// Keep one typographic layout across the entire camera gesture. A 4x layout
// gives composited scroll views headroom at large scales, while the browser
// can still hint small text at its final size. This is not a bitmap cache.
export const noteDensity = 4

// The layout width controls wrapping. Scaling a card changes only its world
// bounds, so notes saved before this field existed still render at 420px.
export const noteWidth = (a: Item) => a.noteWidth ?? 420
export function resizeNote(a: Item, edge: string, dx: number, dy: number): Item {
  const width = noteWidth(a)
  const scale = a.w / width
  const next = Math.min(
    8192,
    Math.max(160, width + (edge.includes('w') ? -dx : edge.includes('e') ? dx : 0) / scale),
  )
  const w = next === width ? a.w : next * scale
  const h =
    edge.includes('n') || edge.includes('s')
      ? Math.max(Math.min(a.h, 88 * scale), a.h + (edge.includes('n') ? -dy : dy))
      : a.h
  return {
    ...a,
    noteWidth: next,
    x: edge.includes('w') ? a.x + a.w - w : a.x,
    y: edge.includes('n') ? a.y + a.h - h : a.y,
    w,
    h,
  }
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
  const order = nodes
    .map((_, i) => i)
    .filter((i) => !branch.has(i))
    .concat([...branch])
  const ids: number[] = []
  order.forEach((n, i) => (ids[n] = i))
  const topics = order.map((i) => ({
    ...nodes[i],
    ...(i === parent && { folded: false }),
    parent: !i ? -1 : ids[i === index ? parent : nodes[i].parent],
  }))
  return { topics, current: ids[index] }
}
// A map's frame is the union of the visible topic rectangles. The connectors
// and transient controls do not add margins to the object.
export const topicWidth = 154
export const topicHeight = 48
const columnStep = 200
const rowStep = 68
const initialScale = 1.4
// Offset the initial frame so the root lands under the pointer.
export const initialRootOffset = (columnStep * initialScale) / 2
export const initialMapSize = {
  w: (columnStep + topicWidth) * initialScale,
  h: topicHeight * initialScale,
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
    const point = { i, x: depth * columnStep, y: 0, branch: !!children[i].length }
    points.push(point)
    columns = Math.max(columns, depth + 1)
    if (nodes[i].folded || !point.branch) point.y = rows++ * rowStep + topicHeight / 2
    else {
      const ys = children[i].map((k) => visit(k, depth + 1))
      point.y = (ys[0] + ys[ys.length - 1]) / 2
    }
    return point.y
  }
  visit(0, 0)
  return {
    points,
    width: (columns - 1) * columnStep + topicWidth,
    height: (rows - 1) * rowStep + topicHeight,
  }
}

// Keep the root fixed in board coordinates. Deriving the scale from the
// existing frame also respects manual resizing, including group transforms.
export function updateMindMap(a: Item, topics: Topic[]): Item {
  const before = layoutTopics(a.topics!)
  const after = layoutTopics(topics)
  const scale = a.w / before.width
  return {
    ...a,
    topics,
    y: a.y + (before.points[0].y - after.points[0].y) * scale,
    w: after.width * scale,
    h: after.height * scale,
  }
}

// Earlier previews used an arbitrary viewport and xMinYMid meet with a
// 12-unit left margin. Trim that unused space once on load without moving
// or rescaling any topic. Current files already match their content.
export function restoreMapBounds(a: Item) {
  if (a.kind !== 'mindmap' || !validTopics(a.topics)) return a
  const { width, height } = layoutTopics(a.topics!)
  if (Math.abs(a.h - (a.w / width) * height) < 1e-6) return a
  const scale = Math.min(a.w / (width + columnStep - topicWidth), a.h / (height + rowStep - topicHeight))
  return {
    ...a,
    x: a.x + 12 * scale,
    y: a.y + (a.h - height * scale) / 2,
    w: width * scale,
    h: height * scale,
  }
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
