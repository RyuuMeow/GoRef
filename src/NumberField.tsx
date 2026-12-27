import { tr } from './i18n.ts'
import { useRef, useState, type PointerEvent } from 'react'
import { MoveHorizontal, ChevronUp, ChevronDown, type LucideIcon } from 'lucide-react'
import { clamp } from './model.ts'
import './number.css'

type Props = {
  name: string
  value: number
  lo: number
  hi: number
  change: (value: number) => void
  step?: number
  unit?: string
  auto?: boolean
  icon?: LucideIcon
}

// Keep the typed string separate, so an empty field or a partially typed
// multi-digit value doesn't snap to the minimum before the user is done.
export function NumberField({ name, value, lo, hi, change, step = 1, unit, auto, icon: Icon }: Props) {
  const input = useRef<HTMLInputElement>(null)
  const editStart = useRef(value)
  const [draft, setDraft] = useState<string | null>(null)
  const drag = useRef<{ id: number; x: number; start: number; moved: boolean } | null>(null)
  const [scrub, setScrub] = useState(false)
  const normalize = (n: number) => clamp(lo + Math.round((n - lo) / step) * step, lo, hi)
  function apply(n: number) {
    const v = normalize(n)
    if (v !== value) change(v)
  }
  function finish() {
    if (draft !== null && draft !== '' && draft !== String(value)) apply(Number(draft))
    setDraft(null)
  }
  function stop(e: PointerEvent<HTMLDivElement>, cancel = false) {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    drag.current = null
    setScrub(false)
    if (cancel) {
      apply(d.start)
      return
    }
    if (!d.moved) {
      input.current?.focus({ preventScroll: true })
      input.current?.select()
    }
  }
  return (
    <div
      className={'numberField' + (scrub ? ' scrubbing' : '') + (Icon ? ' prefix' : '')}
      onWheel={(e) => {
        if (!e.deltaY) return
        e.stopPropagation()
        const n = normalize(value + (e.deltaY < 0 ? step : -step) * (e.shiftKey ? 10 : 1))
        if (draft !== null) setDraft(String(n))
        apply(n)
      }}
      onPointerDown={(e) => {
        if (e.button !== 0 || drag.current || (e.target as HTMLElement).closest('button')) return
        if (e.target === input.current && document.activeElement === input.current) return
        e.preventDefault()
        if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
        drag.current = { id: e.pointerId, x: e.clientX, start: value, moved: false }
        e.currentTarget.setPointerCapture(e.pointerId)
      }}
      onPointerMove={(e) => {
        const d = drag.current
        if (!d || e.pointerId !== d.id) return
        const dx = e.clientX - d.x
        if (!d.moved && Math.abs(dx) < 3) return
        d.moved = true
        setScrub(true)
        apply(d.start + Math.round(dx / 3) * step * (e.shiftKey ? 10 : 1))
      }}
      onPointerUp={(e) => stop(e)}
      onPointerCancel={(e) => stop(e, true)}
      onLostPointerCapture={(e) => stop(e, true)}
    >
      {Icon && (
        <span className="numberHandle">
          <Icon />
          <MoveHorizontal />
        </span>
      )}
      <input
        ref={input}
        role="spinbutton"
        type="text"
        inputMode="numeric"
        aria-label={name}
        aria-valuenow={value}
        aria-valuemin={lo}
        aria-valuemax={hi}
        aria-valuetext={auto && !value ? tr('Auto') : value + (unit ?? '')}
        value={draft ?? (auto && !value ? tr('Auto') : String(value))}
        onFocus={(e) => {
          editStart.current = value
          setDraft(String(value))
          const el = e.currentTarget
          requestAnimationFrame(() => {
            if (document.activeElement === el) el.select()
          })
        }}
        onBlur={finish}
        onChange={(e) => {
          const s = e.target.value
          if (!/^\d{0,6}$/.test(s)) return
          setDraft(s)
          if (s !== '' && +s >= lo && +s <= hi && normalize(+s) === +s) apply(+s)
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.stopPropagation()
            e.preventDefault()
            e.currentTarget.blur()
            change(editStart.current)
          } else if (e.key === 'Enter') {
            e.preventDefault()
            e.stopPropagation()
            e.currentTarget.blur()
          } else if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown'].includes(e.key)) {
            e.preventDefault()
            e.stopPropagation()
            const n = normalize(
              value +
                (e.key.endsWith('Up') ? 1 : -1) * step * (e.shiftKey || e.key.startsWith('Page') ? 10 : 1),
            )
            setDraft(String(n))
            apply(n)
          }
        }}
      />
      {unit && <span className="numberUnit">{unit}</span>}
      <span className="numberSteps">
        {([1, -1] as const).map((dir) => (
          <button
            key={dir}
            tabIndex={-1}
            type="button"
            aria-label={(dir === 1 ? tr('Increase') : tr('Decrease')) + name}
            disabled={dir === 1 ? value >= hi : value <= lo}
            onPointerDown={(e) => e.preventDefault()}
            onClick={(e) => {
              const n = normalize(value + dir * step * (e.shiftKey ? 10 : 1))
              if (draft !== null) setDraft(String(n))
              apply(n)
            }}
          >
            {dir === 1 ? <ChevronUp /> : <ChevronDown />}
          </button>
        ))}
      </span>
    </div>
  )
}
