// A private WebKit context can store bytes in IndexedDB but reject File/Blob values.
import assert from 'node:assert/strict'
import { webkit } from 'playwright-core'
import { localBuild } from './webFixture.mjs'

const browser = await webkit.launch({ executablePath: process.env.WEBKIT })
try {
  const page = await browser.newPage({
    viewport: { width: 1024, height: 768 },
    hasTouch: true,
    isMobile: true,
  })
  await localBuild(page)
  await page.goto('http://localhost/')
  await page.waitForSelector('.stage:not([inert]) .node.model')
  assert.equal(await page.locator('.projectTab').getAttribute('aria-label'), '3D')
  await page.getByRole('button', { name: '略過' }).tap()
  await page.keyboard.press('t')
  await page.touchscreen.tap(150, 220)
  await page.getByLabel('文字內容').fill('保留這次修改')
  await page.keyboard.press('Enter')
  const saved = page.locator('main[data-document=draft][data-draft=saved]')
  await saved.waitFor()
  await page.waitForFunction(() => location.hash.includes('board='))
  // Existing work takes priority even if the web preferences are gone.
  await page.evaluate(() => localStorage.removeItem('goref-preferences'))
  await page.goto('about:blank')
  await page.goto('http://localhost/')
  await saved.waitFor()
  await page.getByText('保留這次修改', { exact: true }).waitFor()
  await page.waitForFunction(() => {
    const images = [...document.querySelectorAll('.node.model img')]
    return images.length === 3 && images.every((image) => image.naturalWidth > 0)
  })
  console.log('PASS WebKit restored edited text and three rendered camera views from the draft')
} finally {
  await browser.close()
}
