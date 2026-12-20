import { tr, localized } from './i18n.ts'
import { menuColors } from './preferences.ts'
import { invoke } from '@tauri-apps/api/core'
import { ChevronDown } from 'lucide-react'
import { desktop } from './storage.ts'
import { useState, useEffect, useRef, useLayoutEffect, useMemo } from 'react'
import { createPortal } from 'react-dom'
import { Check, Search } from 'lucide-react'
import { fontFamily } from './rich.ts'
import './font.css'

type Props = {
  menuWidth?: number
  label: string
  value: string
  options: [string, string][]
  onChange: (value: string) => void
}
export function Choice({ label, value, options, onChange, menuWidth }: Props) {
  const [fallback, setFallback] = useState(!desktop)
  const [open, setOpen] = useState(false)
  async function show(button: HTMLButtonElement) {
    if (open) return
    setOpen(true)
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
  if (fallback)
    return (
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map(([k, text]) => (
          <option value={k} key={k}>
            {text}
          </option>
        ))}
      </select>
    )
  return (
    <button
      type="button"
      aria-label={label}
      title={options.find(([k]) => k === value)?.[1]}
      aria-haspopup="menu"
      aria-expanded={open}
      className="choice"
      onClick={(e) => void show(e.currentTarget)}
      onKeyDown={(e) => {
        if (['ArrowDown', 'ArrowUp', 'F4'].includes(e.key)) {
          e.preventDefault()
          e.stopPropagation()
          void show(e.currentTarget)
        }
      }}
    >
      <span>{options.find(([k]) => k === value)?.[1] ?? options[0]?.[1]}</span>
      <ChevronDown />
    </button>
  )
}
type Face = { family: string; name: string; scripts: string[] }
const installed = new Map<string, Promise<Face[]>>()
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
  const [pos, place] = useState<DOMRect>()
  const [query, search] = useState('')
  const [hover, highlight] = useState(0)
  const anchor = useRef<HTMLButtonElement>(null),
    popup = useRef<HTMLDivElement>(null)
  const language = document.documentElement.lang
  useEffect(() => {
    if (!desktop) return
    const pending = installed.get(language) ?? invoke<Face[]>('font_families').catch(() => [])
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
    place(undefined)
  }
  function show() {
    if (pos) return close()
    search('')
    highlight(faces.indexOf(current))
    place(anchor.current!.getBoundingClientRect())
  }
  function select(face?: Face) {
    if (!face) return
    close()
    onChange(face.family)
  }
  useLayoutEffect(() => {
    if (!pos) return
    popup.current?.querySelector('input')?.focus({ preventScroll: true })
    const outside = (e: PointerEvent) => {
      if (!anchor.current?.contains(e.target as Node) && !popup.current?.contains(e.target as Node)) close()
    }
    document.addEventListener('pointerdown', outside, true)
    window.addEventListener('resize', close)
    window.addEventListener('blur', close)
    return () => {
      document.removeEventListener('pointerdown', outside, true)
      window.removeEventListener('resize', close)
      window.removeEventListener('blur', close)
    }
  }, [pos])
  useLayoutEffect(() => {
    popup.current?.querySelector('[data-highlight]')?.scrollIntoView({ block: 'nearest' })
  }, [pos, hover, query])
  const below = pos ? innerHeight - pos.bottom : 0
  const down = pos && (below >= 345 || below > pos.top)
  return (
    <span className="fontChoice">
      <button
        type="button"
        ref={anchor}
        className="choice"
        aria-label={tr('Font')}
        aria-haspopup="listbox"
        aria-expanded={!!pos}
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
      {pos &&
        createPortal(
          <div
            className="fontMenu panel"
            ref={popup}
            style={{
              left: Math.max(6, Math.min(innerWidth - 342, pos.left)),
              ...(down ? { top: pos.bottom + 3 } : { bottom: innerHeight - pos.top + 3 }),
              maxHeight: Math.min(342, (down ? below : pos.top) - 10),
            }}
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
              if (e.key === 'Enter') {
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
            <div className="fontList" role="listbox" aria-label={tr('Font preview')}>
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
          document.body,
        )}
    </span>
  )
}
