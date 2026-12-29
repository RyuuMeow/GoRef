// Loaded only in the main desktop WebView. All commands go through the same
// editor and media registry used by pointer gestures and file drops.
import { Channel, invoke } from '@tauri-apps/api/core'
import { flushSync } from 'react-dom'
import type { Tabs, Tab, Sheet } from './tabs.ts'
import { arrange, bounds, uid, world, type Board, type Item } from './model.ts'
import type { PreviewPrefs } from './orbit.ts'
import { appendHistory } from './performance.ts'
import { choose, discard, importAssets } from './storage.ts'
import { edits, paintedBounds, check, list, string, number, region, subset, type Args } from './cliEdits.ts'
import { boardCanvas } from './preview.ts'
import { isDocument } from './documents.ts'
import { inspectMedia } from './cliMedia.ts'
import { markdownLines } from './cliRanges.ts'

type Host = {
  tabs: Tabs
  blocked: boolean
  preview: PreviewPrefs
  apply: (b: Board) => void
  select: (ids: string[]) => void
  history: (redo: boolean) => void
}
type Request = { separate: boolean; id: string; cmd: string; arg: Args; access: 'read' | 'edit'; pid: number }
let host: Host
let channel: Channel<Request> | undefined
export function bind(current: Host) {
  host = current
}
export async function connect() {
  if (channel) return
  channel = new Channel<Request>()
  channel.onmessage = async (request) => {
    let response
    try {
      response = await execute(request)
    } catch (error) {
      response = { error: error instanceof Error ? error.message : String(error) }
    }
    await invoke('cli_reply', { id: request.id, response }).catch(() => {}) // permission revoked or window closed
  }
  try {
    await invoke('cli_connect', { channel })
  } catch (error) {
    channel = undefined
    throw error
  }
}

// Board objects are immutable. A revision is valid only in this desktop session.
const revisions = new WeakMap<Board, string>()
function revision(board: Board) {
  if (!revisions.has(board)) revisions.set(board, uid())
  return revisions.get(board)!
}
function summary(s: Sheet) {
  return {
    project: s.project,
    title: s.title,
    revision: revision(s.board),
    savedFile: !!s.path,
    dirty: s.dirty,
    count: s.board.items.length,
    scope: s.scope ?? null,
    selected: s.ids,
  }
}
function describe(a: Item) {
  const { asset, playbackSrc: _, ...item } = a
  if (!asset) return item
  const { name, size, missing, linked } = asset
  return { ...item, asset: { name, size, missing, linked } }
}
function ready() {
  const { tabs, blocked } = host
  check(
    !blocked && !tabs.booting && !tabs.busy && tabs.editor.ready(),
    'Finish the current edit, close dialogs or unlock the board first',
  )
}
function writable(tab: Tab, arg: Args) {
  ready()
  check(host.tabs.list.includes(tab) && tab.sheet.project === arg.project, 'Project closed')
  check(!host.tabs.hasLinks(tab), 'Rejoin detached Box windows before editing')
  check(revision(tab.sheet.board) === arg.revision, 'Board changed. Read the project again.')
}
function publish(tab: Tab, next: Board, step?: 'undo' | 'redo') {
  const { tabs } = host
  const s = tab.sheet
  if (s.scope)
    check(
      next.items.some((a) => a.id === s.scope),
      'Cannot remove the open Box',
    )
  flushSync(() => {
    if (tab === tabs.active) {
      if (step) host.history(step === 'redo')
      else host.apply(next)
    } else {
      const past = step === 'undo' ? s.past.slice(0, -1) : appendHistory(s.past, s.board)
      const future = step === 'undo' ? [...s.future, s.board] : step === 'redo' ? s.future.slice(0, -1) : []
      const dirty =
        next !== s.saved ||
        s.mode !== s.savedMode ||
        JSON.stringify(s.canvas) !== JSON.stringify(s.savedCanvas)
      tab.sheet = {
        ...s,
        board: next,
        past,
        future,
        dirty,
        ids: s.ids.filter((id) => next.items.some((a) => a.id === id && a.parent === s.scope)),
      }
      tabs.editor.refresh()
    }
  })
}
// A concurrent save or tab close normally frees unused media. Keep newly
// registered handles alive until they belong to a board or have been discarded.
let pendingImports = 0
export const importing = () => pendingImports > 0

async function importFiles(tab: Tab, request: Request) {
  const { arg } = request
  const paths = list(arg.paths, 64).map((v) => string(v, 32767))
  const x = number(arg.x ?? 0),
    y = number(arg.y ?? 0)
  const parent = arg.parent == null ? undefined : string(arg.parent)
  if (parent !== undefined)
    check(
      tab.sheet.board.items.some((a) => a.id === parent && a.kind === 'box' && !a.locked),
      'Unknown or locked Box',
    )
  const cols = number(arg.cols ?? 0, 0, 64)
  check(Number.isInteger(cols), 'Invalid column count')
  const assets = await choose(paths)
  let keep = new Set<string>()
  try {
    check(assets.length === paths.length, 'Could not import every file')
    const items = await importAssets(assets, AbortSignal.timeout(60000), () => {}, host.preview)
    const arranged = arrange(items, 'grid', tab.sheet.canvas.gap, cols)
    const r = bounds(arranged)
    const added = arranged.map((a) => ({ ...a, parent, x: x + a.x - r.x, y: y + a.y - r.y }))
    check(await invoke<boolean>('cli_pending', { id: request.id }), 'Session expired')
    writable(tab, arg)
    const b = tab.sheet.board
    publish(tab, { ...b, items: [...b.items, ...added] })
    keep = new Set(added.flatMap((a) => (a.asset ? [a.asset.id] : [])))
    return { ok: true, ...summary(tab.sheet), added: added.map((a) => a.id) }
  } finally {
    await discard(assets.filter((a) => !keep.has(a.id)))
  }
}
async function execute(request: Request) {
  const { cmd, arg, access, pid } = request
  // A busy WebView can receive a queued message after the session has closed.
  if (access === 'edit') check(await invoke<boolean>('cli_pending', { id: request.id }), 'Session expired')
  const { tabs } = host
  check(!tabs.booting, 'Workspace still loading')
  if (cmd === 'tabs')
    return {
      ok: true,
      access,
      pid,
      active: tabs.active.sheet.project,
      key: tabs.activeKey,
      tabs: tabs.views.map(({ owner, key, title }) => ({
        ...summary(owner.sheet),
        title,
        key,
        active: owner === tabs.active && key === tabs.activeKey,
      })),
    }
  if (cmd === 'new' || cmd === 'open') {
    check(access === 'edit' && tabs.enabled, 'Enable editing and tab mode')
    ready()
    if (cmd === 'new') {
      const sheet = tabs.editor.create()
      if (arg.title !== undefined) sheet.board.name = sheet.title = string(arg.title)
      const tab = { sheet, pinned: false }
      tabs.list.push(tab)
      if (arg.background === true) flushSync(() => tabs.editor.refresh())
      else tabs.select(tab)
      return { ok: true, ...summary(tab.sheet) }
    }
    const path = string(arg.path, 32767)
    await tabs.openMany([path])
    const normalize = (p: string) => p.replaceAll('/', '\\').toLowerCase()
    check(normalize(tabs.active.sheet.path) === normalize(path), 'Project could not be opened in this window')
    return { ok: true, ...summary(tabs.active.sheet) }
  }
  const reading = cmd === 'read' || cmd === 'snapshot'
  const tab =
    reading && arg.project === undefined
      ? tabs.active
      : tabs.list.find((t) => t.sheet.project === arg.project)
  check(tab, 'Specify an open project ID from tabs')
  const s = tab.sheet
  if (cmd === 'read')
    return {
      ok: true,
      ...summary(s),
      view: s.view,
      viewport: { w: s.w, h: s.h },
      visibleRegion: { ...world({ x: 0, y: 0 }, s.view), w: s.w / s.view.z, h: s.h / s.view.z },
      canvas: s.canvas,
      items: subset(s.board.items, arg).map(describe),
    }
  if (['markdown', 'frames', 'pages', 'image', 'model'].includes(cmd)) {
    const id = string(arg.id)
    const a = s.board.items.find((a) => a.id === id)
    check(a, 'Unknown object in this project')
    if (cmd === 'markdown') {
      check(a.kind === 'markdown', 'Expected a Markdown object')
      return {
        ok: true,
        project: s.project,
        revision: revision(s.board),
        id,
        ...markdownLines(a.text ?? '', arg),
      }
    }
    return inspectMedia(cmd, a, arg, request.separate, s.canvas)
  }
  if (cmd === 'snapshot') {
    const parent = arg.parent === undefined ? (s.scope ?? null) : arg.parent
    const items = subset(s.board.items, { ...arg, parent }).map((a) => ({ ...a, parent: undefined }))
    check(items.length, 'No objects in this view')
    const frame = arg.region === undefined ? bounds(items.map(paintedBounds)) : region(arg.region)
    const canvas = await boardCanvas(
      { ...s.board, items, canvas: s.canvas },
      tab !== tabs.active,
      Math.round(number(arg.edge ?? 1600, 640, 4096)),
      false,
      frame,
    )
    check(canvas, 'No preview available')
    return { png: canvas.toDataURL('image/png').split(',')[1] }
  }
  check(access === 'edit', 'Read-only access')
  ready()
  if (cmd === 'focus') {
    if (arg.key === undefined) tabs.select(tab)
    else {
      check(
        tabs.views.some((v) => v.owner === tab && v.key === arg.key),
        'Unknown view',
      )
      tabs.selectView(tab, string(arg.key))
    }
    return { ok: true, ...summary(tab.sheet) }
  }
  writable(tab, arg)
  if (cmd === 'import') {
    pendingImports++
    try {
      return await importFiles(tab, request)
    } finally {
      pendingImports--
    }
  }
  if (cmd === 'apply') {
    const { board, added, aliases } = edits(s.board, arg.ops)
    publish(tab, board)
    return { ok: true, ...summary(tab.sheet), added, aliases }
  }
  if (cmd === 'undo' || cmd === 'redo') {
    const b = (cmd === 'undo' ? s.past : s.future).at(-1)
    check(b, 'No history for this action')
    publish(tab, b, cmd)
  } else if (cmd === 'select') {
    check(tab === tabs.active && Array.isArray(arg.ids), 'Select requires an active project and ids')
    const ids = arg.ids.length
      ? subset(s.board.items, { ids: arg.ids, parent: s.scope ?? null }).map((a) => a.id)
      : []
    flushSync(() => host.select(ids))
  } else if (cmd === 'save') {
    const newFormat = [isDocument, (a: Item) => a.kind === 'file'].some(
      (test) => !s.saved.items.some(test) && s.board.items.some(test),
    )
    check(tab === tabs.active && s.path && !newFormat, 'Save this project manually in GoRef first')
    check(await tabs.editor.save(false), 'Save cancelled or failed')
  } else throw Error('Unknown command')
  return { ok: true, ...summary(tab.sheet) }
}
