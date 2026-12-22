import { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react'
import { tr } from './i18n'
import { cardHeight, cardWidth, colorName, colorValues, pinCard, type ColorFormat } from './paint'
import { clamp, type Item, type Point } from './model'
import { cells, samplePixels, type ReadPixels } from './samplePixels'
import './colorSampler.css'

type Options = { formats: ColorFormat[]; width: number; height: number }
type Props = Options & {
  hold: number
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
  read?: ReadPixels
}
type Sample = ReturnType<ReadPixels> & { at: Point; touch: boolean }

function ColorInfo({ hex, formats }: { hex: string; formats: ColorFormat[] }) {
  const values = colorValues(hex)
  return (
    <div className="colorInfo">
      <div className="colorHeading">
        <span style={{ backgroundColor: hex }} />
        <strong>{tr(colorName(hex))}</strong>
      </div>
      {formats.map((key) => (
        <div className="colorValue" key={key}>
          <span>{key}</span>
          <b>{values[key]}</b>
        </div>
      ))}
    </div>
  )
}

export function PinInfo({ a, zoom, formats }: { a: Item; zoom: number; formats: ColorFormat[] }) {
  const card = pinCard(a, formats.length)
  return (
    <div
      className="sampleView pinInfo"
      style={{
        left: (card.x - a.x) * zoom,
        top: (card.y - a.y) * zoom,
        transform: 'scale(' + (card.w * zoom) / cardWidth + ')',
      }}
    >
      <ColorInfo hex={a.palette![0]} formats={formats} />
    </div>
  )
}

function SampleView({
  at,
  width,
  height,
  formats,
  hex,
  image,
  touch,
}: Options & Sample) {
  const lens = useRef<HTMLCanvasElement>(null)
  useLayoutEffect(() => {
    lens.current?.getContext('2d')?.putImageData(image, 0, 0)
  }, [image])
  const diameter = 143
  const h = Math.max(diameter, cardHeight(formats.length))
  const w = diameter + 12 + cardWidth
  const gap = touch ? 48 : 23
  const above = at.y > h + gap + 8
  const side = !touch && (width - at.x > w + gap + 8 || at.x > w + gap + 8)
  const reverse = side && width - at.x <= w + gap + 8
  const x = side ? (reverse ? at.x - gap - w : at.x + gap) : at.x - w / 2
  const y = side ? at.y - h / 2 : above ? at.y - h - gap : at.y + gap
  return (
    <div
      className="sampleView"
      role="status"
      style={{
        left: clamp(x, 8, width - w - 8),
        top: clamp(y, 8, height - h - 8),
        flexDirection: reverse ? 'row-reverse' : 'row',
      }}
    >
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
  function render(g: Gesture) {
    if (!g.read || current.current !== g) return
    try {
      const pixel = g.read(g.at)
      if (g.released) {
        clear()
        place.current(pixel.hex, g.at)
      } else if (g.active) {
        show({ ...pixel, at: g.at, touch: g.touch })
      }
    } catch {
      failed()
    }
  }
  useImperativeHandle(ref, () => ({
    start(board, at, touch) {
      clear()
      const g: Gesture = { at, start: at, active: false, released: false, touch, timer: 0 }
      current.current = g
      g.timer = window.setTimeout(() => {
        g.active = true
        render(g)
      }, props.hold)
      void samplePixels(board).then(
        (read) => {
          if (current.current !== g) return
          g.read = read
          if (g.released || g.active) render(g)
        },
        () => {
          if (current.current === g) failed()
        },
      )
    },
    move(at) {
      const g = current.current
      if (!g || g.released) return
      g.at = at
      if (!g.active && Math.hypot(at.x - g.start.x, at.y - g.start.y) > 7) g.active = true
      if (!g.active) return
      cancelAnimationFrame(frame.current)
      frame.current = requestAnimationFrame(() => render(g))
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
