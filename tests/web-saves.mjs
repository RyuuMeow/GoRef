import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { localBuild } from './webFixture.mjs'

const browser = await chromium.launch(
  process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : { channel: 'msedge' },
)
const ctx = await browser.newContext({
  viewport: { width: 1024, height: 768 },
  hasTouch: true,
  isMobile: true,
})
ctx.setDefaultTimeout(7000)
const page = await ctx.newPage()
const errors = [],
  downloads = [],
  samples = []
ctx.on('weberror', (e) => errors.push(e.error().message))
page.on('download', (d) => downloads.push(d.suggestedFilename()))
page.on('request', (r) => {
  if (/\.(webp|mp4|goref)$/.test(r.url())) samples.push(r.url())
})
const shot = async (name) => {
  if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + '/goref-' + name + '.png' })
}
const stored = async (kind) => {
  await page.waitForSelector('main[data-document=' + kind + '][data-draft=saved] .stage:not([inert])')
  await page.waitForFunction(() => location.hash.includes('board='))
}
const star = () => page.locator('.projectTab[aria-selected=true] b').count()
const note = async (text) => {
  await page.keyboard.press('t')
  await page.touchscreen.tap(130, 200)
  const input = page.getByLabel('文字內容')
  await input.fill(text)
}
async function save() {
  const download = page.waitForEvent('download')
  await page.keyboard.press('Control+s')
  const buffer = await readFile(await (await download).path())
  await stored('project')
  assert.equal(await star(), 0)
  return buffer
}
async function list() {
  await page.locator('#menu0').tap()
  await page.getByRole('menuitem', { name: '本機專案' }).tap()
  await page.locator('.file small').first().waitFor()
  return page.locator('.file small').allTextContents()
}
const count = async (n) => page.waitForFunction((n) => document.querySelectorAll('.node').length === n, n)
try {
  await localBuild(page)
  await page.goto('http://localhost/')
  await page.waitForSelector('.stage:not([inert]) .node.model', { timeout: 30000 })
  assert.equal(await page.locator('.node.model').count(), 3)
  assert.equal(await page.locator('html').getAttribute('data-theme'), 'light')
  assert.equal(await page.locator('html').evaluate((e) => e.style.getPropertyValue('--mint')), '#005bba')
  assert.equal(await page.locator('.projectTab').count(), 1)
  assert.equal(await page.locator('.projectTab').getAttribute('aria-label'), '3D')
  assert.equal(await page.locator('main').getAttribute('data-draft'), 'clean')
  assert.equal(await star(), 0)
  assert.equal(new URL(page.url()).hash, '')
  await page.getByRole('button', { name: '略過' }).click()
  await page.locator('.plusTab').click()
  await page.locator('.empty').waitFor()
  await page.reload()
  await page.waitForSelector('.stage:not([inert]) .empty')
  assert.equal(await page.locator('.node').count(), 0)
  assert.equal(await page.locator('main').getAttribute('data-draft'), 'clean')
  assert.deepEqual(
    samples.map((url) => new URL(url).pathname),
    ['/camera.goref'],
  )
  assert.equal(new URL(page.url()).hash, '')
  await shot('blank')
  await note('還沒按 Enter')
  await stored('draft')
  assert.equal(await star(), 0)
  await page.reload()
  await stored('draft')
  await page.getByText('還沒按 Enter', { exact: true }).waitFor()
  assert.match((await list())[0], /^草稿/)
  await page.keyboard.press('Escape')
  assert.equal(downloads.length, 0)
  console.log(
    'First visit 3D, blank new tab and second visit, auto-saved text in progress and draft reload passed.',
  )
  const original = await save()
  assert.equal(downloads.length, 1)
  await note('取消這筆')
  await stored('project')
  await page.keyboard.press('Escape')
  await stored('project')
  await page.reload()
  await stored('project')
  await count(1)
  assert.equal(await star(), 0)
  await note('第二筆')
  await page.keyboard.press('Control+Enter')
  await stored('project')
  await count(2)
  assert.equal(await star(), 1)
  await page.keyboard.press('Control+z')
  await stored('project')
  assert.equal(await star(), 0)
  await page.keyboard.press('Control+y')
  await stored('project')
  assert.equal(await star(), 1)
  await page.reload()
  await stored('project')
  await count(2)
  assert.equal(await star(), 1)
  assert.equal(downloads.length, 1)
  assert.match((await list())[0], /未儲存/)
  await page.keyboard.press('Escape')
  await page.locator('.closeTab').first().click({ force: true })
  await page.locator('.empty').waitFor()
  await page.keyboard.press('Control+Shift+t')
  await count(2)
  assert.equal(await star(), 1)
  const changed = await save()
  assert.notDeepEqual(original, changed)
  await page.reload()
  await stored('project')
  assert.equal(await star(), 0)
  assert.equal(downloads.length, 2)
  console.log('Manual download, cancellation, undo/redo, recovery and reopen-closed passed.')
  await page
    .locator('input[accept=".goref"]')
    .setInputFiles({ name: '手動儲存.goref', mimeType: 'application/octet-stream', buffer: original })
  await count(1)
  await stored('project')
  assert.equal(await star(), 0)
  await page.keyboard.press('Control+a')
  await page.keyboard.press('Control+d')
  await count(2)
  await stored('project')
  const url = page.url()
  await page.reload()
  await stored('project')
  await count(2)
  assert.equal(await star(), 1)
  assert.equal(await page.getByRole('tab').count(), 2)
  const rows = await list()
  assert.equal(rows.length, 2)
  assert.equal(await page.locator('.file').filter({ hasText: '手動儲存.goref' }).count(), 1)
  assert.equal(rows.filter((t) => t.includes('未儲存')).length, 1)
  await page.keyboard.press('Escape')
  await page.locator('.plusTab').click()
  await page.locator('.empty').waitFor()
  await note('另一份草稿')
  await page.keyboard.press('Control+Enter')
  await stored('draft')
  assert.equal((await list()).length, 3)
  await shot('backups')
  await page.keyboard.press('Escape')
  const other = await ctx.newPage()
  await other.goto(url)
  await other.waitForSelector('main[data-document=project][data-draft=saved] .node')
  assert.equal(await other.locator('.projectTab b').count(), 1)
  await other.keyboard.press('Control+a')
  await other.keyboard.press('Control+d')
  await other.waitForFunction(
    () => document.querySelector('main[data-draft=saved]') && document.querySelectorAll('.node').length === 4,
  )
  await page.locator('.projectTab').nth(1).click()
  await page.keyboard.press('Control+a')
  await page.keyboard.press('Delete')
  await page.waitForSelector('main[data-draft=error]')
  await page.reload()
  await stored('project')
  await count(4)
  assert.equal(await star(), 1)
  assert.equal(downloads.length, 2)
  assert.deepEqual(errors, [])
  console.log('Imported project, separate backups for same-named files and conflicting tabs passed.')
} catch (e) {
  console.log(errors, downloads, page.url(), (await page.locator('body').innerText()).slice(-300))
  await shot('save-failure')
  throw e
} finally {
  await browser.close()
}
