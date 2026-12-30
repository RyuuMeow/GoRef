import { effects, textScale, type TextEffects, type Run, type Item } from './model.ts'
export type Format = Partial<Omit<Run, 'text'>>
export type Span = { start: number; end: number }
export const fontName = (a: { family?: string; script?: boolean }) =>
  a.family || (a.script ? 'Caveat' : 'Segoe UI')
export const fontFamily = (a: { family?: string; script?: boolean }) =>
  JSON.stringify(fontName(a)) + ', "Microsoft JhengHei", sans-serif'
export function validEffects(a: TextEffects) {
  return effects.every((k) => a[k] === undefined || typeof a[k] === 'boolean')
}
export function readEffects(a?: TextEffects) {
  const flags: TextEffects = {}
  for (const k of effects) if (a?.[k] === true) flags[k] = true
  return flags
}
function weight(r: TextEffects & { script?: boolean }) {
  return r.bold ? 700 : r.script ? 600 : 500
}
export function runFont(r: Run) {
  return (r.italic ? 'italic ' : '') + weight(r) + ' ' + r.weight + 'px ' + fontFamily(r)
}
// Lay out glyphs at the display resolution, including resized text. At
// tiny sizes keep enough precision for spacing and scale down the result.
// A dense board may temporarily be painting a different layout zoom.
export function textZoom(scale: number, live = scale) {
  const zoom = Math.max(0.5, live)
  return {
    zoom,
    transformOrigin: '0 0',
    transform: scale === zoom ? undefined : 'scale(' + scale / zoom + ')',
  }
}
export function typeStyle(r: TextEffects & { script?: boolean }) {
  return {
    fontWeight: weight(r),
    fontStyle: r.italic ? 'italic' : 'normal',
    textDecoration: r.underline ? 'underline' : 'none',
    textShadow: r.shadow ? '0 1px 4px #0008' : 'none',
  }
}
export function base(a: Item): Run {
  return {
    ...readEffects(a),
    text: a.text ?? '',
    color: a.color ?? '#94efd1',
    weight: a.weight ?? 24,
    script: !!a.script,
    family: a.family,
  }
}
export const runsOf = (a: Item) => (a.runs?.length ? a.runs : [base(a)])
export function at(a: Item, n: number) {
  const runs = runsOf(a)
  for (const r of runs) {
    if (n < r.text.length) return r
    n -= r.text.length
  }
  return runs[runs.length - 1]
}
function cut(runs: Run[], left: number, right = Infinity) {
  let offset = 0
  const parts: Run[] = []
  for (const r of runs) {
    const first = Math.max(0, left - offset),
      last = Math.min(r.text.length, right - offset)
    if (first < last) parts.push({ ...r, text: r.text.slice(first, last) })
    offset += r.text.length
  }
  return parts
}
function combine(a: Item, runs: Run[]): Item {
  const merged: Run[] = []
  for (const r of runs) {
    if (!r.text) continue
    const prev = merged[merged.length - 1]
    if (
      prev &&
      effects.every((k) => !!prev[k] === !!r[k]) &&
      prev.color === r.color &&
      prev.script === r.script &&
      fontName(prev) === fontName(r) &&
      prev.weight === r.weight
    )
      prev.text += r.text
    else merged.push({ ...r })
  }
  const style = merged[0] ?? base(a)
  return {
    ...a,
    ...style,
    ...Object.fromEntries(effects.map((k) => [k, style[k] || undefined])),
    text: merged.map((r) => r.text).join(''),
    runs: merged.length > 1 ? merged : undefined,
  }
}
export function restyle(a: Item, patch: Format, span?: Span): Item {
  const runs = runsOf(a)
  if (!span || span.start === span.end)
    return combine(
      { ...a, ...patch },
      runs.map((r) => ({ ...r, ...patch })),
    )
  return combine(a, [
    ...cut(runs, 0, span.start),
    ...cut(runs, span.start, span.end).map((r) => ({ ...r, ...patch })),
    ...cut(runs, span.end),
  ])
}
// Keep style spans outside a text insertion, paste, deletion or IME replacement.
export function retext(a: Item, text: string) {
  const old = a.text ?? '',
    runs = runsOf(a)
  let left = 0,
    right = 0
  while (left < Math.min(old.length, text.length) && old[left] === text[left]) left++
  while (
    right < Math.min(old.length, text.length) - left &&
    old[old.length - 1 - right] === text[text.length - 1 - right]
  )
    right++
  return combine(a, [
    ...cut(runs, 0, left),
    { ...at(a, Math.max(0, left - 1)), text: text.slice(left, text.length - right) },
    ...cut(runs, old.length - right),
  ])
}
export const emptyNote = { w: 112, h: 56 }
export function paperStyle(a: Item) {
  if (!a.paper) return
  const scale = textScale(a)
  return {
    width: a.w / scale,
    minWidth: 0,
    minHeight: a.h / scale,
    backgroundColor: a.paper,
    alignContent: a.paperMin ? 'center' : undefined,
  }
}
function measurePaper(a: Item) {
  // Use the same line breaking and fallback fonts as the editor, including CJK.
  const el = document.createElement('div')
  const scale = textScale(a)
  el.className = 'words stickyPaper'
  Object.assign(el.style, {
    position: 'fixed',
    visibility: 'hidden',
    pointerEvents: 'none',
    left: '0',
    top: '0',
    width: a.fixedPaperWidth ? a.w / scale + 'px' : 'max-content',
    minWidth: emptyNote.w + 'px',
    maxWidth: a.fixedPaperWidth ? 'none' : '320px',
    minHeight: emptyNote.h + 'px',
    fontSize: a.weight + 'px',
    fontFamily: fontFamily(a),
  })
  for (const run of runsOf(a)) {
    const span = document.createElement('span')
    Object.assign(span.style, typeStyle(run), { fontSize: run.weight + 'px', fontFamily: fontFamily(run) })
    span.textContent = run.text
    el.append(span)
  }
  document.body.append(el)
  const { width, height } = el.getBoundingClientRect()
  el.remove()
  const min = a.paperMin ?? emptyNote
  return {
    ...a,
    w: a.fixedPaperWidth ? a.w : Math.max(min.w, Math.ceil(width)) * scale,
    h: Math.max(min.h, Math.ceil(height)) * scale,
  }
}
// Only the wrap width changes. Keep the opposite side stationary even at the minimum.
export function resizePaper(a: Item, edge: string, dx: number) {
  const left = edge === 'w'
  const w = Math.max(emptyNote.w * textScale(a), a.w + (left ? -dx : dx))
  if (w === a.w) return a
  return measurePaper({ ...a, fixedPaperWidth: true, paperMin: undefined, w, x: left ? a.x + a.w - w : a.x })
}
export function measure(a: Item) {
  if (a.paper) return measurePaper(a)
  // Detached canvases don't inherit the page language. Give measurement
  // and the text editor the same fallback font when a family is missing.
  const canvas = document.createElement('canvas')
  canvas.lang = document.documentElement.lang
  const c = canvas.getContext('2d')!
  let w = 0,
    h = 0,
    x = 0,
    height = 0
  for (const r of runsOf(a)) {
    c.font = runFont(r)
    for (const [i, line] of r.text.split('\n').entries()) {
      if (i) {
        h += height
        x = 0
        height = 0
      }
      height = Math.max(height, r.weight * 1.32)
      x += c.measureText(line).width
      w = Math.max(w, x, r.weight)
    }
  }
  const scale = textScale(a)
  return {
    ...a,
    w: (Math.ceil(w) + 6) * scale * (a.crop?.w ?? 1),
    h: (Math.ceil(h + height) + 2) * scale * (a.crop?.h ?? 1),
  }
}
