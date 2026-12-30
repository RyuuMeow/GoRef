import { intersects, uid, world, type Board, type Item } from './model.ts'
import { check, paintedBounds } from './cliEdits.ts'
import type { Sheet, Tabs } from './tabs.ts'

type ViewState = Pick<Sheet, 'project' | 'view' | 'w' | 'h' | 'scope' | 'ids'>

export function location(s: ViewState) {
  return {
    view: s.view,
    viewport: { w: s.w, h: s.h },
    visibleRegion: { ...world({ x: 0, y: 0 }, s.view), w: s.w / s.view.z, h: s.h / s.view.z },
  }
}

// The editor's level already projects expanded Box children into the current view.
export function currentItems(s: ViewState, level: Item[], scope: unknown) {
  if (scope === 'selection') {
    const ids = new Set(s.ids)
    return level.filter((a) => ids.has(a.id))
  }
  check(scope === 'viewport', 'Expected viewport or selection')
  const { visibleRegion } = location(s)
  return level.filter((a) => intersects(paintedBounds(a), visibleRegion))
}

const maxItems = 128
const maxEvents = 96

// Compare immutable objects only on a committed board change. Store field names,
// never old text, asset paths, images or complete undo states in the event log.
function difference(before: Board, after: Board) {
  const previous = new Map(before.items.map((a, i) => [a.id, i]))
  const added: string[] = []
  const updated: { id: string; fields: string[] }[] = []
  let last = -1,
    reordered = false,
    truncated = false
  for (const a of after.items) {
    const index = previous.get(a.id)
    if (index === undefined) {
      if (added.length < maxItems) added.push(a.id)
      else truncated = true
      continue
    }
    previous.delete(a.id)
    if (index < last) reordered = true
    last = index
    const old = before.items[index]
    if (a === old) continue
    if (updated.length >= maxItems) {
      truncated = true
      continue
    }
    const keys = new Set([...Object.keys(a), ...Object.keys(old)] as (keyof Item)[])
    const fields = [...keys].filter((k) => a[k] !== old[k])
    if (fields.length) updated.push({ id: a.id, fields })
  }
  const removed = [...previous.keys()].slice(0, maxItems)
  return { added, updated, removed, reordered, truncated: truncated || previous.size > maxItems }
}

type Change =
  | { type: 'open' | 'close' }
  | ({ type: 'edit' } & ReturnType<typeof difference>)
  | {
      type: 'focus' | 'view'
      key: string
      scope: string | null
      visibleRegion: ReturnType<typeof location>['visibleRegion']
    }
  | { type: 'selection'; selected: string[]; truncated: boolean }
type Entry = Change & { cursor: string; project: string; time: number; source: 'cli' | 'editor' }

export class Activity {
  private boards = new Map<string, Board>()
  private active?: ViewState
  private key = ''
  private entries: Entry[] = []
  private base: string = uid()
  private delivered = ''
  private command = false

  // Only synchronous editor commits can be attributed to a CLI call. Never mark
  // user input during an asynchronous file import as belonging to the agent.
  fromCLI(fn: () => void) {
    this.command = true
    try {
      fn()
    } finally {
      this.command = false
    }
  }

  private push(project: string, change: Change) {
    const last = this.entries.at(-1)
    // Collapse consecutive pan/zoom frames, without invalidating a cursor
    // that has already been handed to a client.
    if (change.type === 'view' && last?.type === 'view' && last.cursor !== this.delivered) this.entries.pop()
    this.entries.push({
      ...change,
      project,
      cursor: uid(),
      time: Date.now(),
      source: this.command ? 'cli' : 'editor',
    })
    if (this.entries.length > maxEvents) this.base = this.entries.shift()!.cursor
  }

  observe(tabs: Pick<Tabs, 'list' | 'active' | 'activeKey'>) {
    const prev = this.active
    const s = tabs.active.sheet
    for (const {
      sheet: { project, board },
    } of tabs.list) {
      const old = this.boards.get(project)
      if (old === board) continue
      if (old) this.push(project, { type: 'edit', ...difference(old, board) })
      else if (prev) this.push(project, { type: 'open' })
      this.boards.set(project, board)
    }
    if (this.boards.size > tabs.list.length) {
      const open = new Set(tabs.list.map((t) => t.sheet.project))
      for (const id of this.boards.keys()) {
        if (open.has(id)) continue
        this.boards.delete(id)
        this.push(id, { type: 'close' })
      }
    }
    if (prev) {
      const focus = prev.project !== s.project || prev.scope !== s.scope || this.key !== tabs.activeKey
      if (
        focus ||
        prev.w !== s.w ||
        prev.h !== s.h ||
        prev.view.x !== s.view.x ||
        prev.view.y !== s.view.y ||
        prev.view.z !== s.view.z
      ) {
        this.push(s.project, {
          type: focus ? 'focus' : 'view',
          key: tabs.activeKey,
          scope: s.scope ?? null,
          visibleRegion: location(s).visibleRegion,
        })
      }
      if (
        focus ||
        (prev.ids !== s.ids &&
          (prev.ids.length !== s.ids.length || prev.ids.some((id, i) => id !== s.ids[i])))
      )
        this.push(s.project, {
          type: 'selection',
          selected: s.ids.slice(0, maxItems),
          truncated: s.ids.length > maxItems,
        })
    }
    this.active = s
    this.key = tabs.activeKey
  }

  get cursor() {
    this.delivered = this.entries.at(-1)?.cursor ?? this.base
    return this.delivered
  }

  since(value?: unknown) {
    check(
      value === undefined || (typeof value === 'string' && value.length > 0 && value.length <= 64),
      'Invalid cursor',
    )
    const start =
      value === undefined || value === this.base ? 0 : this.entries.findIndex((e) => e.cursor === value) + 1
    const reset = value !== undefined && value !== this.base && start === 0
    const events = reset
      ? []
      : this.entries.slice(start).filter((e) => e.type === 'close' || this.boards.has(e.project))
    return { cursor: this.cursor, reset, events }
  }
}
