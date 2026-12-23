import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium, webkit } from 'playwright-core'
import sharp from 'sharp'

const fixture = await sharp(
  Buffer.from(
    '<svg width="480" height="320" xmlns="http://www.w3.org/2000/svg"><rect width="480" height="320" fill="#ff00ff"/><rect x="240" width="240" height="320" fill="#005bba"/></svg>',
  ),
)
  .png()
  .toBuffer()

async function check(engine, web) {
  const browser = await engine.launch(
    engine === webkit
      ? { executablePath: process.env.WEBKIT }
      : process.env.CHROMIUM
        ? { executablePath: process.env.CHROMIUM }
        : { channel: 'msedge' },
  )
  const p = await browser.newPage({
    viewport: { width: 1060, height: 768 },
    hasTouch: true,
    isMobile: web,
    locale: 'zh-TW',
    deviceScaleFactor: web ? 2 : 1,
  })
  const errors = []
  const label = (web ? 'tablet-' : 'desktop-') + engine.name()
  p.on('pageerror', (e) => errors.push(e.message))
  p.setDefaultTimeout(8500)
  await p.addInitScript(
    (web) =>
      localStorage.setItem(
        'goref-preferences',
        JSON.stringify({
          shortcuts: { palette: 'U', markdown: 'M', mindmap: 'Q' },
          colorFormats: ['HLS', 'HSV', 'RGB', 'HEX'],
          tabs: true,
          blank: true,
          continuousTools: false,
          theme: web ? 'light' : 'dark',
          language: 'zh-TW',
        }),
      ),
    web,
  )
  await p.route('http://localhost/**', (route) => {
    const path = new URL(route.request().url()).pathname
    return route.fulfill({ path: (web ? 'web/dist' : 'dist') + (path === '/' ? '/index.html' : path) })
  })
  const loc = (s) => p.locator(s)
  const key = (k) => p.keyboard.press(k)
  const shot = async (name) =>
    process.env.SHOTS &&
    p.screenshot({ path: process.env.SHOTS + '/' + label + '-' + name + '.png', scale: 'css' })
  try {
    await p.goto('http://localhost/')
    await loc('.empty').waitFor()
    await loc('input[type=file][multiple]')
      .first()
      .setInputFiles({ name: 'Two colors.png', mimeType: 'image/png', buffer: fixture })
    const photo = loc('.node.image')
    await photo.waitFor()
    await p.waitForFunction(() => document.querySelector('.node.image img')?.naturalWidth)
    const r = await photo.boundingBox()
    const x = Math.round(r.x + r.width * 0.25),
      y = Math.round(r.y + r.height * 0.5),
      right = Math.round(r.x + r.width * 0.75)
    const pin = loc('.capsulePin circle')
    const clickDot = async () => {
      const r = await pin.boundingBox()
      await p.mouse.click(r.x + r.width / 2, r.y + r.height / 2)
    }
    const info = loc('.sampleView')
    const hex = () => loc('.colorValue').last().locator('b').textContent()
    const hold = web && engine === chromium ? await p.context().newCDPSession(p) : null
    const event = (type, x, y) =>
      hold.send('Input.dispatchTouchEvent', {
        type: 'touch' + type,
        touchPoints: type === 'End' ? [] : [{ id: 1, x, y }],
      })
    const start = async () => {
      if (hold) await event('Start', x, y)
      else {
        await p.mouse.move(x, y)
        await p.mouse.down()
      }
    }
    const end = () => (hold ? event('End') : p.mouse.up())
    await p
      .getByRole('button', { name: /取色器/ })
      .first()
      .click()
    await loc('.board.tool-eyedropper').waitFor()
    // A right drag pans from either an image or the bare board. Releasing it
    // must leave the sampler armed, without a pin, preview or context menu.
    const rightDrag = async (sx, sy, dx, dy) => {
      const before = await photo.boundingBox()
      await p.mouse.move(sx, sy)
      await p.mouse.down({ button: 'right' })
      await p.mouse.move(sx + dx, sy + dy, { steps: 4 })
      assert.equal(await loc('.board.tool-eyedropper.panning').count(), 1)
      await p.mouse.up({ button: 'right' })
      const after = await photo.boundingBox()
      assert.ok(Math.abs(after.x - before.x - dx) < 1 && Math.abs(after.y - before.y - dy) < 1)
      assert.equal(await loc('.board.tool-eyedropper:not(.panning)').count(), 1)
      assert.equal(await loc('.sampleView,.colorPin,[role=menu]').count(), 0)
    }
    await rightDrag(x, y, 48, 32)
    await rightDrag(240, 175, -48, -32)
    await p.mouse.click(x, y, { button: 'right' })
    await loc('.board.tool-select').waitFor()
    assert.equal(await loc('.sampleView,.colorPin,[role=menu]').count(), 0)
    // Plain right drag always pans. A click instead goes back to the last
    // navigation tool, even across multiple drawing/placement tools.
    await key('h')
    for (const [keyName, tool] of [
      ['p', 'pen'],
      ['t', 'text'],
      ['e', 'erase'],
      ['r', 'rectangle'],
      ['l', 'line'],
      ['a', 'arrow'],
      ['b', 'box'],
      ['m', 'markdown'],
      ['q', 'mindmap'],
      ['u', 'palette'],
      ['i', 'eyedropper'],
    ]) {
      await key(keyName)
      await loc('.board.tool-' + tool).waitFor()
      const before = await photo.boundingBox()
      await p.mouse.move(x, y)
      await p.mouse.down({ button: 'right' })
      await p.mouse.move(x + 23, y + 12, { steps: 3 })
      await loc('.board.panning').waitFor()
      await p.mouse.up({ button: 'right' })
      assert.equal(await loc('.board.tool-' + tool).count(), 1)
      assert.equal(await loc('[role=menu]').count(), 0)
      const after = await photo.boundingBox()
      assert.ok(Math.abs(after.x - before.x - 23) < 1 && Math.abs(after.y - before.y - 12) < 1)
      await p.mouse.down({ button: 'right' })
      await p.mouse.move(x, y, { steps: 3 })
      await p.mouse.up({ button: 'right' })
      await p.mouse.click(x, y, { button: 'right' })
      await loc('.board.tool-pan').waitFor()
      assert.equal(await loc('[role=menu]').count(), 0)
    }
    await key('v')
    await key('p')
    await key('i')
    await p.mouse.down({ button: 'right' })
    await p.waitForTimeout(420)
    await p.mouse.up({ button: 'right' })
    assert.equal(await loc('.board.tool-eyedropper').count(), 1)
    await p.mouse.click(x, y, { button: 'right' })
    await loc('.board.tool-select').waitFor()
    await key('i')
    await start()
    await loc('.sampleLens').waitFor()
    assert.equal(await hex(), '#FF00FF')
    assert.equal(await loc('.sampleLens ~ .colorInfo button').count(), 0)
    assert.equal(await loc('.colorValue').count(), 4)
    assert.ok(
      await loc('.liveSample .colorValue').evaluateAll((rows) =>
        rows.every((row) => {
          const rect = row.getBoundingClientRect()
          return [...row.children].every((el) => {
            const { left, right } = el.getBoundingClientRect()
            return getComputedStyle(el).fontSize === '14px' && left >= rect.left - 1 && right <= rect.right + 1
          })
        }),
      ),
    )
    const lens = await loc('.sampleLens').boundingBox()
    const center = { x: Math.floor(lens.x + lens.width / 2), y: Math.floor(lens.y + lens.height / 2) }
    const visible = await p.screenshot({ clip: { ...center, width: 1, height: 1 }, scale: 'css' })
    const pixel = await sharp(visible).removeAlpha().raw().toBuffer()
    assert.equal(pixel.toString('hex'), 'ff00ff')
    assert.equal(
      await loc('.sampleOutline path').evaluate((el) => getComputedStyle(el).fill),
      web ? 'rgb(255, 255, 255)' : 'rgb(248, 249, 251)',
    )
    await shot('preview')
    if (hold) await event('Move', right, y)
    else await p.mouse.move(right, y)
    await p.waitForFunction(() => document.querySelector('.colorInfo')?.innerText.includes('#005BBA'))
    assert.deepEqual(
      await loc('.sampleLens canvas').evaluate((el) =>
        Array.from(el.getContext('2d').getImageData(6, 6, 1, 1).data),
      ),
      [0, 91, 186, 255],
    )
    await end()
    await info.waitFor({ state: 'detached' })
    assert.equal(await pin.count(), 0)
    if (hold) {
      await event('Start', x, y)
      await hold.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] })
      await p.waitForTimeout(500)
      assert.equal(await info.count(), 0)
      assert.equal(await pin.count(), 0)
    }
    if (web) await p.touchscreen.tap(x, y)
    else await p.mouse.click(x, y)
    await pin.waitFor()
    assert.equal(await hex(), '#FF00FF')
    const pos = await pin.boundingBox()
    assert.ok(Math.abs(pos.x + pos.width / 2 - x) < 1 && Math.abs(pos.y + pos.height / 2 + 24 - y) < 1)
    assert.equal(await loc('.pinLeader,.colorPin').count(), 0)
    const bar = await loc('.quickWrap').boundingBox(),
      card = await info.boundingBox()
    const checkFrame = async () => {
      const frame = await loc('.frame').boundingBox()
      const label = await info.boundingBox()
      for (const k of ['x', 'y', 'width', 'height'])
        assert.ok(Math.abs(frame[k] - label[k]) < 1, JSON.stringify({ frame, label }))
    }
    await checkFrame()
    assert.ok(Math.abs(card.x + 16 - x) < 1 && Math.abs(card.y + card.height - y) < 1)
    assert.ok(
      await info.evaluate((el) => {
        const rect = el.getBoundingClientRect()
        return el.contains(document.elementFromPoint(rect.x + 30, rect.y + 30))
      }),
    )
    assert.ok(
      card.x >= bar.x + bar.width ||
        card.x + card.width <= bar.x ||
        card.y >= bar.y + bar.height ||
        card.y + card.height <= bar.y,
    )
    await shot('pin')
    await p.mouse.click(875, 175)
    assert.equal(await loc('.frame').count(), 0)
    assert.equal(await hex(), '#FF00FF')
    // Clicking any value selects the full pin and copies that value exactly once.
    await p.evaluate(() => {
      window.copies = []
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: { writeText: async (value) => window.copies.push(value) },
      })
    })
    const rows = info.locator('button.colorValue')
    assert.equal(await rows.count(), 4)
    // Magenta uses the full width of all three HSV components.
    assert.equal(await rows.nth(1).locator('b').textContent(), '300°  100%  100%')
    const expected = ['(300, 50, 100)', '(300, 100, 100)', '(255, 0, 255)', '#FF00FF']
    for (const [i, row] of (await rows.all()).entries()) {
      const value = row.locator('b')
      const icon = row.locator('svg')
      const before = await value.boundingBox()
      const name = await row.locator('span').boundingBox()
      const slot = await icon.boundingBox()
      assert.equal(await icon.evaluate((el) => getComputedStyle(el).opacity), '0')
      assert.ok(slot.x > name.x + name.width && slot.x + slot.width < before.x)
      if (!web) {
        await row.hover()
        await p.waitForFunction((el) => getComputedStyle(el).opacity === '1', await icon.elementHandle())
        assert.deepEqual(await value.boundingBox(), before)
        assert.deepEqual(await row.locator('span').boundingBox(), name)
        assert.deepEqual(await icon.boundingBox(), slot)
      }
      if (web || i === 1) await row.tap({ position: { x: 9, y: 10 } })
      else await row.click()
      await row.locator('.lucide-check').waitFor()
      assert.equal(await p.evaluate(() => window.copies.at(-1)), expected[i])
      assert.deepEqual(await value.boundingBox(), before)
      assert.deepEqual(await row.locator('span').boundingBox(), name)
      assert.deepEqual(await icon.boundingBox(), slot)
    }
    await checkFrame()
    assert.deepEqual(await p.evaluate(() => window.copies), expected)
    assert.deepEqual(await pin.boundingBox(), pos)
    const value = await rows.nth(1).locator('b').boundingBox()
    const sx = value.x + 15,
      sy = value.y + value.height / 2
    if (hold) {
      await event('Start', sx, sy)
      await event('Move', sx + right - x, sy)
    } else {
      await p.mouse.move(sx, sy)
      await p.mouse.down()
      await p.mouse.move(sx + right - x, sy, { steps: 5 })
    }
    await p.waitForFunction(
      () => document.querySelector('.capsulePin')?.getAttribute('aria-label') === '#005BBA',
    )
    await end()
    await checkFrame()
    assert.deepEqual(await p.evaluate(() => window.copies), expected)
    assert.ok(Math.abs((await pin.boundingBox()).x - pos.x - right + x) < 1)
    await key('Control+z')
    await p.evaluate(() => delete navigator.clipboard)
    assert.deepEqual(await pin.boundingBox(), pos)
    // Grab off-center. The tip samples live, not the pointer or the pin itself.
    const grabX = x - 6,
      grabY = y - 24
    await clickDot()
    const dragPin = async (to) => {
      if (hold) {
        await event('Start', grabX, grabY)
        await event('Move', to - 6, grabY)
      } else {
        await p.mouse.move(grabX, grabY)
        await p.mouse.down()
        await p.mouse.move(to - 6, grabY, { steps: 5 })
      }
    }
    const waitColor = (expected) =>
      p.waitForFunction(
        (color) => document.querySelector('.capsulePin')?.getAttribute('aria-label') === color,
        expected,
      )
    await dragPin(Math.round(r.x + r.width / 2) + 3)
    await waitColor('#005BBA')
    assert.equal(await hex(), '#005BBA')
    await end()
    await waitColor('#005BBA')
    await key('Control+z')
    await waitColor('#FF00FF')
    assert.deepEqual(await pin.boundingBox(), pos)
    if (!web) {
      await dragPin(right)
      await waitColor('#005BBA')
      await key('Escape')
      await end()
      await waitColor('#FF00FF')
      assert.deepEqual(await pin.boundingBox(), pos)
    }
    const zoomOut = loc('.zoom button[aria-label="縮小"]')
    await zoomOut.click()
    await zoomOut.click()
    const small = await pin.boundingBox()
    const smallCard = await info.boundingBox()
    const scale = small.width / pos.width
    assert.ok(Math.abs(scale - 1 / 1.2 ** 2) < 0.01)
    assert.ok(Math.abs(smallCard.width - card.width * scale) < 1)
    assert.ok(Math.abs(smallCard.x + 16 * scale - small.x - small.width / 2) < 1)
    await loc('.zoom .percent').click()
    await clickDot()
    const corner = await loc('.frame .c3').boundingBox()
    await p.mouse.move(corner.x + 5, corner.y + 5)
    await p.mouse.down()
    await p.mouse.move(corner.x + 5 + card.width / 2, corner.y + 5 + card.height / 2, { steps: 4 })
    await p.mouse.up()
    const resized = await pin.boundingBox()
    const resizedCard = await info.boundingBox()
    await checkFrame()
    assert.ok(Math.abs(resizedCard.x - card.x) < 1 && Math.abs(resizedCard.y - card.y) < 1)
    assert.ok(resized.width > pos.width * 1.4)
    assert.ok(Math.abs(resized.width / pos.width - resizedCard.width / card.width) < 0.01)
    await key('Delete')
    await pin.waitFor({ state: 'detached' })
    await key('Control+z')
    await pin.waitFor()
    await key('Control+y')
    await pin.waitFor({ state: 'detached' })
    if (web) {
      await photo.click()
      await p.getByRole('button', { name: '水平翻轉', exact: true }).click()
      await photo.click({ button: 'right' })
      await p.getByRole('menuitem', { name: '裁切', exact: true }).click()
      const edge = await loc('.cropControl [data-edge=w]').boundingBox()
      await p.mouse.move(edge.x + edge.width / 2, edge.y + edge.height / 2)
      await p.mouse.down()
      await p.mouse.move(edge.x + 60, edge.y + edge.height / 2, { steps: 4 })
      await p.mouse.up()
      await p.mouse.click(912, 124)
      await loc('.node.image.flip .cropWindow img').waitFor()
      await key('i')
      await start()
      await loc('.sampleLens').waitFor()
      assert.equal(await hex(), '#005BBA')
      await end()
      await key('Escape')
      await key('Control+z')
      await loc('.cropWindow').waitFor({ state: 'detached' })
      await key('Control+z')
      await loc('.node.flip').waitFor({ state: 'detached' })
    }
    await photo.click()
    await key('g')
    await key('i')
    await loc('.board.tool-eyedropper').waitFor()
    const rgb = await sharp(await p.screenshot({ clip: { x, y, width: 1, height: 1 }, scale: 'css' }))
      .removeAlpha()
      .raw()
      .toBuffer()
    assert.equal(rgb[0], rgb[1])
    assert.equal(rgb[1], rgb[2])
    await start()
    await loc('.sampleLens').waitFor()
    const gray = await hex()
    assert.match(gray, /^#(..)\1\1$/)
    assert.ok(Math.abs(parseInt(gray.slice(1, 3), 16) - rgb[0]) <= 1, gray + ' vs ' + rgb.toString('hex'))
    await shot('gray')
    await end()
    await info.waitFor({ state: 'detached' })
    await key('Control+,')
    await p.getByRole('button', { name: '操作偏好' }).click()
    await p.getByRole('checkbox', { name: 'HSV' }).click()
    await p.getByRole('checkbox', { name: 'HLS' }).click()
    await shot('settings')
    await key('Escape')
    await key('i')
    await p.mouse.click(x, y)
    await pin.waitFor()
    assert.equal(await hex(), gray)
    assert.deepEqual(await loc('.colorValue span').allTextContents(), ['RGB', 'HEX'])
    const [download] = await Promise.all([p.waitForEvent('download'), key('Control+s')])
    const data = await readFile(await download.path())
    const len = Number(data.readBigUInt64LE(data.length - 8))
    const saved = JSON.parse(JSON.parse(data.subarray(-len - 8, -8)).board).items
    assert.deepEqual(saved.find((a) => a.colorPin).palette, [gray.toLowerCase()])
    assert.equal(saved.length, 2)
    await p.waitForFunction(() => !document.querySelector('.busy,.stage[inert]'))
    await key('Delete')
    await pin.waitFor({ state: 'detached' })
    await loc('input[accept=".goref"]').setInputFiles({
      name: 'Pin.goref',
      mimeType: 'application/octet-stream',
      buffer: data,
    })
    await pin.waitFor()
    assert.equal(await hex(), gray)
    await zoomOut.click()
    await zoomOut.click()
    await key('i')
    await p.mouse.click(968, 647)
    await pin.nth(1).waitFor()
    assert.equal(await loc('.pinInfo').count(), 2)
    const second = await pin.nth(1).boundingBox()
    const secondCard = await info.nth(1).boundingBox()
    assert.ok(Math.abs(second.width - pos.width) < 1 && Math.abs(second.height - pos.height) < 1)
    assert.ok(Math.abs(secondCard.x + secondCard.width - second.x - second.width / 2 - 16) < 1)
    assert.ok(Math.abs(secondCard.y + secondCard.height - 647) < 1)
    await loc('.zoom .percent').click()
    const enlarged = await pin.nth(1).boundingBox()
    const enlargedCard = await info.nth(1).boundingBox()
    assert.ok(enlarged.width > second.width)
    const textScale = await info
      .nth(1)
      .locator('.colorInfo')
      .evaluate((el) => parseFloat(getComputedStyle(el).zoom))
    assert.ok(Math.abs(textScale - enlarged.width / second.width) < 0.01)
    assert.ok(Math.abs(enlarged.width / second.width - enlargedCard.width / secondCard.width) < 0.01)
    assert.ok(
      enlargedCard.x < enlarged.x && enlargedCard.x + enlargedCard.width > enlarged.x + enlarged.width,
    )
    assert.deepEqual(errors, [])
    console.log(
      'PASS',
      label,
      'right pan, preview, pin cards, copy without reflow, zoom, undo/redo, grayscale and save',
    )
  } catch (e) {
    console.log(label, errors, (await loc('body').innerText()).slice(-230))
    await shot('error')
    throw e
  } finally {
    await browser.close()
  }
}
if (!process.env.WEBKIT_ONLY) {
  await check(chromium, true)
  await check(chromium, false)
}
if (process.env.WEBKIT) await check(webkit, true)
