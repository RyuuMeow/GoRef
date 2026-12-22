import type { Item } from './model.ts'

// Playback and reading stay local, outside undo history and project files.
// Avoid storing readable project paths or signed URLs.
const prefix = 'goref-playhead:'
function cacheId(value: string) {
  let a = 0x811c9dc5,
    b = 0x1505
  for (let i = 0; i < value.length; i++) {
    a = Math.imul(a ^ value.charCodeAt(i), 16777619)
    b = Math.imul(b, 33) ^ value.charCodeAt(i)
  }
  return (a >>> 0).toString(36) + '-' + (b >>> 0).toString(36)
}
const projectKey = (path: string) =>
  path ? prefix + cacheId(path.replaceAll('\\', '/').toLowerCase()) + ':' : ''
function objectKey(a: Item) {
  // Native asset handles are regenerated on open, and extracted files may
  // change names when switching copy/reference modes.
  return cacheId(JSON.stringify([a.id, a.added, a.kind, a.asset?.size, a.playbackSrc ?? a.src]))
}

export function prunePlayheads() {
  try {
    if (localStorage.length <= 2048) return
    const entries: [string, number][] = []
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i)
      if (!key?.startsWith(prefix)) continue
      entries.push([key, Number.parseInt(localStorage.getItem(key) || '', 10) || 0])
    }
    entries.sort((a, b) => b[1] - a[1])
    for (const [key] of entries.slice(2048)) localStorage.removeItem(key)
  } catch {}
}

export function resumeAt(position: number, duration: number, start = 0, end = duration) {
  const stop = Math.min(duration, end)
  if (!Number.isFinite(stop) || stop <= 0 || start >= stop) return 0
  const tolerance = Math.min(0.025, (stop - start) / 10)
  return Number.isFinite(position) && position >= start && position < stop - tolerance ? position : start
}

class Playhead {
  position = 0
  private key: string
  private written = 0
  private lastWrite = 0
  constructor(key: string) {
    this.key = key
    if (!key) return
    try {
      const value = Number(localStorage.getItem(key)?.split(':')[1])
      if (Number.isFinite(value) && value > 0) this.position = this.written = value
    } catch {}
  }
  // Animation frames update RAM only. Seeks, pauses, and unmounts flush immediately.
  update(position: number, flush = false) {
    if (!Number.isFinite(position) || position < 0) return
    this.position = position
    if (this.key && this.written !== position && (flush || Date.now() - this.lastWrite >= 5000)) this.flush()
  }
  flush() {
    if (!this.key || this.written === this.position) return
    this.lastWrite = Date.now()
    try {
      if (this.position > 0) localStorage.setItem(this.key, this.lastWrite + ':' + this.position)
      else localStorage.removeItem(this.key)
      this.written = this.position
    } catch {}
  }
  attach(key: string) {
    this.flush()
    this.key = key
    this.written = -1
    this.flush()
  }
}

export class Playheads {
  private project: string
  private positions = new Map<string, Playhead>()
  constructor(path = '') {
    this.project = projectKey(path)
  }
  snapshot() {
    return Array.from(this.positions, ([key, head]) => [key, head.position] as const)
  }
  restore(positions: ReturnType<Playheads['snapshot']>) {
    for (const [key, seconds] of positions) {
      const head = new Playhead(this.project ? this.project + key : '')
      head.update(seconds)
      this.positions.set(key, head)
    }
  }
  forItem(a: Item) {
    const id = objectKey(a)
    let value = this.positions.get(id)
    if (!value) {
      value = new Playhead(this.project ? this.project + id : '')
      this.positions.set(id, value)
    }
    return value
  }
  // Overlay the local page only for rendering, controls and explicit captures.
  // Editing the original object must never copy that page back to the board.
  pdfView(a: Item) {
    if (a.kind !== 'pdf') return a
    const n = this.forItem(a).position
    return Number.isSafeInteger(n) && n >= 1 && n <= a.pages! && n !== a.page ? { ...a, page: n } : a
  }
  flush() {
    for (const entry of this.positions.values()) entry.flush()
  }
  // First save and Save As also carry over media and reading positions in closed Boxes.
  savedAs(path: string, items: Item[]) {
    const project = projectKey(path)
    if (!project || this.project === project) return this.flush()
    for (const a of items)
      if (a.kind === 'audio' || a.kind === 'video' || a.kind === 'pdf' || a.kind === 'markdown')
        this.forItem(a)
    for (const [id, entry] of this.positions) entry.attach(project + id)
    this.project = project
  }
}
