import { useEffect, useMemo, useState } from 'react'
import { readEffects } from './rich.ts'
import { sorts, type TextEffects, type Pattern, type Shape, type Sort } from './model.ts'

export const colors = ['#ffffff', '#94efd1', '#ffbf66', '#ff7269', '#005bba', '#17191e']
export type StrokePrefs = { color: string; weight: number; pattern: Pattern }
type Tools = Record<Shape | 'pen', StrokePrefs> & {
  text: TextEffects & { color: string; weight: number; family: string }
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
    weight: number(s?.weight, 1, 80, 3),
    color: hex(s?.color, color),
    pattern: s?.pattern === 'dashed' || s?.pattern === 'dotted' ? s.pattern : 'solid',
  })
  const family = v.text?.family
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
    pen: stroke(v.pen),
    handwriting: v.handwriting === true,
    rectangle: stroke(v.rectangle),
    line: stroke(v.line),
    arrow: stroke(v.arrow),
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

// Store only explicitly edited tools. Merely inspecting a canvas, a selection,
// or a picker preview must not change what the next object will look like.
export function useToolPrefs(color: string) {
  const [saved, set] = useState(read)
  useEffect(() => {
    const sync = (e: StorageEvent) => {
      if (!e.key || e.key === key) set(read())
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [])
  function remember(update: Partial<Tools>) {
    try {
      const next = { ...read(), ...update }
      localStorage.setItem(key, JSON.stringify(next))
      set(next)
    } catch {
      set((prev) => ({ ...prev, ...update }))
    }
  }
  const tools = useMemo(() => toolPrefs(saved, color), [saved, color])
  return [tools, remember] as const
}

export function paletteColors(prefs: Tools['palette']) {
  const all = [...prefs.swatches]
  while (all.length < prefs.count) all.push(colors[all.length % colors.length])
  return { palette: all.slice(0, prefs.count), spareColors: all.slice(prefs.count) }
}
