import test from 'node:test'
import assert from 'node:assert/strict'
import { stabilize, beginStroke } from '../src/ink.ts'
import { pt, rect, item, arrange, resizable, inkScale, scaleSize } from '../src/model.ts'
import { cropped, uncrop } from '../src/crop.ts'
import { appPrefs } from '../src/preferences.ts'
import { makeShape } from '../src/objects.ts'
import { marqueeHits } from '../src/paths.ts'

const brush = { weight: 4, pattern: 'dashed', color: '#005bba' }
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-7, a + ' != ' + b)
test('a marquee inside an outline selects its contents and only picks up the outline at the stroke', () => {
  const frame = makeShape('rectangle', pt(110, 100), pt(10, 20), 8, brush.color, false)
  const photo = item('image', 'Photo', rect(45, 40, 20, 20))
  const inside = rect(15, 25, 90, 70)
  assert.deepEqual([frame, photo].filter((a) => marqueeHits(a, inside)), [photo])
  assert.equal(marqueeHits(photo, rect(48, 45, 2, 2)), true)
  for (const pattern of ['solid', 'dashed', 'dotted']) {
    const a = { ...frame, pattern }
    assert.equal(marqueeHits(a, inside), false)
    for (const edge of [rect(14, 40, 6, 5), rect(50, 24, 2, 5), rect(98, 40, 8, 4), rect(50, 92, 8, 4)])
      assert.equal(marqueeHits(a, edge), true)
    assert.equal(marqueeHits(a, rect(0, 10, 120, 100)), true)
    assert.equal(marqueeHits(a, rect(114, 60, 8, 5)), true)
    assert.equal(marqueeHits(a, rect(115, 60, 8, 5)), false)
  }
  const half = cropped(frame, rect(0.5, 0, 0.5, 1))
  assert.equal(marqueeHits(half, rect(0, 40, 80, 10)), false)
  assert.equal(marqueeHits(half, rect(90, 40, 30, 10)), true)
})
test('line and arrow selection follows their direction and includes the arrowhead', () => {
  const line = makeShape('line', pt(110, 20), pt(10, 120), 4, brush.color, false)
  assert.equal(marqueeHits(line, rect(15, 25, 12, 10)), false)
  assert.equal(marqueeHits(line, rect(58, 68, 4, 4)), true)
  const arrow = makeShape('arrow', pt(0, 0), pt(100, 0), 4, brush.color, false)
  assert.equal(marqueeHits(arrow, rect(85, 7, 3, 3)), true)
  assert.equal(marqueeHits(arrow, rect(35, 7, 3, 3)), false)
})
test('a resized freehand loop has an empty center and a selectable outline', () => {
  const stroke = beginStroke(pt(12, 32), brush, 0, 1)
  for (const p of [pt(112, 32), pt(112, 132), pt(12, 132), pt(12, 32)]) stroke.append(p)
  const loop = stroke.draw()
  const large = { ...loop, ...scaleSize(loop, 2) }
  assert.equal(marqueeHits(large, rect(55, 55, 100, 100)), false)
  assert.equal(marqueeHits(large, rect(210, 100, 4, 20)), true)
  assert.equal(marqueeHits(large, rect(20, 36, 4, 2)), true)
})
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
