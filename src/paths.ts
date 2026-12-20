import type { Item } from './model.ts'
export function strokePattern(a: Item) {
  const w = a.weight ?? 3
  return a.pattern === 'dashed'
    ? [4 * w, 2.5 * w].join(' ')
    : a.pattern === 'dotted'
      ? [0, 2.5 * w].join(' ')
      : undefined
}
export function shapePaths(a: Item) {
  const x = a.reverseX ? a.w : 0,
    y = a.reverseY ? a.h : 0,
    endX = a.w - x,
    endY = a.h - y
  const angle = Math.atan2(endY - y, endX - x)
  const length = Math.min(Math.hypot(a.w, a.h) * 0.4, Math.max(9, (a.weight ?? 3) * 4))
  const wing = (angle: number) => [endX - length * Math.cos(angle), endY - length * Math.sin(angle)].join(' ')
  const d =
    a.shape === 'rectangle'
      ? 'M0 0 H' + a.w + ' V' + a.h + ' H0 Z'
      : 'M' + x + ' ' + y + ' L' + endX + ' ' + endY
  const head =
    a.shape === 'arrow'
      ? ' M' + wing(angle - 0.52) + ' L' + endX + ' ' + endY + ' L' + wing(angle + 0.52)
      : ''
  return { d, head }
}
