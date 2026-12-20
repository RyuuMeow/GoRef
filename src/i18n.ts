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
const catalogs = { en, 'zh-TW': zhTW, 'zh-CN': zhCN, ja, ko }
export function parseLanguage(value: unknown): Language {
  return typeof value === 'string' && Object.hasOwn(languages, value) ? (value as Language) : 'zh-TW'
}
let language: Language = 'zh-TW'
try {
  language = parseLanguage(JSON.parse(localStorage.getItem('goref-preferences') || '{}').language)
} catch {}
const refresh: (() => void)[] = []
export function setLanguage(next: Language) {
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
