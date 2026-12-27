import assert from 'node:assert/strict'
import test from 'node:test'
import { hasMediaFile, isLinked, withSource } from '../src/linkedAssets.ts'

const photo = {
  id: 'tile',
  kind: 'image',
  name: '海岸',
  x: 23,
  y: 22,
  w: 93,
  h: 197,
  parent: 'closed',
  crop: { x: 0.1, y: 0.2, w: 0.5, h: 0.4 },
  asset: { id: 'original', name: 'coast.png', linked: true, missing: false, size: 12 },
}
test('only local media with an original in a reference project can be reloaded', () => {
  const empty = new Set()
  const pasted = { ...photo, asset: { ...photo.asset, linked: false } }
  assert.equal(isLinked(photo, 'copy', empty, {}), false)
  assert.equal(isLinked(photo, 'reference', empty, {}), true)
  assert.equal(isLinked(pasted, 'reference', empty, {}), false)
  assert.equal(hasMediaFile({ ...photo, asset: undefined, src: 'https://example.org/image.png' }), false)
  assert.equal(hasMediaFile({ ...photo, kind: 'markdown' }), false)
})
test('saved references are determined per handle, including missing and formerly linked files', () => {
  const pasted = { ...photo, asset: { ...photo.asset, id: 'paste', linked: false } }
  const saved = new Set([photo.asset.id, pasted.asset.id])
  const links = { original: false }
  assert.equal(isLinked(photo, 'reference', saved, links), true)
  assert.equal(isLinked(pasted, 'reference', saved, links), false)
  assert.equal(isLinked(photo, 'copy', saved, links), false)
  assert.equal(isLinked(photo, 'reference', saved, {}), false)
  assert.equal(isLinked(photo, 'reference', saved, { original: true }), true)
})
test('refresh changes the media handle without moving, renaming or uncropping the tile', () => {
  const asset = { ...photo.asset, id: 'replacement' }
  const result = withSource(photo, {
    ...photo,
    asset,
    name: 'new',
    w: 420,
    h: 360,
    naturalW: 840,
    naturalH: 720,
  })
  assert.equal(result.asset, asset)
  assert.equal(result.naturalW, 840)
  assert.equal(result.naturalH, 720)
  for (const key of ['id', 'name', 'x', 'y', 'w', 'h', 'parent', 'crop'])
    assert.deepEqual(result[key], photo[key])
  assert.equal(photo.asset.id, 'original')
})
test('refresh respects valid audio trims and clamps a shortened PDF', () => {
  const audio = { ...photo, kind: 'audio', trim: { start: 2, end: 8 } }
  assert.equal(withSource(audio, { duration: 9 }).trim, audio.trim)
  assert.equal(withSource(audio, { duration: 3 }).trim, undefined)
  const pdf = { ...photo, kind: 'pdf', page: 4, pages: 6 }
  assert.equal(withSource(pdf, { pages: 3 }).page, 3)
  assert.equal(withSource(pdf, { pages: 8 }).page, 4)
})
