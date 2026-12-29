import { useEffect, useMemo, useRef, useState } from 'react'
import { readEffects } from './rich.ts'
import {
  sorts,
  type Item,
  type TextEffects,
  type Pattern,
  type Routing,
  type Shape,
  type Sort,
} from './model.ts'

export const colors = ['#ffffff', '#94efd1', '#ffbf66', '#ff7269', '#005bba', '#17191e']
export type StrokePrefs = {
  color: string
  weight: number
  pattern: Pattern
  routing?: Routing
  fill?: string
}
type Tools = Record<Shape | 'pen' | 'branch', StrokePrefs> & {
  text: TextEffects & { color: string; weight: number; family: string }
  sticky: TextEffects & { color: string; weight: number; family: string; paper: string }
  handwriting: boolean
  box: string
  palette: { count: number; swatches: string[] }
  order: { sort: Sort; reverse: boolean }
  layout: { cols: number; gap: number }
  urlMode: 'auto' | 'image' | 'video' | 'link'
}
const key = 'goref-tools'
const hex = (value: unknown, fallback: string) =>
  typeof value === 'string' && /^#[\da-f]{6}$/i.test(value) ? value.toLowerCase() : fallback
const number = (value: number | undefined, min: number, max: number, fallback: number) =>
  typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max
    ? Math.round(value)
    : fallback

export function toolPrefs(v: Partial<Tools>, color: string): Tools {
  const stroke = (s?: StrokePrefs): StrokePrefs => ({
    // The web properties slider supports quarter-pixel strokes.
    weight: s && Number.isFinite(s.weight) && s.weight >= 0.25 && s.weight <= 80 ? s.weight : 3,
    color: hex(s?.color, color),
    pattern: s?.pattern === 'dashed' || s?.pattern === 'dotted' ? s.pattern : 'solid',
  })
  const line = (s?: StrokePrefs): StrokePrefs =>
    s?.routing === 'curve' || s?.routing === 'elbow' ? { ...stroke(s), routing: s.routing } : stroke(s)
  const family = v.text?.family
  const face = v.sticky?.family
  const swatches = Array.isArray(v.palette?.swatches) ? v.palette.swatches.slice(0, 64) : colors
  return {
    text: {
      ...readEffects(v.text),
      color: hex(v.text?.color, color),
      weight: number(v.text?.weight, 1, 256, 24),
      family:
        typeof family === 'string' && family.trim() && family.length <= 256 && !/[\x00-\x1f]/.test(family)
          ? family
          : 'Segoe UI',
    },
    sticky: {
      ...readEffects(v.sticky),
      color: hex(v.sticky?.color, '#282620'),
      paper: hex(v.sticky?.paper, '#ffeb99'),
      weight: number(v.sticky?.weight, 1, 256, 20),
      family:
        typeof face === 'string' && face.trim() && face.length <= 256 && !/[\x00-\x1f]/.test(face)
          ? face
          : 'Segoe UI',
    },
    pen: stroke(v.pen),
    handwriting: v.handwriting === true,
    rectangle: {
      ...stroke(v.rectangle),
      ...(typeof v.rectangle?.fill === 'string' && /^#[0-9a-f]{8}$/i.test(v.rectangle.fill)
        ? { fill: v.rectangle.fill }
        : {}),
    },
    line: line(v.line),
    arrow: line(v.arrow),
    branch: {
      ...stroke(v.branch),
      routing: v.branch?.routing === 'straight' || v.branch?.routing === 'elbow' ? v.branch.routing : 'curve',
    },
    box: hex(v.box, '#80b7ec'),
    palette: {
      count: number(v.palette?.count, 1, 64, colors.length),
      swatches: swatches.map((c, i) => hex(c, colors[i % colors.length])),
    },
    order: {
      sort: v.order && Object.hasOwn(sorts, v.order.sort) ? v.order.sort : 'order',
      reverse: v.order?.reverse === true,
    },
    layout: { cols: number(v.layout?.cols, 0, 50, 0), gap: number(v.layout?.gap, 0, 999, 16) },
    urlMode: v.urlMode === 'link' || v.urlMode === 'image' || v.urlMode === 'video' ? v.urlMode : 'auto',
  }
}

function read(): Partial<Tools> {
  try {
    const data = JSON.parse(localStorage.getItem(key) || '{}')
    if (data && typeof data === 'object' && !Array.isArray(data)) return data
  } catch {}
  return {}
}

type Update = Partial<Tools> | ((current: Tools) => Partial<Tools>)

// A picker can stay open while another window edits the same tool. Merge the
// accepted field with the latest settings, not the ones at picker-open time.
export function updateTools(saved: Partial<Tools>, color: string, update: Update) {
  const changes = typeof update === 'function' ? update(toolPrefs(saved, color)) : update
  return { ...saved, ...changes }
}

// Only style controls actually changed in Properties should set defaults.
// Renaming an old object must not copy its other attributes into the tool.
export function propertyUpdate(before: Item, after: Item): Update | undefined {
  if (before.kind === 'box') {
    if (after.color && after.color !== before.color) return { box: after.color }
    return
  }
  const tool =
    before.kind === 'ink'
      ? 'pen'
      : before.kind === 'shape'
        ? before.noteBranch
          ? 'branch'
          : before.shape
        : undefined
  if (!tool) return
  const patch: Partial<StrokePrefs> = {}
  if (after.color && after.color !== before.color) patch.color = after.color
  if (after.pattern && after.pattern !== before.pattern) patch.pattern = after.pattern
  if (after.weight && after.weight !== before.weight) patch.weight = Math.min(80, after.weight)
  if (Object.keys(patch).length) return (current) => ({ [tool]: { ...current[tool], ...patch } })
}

export function useToolPrefs(color: string) {
  const [saved, set] = useState(read)
  // Keep edits usable in a window where storage is disabled or full.
  const pending = useRef<Partial<Tools> | null>(null)
  useEffect(() => {
    const refresh = () => {
      if (pending.current) return
      const next = read()
      set((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next))
    }
    const sync = (e: StorageEvent) => {
      if (!e.key || e.key === key) refresh()
    }
    window.addEventListener('storage', sync)
    window.addEventListener('pageshow', refresh)
    window.addEventListener('focus', refresh)
    return () => {
      window.removeEventListener('storage', sync)
      window.removeEventListener('pageshow', refresh)
      window.removeEventListener('focus', refresh)
    }
  }, [])
  function remember(update: Update) {
    const next = updateTools(pending.current ?? read(), color, update)
    try {
      localStorage.setItem(key, JSON.stringify(next))
      pending.current = null
    } catch {
      pending.current = next
    }
    set(next)
  }
  const tools = useMemo(() => toolPrefs(saved, color), [saved, color])
  return [tools, remember] as const
}

export function paletteColors(prefs: Tools['palette']) {
  const all = [...prefs.swatches]
  while (all.length < prefs.count) all.push(colors[all.length % colors.length])
  return { palette: all.slice(0, prefs.count), spareColors: all.slice(prefs.count) }
}
