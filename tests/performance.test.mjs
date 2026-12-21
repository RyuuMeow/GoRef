import test from 'node:test'
import assert from 'node:assert/strict'
import { appendHistory, imageEdge, modelEdge, previewPixels, viewportIndex } from '../src/performance.ts'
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

test('retain normal undo depth while bounding large snapshot lists', () => {
  const frame = { items: Array(200) }
  const large = { items: Array(10000) }
  assert.equal(appendHistory(Array(60).fill(frame), frame).length, 60)
  assert.equal(appendHistory(Array(60).fill(large), large).length, 24)
  assert.equal(appendHistory([frame], { items: Array(250000) }).length, 1)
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
