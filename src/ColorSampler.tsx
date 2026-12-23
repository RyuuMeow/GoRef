import {
  forwardRef,
  useContext,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
} from 'react'
import { Check, Copy } from 'lucide-react'
import { tr } from './i18n'
import { PreviewZoom } from './Picture'
import { textZoom } from './rich'
import { colorName, colorValues, pinSize, pinWidth, type ColorFormat, type PinLabel } from './paint'
import { clamp, screen, type Item, type Point, type View } from './model'
import { cells, samplePixels, type Pixel } from './samplePixels'
import './colorSampler.css'

type Options = { formats: ColorFormat[]; width: number; height: number }
type Props = Options & {
  place: (hex: string, at: Point) => void
  notify: (text: string) => void
}
export type SamplerHandle = {
  start: (board: HTMLElement, at: Point, touch: boolean) => void
  move: (at: Point) => void
  end: (cancel: boolean, at?: Point) => void
}
type Gesture = {
  at: Point
  start: Point
  active: boolean
  touch: boolean
  timer: number
  released: boolean
  read: ReturnType<typeof samplePixels>
}
type Sample = Pixel & { at: Point; touch: boolean }

function updatePin(pin: Item, hex?: string) {
  if (!hex || pin.palette?.[0] === hex) return pin
  const prefix = tr('Color pin') + ' '
  const name = pin.name === prefix + pin.palette?.[0]?.toUpperCase() ? prefix + hex.toUpperCase() : pin.name
  return { ...pin, name, palette: [hex] }
}

// The translated list keeps its order during a drag. Read only the moved
// pins, at the snapped tips, ignoring their own markers and info cards.
export function startPinDrag(board: HTMLElement, items: Item[], moving: Set<string>, view: View) {
  const indices: number[] = []
  items.forEach((a, i) => {
    if (a.colorPin && moving.has(a.id)) indices.push(i)
  })
  if (!indices.length) return null
  const read = samplePixels(board, new Set(indices.map((i) => items[i].id)))
  const colors = new Map<string, string>()
  const { width, height } = board.getBoundingClientRect()
  return (list: Item[]) => {
    const result = list.slice()
    const pending: Promise<void>[] = []
    const delayed = new Map<string, string>()
    for (const i of indices) {
      const pin = list[i]
      const tip = screen({ x: pin.x + pin.w / 2, y: pin.y + pin.h }, view)
      if (tip.x < 0 || tip.y < 0 || tip.x >= width || tip.y >= height) continue
      try {
        const pixel = read(tip)
        if (pixel instanceof Promise) {
          pending.push(
            pixel.then(
              ({ hex }) => {
                delayed.set(pin.id, hex)
              },
              () => {},
            ),
          )
        } else colors.set(pin.id, pixel.hex)
      } catch {
        // Keep the last readable color over a protected or missing surface.
      }
      result[i] = updatePin(pin, colors.get(pin.id))
    }
    return {
      items: result,
      pending: pending.length
        ? Promise.all(pending).then(
            () => (current: Item[]) => current.map((a) => updatePin(a, delayed.get(a.id))),
          )
        : undefined,
    }
  }
}

type ColorInfoProps = {
  label?: PinLabel
  hex: string
  formats: ColorFormat[]
  style?: CSSProperties
  notify?: Props['notify']
}

function ColorInfo({ hex, formats, style, notify, label }: ColorInfoProps) {
  const compact = formats.length === 1
  const { w, h } = pinSize(formats, label && hex)
  const body = h - 8
  const values = colorValues(hex)
  const [copied, setCopied] = useState<ColorFormat>()
  const timer = useRef<number>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])

  async function copy(key: ColorFormat) {
    try {
      await navigator.clipboard.writeText(colorValues(hex, 'clipboard')[key])
      clearTimeout(timer.current)
      setCopied(key)
      timer.current = window.setTimeout(() => setCopied(undefined), 1200)
    } catch {
      notify?.(tr('Could not write to clipboard'))
    }
  }

  return (
    <div
      data-head={label?.head}
      data-below={label?.below || undefined}
      className={compact ? 'colorInfo compact' : 'colorInfo'}
      style={label ? { ...style, width: w, height: h } : style}
    >
      {label && (
        <svg className="capsulePin" viewBox={`0 0 ${w} ${h}`} aria-label={hex.toUpperCase()}>
          <path
            d={`M16 .5 H${w - 16} a15.5 15.5 0 0 1 15.5 15.5 V${body - 16}
              a15.5 15.5 0 0 1 -15.5 15.5 H25 Q23 ${body - 0.5} 21.5 ${body + 1}
              L16 ${h - 0.7} L6 ${body - 4.2} A15.5 15.5 0 0 1 .5 ${body - 16}
              V16 A15.5 15.5 0 0 1 16 .5 Z`}
          />
          <circle cx="16" cy={body - 16} r="11" fill={hex} stroke="#16191e40" />
        </svg>
      )}
      {!compact && (
        <div className="colorHeading">
          <strong>{tr(colorName(hex))}</strong>
        </div>
      )}
      {formats.map((key) => {
        const Icon = copied === key ? Check : Copy
        const content = (
          <>
            <span>{key}</span>
            {notify && <Icon aria-hidden="true" />}
            <b>{values[key]}</b>
          </>
        )
        return notify ? (
          <button
            type="button"
            className="colorValue"
            key={key}
            title={compact ? tr(colorName(hex)) + ' · ' + key : undefined}
            data-copied={copied === key || undefined}
            aria-label={tr('Copy') + ' ' + key + ' ' + values[key]}
            onClick={(e) => {
              // Board gestures activate this button on release. Ignore the extra
              // pointer click, but keep keyboard and read-only viewer clicks.
              if (!e.detail || e.currentTarget.closest('.viewer')) void copy(key)
            }}
          >
            {content}
          </button>
        ) : (
          <div className="colorValue" key={key}>
            {content}
          </div>
        )
      })}
    </div>
  )
}

export function PinInfo({
  a,
  zoom,
  formats,
  card,
  notify,
}: {
  card: PinLabel
  a: Item
  zoom: number
  formats: ColorFormat[]
  notify: Props['notify']
}) {
  const scale = a.w / pinWidth
  const live = useContext(PreviewZoom) ?? zoom
  return (
    <div className="sampleView pinInfo">
      <ColorInfo
        label={card}
        hex={a.palette![0]}
        formats={formats}
        style={textZoom(scale * zoom, scale * live)}
        notify={notify}
      />
    </div>
  )
}

function SampleView({ at, width, height, formats, hex, image, touch }: Options & Sample) {
  const lens = useRef<HTMLCanvasElement>(null)
  useLayoutEffect(() => {
    lens.current?.getContext('2d')?.putImageData(image, 0, 0)
  }, [image])
  // A single outline joins the lens to the readings. Mirror only the
  // outline at the right edge, never the pixels or their coordinates.
  const diameter = cells * 11
  const radius = (diameter + 9) / 2
  const h = 2 * radius
  // Reserve space for a full 14px reading without resizing as the color changes.
  const w = h + (formats.length === 1 ? pinSize(formats).w - pinWidth + 24 : formats.length ? 180 : 96)
  const half = formats.length <= 1 ? 21 : 22 + formats.length * 11
  const join = radius + Math.sqrt((radius - 0.5) ** 2 - half ** 2)
  const round = Math.min(half, 18)
  const gap = touch ? 48 : 23
  const scale = Math.min(1, (width - 16) / w, (height - 16) / h)
  const right = width - at.x >= w * scale + gap + 8
  const side = !touch && (right || at.x >= w * scale + gap + 8)
  const reverse = side && !right
  const above = at.y >= h * scale + gap + 8 || at.y > height / 2
  const x = side ? (reverse ? at.x - gap - w * scale : at.x + gap) : at.x - (w * scale) / 2
  const y = side ? at.y - (h * scale) / 2 : above ? at.y - h * scale - gap : at.y + gap
  return (
    <div
      className="sampleView liveSample"
      data-reverse={reverse || undefined}
      role="status"
      style={{
        left: clamp(x, 8, width - w * scale - 8),
        top: clamp(y, 8, height - h * scale - 8),
        width: w,
        height: h,
        transform: `scale(${scale})`,
      }}
    >
      <svg className="sampleOutline" viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
        <path
          d={`M${join} ${radius - half} H${w - round - 0.5}
            a${round} ${round} 0 0 1 ${round} ${round} v${2 * (half - round)}
            a${round} ${round} 0 0 1 ${-round} ${round} H${join}
            a${radius - 0.5} ${radius - 0.5} 0 1 1 0 ${-2 * half} Z`}
        />
      </svg>
      <div className="sampleLens" style={{ width: diameter, height: diameter }}>
        <canvas ref={lens} width={cells} height={cells} />
        <span />
      </div>
      <ColorInfo hex={hex} formats={formats} />
    </div>
  )
}

// Pointer-up can beat the asynchronous readback. Keep a pending click, but
// never turn a released preview or a cancelled pinch into a new object.
export const ColorSampler = forwardRef<SamplerHandle, Props>(function ColorSampler(props, ref) {
  const current = useRef<Gesture | undefined>(undefined)
  const place = useRef(props.place)
  useLayoutEffect(() => {
    place.current = props.place
  })
  const [sample, show] = useState<Sample>()
  const frame = useRef(0)

  function clear() {
    clearTimeout(current.current?.timer)
    cancelAnimationFrame(frame.current)
    frame.current = 0
    current.current = undefined
    show(undefined)
  }
  useEffect(() => {
    window.addEventListener('blur', clear)
    window.addEventListener('resize', clear)
    return () => {
      clear()
      window.removeEventListener('blur', clear)
      window.removeEventListener('resize', clear)
    }
  }, [])
  function failed() {
    clear()
    props.notify(tr('Cannot sample this area. Try a local image.'))
  }
  async function render(g: Gesture) {
    const at = g.at
    try {
      const result = g.read(at)
      const pixel = result instanceof Promise ? await result : result
      if (current.current !== g || at !== g.at) return
      if (g.released) {
        clear()
        place.current(pixel.hex, g.at)
      } else if (g.active) {
        show({ ...pixel, at: g.at, touch: g.touch })
      }
    } catch {
      if (current.current === g && at === g.at) failed()
    }
  }
  useImperativeHandle(ref, () => ({
    start(board, at, touch) {
      clear()
      const g: Gesture = {
        at,
        start: at,
        active: false,
        released: false,
        touch,
        timer: 0,
        read: samplePixels(board),
      }
      current.current = g
      g.timer = window.setTimeout(
        () => {
          g.active = true
          render(g)
        },
        touch ? 180 : 120,
      )
      // Read on press. Only the loupe waits for a hold, never a click.
      void render(g)
    },
    move(at) {
      const g = current.current
      if (!g || g.released) return
      g.at = at
      if (!g.active && Math.hypot(at.x - g.start.x, at.y - g.start.y) > 7) g.active = true
      if (!g.active) return
      clearTimeout(g.timer)
      // Keep one scheduled paint and sample its newest point. Replacing
      // the callback on every event can starve high-rate pens and mice.
      if (!frame.current)
        frame.current = requestAnimationFrame(() => {
          frame.current = 0
          if (current.current === g) void render(g)
        })
    },
    end(cancel, at) {
      const g = current.current
      if (!g || g.released) return
      if (cancel || !at || g.active) return clear()
      clearTimeout(g.timer)
      g.at = at
      g.released = true
      render(g)
    },
  }))
  return sample && <SampleView {...props} {...sample} />
})
