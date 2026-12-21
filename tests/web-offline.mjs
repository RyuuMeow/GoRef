import { returningVisit, openExample } from './webFixture.mjs'
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
const b = await chromium.launch(
  process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : { channel: 'msedge' },
)
const context = await b.newContext({ viewport: { width: 383, height: 640 }, hasTouch: true, isMobile: true })
const p = await context.newPage()
p.setDefaultTimeout(7000)
const action = (name, page = p) => page.getByRole('button', { name, exact: true }).click()
const issues = []
context.on('page', (page) => page.on('pageerror', (err) => issues.push(err.message)))
p.on('pageerror', (err) => issues.push(err.message))
try {
  await returningVisit(p, process.env.WEB_URL || 'http://localhost:4173/')
  await p.locator('.openBoard').waitFor()
  await p.setViewportSize({ width: 1024, height: 768 })
  await openExample(p)
  for (const [width, height] of [
    [844, 390],
    [768, 1024],
    [383, 640],
  ]) {
    await p.setViewportSize({ width, height })
    await p.waitForFunction(() => {
      const r = document.querySelector('.board').getBoundingClientRect()
      return [...document.querySelectorAll('.node')].every((el) => {
        const b = el.getBoundingClientRect()
        return b.x >= r.x && b.y >= r.y && b.right <= r.right && b.bottom <= r.bottom
      })
    })
  }
  await p.setViewportSize({ width: 1024, height: 768 })
  await p
    .locator('.rail .snapToggle[aria-pressed=false]')
    .click({ timeout: 300 })
    .catch(() => {})
  assert.equal(await p.locator('.rail .snapToggle').getAttribute('aria-pressed'), 'true')
  await p.keyboard.press('Control+,')
  await action('啟用離線使用')
  await p.getByRole('button', { name: '關閉離線使用' }).waitFor()
  await p.waitForFunction(() => !!navigator.serviceWorker.controller)
  await action('關閉')
  await p.locator('.image').first().click()
  await p.keyboard.press('Control+c')
  await p.locator('.tabStrip button').last().click()
  await p.waitForSelector('.empty')
  await p.locator('#menu2').click()
  await p.getByRole('menuitem', { name: /^貼上物件/ }).click()
  await p.locator('.image').waitFor()
  await p.waitForFunction(
    () => document.querySelector('main[data-draft=saved]') && location.hash.includes('board='),
  )
  await context.setOffline(true)
  await p.reload()
  await p.waitForFunction(() => document.querySelector('.image img')?.naturalWidth > 0)
  assert.equal(await p.locator('.image').count(), 1)
  await p.locator('#menu0').click()
  await p.getByRole('menuitem', { name: '本機專案' }).click()
  const tab = context.waitForEvent('page')
  await p.locator('button[aria-label^=在新分頁開啟]').first().click()
  const q = await tab
  await q.setViewportSize({ width: 1024, height: 768 })
  await q.locator('.rail').waitFor()
  q.setDefaultTimeout(7000)
  await q.waitForSelector('.image')
  await action('關閉')
  await p.locator('.image').click()
  await p.keyboard.press('Control+d')
  await p.waitForFunction(
    () =>
      document.querySelector('main[data-draft=saved]') && document.querySelectorAll('.image').length === 2,
  )
  await q.locator('.image').click()
  await q.keyboard.press('Delete')
  await q.waitForSelector('main[data-draft=error]')
  await p.reload()
  await p.waitForFunction(() => document.querySelectorAll('.image').length === 2)
  await q.close()
  await p.locator('#menu0').click()
  await p.getByRole('menuitem', { name: '範例', exact: true }).click()
  await p.getByRole('menuitem', { name: 'Basic', exact: true }).click()
  await p.waitForSelector('.video')
  await p.locator('.startPlay').click()
  await p.waitForFunction(() => document.querySelector('video').currentTime > 0)
  await context.setOffline(false)
  await p.keyboard.press('Control+,')
  await action('關閉離線使用')
  await p.getByRole('button', { name: '啟用離線使用' }).waitFor()
  assert.deepEqual(issues, [])
  console.log(
    'Rotation, offline reload, cross-board paste, concurrent draft protection and offline sample passed.',
  )
} catch (e) {
  console.log((await p.locator('body').innerText()).slice(-450))
  throw e
} finally {
  await b.close()
}
