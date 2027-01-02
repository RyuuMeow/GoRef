import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import { localBuild } from './webFixture.mjs'

const browser = await chromium.launch(
  process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : { channel: 'msedge' },
)
const page = await browser.newPage({ viewport: { width: 1200, height: 800 }, deviceScaleFactor: 2.25 })
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.setDefaultTimeout(6000)
const loc = (s) => page.locator(s)
const button = (name) => page.getByRole('button', { name, exact: true })
const key = (k) => page.keyboard.press(k)
const shot = async (name) => {
  if (process.env.SHOTS)
    await page.screenshot({ path: process.env.SHOTS + '/' + name + '.png', scale: 'css' })
}
const nodes = loc('.node.shape')
const ids = () => nodes.evaluateAll((els) => els.map((el) => el.dataset.item))
const rect = async (x, y) => {
  await page.mouse.click(x, y)
  await page.mouse.click(x + 120, y + 110)
  await loc('.node.shape.selected').waitFor()
}
const checkMenu = async (up) => {
  const trigger = button('更多操作')
  const r = await trigger.boundingBox()
  await trigger.click()
  const popup = loc('.menu.commands')
  await popup.waitFor()
  const m = await popup.boundingBox()
  assert.equal(m.width, 232)
  assert.ok(Math.abs(m.x + m.width - r.x - r.width - 4) <= 1)
  assert.ok(up ? m.y + m.height <= r.y : m.y >= r.y + r.height)
  assert.ok(m.y >= 4 && m.y + m.height <= 796)
  await shot(up ? 'quick-more-up' : 'quick-more')
  await trigger.click()
  await popup.waitFor({ state: 'hidden' })
  await trigger.click()
  await popup.waitFor()
  await key('Escape')
  await popup.waitFor({ state: 'hidden' })
}
const clipboard = () =>
  page.evaluate(async () => {
    const [entry] = await navigator.clipboard.read()
    const image = await createImageBitmap(await entry.getType('image/png'))
    const { width, height } = image
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    ctx.drawImage(image, 0, 0)
    const alpha = (fraction) => ctx.getImageData(Math.floor(width * fraction), 2, 1, 1).data[3]
    return { width, height, left: alpha(0.1), middle: alpha(0.5), right: alpha(0.9) }
  })
const waitCopied = async () => {
  await page.getByText('已複製圖片', { exact: true }).waitFor()
  await loc('.busy').waitFor({ state: 'hidden' })
}
try {
  await localBuild(page)
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: 'http://localhost' })
  await page.addInitScript(() => {
    if (!localStorage.getItem('goref-preferences'))
      localStorage.setItem('goref-preferences', JSON.stringify({ language: 'zh-TW', blank: true }))
  })
  await page.goto('http://localhost/')
  await loc('.stage:not([inert]) .empty').waitFor()
  await key('r')
  await rect(175, 270)
  await checkMenu(false)
  await rect(355, 270)
  const before = await ids()
  await button('隱藏圖層').click()
  assert.deepEqual(await ids(), before.slice(0, 1))
  await key('Control+z')
  assert.deepEqual(await ids(), before)
  await key('Control+y')
  await rect(535, 270)
  const visible = await ids()
  assert.equal(visible.length, 2)
  await key('v')
  await key('Control+l')
  const eye = loc('[data-row="' + before[1] + '"] .layerEye')
  await eye.waitFor()
  assert.equal(await eye.getAttribute('title'), '顯示圖層')
  await shot('layer-visibility')
  await eye.click()
  assert.deepEqual(await ids(), [...before, visible[1]])
  await eye.click()
  assert.equal(await loc('.node.selected').count(), 1)
  // Marquee includes the hidden rectangle's bounds but only selects the visible pair.
  await page.mouse.move(125, 206)
  await page.mouse.down()
  await page.mouse.move(684, 410, { steps: 6 })
  await page.mouse.up()
  assert.equal(await loc('.node.selected').count(), 2)
  await key('Control+Shift+c')
  await waitCopied()
  const first = await clipboard()
  assert.equal(first.width, 1024)
  assert.deepEqual([first.left, first.middle, first.right], [255, 0, 255])
  assert.equal(await loc('.node.selected').count(), 2)
  await key('Control+g')
  const group = loc('.groupRow .layerEye')
  await group.click()
  assert.equal(await nodes.count(), 0)
  assert.equal(await loc('.entry').count(), 3)
  await group.click()
  assert.deepEqual(await ids(), visible)
  await key('Control+l')
  await key('Control+,')
  await button('操作偏好').click()
  await button('1536 px').click()
  await page.getByRole('switch', { name: '透明背景' }).click()
  await shot('copy-settings')
  await key('Escape')
  await key('Control+a')
  await page.mouse.click(175, 290, { button: 'right' })
  const command = page.getByRole('menuitem', { name: /合併複製成圖片/ })
  assert.match(await command.innerText(), /Ctrl\+Shift\+C/)
  assert.ok(await command.locator('.commandLabel').evaluate((el) => el.scrollWidth <= el.clientWidth))
  await shot('copy-menu')
  await page.getByText('已複製圖片', { exact: true }).waitFor({ state: 'hidden' })
  await command.click()
  await waitCopied()
  const second = await clipboard()
  assert.equal(second.width, 1536)
  assert.equal(second.middle, 255)
  await key('Control+v')
  await loc('.node.image.selected').waitFor()
  assert.equal(await nodes.count(), 2)
  assert.equal(await loc('.node.image').count(), 1)
  await key('Control+z')
  await key('r')
  await rect(770, 645)
  await checkMenu(true)
  const [download] = await Promise.all([page.waitForEvent('download'), key('Control+s')])
  const data = await readFile(await download.path())
  const n = Number(data.readBigUInt64LE(data.length - 8))
  const { items } = JSON.parse(JSON.parse(data.subarray(-8 - n, -8)).board)
  assert.equal(items.length, 4)
  assert.equal(items[1].id, before[1])
  assert.equal(items[1].hidden, true)
  await key('Control+t')
  await loc('.empty').waitFor()
  await loc('input[accept=".goref"]').setInputFiles({
    name: 'visibility.goref',
    mimeType: 'application/octet-stream',
    buffer: data,
  })
  await nodes.nth(2).waitFor()
  assert.equal(await nodes.count(), 3)
  await key('Control+l')
  await eye.click()
  assert.equal(await nodes.count(), 4)
  // Replacing the merged PNG with a normal copy must still paste editable objects.
  await key('Control+l')
  await key('Control+a')
  await key('Control+c')
  await page.getByText('編輯', { exact: true }).first().click()
  await page.getByRole('menuitem', { name: /貼上物件/ }).click()
  await nodes.nth(7).waitFor()
  assert.equal(await loc('.node.shape.selected').count(), 4)
  assert.equal(await loc('.node.image').count(), 0)
  assert.deepEqual(errors, [])
  console.log('PASS selection, menu placement, visibility, undo, clipboard PNG and project round trip')
} catch (error) {
  await shot('visibility-failure')
  console.log(errors, (await loc('body').innerText()).slice(-260))
  throw error
} finally {
  await browser.close()
}
