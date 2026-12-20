// Exercise the compiled dialog without a live release or a real installation.
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
const browser = await chromium.launch({ channel: 'msedge', headless: true })
try {
  const page = await browser.newPage({ viewport: { width: 404, height: 206 } })
  page.setDefaultTimeout(3500)
  page.on('pageerror', (e) => console.error(e))
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url())
    return url.hostname === 'localhost'
      ? route.fulfill({ path: path.join('dist', url.pathname === '/' ? 'index.html' : url.pathname) })
      : route.abort()
  })
  await page.addInitScript(() => {
    const lang = location.search.slice(1)
    window.isTauri = true
    window.actions = []
    localStorage.clear()
    localStorage.setItem(
      'goref-preferences',
      JSON.stringify({ language: lang, theme: lang === 'ja' ? 'dark' : 'light' }),
    )
    window.__TAURI_INTERNALS__ = {
      metadata: { currentWindow: { label: 'update' } },
      invoke: async (cmd, args) => {
        if (cmd === 'pending_update') return { version: '1.10.0', installed: lang === 'en' }
        window.actions.push({ cmd, args })
      },
    }
  })
  for (const [i, lang] of ['zh-TW', 'en', 'zh-CN', 'ja', 'ko'].entries()) {
    const messages = JSON.parse(await readFile('locales/' + lang + '.json', 'utf8'))
    await page.goto('http://localhost/?' + lang)
    await page.getByRole('dialog', { name: messages['Update available'] }).waitFor()
    await page.screenshot({ path: '../update-' + lang + '.png' })
    assert.ok(
      await page
        .locator('.updatePrompt')
        .evaluate(
          (el) => el.scrollWidth <= el.clientWidth && el.getBoundingClientRect().bottom <= innerHeight,
        ),
      lang + ' overflow',
    )
    const button = ['Skip this version', 'Later', 'Update now'][i % 3]
    await page.getByRole('button', { name: messages[button] }).click()
    await page.waitForFunction(() => window.actions.some((a) => a.cmd === 'plugin:window|close'))
    const [skip, request] = await page.evaluate(() => [
      localStorage.getItem('goref-skip'),
      window.actions.find((a) => a.cmd === 'plugin:event|emit_to')?.args,
    ])
    assert.equal(skip, i % 3 === 0 ? '1.10.0' : null)
    if (i % 3 === 2) {
      assert.equal(request.event, 'apply-update')
      assert.equal(request.target.label, 'main')
      assert.equal(request.payload.version, '1.10.0')
    } else assert.equal(request, undefined)
  }
  console.log('PASS update prompt in five languages with skip, later and install handoff')
} finally {
  await browser.close()
}
