import { useLayoutEffect, useRef } from 'react'
export type Rename = { where: 'list' | 'canvas' | 'group' | 'project'; id: string; name: string }
export function InlineName({
  name,
  label,
  done,
}: {
  name: string
  label: string
  done: (s?: string) => void
}) {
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
    done(save && next && next !== name ? next : undefined)
  }
  return (
    <input
      className="inlineName"
      type="text"
      ref={el}
      maxLength={120}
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
        if (e.ctrlKey && e.key.toLowerCase() === 's') {
          e.preventDefault()
          finish(true)
          requestAnimationFrame(() =>
            window.dispatchEvent(new KeyboardEvent('keydown', { key: 's', ctrlKey: true })),
          )
        }
      }}
    />
  )
}
