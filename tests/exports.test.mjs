import assert from 'node:assert/strict'
import test from 'node:test'
import { unzipSync } from 'fflate'
import { clipboardEdge, dragFrame, exportFrame, imageSize, uniqueNames } from '../src/exportLayout.ts'
import { selectionZip } from '../src/zipExport.ts'

test('free export keeps a reversed, zoomed crop and excludes objects outside it', () => {
  const area = dragFrame({ x: 310, y: 205 }, { x: 10, y: 55 }, { x: 110, y: 5, z: 2.5 })
  assert.deepEqual(area, { x: -40, y: 20, w: 120, h: 60 })
  const photo = { x: 40, y: 0, w: 100, h: 100, kind: 'image' }
  const outside = { ...photo, x: 81 }
  assert.deepEqual(exportFrame([outside, photo], area), { frame: area, items: [photo] })
  assert.deepEqual(imageSize(area, 1024, 32), { width: 1024, height: 544, scale: 8 })
  assert.deepEqual(exportFrame([outside], area).items, [])
})

test('selection includes stroke, scaled arrow wings and caption outside the endpoint box', () => {
  const arrow = {
    x: 0,
    y: 10,
    w: 150,
    h: 0.01,
    shape: 'arrow',
    kind: 'shape',
    weight: 3,
    strokeScale: 2,
    lineLabel: 'caption',
  }
  const { frame } = exportFrame([arrow])
  assert.ok(frame.y < -18 && frame.h > 56 && frame.x < 0 && frame.w > 150)
})

test('safe names stay flat and handle Windows devices and duplicate suffixes', () => {
  const name = uniqueNames()
  assert.equal(name('NUL.png'), '_NUL.png')
  assert.ok(!name('../a/b.png').includes('/'))
  assert.equal(name('ART.PNG'), 'ART.PNG')
  assert.equal(name('art (2).png'), 'art (2).png')
  assert.equal(name('art.png'), 'art (3).png')
})

test('separate ZIP keeps every original byte, empty files and duplicate Unicode filenames', async () => {
  const data = new Uint8Array(1024 * 1024 + 57).fill(181)
  const zip = await selectionZip([
    { name: '海.png', blob: new Blob([data]) },
    { name: '海.png', blob: new Blob(['two']) },
    { name: '筆記.md', blob: new Blob([]) },
  ])
  const entries = unzipSync(new Uint8Array(await zip.arrayBuffer()))
  assert.deepEqual(Object.keys(entries), ['海.png', '海 (2).png', '筆記.md'])
  assert.deepEqual(entries['海.png'], data)
  assert.equal(new TextDecoder().decode(entries['海 (2).png']), 'two')
  assert.equal(entries['筆記.md'].length, 0)
})

test('clipboard PNG uses the long edge of the selection and stays within clipboard limits', () => {
  assert.equal(clipboardEdge({ w: 80, h: 200 }), 1024)
  assert.equal(clipboardEdge({ w: 630.2, h: 500 }), 1261)
  assert.equal(clipboardEdge({ w: 35, h: 840 }), 1680)
  assert.equal(clipboardEdge({ w: 6000, h: 2400 }), 2048)
})
