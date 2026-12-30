import test from 'node:test'
import assert from 'node:assert/strict'
import { Activity, currentItems, location } from '../src/cliActivity.ts'
import { visibleItems } from '../src/inlineBoxes.ts'

const note = { id: 'A', kind: 'text', x: 80, y: 65, w: 100, h: 80, text: 'private' }
const box = { id: 'B', kind: 'box', x: 0, y: 0, w: 80, h: 50, expandedBounds: { x: 0, y: 0, w: 200, h: 180 } }
const child = { ...note, id: 'C', parent: 'B', x: 0, y: 0 }
const far = { ...note, id: 'D', x: 5000 }
const board = { name: 'one', items: [note, box, child, far] }
const sheet = { project: 'p', board, ids: [], view: { x: -40, y: -160, z: 2 }, w: 240, h: 160 }
const fixture = () => {
  const active = { sheet }
  const tabs = { active, activeKey: '', list: [active] }
  const log = new Activity()
  log.observe(tabs)
  const update = (patch) => {
    tabs.active.sheet = { ...tabs.active.sheet, ...patch }
    log.observe(tabs)
  }
  return { log, tabs, update }
}

test('focus scopes use projected Box coordinates, partial intersections and offscreen selections', () => {
  const level = visibleItems(board.items)
  assert.deepEqual(location(sheet).visibleRegion, { x: 20, y: 80, w: 120, h: 80 })
  assert.deepEqual(
    currentItems(sheet, level, 'viewport').map((a) => a.id),
    ['A', 'C'],
  )
  assert.deepEqual(currentItems(sheet, level, 'selection'), [])
  const selected = currentItems({ ...sheet, ids: ['C', 'D'] }, level, 'selection')
  assert.equal(selected.find((a) => a.id === child.id).x, 32)
  assert.equal(child.x, 0)
  assert.ok(selected.includes(far))
  assert.throws(() => currentItems(sheet, level, null))
})

test('CLI changes report edits, reordering, undo and selection without storing values', () => {
  const { log, update } = fixture()
  const start = log.cursor
  const extra = { ...note, id: 'E' }
  const next = { ...board, items: [box, { ...note, x: 10, text: 'another private value' }, child, extra] }
  log.fromCLI(() => update({ board: next, ids: ['A'] }))
  const result = log.since(start)
  const [edit, selection] = result.events
  assert.equal(edit.source, 'cli')
  assert.deepEqual(edit.added, ['E'])
  assert.deepEqual(edit.removed, ['D'])
  assert.deepEqual(edit.updated, [{ id: 'A', fields: ['x', 'text'] }])
  assert.equal(edit.reordered, true)
  assert.equal(edit.truncated, false)
  assert.equal(JSON.stringify(result).includes('private'), false)
  assert.deepEqual(selection.selected, ['A'])
  update({ ids: ['A'] })
  assert.deepEqual(log.since(result.cursor).events, [])
  update({ board, ids: [] })
  const [undo, cleared] = log.since(result.cursor).events
  assert.equal(undo.source, 'editor')
  assert.deepEqual(undo.added, ['D'])
  assert.deepEqual(undo.removed, ['E'])
  assert.deepEqual(cleared.selected, [])
  assert.notEqual(log.cursor, start)
})

test('view motion is coalesced and cursors remain valid for independent readers', () => {
  const { log, update } = fixture()
  const start = log.cursor
  for (let i = 1; i <= 200; i++) update({ view: { x: -i, y: 0, z: 4 } })
  const first = log.since(start)
  assert.equal(first.reset, false)
  assert.equal(first.events.length, 1)
  assert.deepEqual(first.events[0].visibleRegion, { x: 50, y: 0, w: 60, h: 40 })
  update({ w: 400 })
  assert.equal(log.since(first.cursor).events.length, 1)
  assert.equal(log.since(start).events.length, 2)
})

test('switching Box tabs and projects, background edits and closing a project', () => {
  const { log, tabs, update } = fixture()
  tabs.activeKey = 'B'
  update({ scope: 'B', ids: ['C'] })
  assert.equal(log.since().events[0].key, 'B')
  const cursor = log.cursor
  const other = { sheet: { ...sheet, project: 'q' } }
  tabs.list.push(other)
  log.observe(tabs)
  other.sheet = { ...other.sheet, board: { ...board, items: [] } }
  log.observe(tabs)
  tabs.active = other
  tabs.activeKey = ''
  log.observe(tabs)
  const types = log.since(cursor).events.map((e) => e.type)
  assert.deepEqual(types, ['open', 'edit', 'focus', 'selection'])
  tabs.list.pop()
  tabs.active = tabs.list[0]
  log.observe(tabs)
  assert.deepEqual(
    log
      .since(cursor)
      .events.filter((e) => e.project === 'q')
      .map((e) => e.type),
    ['close'],
  )
})

test('bounded batches and expired cursors explicitly signal when to read again', () => {
  const { log, update } = fixture()
  const initial = log.cursor
  const items = Array.from({ length: 200 }, (_, i) => ({ ...note, id: String(i) }))
  update({ board: { ...board, items }, ids: items.map((a) => a.id) })
  for (const e of log.since(initial).events) assert.equal(e.truncated, true)
  for (const a of items) update({ ids: [a.id] })
  assert.equal(log.since().events.length, 96)
  assert.deepEqual(log.since(initial), { cursor: log.cursor, reset: true, events: [] })
  assert.equal(new Activity().since(log.cursor).reset, true)
  assert.throws(() => log.since(''))
  assert.throws(() => log.since(123))
})
