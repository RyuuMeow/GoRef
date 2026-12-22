import assert from 'node:assert/strict'
import { setTimeout as delay } from 'node:timers/promises'
import { readFile } from 'node:fs/promises'
import path from 'node:path'

export async function checkDefaults(page, dir, browser) {
  const lang = () => page.locator('html').getAttribute('lang')
  const tabs = page.locator('.tabStrip')
  await tabs.waitFor()
  await page.locator('.toolSetup').waitFor()
  assert.equal(await page.locator('html').getAttribute('data-theme'), 'light')
  assert.equal(await page.locator('html').evaluate((e) => e.style.getPropertyValue('--mint')), '#005bba')
  await page.keyboard.press('Escape')
  assert.equal(await page.locator('.projectTab').count(), 1)
  const locale = await page.evaluate(async () =>
    window.__TAURI_INTERNALS__ ? window.__TAURI_INTERNALS__.invoke('system_locale') : navigator.language,
  )
  assert.ok(locale)
  const code = new Intl.Locale(locale)
  const expected =
    code.language === 'zh'
      ? code.maximize().script === 'Hant'
        ? 'zh-TW'
        : 'zh-CN'
      : ['ko', 'ja'].includes(code.language)
        ? code.language
        : 'en'
  assert.equal(await lang(), expected)
  await page.keyboard.press('Control+,')
  let prefs = page
  if (browser) {
    for (let i = 0; i < 60; i++) {
      const child = browser
        .contexts()
        .flatMap((c) => c.pages())
        .find((p) => p !== page && p.url().includes('tauri.localhost'))
      if (child) {
        prefs = child
        break
      }
      await delay(100)
    }
    assert.notEqual(prefs, page)
  }
  prefs.setDefaultTimeout(5000)
  const sections = prefs.locator('.settingsPage nav button')
  await sections.nth(3).click()
  const choice = prefs.locator('.language button')
  const strings = JSON.parse(await readFile('locales/' + expected + '.json', 'utf8'))
  assert.ok((await choice.innerText()).includes(strings['Follow system ({language})'].split('{language}')[0]))
  if (browser) await prefs.screenshot({ path: path.join(dir, 'Appearance.png') })
  if (!browser) {
    assert.equal(await choice.getAttribute('value'), 'system')
    const changeOS = (tag) =>
      page.evaluate((tag) => {
        Object.defineProperty(navigator, 'language', { configurable: true, value: tag })
        window.dispatchEvent(new Event('languagechange'))
      }, tag)
    await changeOS('ja-JP')
    await page.locator('html[lang="ja"]').waitFor()
    await choice.click()
    await prefs.locator('[role=option][value=ko]').click()
    await changeOS('de-DE')
    assert.equal(await lang(), 'ko')
    await page.reload()
    await tabs.waitFor()
    assert.equal(await lang(), 'ko')
    await page.keyboard.press('Control+,')
    await sections.nth(3).click()
    await prefs.locator('.prefsTitle button').click()
    assert.equal(await choice.getAttribute('value'), 'system')
    assert.equal(await lang(), expected)
    await changeOS('de-DE')
    await page.locator('html[lang="en"]').waitFor()
  }
  await sections.nth(4).click()
  const toggle = prefs.locator('.settingsPage [role=switch]').first()
  const pen = prefs.locator('.prefRange [role=spinbutton]').last()
  assert.equal(await toggle.getAttribute('aria-checked'), 'true')
  assert.equal(await pen.inputValue(), '100')
  if (browser) await prefs.screenshot({ path: path.join(dir, 'Interaction.png') })
  await pen.fill('0')
  await pen.press('Enter')
  await toggle.click()
  await tabs.waitFor({ state: 'detached' })
  await page.waitForFunction(() => {
    const pref = JSON.parse(localStorage.getItem('goref-preferences') || '{}')
    return pref.tabs === false && pref.stabilization === 0 && pref.language === 'system'
  })
  await prefs.locator('.prefsTitle button').click()
  await tabs.waitFor()
  assert.equal(await pen.inputValue(), '100')
  console.log('PASS', locale, '->', expected, 'system language, tab mode, stabilization, opt-out and reset')
}
