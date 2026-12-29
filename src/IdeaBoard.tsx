import { emptyNote } from './rich'
import { tr } from './i18n'
import {
  type Point,
  type Item,
  type Routing,
  type Side,
  type View,
  screen,
  textScale,
  pt,
  rect,
  item,
  type Anchor,
  type Shape,
} from './model'
import { type Nearby, sides, port, shift, outward, branchOffset, anchorFor, nearestPort } from './connections'
import { makeShape } from './objects'
import type { StrokePrefs } from './toolPrefs'
import { ShapePath } from './Media'
import { lineRoute } from './routes'
import { InlineName } from './InlineName'
import { ArrowRight } from 'lucide-react'
import './ideaBoard.css'

export function RoutingButtons({ value, change }: { value: Routing; change: (mode: Routing) => void }) {
  return (
    <div role="group" className="lineStyles routing" aria-label={tr('Line path')}>
      {(
        [
          ['straight', tr('Straight'), 'M3 15L21 3'],
          ['elbow', tr('Elbow'), 'M3 15H12V3H21'],
          ['curve', tr('Curve'), 'M3 15C16 15 8 3 21 3'],
        ] as const
      ).map(([id, name, path]) => (
        <button
          key={id}
          title={name}
          aria-label={name}
          aria-pressed={value === id}
          onClick={() => change(id)}
        >
          <svg viewBox="0 0 24 18">
            <path
              d={path}
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
      ))}
    </div>
  )
}
export function LineEditor({ a, view, done }: { a: Item; view: View; done: (s?: string) => void }) {
  const label = lineRoute(a).label
  const p = screen(pt(a.x + label.x, a.y + label.y), view)
  return (
    <div className="lineEditor" style={{ left: p.x, top: p.y }}>
      <InlineName key={a.id} name={a.lineLabel ?? ''} label={tr('Line label')} done={done} allowEmpty />
    </div>
  )
}

export function Ports({
  nearby,
  view,
  quick,
  touch,
  items,
}: {
  nearby: Nearby
  view: View
  quick: boolean
  touch?: boolean
  items: Item[]
}) {
  const a = nearby.target
  const title = tr('Click to add a linked note, or drag to connect')
  return (
    <>
      {(quick && !touch ? [nearby.side] : sides).map((side) => {
        const p = screen(port(a, side), view)
        if (!quick)
          return (
            <span
              key={side}
              style={{ left: p.x, top: p.y }}
              className={'ideaPort' + (nearby.snap && nearby.side === side ? ' snapped' : '')}
            />
          )
        const n = outward[side]
        const dir = branchOffset(items, { id: a.id, side })
        // Leave room for a finger on the note's width handle.
        const q = shift(p, n, touch && n.x ? 36 : 22)
        return (
          <span
            key={side}
            data-branch={side}
            data-source={a.id}
            className="branchButton"
            title={title}
            aria-label={title}
            style={{ left: q.x + (n.y ? dir * 20 : 0), top: q.y + (n.x ? dir * 20 : 0) }}
          >
            <ArrowRight style={{ transform: 'rotate(' + Math.atan2(n.y, n.x) + 'rad)' }} />
          </span>
        )
      })}
    </>
  )
}
export function noteBounds(p: Point, to?: Point, clickScale = 1) {
  const scale = to
    ? Math.max(0.3, Math.min(Math.abs(to.x - p.x) / emptyNote.w, Math.abs(to.y - p.y) / emptyNote.h))
    : clickScale
  const w = emptyNote.w * scale,
    h = emptyNote.h * scale
  return {
    ...rect(to && to.x < p.x ? p.x - w : p.x, to && to.y < p.y ? p.y - h : p.y, w, h),
    textScale: scale,
  }
}
export function stickyItem(
  r: ReturnType<typeof noteBounds>,
  style: Pick<Item, 'paper' | 'color' | 'weight' | 'family'>,
) {
  return item('text', tr('Sticky note'), r, { ...style, text: '', script: style.family === 'Caveat' })
}
export type LineStart = {
  kind: Shape
  id: string
  from: Point
  source?: Anchor
  branch?: boolean
}
export type PendingLine = LineStart & { cursor?: Point; shift?: boolean; note?: Item }

const oppositeSide: Record<Side, Side> = { top: 'bottom', right: 'left', bottom: 'top', left: 'right' }

// A click preview is deliberately outside the board, so saving, cancelling or
// switching tabs cannot persist a half-drawn line or a provisional note.
export function traceLine(
  start: PendingLine,
  at: Point,
  z: number,
  items: Item[],
  style: StrokePrefs,
  shiftKey: boolean,
  parent?: string,
  placementScale = 1,
) {
  const { kind, source, from } = start
  const origin = source && items.find((a) => a.id === source.id)
  let note: Item | undefined
  let near: Nearby | undefined
  let endAnchor: Anchor | undefined
  let to = at
  if (start.note && source) {
    const { w, h } = start.note
    note = { ...start.note, x: at.x - w / 2, y: at.y - h / 2 }
    // The quick-add button determines both ports, even when the cursor crosses the source.
    endAnchor = { id: note.id, side: oppositeSide[source.side] }
    to = port(note, endAnchor.side)
  } else if (kind !== 'rectangle') {
    near = nearestPort(items, at, z, origin?.id, origin ? { id: origin.parent } : undefined)
    endAnchor = anchorFor(near)
    if (near?.snap) to = near.point
  }
  const scale = start.branch && origin ? textScale(origin) : placementScale
  const line: Item = {
    ...makeShape(kind, from, to, style.weight, style.color, shiftKey && !endAnchor),
    ...style,
    ...(scale !== 1 && { strokeScale: scale }),
    id: start.id,
    parent: origin ? origin.parent : near?.snap ? near.target.parent : parent,
    startAnchor: source,
    endAnchor,
    ...(start.branch && { noteBranch: true }),
  }
  return { line, note, near, visible: Math.hypot(to.x - from.x, to.y - from.y) * z >= 2 }
}
export function ConnectionPreview({
  view,
  start,
  trace,
}: {
  view: View
  start: Point
  trace?: ReturnType<typeof traceLine>
}) {
  const origin = screen(start, view)
  const { line, note, visible } = trace ?? {}
  const p = line && screen(line, view)
  const q = note && screen(note, view)
  return (
    <div className="connectionPreview" aria-hidden="true">
      <span className="ideaPort" style={{ left: origin.x, top: origin.y }} />
      {p && line && visible && (
        <div
          style={{
            position: 'absolute',
            left: p.x,
            top: p.y,
            width: Math.max(1, line.w * view.z),
            height: Math.max(1, line.h * view.z),
          }}
        >
          <ShapePath a={line} zoom={view.z} />
        </div>
      )}
      {q && note && (
        <div
          className="stickyOutline"
          style={{
            left: q.x,
            top: q.y,
            width: note.w * view.z,
            height: note.h * view.z,
            background: note.paper,
            borderRadius: 12 * view.z * (note.textScale ?? 1),
          }}
        />
      )}
    </div>
  )
}
