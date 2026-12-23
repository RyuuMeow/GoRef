import { useRef, useState, useLayoutEffect, type PointerEvent, type ReactNode } from 'react'
import { clamp } from './model.ts'
const key = 'goref-library-frame'
type Frame = { w: number; h: number; x: number; y: number }
function read(): Frame {
  try {
    const v = JSON.parse(localStorage.getItem(key) ?? 'null')
    if (v && [v.w, v.h, v.x, v.y].every(Number.isFinite)) return v
  } catch {}
  return { w: 262, h: 464, x: 1, y: 0 }
}
// x and y are relative to the available travel, not the window dimensions.
// Resizing the main window never overwrites the user's preferred panel size.
export function LibraryFrame({ children, rightRail }: { children: ReactNode; rightRail: boolean }) {
  const el = useRef<HTMLElement>(null)
  const [area, resize] = useState({ w: innerWidth, h: innerHeight - 28 })
  const [saved, set] = useState(read)
  const drag = useRef<{
    id: number
    dir: string
    mx: number
    my: number
    before: Frame
    frame: Frame
    last: Frame
  } | null>(null)
  useLayoutEffect(() => {
    const stage = el.current!.parentElement!
    const observer = new ResizeObserver(() => resize({ w: stage.clientWidth, h: stage.clientHeight }))
    observer.observe(stage)
    return () => observer.disconnect()
  }, [])
  const inset = Math.min(58, Math.max(0, area.w - 266))
  const aw = area.w - 16 - inset,
    ah = area.h - 16
  const width = clamp(saved.w, 250, aw),
    height = clamp(saved.h, 242, ah)
  const x = Math.round(clamp(saved.x, 0, 1) * (aw - width)),
    y = Math.round(clamp(saved.y, 0, 1) * (ah - height))
  const stop = (e: PointerEvent, cancel = false) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    drag.current = null
    if (cancel) set(d.before)
    else localStorage.setItem(key, JSON.stringify(d.last))
  }
  return (
    <aside
      ref={el}
      className="library panel"
      style={{ left: x + 8 + (rightRail ? 0 : inset), top: y + 8, width, height }}
      onPointerDown={(e) => {
        const t = e.target as HTMLElement
        if (e.button !== 0 || t.closest('button,input,select') || drag.current) return
        const dir = t.dataset.edge ?? (t.closest('.title') ? 'move' : '')
        if (!dir) return
        e.preventDefault()
        drag.current = {
          id: e.pointerId,
          dir,
          mx: e.clientX,
          my: e.clientY,
          before: saved,
          frame: { x, y, w: width, h: height },
          last: saved,
        }
        e.currentTarget.setPointerCapture(e.pointerId)
        e.currentTarget.style.cursor = dir === 'move' ? 'move' : dir + '-resize'
      }}
      onPointerMove={(e) => {
        const d = drag.current
        if (!d || d.id !== e.pointerId) return
        const { frame: f, dir } = d,
          dx = e.clientX - d.mx,
          dy = e.clientY - d.my
        let { x, y, w, h } = f
        if (dir === 'move') {
          x = clamp(x + dx, 0, aw - w)
          y = clamp(y + dy, 0, ah - h)
        } else {
          if (dir.includes('e')) w = clamp(w + dx, 250, aw - x)
          if (dir.includes('s')) h = clamp(h + dy, 242, ah - y)
          if (dir.includes('w')) {
            x = clamp(x + dx, 0, x + w - 250)
            w = f.w + f.x - x
          }
          if (dir.includes('n')) {
            y = clamp(y + dy, 0, y + h - 242)
            h = f.h + f.y - y
          }
        }
        d.last = {
          x: aw > w ? x / (aw - w) : d.before.x,
          y: ah > h ? y / (ah - h) : d.before.y,
          w: dir !== 'move' && /[we]/.test(dir) ? w : d.before.w,
          h: dir !== 'move' && /[ns]/.test(dir) ? h : d.before.h,
        }
        set(d.last)
      }}
      onPointerUp={(e) => stop(e)}
      onPointerCancel={(e) => stop(e, true)}
      onLostPointerCapture={(e) => {
        e.currentTarget.style.cursor = ''
        stop(e, true)
      }}
    >
      {children}
      {['n', 's', 'w', 'e', 'sw', 'nw', 'ne', 'se'].map((edge) => (
        <div key={edge} data-edge={edge} className={'stretch ' + edge} style={{ cursor: edge + '-resize' }} />
      ))}
    </aside>
  )
}
