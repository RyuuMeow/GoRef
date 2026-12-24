import { localBuild, returningVisit } from './webFixture.mjs'
import { psd, clip, kra, blend } from './fileFixtures.mjs'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { zstdCompressSync } from 'node:zlib'
import sharp from 'sharp'

const browser = await chromium.launch(
  process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : { channel: 'msedge' },
)
const page = await browser.newPage({ viewport: { width: 1400, height: 900 } })
page.setDefaultTimeout(13000)
const errors = []
page.on('pageerror', (e) => errors.push(e.stack))
const file = (name, buffer) => ({ name, mimeType: 'application/octet-stream', buffer })
const tiles = page.locator('.node.file')
const shot = async (name) => {
  if (process.env.SHOTS)
    await page.screenshot({ path: process.env.SHOTS + '/GoRef-File-Objects-' + name + '.png' })
}
const download = async (action) => {
  const [d] = await Promise.all([page.waitForEvent('download'), action()])
  return readFile(await d.path())
}
function index(buffer) {
  const n = Number(buffer.readBigUInt64LE(buffer.length - 8))
  return JSON.parse(buffer.subarray(-8 - n, -8))
}
const loaded = async () => {
  await page.waitForFunction(() => document.querySelectorAll('.node.file .fileTile img').length === 5)
  await page.evaluate(() =>
    Promise.all([...document.querySelectorAll('.node.file img')].map((img) => img.decode())),
  )
  assert.deepEqual((await tiles.locator('.fileBadge').allTextContents()).sort(), [
    'AI',
    'AI',
    'BLEND',
    'CLIP',
    'KRA',
    'PSD',
  ])
}
try {
  const art = (name) => sharp('tests/media/' + name + '.webp').resize(384, 288)
  const print = await browser.newPage()
  await print.setContent(
    '<style>@page{size:384px 288px;margin:0}body{margin:0}</style><img src="data:image/png;base64,' +
      (await art('tower').png().toBuffer()).toString('base64') +
      '"/>',
  )
  const pdf = await print.pdf({ preferCSSPageSize: true })
  await print.close()
  const list = [
    file('海岸觀測站.psd', psd(await art('station').jpeg().toBuffer())),
    file('雨衣.clip', clip(await art('coat').png().toBuffer())),
    file('海霧.kra', kra(await art('fog').png().toBuffer())),
    file(
      '海岸建築.blend',
      zstdCompressSync(blend(384, 288, await art('structure').ensureAlpha().flip().raw().toBuffer())),
    ),
    file('燈塔.ai', pdf),
    file('海報草稿.ai', Buffer.from('%!PS-Adobe-3.0')),
  ]
  await localBuild(page)
  await returningVisit(page, 'http://localhost/')
  await page.locator('.empty').waitFor()
  await page.locator('input[accept*=".psd"]').setInputFiles(list)
  await loaded()
  await tiles.locator('.filePlaceholder strong').getByText('海報草稿.ai').waitFor()
  await page.keyboard.press('Escape')
  await page.keyboard.press('0')
  await page.waitForTimeout(350)
  await shot('Canvas')
  const psdTile = tiles.filter({ hasText: 'PSD' })
  const original = await download(() => psdTile.dblclick())
  assert.ok(original.equals(list[0].buffer))
  const buffer = await download(() => page.keyboard.press('Control+s'))
  const { assets, board } = index(buffer)
  assert.equal(JSON.parse(board).items.filter((a) => a.kind === 'file').length, 6)
  for (const { name, buffer: source } of list) {
    const { offset, size } = Object.values(assets).find((a) => a.name === name)
    assert.ok(buffer.subarray(offset, offset + size).equals(source), name)
  }
  await page.keyboard.press('Control+t')
  await page.locator('.empty').waitFor()
  await page.locator('input[accept=".goref"]').setInputFiles(file('原稿.goref', buffer))
  await loaded()
  const badge = psdTile.locator('.fileBadge svg')
  const fill = () => badge.evaluate((e) => getComputedStyle(e).fill)
  const before = await fill()
  await page.evaluate(() => {
    document.documentElement.dataset.theme = 'dark'
    document.documentElement.style.setProperty('--mint', '#89ebc7')
  })
  assert.notEqual(await fill(), before)
  assert.match(
    await psdTile.locator('.fileTile').evaluate((e) => getComputedStyle(e, '::after').boxShadow),
    /137, 235, 199/,
  )
  await shot('Canvas-Dark')
  await psdTile.click({ button: 'right' })
  const again = await download(() => page.getByRole('menuitem', { name: '下載原檔' }).click())
  assert.ok(again.equals(list[0].buffer))
  await page.locator('#menu0').click()
  await page.getByRole('menuitem', { name: '匯出與分享' }).click()
  const legacy = await download(() => page.getByRole('button', { name: /匯出舊版相容副本/ }).click())
  const old = index(legacy)
  assert.ok(JSON.parse(old.board).items.every((a) => a.kind === 'image'))
  assert.equal(Object.values(old.assets).filter((a) => a.name.endsWith('.png')).length, 6)
  assert.deepEqual(errors, [])
  console.log('Web file objects: five previews, fallback, themes, download, save and reopen passed')
} catch (e) {
  console.log(errors, (await page.locator('body').innerText()).slice(-500))
  await shot('Failure')
  throw e
} finally {
  await browser.close()
}
