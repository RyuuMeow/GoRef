import { useShortcuts } from './ShortcutContext'
import { actionFor } from './shortcuts'
import { useLayoutEffect, useRef } from 'react'
export type Rename = { where: 'list' | 'canvas' | 'group' | 'project'; id: string; name: string }
export function InlineName({
  name,
  label,
  done,
  allowEmpty = false,
}: {
  name: string
  label: string
  allowEmpty?: boolean
  done: (s?: string) => void
}) {
  const { prefs } = useShortcuts()
  const el = useRef<HTMLInputElement>(null)
  const ended = useRef(false)
  useLayoutEffect(() => {
    el.current?.focus({ preventScroll: true })
    el.current?.select()
  }, [])
  function finish(save: boolean) {
    if (ended.current) return
    ended.current = true
    const next = el.current?.value.trim()
    done(save && (allowEmpty || next) && next !== name ? next : undefined)
  }
  return (
    <input
      className="inlineName"
      type="text"
      ref={el}
      maxLength={allowEmpty ? 160 : 120}
      defaultValue={name}
      aria-label={label}
      onPointerDown={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
      onBlur={() => finish(true)}
      onKeyDown={(e) => {
        e.stopPropagation()
        if (e.nativeEvent.isComposing) return
        if (e.key === 'Enter' || e.key === 'Escape') {
          e.preventDefault()
          finish(e.key === 'Enter')
        }
        const action = actionFor(prefs, e.nativeEvent)
        if ((e.ctrlKey || e.metaKey || e.altKey) && (action === 'save' || action === 'saveAs')) {
          const key = new KeyboardEvent('keydown', e.nativeEvent)
          e.preventDefault()
          finish(true)
          requestAnimationFrame(() => window.dispatchEvent(key))
        }
      }}
    />
  )
}
