import { binding, type Action as Shortcut } from './shortcuts.ts'
import {
  changed,
  snapshot,
  encodeChange,
  decodeChange,
  type Revision,
  type Shared,
  type Change,
} from './linkedSheet.ts'
import { webBuild } from './platform.ts'
import { rebindMedia } from './paste.ts'
import { Channel, invoke } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import { flushSync } from 'react-dom'
import { menuColors } from './preferences.ts'
import { tr } from './i18n.ts'
import type { Board, Item, Mode, View, CanvasPrefs, Point } from './model.ts'
import type { Expanded } from './inlineBoxes.ts'
import { uid } from './model.ts'
import { desktop, win, load } from './storage.ts'
import { Playheads } from './playheads.ts'
import type { Command } from './Menu.tsx'
import type { AppPrefs } from './preferences.ts'

export const detached = !!win?.label.startsWith('sheet-')
const label = win?.label ?? 'main'
const main = 'main'
type Back = { parent?: string; view: View; fit: boolean; w: number; h: number }
// Box tabs keep only navigation state. Saving and undo use the owning Sheet.
export type BoxPosition = Pick<Sheet, 'scope' | 'view' | 'w' | 'h' | 'fit' | 'back' | 'ids'>
function position(s: Sheet): BoxPosition {
  const { scope, view, w, h, fit, back, ids } = s
  return { scope, view, w, h, fit, back, ids }
}
export type BoxViews = { active: string; positions: Map<string, BoxPosition | undefined> }
export type Sheet = {
  boxViews?: BoxViews
  // Temporary Box layout shared by this project's views while editing is locked.
  lockedExpansion?: Expanded
  project: string
  board: Board
  saved: Board
  doc: string
  path: string
  mode: Mode
  savedMode: Mode
  canvas: CanvasPrefs
  savedCanvas: CanvasPrefs
  past: Board[]
  future: Board[]
  ids: string[]
  view: View
  fit: boolean
  scope?: string
  back: Map<string, Back>
  drawer: boolean
  w: number
  h: number
  playheads: Playheads
  title: string
  dirty: boolean
}
export type Tab = { sheet: Sheet; pinned: boolean; recovered?: boolean }
// A tab in the strip can show a whole project or a linked Box. Only the
// owner holds a Sheet, so all views share save, undo, resources and recovery.
export type TabView = { owner: Tab; key: string; title: string }
const boxTitles = new WeakMap<Board, Map<string, string>>()
function viewsOf(owner: Tab): TabView[] {
  const { board, boxViews, title } = owner.sheet
  const entries = [{ owner, key: '', title }]
  if (!boxViews) return entries
  let names = boxTitles.get(board)
  if (!names) {
    names = new Map(board.items.filter((a) => a.kind === 'box').map((a) => [a.id, a.name]))
    boxTitles.set(board, names)
  }
  for (const key of boxViews.positions.keys()) {
    const label = names.get(key)
    if (key && label !== undefined) entries.push({ owner, key, title: label })
  }
  return entries
}
const viewId = (v: TabView) => JSON.stringify([v.owner.sheet.project, v.key])
type WireTab = {
  sheet: Omit<Sheet, 'playheads'> & { positions: ReturnType<Playheads['snapshot']> }
  pinned: boolean
}
type Entry = { doc: string; path: string; pinned: boolean }
type Session = { files: [string, boolean][]; active: number }
type Editor = {
  showBox: (key: string, position?: BoxPosition) => void
  syncDocument: (data: Shared) => void
  closeBox: (key: string) => void
  refresh: () => void
  apply: (s: Sheet) => void
  create: (data?: NonNullable<Awaited<ReturnType<typeof load>>>) => Sheet
  ready: () => boolean
  finish: () => void
  ask: () => Promise<boolean>
  save: (as: boolean) => Promise<boolean>
  rename: () => void
  error: (e: unknown) => void
  recent: (doc: string) => void
  release: (keep: Item[]) => void
  paste: (items: Item[], p?: Point) => void
  open: () => void
  options: AppPrefs
  disable: () => void
}
type Message = {
  to: string
  from: string
  type: string
  tab?: WireTab
  entry?: Entry
  at?: number
  ok?: boolean
  items?: Item[]
  point?: Point
  paths?: string[]
  token?: string
  box?: string
  position?: BoxPosition
  revision?: Revision
  change?: Change
  as?: boolean
}
export function pack(t: Tab): WireTab {
  const { playheads, ...s } = t.sheet
  playheads.flush()
  return { pinned: t.pinned, sheet: { ...s, positions: playheads.snapshot() } }
}
export function unpack(t: WireTab): Tab {
  const { positions, ...s } = t.sheet
  const playheads = new Playheads(s.path)
  playheads.restore(positions)
  return { pinned: t.pinned, sheet: { ...s, playheads } }
}
export const sameFile = (a: string, b: string) =>
  !!a && !!b && a.replaceAll('/', '\\').toLowerCase() === b.replaceAll('/', '\\').toLowerCase()
const focusWindow = (label: string, close = false) => invoke<void>('tab_focus', { label, close })
export const hitWindow = () => invoke<[string, number, number] | null>('tab_hit')
export type Grip = [number, number]

// One no-activate native preview per gesture. The OS continues to own window
// drags. Main-window tabs use pointer capture for reordering and tear-off.
export function dragPreview(
  tab: Tab,
  grip: Grip,
  width: number,
  report?: (end: boolean, x: number | null) => void,
  title = tab.sheet.title,
) {
  const id = uid()
  const updates = new Channel<[boolean, number | null]>()
  let stopped = false
  updates.onmessage = ([end, x]) => {
    if (stopped) return
    stopped = end
    report?.(end, x)
  }
  const badge = {
    ...menuColors(),
    title,
    dirty: tab.sheet.dirty,
    pinned: tab.pinned,
    grip,
    width,
    animate: !window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  }
  void invoke('tab_drag', { id, badge, updates }).catch(() => updates.onmessage([true, null]))
  return () => {
    if (stopped) return
    stopped = true
    void invoke('end_tab_drag', { id })
  }
}
export function insertion(x: number) {
  const list = Array.from(document.querySelectorAll<HTMLElement>('.projectTab'))
  const at = list.findIndex((el) => {
    const r = el.getBoundingClientRect()
    return x < r.left + r.width / 2
  })
  return at < 0 ? list.length : at
}
export function moveTab<T extends { pinned: boolean }>(list: T[], tab: T, index: number) {
  const from = list.indexOf(tab)
  if (from >= 0) list.splice(from, 1)
  if (from >= 0 && from < index) index--
  const pinned = list.filter((t) => t.pinned).length
  list.splice(tab.pinned ? Math.min(pinned, index) : Math.max(pinned, index), 0, tab)
}
export const tabEntry = (tab: Tab): Entry => ({
  doc: tab.sheet.doc,
  path: tab.sheet.path,
  pinned: tab.pinned,
})
// One editor per window. Inactive sheets keep immutable board references (including
// identity of the save point) and plain UI state, never a second mounted editor.
export class Tabs {
  editor!: Editor
  list: Tab[] = []
  active!: Tab
  closed: Tab[] = []
  children = new Map<string, Entry>()
  channel?: BroadcastChannel
  enabled = false
  locked = false
  pending = false
  booting = true
  dockAt?: number
  dragging = false
  private record = ''
  private polling = false
  private queue: string[] = []
  private count = 1
  private handshake?: { to: string; tab: Tab; timer: number; box?: string }
  private linked = new Map<string, { tab: Tab; key: string }>()
  private revisions = new WeakMap<Tab, Revision>()
  linkedKey?: string
  private pendingEdit?: string
  private saveRequest?: (saved: boolean) => void
  private confirmations = new Map<string, (ok: boolean) => void>()
  private frozen = false
  private shuttingDown = false
  // Tab-strip order is independent of document ownership and storage.
  private order: string[] = []
  get views() {
    const views = this.list.flatMap(viewsOf)
    if (!this.order.length && views.length === this.list.length) return views
    const remaining = new Map(views.map((v) => [viewId(v), v]))
    const ordered: TabView[] = []
    for (const id of this.order) {
      const v = remaining.get(id)
      if (v) ordered.push(v)
      remaining.delete(id)
    }
    for (const v of remaining.values()) ordered.push(v)
    const pinned = (v: TabView) => !v.key && v.owner.pinned
    return [...ordered.filter(pinned), ...ordered.filter((v) => !pinned(v))]
  }
  get activeKey() {
    return this.active.sheet.boxViews?.active ?? ''
  }
  get bar() {
    if (this.list.some((t) => t.sheet.boxViews)) return true
    return (
      this.enabled &&
      !detached &&
      (!this.editor.options.hideSingleTab || this.list.length > 1 || this.dockAt !== undefined)
    )
  }
  get canDisable() {
    return !detached && !this.children.size && this.list.length === 1 && !this.locked
  }
  get busy() {
    return this.locked || this.pending || this.frozen
  }
  get index() {
    return this.list.indexOf(this.active)
  }
  bind(editor: Editor, s: Sheet) {
    this.editor = editor
    if (!this.active) {
      this.list = [(this.active = { sheet: s, pinned: false })]
      this.enabled = detached || editor.options.tabs
    } else if (this.active.sheet.project === s.project || !this.enabled) this.active.sheet = s
  }
  clearLockedExpansion() {
    for (const tab of [...this.list, ...this.closed]) tab.sheet.lockedExpansion = undefined
  }
  persist() {
    if (!desktop || !this.enabled || this.booting || this.handshake || this.pending || this.shuttingDown)
      return
    if (this.linkedKey) return
    if (detached) {
      const entry = tabEntry(this.active)
      const str = JSON.stringify(entry)
      if (this.record !== str) {
        this.record = str
        this.post(main, 'entry', { entry })
      }
      return
    }
    const docs = [...this.list.map(tabEntry), ...this.children.values()].filter((e) => e.doc)
    const entries = docs.map((e) => [e.doc, e.pinned])
    const active = Math.max(
      0,
      docs.findIndex((e) => e.doc === this.active.sheet.doc),
    )
    const str = JSON.stringify({ entries, active })
    if (this.record === str) return
    this.record = str
    void invoke('tab_record', { entries, active }).catch(this.editor.error)
  }
  post(to: string, type: string, message: Partial<Message> = {}) {
    this.channel?.postMessage({ to, type, from: label, ...message })
  }
  async mode(enable: boolean) {
    if (detached || (this.enabled === enable && !this.booting)) return
    try {
      if (desktop) await invoke('tab_mode', { enabled: enable })
      this.enabled = enable
      this.record = ''
      if (!enable) this.closed = []
      this.editor.refresh()
    } catch {
      this.enabled = false
      this.editor.disable()
      this.editor.error(tr('Close other GoRef instances to enable tab mode.'))
    }
  }
  async start() {
    if (desktop) {
      const name = await invoke<string>('tab_channel')
      this.channel = new BroadcastChannel('goref-' + name)
      this.channel.onmessage = (e) => {
        const msg = e.data as Message
        if (msg.to === label) void this.receive(msg).catch(this.editor.error)
      }
    }
    if (detached) {
      this.locked = true
      this.post(main, 'ready')
      return
    }
    await this.mode(this.editor.options.tabs)
    if (desktop && this.enabled) {
      const { restoreTabs, blank } = this.editor.options
      const data = await invoke<Session>('tab_start', { restore: restoreTabs && !blank })
      if (data.files.length) {
        await this.openMany(
          data.files.map((f) => f[0]),
          false,
          data,
        )
      } else if (!blank && !restoreTabs) await this.last()
      else if (!blank && !localStorage.getItem('goref-tabs-used')) await this.last()
      localStorage.setItem('goref-tabs-used', '1')
    }
    this.booting = false
    this.editor.refresh()
    this.persist()
  }
  private async last() {
    const [last] = await invoke<string[]>('recent_projects', { clear: false })
    if (last) await this.openMany([last], true)
  }
  connect() {
    let stop: (() => void) | undefined
    let gone = false
    if (desktop && !detached)
      void listen<string>('sheet-closed', (e) => {
        this.forgetLink(e.payload)
        if (!this.children.delete(e.payload)) return
        this.dockAt = undefined
        for (const done of this.confirmations.values()) done(false)
        this.confirmations.clear()
        this.editor.refresh()
        this.persist()
        this.release()
      }).then((f) => {
        if (gone) f()
        else stop = f
      })
    void this.start().catch((e) => {
      this.booting = false
      this.editor.error(e)
    })
    const timer = desktop && !detached ? window.setInterval(() => void this.poll(), 400) : 0
    return () => {
      gone = true
      stop?.()
      clearInterval(timer)
      this.channel?.close()
    }
  }
  private async poll() {
    if (
      this.polling ||
      this.booting ||
      this.dragging ||
      this.dockAt !== undefined ||
      !this.enabled ||
      this.busy ||
      !this.editor.ready()
    )
      return
    this.polling = true
    try {
      const paths = await invoke<string[] | null>('tab_inbox')
      if (paths) this.queue.push(...paths)
      if (this.queue.length && this.prepare()) await this.openMany(this.queue.splice(0))
    } finally {
      this.polling = false
    }
  }
  prepare() {
    if (this.busy || !this.editor.ready()) return false
    flushSync(() => this.editor.finish())
    return this.editor.ready()
  }
  private show(tab: Tab) {
    if (!this.list.includes(tab)) return
    this.active.sheet.playheads.flush()
    this.active = tab
    flushSync(() => {
      this.editor.apply(tab.sheet)
      this.editor.refresh()
    })
  }
  select(tab: Tab) {
    if (tab !== this.active && this.prepare()) this.show(tab)
  }
  selectView(tab: Tab, key: string) {
    if ((tab === this.active && key === this.activeKey) || !this.list.includes(tab) || !this.prepare()) return
    if (tab !== this.active) this.show(tab)
    // show() binds the destination editor synchronously.
    if (key !== this.activeKey) this.editor.showBox(key)
  }
  closeView(tab: Tab, key: string) {
    if (!key) return void this.close([tab])
    if (this.busy) return
    if (tab === this.active) return this.editor.closeBox(key)
    const sheet = tab.sheet
    const views = sheet.boxViews
    if (!views?.positions.has(key)) return
    const positions = new Map(views.positions)
    positions.delete(key)
    const active = views.active === key ? '' : views.active
    const saved = positions.get(active)
    if (saved) positions.set(active, undefined)
    tab.sheet = { ...sheet, ...saved, boxViews: positions.size > 1 ? { active, positions } : undefined }
    this.editor.refresh()
  }
  private add(tab: Tab, at = this.list.length, replace = false) {
    const s = this.active.sheet
    if (
      replace &&
      this.list.length === 1 &&
      !this.active.pinned &&
      !s.dirty &&
      !s.board.items.length &&
      !s.path
    )
      this.list = []
    moveTab(this.list, tab, at)
    this.show(tab)
  }
  create(separate = false) {
    if (detached) {
      this.post(main, separate ? 'separate' : 'new')
      return
    }
    if (!this.prepare()) return
    const s = this.editor.create()
    s.board.name = s.title = tr('Untitled project') + ' ' + ++this.count
    const tab = { sheet: s, pinned: false }
    if (separate && desktop) void this.detach(tab, undefined, true)
    else this.add(tab)
  }
  // Browser drafts use a stable ID independent of their filename. Two
  // downloads called Untitled.goref can be different projects.
  openBrowser(board: Board, project: string, pinned: boolean, fileName = '', recovered = false) {
    if (desktop) return
    const existing = this.list.find((t) => t.sheet.project === project)
    if (existing) {
      this.show(existing)
      return
    }
    this.closed = this.closed.filter((t) => t.sheet.project !== project)
    const sheet = this.editor.create({ board, doc: '', path: fileName, mode: 'copy' })
    sheet.project = project
    sheet.playheads = new Playheads(fileName || project)
    if (!this.enabled) this.list = []
    this.add({ sheet, pinned, recovered }, this.list.length, true)
  }
  private existing(path: string) {
    const opened = this.list.find((t) => sameFile(t.sheet.path, path))
    if (opened) {
      this.show(opened)
      return true
    }
    for (const [child, doc] of this.children)
      if (sameFile(doc.path, path)) {
        void focusWindow(child).catch(this.editor.error)
        return true
      }
    return false
  }
  async openMany(files: (File | string | undefined)[], recent = false, session?: Session) {
    if (detached) {
      if (!files[0]) this.post(main, 'open')
      else
        this.post(main, recent ? 'recent' : 'paths', {
          paths: files.filter((f): f is string => typeof f === 'string'),
        })
      return
    }
    if (!this.prepare()) return
    this.pending = true
    this.editor.refresh()
    let selected: Tab | undefined
    try {
      for (const [index, file] of files.entries()) {
        try {
          if (typeof file === 'string' && this.existing(file)) continue
          const info = await load(file, recent)
          if (!info || this.existing(info.path)) continue
          const t = { sheet: this.editor.create(info), pinned: session?.files[index]?.[1] ?? false }
          this.add(t, this.list.length, true)
          if (index === session?.active) selected = t
          if (!session || index === session.active) this.editor.recent(info.doc)
        } catch (e) {
          this.editor.error(e)
        }
      }
      if (selected) this.show(selected)
    } finally {
      this.pending = false
      this.editor.refresh()
      this.persist()
    }
  }
  reorder(tab: Tab, at: number, key = '') {
    if (this.busy) return
    const views = this.views.map((v) => ({ ...v, pinned: !v.key && v.owner.pinned }))
    const target = views.find((v) => v.owner === tab && v.key === key)
    if (!target) return
    moveTab(views, target, at)
    this.order = views.length === this.list.length ? [] : views.map(viewId)
    this.list = views.filter((v) => !v.key).map((v) => v.owner)
    this.editor.refresh()
  }
  pin(tab: Tab) {
    if (!this.list.includes(tab) || this.busy) return
    tab.pinned = !tab.pinned
    this.reorder(tab, tab.pinned ? this.views.length : 0)
  }
  reopen() {
    if (detached) {
      this.post(main, 'reopen')
      return
    }
    if (!this.prepare()) return
    const tab = this.closed.pop()
    if (!tab || (!webBuild && this.existing(tab.sheet.path))) return
    this.add(tab, this.list.length, true)
  }
  release() {
    if (this.children.size || detached || this.handshake) return
    const keep = new Map<string, Item>()
    for (const { sheet: s } of [...this.list, ...this.closed]) {
      for (const b of [s.board, s.saved, ...s.past, ...s.future])
        for (const a of b.items) if (a.asset) keep.set(a.asset.id, a)
    }
    this.editor.release([...keep.values()])
  }
  private remove(targets: Tab[], remember: boolean) {
    const next = this.list.slice(this.index + 1).find((t) => !targets.includes(t))
    this.list = this.list.filter((t) => !targets.includes(t))
    for (const tab of targets) {
      const s = tab.sheet
      s.playheads.flush()
      const browser = webBuild
      if (remember && (browser || !s.dirty || s.doc || s.path)) {
        // A web tab keeps the local recovery copy, not just the last download.
        s.past = []
        s.future = []
        if (s.dirty && !browser)
          tab.sheet = this.editor.create({
            board: { ...s.saved, canvas: s.savedCanvas },
            path: s.path,
            doc: s.doc,
            mode: s.savedMode,
          })
        this.closed.push(tab)
      }
    }
    this.closed = this.closed.slice(-10)
    if (!this.list.length) this.list.push({ sheet: this.editor.create(), pinned: false })
    if (!this.list.includes(this.active)) this.show(next ?? this.list.at(-1)!)
    this.editor.refresh()
    this.release()
  }
  private confirmChild(name: string) {
    const token = uid()
    return new Promise<boolean>((resolve) => {
      this.confirmations.set(token, resolve)
      this.post(name, 'confirm', { token })
    })
  }
  // Validate one document at a time. Only commit a batch after every prompt
  // has succeeded. A cancelled Save As or failed write also aborts the batch.
  async close(targets: Tab[], exit = false, after?: () => void) {
    if (!targets.length || !this.prepare()) return
    if (this.linkedKey) {
      this.sync()
      this.locked = true
      this.post(main, 'close-link')
      return
    }
    const start = this.active
    const links = [...this.linked].filter(([, link]) => targets.includes(link.tab))
    this.locked = true
    this.editor.refresh()
    try {
      // Flush pending text in every linked editor before asking about its owner.
      for (const [name] of links) if (!(await this.confirmChild(name))) return
      for (const tab of targets) {
        if (!tab.sheet.dirty) continue
        if (tab !== this.active) this.show(tab)
        if (!(await this.editor.ask())) return
        flushSync(() => this.editor.refresh())
      }
      if (exit || detached || after) {
        for (const name of this.children.keys()) {
          if (!this.linked.has(name) && !(await this.confirmChild(name))) return
        }
        this.persist()
        if (after) {
          for (const [name] of links) await this.closeLink(name)
          after()
          return
        }
        this.active.sheet.playheads.flush()
        this.shuttingDown = true
        if (!detached) {
          for (const name of this.children.keys()) await focusWindow(name, true)
        }
        await win?.destroy()
      } else {
        for (const [name] of links) await this.closeLink(name)
        if (!targets.includes(start)) this.show(start)
        this.remove(targets, true)
      }
    } catch (e) {
      this.shuttingDown = false
      this.editor.error(e)
    } finally {
      for (const name of this.children.keys()) this.post(name, 'resume')
      this.locked = false
      this.editor.refresh()
    }
  }
  run(tab: Tab, fn: () => void) {
    this.select(tab)
    if (!this.busy && this.active === tab) fn()
  }
  context(tab: Tab, key = ''): Command[] {
    const hint = (action: Shortcut) => binding(this.editor.options.shortcuts, action)
    if (key)
      return [
        [tr('Save'), () => this.run(tab, () => void this.editor.save(false)), hint('save'), false, 'save'],
        [
          tr('Save as…'),
          () => this.run(tab, () => void this.editor.save(true)),
          hint('saveAs'),
          false,
          'saveAs',
        ],
        ...(desktop && !detached
          ? [
              [
                tr('Move to separate window'),
                () => void this.detach(tab, undefined, false, key),
                'Ctrl+Shift+M',
                false,
                'newWindow',
              ] as Command,
            ]
          : []),
        null,
        [tr('Close tab'), () => this.closeView(tab, key), hint('closeTab'), false, 'close'],
      ]
    const s = tab.sheet
    const at = this.list.indexOf(tab)
    const close = (
      key: Parameters<typeof tr>[0],
      glyph: NonNullable<Command>[4],
      test: (t: Tab, i: number) => boolean,
    ): Command => {
      const group = this.list.filter((t, i) => !t.pinned && test(t, i))
      return [tr(key), () => void this.close(group), '', !group.length, glyph]
    }
    return [
      [tr('New tab'), () => this.create(), hint('newTab'), false, 'add'],
      [tr('Reopen closed tab'), () => this.reopen(), hint('reopen'), !this.closed.length, 'recent'],
      null,
      [tr('Save'), () => this.run(tab, () => void this.editor.save(false)), hint('save'), false, 'save'],
      [
        tr('Save as…'),
        () => this.run(tab, () => void this.editor.save(true)),
        hint('saveAs'),
        false,
        'saveAs',
      ],
      [
        tr('Rename project…'),
        () => this.run(tab, () => this.editor.rename()),
        hint('rename'),
        this.editor.options.editLocked,
        'rename',
      ],
      [tr(tab.pinned ? 'Unpin tab' : 'Pin tab'), () => this.pin(tab), '', false, 'pin', tab.pinned],
      ...(desktop
        ? [
            [
              tr('Move to separate window'),
              () => void this.detach(tab),
              'Ctrl+Shift+M',
              this.hasLinks(tab),
              'newWindow',
            ] as Command,
            [
              tr('Show in File Explorer'),
              () => void invoke('tab_reveal', { doc: s.doc }).catch(this.editor.error),
              '',
              !s.doc,
              'folder',
            ] as Command,
          ]
        : []),
      [
        tr('Copy file path'),
        () => void navigator.clipboard.writeText(s.path).catch(this.editor.error),
        '',
        !s.path,
        'duplicate',
      ],
      null,
      [tr('Close tab'), () => void this.close([tab]), hint('closeTab'), false, 'close'],
      close('Close other tabs', 'closeOthers', (t) => t !== tab),
      close('Close tabs to the right', 'closeRight', (_, i) => i > at),
      close('Close tabs to the left', 'closeLeft', (_, i) => i < at),
      close('Close saved tabs', 'closeSaved', (t) => !t.sheet.dirty),
      close('Close all tabs', 'closeAll', () => true),
    ]
  }
  shortcut(key: string, shift: boolean) {
    if (!this.enabled && !this.bar) return false
    if (key === 'm' && shift && desktop && (this.enabled || this.activeKey))
      detached ? this.merge() : void this.detach(this.active, undefined, false, this.activeKey)
    else if (key === 't' && this.enabled) shift ? this.reopen() : this.create()
    else if (key === 'w' && (this.enabled || this.activeKey)) this.closeView(this.active, this.activeKey)
    else if (
      (!detached || this.bar) &&
      (['tab', 'pageup', 'pagedown'].includes(key) || /^[1-9]$/.test(key))
    ) {
      const views = this.views
      const i = views.findIndex((v) => v.owner === this.active && v.key === this.activeKey)
      const previous = key === 'pageup' || (key === 'tab' && shift)
      const dest =
        views[/^[1-9]$/.test(key) ? Number(key) - 1 : (i + (previous ? -1 : 1) + views.length) % views.length]
      if (dest) this.selectView(dest.owner, dest.key)
    } else return false
    return true
  }
  private abortTransfer() {
    const task = this.handshake
    if (!task) return
    clearTimeout(task.timer)
    this.handshake = undefined
    if (!detached) void focusWindow(task.to, true).catch(() => {})
    this.locked = false
    this.editor.refresh()
    this.editor.error(tr('Window transfer failed. The original is still open.'))
  }
  private beginTransfer(to: string, tab: Tab, box?: string) {
    this.locked = true
    this.handshake = { to, tab, box, timer: window.setTimeout(() => this.abortTransfer(), 15000) }
    this.editor.refresh()
  }
  async detach(tab: Tab, dropAt?: [number, number, ...Grip], blank = false, box = '') {
    if (!desktop || detached || !this.prepare() || (!blank && !this.list.includes(tab))) return
    if (box) {
      if (!tab.sheet.boxViews?.positions.has(box) || this.focusBox(tab, box)) return
    } else if (this.hasLinks(tab)) return
    const to = 'sheet-' + uid()
    this.beginTransfer(to, tab, box)
    try {
      await invoke('tab_window', { label: to, dropAt: dropAt ?? null })
    } catch {
      this.abortTransfer()
    }
  }
  merge(at?: number) {
    if (!detached || !this.prepare()) return
    this.beginTransfer(main, this.active)
    if (this.linkedKey) this.post(main, 'merge', { position: position(this.active.sheet), at })
    else this.post(main, 'merge', { tab: pack(this.active), at })
  }
  startWindowDrag(grip: Grip) {
    if (!detached || !win || this.busy) return
    const clear = () => {
      this.dragging = false
      this.editor.refresh()
      this.post(main, 'dock')
    }
    this.dragging = true
    this.editor.refresh()
    const size = document.createElement('canvas').getContext('2d')
    const caption = document.querySelector('.caption')
    if (size && caption) size.font = getComputedStyle(caption).font
    const width =
      (size?.measureText(this.active.sheet.title).width ?? 88) + 44 + (this.active.pinned ? 17 : 0)
    const stop = dragPreview(this.active, grip, width, (end, x) => {
      if (!end) this.post(main, 'dock', { at: x ?? undefined })
      else {
        if (x !== null) this.merge(x)
        clear()
      }
    })
    void win.startDragging().catch(() => {
      stop()
      clear()
    })
  }
  copyHere(items: Item[], point?: Point) {
    const ids = items.flatMap((a) => (a.asset ? [a.asset.id] : []))
    if (!desktop || !ids.length) {
      this.editor.paste(items, point)
      return
    }
    const dest = this.active
    void invoke<Record<string, string>>('tab_copy_media', { ids })
      .then((keys) => {
        if (dest !== this.active || this.busy || !this.editor.ready()) return
        this.editor.paste(rebindMedia(items, keys), point)
      })
      .catch(this.editor.error)
  }
  hasLinks(tab: Tab) {
    for (const link of this.linked.values()) if (link.tab === tab) return true
    return false
  }
  focusBox(tab: Tab, key: string) {
    for (const [name, link] of this.linked) {
      if (link.tab !== tab || link.key !== key) continue
      void focusWindow(name).catch(this.editor.error)
      return true
    }
    return false
  }
  private revision(tab: Tab) {
    const current = this.revisions.get(tab)
    if (current && (this.hasLinks(tab) || this.linkedKey)) return current
    const first = { version: uid(), data: snapshot(tab.sheet) }
    this.revisions.set(tab, first)
    return first
  }
  // One owner orders edits and handles writes. A second view never registers
  // a duplicate recent file, session entry or close prompt.
  sync() {
    const tab = this.active
    if (!this.linkedKey && !this.hasLinks(tab)) return
    const previous = this.revision(tab)
    if (!changed(previous.data, tab.sheet)) return
    const data = snapshot(tab.sheet)
    const change = encodeChange(previous, data)
    const revision = { version: change.version, data }
    this.revisions.set(tab, revision)
    if (this.linkedKey) {
      this.pendingEdit = change.version
      this.post(main, 'edit', { change })
    } else this.broadcast(tab, revision, change)
  }
  private broadcast(tab: Tab, revision: Revision, change?: Change, sender?: string, token?: string) {
    for (const [name, link] of this.linked) {
      if (link.tab !== tab) continue
      if (!revision.data.board.items.some((a) => a.id === link.key && a.kind === 'box')) {
        void this.closeLink(name).catch(this.editor.error)
        continue
      }
      if (name === sender && change) this.post(name, 'document', { token })
      else
        this.post(name, 'document', {
          change,
          revision: change ? undefined : revision,
          token: name === sender ? token : undefined,
        })
    }
  }
  private accept(tab: Tab, revision: Revision) {
    this.revisions.set(tab, revision)
    const data = snapshot(revision.data)
    tab.sheet = { ...tab.sheet, ...data }
    if (tab === this.active) flushSync(() => this.editor.syncDocument(data))
    else this.editor.refresh()
  }
  private forgetLink(name: string) {
    const link = this.linked.get(name)
    if (!link) return
    this.linked.delete(name)
    if (!this.hasLinks(link.tab)) this.revisions.delete(link.tab)
  }
  private async closeLink(name: string) {
    await focusWindow(name, true)
    this.forgetLink(name)
    this.children.delete(name)
    this.editor.refresh()
  }
  saveOwner(as: boolean) {
    if (this.saveRequest) return Promise.resolve(false)
    this.sync()
    this.pending = true
    this.editor.refresh()
    return new Promise<boolean>((resolve) => {
      this.saveRequest = resolve
      this.post(main, 'save-owner', { as })
    })
  }
  private ownerMessage(msg: Message) {
    const { type, token, change } = msg
    if (type === 'document') {
      // Do not overwrite local commits still in flight. The owner acknowledges
      // them in channel order and returns a fresh snapshot after a rebase.
      if (this.pendingEdit && token !== this.pendingEdit) return
      this.pendingEdit = undefined
      if (msg.revision) this.accept(this.active, msg.revision)
      else if (change) this.accept(this.active, decodeChange(this.revision(this.active), change))
    } else if (type === 'saved') {
      this.pending = false
      this.saveRequest?.(!!msg.ok)
      this.saveRequest = undefined
      this.editor.refresh()
    }
  }
  private async linkedMessage(msg: Message, tab: Tab, key: string) {
    const { from, type, change, at } = msg
    if (type === 'edit' && change) {
      const prev = this.revision(tab)
      let revision: Revision
      try {
        revision = decodeChange(prev, change)
      } catch (e) {
        this.post(from, 'document', { revision: prev, token: change.version })
        this.editor.error(e)
        return
      }
      this.accept(tab, revision)
      this.broadcast(
        tab,
        revision,
        revision.version === change.version ? change : undefined,
        from,
        change.version,
      )
    } else if (type === 'save-owner') {
      let ok = false
      const start = this.active
      try {
        if (!this.prepare()) return
        if (start !== tab) this.show(tab)
        ok = await this.editor.save(!!msg.as)
        this.sync()
      } finally {
        if (start !== tab && this.active === tab) this.show(start)
        this.post(from, 'saved', { ok })
      }
    } else if (type === 'merge') {
      this.dockAt = undefined
      if (!this.prepare()) {
        this.post(from, 'retry')
        return
      }
      const index = at === undefined ? this.views.length : insertion(at)
      if (tab !== this.active) this.show(tab)
      flushSync(() => this.editor.showBox(key, msg.position))
      this.reorder(tab, index, key)
      await this.closeLink(from)
      await focusWindow(main)
    } else if (type === 'close-link') await this.closeLink(from)
  }
  private async receive(msg: Message) {
    const { from, type, tab, entry, at } = msg
    if (from === main && detached) {
      if (type === 'adopt' && tab && this.booting) {
        this.list = [unpack(tab)]
        if (msg.box && msg.token) {
          this.linkedKey = msg.box
          this.revisions.set(this.list[0], { version: msg.token, data: snapshot(this.list[0].sheet) })
        }
        this.show(this.list[0])
        this.post(main, 'adopted')
      }
      if (type === 'show') {
        this.booting = this.locked = false
        this.editor.refresh()
        await focusWindow(label)
      }
      if (this.linkedKey) this.ownerMessage(msg)
      if (type === 'retry') this.abortTransfer()
      if (type === 'confirm') {
        if (!this.prepare()) {
          this.post(main, 'confirmed', { token: msg.token, ok: false })
          return
        }
        this.frozen = true
        this.editor.refresh()
        try {
          const ok = !!this.linkedKey || !this.active.sheet.dirty || (await this.editor.ask())
          this.post(main, 'confirmed', { token: msg.token, ok })
        } catch {
          this.post(main, 'confirmed', { token: msg.token, ok: false })
        }
      }
      if (type === 'resume') {
        this.frozen = false
        this.editor.refresh()
      }
    }
    if (type === 'paste' && msg.items && this.prepare()) this.copyHere(msg.items, msg.point)
    if (detached || !from.startsWith('sheet-')) return
    const task = this.handshake
    if (task?.to === from) {
      if (type === 'ready') {
        const wire = pack(task.tab)
        if (task.box) {
          const s = task.tab.sheet
          const view = s.boxViews?.positions.get(task.box) ?? position(s)
          wire.sheet = { ...wire.sheet, ...view, boxViews: undefined }
          wire.pinned = false
          const revision = this.revision(task.tab)
          this.post(from, 'adopt', { tab: wire, box: task.box, token: revision.version })
        } else this.post(from, 'adopt', { tab: wire })
      }
      if (type === 'adopted') {
        clearTimeout(task.timer)
        this.handshake = undefined
        this.locked = false
        if (task.box) {
          this.linked.set(from, { tab: task.tab, key: task.box })
          this.children.set(from, { doc: '', path: '', pinned: false })
          this.closeView(task.tab, task.box)
          this.editor.refresh()
        } else {
          this.children.set(from, tabEntry(task.tab))
          if (this.list.includes(task.tab)) this.remove([task.tab], false)
          else this.editor.refresh()
        }
        this.post(from, 'show')
      }
    }
    if (!this.children.has(from)) return
    const link = this.linked.get(from)
    if (link && ['edit', 'merge', 'save-owner', 'close-link'].includes(type))
      return this.linkedMessage(msg, link.tab, link.key)
    if (type === 'entry' && entry && !link) {
      this.children.set(from, entry)
      this.persist()
    }
    if (type === 'confirmed' && msg.token) {
      this.confirmations.get(msg.token)?.(!!msg.ok)
      this.confirmations.delete(msg.token)
    }
    if (type === 'dock') {
      // A hidden single-tab strip must be measurable on the first hover, even
      // if the pointer stops moving immediately after entering the target.
      if (at !== undefined && !this.bar) {
        this.dockAt = 0
        flushSync(() => this.editor.refresh())
      }
      let index = at === undefined ? undefined : insertion(at)
      if (index !== undefined) {
        const pins = this.list.filter((t) => t.pinned).length
        index = this.children.get(from)?.pinned ? Math.min(pins, index) : Math.max(pins, index)
      }
      if (this.dockAt !== index) {
        this.dockAt = index
        this.editor.refresh()
      }
    }
    if (type === 'merge' && tab) {
      const target = at === undefined ? this.views.length : insertion(at)
      this.dockAt = undefined
      if (!this.prepare()) {
        this.post(from, 'retry')
        return
      }
      this.children.delete(from)
      const incoming = unpack(tab)
      this.add(incoming, this.list.length, true)
      this.reorder(incoming, target)
      await focusWindow(from, true)
      await focusWindow(main)
      return
    }
    if (
      type === 'paths' ||
      type === 'recent' ||
      type === 'open' ||
      type === 'new' ||
      type === 'reopen' ||
      type === 'separate'
    ) {
      await focusWindow(main)
      if (type === 'new' || type === 'separate') this.create(type === 'separate')
      else if (type === 'reopen') this.reopen()
      else if (type === 'open') this.editor.open()
      else if (msg.paths) await this.openMany(msg.paths, type === 'recent')
    }
  }
}
