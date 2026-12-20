import test from 'node:test'
import assert from 'node:assert/strict'
import { stabilize, beginStroke } from '../src/ink.ts'
import { pt, rect, item, arrange, resizable, inkScale, scaleSize } from '../src/model.ts'
import { cropped, uncrop } from '../src/crop.ts'
import { appPrefs } from '../src/preferences.ts'

const brush = { weight: 4, pattern: 'dashed', color: '#005bba' }
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-7, a + ' != ' + b)
test('stabilization preserves endpoints and straight lines and reduces noise consistently across zoom', () => {
  const rough = Array.from({ length: 61 }, (_, i) => pt(i * 2, i === 0 || i === 60 ? 0 : i % 2 ? -2 : 2))
  assert.equal(stabilize(rough, 0, 1), rough)
  const half = stabilize(rough, 50, 1)
  const smooth = stabilize(rough, 100, 1)
  const wobble = (list) => list.reduce((sum, p) => sum + Math.abs(p.y), 0)
  assert.ok(wobble(half) < wobble(rough) * 0.25 && wobble(smooth) < wobble(half))
  assert.deepEqual(smooth[0], rough[0])
  assert.deepEqual(smooth.at(-1), rough.at(-1))
  for (const zoom of [0.03, 0.25, 2.5, 16]) {
    const scaled = stabilize(
      rough.map((p) => pt(p.x / zoom, p.y / zoom)),
      100,
      zoom,
    )
    scaled.forEach((p, i) => {
      near(p.x * zoom, smooth[i].x)
      near(p.y * zoom, smooth[i].y)
    })
  }
  const line = [0, 0.01, 2, 4, 4, 90, 500, 501].map((x) => pt(x, 8 - 2 * x))
  stabilize(line, 100, 1).forEach((p, i) => {
    near(p.x, line[i].x)
    near(p.y, line[i].y)
  })
  const dense = rough.flatMap((p, i) => (i ? [pt(p.x - 1, (rough[i - 1].y + p.y) / 2), p] : [p]))
  stabilize(dense, 100, 1).forEach((p, i) => {
    if (i % 2 === 0) {
      near(p.x, smooth[i / 2].x)
      near(p.y, smooth[i / 2].y)
    }
  })
  assert.equal(appPrefs({}).stabilization, 100)
  assert.equal(appPrefs({ stabilization: 0 }).stabilization, 0)
  assert.equal(appPrefs({ stabilization: 105 }).stabilization, 100)
  assert.equal(appPrefs({ stabilization: 57 }).stabilization, 57)
})
test('ink scales non-destructively including bounds, old data, crops, equal width and mixed selection', () => {
  const stroke = beginStroke(pt(12, 32), brush, 0, 1)
  const dot = stroke.draw()
  assert.equal(dot.points.length, 2)
  assert.equal(dot.h, 4)
  stroke.append(pt(12, 32))
  stroke.append(pt(108, 78))
  const a = stroke.draw()
  assert.equal(a.id, dot.id)
  assert.equal(a.points.length, 2)
  assert.deepEqual([a.x, a.y, a.w, a.h], [10, 30, 100, 50])
  assert.ok(resizable(a))
  assert.equal(inkScale(a), 1)
  const crop = cropped(a, rect(0.25, 0, 0.5, 1))
  const double = { ...crop, ...scaleSize(crop, 2) }
  const full = uncrop(double)
  assert.equal(full.w, 200)
  assert.equal(full.h, 100)
  assert.equal(full.points, a.points)
  assert.equal(full.weight, brush.weight)
  assert.equal(inkScale(full), 2)
  assert.equal(inkScale({ ...full, ...scaleSize(full, 0.5) }), 1)
  const first = item('image', 'First', rect(0, 0, 300, 120))
  const result = arrange([first, a], 'equalW', 0)
  const sized = result.find((i) => i.kind === 'ink')
  assert.equal(inkScale(sized), 3)
  assert.equal(sized.h, 150)
  assert.equal(sized.points, a.points)
  assert.equal(a.inkScale, undefined)
})
