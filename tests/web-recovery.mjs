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
  await page.keyboard.press('Control+Enter')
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

  // WebKit can paint positioned HTML inside a foreignObject at the SVG
  // origin. Check actual hit targets as well as label bounds after zooming.
  await page.locator('.plusTab').tap()
  await page.locator('.empty').waitFor()
  await page.locator('#menu1').tap()
  const other = page.getByRole('menuitem', { name: '其他工具' })
  if (await other.count()) await other.tap()
  await page.getByRole('menuitem', { name: '新增心智圖' }).tap()
  await page.touchscreen.tap(512, 380)
  await page.locator('.topicEditor [data-add]').tap()
  const field = page.locator('.topicEditor input')
  await field.fill('海上岩柱')
  await page.keyboard.press('Enter')
  await page.getByRole('button', { name: '完成', exact: true }).tap()
  await page.keyboard.press('v')
  await page.locator('.node.mindmap').click({ position: { x: 45, y: 30 } })
  await page.keyboard.press('f')
  const topic = page.locator('.node.mindmap').getByText('海上岩柱')
  await topic.tap()
  await page.locator('[data-topic="2"].current').waitFor()
  assert.ok(
    await page.locator('.node.mindmap [data-topic]').evaluateAll((groups) =>
      groups.every((g) => {
        const rect = g.querySelector('rect').getBoundingClientRect()
        const label = g.querySelector('foreignObject div').getBoundingClientRect()
        return (
          Math.abs(rect.x + rect.width / 2 - label.x - label.width / 2) < 2 &&
          Math.abs(rect.y + rect.height / 2 - label.y - label.height / 2) < 2
        )
      }),
    ),
  )
  console.log('PASS WebKit mind map text stays centered and selectable after zooming')
} finally {
  await browser.close()
}
