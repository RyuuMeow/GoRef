import test from 'node:test'
import assert from 'node:assert/strict'
import { frameKind, openingTimes } from '../src/videoPoster.ts'

test('an unavailable frame, black or white intro, and sparse line art remain distinct', () => {
  const frame = new Uint8ClampedArray(96 * 64 * 4)
  assert.equal(frameKind(frame), 'empty')
  for (const shade of [0, 10, 244, 255]) {
    frame.fill(shade)
    for (let i = 3; i < frame.length; i += 4) frame[i] = 255
    assert.equal(frameKind(frame), 'blank')
    for (let i = 0; i < 8; i++) frame.set([114, 114, 114, 255], i * 4)
    assert.equal(frameKind(frame), 'content')
  }
  for (let i = 0; i < frame.length; i += 4) frame.set([0, 15, 74, 255], i)
  assert.equal(frameKind(frame), 'content')
})

test('preview search stays inside short clips and only probes the opening of long clips', () => {
  for (const duration of [0, -1, Infinity, NaN]) assert.deepEqual(openingTimes(duration), [])
  for (const duration of [0.09, 0.5, 1.5, 5, 3600]) {
    const times = openingTimes(duration)
    assert.ok(times.length && times.length <= 9)
    assert.ok(times.every((t, i) => t > (times[i - 1] ?? 0) && t < duration && t <= 8))
  }
})
