import { chromium, webkit } from 'playwright-core'
import assert from 'node:assert/strict'

async function check(engine, web, touch = web) {
  const browser = await engine.launch(
    engine === webkit
      ? { executablePath: process.env.WEBKIT }
      : process.env.CHROMIUM
        ? { executablePath: process.env.CHROMIUM }
        : { channel: 'msedge' },
  )
  const p = await browser.newPage({
    viewport: { width: 1024, height: 768 },
    hasTouch: touch,
    isMobile: web && touch,
    locale: 'zh-TW',
  })
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.setDefaultTimeout(8500)
  const label = engine.name() + (web ? '-web' : '-desktop') + (touch ? '-touch' : '-mouse')
  const shot = async (name) =>
    process.env.SHOTS && p.screenshot({ path: process.env.SHOTS + '/' + label + '-' + name + '.png' })
  await p.addInitScript(() => {
    if (!localStorage.getItem('goref-preferences'))
      localStorage.setItem('goref-preferences', JSON.stringify({ blank: true, language: 'zh-TW' }))
  })
  await p.route('http://localhost/**', (route) => {
    const path = new URL(route.request().url()).pathname
    return route.fulfill({ path: (web ? 'web/dist' : 'dist') + (path === '/' ? '/index.html' : path) })
  })
  const key = (k) => p.keyboard.press(k)
  const click = (el) => (touch ? el.tap() : el.click())
  const btn = (name) => p.getByRole('button', { name, exact: true })
  const rail = p.locator('.rail')
  const handle = btn('顯示工具欄')
  const concealed = async () => {
    await p.locator('.rail[aria-hidden=true]').waitFor({ state: 'attached' })
    await rail.waitFor({ state: 'hidden' })
    assert.equal(await handle.isVisible(), touch)
  }
  const side = p.getByRole('group', { name: '工具欄位置' })
  const auto = p.getByRole('switch', { name: '自動隱藏工具欄' })
  const controls = p.getByRole('switch', { name: '顯示右下角控制項' })
  const view = async (name) => {
    await click(p.locator('#menu5'))
    await click(p.getByRole('menuitem', { name, exact: true }))
  }
  const settings = async () => {
    await key('Control+,')
    await click(btn('外觀主題'))
    await side.waitFor()
  }
  try {
    await p.goto('http://localhost/')
    await rail.waitFor()
    assert.ok((await rail.boundingBox()).x < 16)
    assert.equal(await handle.count(), 0)
    await settings()
    assert.equal(await auto.getAttribute('aria-checked'), 'false')
    assert.equal(await controls.getAttribute('aria-checked'), 'true')
    assert.equal(await btn('左').getAttribute('aria-pressed'), 'true')
    await click(btn('右'))
    await p.locator('.stylePreview[data-side=right] .previewTools').waitFor()
    await key('Escape')
    const r = await rail.boundingBox()
    assert.ok(r.x > 940)
    const bottom = await p.locator('.bottom').boundingBox()
    assert.ok(r.y + r.height < bottom.y)
    await key('Control+l')
    const lib = await p.locator('.library').boundingBox()
    assert.ok(lib.x + lib.width < r.x)
    await key('Control+l')
    await settings()
    await click(controls)
    await click(auto)
    await p.locator('.stylePreview[data-side=right] .previewTools').waitFor({ state: 'hidden' })
    assert.equal(await p.locator('.previewHandle').isVisible(), touch)
    await shot('settings')
    // The desktop settings switches sit inside the right rail's reveal zone.
    if (!touch) await p.mouse.move(640, 450)
    await key('Escape')
    await concealed()
    await p.reload()
    await concealed()
    assert.equal(await p.locator('.bottom').count(), 0)
    if (touch) assert.ok((await handle.boundingBox()).x > 980)
    await shot('closed')
    if (touch) await handle.tap()
    else {
      // The reveal zone extends a little past the inner face of the rail.
      await p.mouse.move(r.x - 32, 300)
      await p.mouse.down({ button: 'right' })
      await p.mouse.move(1021, 300)
      await concealed()
      await p.mouse.up({ button: 'right' })
      await p.mouse.move(r.x - 6, 300)
    }
    await p.locator('.rail:not([aria-hidden])').waitFor()
    await click(rail.locator('button[title^=畫筆]'))
    await p.locator('.board.tool-pen').waitFor()
    if (!touch) await p.mouse.move(640, 370)
    await concealed()
    await key('v')
    await settings()
    await click(btn('左'))
    await key('Escape')
    await concealed()
    if (touch) {
      assert.ok((await handle.boundingBox()).x < 10)
      await handle.tap()
      await rail.waitFor()
      await key('Escape')
      await concealed()
    }
    // A paired mouse can reveal the toolbar even on a touch display.
    await p.mouse.move(1024 - r.x + 6, 300)
    await p.locator('.rail:not([aria-hidden])').waitFor()
    await p.mouse.click(640, 370)
    await concealed()
    await p.mouse.move(1000, 750)
    assert.equal(await p.locator('.bottom').count(), 0)
    await view('吸附格線')
    const floating = p.locator('.bottom .floatingToggles')
    await floating.locator('.snapToggle').waitFor()
    assert.equal(await floating.locator('button').count(), 1)
    await key('Control+r')
    await floating.locator('.editLock').waitFor()
    assert.equal(await floating.locator('button[aria-pressed=true]').count(), 2)
    assert.equal(await p.locator('.bottom .percent').count(), 0)
    await shot('indicators')
    await click(floating.locator('.snapToggle'))
    assert.equal(await floating.locator('button').count(), 1)
    await click(floating.locator('.editLock'))
    assert.equal(await p.locator('.bottom').count(), 0)
    await view('顯示右下角控制項')
    await p.locator('.bottom .zoom').waitFor()
    await settings()
    await click(controls)
    await click(btn('還原此頁預設值'))
    assert.equal(await controls.getAttribute('aria-checked'), 'true')
    const headingStyle = (el) => {
      const { fontWeight, fontSize, color, borderTop, marginTop, paddingTop } = getComputedStyle(el)
      return { fontWeight, fontSize, color, borderTop, marginTop, paddingTop }
    }
    const reference = await p.locator('.preferencesBody h4').evaluate(headingStyle)
    assert.ok(Number(reference.fontWeight) >= 600)
    assert.match(reference.borderTop, /^1px solid /)
    await click(btn('操作偏好'))
    const groups = p.locator('.interactionPrefs h4')
    const headings = ['啟動與分頁', '畫布與工具', '物件與播放']
    if (web) headings.push('觸控操作')
    assert.deepEqual(await groups.allTextContents(), headings)
    const first = await groups.first().evaluate(headingStyle)
    assert.equal(first.fontWeight, reference.fontWeight)
    assert.equal(first.color, reference.color)
    assert.equal(first.fontSize, reference.fontSize)
    assert.match(first.borderTop, /^0px /)
    for (let i = 1; i < headings.length; i++) {
      assert.deepEqual(await groups.nth(i).evaluate(headingStyle), reference, headings[i])
    }
    await shot('interaction')
    await groups.last().scrollIntoViewIfNeeded()
    await shot('last-group')
    await click(btn('關於'))
    if (web) {
      await p.locator('.aboutLegal a[href$="FFMPEG.txt"]').waitFor()
      assert.equal(await p.locator('.aboutLegal').evaluate((el) => getComputedStyle(el).borderTopWidth), '0px')
    }
    await shot('about')
    await key('Escape')
    await rail.waitFor()
    assert.ok((await rail.boundingBox()).x < 16)
    assert.equal(await handle.count(), 0)
    assert.deepEqual(errors, [])
    console.log('PASS', label, 'rail proximity, touch handle, floating toggles, settings groups, persistence, reset')
  } catch (e) {
    await shot('failed')
    console.log(label, errors, (await p.locator('body').innerText()).slice(-150))
    throw e
  } finally {
    await browser.close()
  }
}
if (!process.env.WEBKIT_ONLY) {
  await check(chromium, false)
  await check(chromium, false, true)
  await check(chromium, true, false)
  await check(chromium, true)
}
if (process.env.WEBKIT) await check(webkit, true)
