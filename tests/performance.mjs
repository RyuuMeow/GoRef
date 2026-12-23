import { boxClarity } from './box-clarity.mjs'
// Production builds, synthetic local files, no live sites. Set GOREF_BUILD_ROOT
// to measure a previous checkout without enforcing the new preview budgets.
// Add MOTION=1 for comparisons against v1.10.0, which supports scaled previews.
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
// Capture actual intermediate frames. Looking only at the final resolution
// misses an empty src while switching from a full photo back to an overview.
async function zoomContinuity(page) {
  const photo = page.locator('.node[data-item=photo0] img')
  const before = await photo.boundingBox()
  await page.mouse.move(before.x + before.width / 2, before.y + before.height / 2)
  for (let i = 0; i < 3; i++) await page.mouse.wheel(0, -200)
  await page.waitForFunction(
    () => document.querySelector('.node[data-item=photo0] img')?.naturalWidth === 4096,
  )
  await photo.evaluate((img) => {
    window.blankFrames = 0
    window.checkImage = true
    function check() {
      if (!window.checkImage) return
      if (!img.isConnected || !img.getAttribute('src') || !img.naturalWidth) window.blankFrames++
      requestAnimationFrame(check)
    }
    requestAnimationFrame(check)
  })
  // Request a previously uncached preview.
  await page.mouse.wheel(0, 200)
  await page.mouse.wheel(0, 200)
  await page.waitForFunction(() => {
    const w = document.querySelector('.node[data-item=photo0] img')?.naturalWidth
    return w > 0 && w < 4096
  })
  const blanks = await page.evaluate(() => {
    window.checkImage = false
    return window.blankFrames
  })
  console.log('Empty zoom frames:', blanks)
  if (!prior) assert.equal(blanks, 0)
}

// Feed one wheel event per animation frame. Check what the user sees, including
// the handoff from the transformed layer back to the final pixel layout.
async function continuousZoom(page) {
  const result = await page.locator('.node[data-item=tile500]').evaluate(async (tile) => {
    const start = tile.getBoundingClientRect()
    const clientX = Math.round(start.x + start.width / 2)
    const clientY = Math.round(start.y + start.height / 2)
    const frame = () => new Promise((resolve) => requestAnimationFrame(resolve))
    const gaps = []
    let writes = 0,
      updates = 0,
      last = start.width,
      drift = 0
    const observer = new MutationObserver((changes) => {
      for (const change of changes) if (change.target === tile) writes++
    })
    observer.observe(tile, { attributes: true, attributeFilter: ['style'] })
    let previous = await frame()
    function sample() {
      const r = tile.getBoundingClientRect()
      if (r.width !== last) updates++
      last = r.width
      drift = Math.max(drift, Math.abs(r.x + r.width / 2 - clientX), Math.abs(r.y + r.height / 2 - clientY))
    }
    for (let i = 0; i < 24; i++) {
      tile.dispatchEvent(
        new WheelEvent('wheel', {
          clientX,
          clientY,
          bubbles: true,
          cancelable: true,
          deltaY: -10,
        }),
      )
      const now = await frame()
      gaps.push(now - previous)
      previous = now
      sample()
    }
    observer.disconnect()
    await new Promise((resolve) => setTimeout(resolve, 300))
    sample()
    return { updates, writes, drift, scale: last / start.width, gaps }
  })
  const { updates, writes, drift, scale, gaps } = result
  gaps.sort((a, b) => a - b)
  console.log('Wheel zoom', updates, 'updates,', writes, 'tile writes, p95', Math.round(gaps[22]), 'ms')
  // Do not tie correctness to the refresh rate or CPU of the test runner.
  assert.ok(updates > 1 && scale > 1.45 && scale < 1.55 && drift < 1.5)
  assert.ok(writes < updates)
  await page.keyboard.press('0')
  await page.waitForFunction(() => document.querySelectorAll('.node.image').length === 1000)
}

async function motion(page, button) {
  const tile = page.locator('.node[data-item=tile500]')
  const start = await tile.boundingBox()
  const x = start.x + start.width / 2,
    y = start.y + start.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down({ button })
  await page.evaluate(() => {
    window.writes = 0
    window.observer = new MutationObserver((changes) => {
      for (const change of changes) if (change.target.matches('.node.image')) window.writes++
    })
    window.observer.observe(document.querySelector('.board'), {
      subtree: true,
      attributes: true,
      attributeFilter: ['style'],
    })
  })
  const time = performance.now()
  await page.mouse.move(x + 180, y + 90, { steps: 30 })
  await page.mouse.up({ button })
  await page.waitForFunction(
    (x) => document.querySelector('.node[data-item=tile500]').getBoundingClientRect().x > x + 140,
    start.x,
  )
  const ms = Math.round(performance.now() - time)
  const writes = await page.evaluate(() => {
    window.observer.disconnect()
    return window.writes
  })
  console.log(button === 'right' ? 'Pan' : 'Drag', ms, 'ms, image style writes:', writes)
  if (button === 'right') {
    const r = await tile.boundingBox()
    assert.ok(Math.abs(r.x - start.x - 180) < 1 && Math.abs(r.y - start.y - 90) < 1)
    if (!prior) assert.equal(writes, 0)
    await page.keyboard.press('0')
  } else {
    await page.keyboard.press('Control+z')
  }
  await page.waitForFunction(
    (x) => Math.abs(document.querySelector('.node[data-item=tile500]').getBoundingClientRect().x - x) < 1,
    start.x,
  )
}

async function fixture(kind = 'gallery', density = 1) {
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
  if (kind === 'stripes') {
    // At 1:16 each stripe should cover exactly one physical pixel.
    const row = Buffer.alloc(3584)
    for (let x = 0; x < row.length; x += 32) row.fill(255, x, x + 16)
    const data = await sharp(Buffer.concat(Array(1792).fill(row)), {
      raw: { width: 3584, height: 1792, channels: 1 },
    })
      .png()
      .toBuffer()
    add('stripes', 'stripes.png', data, 'image', 0, 0, 224 / density, 112 / density, 3584, 1792)
  } else if (kind === 'video') {
    add('still', 'surf.mp4', await readFile('tests/media/surf.mp4'), 'video', 0, 0, 300, 200, 750, 500)
    items.push({ ...items[0], id: 'live', x: 360 })
    items.push({ ...items[0], id: 'small', x: 360, y: 225, w: 150, h: 100 })
    items.push({ ...items[0], id: 'cold', x: 0, y: 225, w: 150, h: 100 })
    items[0].crop = { x: 0.25, y: 0.25, w: 0.5, h: 0.5 }
  } else if (kind === 'grid') {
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

async function videoPan(page, web) {
  // Reproduce a new import before its first frame reaches the compositor.
  // A video can have readyState 4 and drawImage can succeed without painting.
  await page.evaluate(() => {
    const draw = CanvasRenderingContext2D.prototype.drawImage
    window.coldCopies = 0
    CanvasRenderingContext2D.prototype.drawImage = function (source, ...args) {
      if (this.canvas.closest?.('[data-item=cold]') && source instanceof HTMLVideoElement) {
        if (++window.coldCopies <= 2) return
      }
      return draw.call(this, source, ...args)
    }
  })
  await page.locator('input[accept=".goref"]').setInputFiles({
    name: 'Pan.goref',
    mimeType: 'application/octet-stream',
    buffer: await fixture('video'),
  })
  const paused = page.locator('.node[data-item=still] video')
  const live = page.locator('.node[data-item=live] video')
  const small = page.locator('.node[data-item=small]')
  const cold = page.locator('.node[data-item=cold]')
  // Check the composited tile itself. A correctly sized but transparent
  // canvas still passes visibility, dimensions and media readiness checks.
  async function sample() {
    const { x, y, width, height } = await cold.boundingBox()
    // The centered play button lingers briefly after the pointer leaves.
    const clip = {
      x: Math.round(x + width / 2) - 32,
      y: Math.round(y + height * 0.1),
      width: 64,
      height: 16,
    }
    const shot = await page.screenshot({ clip })
    return sharp(shot).removeAlpha().raw().toBuffer()
  }
  const poster = page.locator('.node[data-item=still] .videoStill')
  await page.waitForFunction(() => {
    const videos = [...document.querySelectorAll('.node video')]
    return videos.length === 4 && videos.every((v) => v.readyState >= 2)
  })
  await page.waitForFunction(
    () => window.coldCopies > 2 && document.querySelector('[data-item=cold] canvas')?.width,
  )
  const original = await sample()
  assert.ok(original.some((channel) => channel > 90))
  async function checkStill() {
    await cold.locator('.videoStill').waitFor()
    const shot = await sample()
    const error = shot.reduce((sum, n, i) => sum + Math.abs(n - original[i]), 0) / original.length
    assert.ok(error < 15, 'Unexpected video pixels during pan: ' + error)
  }
  await small.locator('video').evaluate((v) => (v.currentTime = 2))
  await live.evaluate(async (v) => {
    v.muted = true
    v.loop = true
    await v.play()
    window.playingClip = v
    window.interruptions = 0
    v.onpause = () => window.interruptions++
  })
  for (const t of [1, 3]) {
    await paused.evaluate((v, t) => (v.currentTime = t), t)
    await page.waitForFunction((t) => {
      const tile = document.querySelector('.node[data-item=still]')
      const v = tile.querySelector('video')
      const c = tile.querySelector('canvas')
      if (v.seeking || Math.abs(v.currentTime - t) > 0.01 || !c.width) return false
      const copy = document.createElement('canvas')
      copy.width = c.width
      copy.height = c.height
      copy.getContext('2d').drawImage(v, 0, 0, c.width, c.height)
      const sample = (el) => el.getContext('2d').getImageData(25, 25, 32, 32).data
      const actual = sample(c)
      return sample(copy).every((n, i) => Math.abs(n - actual[i]) <= 2)
    }, t)
  }
  const start = await live.evaluate((v) => v.currentTime)
  await page.mouse.move(80, 670)
  await page.mouse.down({ button: 'right' })
  await page.mouse.move(120, 660)
  await poster.waitFor()
  await checkStill()
  assert.deepEqual(await poster.boundingBox(), await paused.boundingBox())
  assert.equal(await live.isVisible(), true)
  await page.mouse.move(1690, 670)
  await page.waitForFunction(
    () => !document.querySelector('.node[data-item=still] video').hasAttribute('src'),
  )
  await page.waitForFunction(
    () => !document.querySelector('.node[data-item=small] video').hasAttribute('src'),
  )
  await page.mouse.move(80, 670, { steps: 8 })
  assert.equal(await paused.getAttribute('src'), null)
  assert.equal(await poster.isVisible(), true)
  await checkStill()
  await page.mouse.up({ button: 'right' })
  await page.waitForFunction(() => {
    const v = document.querySelector('.node[data-item=still] video')
    return v.paused && v.readyState >= 2 && !v.seeking && Math.abs(v.currentTime - 3) < 0.01
  })
  await poster.waitFor({ state: 'hidden' })
  assert.ok(
    await live.evaluate(
      (v, start) => window.playingClip === v && !v.paused && !window.interruptions && v.currentTime > start,
      start,
    ),
  )
  assert.equal(await small.locator('.videoStill').isVisible(), true)
  assert.equal(await small.locator('video').getAttribute('src'), null)
  await checkStill()
  await cold.hover()
  await cold.locator('.videoStill').waitFor({ state: 'hidden' })
  await page.mouse.move(80, 670)
  await page.mouse.down({ button: 'right' })
  await page.mouse.move(105, 665)
  await checkStill()
  await page.mouse.up({ button: 'right' })
  // A touch or keyboard activation need not be preceded by hover.
  await small.locator('.startPlay').evaluate((button) => button.click())
  await page.waitForFunction(() => {
    const v = document.querySelector('.node[data-item=small] video')
    return !v.paused && !v.seeking && v.currentTime > 2 && v.currentTime < 3
  })
  await small.locator('.videoStill').waitFor({ state: 'hidden' })
  if (web) {
    const session = await page.context().newCDPSession(page)
    const touch = (type, dx) =>
      session.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: dx === undefined ? [] : [100, 250].map((x, id) => ({ id, x: x + dx, y: 680 })),
      })
    await touch('touchStart', 0)
    await touch('touchMove', 52)
    await poster.waitFor()
    await touch('touchEnd')
    await poster.waitFor({ state: 'hidden' })
  }
  await paused.evaluate((v) => v.play())
  await page.waitForFunction(() => document.querySelector('.node[data-item=still] canvas').width === 0)
  await page.close()
  console.log('PASS pan with uninterrupted playback, cropped snapshots, seek and offscreen resume')
}

// Generated clip: 1.2 seconds of black followed by a solid teal frame.
async function videoOpening(page) {
  await page.locator('input[type=file][multiple]').first().setInputFiles('tests/media/intro.mp4')
  const tile = page.locator('.node.video')
  const video = tile.locator('video')
  const still = tile.locator('.videoStill')
  await still.waitFor()
  await page.mouse.click(70, 650)
  assert.deepEqual(await video.evaluate((v) => [v.paused, v.currentTime]), [true, 0])
  await page.keyboard.press('Control+l')
  await page.waitForFunction(() => document.querySelector('.entry video')?.currentTime > 1.2)
  await page.keyboard.press('Control+l')
  assert.equal(await video.evaluate((v) => v.currentTime), 0)

  // Choose a fractional box that rounds the right and bottom edges out.
  const rect = await tile.evaluate((el) => {
    const plane = el.parentElement.getBoundingClientRect()
    Object.assign(el.style, {
      left: 300.4 - plane.left + 'px',
      top: 190.4 - plane.top + 'px',
      width: '225.4px',
      height: '150.26px',
    })
    return el.getBoundingClientRect().toJSON()
  })
  async function checkEdges() {
    const { data, info } = await sharp(await page.screenshot())
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true })
    const green = (x, y) => data[(Math.round(y) * info.width + Math.round(x)) * 3 + 1]
    assert.ok(green(rect.right - 1, rect.top + 75) > 110)
    assert.ok(green(rect.left + 112, rect.bottom - 1) > 110)
  }
  await checkEdges()
  await video.evaluate((v) => (v.currentTime = 2))
  // A completed seek can precede presentation of the new frame.
  await page.waitForFunction(() => {
    const v = document.querySelector('.node.video video')
    const c = document.querySelector('.node.video canvas')
    return !v.seeking && c.width && c.getContext('2d').getImageData(20, 20, 1, 1).data[1] > 110
  })
  await still.waitFor({ state: 'hidden' })
  await checkEdges()
  // Explicitly scrubbing back to black must show the actual paused frame.
  await video.evaluate((v) => (v.currentTime = 0))
  await page.waitForFunction(() => {
    const tile = document.querySelector('.node.video')
    const v = tile.querySelector('video')
    const c = tile.querySelector('canvas')
    return (
      !v.seeking &&
      v.currentTime === 0 &&
      c.width &&
      c.getContext('2d').getImageData(20, 20, 1, 1).data[1] < 10
    )
  })
  await page.close()
  console.log('PASS video opening preview, playhead and fractional edges')
}

// Check the composited pixels. A preview can be sharp but turn blurry when
// the browser translates its parent by a fraction of a physical pixel.
async function zoomClarity(web, density) {
  const page = await open(web, 1201, 801, density)
  await page.locator('input[accept=".goref"]').setInputFiles({
    name: 'Stripes.goref',
    mimeType: 'application/octet-stream',
    buffer: await fixture('stripes', density),
  })
  const photo = page.locator('.node[data-item=stripes] img')
  await photo.waitFor()
  await page.keyboard.press('Control+0')
  await page.waitForFunction(
    () => document.querySelector('.node[data-item=stripes] img')?.naturalWidth === 224,
  )
  const { x, y, width, height } = await photo.boundingBox()
  const { data, info } = await sharp(await page.screenshot())
    .greyscale()
    .raw()
    .toBuffer({ resolveWithObject: true })
  const center = Math.round((y + height / 2) * density) * info.width + Math.round((x + width / 2) * density)
  let contrast = 0
  for (let i = center - 32; i < center + 32; i++) contrast += Math.abs(data[i] - data[i + 1])
  console.log('Single-pixel stripe contrast at', density, 'x:', contrast / 64)
  assert.ok(contrast / 64 > 160)
  await page.close()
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
    if (!prior || process.env.MOTION) await zoomContinuity(page)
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
  const grid = await fixture('grid')
  for (const web of [false, true]) {
    const page = await open(web, 1200, 800)
    await page.locator('input[accept=".goref"]').setInputFiles({
      name: 'Grid.goref',
      mimeType: 'application/octet-stream',
      buffer: grid,
    })
    await page.waitForFunction(() => document.querySelectorAll('.node.image').length === 1000)
    await motion(page, 'right')
    await motion(page, 'left')
    if (!prior) await continuousZoom(page)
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
  if (!prior) {
    for (const web of [false, true]) {
      await videoPan(await open(web, 1200, 800), web)
      await videoOpening(await open(web, 1200, 800))
    }
    await zoomClarity(false, 1)
    await zoomClarity(true, 1.25)
    await boxClarity(await open(false, 1250, 810), 1)
    await boxClarity(await open(true, 1250, 810, 2), 2)
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
