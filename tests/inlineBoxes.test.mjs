import test from 'node:test'
import assert from 'node:assert/strict'
import { expandedBoxes, inlineBoxes, visibleItems } from '../src/inlineBoxes.ts'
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
test('saved nested Boxes restore their frozen layout and keep closed descendants hidden', () => {
  const { board, canvas, expanded } = sample()
  const saved = JSON.parse(JSON.stringify(board.map((a) => ({ ...a, expandedBounds: expanded.get(a.id) }))))
  assert.deepEqual(expandedBoxes(saved), expanded)
  const reopened = visibleItems(saved)
  for (const a of canvas.level) {
    const item = find(reopened, a.id)
    assert.equal(item.x, a.x)
    assert.equal(item.y, a.y)
  }
  assert.equal(find(reopened, 'hidden'), undefined)
  assert.equal(visibleItems(saved, 'outer').length, 3)
  delete saved[0].expandedBounds
  assert.equal(visibleItems(saved).length, 2)
  assert.equal(visibleItems(board).length, 2)
})
test('fitting a locked tab uses its temporary layout without changing saved Box bounds', () => {
  const { board, expanded, canvas } = sample()
  const visible = visibleItems(board, undefined, expanded)
  assert.equal(visible.length, canvas.level.length)
  for (const item of canvas.level) assert.deepEqual(find(visible, item.id), item)
  assert.equal(expandedBoxes(board).size, 0)
  const saved = board.map((a) => ({ ...a, expandedBounds: expanded.get(a.id) }))
  assert.equal(visibleItems(saved, undefined, new Map()).length, 2)
  assert.equal(visibleItems(saved, 'outer', new Map()).length, 2)
  assert.deepEqual(expandedBoxes(saved), expanded)
})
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
test('an open child follows the pointer inside a stationary Box with fractional bounds', () => {
  const { outer, other, contents, expanded } = sample()
  const canvas = inlineBoxes([{ ...outer, y: 99.95, h: 132.33 }, other], contents, expanded)
  const shift = (a) => ({ ...a, x: a.x + 80, y: a.y + 30 })
  const { items, frames } = canvas.preview(canvas.level.map((a) => (a.id === 'inner' ? shift(a) : a)))
  for (const id of ['inner', 'note']) {
    assert.deepEqual(find(items, id), shift(find(canvas.level, id)))
  }
  assert.deepEqual(frames.get('inner').area, shift(canvas.panels.get('inner').area))
  assert.equal(frames.get('outer'), canvas.panels.get('outer'))
  assert.equal(find(items, 'locked'), find(canvas.level, 'locked'))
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

test('all quick layouts move an expanded tree once and reserve space for nested panels', () => {
  const { board, canvas, outer, other, expanded, contents } = sample()
  for (const mode of ['justify', 'grid', 'masonry', 'row', 'column']) {
    const { changes, frames } = canvas.layout([...canvas.level].reverse(), mode, 16, 0)
    assert.deepEqual(
      changes.map((a) => a.id),
      ['closed', 'outer'],
    )
    const moved = find(changes, outer.id)
    assert.equal(moved.w, outer.w)
    assert.equal(moved.h, outer.h)
    const updated = canvas.write(
      board,
      canvas.level.map((a) => find(changes, a.id) ?? a),
    )
    for (const a of board) if (a.parent) assert.equal(find(updated, a.id), a)
    const rebuilt = inlineBoxes([moved, find(changes, other.id)], contents, expanded)
    const frame = find(frames, outer.id)
    const sibling = find(frames, other.id)
    assert.ok(sibling.x + sibling.w + 16 <= frame.x || sibling.y + sibling.h + 16 <= frame.y)
    for (const { area } of rebuilt.panels.values()) {
      assert.ok(area.x >= frame.x && area.y >= frame.y)
      assert.ok(area.x + area.w <= frame.x + frame.w && area.y + area.h <= frame.y + frame.h)
    }
    assert.deepEqual(rebuilt.layout([...rebuilt.level].reverse(), mode, 16, 0).frames, frames)
  }
})

test('layout inside an open Box only reorders the selected siblings in that Box', () => {
  const { board, outer, other, note, locked, contents, expanded } = sample()
  const extra = { ...note, id: 'second', x: -95, y: 461 }
  contents.set('inner', [note, extra])
  const canvas = inlineBoxes([outer, other], contents, expanded)
  const projected = find(canvas.level, note.id)
  const sibling = find(canvas.level, extra.id)
  const { changes } = canvas.layout([other, projected, sibling, find(canvas.level, locked.id)], 'row', 12, 0)
  const saved = canvas.write(
    [...board, extra],
    canvas.level.map((a) => find(changes, a.id) ?? a),
  )
  assert.deepEqual(find(saved, other.id), other)
  assert.equal(find(saved, locked.id), locked)
  assert.deepEqual(find(saved, note.id), { ...note, x: -95 })
  assert.deepEqual(find(saved, extra.id), { ...extra, x: -95 + 240 + 12, y: note.y })
})

test('hidden layers keep their stack position through canvas edits and deletions', () => {
  const { outer, other } = sample()
  const middle = { ...other, id: 'middle', hidden: true }
  const board = [outer, middle, other]
  const canvas = inlineBoxes(board, new Map(), new Map())
  assert.deepEqual(canvas.level, [outer, other])
  const edited = { ...other, x: 12 }
  const added = { ...other, id: 'new' }
  assert.deepEqual(canvas.write(board, [outer, edited, added]), [outer, middle, edited, added])
  assert.deepEqual(canvas.write(board, [edited]), [middle, edited])
  assert.deepEqual(canvas.write(board, []), [middle])
  assert.deepEqual(canvas.write(board, [other, outer, middle]), [other, outer, middle])
})

test('hidden expanded Boxes keep their descendants and local coordinates when their parent moves', () => {
  const { outer, nested, note, other, expanded } = sample()
  const concealed = { ...nested, hidden: true }
  const board = [outer, concealed, note, other]
  const contents = new Map([['outer', [concealed]], ['inner', [note]]])
  const canvas = inlineBoxes([outer, other], contents, expanded)
  assert.deepEqual(visibleItems(board, undefined, expanded), [outer, other])
  assert.deepEqual(canvas.all.map((a) => a.id), ['outer', 'closed', 'inner'])
  const saved = canvas.write(board, [{ ...outer, x: 300 }, other])
  assert.deepEqual(find(saved, 'inner'), concealed)
  assert.deepEqual(find(saved, 'note'), note)
  const shown = saved.map((a) => (a.id === 'inner' ? nested : a))
  assert.ok(find(visibleItems(shown, undefined, expanded), 'note'))
})
