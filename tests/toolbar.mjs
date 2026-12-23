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
    await click(auto)
    await p.locator('.stylePreview[data-side=right] .previewTools').waitFor({ state: 'hidden' })
    assert.equal(await p.locator('.previewHandle').isVisible(), touch)
    await shot('settings')
    await key('Escape')
    await concealed()
    await p.reload()
    await concealed()
    if (touch) assert.ok((await handle.boundingBox()).x > 980)
    await shot('closed')
    if (touch) await handle.tap()
    else {
      await p.mouse.move(1000, 300)
      await p.mouse.down({ button: 'right' })
      await p.mouse.move(1021, 300)
      await concealed()
      await p.mouse.up({ button: 'right' })
      await p.mouse.move(1008, 300)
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
    await p.mouse.move(16, 300)
    await p.locator('.rail:not([aria-hidden])').waitFor()
    await p.mouse.click(640, 370)
    await concealed()
    await settings()
    await click(btn('還原此頁預設值'))
    await key('Escape')
    await rail.waitFor()
    assert.ok((await rail.boundingBox()).x < 16)
    assert.equal(await handle.count(), 0)
    assert.deepEqual(errors, [])
    console.log('PASS', label, 'side, preview, library, auto-hide, persistence, tools, reset')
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
