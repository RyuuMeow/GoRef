import type { Sheet } from './tabs.ts'
import type { Board, Item } from './model.ts'
import { uid } from './model.ts'
import { appendHistory } from './performance.ts'
import { checkParents } from './objects.ts'

// Keep navigation, selection, playback and live gestures local to each window.
// Only committed edits, history and the file's save point travel between them.
export type Shared = Pick<
  Sheet,
  | 'board'
  | 'saved'
  | 'doc'
  | 'path'
  | 'mode'
  | 'savedMode'
  | 'canvas'
  | 'savedCanvas'
  | 'past'
  | 'future'
  | 'title'
  | 'dirty'
>
export function snapshot(s: Shared): Shared {
  const { board, saved, doc, path, mode, savedMode, canvas, savedCanvas, title, dirty } = s
  return {
    board,
    saved,
    doc,
    path,
    mode,
    savedMode,
    canvas,
    savedCanvas,
    title,
    dirty,
    past: [...s.past],
    future: [...s.future],
  }
}
export function changed(a: Shared, b: Shared) {
  return (
    a.board !== b.board ||
    a.saved !== b.saved ||
    a.doc !== b.doc ||
    a.path !== b.path ||
    a.mode !== b.mode ||
    a.savedMode !== b.savedMode ||
    a.canvas !== b.canvas ||
    a.savedCanvas !== b.savedCanvas
  )
}
type PackedBoard = number | (Omit<Board, 'items'> & { items: (Item | string)[] })
export type Change = {
  base: string
  version: string
  state: Omit<Shared, 'board' | 'saved' | 'past' | 'future'>
  board: PackedBoard
  saved: PackedBoard
  past: PackedBoard[]
  future: PackedBoard[]
  removed: string[]
  renamed: boolean
  preferences: boolean
}
export type Revision = { version: string; data: Shared }
const boards = (s: Shared) => [s.board, s.saved, ...s.past, ...s.future]

// Reuse immutable boards and unchanged items by reference. In particular,
// moving one PDF must not send every Markdown string or undo snapshot again.
export function encodeChange(prev: Revision, next: Shared): Change {
  const { board, saved, past, future, ...state } = next
  const refs = boards(prev.data)
  const before = new Map(prev.data.board.items.map((a) => [a.id, a]))
  const after = new Set(board.items.map((a) => a.id))
  const cache = new Map<Board, PackedBoard>()
  function pack(b: Board): PackedBoard {
    const i = refs.indexOf(b)
    if (i >= 0) return i
    if (!cache.has(b)) cache.set(b, { ...b, items: b.items.map((a) => (before.get(a.id) === a ? a.id : a)) })
    return cache.get(b)!
  }
  return {
    base: prev.version,
    version: uid(),
    state,
    board: pack(board),
    saved: pack(saved),
    past: past.map(pack),
    future: future.map(pack),
    removed: [...before.keys()].filter((id) => !after.has(id)),
    renamed: board.name !== prev.data.board.name,
    preferences: next.canvas !== prev.data.canvas || next.mode !== prev.data.mode,
  }
}
export function decodeChange(prev: Revision, change: Change): Revision {
  const refs = boards(prev.data)
  const local = new Map(prev.data.board.items.map((a) => [a.id, a]))
  const cache = new Map<PackedBoard, Board>()
  function unpack(b: PackedBoard): Board {
    if (typeof b === 'number') return refs[b]
    if (!cache.has(b))
      cache.set(b, { ...b, items: b.items.map((a) => (typeof a === 'string' ? local.get(a)! : a)) })
    return cache.get(b)!
  }
  if (change.base !== prev.version) {
    // The owner committed another edit while the child was sending its
    // changes. Preserve unrelated items and the latest file/save identity.
    const current = prev.data
    if (typeof change.board === 'number') return prev
    for (const id of change.removed) local.delete(id)
    for (const a of change.board.items) if (typeof a !== 'string') local.set(a.id, a)
    const items = [...local.values()]
    checkParents(items)
    const board = { ...current.board, items, name: change.renamed ? change.board.name : current.board.name }
    const data = {
      ...current,
      board,
      dirty: true,
      past: appendHistory(current.past, current.board),
      future: [],
    }
    if (change.preferences) {
      data.canvas = change.state.canvas
      data.mode = change.state.mode
    }
    if (change.renamed && !data.path) data.title = board.name
    return { version: uid(), data }
  }
  const data = {
    ...change.state,
    board: unpack(change.board),
    saved: unpack(change.saved),
    past: change.past.map(unpack),
    future: change.future.map(unpack),
  }
  return { version: change.version, data }
}
