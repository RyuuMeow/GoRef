import assert from 'node:assert/strict'
import test from 'node:test'
import { beginStroke } from '../src/ink.ts'
import { refineHandwriting } from '../src/handwriting.ts'
import { pt } from '../src/model.ts'
import { toolPrefs } from '../src/toolPrefs.ts'

const brush = { weight: 3, pattern: 'solid', color: '#005bba' }
function stroke(...coords) {
  const pen = beginStroke(pt(...coords[0]), brush, 0, 1)
  for (const xy of coords.slice(1)) pen.append(pt(...xy))
  return pen.draw()
}
const correct = (items) => refineHandwriting(items, new Set(items.map((a) => a.id)))
const bottom = (a) => a.y + a.h

test('handwriting is opt-in and is not part of the pen style saved to a stroke', () => {
  assert.equal(toolPrefs({}, brush.color).handwriting, false)
  assert.equal(toolPrefs({ handwriting: 'true' }, brush.color).handwriting, false)
  const prefs = toolPrefs({ handwriting: true }, brush.color)
  assert.equal(prefs.handwriting, true)
  assert.deepEqual(prefs.pen, brush)
})

test('refinement reduces small wobbles and leaves an intentional diagonal and a tap alone', () => {
  const wavy = stroke(...Array.from({ length: 51 }, (_, i) => [i * 2, (i % 2 ? 1 : -1) * 1.5]))
  const [smooth] = correct([wavy])
  assert.ok(smooth.h < wavy.h)
  assert.equal(wavy.points.length, smooth.points.length)
  const other = [stroke([160, 0], [200, 60]), stroke([260, 0])]
  assert.equal(correct(other), other)
})

test('similar letters get closer heights and baselines while descenders and other lines stay put', () => {
  const letters = [
    stroke([0, 10], [0, 60]),
    stroke([22, 11], [22, 68]),
    stroke([44, 13], [44, 62]),
    stroke([68, 10], [68, 91]),
    stroke([84, 58]),
    stroke([0, 96], [0, 157]),
  ]
  const original = structuredClone(letters)
  const fixed = correct(letters)
  assert.deepEqual(letters, original)
  assert.ok(Math.abs(bottom(fixed[0]) - bottom(fixed[1])) < 4)
  assert.ok(Math.abs(fixed[0].h - fixed[1].h) < 5)
  for (const i of [3, 4, 5]) assert.equal(fixed[i], letters[i])
})

test('crossbars in two handwritten 十 characters follow their own stem, with all strokes still editable', () => {
  const letters = [
    stroke([0, 25], [40, 25]),
    stroke([20, 0], [20, 50]),
    stroke([60, 33], [100, 33]),
    stroke([80, 8], [80, 58]),
  ]
  const fixed = correct(letters)
  assert.ok(fixed[0].y > letters[0].y && fixed[2].y < letters[2].y)
  for (const i of [0, 2]) assert.equal(fixed[i].y - fixed[i + 1].y, 25)
  fixed.forEach((a, i) => {
    for (const k of ['id', 'kind', 'color', 'weight', 'pattern', 'added']) assert.equal(a[k], letters[i][k])
    for (const p of a.points) assert.ok(p.x >= 0 && p.x <= a.w && p.y >= 0 && p.y <= a.h)
  })
})

test('skip prior, locked and non-ink items and do not align across Boxes or large gaps', () => {
  const a = stroke([0, 0], [0, 50])
  const b = stroke([15, 6], [15, 56])
  const items = [
    a,
    b,
    { ...stroke([30, 2], [30, 52]), locked: true },
    { ...stroke([44, 6], [44, 56]), parent: 'box' },
    stroke([300, 2], [300, 52]),
    { ...stroke([60, 0], [60, 55]), kind: 'shape' },
  ]
  assert.equal(
    refineHandwriting(items, new Set(items.filter((item) => item !== b).map((item) => item.id))),
    items,
  )
})
