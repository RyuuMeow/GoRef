import { useShortcuts } from './ShortcutContext'
import { webBuild } from './platform.ts'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Plus, Pin, X, Folder } from 'lucide-react'
import { tr } from './i18n.ts'
import { type Tab, type Tabs, type Grip, insertion, dragPreview, detached } from './tabs.ts'
import { desktop } from './storage.ts'
import { boardPreview } from './preview.ts'
import type { Command } from './Menu.tsx'
import type { Point } from './model.ts'
import './tabs.css'

const outside = (x: number, y: number) => y > 88 || y < 0 || x < 0 || x >= innerWidth

export function TabBar({ tabs, popup }: { tabs: Tabs; popup: (rows: Command[], p: Point) => void }) {
  const shortcuts = useShortcuts()
  const strip = useRef<HTMLDivElement>(null)
  const drag = useRef<{
    t: Tab
    key: string
    x: number
    y: number
    grip: Grip
    width: number
    moving: boolean
    stop?: () => void
  } | null>(null)
  const [mark, indicator] = useState<number>()
  const [ghost, shadow] = useState<{ x: number; y: number; text: string }>()
  const slot = useRef<HTMLSpanElement>(null)
  const timer = useRef(0)
  const [tip, tooltip] = useState<{ tab: Tab; x: number; img?: string }>()
  const at = tabs.dockAt ?? mark
  const views = tabs.views
  const projectTabs = tabs.enabled && !detached
  function showSlot() {
    const row = strip.current
    const marker = slot.current
    if (!row || !marker || at === undefined) return
    const before = row.querySelector<HTMLElement>('.before')
    const target = before ?? row.querySelector<HTMLElement>('.after')
    if (!target) return
    const edge = target.offsetLeft + (before ? 0 : target.offsetWidth) - row.scrollLeft
    marker.style.left = row.offsetLeft + Math.max(0, Math.min(row.clientWidth - 3, edge)) + 'px'
  }
  useLayoutEffect(showSlot)
  function clear() {
    clearTimeout(timer.current)
    tooltip(undefined)
  }
  function cancel() {
    drag.current?.stop?.()
    drag.current = null
    if (tabs.dragging) {
      tabs.dragging = false
      tabs.editor.refresh()
    }
    indicator(undefined)
    shadow(undefined)
  }
  function hint(t: Tab, x: number) {
    clear()
    if (drag.current) return
    timer.current = window.setTimeout(() => {
      const state = { tab: t, x: Math.max(4, Math.min(x, innerWidth - 228)) }
      tooltip(state)
      void boardPreview(t.sheet.board, t !== tabs.active)
        .then((img) => tooltip((prev) => (prev === state ? { ...state, img } : prev)))
        .catch(() => {})
    }, 520)
  }
  useLayoutEffect(() => {
    clear()
    const row = strip.current
    const el = row?.querySelector<HTMLElement>('[aria-selected=true]')
    if (el && row) {
      const d = el.offsetLeft - row.scrollLeft
      if (d < 0) row.scrollLeft += d
      if (d + el.offsetWidth > row.clientWidth) row.scrollLeft += d + el.offsetWidth - row.clientWidth
    }
  }, [tabs.active, tabs.activeKey, tabs.index, views.length])
  useEffect(() => {
    const blur = () => {
      clear()
      cancel()
    }
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && drag.current) {
        e.preventDefault()
        e.stopImmediatePropagation()
        cancel()
      }
    }
    window.addEventListener('blur', blur)
    window.addEventListener('keydown', escape, true)
    return () => {
      drag.current?.stop?.()
      tabs.dragging = false
      window.removeEventListener('keydown', escape, true)
      window.removeEventListener('blur', blur)
      clearTimeout(timer.current)
    }
  }, [])
  return (
    <div className="tabStrip" data-docking={tabs.dockAt !== undefined || undefined} onPointerLeave={clear}>
      <div
        className="tabScroller"
        role="tablist"
        aria-label={tr('Project tabs')}
        ref={strip}
        onScroll={showSlot}
        onWheel={(e) => {
          clear()
          e.currentTarget.scrollLeft += e.deltaY || e.deltaX
        }}
        onDoubleClick={(e) => {
          if (projectTabs && e.target === e.currentTarget) tabs.create()
        }}
      >
        {views.map(({ owner: t, key, title }, index) => {
          const { dirty, project, path } = t.sheet
          const selected = t === tabs.active && key === tabs.activeKey
          const canClose = !!key || projectTabs
          return (
            <div
              key={JSON.stringify([project, key])}
              data-box-tab={key || undefined}
              title={key ? t.sheet.title + ' / ' + title : undefined}
              className={
                'projectTab' +
                (at === index ? ' before' : '') +
                (index === views.length - 1 && at === index + 1 ? ' after' : '')
              }
              data-project={project}
              role="tab"
              tabIndex={selected ? 0 : -1}
              aria-selected={selected}
              aria-label={title}
              onPointerEnter={(e) => {
                if (!key && !e.buttons) hint(t, e.currentTarget.getBoundingClientRect().x)
              }}
              onPointerLeave={clear}
              onKeyDown={(e) => {
                if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
                  e.preventDefault()
                  tabs.selectView(t, key)
                }
              }}
              onPointerDown={(e) => {
                clear()
                if (tabs.busy || e.button === 2) return
                e.preventDefault()
                if (e.button === 1) {
                  canClose && tabs.closeView(t, key)
                  return
                }
                const r = e.currentTarget.getBoundingClientRect()
                drag.current = {
                  t,
                  key,
                  x: e.clientX,
                  y: e.clientY,
                  moving: false,
                  width: r.width,
                  grip: [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height],
                }
                e.currentTarget.setPointerCapture(e.pointerId)
              }}
              onPointerMove={(e) => {
                const d = drag.current
                if (
                  !d ||
                  d.t !== t ||
                  d.key !== key ||
                  !(e.buttons & 1) ||
                  (!d.moving && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 5)
                )
                  return
                if (!d.moving) {
                  d.moving = true
                  tabs.dragging = true
                  tabs.editor.refresh()
                  if (desktop) d.stop = dragPreview(t, d.grip, d.width, undefined, title)
                }
                const leaving =
                  desktop && !detached && (projectTabs || !!key) && outside(e.clientX, e.clientY)
                if (leaving) {
                  indicator(undefined)
                  return
                }
                const bar = strip.current!
                if (e.clientX < 20) bar.scrollLeft -= 16
                if (e.clientX > bar.getBoundingClientRect().right - 20) bar.scrollLeft += 16
                const pins = tabs.list.filter((t) => t.pinned).length
                const index = insertion(e.clientX)
                indicator(!key && t.pinned ? Math.min(pins, index) : Math.max(pins, index))
                if (!desktop)
                  shadow({ x: e.clientX - d.grip[0] * d.width, y: e.clientY - d.grip[1] * 28, text: title })
              }}
              onPointerCancel={cancel}
              onLostPointerCapture={cancel}
              onPointerUp={(e) => {
                const d = drag.current
                cancel()
                if (!d || e.button !== 0) return
                if (!d.moving) tabs.selectView(t, key)
                else if (desktop && !detached && (projectTabs || key) && outside(e.clientX, e.clientY))
                  void tabs.detach(t, [e.clientX, e.clientY, ...d.grip], false, key)
                else tabs.reorder(t, insertion(e.clientX), key)
              }}
              onContextMenu={(e) => {
                clear()
                e.preventDefault()
                if (!tabs.busy && canClose) popup(tabs.context(t, key), { x: e.clientX, y: e.clientY })
              }}
            >
              {key ? (
                <Folder className="tabPin" size={14} />
              ) : (
                t.pinned && <Pin className="tabPin" size={12} fill="currentColor" />
              )}
              <span>{title}</span>
              {dirty && (!webBuild || path) && <b>*</b>}
              {canClose && (
                <button
                  className="closeTab"
                  aria-label={tr('Close tab')}
                  title={tr('Close tab')}
                  onPointerDown={(e) => {
                    e.stopPropagation()
                    e.preventDefault()
                    if (e.button === 1) canClose && tabs.closeView(t, key)
                  }}
                  onClick={() => canClose && tabs.closeView(t, key)}
                >
                  <X size={14} />
                </button>
              )}
            </div>
          )
        })}
        {projectTabs && (
          <button
            className="plusTab"
            title={shortcuts.title('newTab', tr('New tab') + '  Ctrl+T')}
            aria-label={tr('New tab')}
            onClick={() => tabs.create()}
          >
            <Plus size={16} />
          </button>
        )}
      </div>
      {at !== undefined && <span ref={slot} className="tabSlot" aria-hidden="true" />}
      {ghost && (
        <span className="tabGhost panel" style={{ left: ghost.x, top: ghost.y }}>
          {ghost.text}
        </span>
      )}
      {tip && tabs.list.includes(tip.tab) && (
        <div role="tooltip" className="tabPreview panel" style={{ left: tip.x }}>
          <strong>{tip.tab.sheet.title}</strong>
          {webBuild ? (
            <small>
              {!tip.tab.sheet.path
                ? tr('Drafts are saved automatically in this browser')
                : tip.tab.sheet.dirty
                  ? tr('Unsaved changes. Save the project file manually.')
                  : tip.tab.sheet.path}
            </small>
          ) : (
            tip.tab.sheet.path && <small>{tip.tab.sheet.path}</small>
          )}
          {tip.img && <img alt="" src={'data:image/png;base64,' + tip.img} />}
        </div>
      )}
    </div>
  )
}
