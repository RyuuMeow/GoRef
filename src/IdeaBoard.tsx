import { emptyNote } from './rich'
import { tr } from './i18n'
import {
  type Point,
  type Item,
  type Routing,
  type Side,
  type View,
  screen,
  pt,
  rect,
  item,
  intersects,
} from './model'
import { type Nearby, sides, port, shift, outward, branchOffset } from './connections'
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
        const q = shift(p, n, 22)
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
export function noteBounds(p: Point, to?: Point) {
  const scale = to
    ? Math.max(0.3, Math.min(Math.abs(to.x - p.x) / emptyNote.w, Math.abs(to.y - p.y) / emptyNote.h))
    : 1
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
export function adjacentNote(source: Item, side: Side, items: Item[]) {
  const n = outward[side]
  const textScale = source.textScale ?? 1
  const w = emptyNote.w * textScale,
    h = emptyNote.h * textScale
  const center = shift(port(source, side), n, 96 * textScale + (n.x ? w : h) / 2)
  const sibling = { ...rect(center.x - w / 2, center.y - h / 2, w, h), textScale }
  const direction = branchOffset(items, { id: source.id, side }) || 1
  const peers = items.filter((a) => a.kind !== 'shape' && a.parent === source.parent)
  for (let i = 0; i <= peers.length * 2; i++) {
    const offset = Math.ceil(i / 2) * (i % 2 ? direction : -direction)
    const candidate = {
      ...sibling,
      x: sibling.x + (n.y ? offset * (source.w + 36) : 0),
      y: sibling.y + (n.x ? offset * (source.h + 36) : 0),
    }
    if (!peers.some((a) => intersects(a, candidate))) return candidate
  }
  return sibling
}
