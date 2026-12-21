// Production builds, synthetic local files, no live sites. Set GOREF_BUILD_ROOT
// to measure a previous checkout without enforcing the new preview budgets.
import { chromium } from 'playwright-core'
import sharp from 'sharp'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import path from 'node:path'

const prior = process.env.GOREF_BUILD_ROOT
const browser = await chromium.launch({
  ...(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : { channel: 'msedge' }),
  args: ['--enable-unsafe-swiftshader'],
})
const errors = []
async function open(web, width, height, density = 1, fresh = false) {
  const page = await browser.newPage({
    viewport: { width, height },
    deviceScaleFactor: density,
    hasTouch: web,
    isMobile: web,
  })
  page.setDefaultTimeout(40000)
  page.on('pageerror', (e) => errors.push(e.message))
  if (!fresh)
    await page.addInitScript(() =>
      localStorage.setItem('goref-preferences', JSON.stringify({ language: 'zh-TW', tabs: true })),
    )
  await page.route('http://localhost/**', (route) => {
    const p = new URL(route.request().url()).pathname
    return route.fulfill({
      path: path.join(prior || '.', web ? 'web/dist' : 'dist', p === '/' ? 'index.html' : p),
    })
  })
  await page.goto('http://localhost/')
  if (!fresh) await page.locator('.empty').waitFor()
  return page
}
async function sizes(locator) {
  const result = await locator.evaluateAll((images) => images.map((i) => [i.naturalWidth, i.naturalHeight]))
  return { sizes: result, rgbaMiB: result.reduce((total, [w, h]) => total + w * h * 4, 0) / 1048576 }
}
async function fixture(grid = false) {
  const chunks = [Buffer.from('GOREF01\n')]
  const assets = {},
    items = []
  let offset = 8
  function add(id, name, data, kind, x, y, w, h, naturalW, naturalH) {
    assets[id] = { name, offset, size: data.length, path: null }
    items.push({
      id,
      name,
      kind,
      x,
      y,
      w,
      h,
      naturalW,
      naturalH,
      added: 1,
      asset: { id, name, size: data.length, missing: false },
    })
    chunks.push(data)
    offset += data.length
  }
  if (grid) {
    const data = await readFile('tests/media/coat.webp')
    add('tile0', 'coat.webp', data, 'image', 0, 0, 100, 120, 100, 120)
    for (let i = 1; i < 1000; i++)
      items.push({
        ...items[0],
        id: 'tile' + i,
        x: (i % 40) * 140,
        y: Math.floor(i / 40) * 160,
      })
  } else {
    for (let i = 0; i < 8; i++) {
      const photo = await sharp({
        create: { width: 4096, height: 2304, channels: 3, background: { r: 20 * i, g: 90, b: 190 } },
      })
        .jpeg()
        .toBuffer()
      add(
        'photo' + i,
        'photo' + i + '.jpg',
        photo,
        'image',
        (i % 4) * 230,
        Math.floor(i / 4) * 150,
        220,
        124,
        4096,
        2304,
      )
    }
    add('clip', 'surf.mp4', await readFile('tests/media/surf.mp4'), 'video', 960, 80, 300, 200, 750, 500)
  }
  const index = Buffer.from(
    JSON.stringify({ assets, board: JSON.stringify({ name: 'Gallery', items }), mode: 'copy' }),
  )
  const len = Buffer.alloc(8)
  len.writeBigUInt64LE(BigInt(index.length))
  return Buffer.concat([...chunks, index, len])
}
try {
  const buffer = await fixture()
  for (const web of [false, true]) {
    const page = await open(web, 1200, 800)
    await page
      .locator('input[accept=".goref"]')
      .setInputFiles({ name: 'Gallery.goref', mimeType: 'application/octet-stream', buffer })
    await page.waitForFunction(() => {
      const images = Array.from(document.querySelectorAll('.node.image img'))
      return images.length === 8 && images.every((i) => i.naturalWidth > 0)
    })
    const measured = await sizes(page.locator('.node.image img'))
    console.log(web ? 'Web' : 'Desktop', JSON.stringify(measured))
    if (!prior) assert.ok(measured.rgbaMiB <= 4.5)
    const clip = page.locator('.node.video video')
    await page.waitForFunction(() => document.querySelector('.node.video video')?.readyState >= 2)
    await clip.evaluate((v) => {
      v.currentTime = 2
    })
    await page.waitForFunction(() => {
      const v = document.querySelector('.node.video video')
      return !v.seeking && v.currentTime > 1.9
    })
    await page.locator('.node[data-item=photo0]').click()
    await page.keyboard.press('f')
    if (!prior) {
      await page.waitForFunction(() => !document.querySelector('.node.video video').hasAttribute('src'))
      await page.waitForFunction(
        () => document.querySelector('.node[data-item=photo0] img').naturalWidth >= 1024,
      )
    }
    await page.keyboard.press('0')
    await page.waitForFunction(() => {
      const v = document.querySelector('.node.video video')
      return v.readyState >= 2 && !v.seeking && Math.abs(v.currentTime - 2) < 0.1
    })
    console.log('PASS zoom and restore paused video position')
    const download = page.waitForEvent('download')
    await page.keyboard.press('Control+s')
    const saved = await readFile(await (await download).path())
    const info = JSON.parse(saved.subarray(-8 - Number(saved.readBigUInt64LE(saved.length - 8)), -8))
    for (const { name, offset, size } of Object.values(info.assets)) {
      const meta = JSON.parse(buffer.subarray(-8 - Number(buffer.readBigUInt64LE(buffer.length - 8)), -8))
      const original = Object.values(meta.assets).find((a) => a.name === name)
      assert.ok(original)
      assert.deepEqual(
        saved.subarray(offset, offset + size),
        buffer.subarray(original.offset, original.offset + original.size),
      )
    }
    assert.equal(Object.keys(info.assets).length, 9)
    await page.close()
  }
  const grid = await fixture(true)
  for (const web of [false, true]) {
    const page = await open(web, 1200, 800)
    await page.locator('input[accept=".goref"]').setInputFiles({
      name: 'Grid.goref',
      mimeType: 'application/octet-stream',
      buffer: grid,
    })
    await page.waitForFunction(() => document.querySelectorAll('.node.image').length === 1000)
    await page.locator('.node[data-item=tile500]').click()
    await page.keyboard.press('f')
    await page.waitForFunction(() => document.querySelectorAll('.node.image').length < 40)
    await page.locator('.node[data-item=tile500]').waitFor()
    const count = await page.locator('.node.image').count()
    await page.keyboard.press('0')
    await page.waitForFunction(() => document.querySelectorAll('.node.image').length === 1000)
    const download = page.waitForEvent('download')
    await page.keyboard.press('Control+s')
    const saved = await readFile(await (await download).path())
    const info = JSON.parse(saved.subarray(-8 - Number(saved.readBigUInt64LE(saved.length - 8)), -8))
    assert.equal(JSON.parse(info.board).items.length, 1000)
    assert.equal(Object.keys(info.assets).length, 1)
    console.log(web ? 'Web' : 'Desktop', 'PASS 1000 tiles,', count, 'in focus, all saved')
    await page.close()
  }
  for (const [width, height, budget] of [
    [390, 844, 1.13],
    [1024, 768, 5],
  ]) {
    const page = await open(true, width, height, 2, true)
    await page.waitForFunction(() => {
      const images = [...document.querySelectorAll('.node.model img')]
      return images.length === 3 && images.every((i) => i.naturalWidth > 0)
    })
    const measured = await sizes(page.locator('.node.model img'))
    console.log('3D', width, JSON.stringify(measured))
    if (!prior) assert.ok(measured.rgbaMiB <= budget)
    await page.close()
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
