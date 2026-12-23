import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { tr } from './i18n'
import type { AppPrefs } from './preferences'

type Props = {
  side: AppPrefs['toolbarSide']
  autoHide: boolean
  rail: RefObject<HTMLElement | null>
  configure: () => void
  children: ReactNode
}

export function ToolRail({ side, autoHide, rail, configure, children }: Props) {
  const [open, show] = useState(false)
  const handle = useRef<HTMLButtonElement>(null)
  const hold = useRef(0)
  const held = useRef(false)
  const touch = useRef(false)
  const hidden = autoHide && !open
  useEffect(() => () => clearTimeout(hold.current), [])

  useEffect(() => {
    if (!autoHide) return
    const nav = rail.current!
    const stage = nav.parentElement!
    let timer = 0
    function cancel() {
      clearTimeout(timer)
      timer = 0
    }
    function close() {
      cancel()
      show(false)
    }
    function leave() {
      if (open && !timer) timer = window.setTimeout(close, 200)
    }
    function move(e: PointerEvent) {
      // Never reveal over an in-progress stroke, pan or drag.
      if (e.pointerType === 'touch' || e.buttons) return
      const x = side === 'left' ? e.clientX : innerWidth - e.clientX
      // Match the title bar's 20px reveal zone. Keep the full rail reachable
      // while the pointer crosses from the edge to a tool.
      if (
        (x <= (open ? 70 : 20) && stage.contains(e.target as Node)) ||
        handle.current?.contains(e.target as Node)
      ) {
        cancel()
        if (!open) show(true)
      } else if (open) leave()
    }
    function outside(e: PointerEvent) {
      if (!nav.contains(e.target as Node)) close()
    }
    function key(e: KeyboardEvent) {
      if (e.key === 'Escape') close()
    }
    stage.addEventListener('pointerenter', move)
    window.addEventListener('pointermove', move, true)
    window.addEventListener('pointerdown', outside, true)
    window.addEventListener('keydown', key)
    window.addEventListener('blur', close)
    document.documentElement.addEventListener('pointerleave', leave)
    return () => {
      cancel()
      stage.removeEventListener('pointerenter', move)
      window.removeEventListener('pointermove', move, true)
      window.removeEventListener('pointerdown', outside, true)
      window.removeEventListener('keydown', key)
      window.removeEventListener('blur', close)
      document.documentElement.removeEventListener('pointerleave', leave)
    }
  }, [autoHide, open, rail, side])

  return (
    <>
      {hidden && (
        <button
          ref={handle}
          className="railHandle panel"
          data-side={side}
          aria-label={tr('Show toolbar')}
          title={tr('Show toolbar')}
          onClick={(e) => {
            show(true)
            if (!e.detail) requestAnimationFrame(() => rail.current?.querySelector('button')?.focus())
          }}
        >
          {side === 'left' ? <ChevronRight /> : <ChevronLeft />}
        </button>
      )}
      <nav
        className="panel rail"
        ref={rail}
        data-side={side}
        aria-hidden={hidden || undefined}
        inert={hidden}
        onContextMenu={(e) => {
          e.preventDefault()
          configure()
        }}
        onPointerDown={(e) => {
          held.current = false
          touch.current = e.pointerType !== 'mouse'
          if (e.pointerType === 'touch')
            hold.current = window.setTimeout(() => {
              held.current = true
              configure()
            }, 550)
        }}
        onPointerCancel={() => clearTimeout(hold.current)}
        onPointerUp={() => clearTimeout(hold.current)}
        onPointerLeave={() => clearTimeout(hold.current)}
        onClickCapture={(e) => {
          if (held.current) {
            e.preventDefault()
            e.stopPropagation()
          }
        }}
        onClick={() => {
          if (autoHide && touch.current) show(false)
        }}
      >
        {children}
      </nav>
    </>
  )
}
