import test from 'node:test'
import assert from 'node:assert/strict'
import {
  anchorFor,
  branchOffset,
  ends,
  nearestPort,
  port,
  resolveConnections,
  sides,
} from '../src/connections.ts'
import { lineRoute, routeBounds } from '../src/routes.ts'
import { beginStroke } from '../src/ink.ts'
import { strokeSize } from '../src/model.ts'
import { marqueeHits, strokePattern } from '../src/paths.ts'
import { makeShape, copyTree } from '../src/objects.ts'
import { pasteTree } from '../src/paste.ts'
import { toolPrefs, updateTools, propertyUpdate } from '../src/toolPrefs.ts'
import { appPrefs } from '../src/preferences.ts'
import { originalPins } from '../src/toolbar.ts'

const note = { id: 'note', kind: 'text', paper: '#ffee99', x: 10, y: 20, w: 140, h: 80 }
const photo = { id: 'photo', kind: 'image', x: 340, y: 200, w: 100, h: 100 }
const startAnchor = { id: note.id, side: 'right' }
const endAnchor = { id: photo.id, side: 'left' }
const line = {
  ...makeShape('arrow', port(note, 'right'), port(photo, 'left'), 3, '#112233', false),
  startAnchor,
  endAnchor,
  routing: 'curve',
  lineLabel: 'Lighting',
}
test('four ports use the same screen tolerance at different zooms and do not chain through lines', () => {
  for (const z of [0.25, 1, 4]) {
    const p = port(photo, 'left')
    assert.deepEqual(anchorFor(nearestPort([line, photo], { x: p.x - 11 / z, y: p.y }, z)), endAnchor)
    assert.equal(anchorFor(nearestPort([line, photo], { x: p.x - 18 / z, y: p.y }, z)), undefined)
    assert.equal(nearestPort([line], p, z), undefined)
    assert.equal(nearestPort([photo], p, z, photo.id), undefined)
  }
  assert.equal(nearestPort([note], { x: 80, y: 60 }, 1, undefined, undefined, true), undefined)
})
test('every branch tracks its own endpoints, including resizing, reversing and deleting targets', () => {
  const pair = [line, { ...line, id: 'second', endAnchor: undefined }]
  const moved = { ...note, x: 580, w: 190 }
  const [, , a, b] = resolveConnections([moved, photo, ...pair])
  assert.deepEqual(ends(a), [port(moved, 'right'), port(photo, 'left')])
  assert.deepEqual(ends(b)[0], port(moved, 'right'))
  assert.equal(a.reverseX, true)
  assert.equal(branchOffset(pair, startAnchor), -1)
  const [, detached] = resolveConnections([moved, a])
  assert.equal(detached.endAnchor, undefined)
  assert.deepEqual(ends(detached), ends(a))
  assert.equal(detached.lineLabel, 'Lighting')
  assert.equal(resolveConnections([moved, { ...photo, parent: 'nested' }, a])[2].endAnchor, undefined)
  const settled = [moved, photo, a, b]
  assert.equal(resolveConnections(settled), settled)
})
test('duplicating or pasting maps both attachments to the new objects and clears external references', () => {
  const tree = [note, line, photo]
  const selection = new Set(tree.map((a) => a.id))
  for (const [n, l, p] of [
    copyTree(tree, selection, 25),
    pasteTree(tree, [], undefined, { x: 300, y: 300 }).copies,
  ]) {
    assert.notEqual(l.startAnchor.id, note.id)
    assert.equal(l.startAnchor.id, n.id)
    assert.equal(l.endAnchor.id, p.id)
    assert.equal(l.lineLabel, line.lineLabel)
  }
  const [partial] = copyTree(tree, new Set([line.id]), 25)
  assert.equal(partial.startAnchor, undefined)
  assert.equal(partial.endAnchor, undefined)
})
test('paths and selection use the same bends, not the empty diagonal; labels stay selectable', () => {
  const l = { ...line, routing: 'elbow', lineLabel: undefined }
  const { points } = lineRoute(l)
  const probe = (x, y) => ({ x: l.x + x, y: l.y + y, w: 1, h: 1 })
  assert.equal(marqueeHits(l, probe(40, 40)), false)
  assert.ok(marqueeHits(l, probe(40, 0)))
  assert.equal(points.length, 4)
  for (const from of sides)
    for (const to of sides) {
      const routed = {
        ...l,
        startAnchor: { ...startAnchor, side: from },
        endAnchor: { ...endAnchor, side: to },
      }
      const steps = lineRoute(routed).points
      assert.ok(steps.every((p, i) => !i || p.x === steps[i - 1].x || p.y === steps[i - 1].y))
    }
  const curve = lineRoute(line)
  assert.ok(marqueeHits(line, probe(curve.points[5].x, curve.points[5].y)))
  assert.ok(marqueeHits(line, probe(curve.label.x + 25, curve.label.y)))
  const flat = { ...line, startAnchor: undefined, endAnchor: undefined, h: 0.01 }
  assert.ok(routeBounds(flat).y < flat.y)
})
test('toolbar defaults migrate once and text, note, line and arrow preferences stay independent', () => {
  const old = originalPins.filter((k) => k !== 'sticky')
  assert.deepEqual(appPrefs({ toolbar: old }).toolbar, originalPins)
  assert.deepEqual(appPrefs({ ...appPrefs({}), toolbar: old }).toolbar, old)
  const prefs = toolPrefs(
    { sticky: { paper: '#ffee00', weight: 34 }, line: { routing: 'elbow' }, arrow: { routing: 'curve' } },
    '#000000',
  )
  assert.equal(prefs.line.routing, 'elbow')
  assert.equal(prefs.arrow.routing, 'curve')
  assert.equal(prefs.sticky.paper, '#ffee00')
  assert.equal(prefs.sticky.weight, 34)
  assert.equal(prefs.text.weight, 24)
})

test('branch style defaults and both placement switches are independent of existing tools', () => {
  const legacy = { arrow: { routing: 'elbow', color: '#eeeeee' }, line: { routing: 'curve' } }
  const before = toolPrefs(legacy, '#000000')
  assert.equal(before.branch.routing, 'curve')
  const arrow = { ...line, shape: 'arrow', noteBranch: true }
  const after = toolPrefs(
    updateTools(
      { ...legacy, branch: { routing: 'straight' } },
      '#000000',
      propertyUpdate(arrow, { ...arrow, color: '#005bba' }),
    ),
    '#000000',
  )
  assert.equal(after.branch.routing, 'straight')
  assert.equal(after.branch.color, '#005bba')
  assert.deepEqual(after.arrow, before.arrow)
  assert.deepEqual(after.line, before.line)
  for (const k of ['enterNewline', 'scalePlacement']) {
    assert.equal(appPrefs({})[k], true)
    assert.equal(appPrefs({ [k]: false })[k], false)
  }
})
test('paint scale keeps screen widths, patterns, arrowheads, bend offsets and pen bounds consistent', () => {
  for (const zoom of [0.125, 0.5, 1, 4, 12]) {
    const scale = 1 / zoom
    const arrow = { ...line, w: 600 * scale, h: 200 * scale, strokeScale: scale, pattern: 'dashed' }
    const path = lineRoute(arrow)
    assert.equal(strokeSize(arrow) * zoom, 3)
    assert.deepEqual(
      strokePattern(arrow)
        .split(' ')
        .map((n) => n * zoom),
      [12, 7.5],
    )
    const tip = path.wings[0]
    assert.ok(Math.abs(Math.hypot(tip.x - path.end.x, tip.y - path.end.y) * zoom - 12) < 0.0001)
    const brush = { weight: 3, color: '#ffffff' }
    const pen = beginStroke({ x: 5, y: 7 }, brush, 0, zoom, scale)
    pen.append({ x: 5 + 80 * scale, y: 7 + 10 * scale })
    const ink = pen.draw()
    assert.ok(Math.abs(ink.w * zoom - 83) < 0.001)
    assert.ok(Math.abs(ink.h * zoom - 13) < 0.001)
    assert.equal(ink.weight, 3)
    assert.equal(strokeSize(ink) * zoom, 3)
    assert.equal(brush.strokeScale, undefined)
  }
})
test('a visible fill is selectable inside the rectangle, transparent interiors stay hollow', () => {
  const box = { kind: 'shape', shape: 'rectangle', weight: 2, x: 0, y: 0, w: 100, h: 100 }
  const inside = { x: 25, y: 25, w: 20, h: 20 }
  for (const fill of [undefined, '#22334400', '#22334401', '#22334480', '#223344ff']) {
    const item = { ...box, fill }
    assert.equal(marqueeHits(item, inside), !!fill && !fill.endsWith('00'))
    assert.equal(marqueeHits(item, { ...inside, x: -5 }), true)
    assert.equal(marqueeHits(item, { ...inside, x: 120 }), false)
    assert.equal(toolPrefs({ rectangle: { fill } }, '#000000').rectangle.fill, fill)
  }
  assert.equal(toolPrefs({ rectangle: { fill: 'bad' } }, '#000000').rectangle.fill, undefined)
  assert.equal(toolPrefs({ arrow: { fill: '#223344ff' } }, '#000000').arrow.fill, undefined)
  const near = { x: 2, y: 22, w: 3, h: 5 }
  assert.equal(marqueeHits(box, near), false)
  assert.equal(marqueeHits({ ...box, strokeScale: 3 }, near), true)
})
