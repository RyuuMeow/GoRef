import { sample } from './board.mjs'
import test from 'node:test'
import { silhouette, resolution, fitModel } from '../src/framing.ts'
test('portrait framing includes alpha edges, preserves position on refit and resolves by long side', () => {
  const bytes = new Uint8Array(400 * 300 * 4)
  for (let y = 20; y < 270; y++) for (let x = 140; x < 260; x++) bytes[(y * 400 + x) * 4 + 3] = 255
  const r = silhouette(bytes, 400, 300)
  assert.equal(r.w, 135)
  assert.equal(r.h, 265)
  assert.equal(r.y, 22.5)
  const refitted = fitModel(item('model', 'obj', rect(10, 20, 400, 300)), r)
  assert.equal(refitted.x, 142.5)
  assert.equal(refitted.y, 42.5)
  assert.deepEqual(resolution(2048, refitted.modelRatio), { width: 1043, height: 2048 })
  assert.deepEqual(resolution(1024), { width: 1024, height: 768 })
})
test('audio sorting uses the trimmed length and extensions match native filters', () => {
  for (const ext of ['mp3', 'wav', 'ogg', 'oga', 'weba', 'm4a', 'aac', 'flac', 'opus'])
    assert.equal(kindOf('song.' + ext.toUpperCase()), 'audio')
  const a = item('audio', 'a', rect(0, 0, 384, 104), { duration: 30, trim: { start: 3, end: 6 } })
  const b = item('audio', 'b', rect(0, 0, 384, 104), { duration: 5 })
  assert.deepEqual(
    sorted([b, a], 'duration', false).map((x) => x.name),
    ['a', 'b'],
  )
})
import { parseHex, hsvOf, toHex, colorValues, colorName } from '../src/paint.ts'
test('eyedropper displays lightness before saturation, and preserves format choices', () => {
  assert.deepEqual(colorValues('#e85028'), {
    HLS: '13°  53%  81%',
    HSV: '13°  83%  91%',
    RGB: '232  80  40',
    HEX: '#E85028',
  })
  assert.deepEqual(colorValues('#ff7269', 'clipboard'), {
    HLS: '(4, 71, 100)',
    HSV: '(4, 59, 100)',
    RGB: '(255, 114, 105)',
    HEX: '#FF7269',
  })
  for (const [hex, name] of [
    ['#000000', 'Black'],
    ['#ffffff', 'White'],
    ['#747474', 'Gray'],
  ]) {
    assert.equal(colorName(hex), name)
    assert.ok(colorValues(hex).HLS.endsWith('  0%'))
  }
  assert.deepEqual(appPrefs({}).colorFormats, ['HSV'])
  assert.deepEqual(appPrefs({ colorFormats: [] }).colorFormats, [])
  assert.deepEqual(appPrefs({ colorFormats: ['HEX', 'RGB', 'HEX', 'X'] }).colorFormats, ['RGB', 'HEX'])
})
test('color picker exact values, short input and neutral hue', () => {
  for (const hex of ['#ffffff', '#000000', '#ff00ff', '#ff8844', '#123abc', '#396168', '#777777'])
    assert.equal(toHex(hsvOf(hex)), hex)
  assert.equal(hsvOf('#ababab', 205).h, 205)
  assert.equal(parseHex('#d0F', true), '#dd00ff')
  assert.equal(parseHex('aaGA11'), undefined)
  assert.equal(parseHex('#FFF'), undefined)
  assert.equal(parseHex('FeDC12'), '#fedc12')
})
import {
  shapeHandles,
  reshape,
  copyTree,
  checkParents,
  transfer,
  makeShape,
  regroup,
  groupPath,
} from '../src/objects.ts'
import { retext, restyle, runsOf } from '../src/rich.ts'
import { paletteOf } from '../src/colors.ts'
import assert from 'node:assert/strict'
import {
  fit,
  fitAround,
  scaleSize,
  intersects,
  shiftLayer,
  zoom,
  arrange,
  sorted,
  display,
  item,
  rect,
  world,
  screen,
  kindOf,
  validURL,
  validClip,
  youtube,
} from '../src/model.ts'
import { layerCommand, moveLayers, topLayers, orderedItems } from '../src/layers.ts'
test('fit avoids a floating library on any side, preserves the scale cap', () => {
  const image = item('image', 'image', rect(32, 96, 420, 240))
  for (const dock of [
    rect(0, 40, 290, 570),
    rect(810, 120, 340, 710),
    rect(51, 8, 1112, 350),
    rect(18, 600, 1162, 210),
    rect(320, 226, 350, 310),
  ]) {
    const v = fitAround([image], 1200, 820, 4, dock)
    const frame = display(image, v)
    assert.ok(!intersects(frame, dock))
    assert.ok(frame.x >= 0 && frame.y >= 0 && frame.x + frame.w <= 1200 && frame.y + frame.h <= 820)
    assert.ok(v.z <= 4)
  }
  assert.deepEqual(fitAround([image], 1200, 820, 16), fit([image], 1200, 820))
})
test('selection keeps relative layer order when inserted, grouped or moved out', () => {
  const list = Array.from('zabcd', (id) => ({
    ...item(id === 'z' ? 'box' : 'image', id, rect(0, 0, 10, 10)),
    id,
  }))
  const stack = (xs) =>
    topLayers(xs)
      .map((x) => x.id)
      .join('')
  assert.equal(stack(list), 'dcbaz')
  const moved = moveLayers(list, ['a', 'c'], { path: [], ref: 'd', after: false })
  assert.equal(stack(moved), 'cadbz')
  const grouped = regroup(moved, ['a', 'c'], ['g'])
  const locked = grouped.map((a) => (a.id === 'c' ? { ...a, locked: true } : a))
  assert.equal(layerCommand(locked, new Set(['c', 'a']), 'back'), locked)
  assert.equal(moveLayers(locked, ['c', 'a'], { path: [], ref: 'd', after: true }, ['g']), locked)
  assert.equal(moveLayers(locked, ['c'], { path: [], ref: 'd', after: true }), locked)
  assert.equal(stack(layerCommand(locked, new Set(['b']), 'front')), 'bcadz')
  const raised = layerCommand(grouped, new Set(['b']), 'front')
  assert.equal(stack(raised), 'bcadz')
  const next = layerCommand(raised, new Set(['c', 'a']), 'lower')
  assert.equal(stack(next), 'bdcaz')
  assert.equal(stack(layerCommand(next, new Set(['a']), 'raise')), 'bdacz')
  const inside = moveLayers(next, ['b'], { path: ['g'], ref: 'a', after: false })
  assert.equal(stack(inside), 'dcbaz')
  assert.deepEqual(groupPath(inside.find((x) => x.id === 'b')), ['g'])
  const outside = moveLayers(inside, ['b'], { path: [], ref: 'd', after: false })
  assert.equal(stack(outside), 'bdcaz')
  assert.deepEqual(groupPath(outside.find((x) => x.id === 'b')), [])
  const nested = moveLayers(outside, ['c', 'a'], { path: ['other'], ref: 'b', after: false }, ['g'])
  assert.deepEqual(groupPath(nested.find((x) => x.id === 'a')), ['other', 'g'])
  assert.equal(moveLayers(nested, ['c', 'a'], { path: ['other', 'g'], after: false }, ['other']), nested)
  assert.equal(stack(layerCommand(outside, new Set(['z']), 'front')), 'bdcaz')
  assert.equal(stack(moveLayers(outside, ['z'], { path: [], ref: 'b', after: false })), 'bdcaz')
  assert.deepEqual(orderedItems(outside, 'order', true), topLayers(outside).reverse())
})
import { gridStep } from '../src/preferences.ts'
import { snapGroup, snapMove, snapResize, snapReshape } from '../src/snap.ts'

test('resize from all four corners keeps opposite anchor, prioritizes objects and respects zoom', () => {
  const frame = rect(0, 0, 100, 50)
  for (let corner = 0; corner < 4; corner++) {
    const x = corner % 2 ? 1 : -1,
      y = corner < 2 ? -1 : 1
    const opposite = { x: x > 0 ? 0 : 100, y: y > 0 ? 0 : 50 }
    const edge = opposite.x + x * 121
    const delta = { x: 18 * x, y: 9 * y }
    const other = [rect(edge, 220, 20, 20)]
    const result = snapResize(frame, corner, delta, other, 1, 24)
    assert.deepEqual(result.anchor, opposite)
    assert.ok(Math.abs(result.scale - 1.21) < 1e-8)
    assert.deepEqual(
      result.guides.map((g) => g.value),
      [edge],
    )
    const far = snapResize(frame, corner, delta, other, 4, 0)
    assert.equal(far.guides.length, 0)
    assert.ok(Math.abs(far.scale - 1.18) < 1e-8)
  }
  const grid = snapResize(frame, 3, { x: 18, y: 9 }, [], 1, 24)
  assert.ok(Math.abs(grid.scale - 1.2) < 1e-8)
  assert.ok(snapResize(frame, 3, { x: -500, y: -500 }, [], 1, 48).scale >= 0.12)
})
test('resizing aligns equal spacing and free or constrained shape handles', () => {
  const result = snapResize(
    rect(0, 0, 39, 30),
    3,
    { x: 0, y: 0 },
    [rect(60, 0, 20, 90), rect(100, 0, 20, 90)],
    1,
    0,
  )
  assert.ok(Math.abs(result.scale * 39 - 40) < 1e-8)
  assert.deepEqual(
    result.guides.map((g) => g.gap),
    [20, 20],
  )
  const a = makeShape('rectangle', { x: 0, y: 0 }, { x: 50, y: 30 }, 2, '#ffffff', false)
  const side = snapReshape(a, 7, { x: 19, y: 160 }, false, [], 1, 24)
  assert.deepEqual(shapeHandles(side.item)[3], { x: 72, y: 30 })
  const square = snapReshape(a, 3, { x: 19, y: 38 }, true, [rect(72, 100, 40, 10)], 1, 0)
  assert.deepEqual(shapeHandles(square.item)[3], { x: 72, y: 72 })
  const arrow = makeShape('arrow', { x: 140, y: 90 }, { x: 20, y: 30 }, 2, '#ffffff', false)
  const adjusted = snapReshape(arrow, 0, { x: 7, y: -2 }, false, [rect(150, 200, 18, 16)], 1, 24)
  assert.deepEqual(shapeHandles(adjusted.item), [
    { x: 150, y: 96 },
    { x: 20, y: 30 },
  ])
})
import { trimEdge, uncrop, validCrop, edgeAt } from '../src/crop.ts'
import { initialPose, orbit, validPose, wheelPose, defaultLight, aimLight, validLight } from '../src/orbit.ts'
import { captureTree, pasteTree } from '../src/paste.ts'
test('both snap controls persist independently, grid aligns to visible pitch and object wins per axis', () => {
  assert.equal(appPrefs({}).snapObjects, false)
  assert.equal(appPrefs({ snapGrid: true }).snapGrid, true)
  assert.equal(appPrefs({ snapObjects: true }).snapGrid, false)
  for (const z of [0.07, 0.25, 0.33, 1, 1.8, 2, 8, 16]) {
    const step = gridStep(24, z)
    assert.ok(step * z >= 24 && step * z < 48)
    const d = snapMove(rect(0, 0, 30, 20), { x: step * 2.4, y: -step * 0.6 }, [], z, step)
    assert.equal(d.delta.x, 2 * step)
    assert.equal(d.delta.y, -step)
  }
  const box = rect(2, 5, 100, 50)
  const near = snapMove(box, { x: 24, y: 18 }, [rect(55, 150, 50, 30)], 1, 24)
  assert.equal(near.delta.x, 28)
  assert.equal(near.delta.y, 19)
  assert.deepEqual(near.guides, [{ axis: 'x', value: 80, from: 24, to: 180 }])
  const far = snapMove(box, { x: 24, y: 18 }, [rect(55, 150, 50, 30)], 2, 0)
  assert.equal(far.guides.length, 0)
  const flush = snapMove(box, { x: 0, y: 0 }, [rect(100, 57, 25, 20)], 1, 0)
  assert.deepEqual(flush.delta, { x: -2, y: 2 })
})
test('group drag ignores own members and excludes immovable objects', () => {
  const a = item('image', 'a', rect(10, 20, 40, 60))
  const b = item('image', 'b', rect(85, 50, 10, 5))
  const c = item('image', 'c', rect(400, 400, 10, 10), { locked: true })
  const target = item('image', 'd', rect(150, 80, 20, 20))
  const moving = snapGroup([a, b, c, target], [a.id, b.id, c.id])
  assert.deepEqual(moving.frame, rect(10, 20, 85, 60))
  assert.deepEqual(moving.others, [target])
  assert.equal(moving.ids.size, 2)
})
test('equal gaps extend a row and column in either direction or center the middle neighbour', () => {
  for (const vertical of [false, true]) {
    const box = (x) => (vertical ? rect(10, x, 30, 32) : rect(x, 10, 32, 30))
    for (const [other, x, offset] of [
      [[0, 50], 103, -3],
      [[50, 100], -2, 2],
      [[0, 100], 47, 3],
    ]) {
      const move = snapMove(box(x), { x: 0, y: 0 }, other.map(box), 1, 24)
      assert.equal(vertical ? move.delta.y : move.delta.x, offset)
      assert.deepEqual(
        move.guides.filter((g) => g.gap).map((g) => g.gap),
        [18, 18],
      )
      assert.ok(!snapMove(box(x), { x: 0, y: 0 }, other.map(box), 4, 0).guides.some((g) => g.gap))
    }
  }
})
test('crop clamps opposite edges and restores original extents after scaling', () => {
  const a = item('image', 'a', rect(10, 30, 200, 100))
  const cut = trimEdge(a, 'nw', 50, 25, 1)
  assert.ok(validCrop(cut.crop))
  assert.equal(edgeAt({ x: 60, y: 55 }, cut), 'nw')
  assert.deepEqual(uncrop(cut), { ...a, crop: undefined })
  const scaled = uncrop({ ...cut, w: 300, h: 150 })
  assert.deepEqual([scaled.x, scaled.y, scaled.w, scaled.h], [-40, 5, 400, 200])
  const min = trimEdge(cut, 'se', -800, -800, 1)
  assert.ok(min.w > 11.99 && min.h > 11.99)
  assert.ok(!validCrop(rect(0.9, 0, 0.4, 1)))
})
test('camera controls leave other axes unchanged and stay bounded', () => {
  for (const f of ['a.GLB', 'b.gltf', 'c.obj', 'd.STL']) assert.equal(kindOf(f), 'model')
  assert.equal(kindOf('https://example.com/foo.glb'), 'link')
  const p = orbit(initialPose, 0, 98, 210, 400, 300)
  assert.ok(validPose(p))
  assert.equal(p.zoom, 1)
  const q = orbit(p, 1, 20, -15, 400, 300)
  assert.equal(q.x, 0.05)
  assert.equal(q.y, -0.05)
  assert.equal(q.pitch, p.pitch)
  assert.equal(orbit(q, 2, 0, -20, 400, 300), q)
  const r = wheelPose(q, 20)
  const light = aimLight(defaultLight, 21, -1400)
  assert.ok(validLight(light) && light.yaw !== defaultLight.yaw && !light.unlit)
  assert.equal(light.pitch, Math.PI / 2)
  assert.equal(r.zoom, 12)
  assert.ok(validPose(r))
  assert.ok(!validPose({ ...p, x: Infinity }))
  assert.ok(!validPose({ ...p, zoom: 0 }))
})
test('paste keeps nested Box content, geometry, pose and separate group identities across scopes', () => {
  const a = item('box', 'box', rect(100, 200, 100, 60), { group: 'A', parent: 'old' })
  const b = item('model', 'cam', rect(110, 210, 100, 60), { group: 'A', parent: 'old', pose: initialPose })
  const c = item('text', 'abc', rect(-10, -20, 80, 40), { text: 'abc', parent: a.id })
  const tree = captureTree([a, b, c], new Set([a.id, b.id]))
  const { copies, roots } = pasteTree(tree, [a, b], 'new', { x: 200, y: 250 })
  assert.deepEqual(
    roots,
    copies.slice(0, 2).map((a) => a.id),
  )
  assert.notEqual(copies[0].id, a.id)
  assert.equal(copies[0].parent, 'new')
  assert.notEqual(copies[0].group, 'A')
  assert.equal(copies[0].group, copies[1].group)
  assert.equal(copies[1].x - copies[0].x, 10)
  assert.equal(copies[1].pose, initialPose)
  assert.equal(copies[2].parent, copies[0].id)
  assert.equal(copies[2].x, -10)
  assert.equal(a.parent, 'old')
})
import { canvasPrefs, appPrefs, sizeOnImport } from '../src/preferences.ts'
test('mixed formatting survives insertion, Unicode and apply-to-all', () => {
  const a = item('text', '', rect(0, 0, 100, 20), { text: '稿件一\nABC', weight: 20, color: '#ffffff' })
  const local = restyle(a, { weight: 32 }, { start: 4, end: 7 })
  assert.deepEqual(
    runsOf(local).map((r) => [r.text, r.weight]),
    [
      ['稿件一\n', 20],
      ['ABC', 32],
    ],
  )
  const edited = retext(local, '稿件二\nABC')
  assert.equal(edited.runs[1].weight, 32)
  assert.equal(restyle(edited, { weight: 18 }).runs, undefined)
  assert.equal(restyle(edited, { weight: 18 }).text, '稿件二\nABC')
})
test('text effects survive edits and turning them back off joins adjacent runs', () => {
  const a = item('text', '', rect(0, 0, 100, 20), { text: '海岸線與燈塔' })
  const style = { bold: true, italic: true, underline: true, shadow: true }
  const local = restyle(a, style, { start: 0, end: 3 })
  for (const k of Object.keys(style)) {
    assert.equal(runsOf(local)[0][k], true)
    assert.equal(!!runsOf(local)[1][k], false)
    assert.equal(runsOf(retext(local, '海岸線與燈塔。'))[0][k], true)
  }
  const plain = restyle(local, { bold: false, italic: false, underline: false, shadow: false })
  assert.equal(plain.runs, undefined)
  assert.equal(!!plain.shadow, false)
  assert.equal(plain.text, a.text)
})
test('nested boxes, independent copies and cyclic move protection', () => {
  const r = rect(2, 8, 150, 120)
  const root = item('box', 'root', r)
  const sub = item('box', 'inner', r, { parent: root.id })
  const asset = item('image', 'source', r, { parent: sub.id, grayscale: true })
  const tree = [root, sub, asset]
  checkParents(tree)
  assert.throws(() => checkParents([{ ...root, parent: sub.id }, sub]))
  assert.equal(transfer(tree, new Set([root.id]), sub.id), tree)
  const copies = copyTree(tree, new Set([root.id]), 10)
  checkParents(copies)
  assert.notEqual(copies[0].id, root.id)
  assert.equal(copies[1].parent, copies[0].id)
  assert.equal(copies[2].parent, copies[1].id)
  assert.equal(transfer(tree, new Set([asset.id]), root.id).at(-1).parent, root.id)
})
test('dragging whole groups maintains subgroups and blocks recursive drops', () => {
  const a = item('image', 'A', rect(5, 7, 20, 30), { group: '概念', subgroups: ['光線'] })
  const list = [a]
  assert.equal(regroup(list, [a.id], ['概念', '光線'], ['概念']), list)
  const moved = regroup(list, [a.id], ['Mood'], ['概念'])
  assert.deepEqual(groupPath(moved[0]), ['Mood', '概念', '光線'])
  assert.deepEqual(groupPath(regroup(moved, [a.id], [])[0]), [])
})
test('shift constrains vector geometry in world coordinates', () => {
  const start = { x: 65, y: 30 },
    end = { x: 23, y: 32 }
  const r = makeShape('rectangle', start, end, 3, '#ffffff', true)
  assert.equal(r.w, r.h)
  const arrow = makeShape('arrow', start, end, 3, '#ffffff', true)
  assert.equal(arrow.reverseX, true)
  assert.ok(arrow.h <= 0.01 && arrow.w >= 42)
})
test('import sizing preserves aspect, metadata and original size until configured', () => {
  for (const kind of ['image', 'video', 'model', 'audio']) {
    const a = item(kind, 'sample', rect(0, 0, 80, 200), { naturalW: 800, naturalH: 2000 })
    assert.equal(sizeOnImport(a, appPrefs({})), a)
    for (const [importAxis, w, h] of [
      ['long', 128, 320],
      ['width', 320, 800],
      ['height', 128, 320],
    ]) {
      assert.deepEqual(sizeOnImport(a, appPrefs({ importAxis, importSize: 320 })), { ...a, w, h })
    }
    const b = { ...a, w: 200, h: 80 }
    assert.deepEqual(sizeOnImport(b, appPrefs({ importAxis: 'long', importSize: 320 })), {
      ...b,
      w: 320,
      h: 128,
    })
  }
  const link = item('link', 'page', rect(0, 0, 306, 82))
  assert.equal(sizeOnImport(link, appPrefs({ importAxis: 'height', importSize: 256 })), link)
  assert.equal(appPrefs({ importAxis: 'bad' }).importAxis, 'auto')
  assert.equal(appPrefs({ importSize: -19 }).importSize, 32)
  assert.equal(appPrefs({ importSize: 9000 }).importSize, 8192)
  assert.equal(canvasPrefs({ modelBackground: 'url(example)' }).modelBackground, 'transparent')
  assert.equal(canvasPrefs({ modelBackground: '#F0A8B0' }).modelBackground, '#f0a8b0')
})
test('settings clamp persisted values and preserve supported grid settings', () => {
  assert.deepEqual(canvasPrefs({ grid: 'cross', pitch: 0, contrast: 101, gap: 11, cols: -2 }), {
    bakeWidth: 2048,
    modelBackground: 'transparent',
    ambientColor: '#ffffff',
    keyColor: '#fff7ed',
    keyStrength: 100,
    ambient: 16,
    shadows: true,
    grid: 'cross',
    pitch: 12,
    contrast: 55,
    gap: 11,
    cols: 0,
  })
  assert.equal(appPrefs({}).gifHover, false)
  assert.equal(appPrefs({}).loopVideo, false)
  assert.equal(appPrefs({ previewWidth: 99999 }).previewWidth, 1024)
  assert.equal(canvasPrefs({ bakeWidth: 99999 }).bakeWidth, 2048)
  assert.equal(canvasPrefs({ keyColor: 'nope' }).keyColor, '#fff7ed')
  assert.equal(canvasPrefs({ ambient: -0.52 }).ambient, 0)
  assert.equal(canvasPrefs({ keyStrength: 800 }).keyStrength, 250)
  assert.equal(appPrefs({}).locateOnClick, true)
  assert.equal(appPrefs({ locateOnClick: false }).locateOnClick, false)
  assert.equal(appPrefs({ viewLocked: true }).editLocked, false)
  assert.equal(appPrefs({ accent: 'unknown', theme: 'light' }).accent, 'blue')
  assert.equal(appPrefs({}).theme, 'light')
  assert.equal(appPrefs({ theme: 'dark', accent: 'mint' }).theme, 'dark')
})
test('raise/lower preserve the relative order of selected and unselected items', () => {
  const list = Array.from('abcdef').map((id) => ({ id }))
  const pick = new Set(['b', 'c', 'e'])
  const ids = (l) => l.map((i) => i.id).join('')
  assert.equal(ids(shiftLayer(list, pick, true)), 'adbcfe')
  assert.equal(ids(shiftLayer(list, pick, false)), 'bcaedf')
  assert.equal(ids(list), 'abcdef')
})
test('text resizing changes object scale without rewriting font sizes', () => {
  const t = item('text', '註記', rect(5, 10, 50, 20), { weight: 17, text: 'AB' })
  const rich = restyle(t, { weight: 21 }, { start: 1, end: 2 })
  const scaled = { ...rich, ...scaleSize(rich, 1.5) }
  const image = item('image', 'sample', rect(0, 50, 100, 42))
  const result = arrange([image, scaled], 'equalW')[1]
  assert.equal(result.textScale, 2)
  assert.equal(result.w, 100)
  assert.equal(result.h, 40)
  assert.deepEqual(
    runsOf(result).map((r) => r.weight),
    [17, 21],
  )
  assert.equal(retext(result, 'ABC').textScale, 2)
})
test('resizing a sticky note fixes its wrap width through deletion and retyping', () => {
  const note = item('text', 'Note', rect(10, 12, 260, 80), { text: 'a long line', paper: '#ffefb6' })
  assert.equal(scaleSize(note, 1).fixedPaperWidth, undefined)
  assert.equal(scaleSize({ ...note, paper: undefined }, 2).fixedPaperWidth, undefined)
  for (const scale of [0.6, 1.5]) {
    const resized = { ...note, ...scaleSize(note, scale) }
    const cleared = retext(resized, '')
    const short = retext(cleared, '字')
    for (const a of [resized, cleared, short]) {
      assert.equal(a.fixedPaperWidth, true)
      assert.equal(a.w, note.w * scale)
      assert.equal(a.textScale, scale)
    }
  }
  assert.equal(note.fixedPaperWidth, undefined)
})
test('anchor stays put over zoom and text dimensions scale from a 100% base', () => {
  const a = item('text', 'text', rect(10, 12, 133, 22))
  const view = fit([a], 1400, 820)
  const cursor = { x: 700, y: 478 }
  for (const f of [0.01, 0.5, 1, 4, 25]) {
    const v = zoom(view, cursor, f)
    assert.deepEqual(screen(world(cursor, view), v), cursor)
    assert.equal(display(a, v).h, 22 * v.z)
    assert.equal(display(a, v).w, 133 * v.z)
  }
})
test('all layouts respect dimensions, world-space labels and locks', () => {
  const list = [
    ...sample().items,
    item('text', 'text', rect(100, 100, 140, 18)),
    { ...sample().items[0], locked: true },
  ]
  for (const mode of ['grid', 'masonry', 'row', 'column']) {
    const result = arrange(list, mode, 16)
    assert.equal(result.length, 8)
    assert.equal(result.at(-1).w, 140)
    for (const a of result)
      for (const b of result) {
        if (a.id === b.id) continue
        const v = { x: 0, y: 0, z: 0.5 },
          p = display(a, v),
          q = display(b, v)
        assert.ok(
          p.x + p.w + 8 <= q.x || q.x + q.w + 8 <= p.x || p.y + p.h + 8 <= q.y || q.y + q.h + 8 <= p.y,
        )
      }
  }
})
test('compact rows use actual widths even when a later column has a huge rectangle', () => {
  const list = [80, 120, 200, 1024, 600, 500].map((w, i) =>
    item(i < 3 ? 'image' : 'shape', '', rect(0, 0, w, 75)),
  )
  const grid = arrange(list, 'grid', 9, 3)
  assert.deepEqual(
    grid.map((a) => [a.x, a.y]),
    [
      [0, 0],
      [89, 0],
      [218, 0],
      [0, 84],
      [1033, 84],
      [1642, 84],
    ],
  )
  for (const [i, a] of arrange(list, 'grid', 9).entries()) assert.equal(a.w, list[i].w)
})
test('editing actual handles retains direction and fixed endpoints after crossing', () => {
  const arrow = makeShape('arrow', { x: 150, y: 90 }, { x: 20, y: 30 }, 3, '#ffeeaa', false)
  const edited = reshape(arrow, 0, { x: -160, y: -80 }, false)
  assert.deepEqual(shapeHandles(edited), [
    { x: -10, y: 10 },
    { x: 20, y: 30 },
  ])
  assert.equal(edited.id, arrow.id)
  const rectShape = makeShape('rectangle', { x: 0, y: 0 }, { x: 50, y: 30 }, 2, '#00ffaa', false)
  assert.deepEqual(shapeHandles(reshape(rectShape, 7, { x: 20, y: 30 }, false))[3], { x: 70, y: 30 })
})
test('justified photos preserve aspect and fill rows without overlap', () => {
  const list = sample().items.filter((a) => a.kind === 'image' || a.kind === 'video'),
    packed = arrange(list, 'justify', 15)
  for (const [i, a] of packed.entries()) {
    assert.ok(Math.abs(a.w / a.h - list[i].w / list[i].h) < 0.0001)
    const next = packed[i + 1]
    if (!next || next.y !== a.y) assert.ok(Math.abs(a.x + a.w - 1042) < 0.0001)
    else assert.ok(Math.abs(a.x + a.w + 15 - next.x) < 0.0001)
  }
})
test('numeric file sorting is stable and non-mutating', () => {
  const list = ['a10', 'a3', 'a1'].map((n) => item('image', n, rect(1, 1, 10, 10)))
  assert.deepEqual(
    sorted(list, 'name', false).map((a) => a.name),
    ['a1', 'a3', 'a10'],
  )
  assert.equal(list[0].name, 'a10')
  assert.equal(sorted(list, 'area', true)[0].name, 'a1')
})
test('image palette preferences bound the number of colors without padding simple images', () => {
  assert.equal(appPrefs({}).paletteSize, 6)
  assert.equal(appPrefs({ paletteSize: 0 }).paletteSize, 1)
  assert.equal(appPrefs({ paletteSize: 900 }).paletteSize, 64)
  const pixels = new Uint8ClampedArray(
    Array.from({ length: 64 }, (_, i) => [(i % 8) * 32, (i >> 3) * 32, 0, 255]).flat(),
  )
  for (const size of [1, 3, 6, 12, 64]) assert.equal(paletteOf(pixels, size).length, size)
  assert.deepEqual(paletteOf(pixels.slice(0, 4), 64), ['#000000'])
})

test('palette skips transparent pixels and orders swatches by luminance', () => {
  assert.deepEqual(
    paletteOf(new Uint8ClampedArray([255, 255, 255, 255, 240, 50, 50, 255, 0, 0, 0, 255, 0, 255, 0, 0])),
    ['#000000', '#f03232', '#ffffff'],
  )
})
test('links are typed, unsafe URLs rejected, invalid ranges rejected', () => {
  assert.equal(kindOf('https://foo.bar/m.mov?a=1'), 'video')
  assert.equal(kindOf('https://site.test/a.webp'), 'image')
  assert.equal(kindOf('https://example.org'), 'link')
  assert.equal(youtube('https://youtu.be/0123456789A'), '0123456789A')
  for (const s of ['javascript:alert(1)', 'file:///x.png', 'data:text/html,bad', 'https://foo@bar.com/'])
    assert.equal(validURL(s), undefined)
  assert.ok(validClip({ name: '有效', start: 0, end: 4 }, 4))
  assert.ok(!validClip({ name: '錯誤', start: 3, end: 5 }, 4))
})

test('automatic layouts never enlarge fixed objects or a lone photo in a mixed selection', () => {
  const list = [
    item('markdown', '', rect(-2400, -40, 720, 960)),
    item('mindmap', '', rect(-800, 120, 740, 174)),
    item('palette', '', rect(120, -180, 300, 48)),
    item('image', '', rect(2100, -400, 80, 60)),
    item('pdf', '', rect(3200, 120, 400, 560)),
    item('audio', '', rect(1150, 240, 384, 104)),
    item('box', '', rect(4400, 240, 200, 132)),
    item('palette', '', rect(15000, 240, 680, 58)),
  ]
  for (const mode of ['justify', 'grid', 'masonry', 'row', 'column']) {
    for (const cols of [0, 1, 3]) {
      const result = arrange(list, mode, 16, cols)
      for (const [i, a] of result.entries()) {
        assert.deepEqual({ ...a, x: list[i].x, y: list[i].y }, list[i])
        for (const b of result.slice(i + 1))
          assert.ok(
            a.x + a.w + 16 <= b.x || b.x + b.w + 16 <= a.x || a.y + a.h + 16 <= b.y || b.y + b.h + 16 <= a.y,
          )
      }
      assert.deepEqual(arrange(result, mode, 16, cols), result)
    }
  }
})
test('empty space, a partial last row and extreme image sizes never cause runaway growth', () => {
  for (const gap of [0, 16, 999]) {
    for (const cols of [0, 1, 2, 4]) {
      for (const list of [
        [100, 100, 100, 100, 100],
        [16, 4096, 64, 8192, 8],
        [160, 160, 260, 260, 210],
      ]) {
        const original = list.map((h, i) => item('image', '', rect(80000 * i, 0, h * 1.5, h)))
        const result = arrange(original, 'justify', gap, cols)
        const again = arrange(result, 'justify', gap, cols)
        for (const [i, a] of result.entries()) {
          assert.ok(a.h >= list[i] * 0.5 && a.h <= list[i] * 1.5)
          assert.ok(Math.abs(a.w / a.h - 1.5) < 1e-6)
          for (const key of ['x', 'y', 'w', 'h']) assert.ok(Math.abs(again[i][key] - a[key]) < 1e-6)
        }
      }
    }
  }
})
test('a wide poster only reserves space in its own masonry column', () => {
  const list = [160, 120, 80, 1000, 60, 70].map((w) => item('image', '', rect(0, 0, w, 100)))
  const result = arrange(list, 'masonry', 16, 3)
  assert.deepEqual(
    result.map((a) => a.x),
    [0, 1016, 1152, 0, 1016, 1152],
  )
})
