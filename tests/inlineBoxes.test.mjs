import test from 'node:test'
import assert from 'node:assert/strict'
import { inlineBoxes } from '../src/inlineBoxes.ts'
import { bounds, rect } from '../src/model.ts'

function sample() {
  const outer = { id: 'outer', kind: 'box', ...rect(70, -120, 200, 132) }
  const nested = { id: 'inner', kind: 'box', parent: 'outer', ...rect(-600, -40, 200, 132) }
  const note = { id: 'note', kind: 'markdown', parent: 'inner', text: 'A', ...rect(-32, 23, 240, 160) }
  const locked = { id: 'locked', kind: 'image', parent: 'outer', locked: true, ...rect(-90, -300, 250, 160) }
  const hidden = { id: 'hidden', kind: 'text', parent: 'closed', ...rect(5, 12, 260, 140) }
  const other = { id: 'closed', kind: 'box', ...rect(1200, 10, 200, 132) }
  const board = [outer, nested, note, locked, other, hidden]
  const contents = new Map([
    ['outer', [locked, nested]],
    ['inner', [note]],
    ['closed', [hidden]],
  ])
  const expanded = new Map([
    ['outer', bounds([locked, nested])],
    ['inner', bounds([note])],
  ])
  const canvas = inlineBoxes([outer, other], contents, expanded)
  return { board, contents, expanded, canvas, outer, nested, note, locked, other, hidden }
}
const find = (list, id) => list.find((a) => a.id === id)
test('nested editing maps back to local coordinates without modifying a hidden sibling or locked item', () => {
  const { board, canvas, note, locked, hidden } = sample()
  const { level } = canvas
  assert.equal(level.length, 5)
  assert.equal(canvas.at(find(level, 'note')), 'inner')
  const written = canvas.write(
    board,
    level.map((a) => (a.id === 'note' ? { ...a, x: a.x + 47, y: a.y - 12, text: 'B' } : a)),
  )
  assert.deepEqual(find(written, 'note'), { ...note, text: 'B', x: note.x + 47, y: note.y - 12 })
  assert.equal(find(written, 'locked'), locked)
  assert.equal(find(written, 'hidden'), hidden)
  assert.equal(note.text, 'A')
  assert.equal(written.length, board.length)
})
test('a moving Box carries nested canvases without a double translation or a drop into itself', () => {
  const { board, canvas, outer } = sample()
  const { level } = canvas
  const ids = canvas.rootsOnly(new Set(['outer', 'inner', 'note']))
  assert.deepEqual([...ids], ['outer'])
  assert.equal(canvas.at(find(level, 'note'), ids), undefined)
  assert.equal(canvas.within('inner', ids), true)
  const moved = level.map((a) => (a.id === outer.id ? { ...a, x: a.x - 83, y: a.y + 71 } : a))
  const { items, frames } = canvas.preview(moved)
  for (const id of ['note', 'inner', 'outer', 'locked']) {
    assert.equal(find(items, id).x, find(level, id).x - 83)
    assert.equal(find(items, id).y, find(level, id).y + 71)
  }
  assert.equal(frames.get('inner').area.x, canvas.panels.get('inner').area.x - 83)
  const saved = canvas.write(board, moved, { ids })
  for (const a of board) if (a !== outer) assert.equal(find(saved, a.id), a)
})
test('moves between nested canvases and back to the parent preserve the actual drop position', () => {
  const { board, canvas, outer, other, expanded, note } = sample()
  const target = canvas.panels.get('outer')
  const p = { x: target.origin.x - 330, y: target.origin.y - 120 }
  const update = canvas.level.map((a) => (a.id === note.id ? { ...a, ...p } : a))
  const moved = canvas.write(board, update, { ids: new Set(['note']), parent: canvas.at(p) })
  assert.equal(find(moved, 'note').parent, 'outer')
  const again = inlineBoxes(
    [outer, other],
    new Map([['outer', moved.filter((a) => a.parent === 'outer')]]),
    expanded,
  )
  assert.deepEqual(find(again.level, 'note'), { ...note, ...p, parent: 'outer' })
  const outside = again.write(
    moved,
    again.level.map((a) => (a.id === note.id ? { ...a, x: -840 } : a)),
    { ids: new Set(['note']) },
  )
  assert.equal(find(outside, 'note').parent, undefined)
  assert.equal(find(outside, 'note').x, -840)
})
test('new items in the expanded area use the correct parent, including an empty Box', () => {
  const { board, contents, outer, other } = sample()
  const canvas = inlineBoxes([outer, other], contents, new Map([['inner', rect(0, 0, 0, 0)]]), 'outer')
  const scope = inlineBoxes(
    [find(board, 'inner')],
    new Map(),
    new Map([['inner', rect(0, 0, 0, 0)]]),
    'outer',
  )
  const p = scope.panels.get('inner').origin
  const added = { id: 'new', kind: 'ink', ...rect(p.x, p.y, 400, 50) }
  assert.equal(scope.at({ x: 1200, y: 920 }), 'outer')
  assert.equal(scope.at(p), 'inner')
  const result = scope.write([find(board, 'inner')], [...scope.level, added], undefined, p)
  assert.deepEqual(find(result, 'new'), { ...added, x: 0, y: 0, parent: 'inner' })
  assert.equal(canvas.panels.size, 0)
})
