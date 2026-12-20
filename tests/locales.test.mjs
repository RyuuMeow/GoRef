import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { languages, setLanguage, parseLanguage, tr } from '../src/i18n.ts'
import { appPrefs, accents } from '../src/preferences.ts'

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
  assert.equal(parseLanguage('toString'), 'zh-TW')
  assert.equal(appPrefs({}).autoUpdate, true)
  assert.equal(appPrefs({ autoUpdate: false }).autoUpdate, false)
  assert.equal(appPrefs({}).autoHideTitlebar, false)
  assert.equal(appPrefs({ autoHideTitlebar: true }).autoHideTitlebar, true)
  assert.equal(appPrefs({ language: 'ja', autoUpdate: true }).language, 'ja')
})
test('Frontend, Tauri and Cargo use the same version', () => {
  const v = JSON.parse(readFileSync('package.json', 'utf8')).version
  assert.equal(JSON.parse(readFileSync('src-tauri/tauri.conf.json', 'utf8')).version, '../package.json')
  for (const path of ['src-tauri', 'src-tauri/thumbnail'])
    assert.equal(readFileSync(path + '/Cargo.toml', 'utf8').match(/^version = "(.+)"/m)[1], v)
})
