import assert from 'node:assert/strict'
import { chromium, webkit } from 'playwright-core'

async function check(engine, web) {
  const browser = await engine.launch(
    engine === webkit
      ? { executablePath: process.env.WEBKIT }
      : process.env.CHROMIUM
        ? { executablePath: process.env.CHROMIUM }
        : { channel: 'msedge' },
  )
  const p = await browser.newPage({ viewport: { width: 1024, height: 768 }, locale: 'zh-TW' })
  p.setDefaultTimeout(5500)
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  const label = engine.name() + (web ? '-web' : '-desktop')
  const shot = async (name) =>
    process.env.SHOTS && p.screenshot({ path: process.env.SHOTS + '/' + label + '-' + name + '.png' })
  await p.addInitScript(() => {
    if (!localStorage.getItem('goref-preferences'))
      localStorage.setItem(
        'goref-preferences',
        JSON.stringify({ blank: true, language: 'zh-TW', colorFormats: ['HSV'] }),
      )
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: async (text) => (window.copied = text) },
    })
  })
  await p.route('http://localhost/**', (route) => {
    const path = new URL(route.request().url()).pathname
    return route.fulfill({ path: (web ? 'web/dist' : 'dist') + (path === '/' ? '/index.html' : path) })
  })
  const loc = (s) => p.locator(s)
  const key = (k) => p.keyboard.press(k)
  const button = (name) => p.getByRole('button', { name, exact: true })
  const setting = (name) => loc('.shortcutKey[aria-label="' + name + '"]')
  const settings = async () => {
    await key('Control+,')
    await button('快捷鍵').click()
    await setting('畫筆').waitFor()
  }
  const change = async (name, k) => {
    await setting(name).click()
    await key(k)
  }
  const prefs = () => p.evaluate(() => JSON.parse(localStorage.getItem('goref-preferences')).shortcuts ?? {})
  try {
    await p.goto('http://localhost/')
    await loc('.empty').waitFor()
    await settings()
    await shot('shortcuts')
    await change('畫筆', 't')
    assert.match(await loc('.shortcutRow [role=alert]').innerText(), /文字/)
    await shot('conflict')
    await key('Escape')
    assert.equal(await setting('畫筆').innerText(), 'P')
    await change('畫筆', 'Control+c')
    assert.match(await loc('.shortcutRow [role=alert]').innerText(), /保留/)
    await key('q')
    assert.equal(await setting('畫筆').innerText(), 'Q')
    await change('增大工具大小', 'Shift+.')
    await change('Markdown', 'Control+Shift+k')
    assert.deepEqual(await prefs(), { pen: 'Q', larger: 'Shift+.', markdown: 'Ctrl+Shift+K' })
    const search = loc('.shortcutSearch input')
    await search.fill('Markdown')
    assert.equal(await loc('.shortcutRow').count(), 1)
    await search.fill('')
    await setting('畫筆').click()
    await key('Escape')
    await key('Escape')
    await p.reload()
    await loc('.empty').waitFor()
    await key('p')
    assert.ok(await loc('.board.tool-select').count())
    await key('q')
    await loc('.board.tool-pen').waitFor()
    const stroke = p.getByLabel('線條粗細', { exact: true })
    const before = Number(await stroke.inputValue())
    await key('Shift+.')
    assert.equal(Number(await stroke.inputValue()), before + 1)
    await key('[')
    assert.equal(Number(await stroke.inputValue()), before)
    await key('t')
    await p.mouse.click(380, 300)
    const draft = loc('.draft')
    await draft.waitFor()
    await p.keyboard.type('q[]')
    assert.match(await draft.innerText(), /q\[\]/)
    await key('Escape')
    await key('v')
    await key('Control+Shift+k')
    await loc('.board.tool-markdown').waitFor()
    await key('Escape')
    await key('F1')
    assert.match(await loc('.keys').innerText(), /Q \/ T \/ E/)
    await key('Escape')
    await settings()
    await button('清除快捷鍵 · 畫筆').click()
    assert.equal((await prefs()).pen, '')
    await button('還原預設快捷鍵 · 畫筆').click()
    assert.equal((await prefs()).pen, undefined)
    await button('還原此頁預設值').click()
    assert.deepEqual(await prefs(), {})
    await key('Escape')
    await key('p')
    await loc('.board.tool-pen').waitFor()
    await key('v')
    assert.deepEqual(errors, [])
    console.log('PASS', label, 'capture, conflict, search, reload, dispatch, tool size, hints, reset')
  } catch (e) {
    console.log(label, errors, (await loc('body').innerText()).slice(-240))
    await shot('failed')
    throw e
  } finally {
    await browser.close()
  }
}
if (!process.env.WEBKIT_ONLY) {
  await check(chromium, true)
  await check(chromium, false)
}
if (process.env.WEBKIT) await check(webkit, true)
