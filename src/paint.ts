export type HSV = { h: number; s: number; v: number }
export type RGB = [number, number, number]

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
