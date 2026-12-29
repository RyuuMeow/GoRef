import { tr } from './i18n.ts'
import { useLayoutEffect, useRef, useState, type PointerEvent } from 'react'
import { Pipette, Copy, Check } from 'lucide-react'
import { Button, CloseButton } from './Media.tsx'
import { NumberField } from './NumberField.tsx'
import { clamp } from './model.ts'
import { hexOf, hsvOf, parseHex, rgbOf, toHex, type HSV } from './paint.ts'
import './picker.css'

export type ColorSession = {
  initial: string
  anchor: HTMLElement
  preview: (hex: string) => void
  close: (cancel?: boolean) => void
}

const EyeDropper = (
  window as Window & {
    EyeDropper?: new () => { open: () => Promise<{ sRGBHex: string }> }
  }
).EyeDropper

export function ColorPicker({ session }: { session: ColorSession }) {
  const { anchor: trigger, initial, close, preview } = session
  const picker = useRef<HTMLDivElement>(null)
  // Only fill colors include an alpha byte. Other pickers keep six-digit RGB.
  const withAlpha = initial.length === 9
  const originalAlpha = withAlpha ? parseInt(initial.slice(7), 16) : 255
  const [alpha, setAlpha] = useState(originalAlpha)
  const [hsv, setHSV] = useState(() => hsvOf(initial.slice(0, 7)))
  const [draft, type] = useState<string | null>(null)
  const [copied, copy] = useState(false)
  const hex = toHex(hsv),
    rgb = rgbOf(hex)
  const paint = (h: string, a: number) => (withAlpha ? h + a.toString(16).padStart(2, '0') : h)
  const current = paint(hex, alpha)
  const opacity = Math.round((alpha / 255) * 100)
  const changeOpacity = (v: number) => update(hsv, Math.round((v * 255) / 100))
  useLayoutEffect(() => {
    const el = picker.current!
    function place() {
      const { offsetWidth: w, offsetHeight: h } = el
      const anchor = trigger.getBoundingClientRect()
      const x = anchor.left + (anchor.width - w) / 2
      const below = anchor.bottom + 8,
        above = anchor.top - h - 8
      const choices = [
        { left: anchor.right + 8, top: anchor.top - 6, fits: anchor.right + 8 + w <= innerWidth - 6 },
        { left: anchor.left - 8 - w, top: anchor.top - 6, fits: anchor.left - 8 - w >= 6 },
        { left: x, top: below, fits: below + h <= innerHeight - 6 },
        { left: x, top: above, fits: above >= 6 },
      ]
      // Keep the QuickBar usable and anchor a palette edit to the exact cell.
      if (!trigger.hasAttribute('data-swatch')) choices.push(...choices.splice(0, 2))
      const { left, top } =
        choices.find((p) => p.fits) ??
        (anchor.left > innerWidth / 2
          ? { left: 6, top: anchor.top }
          : { left: innerWidth - w - 6, top: anchor.top })
      el.style.left = Math.round(clamp(left, 6, innerWidth - w - 6)) + 'px'
      el.style.top = Math.round(clamp(top, 6, innerHeight - h - 6)) + 'px'
    }
    place()
    el.focus({ preventScroll: true })
    const observer = new ResizeObserver(place)
    observer.observe(trigger)
    window.addEventListener('resize', place)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', place)
    }
  }, [trigger])
  function update(next: HSV, nextAlpha = alpha || 255) {
    setHSV(next)
    setAlpha(nextAlpha)
    copy(false)
    const value = paint(toHex(next), nextAlpha)
    if (value !== current) preview(value)
  }
  function setHex(c: string) {
    update(hsvOf(c, hsv.h))
  }
  function sample(e: PointerEvent<HTMLDivElement>) {
    const r = e.currentTarget.getBoundingClientRect()
    update({
      ...hsv,
      s: clamp((e.clientX - r.left) / r.width, 0, 1),
      v: clamp(1 - (e.clientY - r.top) / r.height, 0, 1),
    })
  }
  async function pick() {
    if (!EyeDropper) return
    try {
      const { sRGBHex } = await new EyeDropper().open()
      if (picker.current) setHex(sRGBHex)
    } catch {
      /* User dismissed the eyedropper. */
    }
  }
  function finishInput() {
    const value = draft && parseHex(draft, true)
    if (value) setHex(value)
    type(null)
  }
  return (
    <div
      className="pickerLayer"
      onPointerDown={(e) => {
        e.stopPropagation()
        if (e.target === e.currentTarget) {
          e.preventDefault()
          if (document.activeElement instanceof HTMLInputElement) document.activeElement.blur()
          close()
        }
      }}
    >
      <div
        className="colorPicker"
        ref={picker}
        role="dialog"
        aria-modal="true"
        aria-label={tr('Choose color')}
        tabIndex={-1}
        onKeyDownCapture={(e) => {
          if (e.nativeEvent.isComposing) return
          if (e.key === 'Escape') {
            e.preventDefault()
            e.stopPropagation()
            close(true)
          } else if (e.key === 'Enter' && !(e.target instanceof HTMLButtonElement)) {
            e.preventDefault()
            e.stopPropagation()
            if (e.target instanceof HTMLInputElement) e.target.blur()
            close()
          } else if (e.key === 'Tab') {
            const focusable = Array.from(
              e.currentTarget.querySelectorAll<HTMLElement>(
                'input,button:not([tabindex="-1"]):not(:disabled),[tabindex="0"]',
              ),
            )
            const i = focusable.indexOf(document.activeElement as HTMLElement)
            if (i === -1 || (e.shiftKey ? i === 0 : i === focusable.length - 1)) {
              e.preventDefault()
              focusable[e.shiftKey ? focusable.length - 1 : 0]?.focus()
            }
          }
        }}
      >
        <div className="pickerHead">
          <strong>{tr('Color')}</strong>
          {EyeDropper && (
            <Button title={tr('Pick a color from the screen')} onClick={pick}>
              <Pipette />
            </Button>
          )}
          <CloseButton title={tr('Close color picker')} onClick={() => close()} />
        </div>
        <div
          className="colorPlane"
          style={{ backgroundColor: 'hsl(' + hsv.h + ' 100% 50%)' }}
          tabIndex={0}
          role="group"
          aria-label={tr('Saturation and brightness')}
          onPointerDown={(e) => {
            if (e.button !== 0) return
            e.currentTarget.focus()
            e.currentTarget.setPointerCapture(e.pointerId)
            sample(e)
          }}
          onPointerMove={(e) => {
            if (e.currentTarget.hasPointerCapture(e.pointerId)) sample(e)
          }}
          onKeyDown={(e) => {
            if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return
            e.preventDefault()
            const step = e.shiftKey ? 0.1 : 0.01
            update({
              ...hsv,
              s: clamp(hsv.s + (e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0), 0, 1),
              v: clamp(hsv.v + (e.key === 'ArrowDown' ? -step : e.key === 'ArrowUp' ? step : 0), 0, 1),
            })
          }}
        >
          <i style={{ left: hsv.s * 100 + '%', top: (1 - hsv.v) * 100 + '%', backgroundColor: hex }} />
        </div>
        <input
          type="range"
          aria-label={tr('Hue')}
          className="hueBar"
          min={0}
          max={360}
          value={Math.round(hsv.h)}
          onChange={(e) => update({ ...hsv, h: +e.target.value })}
        />
        {withAlpha && (
          <div className="fillControls">
            <button
              title={tr('No fill')}
              aria-label={tr('No fill')}
              aria-pressed={alpha === 0}
              onClick={() => changeOpacity(0)}
            >
              <span className="fillSwatch emptyFill" />
            </button>
            <input
              type="range"
              className="opacityBar"
              aria-label={tr('Opacity')}
              min={0}
              max={100}
              value={opacity}
              style={{ '--fill': hex } as React.CSSProperties}
              onChange={(e) => changeOpacity(+e.target.value)}
            />
            <NumberField
              name={tr('Opacity')}
              lo={0}
              hi={100}
              unit="%"
              value={opacity}
              change={changeOpacity}
            />
          </div>
        )}
        <div className="pickerValues">
          <div className="colorPair">
            <button
              aria-label={tr('Reset to original color')}
              title={tr('Reset to original color ') + initial}
              onClick={() => update(hsvOf(initial.slice(0, 7)), originalAlpha)}
              style={{ background: initial }}
            />
            <span title={current} style={{ background: current }} />
          </div>
          <label className="pickerHex">
            <span>#</span>
            <input
              aria-label={tr('HEX color code')}
              value={draft ?? hex.slice(1).toUpperCase()}
              spellCheck={false}
              onFocus={(e) => e.target.select()}
              onChange={(e) => {
                const s = e.target.value.trim().replace(/^#/, '')
                if (!/^[0-9a-f]{0,6}$/i.test(s)) return
                type(s.toUpperCase())
                const v = parseHex(s)
                if (v) setHex(v)
              }}
              onBlur={finishInput}
            />
          </label>
          <Button
            title={tr('Copy color code')}
            onClick={() =>
              void navigator.clipboard.writeText(hex.toUpperCase()).then(
                () => copy(true),
                () => copy(false),
              )
            }
          >
            {copied ? <Check /> : <Copy />}
          </Button>
        </div>
        <div className="pickerChannels">
          {['R', 'G', 'B'].map((c, i) => (
            <div key={c} data-channel={c}>
              <NumberField
                name={[tr('Red'), tr('Green'), tr('Blue')][i]}
                lo={0}
                hi={255}
                value={rgb[i]}
                change={(v) => {
                  const next = rgbOf(hex)
                  next[i] = v
                  setHex(hexOf(next))
                }}
              />
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
