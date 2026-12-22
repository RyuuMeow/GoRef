import { returningVisit, localBuild, openExample } from './webFixture.mjs'
// Browser counterpart to the desktop fixture checks. No production data is used.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import { audioBoard, sound } from './audio.mjs'
import { camera, studioBoard } from './fixture.mjs'
const browser = await chromium.launch({
  ...(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : { channel: 'msedge' }),
  args: ['--enable-unsafe-swiftshader'],
})
const page = await browser.newPage({ viewport: { width: 1024, height: 768 }, isMobile: true, hasTouch: true })
page.setDefaultTimeout(7000)
const errors = []
page.on('pageerror', (e) => {
  errors.push(e.message)
  console.error(e.message)
})
const btn = (name) => page.getByRole('button', { name, exact: true })
const click = async (name) => {
  await btn(name).click()
}
const stored = async () => {
  await page.waitForSelector('main:not([inert])')
  await page.waitForFunction(() => !document.querySelector('main[data-draft=pending],.busy,.stage[inert]'))
}
const open = async (buffer) => {
  await page
    .locator('input[accept=".goref"]')
    .setInputFiles({ name: 'project.goref', mimeType: 'application/octet-stream', buffer })
}
const project = async () => {
  const file = page.waitForEvent('download')
  await page.keyboard.press('Control+s')
  const bytes = await readFile(await (await file).path())
  const index = JSON.parse(bytes.subarray(-8 - Number(bytes.readBigUInt64LE(bytes.length - 8)), -8))
  return JSON.parse(index.board)
}
const first = page.locator('.image').first()
try {
  if (process.env.WEB_LOCAL) await localBuild(page)
  await returningVisit(page, process.env.WEB_URL || 'http://localhost:5173/')
  await openExample(page)
  await first.waitFor()
  await page.waitForFunction(() => {
    const photos = document.querySelectorAll('.image img')
    return photos.length === 5 && [...photos].every((photo) => photo.naturalWidth > 0)
  })
  await page.locator('.image img').evaluateAll((photos) => Promise.all(photos.map((photo) => photo.decode())))
  if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + '/tablet.png' })
  const cdp = await page.context().newCDPSession(page)
  const touch = (type, ...points) =>
    cdp.send('Input.dispatchTouchEvent', {
      type: 'touch' + type,
      touchPoints: points.map(([x, y], i) => ({ x, y, id: i + 1 })),
    })
  const drag = async (from, to) => {
    await touch('Start', ...from)
    await touch('Move', ...to)
    await touch('End')
  }
  const crop = page.locator('.cropControl')
  const startCrop = async () => {
    await page.getByRole('menuitem', { name: '裁切', exact: true }).tap()
    await crop.waitFor()
    assert.equal(await page.locator('dialog[open],.quickWrap,.frame').count(), 0)
    assert.equal(await crop.locator('[data-edge]').count(), 8)
  }
  await first.tap()
  assert.equal(await page.locator('.quick [aria-label*=裁切]').count(), 0)
  const original = await first.boundingBox()
  await touch('Start', [original.x + 60, original.y + 60])
  await page.waitForTimeout(530)
  await touch('End')
  await startCrop()
  const { x, y } = await crop.boundingBox()
  await drag([[x, y]], [[x + 48, y + 26]])
  assert(Math.abs((await crop.boundingBox()).x - x - 48) < 2)
  await drag([[x + 110, y + 70]], [[x + 90, y + 60]])
  assert(Math.abs((await crop.boundingBox()).x - x - 28) < 2)
  if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + '/goref-crop.png' })
  await page.touchscreen.tap(970, 75)
  await page.locator('.cropWindow').waitFor()
  const cropped = await first.boundingBox()
  assert(Math.abs(cropped.width - original.width + 48) < 2)
  assert.equal(await crop.count(), 0)
  await page.keyboard.press('Control+z')
  await page.locator('.cropWindow').waitFor({ state: 'detached' })
  await page.keyboard.press('Control+y')
  await page.locator('.cropWindow').waitFor()
  await first.click({ button: 'right' })
  await startCrop()
  assert.deepEqual(await first.boundingBox(), original)
  await drag([[cropped.x, cropped.y]], [[x, y]])
  await page.keyboard.press('Escape')
  assert.deepEqual(await first.boundingBox(), cropped)
  await first.click()
  await click('鎖定物件')
  await stored()
  await page.reload()
  await page.waitForSelector('.cropWindow img')
  await page.locator('.node.locked').click()
  await click('解除鎖定')
  await first.click()
  await page
    .locator('.node.image')
    .nth(1)
    .click({ modifiers: ['Shift'] })
  await page.keyboard.press('Control+g')
  await first.click()
  assert.equal(await page.locator('.node.selected').count(), 2)
  await first.click({ button: 'right' })
  await page.getByRole('menuitem', { name: '移至 Box' }).click()
  await page.getByRole('menuitem', { name: /新增 Box/ }).click()
  await page.mouse.click(450, 228)
  await page.locator('.inlineName').fill('相片')
  await page.locator('.inlineName').press('Enter')
  await page.locator('.node.box').dblclick()
  await page.locator('.inlineBox').waitFor()
  assert.equal(await page.locator('.node.image[data-parent]').count(), 2)
  await page.locator('.node.box').dblclick()
  await page.locator('.inlineBox').waitFor({ state: 'detached' })
  await stored()
  const round = await project()
  const folder = round.items.find((a) => a.kind === 'box')
  assert.equal(round.items.filter((a) => a.parent === folder.id && a.group).length, 2)
  assert(round.items.some((a) => a.crop?.x > 0))
  console.log('Crop, lock, group, Box and draft restore passed.')
  await page.locator('.video').click({ position: { x: 9, y: 10 } })
  await page.waitForFunction(() => document.querySelector('video').readyState >= 2)
  await page.keyboard.press('Control+Shift+b')
  await page.locator('.node.image.selected').waitFor()
  await stored()
  await page.keyboard.press('a')
  await page.mouse.move(115, 150)
  await page.mouse.down()
  await page.mouse.move(180, 220, { steps: 6 })
  await page.mouse.up()
  await page.waitForSelector('.shape')
  await stored()
  console.log('Frame capture and arrow passed.')
  await open(await audioBoard())
  await page.waitForSelector('.box[aria-label="調色參考"]')
  await page
    .locator('input[multiple]')
    .setInputFiles({ name: 'test.wav', mimeType: 'audio/wav', buffer: sound() })
  await page.waitForSelector('.audioPeaks path')
  await page.locator('.node.audio').click({ button: 'right', position: { x: 45, y: 22 } })
  await page.getByRole('menuitem', { name: '剪輯音訊' }).click()
  await page.locator('dialog input[type="range"]').first().press('ArrowRight')
  await click('套用')
  await stored()
  assert((await project()).items.some((a) => a.trim?.start > 0))
  await page.setViewportSize({ width: 820, height: 1180 })
  await open(studioBoard(await camera()))
  await page.waitForSelector('.model img', { timeout: 25000 })
  const hero = page.locator('[data-item=hero]')
  const frame = await hero.boundingBox()
  const cx = Math.round(frame.x + frame.width / 2),
    cy = Math.round(frame.y + frame.height / 2)
  await hero.tap()
  const toggle = btn('3D 模式')
  assert.equal(
    await page.locator('.quick .orbitHint,.quick [aria-label*=裁切],.quick [aria-label*=加選]').count(),
    0,
  )
  await toggle.tap()
  const control = page.locator('.modelControl')
  await control.waitFor()
  assert.equal(await toggle.getAttribute('aria-pressed'), 'true')
  assert.equal(await page.locator('dialog[open],.frame').count(), 0)
  await drag([[cx, cy]], [[cx + 32, cy + 12]])
  await drag(
    [
      [cx - 40, cy],
      [cx + 40, cy],
    ],
    [
      [cx - 42, cy + 14],
      [cx + 78, cy + 14],
    ],
  )
  assert.deepEqual(await hero.boundingBox(), frame)
  const sun = page.locator('.quick .modelLight')
  await sun.tap()
  assert.equal(await sun.getAttribute('aria-pressed'), 'false')
  const two = [
    [cx - 60, cy],
    [cx, cy],
  ]
  const three = [...two, [cx + 60, cy]]
  const tapMany = async (points) => {
    await touch('Start', ...points)
    await touch('End')
  }
  await touch('Start', ...three)
  await touch('Move', ...three.map(([x, y]) => [x + 36, y + 12]))
  await page.locator('.lightBall').waitFor()
  assert.deepEqual(await hero.boundingBox(), frame)
  if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + '/goref-light.png' })
  await touch('End')
  await page.locator('.lightBall').waitFor({ state: 'detached' })
  assert.equal(await sun.getAttribute('aria-pressed'), 'true')
  await tapMany(two)
  await tapMany(two)
  await page.locator('.modelLight[aria-pressed=false]').waitFor()
  await tapMany(three)
  assert.equal(await sun.getAttribute('aria-pressed'), 'false')
  await tapMany(three)
  await page.locator('.modelLight[aria-pressed=true]').waitFor()
  assert.equal(await toggle.getAttribute('aria-pressed'), 'true')
  console.log(
    'On-model three-finger lighting, two-finger double-tap undo and three-finger double-tap redo passed.',
  )
  const lamp = await sun.boundingBox()
  await drag([[lamp.x + 16, lamp.y + 16]], [[lamp.x + 38, lamp.y + 43]])
  assert.equal(await sun.getAttribute('aria-pressed'), 'true')
  await page.mouse.move(cx, cy)
  await page.mouse.down({ button: 'right' })
  await page.mouse.move(cx + 55, cy + 20, { steps: 4 })
  await page.mouse.up({ button: 'right' })
  await page.locator('[data-item=hero] canvas').waitFor({ timeout: 15000 })
  if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + '/goref-3d.png' })
  // Reproduce browsers that omit the synthetic click after a lighting drag.
  await toggle.evaluate((el) =>
    el.addEventListener('touchend', (e) => e.preventDefault(), { once: true, passive: false }),
  )
  await toggle.tap()
  await control.waitFor({ state: 'detached' })
  await toggle.tap()
  await control.waitFor()
  await page.touchscreen.tap(780, 95)
  await control.waitFor({ state: 'detached' })
  await toggle.tap()
  await control.waitFor()
  await page.evaluate(() => window.dispatchEvent(new Event('blur')))
  await control.waitFor({ state: 'detached' })
  await toggle.click()
  await control.waitFor()
  await toggle.click()
  await control.waitFor({ state: 'detached' })
  await stored()
  const edited = (await project()).items.find((a) => a.id === 'hero')
  assert(
    Math.abs(edited.light?.yaw - Math.atan2(4, 3) - (36 + 22 + 55) * 0.013) < 0.001 &&
      Math.abs(edited.light.pitch - Math.atan2(6, 5) + (12 + 27 + 20) * 0.012) < 0.001 &&
      Math.abs(edited.pose.yaw + 0.55 + (32 * Math.PI * 2) / frame.width) < 0.002 &&
      Math.abs(edited.pose.pitch - 0.33 - (12 * Math.PI) / frame.height) < 0.002,
    JSON.stringify(edited),
  )
  assert(Math.abs(edited.pose.zoom - 1.34 * 1.5) < 0.01, JSON.stringify(edited.pose))
  assert(Math.abs(edited.pose.x - 0.06 - 18 / frame.width) < 0.002)
  assert(Math.abs(edited.pose.y - 14 / frame.height) < 0.002)
  assert.deepEqual([edited.x, edited.y, edited.w], [0, 0, 698])
  await page.reload()
  await page.waitForFunction(
    () => {
      const previews = document.querySelectorAll('.model img')
      return previews.length === 3 && [...previews].every((preview) => preview.naturalWidth > 0)
    },
    undefined,
    { timeout: 30000 },
  )
  assert.equal(await page.locator('.model').count(), 3)
  if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + '/models.png' })
  const model = page.locator('.model').first()
  const r = await model.boundingBox()
  const id = await model.getAttribute('data-item')
  const old = (await project()).items.find((a) => a.id === id)
  await page.keyboard.down('Alt')
  await page.mouse.move(r.x + 80, r.y + 100)
  await page.mouse.down()
  await page.mouse.move(r.x + 140, r.y + 100, { steps: 3 })
  await page.mouse.up()
  await page.keyboard.up('Alt')
  await stored()
  assert.notEqual((await project()).items.find((a) => a.id === old.id).pose.yaw, old.pose.yaw)
  await page.locator('#menu0').click()
  await page.getByRole('menuitem', { name: '本機專案' }).click()
  await page.locator('.file button').filter({ hasText: 'Basic' }).click()
  await page.waitForSelector('.shape')
  await page.waitForSelector('.box')
  assert.deepEqual(errors, [])
  console.log('Audio waveform, trimming, 3D lights and zoom, switching documents and reloading passed.')
} catch (e) {
  console.error((await page.locator('body').innerText()).slice(-450))
  if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + '/failure.png' })
  throw e
} finally {
  await browser.close()
}
