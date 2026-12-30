import {
  type Board,
  type Item,
  type Point,
  type Layout,
  type Anchor,
  type Rect,
  uid,
  item,
  rect,
  scaleSize,
  strokeSize,
  inkScale,
  arrange,
  bounds,
  validURL,
  intersects,
  effects,
} from './model.ts'
import { checkParents, makeShape, subTree, withGroup, groupPath } from './objects.ts'
import { validTopics, validDocument, layoutTopics, updateMindMap, type Topic, maxNote } from './documents.ts'
import { type LayerAction, layerCommand } from './layers.ts'
import { connectable, ends, isLine, port, validAnchor, resolveConnections } from './connections.ts'
import { measure, retext, restyle, type Format } from './rich.ts'
import { validCrop } from './crop.ts'
import { validPose, validLight } from './orbit.ts'
import { routeBounds } from './routes.ts'

export type Args = Record<string, unknown>
export function check(ok: unknown, message: string): asserts ok {
  if (!ok) throw Error(message)
}
export function fields(value: unknown): Args {
  check(value && typeof value === 'object' && !Array.isArray(value), 'Expected an object')
  return value as Args
}
export function number(value: unknown, min = -1e7, max = 1e7) {
  check(
    typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max,
    'Number out of range',
  )
  return value
}
export function string(value: unknown, max = 256) {
  check(typeof value === 'string' && value.length <= max && !value.includes('\0'), 'Invalid string')
  return value
}
export function list(value: unknown, limit = 2048) {
  check(Array.isArray(value) && value.length && value.length <= limit, 'Expected a nonempty bounded list')
  return value as unknown[]
}
function oneOf<T extends string>(v: unknown, allowed: T[]): T {
  check(allowed.includes(v as T), 'Expected ' + allowed.join(', '))
  return v as T
}
function color(value: unknown) {
  check(typeof value === 'string' && /^#[a-f\d]{6}$/i.test(value), 'Expected #RRGGBB')
  return value
}
function point(data: Args): Point {
  return { x: number(data.x), y: number(data.y) }
}
export function region(value: unknown): Rect {
  const r = fields(value)
  return { ...point(r), w: number(r.w, 1), h: number(r.h, 1) }
}
// A horizontal or vertical line can have a stored extent of 0.01 units.
// Include its stroke and both arrow wings when framing a selection.
export function paintedBounds(a: Item): Rect {
  const r = routeBounds(a)
  if (a.crop || (a.kind !== 'shape' && a.kind !== 'ink')) return r
  const pen = strokeSize(a) * inkScale(a)
  const margin = pen / 2 + (a.shape === 'arrow' ? Math.max(9 * (a.strokeScale ?? 1), 4 * pen) : 0)
  return rect(r.x - margin, r.y - margin, r.w + 2 * margin, r.h + 2 * margin)
}
export function subset(items: Item[], arg: Args) {
  const ids = arg.ids === undefined ? null : new Set(list(arg.ids).map((id) => string(id)))
  const area = arg.region === undefined ? undefined : region(arg.region)
  if (arg.parent != null)
    check(
      items.some((a) => a.id === arg.parent && a.kind === 'box'),
      'Unknown Box',
    )
  const local = arg.parent !== undefined || !!area
  const found = items.filter(
    (a) =>
      (!local || a.parent === (arg.parent ?? undefined)) &&
      (!ids || ids.has(a.id)) &&
      (!area || intersects(paintedBounds(a), area)),
  )
  if (ids) check(found.length === ids.size, 'Unknown object or outside scope')
  return found
}
const common = ['name', 'x', 'y', 'w', 'h', 'tags', 'parent', 'locked']
const style = ['color', 'weight', 'pattern']
const editable: Record<Item['kind'], string[]> = {
  text: ['text', 'paper', 'color', 'family', 'weight', ...effects],
  markdown: ['text'],
  mindmap: ['topics'],
  box: ['color'],
  shape: [...style, 'routing', 'fill', 'lineLabel', 'from', 'to'],
  ink: [...style, 'points'],
  palette: ['palette'],
  link: ['url'],
  image: ['crop', 'flip', 'grayscale', 'pinUrl'],
  video: ['crop', 'flip', 'grayscale'],
  model: ['pose', 'light', 'crop', 'flip', 'grayscale'],
  pdf: ['page'],
  audio: ['trim'],
  file: [],
}
type Lookup = (id: unknown) => Item
function endpoint(value: unknown, get: Lookup, parent?: string): [Point, Anchor?] {
  const data = fields(value)
  if (data.id === undefined) return [point(data)]
  const target = get(data.id)
  const anchor = { id: target.id, side: data.side } as Anchor
  check(validAnchor(anchor) && connectable(target) && target.parent === parent, 'Invalid port or Box')
  return [port(target, anchor.side), anchor]
}
function topics(value: unknown) {
  const data = list(value, 1024).map((v) => {
    const { label, parent, folded } = fields(v)
    return { label, parent, folded } as Topic
  })
  check(validTopics(data), 'Invalid topic tree')
  return data
}
function patch(original: Item, set: Args, get: Lookup, measureText: typeof measure) {
  const a = { ...original }
  for (const key of Object.keys(set))
    check(common.includes(key) || editable[a.kind].includes(key), 'Unsupported ' + a.kind + ' field: ' + key)
  if (set.name !== undefined) a.name = string(set.name)
  if (set.tags !== undefined) {
    check(Array.isArray(set.tags) && set.tags.length <= 128, 'Invalid tags')
    a.tags = set.tags.map((v) => string(v))
  }
  if (set.parent !== undefined) {
    const box = set.parent === null ? undefined : get(set.parent)
    check(!box || (box.kind === 'box' && !box.locked), 'Missing or locked Box')
    a.parent = box?.id
  }
  for (const k of ['locked', 'flip', 'grayscale', ...effects] as const)
    if (set[k] !== undefined) {
      check(typeof set[k] === 'boolean', 'Expected boolean')
      a[k] = set[k]
    }
  if (set.color !== undefined) a.color = color(set.color)
  if (set.weight !== undefined) a.weight = number(set.weight, 1, 256)
  if (set.pattern !== undefined) a.pattern = oneOf(set.pattern, ['solid', 'dashed', 'dotted'] as const)
  if (set.family !== undefined) {
    a.family = string(set.family)
    check(!/[\x00-\x1f]/.test(a.family), 'Invalid font')
    a.script = a.family === 'Caveat'
  }
  if (set.paper !== undefined) {
    a.paper = set.paper === null ? undefined : color(set.paper)
    if (!a.paper) {
      delete a.fixedPaperWidth
      delete a.paperMin
    }
  }
  if (set.text !== undefined) {
    const text = string(set.text, maxNote)
    if (a.kind === 'text') Object.assign(a, retext(a, text))
    else a.text = text
  }
  if (
    a.kind === 'text' &&
    ('text' in set || ['color', 'family', 'weight', 'paper', ...effects].some((k) => k in set))
  ) {
    const style: Format = {}
    for (const k of ['weight', 'color', 'family', ...effects] as const)
      if (k in set) Object.assign(style, { [k]: a[k] })
    Object.assign(a, measureText(restyle(a, style)))
  }
  if (set.pinUrl !== undefined) {
    check(a.asset, 'Only imported images can have a source link')
    a.pinUrl = set.pinUrl === null ? undefined : validURL(string(set.pinUrl, 8192))
    check(set.pinUrl === null || a.pinUrl, 'Expected an HTTP(S) source URL')
  }
  if (set.url !== undefined) {
    const url = validURL(string(set.url, 8192))
    check(url, 'Expected an HTTP(S) URL')
    a.src = url
  }
  if (set.topics !== undefined) Object.assign(a, updateMindMap(a, topics(set.topics)))
  if (set.palette !== undefined) {
    a.palette = list(set.palette, 64).map(color)
    check(!a.colorPin || a.palette.length === 1, 'A pin needs one color')
  }
  if (set.points !== undefined) {
    a.points = list(set.points, 50000).map((p) => point(fields(p)))
    check(
      a.points.length >= 2 && a.points.every((p) => p.x >= 0 && p.y >= 0),
      'Use at least two local ink points',
    )
    const r = bounds(a.points.map((p) => ({ ...p, w: 0, h: 0 })))
    a.w = Math.max(1, r.x + r.w) * inkScale(a)
    a.h = Math.max(1, r.y + r.h) * inkScale(a)
  }
  if (set.fill !== undefined) {
    check(a.shape === 'rectangle', 'Only rectangles have fills')
    a.fill = set.fill === null ? undefined : string(set.fill, 9)
    check(a.fill === undefined || /^#[a-f\d]{8}$/i.test(a.fill), 'Expected #RRGGBBAA')
  }
  if (set.trim !== undefined) {
    if (set.trim === null) delete a.trim
    else {
      const v = fields(set.trim)
      a.trim = { start: number(v.start, 0), end: number(v.end, 0, a.duration ?? 1e7) }
      check(a.trim.end > a.trim.start, 'Invalid trim')
    }
  }
  if (set.page !== undefined) a.page = number(set.page, 1, a.pages)
  if (set.crop !== undefined) {
    const c = set.crop === null ? null : fields(set.crop)
    a.crop = c ? { ...point(c), w: number(c.w), h: number(c.h) } : undefined
    check(!a.crop || validCrop(a.crop), 'Invalid crop')
  }
  if (set.pose !== undefined) {
    a.pose = fields(set.pose) as Item['pose']
    check(a.pose && validPose(a.pose), 'Invalid pose')
  }
  if (set.light !== undefined) {
    a.light = fields(set.light) as Item['light']
    check(a.light && validLight(a.light), 'Invalid lighting')
  }
  if (
    set.routing !== undefined ||
    set.lineLabel !== undefined ||
    set.from !== undefined ||
    set.to !== undefined
  ) {
    check(isLine(a), 'Expected a line or arrow')
    if (set.routing !== undefined) a.routing = oneOf(set.routing, ['straight', 'elbow', 'curve'] as const)
    if (set.lineLabel !== undefined) a.lineLabel = string(set.lineLabel, 160)
    if (set.from !== undefined || set.to !== undefined) {
      const [p, q] = ends(a)
      const [start, s] = set.from === undefined ? [p, a.startAnchor] : endpoint(set.from, get, a.parent)
      const [end, e] = set.to === undefined ? [q, a.endAnchor] : endpoint(set.to, get, a.parent)
      const { x, y, w, h, reverseX, reverseY } = makeShape(a.shape!, start, end, a.weight!, a.color!, false)
      Object.assign(a, { x, y, w, h, reverseX, reverseY, startAnchor: s, endAnchor: e })
    }
  }
  if (set.x !== undefined) a.x = number(set.x)
  if (set.y !== undefined) a.y = number(set.y)
  if (set.w !== undefined || set.h !== undefined) {
    check(!['text', 'ink', 'mindmap'].includes(a.kind) && !isLine(a), 'Use scale or set line endpoints')
    if (set.w !== undefined) a.w = number(set.w, 0.01)
    if (set.h !== undefined) a.h = number(set.h, 0.01)
  }
  check(validDocument(a), 'Invalid document')
  return a
}
function create(op: Args, get: Lookup, measureText: typeof measure) {
  const { op: _, key, kind, ...set } = op
  const frame = rect(0, 0, 240, 140)
  let a: Item
  switch (kind) {
    case 'note':
    case 'text':
      a = item('text', kind === 'note' ? 'Sticky note' : 'Text', frame, {
        color: '#24262c',
        weight: 18,
        text: '',
        paper: kind === 'note' ? '#ffefb6' : undefined,
      })
      set.text ??= ''
      a.name = string(set.text, maxNote).split('\n')[0].slice(0, 60) || a.name
      break
    case 'box':
      a = item('box', 'Box', frame, { color: '#80b7ec' })
      break
    case 'link':
      check(set.url, 'Missing URL')
      a = item('link', 'Link', rect(0, 0, 306, 82))
      break
    case 'markdown':
      a = item('markdown', 'Markdown', rect(0, 0, 420, 320), { text: '', noteWidth: 420 })
      break
    case 'mindmap': {
      const tree = topics(set.topics)
      const { width, height } = layoutTopics(tree)
      a = item('mindmap', tree[0].label, rect(0, 0, width, height), { topics: tree })
      delete set.topics
      break
    }
    case 'palette':
    case 'pin':
      check(set.palette, 'Missing palette')
      a = item(
        'palette',
        'Palette',
        kind === 'pin' ? rect(0, 0, 32, 40) : rect(0, 0, 320, 50),
        kind === 'pin' ? { colorPin: true } : {},
      )
      break
    case 'ink':
      check(set.points, 'Missing ink points')
      a = item('ink', 'Ink', frame, { color: '#005bba', weight: 3 })
      break
    case 'rectangle':
    case 'line':
    case 'arrow':
      if (kind !== 'rectangle') check(set.from && set.to, 'Missing endpoints')
      a = item('shape', kind, frame, { shape: kind, color: '#005bba', weight: 3 })
      break
    default:
      throw Error('Unknown object kind. Use import for media.')
  }
  return patch(a, set, get, measureText)
}

// Every operation runs on a private list. No document state is published until
// the entire batch (including aliases, locks, hierarchy and ports) is valid.
export function edits(board: Board, ops: unknown, measureText = measure) {
  let items = board.items.slice()
  const aliases = new Map<string, string>()
  const added: string[] = []
  const get: Lookup = (value) => {
    const name = string(value)
    const a = items.find((a) => a.id === (aliases.get(name) ?? name))
    check(a, 'Unknown object ' + name)
    return a
  }
  for (const raw of list(ops, 512)) {
    const op = fields(raw)
    if (op.op === 'add') {
      const a = create(op, get, measureText)
      if (op.key !== undefined) {
        const key = string(op.key)
        check(key && !aliases.has(key) && !items.some((i) => i.id === key), 'Duplicate key')
        aliases.set(key, a.id)
      }
      added.push(a.id)
      items.push(a)
      continue
    }
    if (op.op === 'update') {
      const a = get(op.id),
        set = fields(op.set)
      check(!a.locked || (set.locked === false && Object.keys(set).length === 1), 'Locked object')
      items[items.indexOf(a)] = patch(a, set, get, measureText)
      continue
    }
    const targets = list(op.ids).map(get)
    const ids = new Set(targets.map((a) => a.id))
    const parent = targets[0].parent
    check(
      targets.every((a) => !a.locked && a.parent === parent) && ids.size === targets.length,
      'Locked, duplicate or mixed-scope targets',
    )
    if (op.op === 'remove') {
      const tree = subTree(items, ids)
      check(
        (op.recursive === true || tree.length === ids.size) && tree.every((a) => !a.locked),
        'Nonempty or locked Box',
      )
      for (const a of tree) ids.add(a.id)
      items = items.filter((a) => !ids.has(a.id))
      continue
    }
    const siblings = items.filter((a) => a.parent === parent)
    if (op.op === 'layer') {
      const sorted = layerCommand(
        siblings,
        ids,
        oneOf<LayerAction>(op.action, ['front', 'back', 'raise', 'lower']),
      )
      let index = 0
      items = items.map((a) => (a.parent === parent ? sorted[index++] : a))
      continue
    }
    let changed: Item[]
    switch (op.op) {
      case 'move':
        changed = targets.map((a) => ({ ...a, x: a.x + number(op.dx), y: a.y + number(op.dy) }))
        break
      case 'scale': {
        const k = number(op.factor, 0.01, 100)
        const origin = bounds(targets)
        changed = targets.map((a) => ({
          ...a,
          x: origin.x + (a.x - origin.x) * k,
          y: origin.y + (a.y - origin.y) * k,
          ...scaleSize(a, k),
        }))
        break
      }
      case 'group':
      case 'ungroup': {
        const key = uid()
        changed = targets.map((a) =>
          withGroup(a, op.op === 'group' ? [key, ...groupPath(a)] : groupPath(a).slice(1)),
        )
        break
      }
      case 'arrange':
        changed = arrange(
          targets,
          oneOf<Layout>(op.layout, [
            'grid',
            'row',
            'column',
            'masonry',
            'justify',
            'left',
            'right',
            'center',
            'top',
            'middle',
            'bottom',
            'spaceX',
            'spaceY',
            'equalW',
            'equalH',
          ]),
          number(op.gap ?? 16, 0, 4096),
          number(op.cols ?? 0, 0, 2048),
        )
        break
      default:
        throw Error('Unknown operation')
    }
    const replacements = new Map(changed.map((a) => [a.id, a]))
    items = items.map((a) => replacements.get(a.id) ?? a)
  }
  checkParents(items)
  items = resolveConnections(items)
  for (const a of items) {
    check(
      [a.x, a.y, a.w, a.h].every(Number.isFinite) && a.w > 0 && a.h > 0 && groupPath(a).length <= 96,
      'Invalid object dimensions or groups',
    )
  }
  return { board: { ...board, items }, added, aliases: Object.fromEntries(aliases) }
}
