import { returningVisit, localBuild, openExample } from './webFixture.mjs'
// Run against a production preview or the standalone web dev server.
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const browser = await chromium.launch(
  process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : { channel: 'msedge' },
)
const errors = []
async function board(width, height, touch = true) {
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: touch, isMobile: touch })
  page.setDefaultTimeout(5000)
  page.on('pageerror', (e) => errors.push(e.message))
  if (process.env.WEB_LOCAL) await localBuild(page)
  await page.goto(process.env.WEB_URL || 'http://localhost:5173/')
  await returningVisit(page)
  if (width < 600 || height < 520) {
    await page.waitForSelector('.stage:not([inert])')
    await page.locator('.openBoard').waitFor()
    assert.equal(await page.locator('.node').count(), 0)
    const { testProject } = await import('./board.mjs')
    await page.locator('input[accept=".goref"]').setInputFiles({
      name: 'phone.goref',
      mimeType: 'application/octet-stream',
      buffer: await testProject(),
    })
  } else await openExample(page)
  await page.waitForSelector('.image img')
  await page.waitForFunction(() => Array.from(document.images).every((i) => i.naturalWidth))
  return page
}
const control = (page, name) => page.getByRole('button', { name, exact: true })
async function fits(page, selector) {
  assert(
    await page
      .locator(selector)
      .evaluate((el) => el.scrollWidth === el.clientWidth && el.scrollHeight === el.clientHeight),
    selector + ' should fit ' + JSON.stringify(page.viewportSize()),
  )
}
try {
  for (const [w, h] of [
    [320, 568],
    [383, 640],
    [360, 800],
    [568, 320],
    [844, 390],
    [820, 1180],
    [1024, 768],
  ]) {
    const page = await board(w, h)
    if (w < 600 || h < 520) {
      const button = await page.locator('.openBoard').boundingBox()
      assert(button.x >= 0 && button.x < 24 && button.y >= 0 && button.y < 24 && button.width <= 44)
      assert.equal(await page.locator('main>.stage>button').count(), 1)
      assert.equal(await page.locator('header,.rail,.bottom').count(), 0)
      await page.locator('.image').first().tap()
      assert.equal(await page.locator('.quick').count(), 0)
    } else {
      await fits(page, '.rail')
      await page.locator('.image').first().tap()
      await fits(page, '.quick')
    }
    await page.close()
  }
  const p = await board(1024, 768)
  if (await p.locator('.rail .snapToggle[aria-pressed=true]').count())
    await p.locator('.rail .snapToggle').tap()
  const tap = async (name) => {
    if (name === '復原') await p.keyboard.press('Control+z')
    else if (name === '完成') await p.keyboard.press('Escape')
    else if (name === '顯示全部') await p.keyboard.press('0')
    else if (name === '播放') await p.locator('.startPlay').tap()
    else if (name === '暫停') await p.locator('.seek .play').tap()
    else if (name === '下載 .goref') await p.keyboard.press('Control+s')
    else if (['畫筆', '文字', '選取'].includes(name))
      await p.locator('.rail button[title^=' + name + ']').tap()
    else await control(p, name).tap()
    await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
  }
  const photo = p.locator('[aria-label=海岸觀測站]')
  const cdp = await p.context().newCDPSession(p)
  async function touch(type, ...coords) {
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touch' + type,
      touchPoints: coords.map(([x, y], id) => ({ x, y, id })),
    })
    // Let the drag settle before release so Chromium does not suppress the next tap as a fling.
    if (type === 'Move') await p.waitForTimeout(170)
    await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
  }
  const drag = async () => {
    await touch('Start', [205, 210])
    await touch('Move', [225, 240])
    await touch('End')
  }
  const pinch = async () => {
    await touch('Start', [205, 210])
    await touch('Move', [213, 210])
    await touch('Start', [213, 210], [313, 210])
    await touch('Move', [163, 210], [363, 210])
    await touch('End')
  }
  const start = await photo.boundingBox()
  await drag()
  assert.equal(await p.locator('.selected').count(), 0)
  assert.ok(Math.abs((await photo.boundingBox()).x - start.x - 20) < 1)
  await tap('顯示全部')
  await photo.tap()
  await p.waitForSelector('.selected')
  await drag()
  assert.ok(Math.abs((await photo.boundingBox()).y - start.y - 30) < 1)
  await tap('復原')
  assert.ok(Math.abs((await photo.boundingBox()).y - start.y) < 1)
  await photo.tap()
  await p.waitForSelector('.selected')
  await pinch()
  assert.ok(Math.abs((await photo.boundingBox()).width - 2 * start.width) < 1)
  await p.locator('#menu2').tap()
  assert.ok(await p.getByRole('menuitem', { name: /^復原/ }).isDisabled())
  await p.keyboard.press('Escape')
  await tap('完成')
  await tap('顯示全部')
  await tap('畫筆')
  await pinch()
  await tap('顯示全部')
  assert.equal(await p.locator('.node.ink').count(), 1)
  await drag()
  assert.equal(await p.locator('.node.ink').count(), 2)
  await tap('復原')
  await tap('顯示全部')
  await tap('選取')
  await photo.tap()
  await p.waitForSelector('.selected')
  assert.equal(await p.locator('.quick [aria-label*=加選]').count(), 0)
  await p.locator('[aria-label=橘色防風衣]').click({ modifiers: ['Shift'] })
  assert.equal(await p.locator('.selected').count(), 2)
  const second = p.locator('[aria-label=橘色防風衣]')
  const other = await second.boundingBox()
  await drag()
  assert.ok(Math.abs((await second.boundingBox()).x - other.x - 20) < 1)
  await tap('網格排版')
  await tap('復原')
  await tap('復原')
  await tap('選取')
  await tap('顯示全部')
  await tap('播放')
  await p.waitForFunction(() => document.querySelector('video').currentTime > 0)
  await tap('暫停')
  await tap('文字')
  await p.touchscreen.tap(80, 160)
  await p.getByLabel('文字內容').fill('冷暖對比')
  await p.getByLabel('文字內容').press('Enter')
  await p.getByText('冷暖對比').waitFor()
  await tap('完成')
  await photo.tap()
  await p.waitForSelector('.selected')
  await tap('從圖片擷取色票')
  await p.waitForFunction(() => document.querySelectorAll('.node.palette').length === 2)
  await tap('完成')
  const downloading = p.waitForEvent('download')
  await tap('下載 .goref')
  const download = await downloading
  const buffer = await readFile(await download.path())
  assert.equal(buffer.subarray(0, 8).toString(), 'GOREF01\n')
  const index = JSON.parse(buffer.subarray(-8 - Number(buffer.readBigUInt64LE(buffer.length - 8)), -8))
  assert.equal(Object.keys(index.assets).length, 6)
  assert.equal(JSON.parse(index.board).items.length, 11)
  await p.close()

  const desktop = await board(1366, 850, false)
  await desktop
    .locator('input[accept=".goref"]')
    .setInputFiles({ name: 'test.goref', mimeType: 'application/octet-stream', buffer })
  await desktop.getByText('冷暖對比').waitFor()
  assert.equal(await desktop.locator('.node').count(), 11)
  await desktop.locator('input[multiple]').setInputFiles('tests/media/coat.webp')
  await desktop.waitForFunction(() => document.querySelectorAll('.node').length === 12)
  await desktop.keyboard.press('Control+z')
  assert.equal(await desktop.locator('.node').count(), 11)
  await desktop.keyboard.press('Control+Shift+z')
  assert.equal(await desktop.locator('.node').count(), 12)
  assert.deepEqual(errors, [])
  console.log(
    'Web layouts, touch gestures, video, notes, color extraction, .goref round trip and history passed.',
  )
} finally {
  await browser.close()
}
