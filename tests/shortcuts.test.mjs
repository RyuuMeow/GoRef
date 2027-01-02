import assert from 'node:assert/strict'
import test from 'node:test'
import { appPrefs } from '../src/preferences.ts'
import {
  actionFor,
  actions,
  assigned,
  assignable,
  keysFor,
  readShortcuts,
  keyTitle,
} from '../src/shortcuts.ts'
import { pinLayout, pinCard, pinCorner, colorFormats } from '../src/paint.ts'
import { snapGroup } from '../src/snap.ts'
import { viewportIndex } from '../src/performance.ts'

test('default shortcuts have unique owners and keep secondary keys until changed', () => {
  for (const action of actions)
    for (const key of keysFor({}, action)) {
      assert.equal(assignable(key), true, key)
      assert.equal(assigned({}, key), action, key)
    }
  assert.equal(assigned({}, 'Backspace'), 'remove')
  assert.equal(assigned({ remove: '' }, 'Backspace'), undefined)
  assert.equal(assigned({ redo: 'Q' }, 'Ctrl+Shift+Z'), undefined)
  assert.equal(assigned({ pen: 'Q' }, 'P'), undefined)
  assert.equal(keyTitle({ pen: 'Q' }, 'pen', 'Pen  P'), 'Pen  Q')
  assert.equal(keyTitle({ pen: '' }, 'pen', 'Pen  P'), 'Pen')
})
test('shortcut preferences allow swaps and reject unknown, duplicate and reserved keys', () => {
  const swaps = { pen: 'T', text: 'P', zoomIn: '', snap: 'Ctrl+Shift+=' }
  assert.deepEqual(appPrefs({ shortcuts: swaps }).shortcuts, swaps)
  assert.deepEqual(
    readShortcuts({
      fake: 'Q',
      select: 'P',
      pen: 'T',
      pan: 'Ctrl+C',
      text: 3,
      undo: 'Space',
      redo: 'Ctrl+Shift+M',
    }),
    {},
  )
  assert.deepEqual(readShortcuts({ eyedropper: 'Q', pen: 'Q' }), { pen: 'Q' })
  assert.equal(actionFor({}, { key: 'p', isComposing: true }), undefined)
  assert.equal(actionFor({}, { key: 's', metaKey: true }), 'save')
  assert.equal(actionFor({}, { key: 'p', keyCode: 229 }), undefined)
  assert.equal(actionFor({ larger: 'Shift+]' }, { key: '}', code: 'BracketRight', shiftKey: true }), 'larger')
  for (const key of [
    'Alt+F',
    'Shift+F10',
    'Ctrl+V',
    'Ctrl+1',
    'Ctrl+Tab',
    'Escape',
    'ArrowDown',
    'Enter',
    'Control',
    'Ctrl+',
    'F5',
  ])
    assert.ok(!assignable(key), key)
})

const pin = (id, x, y, s = 1) => ({ id: String(id), x, y, w: 32 * s, h: 40 * s, colorPin: true })
const overlaps = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
test('compact readings grow away from the sample and match the selection', () => {
  for (const pinCorner of ['above-right', 'below-left']) {
    const a = { ...pin(1, 100, 100), pinCorner, palette: ['#ededed'] }
    const b = { ...a, palette: ['#ff00ff'] }
    const short = pinCard(a, ['HSV'])
    const long = pinCard(b, ['HSV'])
    assert.ok(short.w <= 154)
    assert.ok(long.w > short.w && long.w < 188)
    for (const card of [short, long]) {
      assert.equal(card.head === 'left' ? card.x : card.x + card.w - a.w, a.x)
      assert.equal(card.below ? card.y : card.y + card.h, a.y + a.h)
    }
    const labels = pinLayout([b], ['HSV'], pinLayout([a], ['HSV']))
    assert.deepEqual(labels.get(b.id), long)
    assert.equal(snapGroup([b], [b.id], labels).frame.w, long.w)
    assert.deepEqual(pinCard(a, colorFormats), pinCard(b, colorFormats))
  }
})
test('one-piece cards face open space, anchored to the sample at any scale', () => {
  const pins = Array.from({ length: 4 }, (_, i) => pin(i, 480 + 38 * i, 305 + 25 * i))
  for (const formats of [[], ['HSV'], ['HEX'], ['RGB', 'HEX'], colorFormats]) {
    const cards = pinLayout(pins, formats)
    assert.deepEqual(pinLayout([pins[0]], formats).get('0'), pinCard(pins[0], formats))
    assert.equal(cards.get('0').head, 'right')
    assert.equal(cards.get('3').head, 'left')
    for (const [i, a] of pins.entries()) {
      const card = cards.get(a.id)
      for (const b of pins.slice(i + 1)) assert.ok(!overlaps(card, cards.get(b.id)))
      const { x, y, w, h } = card
      assert.deepEqual(snapGroup(pins, [a.id], cards).frame, { x, y, w, h })
    }
    const moved = pins.map((a) => ({ ...a, x: -a.x, y: a.y + 16, w: a.w * 2, h: a.h * 2 }))
    const preview = pinLayout(moved, formats, cards)
    for (const [id, c] of preview) {
      const before = cards.get(id)
      assert.equal(c.head, before.head)
      assert.equal(c.below, before.below)
      assert.equal(c.w, before.w * 2)
      assert.equal(c.h, before.h * 2)
    }
    assert.equal(pinCorner({ x: 990, y: 10 }, 1000, 500, formats), 'below-left')
    assert.equal(pinCorner({ x: 10, y: 450 }, 1000, 500, formats), 'above-right')
  }
})
test('even crowded pins never separate their labels or change the sampled point', () => {
  const pins = Array.from({ length: 30 }, (_, i) => ({
    ...pin(i, 202 + (i % 7) * 14, 21 + (i % 4) * 21, 0.75 + (i % 3)),
    pinCorner: i % 2 ? 'above-left' : 'below-right',
  }))
  const before = structuredClone(pins)
  for (const formats of [[], ['HSV'], ['RGB', 'HEX'], colorFormats]) {
    const cards = pinLayout([...pins, { id: 'other' }], formats)
    assert.equal(cards.size, pins.length)
    for (const a of pins) {
      const c = cards.get(a.id)
      assert.equal(c.x + (c.head === 'left' ? a.w / 2 : c.w - a.w / 2), a.x + a.w / 2)
      assert.equal(c.y + (c.below ? 0 : c.h), a.y + a.h)
    }
    assert.deepEqual(pinLayout(pins, formats), cards)
  }
  assert.deepEqual(before, pins)
})
test('the viewport index uses the full visible label even when its tip is offscreen', () => {
  const a = { ...pin(0, 0, 0, 8), pinCorner: 'above-left' }
  const labels = pinLayout([a], colorFormats)
  const card = labels.get(a.id)
  const layers = [a, ...Array.from({ length: 256 }, () => ({ x: 1, y: 1, w: 8, h: 8 }))]
  const index = viewportIndex(layers, labels)
  assert.deepEqual(index({ x: 0, y: 0, z: 1 }, { ...card, w: 1, h: 1 }), [a])
})

test('copy merged image has its own shortcut and remembers valid image preferences', () => {
  assert.equal(assigned({}, 'Ctrl+Shift+C'), 'copyImage')
  assert.equal(assigned({ copyImage: 'Q' }, 'Ctrl+Shift+C'), undefined)
  assert.equal(assigned({ copyImage: 'Q' }, 'Q'), 'copyImage')
  const defaults = appPrefs({})
  assert.equal(defaults.copyEdge, 0)
  assert.equal(defaults.copyTransparent, true)
  const prefs = appPrefs({ copyEdge: 1536, copyTransparent: false })
  assert.equal(prefs.copyEdge, 1536)
  assert.equal(prefs.copyTransparent, false)
  assert.equal(appPrefs({ copyEdge: 9999 }).copyEdge, 0)
})
