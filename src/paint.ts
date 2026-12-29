import type { Item, Point, Rect } from './model.ts'

export type HSV = { h: number; s: number; v: number }
export type RGB = [number, number, number]
export const colorFormats = ['HLS', 'HSV', 'RGB', 'HEX'] as const
export type ColorFormat = (typeof colorFormats)[number]
export const pinPath = 'M16 39C13 34 2 25 2 16a14 14 0 1 1 28 0c0 9-11 18-14 23Z'
export const pinWidth = 32
export const pinHeight = 40
export type PinLabel = Rect & { head: 'left' | 'right'; below: boolean }

// The live loupe reserves the longest reading. A placed pin only needs
// the visible characters, with a fixed slot for the copy icon.
export function pinSize(formats: readonly ColorFormat[], hex?: string) {
  const n = formats.length
  if (n === 1) {
    const key = formats[0]
    const maxChars = key === 'HEX' ? 7 : key === 'RGB' ? 11 : 14
    const chars = hex ? colorValues(hex)[key].replaceAll('  ', ' ').length : maxChars
    // 12px monospace, plus the marker, title, icon and padding.
    return { w: pinWidth + 52 + Math.ceil(chars * 7.25), h: pinHeight }
  }
  return { w: n ? 168 : 120, h: n ? 50 + n * 22 : pinHeight }
}

export function pinCorner(
  p: Point,
  width: number,
  height: number,
  formats: ColorFormat[],
  hex?: string,
  scale = 1,
): Item['pinCorner'] {
  const { w, h } = pinSize(formats, hex)
  const left = p.x + (w - pinWidth / 2) * scale + 8 > width
  const above = p.y >= h * scale + 8 || p.y + h * scale > height - 56
  return above ? (left ? 'above-left' : 'above-right') : left ? 'below-left' : 'below-right'
}

// Keep the saved marker dimensions and sample point compatible with older
// boards. The footprint follows the visible reading and local formats.
export function pinCard(a: Item, formats: readonly ColorFormat[], direction?: PinLabel): PinLabel {
  const size = pinSize(formats, a.palette?.[0])
  const scale = a.w / pinWidth
  const w = size.w * scale,
    h = size.h * scale
  const head = direction?.head ?? (a.pinCorner?.endsWith('left') ? 'right' : 'left')
  const below = direction?.below ?? a.pinCorner?.startsWith('below') ?? false
  return positionPin(a, { w, h, head, below })
}

function positionPin(a: Item, { w, h, head, below }: Omit<PinLabel, 'x' | 'y'>): PinLabel {
  return { x: head === 'left' ? a.x : a.x + a.w - w, y: a.y + a.h - (below ? 0 : h), w, h, head, below }
}

// Try both sides above and below the tip. Prefer open space around nearby
// points, then minimize overlap when even four orientations cannot fit.
// Freeze orientations during gestures so the grabbed edge follows the pointer.
export function pinLayout(
  items: Item[],
  formats: readonly ColorFormat[],
  duringDrag?: ReadonlyMap<string, PinLabel>,
) {
  const pins = items.filter((a) => a.colorPin)
  const labels = new Map<string, PinLabel>()
  for (const a of pins) {
    const fixed = duringDrag?.get(a.id)
    const first = pinCard(a, formats, fixed)
    if (fixed || pins.length === 1) {
      labels.set(a.id, first)
      continue
    }
    const gap = (4 * a.w) / pinWidth
    function cost(c: PinLabel) {
      let overlap = 0,
        neighbors = 0
      for (const r of labels.values()) {
        const dx = Math.min(c.x + c.w, r.x + r.w) - Math.max(c.x, r.x) + gap
        const dy = Math.min(c.y + c.h, r.y + r.h) - Math.max(c.y, r.y) + gap
        if (dx > 0 && dy > 0) overlap += dx * dy
      }
      for (const other of pins) {
        if (other === a || labels.has(other.id)) continue
        const x = other.x + other.w / 2,
          y = other.y + other.h
        if (x < c.x - gap || x > c.x + c.w + gap) continue
        if (y >= c.y - gap && y <= c.y + c.h + gap) overlap += other.w * other.w
        if (Math.abs(y - a.y - a.h) < c.h) neighbors++
      }
      return overlap + neighbors * gap * gap
    }
    let best = first,
      score = cost(first)
    for (let i = 1; i < 4 && score > 0; i++) {
      const candidate = positionPin(a, {
        ...first,
        head: i % 2 ? (first.head === 'left' ? 'right' : 'left') : first.head,
        below: i >= 2 ? !first.below : first.below,
      })
      const value = cost(candidate)
      if (value < score) {
        score = value
        best = candidate
      }
    }
    labels.set(a.id, best)
  }
  return labels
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
