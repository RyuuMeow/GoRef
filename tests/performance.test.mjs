import test from 'node:test'
import assert from 'node:assert/strict'
import {
  appendHistory,
  coverPixels,
  imageEdge,
  modelEdge,
  planeRegion,
  previewPixels,
  viewportIndex,
} from '../src/performance.ts'
import { snapGroup, snapMove } from '../src/snap.ts'
import { display, intersects } from '../src/model.ts'

test('preview resolution accounts for display scale and reversible crops', () => {
  const photo = { w: 110, h: 80, asset: { name: 'full.jpg' }, naturalW: 4096, naturalH: 3072 }
  assert.equal(imageEdge(photo, previewPixels(photo, 1, 2)), 256)
  assert.equal(imageEdge(photo, previewPixels(photo, 12, 2)), 0)
  const crop = { ...photo, crop: { x: 0, y: 0, w: 0.125, h: 0.125 } }
  assert.equal(imageEdge(crop, previewPixels(crop, 1, 2)), 0)
  assert.equal(modelEdge(520, 1024, true), 576)
  assert.equal(modelEdge(230, 1024, true), 256)
  assert.equal(modelEdge(800, 768, true), 768)
  assert.equal(modelEdge(120, 1600, true), 192)
  assert.equal(modelEdge(120, 1600, false), 1600)
})

test('preview levels follow the original dimensions without undersampling', () => {
  const photo = { asset: { name: 'detail.png' }, naturalW: 3504, naturalH: 1971 }
  assert.equal(imageEdge(photo, 480), 876)
  assert.equal(imageEdge(photo, 438), 438)
  assert.equal(imageEdge(photo, 208), 219)
  assert.equal(imageEdge(photo, 1025), 1536)
  assert.equal(imageEdge(photo, 1537), 0)
  assert.equal(imageEdge({ ...photo, naturalW: 1280 }, 480), 0)
  const portrait = { ...photo, naturalW: 1500, naturalH: 3001 }
  assert.equal(imageEdge(portrait, 750), 750)
  assert.equal(imageEdge(portrait, 751), 1500)
  assert.equal(imageEdge(portrait, 1501), 0)
})

test('retain normal undo depth while bounding large snapshot lists', () => {
  const frame = { items: Array(200) }
  const large = { items: Array(10000) }
  assert.equal(appendHistory(Array(60).fill(frame), frame).length, 60)
  assert.equal(appendHistory(Array(60).fill(large), large).length, 24)
  assert.equal(appendHistory([frame], { items: Array(250000) }).length, 1)
})

test('the reusable pan region covers every edge and returns to exact culling at rest', () => {
  const screen = { x: -80, y: -80, w: 1537, h: 981 }
  const region = (x, y, moving) => planeRegion({ x, y, z: 0.23 }, screen, moving)
  assert.deepEqual(region(0, 0, true), region(6, 7, true))
  for (let x = -740.25; x < 740; x += 2.25) {
    const y = -x * 4
    const still = region(x, y, false)
    const pan = region(x, y, true)
    assert.deepEqual(still, { ...screen, x: screen.x - x, y: screen.y - y })
    assert.ok(pan.x <= still.x && pan.y <= still.y)
    assert.ok(pan.x + pan.w >= still.x + still.w && pan.y + pan.h >= still.y + still.h)
  }
})

test('indexed pan matches brute force with large items, negative positions, playback and stacking', () => {
  const layers = Array.from({ length: 3000 }, (_, id) => ({
    id,
    kind: id === 0 ? 'audio' : id === 1 ? 'video' : 'image',
    x: ((id % 60) - 30) * 270,
    y: (Math.floor(id / 60) - 25) * 270,
    w: id === 100 ? 80000 : 350,
    h: 280,
  }))
  const index = viewportIndex(layers)
  const screen = { x: -80, y: -80, w: 1184, h: 928 }
  for (const z of [0.03, 0.1, 0.5, 1, 2, 16]) {
    for (const x of [250, 0, -2560, 7000]) {
      const view = { x, y: -1200, z }
      const visible = (a) => a.kind === 'video' || a.kind === 'audio' || intersects(display(a, view), screen)
      assert.deepEqual(index(view, screen).filter(visible), layers.filter(visible))
    }
  }
  assert.ok(index({ x: 0, y: 0, z: 1 }, screen).length < 150)
})

test('a pin stays mounted when only its floating color card is in the viewport', () => {
  const pin = { kind: 'palette', colorPin: true, x: 400, y: 0, w: 32, h: 40 }
  const far = Array.from({ length: 300 }, (_, i) => ({ x: 2000 + i * 50, y: 0, w: 10, h: 10 }))
  const index = viewportIndex([pin, ...far])
  assert.deepEqual(index({ x: 0, y: 0, z: 1 }, { x: 540, y: 90, w: 48, h: 50 }), [pin])
})

test('dense board snaps preserve long guides, equal gaps and box hit order', () => {
  const frame = { x: 0, y: 0, w: 20, h: 20 }
  const far = Array.from({ length: 2000 }, (_, i) => ({ ...frame, x: 2000 + i * 30, y: 800 + i * 50 }))
  const peers = [
    { ...frame, x: -60 },
    { ...frame, x: -30 },
    { ...frame, x: 100, y: -10000 },
    { ...frame, x: 20000, y: 120 },
  ]
  for (const delta of [
    { x: 2, y: 0 },
    { x: 96, y: 116 },
    { x: 16, y: 20 },
    { x: -84, y: -10 },
  ]) {
    for (const zoom of [0.1, 1, 10]) {
      const expected = snapMove(frame, delta, peers, zoom, 12)
      assert.deepEqual(snapMove(frame, delta, [...far, ...peers], zoom, 12), expected)
    }
  }
  const boxes = ['lower', 'upper', 'locked', 'moving'].map((id) => ({
    ...frame,
    kind: 'box',
    id,
    locked: id === 'locked',
  }))
  assert.deepEqual(
    snapGroup(boxes, ['moving']).boxes.map((b) => b.id),
    ['upper', 'lower'],
  )
})

test('Box thumbnails use the live size, cover crop, number of neighbors and display density', () => {
  const wide = { naturalW: 4096, naturalH: 1024, asset: { name: 'wide.png' } }
  const tall = { naturalW: 1024, naturalH: 4096, asset: { name: 'tall.png' } }
  assert.equal(coverPixels(wide, 3, 1, 1), 212)
  assert.equal(coverPixels(tall, 1, 1, 1), 712)
  assert.equal(coverPixels(tall, 3, 1, 2), 448)
  assert.equal(imageEdge(wide, coverPixels(wide, 3, 0.5, 1)), 256)
  assert.equal(imageEdge(wide, coverPixels(wide, 3, 4, 1)), 1024)
  assert.equal(imageEdge(wide, coverPixels(wide, 3, 4, 2)), 0)
})
