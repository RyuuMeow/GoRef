import { returningVisit, localBuild, openExample } from './webFixture.mjs'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
const b = await chromium.launch(
  process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : { channel: 'msedge' },
)
const page = await b.newPage({ viewport: { width: 1024, height: 768 }, hasTouch: true, isMobile: true })
const errors = []
page.on('console', (m) => {
  if (m.type() === 'error') console.log(m.text().slice(0, 350))
})
page.on('pageerror', (e) => errors.push(e.stack))
page.setDefaultTimeout(6000)
const cdp = await page.context().newCDPSession(page)
const evt = (type, ...a) =>
  cdp.send('Input.dispatchTouchEvent', { type, touchPoints: a.map(([x, y], i) => ({ x, y, id: i + 1 })) })
const start = (...pts) => evt('touchStart', ...pts)
const move = (...pts) => evt('touchMove', ...pts)
const up = () => evt('touchEnd')
const wait = (n) => page.waitForTimeout(n)
const tap = async (...pts) => {
  await start(...pts)
  await up()
  await wait(41)
}
const drag = async (a, b) => {
  await start(a)
  await move(b)
  await wait(34)
  await up()
  await wait(55)
}
const pt = async (el) => {
  const { x, y, width, height } = await el.boundingBox()
  return [Math.round(x + width / 2), Math.round(y + height / 2)]
}
const photo = page.locator('[data-item][aria-label="海岸觀測站"]')
const coat = page.locator('[data-item][aria-label="橘色防風衣"]')
const selected = () => page.locator('.node.selected').count()
const menu = page.getByRole('menu')
const dx = ([x, y], a, b) => [x + a, y + b]
const close = (x, y) => assert(Math.abs(x - y) < 2, x + ' vs ' + y)
const shot = async (s) => {
  if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + '/' + s + '.png' })
}
const btn = (name) => page.getByRole('button', { name })
try {
  if (process.env.WEB_LOCAL) await localBuild(page)
  await returningVisit(page, process.env.WEB_URL || 'http://localhost:5173/')
  await openExample(page)
  await photo.waitFor()
  await wait(200)
  const p = await pt(photo),
    q = await pt(coat)
  const box = await photo.boundingBox()
  await drag(p, dx(p, 34, 22))
  assert.equal(await selected(), 0)
  close((await pt(coat))[0], q[0] + 34)
  await page.keyboard.press('0')
  await wait(100)
  await tap(p)
  assert.equal(await selected(), 1)
  await wait(370)
  await drag(p, dx(p, 24, 30))
  close((await pt(photo))[0], p[0] + 24)
  close((await pt(coat))[0], q[0])
  const pair = [
    [320, 542],
    [400, 542],
  ]
  await tap(...pair)
  close((await pt(photo))[0], p[0] + 24)
  await tap(...pair)
  close((await pt(photo))[0], p[0])
  const triple = [...pair, [480, 542]]
  await tap(...triple)
  close((await pt(photo))[0], p[0])
  await tap(...pair)
  await tap(...triple)
  close((await pt(photo))[0], p[0])
  await start(...triple)
  await move(...triple.map((point) => dx(point, 38, 18)))
  await up()
  close((await pt(photo))[0], p[0])
  await tap(...triple)
  close((await pt(photo))[0], p[0])
  await tap(...triple)
  close((await pt(photo))[0], p[0] + 24)
  console.log(
    'Select, pan, selected drag, two- and three-finger double taps, mixed contacts and drag rejection passed',
  )
  await page.keyboard.press('Control+z')
  await wait(80)
  await start(p)
  await wait(520)
  assert.equal(await menu.count(), 1, 'long press opens before release')
  const rect = await menu.boundingBox()
  close(rect.x, p[0])
  assert(rect.y >= 0 && rect.y + rect.height <= 768)
  await shot('longpress')
  await up()
  await wait(80)
  assert.equal(await menu.count(), 1)
  await page.touchscreen.tap(850, 80)
  await wait(80)
  assert.equal(await menu.count(), 0)
  await start([981, 688])
  await wait(530)
  await up()
  assert.equal(await menu.count(), 1)
  assert((await menu.innerText()).includes('文字'))
  const r = await menu.boundingBox()
  assert(r.x + r.width <= 1024 && r.y + r.height <= 768)
  await page.keyboard.press('Escape')
  await wait(100)
  await tap([190, 87])
  await start([190, 87])
  await move([638, 319])
  await wait(92)
  await up()
  await wait(50)
  assert.equal(await selected(), 2)
  await shot('tablet-multi')
  assert.equal(await btn(/加選|調整邊緣/).count(), 0)
  await tap(q)
  assert.equal(await selected(), 1)
  await tap(p)
  assert.equal(await selected(), 1)
  console.log('Long press, cancel, edge clamp, double-tap drag and single selection passed')
  await start([233, 300], [433, 300])
  await move([193, 320], [593, 320])
  await wait(550)
  await up()
  await wait(60)
  close((await photo.boundingBox()).width, box.width * 2)
  close((await pt(photo))[0], 393 + (p[0] - 333) * 2)
  assert.equal(await menu.count(), 0)
  await page.keyboard.press('0')
  await wait(80)
  await start([950, 96])
  await move([916, 78])
  await wait(560)
  await up()
  assert.equal(await menu.count(), 0)
  await page.keyboard.press('0')
  await wait(70)
  await btn(/^畫筆 /).tap()
  await start(p)
  await wait(520)
  await move(dx(p, 72, 24))
  await wait(40)
  await up()
  await page.waitForFunction(() => document.querySelectorAll('.node.ink').length === 2)
  assert.equal(await menu.count(), 0)
  await btn(/^選取 /).tap()
  await btn(/^設定 /).tap()
  await page.locator('dialog').waitFor()
  const dialog = await page.locator('dialog').boundingBox()
  close(dialog.x + dialog.width / 2, 512)
  close(dialog.y + dialog.height / 2, 384)
  assert.equal(await page.locator('dialog>.title button').count(), 1)
  assert.equal(await page.locator('.settingsPage nav button').count(), 9)
  assert.equal(await page.locator('.settingsPage nav button').filter({ hasText: '快捷鍵' }).count(), 1)
  for (const tab of await page.locator('.settingsPage nav button').all()) {
    await tab.tap()
    await wait(50)
    assert(
      await page.locator('.preferencesBody').evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
      await tab.innerText(),
    )
  }
  await btn('操作偏好').tap()
  assert.equal(
    await page.getByRole('switch', { name: '雙指點兩下復原、三指點兩下重做' }).getAttribute('aria-checked'),
    'true',
  )
  await page.getByRole('combobox', { name: '長按時間' }).tap()
  await page.getByRole('option', { name: '600 ms' }).tap()
  await page.locator('dialog>.title button').tap()
  // Stay clear of the newly selected stroke’s resize handle.
  await start(dx(p, -60, 36))
  await wait(481)
  assert.equal(await menu.count(), 0)
  await wait(173)
  await up()
  assert.equal(await menu.count(), 1)
  await page.keyboard.press('Escape')
  await wait(100)
  console.log('Pinch+pan, drawing, long-press timing and all nine settings categories passed')
  for (const [width, height] of [
    [390, 844],
    [844, 390],
    [320, 568],
  ]) {
    await page.setViewportSize({ width, height })
    await page.locator('.openBoard').waitFor()
    assert.equal(await page.locator('header,.rail,.quick,.bottom').count(), 0)
    await start([130, 140])
    await wait(690)
    await up()
    assert.equal(await menu.count(), 0)
    await page.keyboard.press('Control+a')
    await page.keyboard.press('Delete')
    assert.equal(await page.locator('.node').count(), 10)
    await page.locator('.openBoard').tap()
    await page.locator('dialog').waitFor()
    assert.equal(await page.locator('[aria-label^="刪除草稿"]').count(), 0)
    await page.locator('dialog>.title button').tap()
  }
  await page.setViewportSize({ width: 768, height: 1024 })
  await page.locator('.rail').waitFor()
  await page.keyboard.press('Control+z')
  await page.waitForFunction(() => document.querySelectorAll('.node').length === 9)
  await photo.click({ button: 'right' })
  assert.equal(await menu.count(), 1)
  await page.keyboard.press('Escape')
  await page.waitForFunction(() => location.hash.includes('board='))
  await page.reload()
  await photo.waitFor()
  assert.equal(await page.locator('.node').count(), 9)
  assert.deepEqual(errors, [])
  console.log('Phone read-only, rotation, restored editing history, right-click and draft reload passed')
} catch (e) {
  console.log(page.url(), errors, (await page.locator('body').innerText()).slice(-480))
  await shot('failure')
  throw e
} finally {
  await b.close()
}
