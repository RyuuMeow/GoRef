import { bounds, rect, type Item, type Point } from './model.ts'

export type HSV = { h: number; s: number; v: number }
export type RGB = [number, number, number]
export const colorFormats = ['HLS', 'HSV', 'RGB', 'HEX'] as const
export type ColorFormat = (typeof colorFormats)[number]
export const pinPath = 'M16 39C13 34 2 25 2 16a14 14 0 1 1 28 0c0 9-11 18-14 23Z'
export const pinWidth = 32
export const pinHeight = 40
export const cardWidth = 176
export const cardHeight = (rows: number) => (rows ? 75 + rows * 23 : 60)
const pinGap = 10

// Choose a side once. Moving or zooming the board must never flip the card.
export function pinCorner(p: Point, width: number, height: number, rows: number): Item['pinCorner'] {
  const left = p.x + pinWidth / 2 + pinGap + cardWidth + 8 > width
  // Keep a newly placed card clear of the bottom zoom controls.
  const above = p.y - pinHeight + cardHeight(rows) + 56 > height
  return above ? (left ? 'above-left' : 'above-right') : left ? 'below-left' : 'below-right'
}

export function pinCard(a: Item, rows: number) {
  const scale = a.w / pinWidth
  const x = a.pinCorner?.endsWith('left') ? -(cardWidth + pinGap) : pinWidth + pinGap
  const y = a.pinCorner?.startsWith('above') ? pinHeight - cardHeight(rows) : 0
  return rect(a.x + x * scale, a.y + y * scale, cardWidth * scale, cardHeight(rows) * scale)
}

export function pinBounds(a: Item, rows: number = colorFormats.length) {
  return bounds([a, pinCard(a, rows)])
}

export function colorValues(
  hex: string,
  mode: 'display' | 'clipboard' = 'display',
): Record<ColorFormat, string> {
  const { h, s, v } = hsvOf(hex)
  const lightness = v * (1 - s / 2)
  const saturation =
    lightness === 0 || lightness === 1 ? 0 : (v - lightness) / Math.min(lightness, 1 - lightness)
  const hue = Math.round(h) % 360
  const tuple = (values: number[]) => '(' + values.join(', ') + ')'
  const polar = (a: number, b: number) => {
    const x = Math.round(100 * a),
      y = Math.round(100 * b)
    return mode === 'clipboard' ? tuple([hue, x, y]) : [hue + '°', x + '%', y + '%'].join('  ')
  }
  return {
    HLS: polar(lightness, saturation),
    HSV: polar(s, v),
    RGB: mode === 'clipboard' ? tuple(rgbOf(hex)) : rgbOf(hex).join('  '),
    HEX: hex.toUpperCase(),
  }
}

export function colorName(hex: string) {
  const { h, s, v } = hsvOf(hex)
  if (v < 0.08) return 'Black'
  if (v * s < 0.045) return v > 0.96 ? 'White' : v > 0.72 ? 'Light gray' : v < 0.34 ? 'Dark gray' : 'Gray'
  if (h >= 15 && h < 48 && v < 0.67) return 'Brown'
  if ((h >= 330 || h < 15) && v > 0.85 && s < 0.55) return 'Pink'
  const names = [
    'Red',
    'Orange',
    'Yellow',
    'Lime',
    'Green',
    'Mint green',
    'Cyan',
    'Sky blue',
    'Blue',
    'Violet',
    'Magenta',
    'Pink',
  ] as const
  return names[Math.round(h / 30) % names.length]
}

export function parseHex(value: string, short = false) {
  const body = value.trim().replace(/^#/, '')
  if (/^[0-9a-f]{6}$/i.test(body)) return '#' + body.toLowerCase()
  if (short && /^[0-9a-f]{3}$/i.test(body)) return '#' + [...body.toLowerCase()].map((v) => v + v).join('')
}

export function rgbOf(hex: string): RGB {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}
export const hexOf = (rgb: RGB) => '#' + rgb.map((n) => n.toString(16).padStart(2, '0')).join('')

// Preserve the hue when moving through the neutral edge of the color square.
export function hsvOf(hex: string, fallbackHue = 0): HSV {
  const [r, g, b] = rgbOf(hex)
  const top = Math.max(r, g, b),
    d = top - Math.min(r, g, b)
  const sector = !d ? 0 : top === r ? (g - b) / d : top === g ? (b - r) / d + 2 : (r - g) / d + 4
  return { h: d ? (sector * 60 + 360) % 360 : fallbackHue, s: top ? d / top : 0, v: top / 255 }
}
export function toHex({ h, s, v }: HSV) {
  function channel(n: number) {
    const k = (n + h / 60) % 6
    return Math.round(255 * v * (1 - s * Math.max(0, Math.min(1, k, 4 - k))))
  }
  return hexOf([channel(5), channel(3), channel(1)])
}
