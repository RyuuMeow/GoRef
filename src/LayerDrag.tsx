import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { createPortal } from 'react-dom'
import { Folder } from 'lucide-react'
import { type Item, clamp } from './model.ts'
import { type Branch, type Slot } from './layers.ts'
import { groupPath, under } from './objects.ts'
import { Thumbnail } from './Media.tsx'
import './layerDrag.css'

export const activeLayerDrag: { current?: string[] } = {}
type Row = { node: Item | Branch; depth: number; key: string; folded: boolean }
type Drag = {
  x: number
  y: number
  pointer: number
  members: string[]
  ids: Set<string>
  from?: string[]
  a: Item | Branch
  active: boolean
  onlyBoxes: boolean
  noBoxes: boolean
}
type Preview = {
  x: number
  y: number
  name: string
  count: number
  item?: Item
  slot?: Slot
  line?: { left: number; top: number; width: number }
  inside?: string
}
export function useLayerDrag(
  rows: Row[],
  list: Item[],
  reversed: boolean,
  locked: boolean,
  apply: (members: string[], slot: Slot, from?: string[]) => void,
) {
  const moving = useRef<Drag | null>(null)
  const view = useRef<HTMLDivElement>(null)
  const [preview, show] = useState<Preview>()
  const suppress = useRef(false)
  const frame = useRef(0)

  function start(e: PointerEvent, a: Item | Branch, members: string[], from?: string[]) {
    if (e.button !== 0 || moving.current) return
    suppress.current = false
    if (locked) return
    const ids = new Set(members)
    if (list.some((i) => i.locked && ids.has(i.id))) return
    const boxes = list.filter((i) => ids.has(i.id) && i.kind === 'box').length
    moving.current = {
      x: e.clientX,
      y: e.clientY,
      pointer: e.pointerId,
      members,
      ids,
      from,
      a,
      active: false,
      onlyBoxes: boxes === ids.size,
      noBoxes: boxes === 0,
    }
    e.currentTarget.setPointerCapture(e.pointerId)
  }

  function target(d: Drag, x: number, y: number): Preview {
    const item = d.a
    const group = 'members' in item
    const p: Preview = {
      x,
      y,
      count: d.ids.size,
      name: group ? item.title : item.name,
      item: group ? undefined : item,
    }
    const el = view.current!
    const bounds = el.getBoundingClientRect()
    if (x < bounds.left || x >= bounds.right || y < bounds.top || y >= bounds.bottom + 32) return p
    const hit = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-layer-index]')
    const index = hit ? Number(hit.dataset.layerIndex) : -1
    const row = rows[index]
    const line = (at: number, depth: number) => {
      const pad = 9 + 14 * Math.min(depth, 9)
      return {
        left: Math.round(bounds.left + pad),
        top: Math.round(clamp(at, bounds.top + 1, bounds.bottom - 2)) - 1,
        width: el.clientWidth - pad - 7,
      }
    }
    if (!hit || !row) {
      // A gap between rows belongs to the adjacent edge, never to the bottom.
      if (y < bounds.bottom) {
        const neighbor =
          document.elementFromPoint(x, y + 2)?.closest<HTMLElement>('[data-layer-index]') ??
          document.elementFromPoint(x, y - 2)?.closest<HTMLElement>('[data-layer-index]')
        if (neighbor) {
          const r = neighbor.getBoundingClientRect()
          return target(d, x, clamp(y, r.top + 1, r.bottom - 1))
        }
        const last = el.querySelector<HTMLElement>('[data-layer-index]:last-child')
        if (last && y < last.getBoundingClientRect().bottom) return p
      }
      if (y >= bounds.bottom) {
        p.inside = '[]'
      } else {
        const last = el.lastElementChild?.getBoundingClientRect()
        p.line = line(last?.bottom ?? bounds.top, 0)
      }
      p.slot = { path: [], after: !reversed }
      return p
    }
    const { node, folded } = row
    const r = hit.getBoundingClientRect()
    const rel = (y - r.top) / r.height
    const branch = 'members' in node
    if (branch && d.from && under(node.path, d.from)) return p
    if (!branch && d.ids.has(node.id)) return p
    const inside = branch && rel >= 0.25 && (rel <= 0.75 || !folded)
    const below = rel >= 0.5
    let path = branch ? node.path.slice(0, -1) : groupPath(node)
    if (inside) path = node.path
    if (d.from && under(path, d.from)) return p
    if (inside) {
      p.inside = row.key
      const first = node.members.find((id) => !d.ids.has(id))
      p.slot = { path, ref: first, after: reversed }
      return p
    }
    const refs = branch ? node.members : [node.id]
    // At the last child, moving left across the indent exits one or more groups.
    if (below && path.length) {
      const next = rows[index + 1]?.node
      const nextPath = next && ('members' in next ? next.path : groupPath(next))
      while (
        path.length &&
        x < bounds.left + 15 + Math.min(path.length, 9) * 14 &&
        (!nextPath || !under(nextPath, path))
      )
        path = path.slice(0, -1)
    }
    const ref = (below ? refs.slice().reverse() : refs).find((id) => !d.ids.has(id))
    if (!ref) return p
    const after = below !== reversed
    const isBox = list.find((a) => a.id === ref)?.kind === 'box'
    // A Box can border artwork, but cannot pass in front of it.
    if ((isBox && after && d.noBoxes) || (!isBox && !after && d.onlyBoxes)) return p
    if ((isBox && d.noBoxes) || (!isBox && d.onlyBoxes)) {
      const neighbor = rows[index + (below ? 1 : -1)]?.node
      if (neighbor && 'id' in neighbor && (neighbor.kind === 'box') === isBox) return p
    }
    p.line = line(below ? r.bottom : r.top, path.length)
    p.slot = { path, ref, after }
    return p
  }

  function finish(e?: PointerEvent, cancel = false) {
    const d = moving.current
    if (!d || (e && e.pointerId !== d.pointer)) return
    activeLayerDrag.current = undefined
    moving.current = null
    cancelAnimationFrame(frame.current)
    if (!d.active) return
    suppress.current = true
    show(undefined)
    if (!cancel && e && !locked) {
      const slot = target(d, e.clientX, e.clientY).slot
      if (slot) apply(d.members, slot, d.from)
    }
  }
  useEffect(() => {
    const cancel = () => finish(undefined, true)
    const key = (e: KeyboardEvent) => {
      if (!moving.current?.active) return
      e.stopImmediatePropagation()
      e.preventDefault()
      if (e.key === 'Escape') cancel()
    }
    window.addEventListener('keydown', key, true)
    window.addEventListener('blur', cancel)
    return () => {
      window.removeEventListener('keydown', key, true)
      window.removeEventListener('blur', cancel)
      activeLayerDrag.current = undefined
      cancelAnimationFrame(frame.current)
    }
  }, [])
  useEffect(() => {
    if (locked) finish(undefined, true)
  }, [locked])

  function move(e: PointerEvent) {
    const d = moving.current
    if (!d || d.pointer !== e.pointerId || !(e.buttons & 1)) return
    if (!d.active && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 5) return
    d.active = true
    activeLayerDrag.current = d.members
    const x = e.clientX,
      y = e.clientY
    cancelAnimationFrame(frame.current)
    function scroll() {
      const el = view.current
      if (!el || moving.current !== d) return
      const r = el.getBoundingClientRect()
      const delta = y < r.top + 22 ? -7 : y > r.bottom - 22 ? 7 : 0
      if (!delta || x < r.left || x > r.right || y > r.bottom || y < r.top) return
      const old = el.scrollTop
      el.scrollTop += delta
      if (el.scrollTop !== old) {
        show(target(d!, x, y))
        frame.current = requestAnimationFrame(scroll)
      }
    }
    show(target(d, x, y))
    frame.current = requestAnimationFrame(scroll)
  }
  const handlers = {
    ref: view,
    onPointerDownCapture: () => {
      suppress.current = false
    },
    onPointerMove: move,
    onPointerUp: (e: PointerEvent) => finish(e),
    onPointerCancel: (e: PointerEvent) => finish(e, true),
    onLostPointerCapture: (e: PointerEvent) => finish(e, true),
    onClickCapture: (e: React.MouseEvent) => {
      if (suppress.current) {
        suppress.current = false
        e.stopPropagation()
        e.preventDefault()
      }
    },
  }
  return {
    start,
    handlers,
    preview,
    ghost:
      preview &&
      createPortal(
        <>
          {preview.line && <div aria-hidden className="layerLine" style={preview.line} />}
          <div
            aria-hidden
            className="layerGhost panel"
            style={{
              left: preview.x + 184 < innerWidth ? preview.x + 14 : preview.x - 178,
              top: preview.y + 53 < innerHeight ? preview.y + 13 : preview.y - 49,
            }}
          >
            {preview.item ? (
              <Thumbnail a={preview.item} />
            ) : (
              <span className="thumb typeThumb">
                <Folder />
              </span>
            )}
            <span>{preview.name}</span>
            {preview.count > 1 && <b>{preview.count}</b>}
          </div>
        </>,
        document.body,
      ),
  }
}
