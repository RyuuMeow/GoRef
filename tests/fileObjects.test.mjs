import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { deflateSync, gzipSync, zstdCompressSync } from 'node:zlib'
import { psd, compositePsd, clip, kra, blend } from './fileFixtures.mjs'
import { fileFormat, kindOf } from '../src/model.ts'
import { extractPreview } from '../src/filePreviews/formats.ts'
import { previewKey } from '../src/filePreviews/cache.ts'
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
test('PSD composites without usable thumbnails decode raw, PackBits and ZIP with or without prediction', async () => {
  const pixels = [10, 10, 30, 40, 50, 60, 70, 80, 90, 100, 110, 120]
  const expected = [10, 50, 90, 255, 10, 60, 100, 255, 30, 70, 110, 255, 40, 80, 120, 255]
  const rle = [
    0, 2, 0, 4, 0, 3, 0, 3, 0, 3, 0, 3, 255, 10, 128, 1, 30, 40, 1, 50, 60, 1, 70, 80, 1, 90, 100, 1, 110,
    120,
  ]
  const predicted = Buffer.from(pixels.map((v, i) => (i % 2 ? v - pixels[i - 1] : v)))
  for (const file of [
    compositePsd(pixels),
    compositePsd(pixels, { jpeg: Buffer.from('corrupt') }),
    compositePsd(rle, { compression: 1, layers: Buffer.alloc(50000) }),
    compositePsd(deflateSync(Buffer.from(pixels)), { compression: 2 }),
    compositePsd(deflateSync(predicted), { compression: 3 }),
  ]) {
    const image = await extract('psd', file)
    assert.deepEqual([image.width, image.height], [2, 2])
    assert.deepEqual([...image.rgba], expected)
  }
})
test('PSD composites distinguish saved selections from transparency and support grayscale and CMYK', async () => {
  const rgb = { w: 1, h: 1, channels: 4 }
  const color = async (pixels, info) => [...(await extract('psd', compositePsd(pixels, info))).rgba]
  assert.deepEqual(await color([20, 40, 60, 0], rgb), [20, 40, 60, 255])
  const layers = Buffer.from([0, 0, 0, 2, 255, 255])
  assert.deepEqual(await color([255, 127, 127, 128], { ...rgb, layers }), [255, 0, 0, 128])
  assert.deepEqual(await color([255, 128, 0, 128], { ...rgb, mode: 4 }), [128, 64, 0, 255])
  const gray = { w: 2, h: 1, channels: 1, depth: 16, mode: 1, compression: 3 }
  assert.deepEqual(
    await color(deflateSync(Buffer.from([32, 255, 1, 1])), gray),
    [32, 32, 32, 255, 34, 34, 34, 255],
  )
})
test('PSD previews bound output size, skip layers, reject corrupt scanlines and excess ZIP data', async () => {
  const large = compositePsd(Buffer.alloc(1536 * 3, 70), { w: 1536, h: 1, layers: Buffer.alloc(1024 * 1024) })
  const ranges = []
  const file = {
    slice(p, end) {
      ranges.push([p, end])
      return new Blob([large.subarray(p, end)])
    },
  }
  const preview = await extractPreview({ file, size: large.length, format: 'psd' })
  assert.deepEqual([preview.width, preview.height], [768, 1])
  assert.equal(preview.rgba.at(-2), 70)
  assert.ok(ranges.every(([p, end]) => end <= 32768 || p >= 1024 * 1024))
  await assert.rejects(
    extract('psd', compositePsd([0, 2, 255, 99], { w: 1, h: 1, channels: 1, mode: 1, compression: 1 })),
  )
  await assert.rejects(extract('psd', compositePsd(deflateSync(Buffer.alloc(13)), { compression: 2 })))
  await assert.rejects(extract('psd', compositePsd([], { w: 30001 })))
})
test('AI can use a local XMP thumbnail when there is no readable PDF page', async () => {
  const png = readFileSync('src-tauri/icons/icon.png')
  const base64 = png.toString('base64').replace(/(.{72})/g, '$1&#xA;')
  const xmp = '<xmpGImg:image>' + base64 + '</xmpGImg:image>'
  const image = await extract('ai', '%!PS-Adobe-3.0\n' + xmp)
  assert.deepEqual(Buffer.from(await image.arrayBuffer()), png)
  const file = new Blob(['%PDF-1.5', xmp])
  const retry = await extractPreview({ format: 'ai', size: file.size, file, fallback: true })
  assert.deepEqual(Buffer.from(await retry.arrayBuffer()), png)
})
test('Thumbnail keys survive reopening and distinguish same-name, same-size edits and formats', async () => {
  const key = (file, format = 'psd') => previewKey({ file, size: file.size, format }, 'session-id')
  const first = await key(new File(['abcd'], 'drawing.psd'))
  assert.ok(first)
  assert.equal(first, await key(new Blob(['abcd'])))
  assert.notEqual(first, await key(new File(['abed'], 'drawing.psd')))
  assert.notEqual(first, await key(new Blob(['abcd']), 'clip'))
  const big = Buffer.alloc(16 * 1024 * 1024 + 2)
  const revision = (lastModified) => key(new File([big], 'big.psd', { lastModified }))
  assert.notEqual(await revision(1), await revision(2))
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
