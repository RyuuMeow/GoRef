import { returningVisit, localBuild, openExample } from './webFixture.mjs'
// Verify the shared desktop chrome, phone project picker and return to editing.
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
const b = await chromium.launch(
  process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : { channel: 'msedge' },
)
const url = process.env.WEB_URL || 'http://localhost:4173/'
const errors = []
try {
  let project
  for (const [name, width, height, hasTouch] of [
    ['desktop', 1320, 850, false],
    ['pad', 1024, 768, true],
    ['portrait', 820, 1180, true],
    ['compact', 600, 520, true],
    ['phone', 390, 844, true],
  ]) {
    const p = await b.newPage({ viewport: { width, height }, hasTouch, isMobile: hasTouch })
    p.setDefaultTimeout(10000)
    p.on('pageerror', (e) => errors.push(e.stack))
    if (process.env.WEB_LOCAL) await localBuild(p)
    await p.goto(url)
    await returningVisit(p)
    await p.waitForSelector('.stage:not([inert])')
    assert.equal(await p.locator('.node').count(), 0)
    if (name !== 'phone') await openExample(p)
    else await p.locator('.openBoard').waitFor()
    await p.waitForFunction(() => [...document.images].every((i) => i.naturalWidth))
    const shot = async (s) => {
      if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/' + s + '.png' })
    }
    await p.waitForTimeout(100)
    await shot('goref-' + name)
    const count = await p.locator('.node').count()
    assert.equal(count, name === 'phone' ? 0 : 9)
    if (name !== 'phone') {
      assert.deepEqual(await p.locator('.menuTrigger').allInnerTexts(), [
        '檔案',
        '插入',
        '編輯',
        '選取',
        '排列',
        '檢視',
      ])
      assert.equal(await p.locator('.rail button').count(), 13)
      assert.equal(await p.getByRole('tab').count(), 1)
      assert.ok(
        await p.locator('.rail').evaluate((el) => el.scrollHeight <= el.clientHeight + 1),
        name + ' rail fits',
      )
      await p.locator('#menu0').click()
      assert.equal(await p.getByRole('menuitem', { name: /獨立視窗|分離|新視窗/ }).count(), 0)
      await p.keyboard.press('Escape')
      await p.locator('.node.image').first().click()
      assert.equal(await p.getByRole('button', { name: /加選|調整邊緣|裁切範圍/ }).count(), 0)
      if (name === 'desktop') {
        await p.keyboard.press('Control+d')
        const download = p.waitForEvent('download')
        await p.keyboard.press('Control+s')
        project = await readFile(await (await download).path())
      }
      if (name === 'pad') {
        await shot('goref-quickbar')
        await p.keyboard.press('Control+,')
        await p.getByRole('button', { name: '操作偏好' }).click()
        await p.getByLabel('長按時間').scrollIntoViewIfNeeded()
        await shot('goref-preferences')
      }
    } else {
      await p.locator('.openBoard').tap()
      const picker = p.waitForEvent('filechooser')
      await p.getByRole('button', { name: '開啟 .goref' }).tap()
      await (
        await picker
      ).setFiles({ name: 'board.goref', mimeType: 'application/octet-stream', buffer: project })
      await p.waitForFunction(() => document.querySelectorAll('.node').length === 10)
      await p.keyboard.press('Control+a')
      await p.keyboard.press('Delete')
      await p.keyboard.press('Control+r')
      assert.equal(await p.locator('header,.rail,.node.selected,.frame,.quick').count(), 0)
      assert.equal(await p.locator('.node').count(), 10)
      assert.equal(await p.locator('main').getAttribute('data-draft'), 'clean')
      await p.setViewportSize({ width: 800, height: 1040 })
      await p.locator('.rail').waitFor()
      await p.keyboard.press('Control+a')
      assert.equal(await p.locator('.node.selected').count(), 10)
    }
    await p.close()
  }
  assert.deepEqual(errors, [])
  console.log('Desktop/tablet parity, small-screen project opening, read-only controls and resize passed.')
} finally {
  await b.close()
}
