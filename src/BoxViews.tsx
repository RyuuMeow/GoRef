import { useLayoutEffect, useRef, useState } from 'react'
import { Folder, FolderOpen, LayoutGrid, PanelsTopLeft } from 'lucide-react'
import { tr } from './i18n'
import { Button, CloseButton, Thumbnail } from './Media'
import { clamp, type Item, type Rect } from './model'
import type { BoxViews } from './tabs'
import type { BoxOpenMode } from './preferences'
import './boxViews.css'

export function BoxTabs({
  views,
  moveOut,
  boxes,
  change,
  close,
}: {
  views: BoxViews
  moveOut?: React.ReactNode
  boxes: Map<string, Item>
  change: (key: string) => void
  close: (key: string) => void
}) {
  const strip = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    strip.current
      ?.querySelector('[aria-selected="true"]')
      ?.scrollIntoView({ inline: 'nearest', block: 'nearest' })
  }, [views.active])
  return (
    <div className="boxTabs panel" role="tablist" aria-label={tr('Box tabs')} ref={strip}>
      {[...views.positions.keys()].map((key) => {
        const label = key ? boxes.get(key)?.name : tr('Main canvas')
        if (!label) return null
        return (
          <div key={key} className={views.active === key ? 'current' : ''}>
            <button
              role="tab"
              title={label}
              aria-selected={views.active === key}
              onClick={() => change(key)}
              onAuxClick={(e) => {
                if (key && e.button === 1) close(key)
              }}
            >
              {key ? <Folder /> : <LayoutGrid />}
              <span>{label}</span>
            </button>
            {key && <CloseButton title={tr('Close tab') + ' – ' + label} onClick={() => close(key)} />}
          </div>
        )
      })}
      {moveOut}
    </div>
  )
}

// Render only the first rows until the user scrolls. The contents still
// belong to the same Box. Nothing is inserted into the parent canvas.
export function BoxExpansion({
  box,
  contents,
  anchor,
  width,
  height,
  open,
  locate,
  close,
}: {
  box: Item
  contents: Item[]
  anchor: Rect
  width: number
  height: number
  open: (mode: BoxOpenMode) => void
  locate: (item: Item) => void
  close: () => void
}) {
  const [limit, setLimit] = useState(32)
  const w = clamp(anchor.w, 304, Math.min(width - 24, 472))
  const left = clamp(anchor.x + (anchor.w - w) / 2, 12, width - w - 12)
  const top = clamp(anchor.y + anchor.h + 8, 10, height - 166)
  if (anchor.x + anchor.w < 0 || anchor.x > width || anchor.y + anchor.h < 0 || anchor.y > height) return null
  return (
    <section
      className="boxExpansion panel"
      style={{ left, top, width: w, maxHeight: Math.min(346, height - top - 12) }}
      aria-label={box.name}
    >
      <div className="boxExpansionHead">
        <strong title={box.name}>{box.name}</strong>
        <span>{contents.length + tr(' items')}</span>
        <Button title={tr('Enter Box')} onClick={() => open('page')}>
          <FolderOpen />
        </Button>
        <Button title={tr('Open in separate tab')} onClick={() => open('tab')}>
          <PanelsTopLeft />
        </Button>
        <CloseButton title={tr('Collapse preview')} onClick={close} />
      </div>
      {contents.length ? (
        <div
          className="boxGrid"
          onScroll={({ currentTarget: el }) => {
            if (limit < contents.length && el.scrollTop + el.clientHeight + 120 >= el.scrollHeight)
              setLimit(limit + 32)
          }}
        >
          {contents.slice(0, limit).map((a) => (
            <button key={a.id} onClick={() => locate(a)} title={a.name}>
              <Thumbnail a={a} />
              <span>{a.name}</span>
            </button>
          ))}
        </div>
      ) : (
        <p>{tr('This Box is empty')}</p>
      )}
    </section>
  )
}
