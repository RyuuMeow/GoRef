import { tr, localized } from './i18n.ts'
import { menuColors } from './preferences.ts'
import { invoke } from '@tauri-apps/api/core'
import { ChevronDown, Check, Search } from 'lucide-react'
import { desktop } from './storage.ts'
import { useId, useState, useEffect, useRef, useLayoutEffect, useMemo } from 'react'
import { createPortal } from 'react-dom'
import { fontFamily } from './rich.ts'
import './font.css'

type Props = {
  menuWidth?: number
  label: string
  value: string
  options: [string, string][]
  onChange: (value: string) => void
}
// A modal dialog makes everything outside it inert, including portals on body.
// Mount in the active dialog and measure the actual rows before the first paint.
function useDropdown(minWidth = 0) {
  const [open, setOpen] = useState(false)
  const anchor = useRef<HTMLButtonElement>(null)
  const popup = useRef<HTMLDivElement>(null)
  const id = useId()
  useLayoutEffect(() => {
    const button = anchor.current
    const menu = popup.current
    if (!open || !button || !menu) return
    const rect = button.getBoundingClientRect()
    const below = innerHeight - rect.bottom
    menu.style.minWidth = Math.min(innerWidth - 12, Math.max(minWidth, rect.width)) + 'px'
    const down = below >= menu.offsetHeight + 9 || below >= rect.top
    const left = rect.left + menu.offsetWidth + 6 <= innerWidth ? rect.left : rect.right - menu.offsetWidth
    menu.style.left = Math.max(6, Math.min(innerWidth - menu.offsetWidth - 6, left)) + 'px'
    menu.style.maxHeight =
      Math.min(
        parseFloat(getComputedStyle(menu).maxHeight) || Infinity,
        Math.max(0, (down ? below : rect.top) - 9),
      ) + 'px'
    if (down) menu.style.top = rect.bottom + 3 + 'px'
    else menu.style.bottom = innerHeight - rect.top + 3 + 'px'

    const close = () => setOpen(false)
    const outside = (e: Event) => {
      if (!button.contains(e.target as Node) && !menu.contains(e.target as Node)) close()
    }
    const scroll = (e: Event) => {
      if (e.target instanceof Element && e.target.contains(button)) close()
    }
    document.addEventListener('pointerdown', outside, true)
    document.addEventListener('focusin', outside, true)
    document.addEventListener('scroll', scroll, true)
    window.addEventListener('resize', close)
    window.addEventListener('blur', close)
    return () => {
      document.removeEventListener('pointerdown', outside, true)
      document.removeEventListener('focusin', outside, true)
      document.removeEventListener('scroll', scroll, true)
      window.removeEventListener('resize', close)
      window.removeEventListener('blur', close)
    }
  }, [open, minWidth])
  const host = anchor.current?.closest('dialog') ?? document.body
  return { open, setOpen, anchor, popup, host, id }
}

export function Choice({ label, value, options, onChange, menuWidth }: Props) {
  const [fallback, setFallback] = useState(!desktop)
  const { open, setOpen, anchor, popup, host, id } = useDropdown(menuWidth)
  const [active, highlight] = useState(0)
  const selected = Math.max(
    0,
    options.findIndex(([k]) => k === value),
  )
  const current = options[selected]?.[1]
  const search = useRef({ prefix: '', time: 0 })
  function choose(i: number) {
    setOpen(false)
    anchor.current?.focus({ preventScroll: true })
    if (options[i] && options[i][0] !== value) onChange(options[i][0])
  }
  useLayoutEffect(() => {
    if (open) popup.current?.children[active]?.scrollIntoView({ block: 'nearest' })
  }, [open, active])
  async function show() {
    const button = anchor.current!
    if (open) return setOpen(false)
    search.current = { prefix: '', time: 0 }
    highlight(selected)
    setOpen(true)
    if (fallback) {
      button.focus({ preventScroll: true })
      return
    }
    try {
      const r = button.getBoundingClientRect()
      const i = await invoke<number | null>('desktop_menu', {
        rows: options.map(([k, text]) => [
          k === value ? 'checked' : 'option',
          text.replaceAll('\t', ' '),
          true,
          null,
          '',
        ]),
        ...menuColors(),
        x: r.left,
        y: r.bottom,
        keyboard: true,
        width: Math.max(menuWidth ?? 0, Math.round(r.width)),
      })
      if (i !== null && options[i]) onChange(options[i][0])
    } catch {
      setFallback(true)
    } finally {
      setOpen(false)
    }
  }
  return (
    <>
      <button
        ref={anchor}
        type="button"
        aria-label={label}
        title={current}
        value={value}
        style={fallback && menuWidth ? { width: menuWidth } : undefined}
        role={fallback ? 'combobox' : undefined}
        aria-haspopup={fallback ? 'listbox' : 'menu'}
        aria-controls={open && fallback ? id : undefined}
        aria-activedescendant={open && fallback ? id + '-' + active : undefined}
        aria-expanded={open}
        className="choice"
        onClick={() => void show()}
        onKeyDown={(e) => {
          const { key } = e
          if (!open && ['ArrowDown', 'ArrowUp', 'F4'].includes(key)) {
            e.preventDefault()
            e.stopPropagation()
            void show()
            return
          }
          if (!fallback || e.nativeEvent.isComposing) return
          if (key === 'Tab') {
            e.stopPropagation()
            setOpen(false)
            return
          }
          if (e.ctrlKey || e.metaKey) return
          if (!open && ['Escape', 'Enter', ' '].includes(key)) return
          e.stopPropagation()
          if (key === 'Escape' || key === 'F4') setOpen(false)
          else if (key === 'Enter' || key === ' ') choose(active)
          else if (key === 'ArrowDown') highlight(Math.min(options.length - 1, active + 1))
          else if (key === 'ArrowUp') highlight(Math.max(0, active - 1))
          else if (key === 'Home' || key === 'End') {
            const i = key === 'Home' ? 0 : options.length - 1
            if (open) highlight(i)
            else choose(i)
          } else if (key.length === 1 && !e.altKey) {
            const time = performance.now()
            const prefix = (time - search.current.time < 600 ? search.current.prefix : '') + key.toLowerCase()
            search.current = { prefix, time }
            const i = options.findIndex(([, text]) => text.toLowerCase().startsWith(prefix))
            if (i >= 0) {
              if (open) highlight(i)
              else choose(i)
            }
          } else return
          e.preventDefault()
        }}
      >
        <span>{current}</span>
        <ChevronDown />
      </button>
      {open &&
        fallback &&
        createPortal(
          <div
            id={id}
            className="menu panel commands choiceMenu"
            ref={popup}
            role="listbox"
            aria-label={label}
            onPointerDown={(e) => e.stopPropagation()}
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) => e.stopPropagation()}
            onWheel={(e) => e.stopPropagation()}
          >
            {options.map(([k, text], i) => (
              <button
                type="button"
                className="row"
                key={k}
                id={id + '-' + i}
                value={k}
                tabIndex={-1}
                role="option"
                aria-selected={i === selected}
                data-highlight={active === i ? '' : undefined}
                onPointerMove={(e) => {
                  if (e.pointerType === 'mouse') highlight(i)
                }}
                onClick={() => choose(i)}
              >
                <span className="menuGlyph">{i === selected && <Check />}</span>
                <span className="commandLabel">{text}</span>
              </button>
            ))}
          </div>,
          host,
        )}
    </>
  )
}
type Face = { family: string; name: string; scripts: string[] }
const installed = new Map<string, Promise<Face[]>>()
// Chromium exposes this only in secure contexts. Keep the list in memory
// and read only family names, never the font files.
const fontWindow = window as Window & {
  queryLocalFonts?: () => Promise<{ family: string }[]>
}
async function browserFonts(): Promise<Face[]> {
  const names = new Set<string>()
  for (const { family } of await fontWindow.queryLocalFonts!()) {
    if (family.trim() && family.length <= 256 && !/[\x00-\x1f]/.test(family)) names.add(family)
  }
  return Array.from(names)
    .sort((a, b) => a.localeCompare(b))
    .map(fallback)
}
const defaults = [
  'Segoe UI',
  'Microsoft JhengHei',
  'Caveat',
  'Arial',
  'Consolas',
  'Georgia',
  'Times New Roman',
]
const samples: Record<string, string> = localized(() => ({
  [tr('Traditional Chinese')]: '字體',
  [tr('Simplified Chinese')]: '字体',
  [tr('Japanese')]: 'かな',
  [tr('Korean')]: '한글',
  [tr('English')]: 'Aa',
  [tr('Cyrillic')]: 'Яя',
  [tr('Arabic')]: 'عرب',
  [tr('Thai')]: 'ไทย',
  [tr('Greek')]: 'Ωβ',
  [tr('Hebrew')]: 'אב',
  [tr('Devanagari')]: 'अक',
}))
function fallback(family: string): Face {
  return {
    family,
    name:
      family === 'Microsoft JhengHei'
        ? tr('Microsoft JhengHei')
        : family === 'Caveat'
          ? tr('Caveat · Handwriting')
          : family,
    scripts:
      family === 'Microsoft JhengHei'
        ? [tr('Traditional Chinese'), tr('English')]
        : defaults.includes(family)
          ? [tr('English')]
          : [],
  }
}
export function FontChoice({ value, onChange }: { value: string; onChange: (s: string) => void }) {
  const [fonts, set] = useState<Face[]>([])
  const { open, setOpen, anchor, popup, host, id } = useDropdown()
  const [query, search] = useState('')
  const [hover, highlight] = useState(0)
  const language = document.documentElement.lang
  const canLoad = !desktop && typeof fontWindow.queryLocalFonts === 'function'
  const [loading, setLoading] = useState(false)
  const [failed, setFailed] = useState(false)
  async function loadFonts() {
    setLoading(true)
    setFailed(false)
    const rows = await browserFonts().catch(() => [])
    setLoading(false)
    setFailed(!rows.length)
    if (!rows.length) return
    installed.set(language, Promise.resolve(rows))
    set(rows)
    highlight(0)
    popup.current?.querySelector('input')?.focus({ preventScroll: true })
  }
  useEffect(() => {
    const pending =
      installed.get(language) ?? (desktop ? invoke<Face[]>('font_families').catch(() => []) : undefined)
    if (!pending) return
    installed.set(language, pending)
    let active = true
    void pending.then((rows) => {
      if (active) set(rows)
    })
    return () => {
      active = false
    }
  }, [language])
  const faces = useMemo(() => {
    const all = new Map(defaults.map((f) => [f, fallback(f)]))
    for (const face of fonts) all.set(face.family, face)
    if (!Array.from(all.values()).some((f) => f.family === value || f.name === value))
      all.set(value, fallback(value))
    return Array.from(all.values())
  }, [fonts, value])
  const current = faces.find((face) => face.family === value || face.name === value)!
  const filtered = useMemo(() => {
    const words = query.trim().toLowerCase().split(/\s+/)
    return faces.filter((f) => {
      const names = [f.name, f.family, ...f.scripts].join(' ').toLowerCase()
      return words.every((w) => names.includes(w))
    })
  }, [faces, query])
  function close() {
    setOpen(false)
  }
  function show() {
    if (open) return close()
    search('')
    highlight(faces.indexOf(current))
    setOpen(true)
    // Reuse an existing grant only when the user opens the font picker.
    // A fresh permission prompt still requires clicking Load local fonts.
    if (canLoad && !fonts.length && !loading && navigator.permissions) {
      void navigator.permissions
        .query({ name: 'local-fonts' as PermissionName })
        .then(({ state }) => {
          if (state === 'granted' && popup.current) void loadFonts()
        })
        .catch(() => {})
    }
  }
  function select(face?: Face) {
    if (!face) return
    close()
    onChange(face.family)
  }
  useLayoutEffect(() => {
    if (open) popup.current?.querySelector('input')?.focus({ preventScroll: true })
  }, [open])
  useLayoutEffect(() => {
    popup.current?.querySelector('[data-highlight]')?.scrollIntoView({ block: 'nearest' })
  }, [open, hover, query])
  return (
    <span className="fontChoice">
      <button
        type="button"
        ref={anchor}
        className="choice"
        aria-label={tr('Font')}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={show}
        onKeyDown={(e) => {
          if (['ArrowDown', 'ArrowUp', 'F4'].includes(e.key)) {
            e.stopPropagation()
            e.preventDefault()
            show()
          }
        }}
      >
        <span title={current.name}>{current.name}</span>
        <ChevronDown />
      </button>
      {open &&
        createPortal(
          <div
            className="fontMenu panel"
            ref={popup}
            onPointerDown={(e) => e.stopPropagation()}
            onWheel={(e) => e.stopPropagation()}
            onKeyDown={(e) => {
              e.stopPropagation()
              if (e.nativeEvent.isComposing) return
              if (e.key === 'Escape' || e.key === 'Tab') {
                close()
                anchor.current?.focus()
                e.preventDefault()
              }
              if (e.key === 'Enter' && e.target instanceof HTMLInputElement) {
                e.preventDefault()
                select(filtered[hover])
              }
              const step = ({ ArrowUp: -1, ArrowDown: 1, PageUp: -8, PageDown: 8 } as Record<string, number>)[
                e.key
              ]
              if (step) {
                e.preventDefault()
                highlight(Math.max(0, Math.min(filtered.length - 1, hover + step)))
              }
            }}
          >
            <label>
              <Search />
              <input
                autoComplete="off"
                aria-label={tr('Search fonts or languages')}
                placeholder={tr('Search fonts or languages')}
                value={query}
                onChange={(e) => {
                  search(e.target.value)
                  highlight(0)
                }}
              />
            </label>
            {canLoad && !fonts.length && (
              <>
                <button type="button" className="loadFonts" disabled={loading} onClick={loadFonts}>
                  {loading && <span aria-hidden="true" className="spin" />}
                  {tr('Load local fonts')}
                </button>
                {failed && (
                  <small role="status">{tr('Local fonts unavailable. Check site permissions.')}</small>
                )}
              </>
            )}
            <div className="fontList" id={id} role="listbox" aria-label={tr('Font preview')}>
              {filtered.map((f, i) => (
                <button
                  key={f.family}
                  type="button"
                  role="option"
                  aria-selected={f.family === current.family}
                  tabIndex={-1}
                  data-font={f.family}
                  data-highlight={hover === i ? '' : undefined}
                  title={[f.family, ...f.scripts].join(' · ')}
                  onPointerDown={(e) => e.preventDefault()}
                  onClick={() => select(f)}
                >
                  <div>{f.family === current.family && <Check />}</div>
                  <span style={{ fontFamily: fontFamily(f), fontWeight: f.family === 'Caveat' ? 600 : 400 }}>
                    {f.name}
                  </span>
                  <strong style={{ fontFamily: fontFamily(f) }}>
                    {samples[f.scripts.find((s) => query.includes(s)) ?? f.scripts[0]] ?? 'Aa'}
                  </strong>
                  <small>
                    {[...f.scripts]
                      .sort((a, b) => Number(query.includes(b)) - Number(query.includes(a)))
                      .slice(0, 2)
                      .join(' ') || tr('Other')}
                    {f.scripts.length > 2 ? ' +' + (f.scripts.length - 2) : ''}
                  </small>
                </button>
              ))}
              {!filtered.length && <div>{tr('No matching fonts')}</div>}
            </div>
          </div>,
          host,
        )}
    </span>
  )
}
