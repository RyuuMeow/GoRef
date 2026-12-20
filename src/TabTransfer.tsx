import { useEffect, useRef, useState } from 'react'
import { Copy } from 'lucide-react'
import { tr } from './i18n.ts'
import { desktop } from './storage.ts'
import { captureTree } from './paste.ts'
import { hitWindow, type Tabs } from './tabs.ts'
import type { Item, Point } from './model.ts'
import { activeLayerDrag } from './LayerDrag.tsx'

type Source = {
  ids: () => string[] | undefined
  cancel: () => void
  reveal: (show: boolean) => void
  board: () => HTMLDivElement | null
}
export function TabTransfer({ tabs, source }: { tabs: Tabs; source: Source }) {
  const current = useRef(source)
  current.current = source
  const [ghost, show] = useState<Point & { name: string }>()
  useEffect(() => {
    let tree: Item[] | undefined
    let origin = ''
    let hovered = ''
    let timer = 0
    const clear = () => {
      clearTimeout(timer)
      tree = undefined
      origin = ''
      hovered = ''
      show(undefined)
      current.current.reveal(false)
    }
    const target = (e: PointerEvent) =>
      document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('.projectTab')?.dataset.project
    function sourceTree() {
      const ids = current.current.ids() ?? activeLayerDrag.current
      if (!ids?.length) return
      return captureTree(tabs.active.sheet.board.items, new Set(ids))
    }
    function take(id: string, pointer: number) {
      const t = tabs.list.find((t) => t.sheet.project === id)
      if (!t || t === tabs.active) return false
      if (!tree) {
        tree = sourceTree()
        if (!tree?.length) return false
        origin = tabs.active.sheet.project
        try {
          current.current.board()?.setPointerCapture(pointer)
        } catch {}
        current.current.cancel()
      }
      tabs.select(t)
      return true
    }
    function move(e: PointerEvent) {
      if (!(e.buttons & 1) || (!tree && !current.current.ids() && !activeLayerDrag.current)) return
      if (e.clientY < 56 && tabs.bar) current.current.reveal(true)
      const id = target(e) ?? ''
      if (hovered !== id) {
        hovered = id
        clearTimeout(timer)
        if (id)
          timer = window.setTimeout(() => {
            if (take(id, e.pointerId)) show({ x: e.clientX, y: e.clientY, name: tree![0].name })
          }, 400)
      }
      if (tree) show({ x: e.clientX, y: e.clientY, name: tree[0].name })
    }
    function up(e: PointerEvent) {
      const id = target(e)
      if (id) take(id, e.pointerId)
      const external =
        desktop && (e.clientX < 0 || e.clientX >= innerWidth || e.clientY < 0 || e.clientY >= innerHeight)
      if (external || tree) {
        const items = tree ?? sourceTree()
        if (items?.length) {
          e.preventDefault()
          current.current.cancel()
          if (external)
            void hitWindow().then((hit) => {
              if (hit) tabs.post(hit[0], 'paste', { items, point: { x: hit[1], y: hit[2] } })
            })
          else if (tabs.active.sheet.project !== origin)
            tabs.copyHere(items, id ? undefined : { x: e.clientX, y: e.clientY })
        }
      }
      clear()
    }
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') clear()
    }
    window.addEventListener('pointermove', move, true)
    window.addEventListener('pointerup', up, true)
    window.addEventListener('pointercancel', clear, true)
    window.addEventListener('keydown', escape, true)
    window.addEventListener('blur', clear)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('pointermove', move, true)
      window.removeEventListener('pointerup', up, true)
      window.removeEventListener('pointercancel', clear, true)
      window.removeEventListener('keydown', escape, true)
      window.removeEventListener('blur', clear)
    }
  }, [tabs])
  return ghost ? (
    <div className="tabTransfer panel" style={{ left: ghost.x + 12, top: ghost.y + 12 }}>
      <Copy size={14} />
      {tr('Copy to tab')}　{ghost.name}
    </div>
  ) : null
}
