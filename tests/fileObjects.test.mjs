import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gzipSync, zstdCompressSync } from 'node:zlib'
import { psd, clip, kra, blend } from './fileFixtures.mjs'
import { fileFormat, kindOf } from '../src/model.ts'
import { extractPreview } from '../src/filePreviews/formats.ts'
import { reader } from '../src/filePreviews/bytes.ts'

function extract(format, bytes) {
  const file = new Blob([bytes])
  return extractPreview({ format, file, size: file.size })
}
test('Only supported local art formats become file objects', () => {
  for (const ext of ['PSD', 'CLIP', 'KRA', 'BLEND', 'AI']) {
    const name = '原稿.1.' + ext
    assert.equal(fileFormat(name), ext.toLowerCase())
    assert.equal(kindOf(name), 'file')
    assert.notEqual(kindOf('https://example.com/' + name), 'file')
  }
  assert.equal(kindOf('fake.psd.exe'), 'link')
  assert.equal(kindOf('original.png'), 'image')
  assert.equal(kindOf('original.pdf'), 'pdf')
})
test('Embedded previews in PSD resources, CLIP multi-page SQLite and deflated Krita files', async () => {
  const jpg = readFileSync('docs/images/goref-light.jpg')
  const png = readFileSync('src-tauri/icons/icon.png')
  for (const [format, bytes, image] of [
    ['psd', psd(jpg), jpg],
    ['clip', clip(png), png],
    ['kra', kra(png), png],
    ['kra', kra(png, 'mergedimage.png'), png],
  ]) {
    const result = await extract(format, bytes)
    assert.deepEqual(Buffer.from(await result.arrayBuffer()), image)
  }
})
test('Blender thumbnails are bottom-up RGBA in plain, gzip and Zstandard files', async () => {
  const bytes = blend(1, 2, Buffer.from([1, 2, 3, 255, 4, 5, 6, 255]))
  for (const input of [
    bytes,
    gzipSync(bytes),
    zstdCompressSync(bytes),
    Buffer.concat([zstdCompressSync(bytes.subarray(0, 12)), zstdCompressSync(bytes.subarray(12))]),
  ]) {
    const result = await extract('blend', input)
    assert.deepEqual([...result.rgba], [4, 5, 6, 255, 1, 2, 3, 255])
  }
})
test('Absent, corrupt and oversized previews are bounded, AI requires PDF compatibility', async () => {
  assert.equal(await extract('ai', '%PDF-1.5'), 'pdf')
  assert.equal(await extract('ai', '%!PS-Adobe-3.0'), undefined)
  assert.equal(await extract('psd', psd()), undefined)
  await assert.rejects(extract('clip', Buffer.alloc(1024)))
  const png = readFileSync('src-tauri/icons/icon.png')
  png.writeUInt32BE(50000, 16)
  await assert.rejects(extract('kra', kra(png)))
  await assert.rejects(extract('blend', blend(65535, 65535, Buffer.alloc(12))))
  const read = reader(new Blob([]), 10000000)
  await assert.rejects(read(-1, 100))
  await assert.rejects(read(0, 9999999))
})
