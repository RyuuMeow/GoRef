import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import {
  languages,
  setLanguage,
  parseLanguage,
  languageForLocale,
  setSystemLocale,
  resolveLanguage,
  tr,
} from '../src/i18n.ts'
import { appPrefs, appDefault, accents } from '../src/preferences.ts'

test('Language files contain the English keys with matching placeholders', () => {
  const messages = (lang) => JSON.parse(readFileSync('locales/' + lang + '.json', 'utf8'))
  const english = messages('en')
  const fields = (text) => text.match(/\{[^{}]*\}/g)?.sort() || []
  for (const language of Object.keys(languages)) {
    const dict = messages(language)
    assert.deepEqual(Object.keys(dict).sort(), Object.keys(english).sort())
    for (const key in english) {
      assert.ok(dict[key].trim(), language + ' ' + key)
      assert.deepEqual(fields(dict[key]), fields(english[key]), language + ' ' + key)
    }
    setLanguage(language)
    assert.equal(tr('File'), dict.File)
    assert.equal(accents.mono[2], dict['Black and white'])
  }
  setLanguage('zh-TW')
  assert.equal(parseLanguage('toString'), 'system')
  assert.equal(appPrefs({}).autoUpdate, true)
  assert.equal(appPrefs({ autoUpdate: false }).autoUpdate, false)
  assert.equal(appPrefs({}).autoHideTitlebar, false)
  assert.equal(appPrefs({ autoHideTitlebar: true }).autoHideTitlebar, true)
  assert.equal(appPrefs({ language: 'ja', autoUpdate: true }).language, 'ja')
})
test('clean profile and reset use tabs, full stabilization and the system UI language', () => {
  assert.deepEqual(appPrefs({}), appDefault)
  assert.equal(appDefault.tabs, true)
  assert.equal(appDefault.toolbarSide, 'left')
  assert.equal(appDefault.autoHideToolbar, false)
  assert.equal(appDefault.continuousTools, true)
  assert.equal(appPrefs({ continuousTools: false }).continuousTools, false)
  assert.equal(appPrefs({ continuousTools: 'false' }).continuousTools, true)
  assert.equal(appDefault.showCanvasControls, true)
  assert.equal(appPrefs({ showCanvasControls: false }).showCanvasControls, false)
  assert.equal(appPrefs({ showCanvasControls: 'false' }).showCanvasControls, true)
  assert.deepEqual(appPrefs({ toolbarSide: 'bottom', autoHideToolbar: 'true' }), appDefault)
  const right = { toolbarSide: 'right', autoHideToolbar: true }
  assert.deepEqual(appPrefs(right), { ...appDefault, ...right })
  assert.equal(appDefault.theme, 'light')
  assert.equal(appDefault.accent, 'blue')
  assert.equal(appDefault.boxOpen, 'expand')
  assert.equal(appDefault.editLocked, false)
  assert.equal(appDefault.panWhenLocked, true)
  const custom = { theme: 'dark', accent: 'mint', boxOpen: 'page', panWhenLocked: false }
  assert.deepEqual(appPrefs(custom), { ...appDefault, ...custom })
  assert.equal(appDefault.stabilization, 100)
  assert.equal(appDefault.language, 'system')
  const pref = { tabs: false, stabilization: 0, language: 'zh-TW' }
  assert.deepEqual(appPrefs(pref), { ...appDefault, ...pref })
})
test('display languages, Chinese scripts, fallback and manual override', () => {
  for (const [code, tags] of Object.entries({
    'zh-TW': ['zh-TW', 'zh-HK', 'zh-MO', 'zh-Hant', 'zh-Hant-CN'],
    'zh-CN': ['zh', 'zh-CN', 'zh_SG', 'zh-Hans-TW'],
    ja: ['ja-JP'],
    ko: ['ko-KR'],
    en: ['en-GB', 'fr-FR', '', '??'],
  }))
    for (const tag of tags) assert.equal(languageForLocale(tag), code, tag)
  setSystemLocale('ja-JP')
  setLanguage('system')
  assert.equal(resolveLanguage('system'), 'ja')
  assert.equal(resolveLanguage('zh-CN'), 'zh-CN')
  assert.equal(tr('File'), 'ファイル')
  setSystemLocale('ko-KR')
  setLanguage('system')
  assert.equal(resolveLanguage('system'), 'ko')
  setLanguage('zh-TW')
})
test('Frontend, Tauri and Cargo use the same version', () => {
  const v = JSON.parse(readFileSync('package.json', 'utf8')).version
  assert.equal(JSON.parse(readFileSync('src-tauri/tauri.conf.json', 'utf8')).version, '../package.json')
  for (const path of ['src-tauri', 'src-tauri/thumbnail'])
    assert.equal(readFileSync(path + '/Cargo.toml', 'utf8').match(/^version = "(.+)"/m)[1], v)
})
