import { returningVisit, localBuild, openExample } from './webFixture.mjs'
// Production web workflows, including a linked desktop file and a privacy-sensitive crop.
import { chromium } from 'playwright-core'
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import sharp from 'sharp'

const browser = await chromium.launch(
  process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : { channel: 'msedge' },
)
const ctx = await browser.newContext({
  viewport: { width: 1024, height: 768 },
  hasTouch: true,
  isMobile: true,
})
const p = await ctx.newPage()
const errors = []
ctx.on('weberror', (e) => errors.push(e.error().message))
const url = process.env.WEB_URL || 'http://localhost:4173/'
let requests = 0
await ctx.route('https://www.youtube-nocookie.com/**', async (route) => {
  requests++
  await route.fulfill({ contentType: 'text/html', body: '<p>test player</p>' })
})
const button = (name, page = p) => page.getByRole('button', { name, exact: true })
const click = (name, page = p) => button(name, page).click()
const menu = async (name, page = p) => {
  await page.locator('#menu0').click()
  await page.getByRole('menuitem', { name, exact: true }).click()
}
const shot = async (name) => {
  if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/' + name + '.png' })
}
const wait = async (page = p) =>
  page.waitForFunction(() => !document.querySelector('.stage[inert],main[data-draft=pending],.busy'))
const download = async (name) => {
  const file = p.waitForEvent('download')
  if (name === '下載 .goref') await p.keyboard.press('Control+s')
  else await click(name)
  return readFile(await (await file).path())
}
function unpack(bytes) {
  const n = Number(bytes.readBigUInt64LE(bytes.length - 8))
  const i = JSON.parse(bytes.subarray(-8 - n, -8))
  const offset = bytes.length - 8 - n
  const size = bytes.readUInt32LE(offset - 12)
  return {
    board: JSON.parse(i.board),
    assets: i.assets,
    thumb: bytes.subarray(offset - 12 - size, offset - 12),
  }
}
function linked(items) {
  const assets = { source: { name: 'image.png', size: 250, path: 'C:\\private\\image.png', offset: 0 } }
  const board = JSON.stringify({ name: '測試連結', items })
  const index = Buffer.from(JSON.stringify({ assets, mode: 'reference', board }))
  const length = Buffer.alloc(8)
  length.writeBigUInt64LE(BigInt(index.length))
  return Buffer.concat([Buffer.from('GOREF01\n'), index, length])
}
const asset = { id: 'source' }
const cropped = {
  kind: 'image',
  name: 'Photo',
  id: 'photo',
  asset,
  added: 1,
  x: 0,
  y: 0,
  w: 100,
  h: 100,
  crop: { x: 0, y: 0, w: 0.5, h: 1 },
}
const image = await sharp({ create: { width: 200, height: 100, channels: 3, background: '#00ff00' } })
  .composite([
    { input: { create: { width: 100, height: 100, channels: 3, background: '#ff0000' } }, left: 100, top: 0 },
  ])
  .png()
  .toBuffer()
async function open(items) {
  await p
    .locator('input[accept=".goref"]')
    .setInputFiles({ name: 'linked.goref', mimeType: 'application/octet-stream', buffer: linked(items) })
  await p.locator('.locator').waitFor()
  await p.locator('.locator input').setInputFiles({ name: 'image.png', mimeType: 'image/png', buffer: image })
  await p.locator('dialog').waitFor({ state: 'hidden' })
  await wait()
}
try {
  ctx.setDefaultTimeout(8000)
  if (process.env.WEB_LOCAL) await localBuild(p)
  // These cases inspect selection immediately after placing text and enter a Box as a page.
  await p.addInitScript(() => {
    if (window === window.top && !localStorage.getItem('goref-preferences'))
      localStorage.setItem('goref-preferences', JSON.stringify({ language: 'zh-TW', continuousTools: false, boxOpen: 'page' }))
  })
  await returningVisit(p, url)
  await openExample(p)
  await p.waitForSelector('.image')
  await wait()
  await p.locator('#menu1').click()
  await shot('menu')
  await p.getByRole('menuitem', { name: '新增連結' }).click()
  await p.getByLabel('網址', { exact: true }).fill('https://youtu.be/123456789AB')
  await click('新增連結')
  await wait()
  assert.equal(requests, 0)
  await p.locator('.node.selected').click({ button: 'right', position: { x: 45, y: 25 } })
  await p.getByRole('menuitem', { name: '線上預覽' }).click()
  await p.frameLocator('iframe').getByText('test player').waitFor()
  await click('關閉')
  assert.equal(requests, 1)
  await p.keyboard.press('t')
  await p.touchscreen.tap(180, 190)
  const field = p.getByLabel('文字內容')
  await field.fill('Ocean blue')
  await field.press('Home')
  for (let n = 0; n < 5; n++) await field.press('Shift+ArrowRight')
  await p.locator('.quick .fontChoice .choice').click()
  await p.locator('[data-font=Caveat]').click()
  await shot('format')
  await field.press('Control+Enter')
  await p.waitForSelector('.node.text.selected')
  assert.equal(await p.locator('.node.text.selected .words span').count(), 2)
  await p.locator('.node.text.selected').click({ button: 'right' })
  await p.getByRole('menuitem', { name: '素材屬性' }).click()
  await p.getByLabel('標籤', { exact: true }).fill('冷色，海岸')
  await click('套用')
  await p.keyboard.press('Control+l')
  await shot('layers')
  await p.getByLabel('搜尋素材').fill('冷色')
  await p.locator('.libFoot button').first().click()
  assert.equal(await p.locator('.node.text.selected').count(), 1)
  await p.keyboard.press('Control+l')
  await p.keyboard.press('Control+r')
  assert(await p.locator('.rail button[title^=畫筆]').isDisabled())
  await p.keyboard.press('Delete')
  await p.keyboard.press('0')
  await p.waitForFunction(() => document.querySelectorAll('.node.text').length === 2)
  assert.equal(await p.locator('.node.text').count(), 2)
  await p.keyboard.press('Control+r')
  await p.keyboard.press('Control+,')
  await click('外觀主題')
  await click('淺色')
  await click('畫布與網格')
  await click('方格')
  await shot('theme')
  await p.locator('dialog>.title button').click()
  await wait()
  const data = unpack(await download('下載 .goref'))
  assert.equal(data.board.canvas.grid, 'lines')
  assert.equal(data.board.items.find((a) => a.tags?.includes('冷色')).runs.length, 2)
  console.log('Opt-in URL preview, range formatting, tags, read-only mode, project grid passed.')
  await open([
    cropped,
    { id: 'folder', kind: 'box', name: 'F', x: 144, y: 0, w: 42, h: 48, added: 2 },
    { ...cropped, id: 'inner', parent: 'folder' },
  ])
  const regular = unpack(await download('下載 .goref'))
  assert.equal(Object.keys(regular.assets).length, 1)
  assert.equal(regular.board.items[0].asset.id, regular.board.items[2].asset.id)
  await open([cropped])
  await p.waitForFunction(() => document.querySelector('.image img')?.naturalWidth === 200)
  await menu('匯出與分享')
  await shot('exports')
  const shared = unpack(await download('匯出分享副本 .goref'))
  assert(!shared.board.items[0].crop)
  assert.equal(shared.board.items[0].naturalW, 100)
  const { channels } = await sharp(shared.thumb).metadata()
  const colors = await sharp(shared.thumb).raw().toBuffer()
  for (let i = 0; i < colors.length; i += channels)
    assert(colors[i] < 180 || colors[i + 1] > 100, 'thumbnail exposed red pixels')
  await p.locator('.image').click()
  await menu('匯出與分享')
  const png = await download('下載選取範圍 PNG')
  assert.equal((await sharp(png).metadata()).width, 2048)
  await p.locator('.cropWindow').waitFor()
  console.log('Linked placeholders, nested references, redacted thumbnail, reversible crop, PNG passed.')
  await p.keyboard.press('Control+c')
  await wait()
  const q = await ctx.newPage()
  await q.goto(url)
  await q.waitForSelector('.image')
  await q.locator('.plusTab').click()
  await q.waitForSelector('.empty')
  await q.locator('#menu2').click()
  await q.getByRole('menuitem', { name: /^貼上物件/ }).click()
  await q.waitForFunction(() => document.querySelector('.image img')?.naturalWidth === 100)
  await wait(q)
  await q.setViewportSize({ width: 1250, height: 760 })
  await q.getByRole('tab', { name: '測試連結' }).first().click()
  await q.waitForSelector('.image')
  await wait(q)
  await q.getByRole('tab', { name: /未命名/ }).click()
  await wait(q)
  await q.locator('#menu2').click()
  const undo = q.getByRole('menuitem', { name: /^復原/ })
  assert(await undo.isEnabled())
  await undo.click()
  await q.waitForSelector('.empty')
  await q.keyboard.press('a')
  await q.mouse.move(250, 210)
  await q.mouse.down()
  await q.mouse.move(340, 300, { steps: 4 })
  await q.mouse.up()
  await q.keyboard.press('v')
  const arrow = q.locator('.shape').first()
  await arrow.click()
  const end = q.locator('.shapeHandle').last()
  const knob = await end.boundingBox()
  const before = await arrow.boundingBox()
  const moveEnd = async (cancel) => {
    await q.mouse.move(knob.x + knob.width / 2, knob.y + knob.height / 2)
    await q.mouse.down()
    await q.mouse.move(knob.x + 110, knob.y + 28, { steps: 4 })
    if (cancel) await q.keyboard.press('Escape')
    await q.mouse.up()
    await wait(q)
  }
  await moveEnd(true)
  assert.equal((await arrow.boundingBox()).width, before.width)
  await moveEnd(false)
  assert((await arrow.boundingBox()).width > before.width + 60)
  await arrow.click({ button: 'right' })
  await q.getByRole('menuitem', { name: '素材屬性' }).click()
  await click('虛線', q)
  await click('套用', q)
  await q.locator('.shape path[stroke-dasharray]').waitFor()
  await q.keyboard.press('Control+d')
  await q.keyboard.press('Control+a')
  const corner = await q.locator('.frame .corner.c3').boundingBox()
  const orig = await arrow.boundingBox()
  await q.mouse.move(corner.x + corner.width / 2, corner.y + corner.height / 2)
  await q.mouse.down()
  await q.mouse.move(corner.x + 88, corner.y + 64, { steps: 5 })
  await q.mouse.up()
  await wait(q)
  assert((await arrow.boundingBox()).width > orig.width)
  await q.keyboard.press('b')
  await q.mouse.click(664, 349)
  await q.locator('.inlineName').fill('Container')
  await q.locator('.inlineName').press('Enter')
  await q.keyboard.press('v')
  await wait(q)
  const box = await q.locator('.box').boundingBox()
  // After adjusting the endpoint, a diagonal offset can land on empty canvas.
  const start = await arrow.locator('path').first().evaluate((path) => {
    const point = path.getPointAtLength(path.getTotalLength() * 0.12).matrixTransform(path.getScreenCTM())
    return { x: point.x, y: point.y }
  })
  await q.mouse.move(start.x, start.y)
  await q.mouse.down()
  await q.mouse.move(box.x + 35, box.y + 30, { steps: 5 })
  await q.locator('.dest').waitFor()
  await q.mouse.up()
  await wait(q)
  assert.equal(await q.locator('.shape').count(), 1)
  await q.locator('.box').click()
  await q.keyboard.press('Enter')
  await q.locator('.boxTrail').waitFor()
  assert.equal(await q.locator('.shape').count(), 1)
  await q.keyboard.press('Alt+ArrowLeft')
  await q.locator('.box').waitFor()
  console.log(
    'Shape handles, cancelling a gesture, group scaling, right-click, drop into Box and navigation passed.',
  )
  assert.deepEqual(errors, [])
  console.log('Cross-tab transfer with binary content and per-board undo passed.')
} catch (e) {
  console.error((await p.locator('body').innerText()).slice(-420), errors)
  await shot('workflow-failure')
  throw e
} finally {
  await browser.close()
}
