import { tr } from '../i18n.ts'
import { useLayoutEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { Box } from 'lucide-react'
import { cropCursor } from '../CropView'
import { cropped, trimEdge, uncrop } from '../crop'
import { clamp, display, pt, type Item, type Point, type Rect, type View } from '../model'
import { aimLight, defaultLight, initialPose, orbit, wheelPose } from '../orbit'
import { centroid, historyTap, pair, type Tap } from './touch'

type Mode = 'crop' | 'model'
type Options = {
  project: string
  item?: Item
  view: View
  apply: (next: Item) => void
  history?: (redo: boolean) => void
}
type Drag = {
  points: Map<number, Point>
  original: Map<number, Point>
  started: number
  released: boolean
  touch: boolean
  before: Item
  base: Item
  start: Point
  edge?: string
  button: number
  lightButton?: HTMLButtonElement | null
  pair?: ReturnType<typeof pair>
}

const position = ({ x, y, w, h }: Rect) => ({ left: x, top: y, width: w, height: h })

function ModelToggle({ active, toggle }: { active: boolean; toggle: () => void }) {
  // A browser may skip the compatibility click after a lighting drag.
  // Handle the tap on release, keeping clicks for mouse, keyboard and AT.
  const tap = useRef<{ id: number; x: number; y: number } | null>(null)
  return (
    <button
      type="button"
      title={tr('3D mode')}
      aria-label={tr('3D mode')}
      aria-pressed={active}
      className={active ? 'icon active' : 'icon'}
      onPointerDown={(e) => {
        tap.current =
          e.pointerType === 'touch' && e.isPrimary ? { id: e.pointerId, x: e.clientX, y: e.clientY } : null
      }}
      onPointerCancel={() => {
        tap.current = null
      }}
      onPointerUp={(e) => {
        const start = tap.current
        if (start?.id === e.pointerId && Math.hypot(e.clientX - start.x, e.clientY - start.y) < 7) toggle()
      }}
      onClick={(e) => {
        if (!e.detail || !tap.current) toggle()
      }}
    >
      <Box />
    </button>
  )
}

function moveCrop(a: Item, dx: number, dy: number) {
  if (!a.crop) return a
  const full = uncrop(a)
  const { x, y, w, h } = a.crop
  return cropped(full, { x: clamp(x + dx / full.w, 0, 1 - w), y: clamp(y + dy / full.h, 0, 1 - h), w, h })
}

function dragItem(mode: Mode, drag: Drag, z: number) {
  const { points, base, start, button, edge } = drag
  const [p] = points.values()
  const dx = p.x - start.x,
    dy = p.y - start.y
  if (mode === 'crop') return edge ? trimEdge(base, edge, dx / z, dy / z, z) : moveCrop(base, dx / z, dy / z)
  if (points.size === 3) {
    const center = centroid(points)
    return { ...base, light: aimLight(base.light ?? defaultLight, center.x - start.x, center.y - start.y) }
  }
  const pose = base.pose ?? initialPose
  const full = uncrop(base)
  const w = full.w * z,
    h = full.h * z
  if (drag.pair) {
    const { center, span } = pair(points)
    const zoomed = wheelPose(pose, span / drag.pair.span)
    return {
      ...base,
      pose: orbit(zoomed, 1, center.x - drag.pair.center.x, center.y - drag.pair.center.y, w, h),
    }
  }
  if (button === 2) return { ...base, light: aimLight(base.light ?? defaultLight, dx, dy) }
  return { ...base, pose: orbit(pose, button, dx, dy, w, h) }
}

// Keep temporary edits out of the board and its recovery copy. A crop can
// involve several drags, while each complete model gesture is one undo step.
export function useCanvasEdit({ project, item, view, apply, history }: Options) {
  const [session, setSession] = useState<{ project: string; id: string; mode: Mode }>()
  const [pending, setPending] = useState<Item>()
  // A release can arrive before React has painted the last pointer move.
  const latest = useRef<Item>(undefined)
  const commit = useRef(apply)
  const lastTap = useRef<Tap>(undefined)
  const onHistory = useRef(history)
  useLayoutEffect(() => {
    commit.current = apply
    onHistory.current = history
  })
  function preview(value?: Item) {
    latest.current = value
    setPending(value)
  }
  const drag = useRef<Drag>(undefined)
  const control = useRef<HTMLDivElement>(null)
  const lightDragged = useRef(false)
  const mode = item && session?.project === project && session.id === item.id ? session.mode : undefined
  function start(next: Mode) {
    if (!item || (next === 'model' && item.kind !== 'model')) return
    setSession({ project, id: item.id, mode: next })
  }
  function finish(save = true) {
    if (save && mode && latest.current && latest.current !== item) commit.current(latest.current)
    drag.current = undefined
    lastTap.current = undefined
    preview(undefined)
    setSession(undefined)
  }

  useLayoutEffect(() => {
    if (!mode || !item) {
      if (session) finish(false)
      return
    }
    const inside = (target: EventTarget | null) =>
      target instanceof Element &&
      (control.current?.contains(target) || (mode === 'model' && target.closest('.quickWrap')))
    const leave = () => flushSync(() => finish())
    const visibility = () => {
      if (document.hidden) leave()
    }
    const focus = (e: FocusEvent) => {
      if (!inside(e.target) && !drag.current) leave()
    }
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter') {
        e.preventDefault()
        e.stopPropagation()
        finish(e.key === 'Enter')
      } else if (e.key !== 'Shift' && e.key !== 'Alt' && e.key !== 'Control' && e.key !== 'Meta') leave()
    }
    // Capture from the first contact through the last, even when a second
    // finger lands beyond the object or one finger leaves before the other.
    const down = (e: PointerEvent) => {
      const el = control.current
      if (!el || !(e.target instanceof Element)) return
      const d = drag.current
      lightDragged.current = false
      const lightButton = e.target.closest<HTMLButtonElement>('.modelLight')
      if (!d && !el.contains(e.target) && !lightButton) {
        lastTap.current = undefined
        if (inside(e.target)) return
        if (e.target.closest('.board')) {
          e.preventDefault()
          e.stopPropagation()
        }
        leave()
        return
      }
      e.stopPropagation()
      const target = lightButton ?? el
      if (!lightButton) e.preventDefault()
      target.setPointerCapture(e.pointerId)
      const p = pt(e.clientX, e.clientY)
      const current = latest.current ?? item
      if (d) {
        d.points.set(e.pointerId, p)
        if (!d.touch || d.released || e.pointerType !== 'touch' || d.points.size > 3) {
          d.released = true
          d.touch = false
          lastTap.current = undefined
          return
        }
        // Rebase on contact changes so the model does not jump when
        // switching from orbit to pan/zoom and then to lighting.
        d.base = current
        d.original = new Map(d.points)
        d.pair = d.points.size === 2 ? pair(d.points) : undefined
        d.start = centroid(d.points)
        return
      }
      const points = new Map([[e.pointerId, p]])
      drag.current = {
        points,
        original: new Map(points),
        started: performance.now(),
        released: false,
        touch: mode === 'model' && !lightButton && e.pointerType === 'touch',
        before: current,
        base: current,
        start: p,
        edge: (e.target as HTMLElement).dataset.edge,
        lightButton,
        button: lightButton ? 2 : e.button,
      }
    }
    const move = (e: PointerEvent) => {
      const d = drag.current
      if (!d?.points.has(e.pointerId)) return
      e.stopPropagation()
      if (d.released) return
      d.points.set(e.pointerId, pt(e.clientX, e.clientY))
      const from = d.original.get(e.pointerId)!
      const threshold = d.touch ? 7 : 3
      if (!latest.current && Math.hypot(e.clientX - from.x, e.clientY - from.y) < threshold) return
      lastTap.current = undefined
      if (d.lightButton) lightDragged.current = true
      preview(dragItem(mode, d, view.z))
    }
    const up = (e: PointerEvent) => {
      const d = drag.current
      if (!d?.points.delete(e.pointerId)) return
      e.stopPropagation()
      if (e.type !== 'pointerup') {
        lastTap.current = undefined
        drag.current = undefined
        preview(mode === 'crop' ? d.before : undefined)
        return
      }
      // Keep the gesture type fixed as fingers lift one by one.
      if (d.points.size) {
        d.released = true
        return
      }
      drag.current = undefined
      lastTap.current =
        d.touch && !latest.current && d.original.size <= 3
          ? historyTap(lastTap.current, d.original, d.started, onHistory.current)
          : undefined
      if (mode === 'model' && latest.current) {
        commit.current(latest.current)
        preview()
      }
    }
    // A tap toggles lighting through the existing button. Suppress the
    // browser's compatibility click only after a direction drag.
    const click = (e: MouseEvent) => {
      if (
        lightDragged.current &&
        e.detail &&
        e.target instanceof Element &&
        e.target.closest('.modelLight')
      ) {
        e.preventDefault()
        e.stopPropagation()
      }
    }
    document.addEventListener('visibilitychange', visibility)
    window.addEventListener('click', click, true)
    window.addEventListener('pointerdown', down, true)
    window.addEventListener('pointermove', move, true)
    window.addEventListener('pointerup', up, true)
    window.addEventListener('pointercancel', up, true)
    window.addEventListener('lostpointercapture', up, true)
    window.addEventListener('focusin', focus, true)
    window.addEventListener('blur', leave)
    window.addEventListener('keydown', key, true)
    return () => {
      document.removeEventListener('visibilitychange', visibility)
      window.removeEventListener('click', click, true)
      window.removeEventListener('pointerdown', down, true)
      window.removeEventListener('pointermove', move, true)
      window.removeEventListener('pointerup', up, true)
      window.removeEventListener('pointercancel', up, true)
      window.removeEventListener('lostpointercapture', up, true)
      window.removeEventListener('focusin', focus, true)
      window.removeEventListener('blur', leave)
      window.removeEventListener('keydown', key, true)
    }
  }, [session, mode, item, view.z])

  const modelMode = {
    active: mode === 'model',
    button: <ModelToggle active={mode === 'model'} toggle={() => (mode ? finish() : start('model'))} />,
  }
  if (!mode || !item) return { start, modelMode }
  if (mode === 'model')
    return {
      start,
      modelMode,
      mode,
      preview: pending,
      lighting: pending?.light !== item.light && pending,
      overlay: <div ref={control} className="modelControl" style={position(display(item, view))} />,
    }
  const full = uncrop(item)
  const outer = display(full, view)
  const r = display(pending ?? item, view)
  return {
    start,
    modelMode,
    mode,
    preview: full,
    overlay: (
      <>
        <div className="cropShade" style={position(outer)}>
          <div style={position({ ...r, x: r.x - outer.x, y: r.y - outer.y })} />
        </div>
        <div ref={control} className="cropControl" style={position(r)}>
          {['n', 's', 'e', 'w', 'nw', 'ne', 'sw', 'se'].map((edge) => (
            <span key={edge} data-edge={edge} style={{ cursor: cropCursor(edge) }} />
          ))}
        </div>
      </>
    ),
  }
}
