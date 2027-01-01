import { chromium } from 'playwright-core'
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { unzipSync } from 'fflate'
import sharp from 'sharp'
import { localBuild } from './webFixture.mjs'

const browser = await chromium.launch(
  process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : { channel: 'msedge' },
)
const page = await browser.newPage({ viewport: { width: 1150, height: 780 }, deviceScaleFactor: 2.25 })
const errors = []
page.on('pageerror', (error) => errors.push(error.message))
page.setDefaultTimeout(6500)
const menu = (name) => page.getByRole('menuitem', { name, exact: true })
const button = (name) => page.getByRole('button', { name, exact: true })
const files = async (action) => {
  const [download] = await Promise.all([page.waitForEvent('download'), action()])
  return readFile(await download.path())
}
const open = async (name, item) => {
  if (item) await item.click({ button: 'right' })
  else await page.locator('#menu0').click()
  await menu('匯出').click()
  await menu(name).click()
}
const choose = async (name, value) => {
  await page.getByRole('combobox', { name }).click()
  await page.getByRole('option', { name: value, exact: true }).click()
}
const drag = async (x, y, x2, y2) => {
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x2, y2, { steps: 6 })
  await page.mouse.up()
}
const shot = async (name) => {
  if (process.env.SHOTS)
    await page.screenshot({ path: process.env.SHOTS + '/' + name + '.png', scale: 'css' })
}
try {
  await localBuild(page)
  await page.addInitScript(() => {
    localStorage.setItem('goref-preferences', JSON.stringify({ language: 'zh-TW', blank: true }))
  })
  await page.goto('http://localhost/')
  await page.locator('.stage:not([inert]) .empty').waitFor()
  const source = await Promise.all(
    ['#e02730', '#2786dd'].map((background) =>
      sharp({ create: { width: 300, height: 200, channels: 3, background } })
        .png()
        .toBuffer(),
    ),
  )
  await page
    .locator('input[accept*=".psd"]')
    .setInputFiles(source.map((buffer) => ({ name: '色卡.png', mimeType: 'image/png', buffer })))
  const nodes = page.locator('.node.image')
  await nodes.nth(1).waitFor()
  await page.keyboard.press('Control+a')
  const zip = await files(() => open('個別匯出…', nodes.first()))
  const entries = unzipSync(zip)
  assert.deepEqual(Object.keys(entries), ['色卡.png', '色卡 (2).png'])
  assert.ok(source.every((file) => Object.values(entries).some((entry) => file.equals(entry))))
  await open('合併匯出…')
  await page.locator('.exportSheet canvas').waitFor()
  await choose('長邊', '1024 px')
  await choose('邊距', '32 px')
  await page.getByRole('checkbox', { name: '透明背景' }).check()
  await shot('combined')
  const png = await files(() => button('匯出').click())
  const result = await sharp(png).raw().toBuffer({ resolveWithObject: true })
  assert.equal(Math.max(result.info.width, result.info.height), 1024)
  assert.equal(result.data[3], 0)
  assert.ok(result.data.includes(Buffer.from([224, 39, 48, 255])))
  assert.ok(result.data.includes(Buffer.from([39, 134, 221, 255])))
  await open('自由框選匯出…')
  await page.keyboard.press('Escape')
  await page.locator('.regionPicker').waitFor({ state: 'detached' })
  await open('自由框選匯出…')
  const r = await nodes.first().boundingBox()
  const x = Math.round(r.x + r.width / 2),
    y = Math.round(r.y + r.height / 2)
  await drag(x + 50, y + 25, x - 50, y - 25)
  await page.locator('.exportSheet canvas').waitFor()
  await button('JPG').click()
  assert.equal(await page.getByRole('checkbox', { name: '透明背景' }).isDisabled(), true)
  await shot('area')
  const jpg = await files(() => button('匯出').click())
  const info = await sharp(jpg).metadata()
  assert.deepEqual([info.format, info.width, info.height], ['jpeg', 2048, 1024])
  await open('自由框選匯出…')
  await drag(x, y, x + 50, y + 50)
  await button('重新框選').click()
  await drag(x, y, x + 32, y + 64)
  await button('WebP').click()
  await choose('邊距', '64 px')
  await page.getByRole('checkbox', { name: '透明背景' }).check()
  const webp = await files(() => button('匯出').click())
  const meta = await sharp(webp).metadata()
  assert.deepEqual([meta.format, meta.width, meta.height, meta.hasAlpha], ['webp', 1088, 2048, true])
  const pixels = await sharp(webp).raw().toBuffer()
  assert.equal(pixels[3], 0)
  assert.equal(pixels[(meta.width * 80 + 80) * 4 + 3], 255)
  await open('自由框選匯出…')
  await page.mouse.click(890, 440, { button: 'right' })
  await page.locator('.regionPicker').waitFor({ state: 'detached' })
  await page.locator('#menu0').click()
  await menu('匯出與分享').click()
  await button('自由框選匯出…').click()
  await drag(120, 210, 161, 244)
  await page.getByText('框選範圍內沒有物件').waitFor()
  assert.equal(await button('匯出').isDisabled(), true)
  await button('取消').click()
  await page.setViewportSize({ width: 600, height: 520 })
  await page.keyboard.press('Control+a')
  await open('合併匯出…')
  await page.locator('.exportSheet canvas').waitFor()
  assert.equal(await page.locator('dialog').evaluate((el) => el.scrollWidth <= el.clientWidth), true)
  await shot('compact')
  await button('取消').click()
  assert.deepEqual(errors, [])
  console.log('PASS selection ZIP, merged PNG, free area JPG / WebP with padding at 225%')
} catch (error) {
  await shot('failed')
  console.log(errors, (await page.locator('body').innerText()).slice(-370))
  throw error
} finally {
  await browser.close()
}
