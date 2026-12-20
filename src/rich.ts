import { textScale, type Run, type Item } from './model.ts'
export type Format = Partial<Omit<Run, 'text'>>
export type Span = { start: number; end: number }
export const fontName = (a: { family?: string; script?: boolean }) =>
  a.family || (a.script ? 'Caveat' : 'Segoe UI')
export const fontFamily = (a: { family?: string; script?: boolean }) =>
  JSON.stringify(fontName(a)) + ', "Microsoft JhengHei", sans-serif'
export function base(a: Item): Run {
  return {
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
export function measure(a: Item) {
  const c = document.createElement('canvas').getContext('2d')!
  let w = 0,
    h = 0,
    x = 0,
    height = 0
  for (const r of runsOf(a)) {
    c.font = (r.script ? '600 ' : '500 ') + r.weight + 'px ' + fontFamily(r)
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
