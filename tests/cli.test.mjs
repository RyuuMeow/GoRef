import test from 'node:test'
import assert from 'node:assert/strict'
import { edits, paintedBounds, subset } from '../src/cliEdits.ts'
import { port, ends } from '../src/connections.ts'
import { readFileSync } from 'node:fs'

const blank = { name: 'Test', items: [] }
// DOM text measurement is covered by the native application test.
const edit = (ops, board = blank) => edits(board, ops, (item) => item)
const flow = JSON.parse(readFileSync('skills/goref/SKILL.md', 'utf8').split('```json')[1].split('```')[0])

test('the installed skill example creates editable notes and a shared port follows its target', () => {
  const { board, aliases, added } = edit([...flow.ops, { ...flow.ops[2], to: { x: 300, y: 310 } }])
  assert.equal(added.length, 4)
  const changed = edit([{ op: 'move', ids: [aliases.start], dx: 70, dy: 100 }], board).board
  const [a, b, c, d] = changed.items
  assert.equal(a.paper, '#ffefb6')
  assert.equal(b.paper, '#c8eddb')
  assert.equal(c.lineLabel, 'Compare')
  assert.equal(c.routing, 'curve')
  assert.deepEqual(ends(c)[0], port(a, 'right'))
  assert.deepEqual(ends(d)[0], port(a, 'right'))
  assert.equal(board.items[0].x, 50)
  const removed = edit([{ op: 'remove', ids: [a.id] }], changed).board
  assert.equal(removed.items[1].startAnchor, undefined)
  assert.equal(removed.items[1].endAnchor.id, b.id)
})
test('errors leave the original board and nested content untouched', () => {
  const { board, aliases } = edit(flow.ops)
  const original = structuredClone(board)
  for (const invalid of [
    { op: 'add', kind: 'rectangle', fill: '#ff00ff' },
    { op: 'update', id: aliases.end, set: { id: 'overwrite' } },
    { op: 'update', id: aliases.end, set: { asset: { id: 'secret' } } },
    { op: 'add', kind: 'link', url: 'file:///tmp' },
    { op: 'add', kind: 'arrow', from: { x: 0, y: 0 }, to: { id: aliases.start, side: 'unknown' } },
    { op: 'add', kind: 'note', key: aliases.end },
    { op: 'remove', ids: [] },
    { op: 'move', ids: [aliases.end], dx: NaN, dy: 0 },
  ]) {
    assert.throws(() =>
      edit([{ op: 'update', id: aliases.start, set: { text: 'modified' } }, invalid], board),
    )
    assert.deepEqual(board, original)
  }
  assert.throws(() =>
    edit(
      [
        { op: 'update', id: aliases.end, set: { locked: true } },
        { op: 'remove', ids: [aliases.end] },
      ],
      board,
    ),
  )
})
test('Box boundaries, filters and deletion are explicit', () => {
  const { board, aliases } = edit([
    { op: 'add', kind: 'box', key: 'box' },
    { op: 'add', kind: 'rectangle', key: 'child', parent: 'box', x: 200, y: 100, fill: '#22334488' },
    { op: 'add', kind: 'box', key: 'sub', parent: 'box' },
  ])
  const { box, child, sub } = aliases
  assert.equal(subset(board.items, { parent: null }).length, 1)
  assert.equal(subset(board.items, { parent: box, region: { x: 280, y: 130, w: 20, h: 20 } })[0].id, child)
  assert.throws(() => subset(board.items, { parent: null, ids: [child] }))
  assert.throws(() => edit([{ op: 'update', id: box, set: { parent: sub } }], board))
  assert.throws(() => edit([{ op: 'remove', ids: [box] }], board))
  assert.throws(() =>
    edit([{ op: 'add', kind: 'line', from: { id: child, side: 'left' }, to: { x: 0, y: 0 } }], board),
  )
  assert.equal(edit([{ op: 'remove', ids: [box], recursive: true }], board).board.items.length, 0)
})
test('native documents, ink, palettes and layer layout can be batched', () => {
  const { board } = edit([
    { op: 'add', kind: 'markdown', key: 'a', text: '# A' },
    {
      op: 'add',
      kind: 'mindmap',
      key: 'b',
      topics: [
        { label: 'Root', parent: -1 },
        { label: 'Branch', parent: 0 },
      ],
    },
    {
      op: 'add',
      kind: 'ink',
      points: [
        { x: 1, y: 1 },
        { x: 20, y: 20 },
      ],
    },
    { op: 'add', kind: 'pin', palette: ['#005bbb'] },
    { op: 'add', kind: 'link', url: 'https://example.com/' },
    { op: 'arrange', ids: ['a', 'b'], layout: 'row', gap: 12 },
    { op: 'group', ids: ['a', 'b'] },
    { op: 'layer', ids: ['a', 'b'], action: 'front' },
  ])
  assert.equal(board.items.length, 5)
  assert.ok(board.items.at(-1).group)
  assert.equal(board.items.at(-1).group, board.items.at(-2).group)
})

test('a horizontal arrow alone still has a visible snapshot, including the head', () => {
  const arrow = edit([{ op: 'add', kind: 'arrow', from: { x: 10, y: 20 }, to: { x: 300, y: 20 } }]).board
    .items[0]
  const frame = paintedBounds(arrow)
  assert.ok(frame.h > 12 && frame.x < 10 && frame.x + frame.w > 300)
  assert.equal(subset([arrow], { region: { x: 290, y: 14, w: 5, h: 4 } }).length, 1)
})

test('source attribution is a web link, never a replacement for the imported file', () => {
  const asset = { id: 'local', name: 'test.png', size: 100, missing: false }
  const board = { name: 'a', items: [{ id: 'a', kind: 'image', asset, x: 0, y: 0, w: 50, h: 40 }] }
  const link = (pinUrl) => edit([{ op: 'update', id: 'a', set: { pinUrl } }], board).board.items[0]
  assert.equal(link('https://example.org/art').asset, asset)
  assert.equal(link('https://example.org/art').pinUrl, 'https://example.org/art')
  assert.throws(() => link('file:///private'))
})
