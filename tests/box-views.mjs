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
  p.setDefaultTimeout(6000)
  await p.addInitScript(() => {
    if (!localStorage.getItem('goref-preferences'))
      localStorage.setItem(
        'goref-preferences',
        JSON.stringify({
          language: 'zh-TW',
          theme: 'light',
          tabs: true,
          blank: true,
          toolbar: ['box', 'palette', 'mindmap', 'markdown', 'text', 'rectangle'],
        }),
      )
  })
  await p.route('http://localhost/**', (route) => {
    const path = new URL(route.request().url()).pathname
    return route.fulfill({ path: (web ? 'web/dist' : 'dist') + (path === '/' ? '/index.html' : path) })
  })
  const key = (k) => p.keyboard.press(k)
  const loc = (s) => p.locator(s)
  const click = (el) => (web ? el.tap() : el.click())
  const use = (name) => click(p.getByRole('button', { name, exact: true }).first())
  const box = loc('.node.box[aria-label="North"]')
  const tab = (name) => loc('.boxTabs').getByRole('tab', { name, exact: true })
  const shot = (name) =>
    process.env.SHOTS && p.screenshot({ path: process.env.SHOTS + '/box-' + name + '-' + web + '.png' })
  const double = async (target) => {
    if (web) {
      await target.tap()
      await target.tap()
    } else await target.dblclick()
  }
  const context = async (target) => {
    if (!web) return target.click({ button: 'right' })
    const r = await target.boundingBox()
    const cdp = await p.context().newCDPSession(p)
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x: r.x + r.width / 2, y: r.y + r.height / 2 }],
    })
    await p.waitForTimeout(560)
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await cdp.detach()
  }
  const options = p.getByRole('group', { name: '雙擊 Box 時' })
  const change = async (name) => {
    await key('Control+,')
    await use('操作偏好')
    await options.scrollIntoViewIfNeeded()
    await click(options.getByRole('button', { name }))
    await shot('prefs')
    await key('Escape')
  }
  const menu = (name) => p.getByRole('menuitem', { name })
  const make = async (name, x, y) => {
    await key('b')
    if (web) await p.touchscreen.tap(x, y)
    else await p.mouse.click(x, y)
    await loc('.folderFront input').fill(name)
    await key('Enter')
  }
  const up = () => click(loc('.boxTrail button').first())
  try {
    await p.goto('http://localhost/')
    await loc('.empty').waitFor()
    for (const tool of ['新增色票', '新增 Markdown', '新增心智圖', 'b', 'r', 't']) {
      if (tool.length === 1) await key(tool)
      else await use(tool)
      await p.mouse.click(350, 300, { button: 'right' })
      await loc('.board.tool-select').waitFor()
      assert.equal(await loc('.node,[role=menu],.placePreview').count(), 0)
    }
    if (web) {
      await use('新增心智圖')
      await context(loc('.board'))
      await loc('.board.tool-select').waitFor()
      assert.equal(await loc('.node,[role=menu]').count(), 0)
    }
    console.log('PASS cancel', web)
    await make('North', 380, 295)
    await make('South', 780, 320)
    const before = await box.boundingBox()
    await double(box)
    await loc('.boxTrail').waitFor()
    await use('新增色票')
    await p.mouse.click(425, 325)
    await make('Coast', 635, 530)
    await up()
    assert.deepEqual(await box.boundingBox(), before)
    await context(box)
    for (const name of ['進入 Box', '在獨立分頁開啟', '向下展開']) await menu(name).waitFor()
    await shot('menu')
    await click(menu('在獨立分頁開啟'))
    await tab('North').waitFor()
    await loc('.node.palette').waitFor()
    await shot('tab')
    assert.equal(await loc('.boxTrail').count(), 0)
    if (web) {
      await click(loc('.plusTab'))
      await loc('.empty').waitFor()
      assert.equal(await loc('.boxTabs').count(), 0)
      await click(loc('.projectTab').first())
      await loc('.node.palette').waitFor()
      assert.equal(await tab('North').getAttribute('aria-selected'), 'true')
    }
    await make('Tide', 690, 225)
    const tide = loc('.node.box[aria-label="Tide"]')
    await tide.waitFor()
    await click(tab('主畫布'))
    assert.deepEqual(await box.boundingBox(), before)
    await context(box)
    await click(menu('向下展開'))
    await loc('.boxGrid').waitFor()
    assert.equal(await loc('.boxGrid button').count(), 3)
    await shot('preview')
    await click(loc('.boxGrid button').filter({ hasText: 'Tide' }))
    await loc('.node.box.selected[aria-label="Tide"]').waitFor()
    await key('Control+z')
    await tide.waitFor({ state: 'detached' })
    await up()
    await click(tab('North'))
    assert.equal(await tide.count(), 0)
    await key('Control+y')
    await tide.waitFor()
    await click(tab('主畫布'))
    await change('獨立分頁')
    assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem('goref-preferences')).boxOpen), 'tab')
    await double(box)
    await tide.waitFor()
    assert.equal(await loc('.boxTabs [role=tab]').count(), 2)
    await double(tide)
    await tab('Tide').waitFor()
    assert.equal(await loc('.boxTabs [role=tab]').count(), 3)
    await key('Control+w')
    await tide.waitFor()
    await click(loc('.boxTabs .closeButton'))
    await box.waitFor()
    assert.equal(await loc('.boxTabs').count(), 0)
    await change('向下展開')
    await double(box)
    await loc('.boxGrid').waitFor()
    await double(box)
    assert.equal(await loc('.boxGrid').count(), 0)
    await double(box)
    await use('收合預覽')
    assert.deepEqual(await box.boundingBox(), before)
    await double(loc('.node.box[aria-label="South"]'))
    await loc('.boxExpansion').getByText('這個 Box 是空的').waitFor()
    await key('Escape')
    await context(box)
    await click(menu('在獨立分頁開啟'))
    await click(tab('主畫布'))
    await box.click()
    await key('Delete')
    await loc('.boxTabs').waitFor({ state: 'detached' })
    await key('Control+z')
    await box.waitFor()
    assert.deepEqual(errors, [])
    console.log(
      'PASS',
      web ? 'tablet' : 'desktop',
      'Box page, tab, preview, menu, settings, undo and deletion',
    )
  } catch (e) {
    console.log(errors, (await loc('body').innerText()).slice(0, 500))
    await shot('error')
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
