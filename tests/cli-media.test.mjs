import { test } from 'node:test'
import assert from 'node:assert/strict'
import { frameTimes, pageNumbers, markdownLines, imageArea, timecode, viewPose } from '../src/cliRanges.ts'

test('frame requests preserve ordering, span the interval and stop before EOF', () => {
  assert.deepEqual(frameTimes({ start: 1, end: 3, count: 3 }, 4), [1, 2, 3])
  assert.deepEqual(frameTimes({ time: 0 }, 4), [0])
  assert.deepEqual(frameTimes({ times: [3, 1, 2] }, 4), [3, 1, 2])
  assert.equal(frameTimes({}, 10).length, 12)
  assert.equal(frameTimes({ time: 10 }, 10)[0], 9.999)
  assert.equal(timecode(3661.234), '01:01:01.234')
  for (const bad of [
    { time: -1 },
    { times: [3, 6] },
    { count: 37 },
    { count: 1.5 },
    { start: 4, end: 3 },
    { times: [] },
    { time: 1, count: 2 },
  ])
    assert.throws(() => frameTimes(bad, 5))
})
test('PDF page selections use inclusive page numbers and reject invalid ranges', () => {
  assert.deepEqual(pageNumbers({}, 4, 2), [2])
  assert.deepEqual(pageNumbers({ start: 2, end: 4 }, 4, 1), [2, 3, 4])
  assert.deepEqual(pageNumbers({ pages: [4, 2] }, 4, 1), [4, 2])
  for (const bad of [
    { page: 0 },
    { page: 5 },
    { page: 1.5 },
    { pages: [] },
    { start: 3, end: 2 },
    { page: 2, pages: [2] },
  ])
    assert.throws(() => pageNumbers(bad, 4, 1))
})
test('Markdown reads retain the source and line endings, including empty lines', () => {
  const text = '# 一\r\n兩行\n\n最後\r'
  assert.deepEqual(markdownLines(text, {}), { text, start: 1, end: 5, totalLines: 5 })
  assert.equal(markdownLines(text, { start: 1, end: 2 }).text, '# 一\r\n兩行')
  assert.equal(markdownLines(text, { start: 4, end: 4 }).text, '最後')
  assert.equal(markdownLines(text, { start: 5 }).text, '')
  assert.equal(markdownLines('', {}).text, '')
  for (const bad of [{ start: 0 }, { start: 6 }, { start: 2, end: 1 }, { end: 99 }])
    assert.throws(() => markdownLines(text, bad))
})
test('native pixel crops stay within the original, without enlarging', () => {
  const region = { x: 10, y: 8, w: 200, h: 160 }
  assert.deepEqual(imageArea({ region, edge: 100 }, 500, 400), { area: region, outW: 100, outH: 80 })
  assert.equal(imageArea({ region, edge: 500 }, 500, 400).outW, 200)
  assert.throws(() => imageArea({ region }, 200, 180))
  assert.throws(() => imageArea({}, 12000, 12000))
})
test('rendering another 3D angle leaves the saved pose untouched', () => {
  const old = { x: 0, y: 0, pitch: 0, yaw: 0, zoom: 1 }
  const view = viewPose({ yaw: 90, pitch: 90 }, Object.freeze(old))
  assert.equal(view.yaw, Math.PI / 2)
  assert.ok(view.pitch < Math.PI / 2)
  assert.equal(old.yaw, 0)
  for (const arg of [{ pitch: -91 }, { zoom: 15 }, { zoom: 0 }, { x: 2 }]) assert.throws(() => viewPose(arg))
})
