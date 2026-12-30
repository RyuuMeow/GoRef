import { tr } from '../i18n.ts'
import { Choice } from '../Choice'
import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { pt, zoom, type Point, type View } from '../model'
import { FolderOpen } from 'lucide-react'
import { Toggle } from '../SettingsToggle'

export function useMatch(query: string, onEnter?: () => void) {
  const enter = useRef(onEnter)
  enter.current = onEnter
  const [value, set] = useState(() => matchMedia(query).matches)
  useEffect(() => {
    const media = matchMedia(query)
    const refresh = () => {
      if (media.matches) enter.current?.()
      set(media.matches)
    }
    set(media.matches)
    media.addEventListener('change', refresh)
    return () => media.removeEventListener('change', refresh)
  }, [query])
  return value
}
export function useScreen(onEnter?: () => void) {
  return useMatch('(max-width: 599px), (max-height: 519px)', onEnter)
}
export function OpenButton({ open }: { open: () => void }) {
  return (
    <button
      className="openBoard panel"
      aria-label={tr('Open project')}
      title={tr('Open project')}
      onClick={open}
    >
      <FolderOpen />
    </button>
  )
}
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
export function pair(points: Map<number, Point>) {
  const [a, b] = points.values()
  return { center: pt((a.x + b.x) / 2, (a.y + b.y) / 2), span: Math.max(1, distance(a, b)) }
}
export function centroid(points: Map<number, Point>) {
  let x = 0,
    y = 0
  for (const p of points.values()) {
    x += p.x
    y += p.y
  }
  return pt(x / points.size, y / points.size)
}
export type Tap = { time: number; p: Point; count: number }
// Only match completed taps. A three-finger tap also passes through two
// contacts as fingers land or lift, so counting during that transition can undo.
export function historyTap(
  previous: Tap | undefined,
  points: Map<number, Point>,
  started: number,
  history?: (redo: boolean) => void,
): Tap | undefined {
  const time = performance.now()
  const count = points.size
  if (!history || (count !== 2 && count !== 3) || time - started >= 310) return
  const p = centroid(points)
  if (previous?.count === count && time - previous.time < 380 && distance(p, previous.p) < 80) {
    history(count === 3)
    return
  }
  return { time, count, p }
}
type PE = PointerEvent<HTMLDivElement>
type Input = {
  project: string
  view: View
  local: (e: PE) => Point
  hit: (e: PE) => string | undefined
  setView: (v: View) => void
  history: (redo: boolean) => void
  begin: (type: 'move' | 'pan' | 'box', start: Point) => void
  hold: (id: string | undefined, p: Point) => void
  tap: (id: string | undefined, twice: boolean, el: HTMLElement) => void
  down: (e: PE) => void
  move: (e: PE) => void
  end: (cancel: boolean, p?: Point, shift?: boolean) => void
  editing: boolean
  disabled: boolean
  viewer: boolean
  locked: boolean
  panWhenLocked: boolean
  tool: string
  place?: (p: Point) => void
  dragTopic: (id: string, el: HTMLElement, start: Point) => boolean
  movable: (id: string) => boolean
}
type State = {
  start: Point
  time: number
  id?: string
  el: HTMLElement
  mode: 'pending' | 'native' | 'consumed' | 'multi' | 'drag'
  twice: boolean
  candidate: boolean
  base?: ReturnType<typeof pair>
  view: View
  original: Map<number, Point>
  released: boolean
}
const optionsKey = 'goref-touch'
function read() {
  try {
    const p = JSON.parse(localStorage.getItem(optionsKey) || '{}')
    return {
      hold: [350, 450, 600, 800].includes(p.hold) ? Number(p.hold) : 450,
      pencil: !!p.pencil,
      history: p.history !== false,
    }
  } catch {
    return { hold: 450, pencil: false, history: true }
  }
}
export function useTouch(input: Input) {
  const [options, setOptions] = useState(read)
  const [movingView, setMovingView] = useState(false)
  function configure(change: Partial<typeof options>) {
    const next = { ...options, ...change }
    setOptions(next)
    try {
      localStorage.setItem(optionsKey, JSON.stringify(next))
    } catch {}
  }
  const points = useRef(new Map<number, Point>()).current
  const state = useRef<State>(undefined)
  const timeout = useRef<number>(undefined)
  const last = useRef<Tap>(undefined)
  // A touch release can synthesize a click on a menu that appeared under
  // the finger. Suppress only that compatibility click, not the next tap.
  const suppress = useRef(0)
  useEffect(() => {
    const arm = () => {
      suppress.current = 0
    }
    const ignore = (e: MouseEvent) => {
      if (e.detail && performance.now() < suppress.current) {
        e.preventDefault()
        e.stopImmediatePropagation()
      }
    }
    window.addEventListener('pointerdown', arm, true)
    window.addEventListener('click', ignore, true)
    window.addEventListener('dblclick', ignore, true)
    return () => {
      window.removeEventListener('pointerdown', arm, true)
      window.removeEventListener('click', ignore, true)
      window.removeEventListener('dblclick', ignore, true)
    }
  }, [])
  const pen = useRef<number>(undefined)
  const resetTimer = () => {
    clearTimeout(timeout.current)
    timeout.current = undefined
  }
  const reset = () => {
    resetTimer()
    setMovingView(false)
    if (state.current || pen.current !== undefined) input.end(true)
    pen.current = undefined
    state.current = last.current = undefined
    points.clear()
  }
  useEffect(() => {
    reset()
    window.addEventListener('blur', reset)
    window.addEventListener('resize', reset)
    document.addEventListener('visibilitychange', reset)
    return () => {
      resetTimer()
      window.removeEventListener('blur', reset)
      window.removeEventListener('resize', reset)
      document.removeEventListener('visibilitychange', reset)
    }
  }, [input.project, input.viewer, input.tool, input.disabled])
  function down(e: PE) {
    if (input.disabled) {
      if (input.editing && !input.viewer) input.down(e)
      return
    }
    const finger = e.pointerType === 'touch'
    if (!finger && !input.viewer) {
      if (e.pointerType === 'pen') {
        if (points.size) reset()
        pen.current = e.pointerId
      }
      return input.down(e)
    }
    if (pen.current !== undefined) return
    const el = e.target as HTMLElement
    const pinRow = !input.viewer && !!el.closest('.pinInfo button.colorValue')
    if (
      !points.size &&
      !pinRow &&
      el.closest('button,input,textarea,.seek,.waveform,.draft,[contenteditable]')
    )
      return
    // Avoid the compatibility mousedown blurring the new topic editor
    // immediately after a tap on the inline add control.
    if (el.closest('[data-topic]')) e.preventDefault()
    const p = input.local(e),
      now = performance.now()
    resetTimer()
    e.currentTarget.setPointerCapture(e.pointerId)
    points.set(e.pointerId, p)
    if (points.size > 1) {
      const g = state.current
      if (!g) return
      const prior = g.mode
      if (prior === 'drag' || prior === 'native') input.end(true)
      g.mode = 'multi'
      g.candidate =
        g.candidate && prior !== 'consumed' && !g.released && points.size <= 3 && now - g.time < 200
      g.base = pair(points)
      g.original = new Map(points)
      g.view = input.view
      return
    }
    const id = input.hit(e)
    const twice =
      last.current?.count === 1 && now - last.current.time < 335 && distance(p, last.current.p) < 28
    const g: State = {
      time: now,
      start: p,
      id,
      el,
      mode: 'pending',
      twice,
      view: input.view,
      original: new Map(points),
      candidate: true,
      released: false,
    }
    state.current = g
    // A long press is the touch equivalent of a right click, including
    // while a placement is pending. Pan and pinch clear the same timer.
    const placing = !!input.place && !options.pencil
    if (!input.viewer && (placing || (input.tool === 'select' && !twice)))
      timeout.current = window.setTimeout(() => {
        if (state.current !== g || points.size !== 1 || g.mode !== 'pending') return
        g.mode = 'consumed'
        last.current = undefined
        input.hold(id, p)
      }, options.hold)
    if (placing) {
      e.preventDefault()
      return
    }
    const drawing = input.tool !== 'select' && input.tool !== 'pan' && input.tool !== 'eyedropper'
    if (
      !input.viewer &&
      (pinRow ||
        input.tool === 'eyedropper' ||
        (drawing && !options.pencil) ||
        el.closest('.corner,.shapeHandle,[data-paper-edge],[data-crop-item],[data-branch]'))
    ) {
      g.mode = 'native'
      input.down(e)
      return
    }
    if (input.tool !== 'select' && !input.viewer) {
      g.mode = 'drag'
      input.begin('pan', p)
      return
    }
  }
  function move(e: PE) {
    if (!points.has(e.pointerId)) {
      if (e.pointerType !== 'touch' && !input.viewer) input.move(e)
      return
    }
    const g = state.current
    if (!g || g.released || g.mode === 'consumed') return
    const p = input.local(e)
    points.set(e.pointerId, p)
    if (distance(p, g.original.get(e.pointerId)!) >= 7) g.candidate = false
    if (!g.candidate) {
      resetTimer()
      last.current = undefined
    }
    if (g.mode === 'multi') {
      if (points.size !== 2 || g.candidate || !g.base) return
      const { center, span } = pair(points)
      const v = zoom(g.view, g.base.center, span / g.base.span)
      setMovingView(true)
      input.setView({ ...v, x: v.x + center.x - g.base.center.x, y: v.y + center.y - g.base.center.y })
      return
    }
    if (g.mode === 'pending') {
      if (g.candidate) return
      g.mode = 'drag'
      if (input.place) {
        input.begin('pan', g.start)
        input.move(e)
        return
      }
      if (g.id && g.el.closest('[data-topic]') && input.dragTopic(g.id, g.el, g.start)) {
        input.move(e)
        return
      }
      const type =
        !input.viewer && !input.panWhenLocked && g.twice
          ? 'box'
          : !input.locked && g.id && input.movable(g.id)
            ? 'move'
            : 'pan'
      input.begin(type, g.start)
    }
    input.move(e)
  }
  function up(e: PE) {
    const cancel = e.type !== 'pointerup'
    if (!points.delete(e.pointerId)) {
      if (e.pointerId === pen.current) pen.current = undefined
      if (e.pointerType !== 'touch' && !input.viewer && e.type !== 'lostpointercapture')
        input.end(cancel, input.local(e), e.shiftKey)
      return
    }
    resetTimer()
    const g = state.current
    if (!g) return
    if (g.mode !== 'native') suppress.current = performance.now() + 650
    g.released = true
    if (cancel) g.candidate = false
    if (points.size) return
    setMovingView(false)
    state.current = undefined
    const now = performance.now()
    if (g.mode === 'multi') {
      last.current =
        g.candidate && !input.locked && options.history
          ? historyTap(last.current, g.original, g.time, input.history)
          : undefined
    } else if (g.mode === 'pending' && !cancel) {
      last.current = g.twice ? undefined : { time: now, count: 1, p: g.start }
      if (input.place) input.place(g.start)
      else input.tap(g.id, g.twice, g.el)
    } else if (g.mode === 'native' || g.mode === 'drag') {
      last.current = undefined
      input.end(cancel, input.local(e), e.shiftKey)
    }
  }
  const settings = (
    <>
      <h4>{tr('Touch controls')}</h4>
      <label className="pref">
        {tr('Hold to open the menu')}
        <Choice
          label={tr('Long-press duration')}
          value={String(options.hold)}
          onChange={(n) => configure({ hold: +n })}
          options={[350, 450, 600, 800].map((n) => [String(n), n + ' ms'])}
        />
      </label>
      <Toggle
        name={tr('Double-tap with two fingers to undo or three to redo')}
        on={options.history}
        change={(history) => configure({ history })}
      />
      <Toggle
        name={tr('Draw with the stylus only and pan with a finger')}
        on={options.pencil}
        change={(pencil) => configure({ pencil })}
      />
    </>
  )
  return {
    movingView,
    historyEnabled: options.history,
    handlers: {
      onPointerDown: down,
      onPointerMove: move,
      onPointerUp: up,
      onPointerCancel: up,
      onLostPointerCapture: up,
    },
    settings,
  }
}
