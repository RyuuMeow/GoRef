import test from 'node:test'
import assert from 'node:assert/strict'
import { changed, snapshot, encodeChange, decodeChange } from '../src/linkedSheet.ts'

function initial() {
  const box = { id: 'a', name: 'A', kind: 'box', x: 300 }
  const note = { id: 'b', parent: 'a', kind: 'markdown', text: 'large document', x: 10 }
  const board = { name: 'North', items: [box, note] }
  const canvas = { pitch: 16 }
  return {
    version: 'base',
    data: {
      board,
      saved: board,
      canvas,
      savedCanvas: canvas,
      past: [],
      future: [],
      dirty: false,
      doc: 'shared',
      path: 'file.goref',
      title: 'file.goref',
      mode: 'copy',
      savedMode: 'copy',
    },
  }
}
function move(prev, id, dx) {
  const s = prev.data
  const board = { ...s.board, items: s.board.items.map((a) => (a.id === id ? { ...a, x: a.x + dx } : a)) }
  return encodeChange(prev, { ...s, board, dirty: true, past: [...s.past, s.board] })
}
test('linked views only transfer the changed item and keep undo and save identity', () => {
  const prev = initial()
  const change = move(prev, 'a', 15)
  assert.ok(!JSON.stringify(change).includes('large document'))
  const next = decodeChange(prev, structuredClone(change))
  assert.equal(next.data.board.items[1], prev.data.board.items[1])
  assert.equal(next.data.past[0], prev.data.saved)
  assert.notEqual(next.data.saved, next.data.board)
  assert.equal(changed(next.data, { ...next.data, ids: ['a'], scope: 'a' }), false)
  const saved = decodeChange(
    next,
    structuredClone(encodeChange(next, { ...next.data, saved: next.data.board, dirty: false })),
  )
  assert.equal(saved.data.saved, saved.data.board)
  const undo = snapshot(saved.data)
  undo.future.push(undo.board)
  undo.board = undo.past.pop()
  const restored = decodeChange(saved, structuredClone(encodeChange(saved, undo)))
  assert.equal(restored.data.future[0], saved.data.saved)
  assert.equal(restored.data.board, prev.data.board)
})
test('edits from two linked windows preserve both changes, including a concurrent Save As', () => {
  const prev = initial()
  const child = move(prev, 'b', 70)
  const main = decodeChange(prev, move(prev, 'a', -25))
  main.data.doc = 'renamed'
  main.data.path = 'New.goref'
  const merged = decodeChange(main, structuredClone(child))
  assert.deepEqual(
    merged.data.board.items.map((a) => a.x),
    [275, 80],
  )
  assert.equal(merged.data.path, 'New.goref')
  assert.equal(merged.data.doc, 'renamed')
  assert.equal(merged.data.past.at(-1), main.data.board)
  assert.equal(merged.data.dirty, true)
})
