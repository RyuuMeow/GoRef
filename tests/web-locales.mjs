import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { localBuild } from './webFixture.mjs'

const browser = await chromium.launch(
  process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : { channel: 'msedge' },
)
const page = await browser.newPage({ viewport: { width: 1024, height: 768 }, hasTouch: true })
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.setDefaultTimeout(7000)
const el = (s) => page.locator(s)
const press = (key) => page.keyboard.press(key)
const openSettings = () => press('Control+,')
const tab = (n) => el('.settingsPage nav button').nth(n).click()
const shot = async (name) =>
  process.env.SHOTS && page.screenshot({ path: process.env.SHOTS + '/' + name + '.png' })
try {
  await localBuild(page)
  await page.addInitScript(() => {
    if (!localStorage.getItem('goref-preferences'))
      localStorage.setItem('goref-preferences', JSON.stringify({ language: 'en', blank: true }))
  })
  await page.goto('http://localhost/')
  await el('.stage:not([inert]) .empty').waitFor()
  // Check the file-backed, locally backed-up state, not just a blank board.
  const type = async (x) => {
    await press('t')
    await page.mouse.click(x, 340)
    await page.getByLabel('Text content').fill('測試')
    await press('Control+Enter')
  }
  await type(180)
  const saved = page.waitForEvent('download')
  await press('Control+s')
  await saved
  await el('main[data-document=project][data-draft=saved]').waitFor()
  await type(420)
  await el('.projectTab[aria-selected=true] b').waitFor()
  await el('main[data-document=project][data-draft=saved]').waitFor()

  for (const lang of ['en', 'ja', 'ko', 'zh-CN', 'zh-TW']) {
    const dict = JSON.parse(readFileSync('locales/' + lang + '.json', 'utf8'))
    const check = async (scope, ...keys) => {
      const text = await el(scope).innerText()
      for (const key of keys)
        assert.ok(dict[key] && text.includes(dict[key]), lang + ' ' + key + ' — ' + text)
      if (lang === 'en') assert.doesNotMatch(text, /\p{Script=Han}/u)
    }
    const menu = (key) => page.getByRole('menuitem', { name: dict[key], exact: true })
    await openSettings()
    await tab(3)
    await el('.language .choice').click()
    await el('[role=listbox] [value="' + lang + '"]').click()
    await el('html[lang="' + lang + '"]').waitFor()
    await tab(0)
    await page.getByRole('button', { name: dict['Enable offline access'] }).waitFor()
    await check(
      '.webPanel',
      'Local projects',
      'Unsaved changes are in this browser. Choose Save to download an updated .goref file. The original stays unchanged.',
      'Downloads the app, converters and examples (about 16 MB). Drafts are stored separately on this device. Enable only on a personal device.',
    )
    if (lang === 'en') await shot('en-local')
    await tab(4)
    await check(
      '.preferencesBody',
      'Touch controls',
      'Hold to open the menu',
      'Double-tap with two fingers to undo or three to redo',
      'Draw with the stylus only and pan with a finger',
    )
    await page.getByRole('combobox', { name: dict['Long-press duration'] }).waitFor()
    if (lang === 'en') await shot('en-touch')
    await press('Escape')
    await el('#menu0').click()
    await check('[role=menu]', 'Local projects', 'Examples', 'Export & share')
    const label = await el('[role=menu] .commandLabel')
      .first()
      .evaluate((el) => {
        const { fontFamily, fontSize, fontWeight } = getComputedStyle(el)
        return { fontFamily, fontSize, fontWeight }
      })
    assert.match(label.fontFamily, /^["']?Microsoft JhengHei UI/)
    assert.equal(label.fontSize, '14px')
    assert.equal(label.fontWeight, '400')
    const shortcut = el('[role=menu] small').first()
    assert.equal(await shortcut.evaluate((el) => getComputedStyle(el).fontSize), '13px')
    assert.ok(
      await el('[role=menu]')
        .getByText(dict['Reopen closed tab'], { exact: true })
        .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
      lang + ' reopen label fits beside the shortcut',
    )
    if (lang === 'en') await shot('en-file')
    await menu('Local projects').click()
    await el('.file small').first().waitFor()
    await check('dialog[open]', 'Local projects', 'Project backup', 'Unsaved changes')
    await press('Escape')
    await el('#menu0').click()
    await menu('Export & share').click()
    await check('dialog[open]', 'Export & share', 'Download canvas as PNG', 'Transparent background')
    await press('Escape')
    await page.setViewportSize({ width: 390, height: 844 })
    await page.getByRole('button', { name: dict['Open project'], exact: true }).click()
    await check('dialog[open]', 'Open project', 'Read-only', 'Open .goref', 'Local projects')
    await press('Escape')
    await page.setViewportSize({ width: 1024, height: 768 })
    await el('.rail').waitFor()
    console.log('PASS', lang, 'file menu, project recovery, offline access, touch, export and phone viewer')
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
