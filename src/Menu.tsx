import { webBuild } from './platform.ts'
import { listen } from '@tauri-apps/api/event'
import { glyphs, type Glyph } from './menuIcons.ts'
import { useState, useRef, useEffect } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { Check, ChevronRight } from 'lucide-react'
import { desktop } from './storage.ts'
import { clamp, type Point } from './model.ts'
import { menuColors } from './preferences.ts'

// The same command tree serves the canvas, library and title bar.
export type Command = [string, (() => void) | Command[], string?, boolean?, Glyph?, boolean?] | null
type MenuState = { rows: Command[]; at: Point; limit?: number; trigger?: HTMLElement }
const standardWidth = 232
const rowHeight = () => (webBuild && matchMedia('(any-pointer: coarse)').matches ? 40 : 28)
const menuHeight = (rows: Command[]) => {
  const height = rowHeight()
  return rows.reduce((n, c) => n + (c ? height : 7), 8)
}
export type NativeRow = [string, string, boolean, number | null, string]
export function prepare(lists: Command[][]) {
  const rows: NativeRow[] = []
  const actions: (undefined | (() => void))[] = []
  function visit(items: Command[], parent: number | null) {
    for (const c of items) {
      const i = rows.length
      if (!c) {
        rows.push(['', '', false, parent, ''])
        continue
      }
      const [label, action, hint, disabled, glyph, checked] = c
      rows.push([
        checked ? 'checked' : glyph === 'trash' ? 'danger' : 'item',
        label + (hint ? '\t' + hint : ''),
        !disabled,
        parent,
        glyph ?? '',
      ])
      if (Array.isArray(action)) visit(action, i)
      else if (!disabled) actions[i] = action
    }
  }
  const ranges = lists.map((list) => {
    const start = rows.length
    visit(list, null)
    return [start, rows.length]
  })
  return { rows, actions, ranges }
}
function SymbolIcon({ row }: { row: NonNullable<Command> }) {
  const Icon = row[5] ? Check : row[4] ? glyphs[row[4]] : null
  return Icon ? <Icon /> : null
}
function FloatingMenu({
  rows,
  at,
  close,
  belowTrigger,
  limit,
}: MenuState & { close: () => void; belowTrigger?: boolean }) {
  const [sub, show] = useState<MenuState | null>(null)
  const timer = useRef(0)
  useEffect(() => () => clearTimeout(timer.current), [])
  const wide = rows.some(
    (c) => c?.[4] === 'closeOthers' || c?.[2] === 'Ctrl+Shift+M' || (c?.[4] === 'image' && c[2]),
  )
  // Leave space for the localized "Reopen closed tab" and Ctrl+Shift+T.
  const reopen = webBuild && rows.some((c) => c?.[4] === 'recent' && c[2])
  const width = Math.min(innerWidth - 8, reopen ? 304 : wide ? 288 : standardWidth)
  const left = clamp(at.x, 4, innerWidth - width - 4)
  // On a short tablet a long menu should scroll, leaving its trigger tappable.
  const top = belowTrigger || limit !== undefined ? at.y : clamp(at.y, 4, innerHeight - menuHeight(rows) - 4)
  const maxHeight = belowTrigger ? innerHeight - top - 4 : limit
  return (
    <div role="menu" className="menu panel commands" style={{ left, top, width, maxHeight }}>
      {rows.map((r, i) =>
        r ? (
          <button
            key={i}
            className={'row ' + (r[4] === 'trash' ? 'danger' : '')}
            role="menuitem"
            disabled={r[3]}
            aria-haspopup={Array.isArray(r[1]) ? 'menu' : undefined}
            aria-expanded={Array.isArray(r[1]) ? sub?.rows === r[1] : undefined}
            onPointerEnter={(e) => {
              if (e.pointerType !== 'mouse') return
              const label = e.currentTarget.querySelector('.commandLabel')
              e.currentTarget.title =
                label && label.scrollWidth > label.clientWidth
                  ? [r[0], r[2]].filter(Boolean).join('    ')
                  : ''
              const box = e.currentTarget.getBoundingClientRect()
              clearTimeout(timer.current)
              const children = r[1]
              if (!Array.isArray(children) || r[3]) {
                show(null)
                return
              }
              timer.current = window.setTimeout(
                () =>
                  show(
                    Array.isArray(children) && !r[3]
                      ? {
                          rows: children,
                          at: {
                            x: box.right + 230 > innerWidth ? box.left - 230 : box.right,
                            y: box.top - 4,
                          },
                        }
                      : null,
                  ),
                95,
              )
            }}
            onClick={(e) => {
              clearTimeout(timer.current)
              if (Array.isArray(r[1])) {
                const box = e.currentTarget.getBoundingClientRect()
                const rows = r[1]
                show((current) =>
                  current?.rows === rows
                    ? null
                    : {
                        rows,
                        at: { x: box.right + 230 > innerWidth ? box.left - 230 : box.right, y: box.top - 4 },
                      },
                )
              } else {
                close()
                r[1]()
              }
            }}
          >
            <span className="menuGlyph">
              <SymbolIcon row={r} />
            </span>
            <span className="commandLabel">{r[0]}</span>
            <span className="spacer" />
            {Array.isArray(r[1]) ? <ChevronRight /> : <small>{r[2]}</small>}
          </button>
        ) : (
          <hr key={i} />
        ),
      )}
      {sub && <FloatingMenu {...sub} close={close} />}
    </div>
  )
}
// Alt shortcuts and fast clicks can open a menu mid-slide. Anchor both
// the popup and native hover targets to the bar's final position.
export function menuTabBounds(el: Element) {
  const { left, right, bottom } = el.getBoundingClientRect()
  const offset = el.closest('.floatingTitle')?.getBoundingClientRect().top ?? 0
  return { left, right, bottom: bottom - offset }
}
export function useMenu() {
  const [fallback, display] = useState<MenuState | null>(null)
  const [active, setActive] = useState(-1)
  const busy = useRef(false)
  const clear = () => {
    display(null)
    setActive(-1)
  }
  useEffect(() => {
    if (!desktop) return
    const un = listen<number>('menu-active', (e) => {
      if (busy.current) setActive(e.payload)
    })
    return () => void un.then((f) => f())
  }, [])
  useEffect(() => {
    if (!fallback) return
    const outside = (e: PointerEvent) => {
      // Let the trigger's click close its menu. Clearing on pointerdown would reopen it on click.
      if (fallback.trigger?.contains(e.target as Node)) return
      if ((e.target as Element).closest('.commands,.menuTrigger')) return
      e.stopPropagation()
      e.preventDefault()
      clear()
    }
    window.addEventListener('pointerdown', outside, true)
    window.addEventListener('resize', clear)
    window.addEventListener('blur', clear)
    return () => {
      window.removeEventListener('pointerdown', outside, true)
      window.removeEventListener('resize', clear)
      window.removeEventListener('blur', clear)
    }
  }, [fallback])
  function popup(list: Command[], anchor: Point | HTMLElement, bar?: Command[][], tab = -1, keyboard = false) {
    if (busy.current) return
    const trigger = anchor instanceof HTMLElement ? anchor : undefined
    if ((trigger && fallback?.trigger === trigger) || (tab >= 0 && active === tab)) {
      clear()
      return
    }
    setActive(tab)
    // A toolbar button opens an end-aligned context menu, clear of the
    // trigger. In short viewports scroll on whichever side has more room.
    let at: Point
    let limit: number | undefined
    if (anchor instanceof HTMLElement) {
      const position = anchor.getBoundingClientRect()
      const below = innerHeight - position.bottom - 10
      const above = position.top - 10
      const height = menuHeight(list)
      const down = below >= height || below >= above
      limit = Math.max(0, down ? below : above)
      at = {
        x: Math.round(clamp(position.right + 4 - standardWidth, 4, innerWidth - standardWidth - 4)),
        y: Math.round(down ? position.bottom + 6 : position.top - 6 - Math.min(height, limit)),
      }
    } else at = anchor
    const backup = () => display({ rows: list, at, limit, trigger })
    if (!desktop) return backup()
    const { rows, actions, ranges } = prepare(bar ?? [list])
    const tabs = bar
      ? Array.from(document.querySelectorAll('.menuTrigger'), (el, i) => {
          const r = menuTabBounds(el)
          return [r.left, 0, r.right, r.bottom, ...ranges[i]]
        })
      : []
    busy.current = true
    void invoke<number | null>('desktop_menu', {
      rows,
      ...at,
      ...menuColors(),
      tabs,
      active: tab >= 0 ? tab : null,
      keyboard,
    }).then(
      (i) => {
        busy.current = false
        clear()
        if (i !== null) actions[i]?.()
      },
      () => {
        busy.current = false
        backup()
      },
    )
  }
  return {
    popup,
    active,
    clear,
    body: fallback && (
      <FloatingMenu key={active} {...fallback} close={clear} belowTrigger={webBuild && active >= 0} />
    ),
  }
}
