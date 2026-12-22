import { tr, localized } from './i18n.ts'
export type Point = { x: number; y: number }
export type Rect = Point & { w: number; h: number }
export type View = Point & { z: number }
export type Shape = 'rectangle' | 'line' | 'arrow'
export type Kind =
  | 'box'
  | 'shape'
  | 'model'
  | 'image'
  | 'video'
  | 'audio'
  | 'link'
  | 'text'
  | 'ink'
  | 'palette'
  | 'markdown'
  | 'mindmap'
  | 'pdf'
export type PlaceTool = 'palette' | 'markdown' | 'mindmap'
export type Tool = Shape | PlaceTool | 'box' | 'select' | 'pan' | 'pen' | 'text' | 'erase'
export type Clip = { start: number; end: number; name: string }
export type Asset = { id: string; name: string; size: number; missing: boolean }
export type Pattern = 'solid' | 'dashed' | 'dotted'
export const effects = ['bold', 'italic', 'underline', 'shadow'] as const
export type TextEffects = Partial<Record<(typeof effects)[number], boolean>>
export type Run = TextEffects & { text: string; color: string; weight: number; script: boolean; family?: string }
export type Item = Rect & TextEffects & {
  id: string
  kind: Kind
  name: string
  added: number
  asset?: Asset
  src?: string
  playbackSrc?: string
  pinUrl?: string
  audioOnly?: boolean
  trim?: { start: number; end: number }
  modelRatio?: number
  group?: string
  subgroups?: string[]
  tags?: string[]
  locked?: boolean
  flip?: boolean
  grayscale?: boolean
  parent?: string
  shape?: Shape
  reverseX?: boolean
  reverseY?: boolean
  topics?: import('./documents.ts').Topic[]
  noteWidth?: number
  page?: number
  pages?: number
  text?: string
  crop?: Rect
  light?: import('./orbit.ts').Light
  pose?: import('./orbit.ts').Pose
  textScale?: number
  runs?: Run[]
  color?: string
  weight?: number
  script?: boolean
  family?: string
  pattern?: Pattern
  points?: Point[]
  inkScale?: number
  palette?: string[]
  spareColors?: string[]
  clips?: Clip[]
  duration?: number
  naturalW?: number
  naturalH?: number
}
export type CanvasPrefs = import('./orbit.ts').StudioPrefs & {
  modelBackground: string
  bakeWidth: import('./orbit.ts').BakeWidth
  grid: 'none' | 'dots' | 'lines' | 'cross'
  pitch: number
  contrast: number
  gap: number
  cols: number
}
export type Board = { name: string; items: Item[]; canvas?: CanvasPrefs }
export type Mode = 'copy' | 'reference'
export const uid = () => crypto.randomUUID()
export const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n))
export const pt = (x: number, y: number) => ({ x, y })
export const rect = (x: number, y: number, w: number, h: number) => ({ x, y, w, h })
export const screen = (p: Point, v: View) => pt(p.x * v.z + v.x, p.y * v.z + v.y)
export const world = (p: Point, v: View) => pt((p.x - v.x) / v.z, (p.y - v.y) / v.z)
export function zoom(v: View, anchor: Point, factor: number) {
  const p = world(anchor, v),
    z = clamp(v.z * factor, 0.03, 16)
  return { x: anchor.x - p.x * z, y: anchor.y - p.y * z, z }
}
export function box(a: Point, b: Point) {
  return rect(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.abs(a.x - b.x), Math.abs(a.y - b.y))
}
export function bounds(rs: Rect[]) {
  if (!rs.length) return rect(0, 0, 0, 0)
  let l = Infinity,
    t = Infinity,
    r = -Infinity,
    b = -Infinity
  for (const a of rs) {
    l = Math.min(l, a.x)
    t = Math.min(t, a.y)
    r = Math.max(r, a.x + a.w)
    b = Math.max(b, a.y + a.h)
  }
  return rect(l, t, r - l, b - t)
}
export function intersects(a: Rect, b: Rect) {
  return a.x <= b.x + b.w && a.x + a.w >= b.x && a.y <= b.y + b.h && a.y + a.h >= b.y
}
// All measurements are in board pixels at 100%. Apply the view only at render time.
export function display(a: Rect, v: View) {
  return { ...screen(a, v), w: a.w * v.z, h: a.h * v.z }
}
export function fit(items: Rect[], width: number, height: number, limit = 16) {
  if (!items.length) return { x: width / 2, y: height / 2, z: 1 }
  const b = bounds(items)
  const mx = Math.min(98, width * 0.15),
    my = Math.min(76, height * 0.16)
  const z = clamp(
    Math.min((width - 2 * mx) / Math.max(1, b.w), (height - 2 * my) / Math.max(1, b.h)),
    0.03,
    limit,
  )
  return { x: width / 2 - (b.x + b.w / 2) * z, y: height / 2 - (b.y + b.h / 2) * z, z }
}
// A floating library can sit anywhere. Compare the four unobstructed
// rectangles by achievable scale, using the full target bounds only once.
export function fitAround(items: Item[], w: number, h: number, limit: number, panel?: Rect): View {
  if (!panel || !items.length) return fit(items, w, h, limit)
  const b = bounds(items)
  const right = clamp(panel.x + panel.w, 0, w),
    bottom = clamp(panel.y + panel.h, 0, h)
  const spaces = [
    rect(0, 0, clamp(panel.x, 0, w), h),
    rect(right, 0, w - right, h),
    rect(0, 0, w, clamp(panel.y, 0, h)),
    rect(0, bottom, w, h - bottom),
  ]
  let best: View | undefined,
    score = 0,
    area = 0
  for (const r of spaces) {
    if (r.w < 40 || r.h < 40) continue
    const v = fit([b], r.w, r.h, Infinity)
    if (v.z < score || (v.z === score && r.w * r.h <= area)) continue
    score = v.z
    area = r.w * r.h
    const z = Math.min(score, limit)
    best = { x: r.x + r.w / 2 - (b.x + b.w / 2) * z, y: r.y + r.h / 2 - (b.y + b.h / 2) * z, z }
  }
  return best ?? fit(items, w, h, limit)
}
export const types = localized(() => ({
  markdown: 'Markdown',
  mindmap: tr('Mind map'),
  pdf: 'PDF',
  box: 'Box',
  shape: tr('Shape'),
  model: tr('3D model'),
  image: tr('Image'),
  video: tr('Video'),
  audio: tr('Audio'),
  link: tr('Link'),
  text: tr('Text'),
  ink: tr('Stroke'),
  palette: tr('Palette'),
}))
export const sorts = localized(() => ({
  order: tr('Layer order'),
  name: tr('Name'),
  type: tr('Type'),
  added: tr('Import time'),
  area: tr('Canvas area'),
  ratio: tr('Aspect ratio'),
  width: tr('Original width'),
  height: tr('Original height'),
  size: tr('File size'),
  duration: tr('Media duration'),
  group: tr('Group'),
}))
export type Sort = keyof typeof sorts
const collator = new Intl.Collator('zh-Hant', { numeric: true, sensitivity: 'base' })
function key(a: Item, k: Sort) {
  switch (k) {
    case 'order':
      return 0
    case 'name':
      return a.name
    case 'type':
      return types[a.kind]
    case 'area':
      return a.w * a.h
    case 'ratio':
      return a.w / a.h
    case 'width':
      return a.naturalW || a.w
    case 'height':
      return a.naturalH || a.h
    case 'size':
      return a.asset?.size || 0
    case 'duration':
      return a.trim ? a.trim.end - a.trim.start : a.duration || 0
    case 'group':
      return a.group || ''

    default:
      return a[k] || 0
  }
}
export function sorted(items: Item[], k: Sort, reverse: boolean) {
  const list = items.slice().sort((a, b) => {
    const l = key(a, k),
      r = key(b, k)
    return typeof l === 'number' && typeof r === 'number' ? l - r : collator.compare(String(l), String(r))
  })
  return reverse ? list.reverse() : list
}
export type Layout =
  | 'justify'
  | 'grid'
  | 'masonry'
  | 'row'
  | 'column'
  | 'left'
  | 'center'
  | 'right'
  | 'top'
  | 'middle'
  | 'bottom'
  | 'spaceX'
  | 'spaceY'
  | 'equalW'
  | 'equalH'
export function shiftLayer(items: Item[], selected: Set<string>, raise: boolean) {
  const list = items.slice()
  const step = raise ? 1 : -1
  for (let i = raise ? list.length - 2 : 1; i >= 0 && i < list.length; i -= step) {
    const j = i + step
    if (selected.has(list[i].id) && !selected.has(list[j].id)) {
      const item = list[j]
      list[j] = list[i]
      list[i] = item
    }
  }
  return list
}
export const resizable = (a: Item) =>
  [
    'box',
    'image',
    'video',
    'audio',
    'model',
    'link',
    'palette',
    'shape',
    'text',
    'ink',
    'pdf',
    'markdown',
    'mindmap',
  ].includes(a.kind)
export const inkScale = (a: Item) => (a.kind === 'ink' ? (a.inkScale ?? 1) : 1)
export const textScale = (a: Item) => (a.kind === 'text' ? (a.textScale ?? 1) : 1)
export function scaleSize(a: Item, scale: number) {
  return {
    w: a.w * scale,
    h: a.h * scale,
    ...(a.kind === 'text' ? { textScale: textScale(a) * scale } : {}),
    ...(a.kind === 'ink' ? { inkScale: inkScale(a) * scale } : {}),
  }
}
export function arrange(list: Item[], layout: Layout, gap: number, cols = 0): Item[] {
  const items = list.filter((a) => !a.locked).map((a) => ({ ...a }))
  const b = bounds(items),
    n = items.length
  if (!n) return []
  const columns =
    layout === 'row' ? n : layout === 'column' ? 1 : clamp(cols || Math.ceil(Math.sqrt(n)), 1, n)
  if (layout === 'justify') {
    // Divide the sorted sequence into rows with similar total aspect ratios.
    // Fixed-size annotations occupy their own rows and never change dimensions.
    const flexible = (a: Item) =>
      a.kind === 'image' ||
      a.kind === 'video' ||
      a.kind === 'audio' ||
      a.kind === 'model' ||
      a.kind === 'palette'
    const ratio = (a: Item) => a.w / a.h
    const width = Math.max(b.w, columns * 80 + (columns - 1) * gap)
    let y = b.y,
      idx = 0
    while (idx < n) {
      if (!flexible(items[idx])) {
        const a = items[idx++]
        a.x = b.x
        a.y = y
        y += a.h + gap
        continue
      }
      let end = idx,
        total = 0
      while (end < n && flexible(items[end])) total += ratio(items[end++])
      let rows = Math.ceil((end - idx) / columns)
      while (idx < end) {
        const target = total / rows
        let r = 0,
          k = idx
        while (k < end - rows + 1) {
          const v = ratio(items[k])
          if (
            k > idx &&
            (gap * (k - idx) >= width - 1 || (rows > 1 && Math.abs(r - target) < Math.abs(r + v - target)))
          )
            break
          r += v
          k++
        }
        const h = (width - (k - idx - 1) * gap) / r
        let x = b.x
        while (idx < k) {
          const a = items[idx++]
          a.x = x
          a.y = y
          a.w = h * ratio(a)
          a.h = h
          x += a.w + gap
        }
        y += h + gap
        total -= r
        rows = Math.max(1, rows - 1)
      }
    }
  } else if (layout === 'masonry') {
    const tops = Array<number>(columns).fill(b.y)
    const width = items.reduce((max, a) => Math.max(max, a.w), 0)
    for (const a of items) {
      const c = tops.indexOf(Math.min(...tops))
      a.x = b.x + (width + gap) * c
      a.y = tops[c]
      tops[c] += a.h + gap
    }
  } else if (layout === 'grid' || layout === 'row' || layout === 'column') {
    // Keep order and dimensions. A wide item only influences its own row.
    // Automatic grids wrap by content width; fixed grids respect the specified count.
    const auto = layout === 'grid' && !cols
    const target = (items.reduce((sum, a) => sum + a.w + gap, 0) * columns) / n
    let x = 0,
      y = b.y,
      height = 0,
      count = 0
    for (const a of items) {
      if (count && (auto ? Math.abs(x - target) < Math.abs(x + a.w + gap - target) : count === columns)) {
        y += height + gap
        x = height = count = 0
      }
      a.x = b.x + x
      a.y = y
      x += a.w + gap
      height = Math.max(a.h, height)
      count++
    }
  } else if (layout === 'spaceX' || layout === 'spaceY') {
    const vertical = layout === 'spaceY',
      axis = vertical ? 'y' : 'x',
      size = vertical ? 'h' : 'w'
    let pos = b[axis]
    const d = Math.max(0, (b[size] - items.reduce((s, a) => s + a[size], 0)) / Math.max(1, n - 1))
    items
      .sort((a, c) => a[axis] - c[axis])
      .forEach((a) => {
        a[axis] = pos
        pos += a[size] + d
      })
  } else {
    const first = items.find(resizable)
    for (const a of items) {
      switch (layout) {
        case 'left':
          a.x = b.x
          break
        case 'center':
          a.x = b.x + (b.w - a.w) / 2
          break
        case 'right':
          a.x = b.x + b.w - a.w
          break
        case 'top':
          a.y = b.y
          break
        case 'middle':
          a.y = b.y + (b.h - a.h) / 2
          break
        case 'bottom':
          a.y = b.y + b.h - a.h
          break
        case 'equalW':
          if (first && resizable(a)) {
            Object.assign(a, scaleSize(a, first.w / a.w), { w: first.w })
          }
          break
        case 'equalH':
          if (first && resizable(a)) {
            Object.assign(a, scaleSize(a, first.h / a.h), { h: first.h })
          }
          break
      }
    }
  }
  return items
}
export function item(kind: Kind, name: string, r: Rect, extra: Partial<Item> = {}): Item {
  return { id: uid(), kind, name, added: Date.now(), ...r, ...extra }
}
export function validURL(raw: string) {
  try {
    const u = new URL(raw.trim())
    if (['https:', 'http:'].includes(u.protocol) && !u.username && !u.password) return u.href
  } catch {}
}
export function youtube(src?: string) {
  if (!src || !validURL(src)) return
  const u = new URL(src),
    h = u.hostname.replace(/^(www|m|music)\./, '')
  const id =
    h === 'youtu.be'
      ? u.pathname.slice(1)
      : ['youtube.com', 'youtube-nocookie.com'].includes(h)
        ? u.searchParams.get('v') || u.pathname.match(/^\/(?:embed|shorts|live)\/([^/]+)/)?.[1]
        : null
  if (id && /^[\w-]{11}$/.test(id)) return id
}
export function kindOf(s: string): 'image' | 'video' | 'audio' | 'link' | 'model' | 'markdown' | 'pdf' {
  if (!/^https?:/i.test(s)) {
    if (/\.pdf$/i.test(s)) return 'pdf'
    if (/\.(md|markdown)$/i.test(s)) return 'markdown'
  }
  if (!/^https?:/i.test(s) && /\.(glb|gltf|obj|stl)$/i.test(s)) return 'model'
  if (/\.(mp3|wav|flac|m4a|ogg|oga|opus|aac|weba)(?:[?#]|$)/i.test(s)) return 'audio'
  if (youtube(s) || /\.(mp4|m4v|mov|webm|ogv)(?:[?#]|$)/i.test(s)) return 'video'
  if (/\.(jpe?g|png|gif|bmp|avif|webp)(?:[?#]|$)/i.test(s)) return 'image'
  return 'link'
}
export function time(n: number, precise = false) {
  if (!Number.isFinite(n)) n = 0
  const t = Math.max(0, Math.round(n * (precise ? 10 : 1)))
  const sec = precise ? Math.floor(t / 10) : t
  return (
    String(Math.floor(sec / 60)).padStart(2, '0') +
    ':' +
    String(sec % 60).padStart(2, '0') +
    (precise ? '.' + (t % 10) : '')
  )
}
export function bytes(n: number) {
  return n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : n > 1024 ? (n / 1024).toFixed(1) + ' KB' : n + ' B'
}
export function validClip(c: Clip, d: number) {
  return Number.isFinite(c.start) && c.start >= 0 && c.end > c.start && c.end <= d + 0.001 && !!c.name.trim()
}
