import en from '../locales/en.json' with { type: 'json' }
import zhTW from '../locales/zh-TW.json' with { type: 'json' }
import zhCN from '../locales/zh-CN.json' with { type: 'json' }
import ja from '../locales/ja.json' with { type: 'json' }
import ko from '../locales/ko.json' with { type: 'json' }

export const languages = {
  en: 'English',
  'zh-TW': '繁體中文',
  'zh-CN': '简体中文',
  ja: '日本語',
  ko: '한국어',
}
export type Language = keyof typeof languages
export type LanguagePreference = Language | 'system'
const catalogs = { en, 'zh-TW': zhTW, 'zh-CN': zhCN, ja, ko }
export function parseLanguage(value: unknown): LanguagePreference {
  return typeof value === 'string' && Object.hasOwn(languages, value) ? (value as Language) : 'system'
}
export function languageForLocale(tag: string): Language {
  try {
    const locale = new Intl.Locale(tag.replaceAll('_', '-'))
    if (locale.language === 'zh') return locale.maximize().script === 'Hant' ? 'zh-TW' : 'zh-CN'
    if (locale.language === 'ja' || locale.language === 'ko') return locale.language
  } catch {
    // An empty or malformed language tag uses the English catalog.
  }
  return 'en'
}

export let systemLanguage = languageForLocale(globalThis.navigator?.language ?? '')
export function setSystemLocale(tag: string) {
  systemLanguage = languageForLocale(tag)
}
export function resolveLanguage(choice: LanguagePreference): Language {
  return choice === 'system' ? systemLanguage : choice
}
let language = systemLanguage
try {
  language = resolveLanguage(
    parseLanguage(JSON.parse(localStorage.getItem('goref-preferences') || '{}').language),
  )
} catch {}
const refresh: (() => void)[] = []
export function setLanguage(choice: LanguagePreference) {
  const next = resolveLanguage(choice)
  if (typeof document !== 'undefined') document.documentElement.lang = next
  if (next === language) return
  language = next
  refresh.forEach((f) => f())
}
export const tr = (key: keyof typeof en): string => catalogs[language][key] || en[key] || key
// Preserve table identity for code that holds a reference to translated options.
export function localized<T extends object>(build: () => T): T {
  const table = build()
  refresh.push(() => Object.assign(table, build()))
  return table
}
