import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'

const browser = await chromium.launch(
  process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : { channel: 'msedge' },
)
async function verify(web) {
  const p = await browser.newPage({
    viewport: { width: 1060, height: 768 },
    isMobile: web,
    hasTouch: web,
    locale: 'zh-TW',
  })
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.setDefaultTimeout(9000)
  await p.addInitScript(() => {
    if (!localStorage.getItem('goref-preferences'))
      localStorage.setItem(
        'goref-preferences',
        JSON.stringify({ language: 'zh-TW', tabs: true, blank: true }),
      )
  })
  await p.route('http://localhost/**', (route) => {
    const path = new URL(route.request().url()).pathname
    return route.fulfill({ path: (web ? 'web/dist' : 'dist') + (path === '/' ? '/index.html' : path) })
  })
  const key = (k) => p.keyboard.press(k)
  const loc = (s) => p.locator(s)
  const option = p.getByRole('switch', { name: '鎖定編輯時，用選取工具平移畫布' })
  const mouseDrag = async (x, y, dx, dy) => {
    await p.mouse.move(x, y)
    await p.mouse.down()
    await p.mouse.move(x + dx, y + dy, { steps: 5 })
    await p.mouse.up()
  }
  const palette = loc('.node.palette')
  const box = loc('.node.box')
  const positions = () => Promise.all([palette.boundingBox(), box.boundingBox()])
  const expectPan = async (before, dx, dy) => {
    const after = await positions()
    for (const [i, r] of after.entries()) {
      assert.ok(
        Math.abs(r.x - before[i].x - dx) < 1 && Math.abs(r.y - before[i].y - dy) < 1,
        JSON.stringify({ before, after, dx, dy }),
      )
    }
    assert.equal(await loc('.marquee').count(), 0)
  }
  const settings = async () => {
    await key('Control+,')
    await p.getByRole('button', { name: '操作偏好' }).click()
    await option.scrollIntoViewIfNeeded()
  }
  try {
    await p.goto('http://localhost/')
    await loc('.empty').waitFor()
    assert.equal(await loc('.editLock').getAttribute('aria-pressed'), 'false')
    await loc('.editLock').click()
    await settings()
    const modes = p.getByRole('group', { name: '雙擊 Box 時' })
    const expand = modes.getByRole('button', { name: '向下展開' })
    assert.equal(await expand.getAttribute('aria-pressed'), 'true')
    assert.equal(await option.getAttribute('aria-checked'), 'true')
    if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/pan-option-' + web + '.png' })
    await option.click()
    await modes.getByRole('button', { name: '切頁' }).click()
    await key('Escape')
    await p.reload()
    await loc('.rail').waitFor()
    assert.equal(await loc('.editLock').getAttribute('aria-pressed'), 'true')
    await settings()
    assert.equal(await option.getAttribute('aria-checked'), 'false')
    assert.equal(await expand.getAttribute('aria-pressed'), 'false')
    await loc('.prefsTitle button').click()
    assert.equal(await option.getAttribute('aria-checked'), 'true')
    assert.equal(await expand.getAttribute('aria-pressed'), 'true')
    await key('Escape')
    await loc('.editLock').click()
    await p.getByLabel('新增色票', { exact: true }).first().click()
    await p.mouse.click(275, 365)
    await key('b')
    await p.mouse.click(730, 365)
    await loc('.folderFront input').waitFor()
    await key('Enter')
    await loc('.editLock').click()
    await palette.click()
    await loc('.node.palette.selected').waitFor()
    const initial = await positions()
    await mouseDrag(730, 365, 60, 32)
    await expectPan(initial, 60, 32)
    assert.equal(await loc('.node.palette.selected').count(), 1)
    await mouseDrag(525, 590, -75, -28)
    await expectPan(initial, -15, 4)
    assert.equal(await loc('.node.palette.selected').count(), 1)
    await p.mouse.click(525, 590)
    assert.equal(await loc('.node.selected').count(), 0)
    await box.click()
    await loc('.node.box.selected').waitFor()
    if (web) {
      const cdp = await p.context().newCDPSession(p)
      const touch = (type, ...touchPoints) =>
        cdp.send('Input.dispatchTouchEvent', { type: 'touch' + type, touchPoints })
      await p.touchscreen.tap(260, 369)
      await loc('.node.palette.selected').waitFor()
      await touch('Start', { x: 260, y: 369 })
      await touch('Move', { x: 321, y: 399 })
      await touch('End')
      await expectPan(initial, 46, 34)
      await cdp.detach()
    }
    await key('0')
    await loc('.editLock').click()
    const before = await positions()
    await mouseDrag(before[0].x + 45, before[0].y + 12, 40, 10)
    const moved = await positions()
    assert.ok(Math.abs(moved[0].x - before[0].x - 40) < 1)
    assert.deepEqual(moved[1], before[1])
    await Promise.all([p.waitForEvent('download'), key('Control+s')])
    await loc('.editLock').click()
    await box.dblclick()
    await loc('.inlineBox').waitFor()
    assert.equal(await box.getAttribute('aria-expanded'), 'true')
    const tabs = loc('.projectTab')
    const switchTo = (tab) => (web ? tab.tap() : tab.click())
    const expectOpen = async (open) => {
      await box.waitFor()
      assert.equal(await box.getAttribute('aria-expanded'), String(open))
      assert.equal(await loc('.inlineBox').count(), Number(open))
    }
    await switchTo(loc('.plusTab'))
    await box.waitFor({ state: 'detached' })
    await switchTo(tabs.first())
    await expectOpen(true)
    assert.equal(await tabs.first().locator('b').count(), 0)
    // Unlocking restores the document. An editable expansion survives tab changes too.
    await loc('.editLock').click()
    await expectOpen(false)
    await box.dblclick()
    await expectOpen(true)
    await key('Control+2')
    await box.waitFor({ state: 'detached' })
    await key('Control+1')
    await expectOpen(true)
    // A temporary collapse must survive a switch, even when no Boxes are left open.
    await loc('.editLock').click()
    await box.dblclick()
    await expectOpen(false)
    await switchTo(tabs.last())
    await box.waitFor({ state: 'detached' })
    await switchTo(tabs.first())
    await expectOpen(false)
    // Unlocking in a different project ends the temporary view for all tabs.
    await switchTo(tabs.last())
    await box.waitFor({ state: 'detached' })
    await loc('.editLock').click()
    await loc('.editLock').click()
    await switchTo(tabs.first())
    await expectOpen(true)
    await loc('.editLock').click()
    await key('Control+z')
    await expectOpen(false)
    assert.deepEqual(errors, [])
    console.log(
      'PASS',
      web ? 'Web' : 'Desktop',
      'lock preference, panning, selection, Box expansion across tabs, unlock and undo',
    )
  } catch (e) {
    if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/pan-error.png' })
    throw e
  } finally {
    await p.close()
  }
}
try {
  await verify(false)
  await verify(true)
} finally {
  await browser.close()
}
