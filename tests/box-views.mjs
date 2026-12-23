import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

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
          continuousTools: false,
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
  const tab = (name) => loc('.tabScroller').getByRole('tab', { name, exact: true })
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
    await make('North', 228, 183)
    await make('South', 780, 320)
    const before = await box.boundingBox()
    const panel = loc('.inlineBox')
    await double(box)
    await panel.waitFor()
    assert.equal(await loc('.boxTrail').count(), 0)
    await double(box)
    await panel.waitFor({ state: 'detached' })
    await change('切頁')
    await double(box)
    await loc('.boxTrail').waitFor()
    await use('新增色票')
    await p.mouse.click(425, 325)
    await make('Coast', 535, 430)
    await up()
    assert.deepEqual(await box.boundingBox(), before)
    await context(box)
    for (const name of ['進入 Box', '在獨立分頁開啟', '向下展開']) await menu(name).waitFor()
    await shot('menu')
    await click(menu('在獨立分頁開啟'))
    await tab('North').waitFor()
    await loc('.node.palette').waitFor()
    const main = loc('.projectTab:not([data-box-tab])').first()
    const childTabs = loc('.tabScroller [data-box-tab]')
    const palette = loc('.node.palette')
    assert.equal(await loc('.stage [role=tablist],.boxTabs,.boxExpansion').count(), 0)
    assert.equal(await main.getAttribute('data-project'), await tab('North').getAttribute('data-project'))
    assert.equal(await main.getAttribute('aria-selected'), 'false')
    await shot('tab')
    assert.equal(await loc('.boxTrail').count(), 0)
    if (web) {
      await click(loc('.plusTab'))
      await loc('.empty').waitFor()
      assert.equal(await childTabs.count(), 1)
      await click(tab('North'))
      await loc('.node.palette').waitFor()
      assert.equal(await tab('North').getAttribute('aria-selected'), 'true')
    }
    await make('Tide', 690, 225)
    const tide = loc('.node.box[aria-label="Tide"]')
    await tide.waitFor()
    const save = async () => {
      const download = p.waitForEvent('download')
      await key('Control+s')
      const data = await readFile(await (await download).path())
      const len = Number(data.readBigUInt64LE(data.length - 8))
      return JSON.parse(JSON.parse(data.subarray(-len - 8, -8)).board).items
    }
    await key('Control+1')
    await box.waitFor()
    await key('Control+2')
    await tide.waitFor()
    const saved = await save()
    const north = saved.find((a) => a.name === 'North')
    assert.equal(saved.length, 5)
    assert.ok(saved.some((a) => a.name === 'South' && !a.parent))
    assert.equal(saved.filter((a) => a.parent === north.id).length, 3)
    await click(main)
    assert.deepEqual(await box.boundingBox(), before)
    await context(box)
    await click(menu('向下展開'))
    await panel.waitFor()
    assert.equal(await loc('.node[data-parent]').count(), 3)
    assert.equal(await box.getAttribute('aria-expanded'), 'true')
    await shot('inline')
    // Saving from a linked view must keep the editable layout even when the
    // owner temporarily collapsed the Box while browsing.
    await click(loc('.editLock'))
    await double(box)
    await panel.waitFor({ state: 'detached' })
    if (web) await click(loc('.projectTab:not([data-box-tab])').last())
    else await click(loc('.plusTab'))
    await box.waitFor({ state: 'detached' })
    await click(tab('North'))
    await tide.waitFor()
    assert.ok((await save()).find((a) => a.id === north.id).expandedBounds)
    await click(main)
    await box.waitFor()
    assert.equal(await box.getAttribute('aria-expanded'), 'false')
    await click(loc('.editLock'))
    await panel.waitFor()
    assert.equal(await box.getAttribute('aria-expanded'), 'true')
    assert.equal(await loc('.node[data-parent]').count(), 3)
    const drag = async (el, dx, dy) => {
      const r = await el.boundingBox()
      const x = r.x + r.width / 2,
        y = r.y + r.height / 2
      if (web) {
        await el.tap()
        // A quick second touch + drag is intentionally reserved for marquee selection.
        await p.waitForTimeout(370)
        const cdp = await p.context().newCDPSession(p)
        const touch = (type, ...touchPoints) =>
          cdp.send('Input.dispatchTouchEvent', { type: 'touch' + type, touchPoints })
        await touch('Start', { x, y })
        for (let i = 1; i <= 5; i++) await touch('Move', { x: x + (dx * i) / 5, y: y + (dy * i) / 5 })
        await touch('End')
        await cdp.detach()
      } else {
        await p.mouse.move(x, y)
        await p.mouse.down()
        await p.mouse.move(x + dx, y + dy, { steps: 5 })
        await p.mouse.up()
      }
    }
    const shifted = async (el, before, dx, dy) => {
      const after = await el.boundingBox()
      assert.ok(
        Math.abs(after.x - before.x - dx) < 1.2 && Math.abs(after.y - before.y - dy) < 1.2,
        JSON.stringify({ before, after, dx, dy }),
      )
    }
    await p.mouse.click(800, 650)
    await key('Escape')
    await panel.waitFor()
    const initialArea = await panel.boundingBox()
    const start = await palette.boundingBox()
    const tideStart = await tide.boundingBox()
    await drag(box, 40, 25)
    await shifted(panel, initialArea, 40, 25)
    await shifted(palette, start, 40, 25)
    await shifted(tide, tideStart, 40, 25)
    await drag(tide, 18, 10)
    await shifted(tide, tideStart, 58, 35)
    await shifted(palette, start, 40, 25)
    await drag(palette, 495, 90)
    assert.equal(await palette.getAttribute('data-parent'), null)
    await shifted(palette, start, 535, 115)
    await key('Control+z')
    assert.equal(await palette.getAttribute('data-parent'), north.id)
    await key('Control+y')
    assert.equal(await palette.getAttribute('data-parent'), null)
    await drag(palette, -495, -90)
    assert.equal(await palette.getAttribute('data-parent'), north.id)
    await shifted(palette, start, 40, 25)
    await click(tab('North'))
    await tide.waitFor()
    assert.equal(await panel.count(), 0)
    const modified = await save()
    assert.equal(modified.length, 5)
    const origTide = saved.find((a) => a.name === 'Tide')
    const updatedTide = modified.find((a) => a.name === 'Tide')
    assert.ok(
      Math.abs(updatedTide.x - origTide.x - 18) < 1.2 && Math.abs(updatedTide.y - origTide.y - 10) < 1.2,
    )
    assert.ok(Math.abs(modified.find((a) => a.id === north.id).x - north.x - 40) < 1.2)
    assert.ok(
      Math.abs(modified.find((a) => a.kind === 'palette').x - saved.find((a) => a.kind === 'palette').x) <
        1.2,
    )
    await click(main)
    await panel.waitFor()
    await double(box)
    assert.equal(await panel.count(), 0)
    assert.equal(await palette.count(), 0)
    await change('獨立分頁')
    assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem('goref-preferences')).boxOpen), 'tab')
    await double(box)
    await tide.waitFor()
    assert.equal(await childTabs.count(), 1)
    await double(tide)
    await tab('Tide').waitFor()
    assert.equal(await childTabs.count(), 2)
    const earlier = await tab('North').boundingBox()
    const later = await tab('Tide').boundingBox()
    const tabStart = { x: later.x + 22, y: later.y + 13 }
    const tabEnd = { x: earlier.x + 5, y: earlier.y + 13 }
    if (web) {
      const cdp = await p.context().newCDPSession(p)
      const touch = (type, ...touchPoints) =>
        cdp.send('Input.dispatchTouchEvent', { type: 'touch' + type, touchPoints })
      await touch('Start', tabStart)
      await touch('Move', tabEnd)
      await touch('End')
      await cdp.detach()
    } else {
      await p.mouse.move(tabStart.x, tabStart.y)
      await p.mouse.down()
      await p.mouse.move(tabEnd.x, tabEnd.y, { steps: 4 })
      await p.mouse.up()
    }
    assert.deepEqual(await childTabs.evaluateAll((tabs) => tabs.map((t) => t.ariaLabel)), ['Tide', 'North'])
    await key('Control+3')
    assert.equal(await tab('North').getAttribute('aria-selected'), 'true')
    await key('Control+2')
    assert.equal(await tab('Tide').getAttribute('aria-selected'), 'true')
    await key('Control+w')
    await tide.waitFor()
    await tab('North').hover()
    await click(tab('North').locator('.closeTab'))
    await box.waitFor()
    assert.equal(await childTabs.count(), 0)
    await change('向下展開')
    await double(box)
    await panel.waitFor()
    await double(box)
    assert.equal(await panel.count(), 0)
    const south = loc('.node.box[aria-label="South"]')
    await double(south)
    await panel.getByText('這個 Box 是空的').waitFor()
    await key('Escape')
    await double(box)
    assert.equal(await panel.count(), 2)
    await double(south)
    assert.equal(await panel.count(), 1)
    await context(box)
    await click(menu('在獨立分頁開啟'))
    await click(main)
    await box.click()
    await key('Delete')
    await childTabs.waitFor({ state: 'detached' })
    await key('Control+z')
    await box.waitFor()
    assert.deepEqual(errors, [])
    console.log(
      'PASS',
      web ? 'tablet' : 'desktop',
      'linked tabs, whole project save, inline edit, move in and out, collapse, undo and deletion',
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
