import { tr } from './i18n.ts'
// Weighted median cut on a small canvas. Transparent pixels don't contribute.
type RGB = [number, number, number]
export function paletteOf(data: Uint8ClampedArray, count = 6) {
  const samples: RGB[] = []
  for (let i = 0; i < data.length; i += 4)
    if (data[i + 3] > 96) samples.push([data[i], data[i + 1], data[i + 2]])
  if (!samples.length) return []
  const groups = [samples]
  while (groups.length < count) {
    let channel = 0,
      index = -1,
      best = 0
    groups.forEach((g, j) => {
      for (let c = 0; c < 3; c++) {
        let lo = 255,
          hi = 0
        for (const p of g) {
          lo = Math.min(lo, p[c])
          hi = Math.max(hi, p[c])
        }
        const score = (hi - lo) * Math.sqrt(g.length)
        if (score > best && hi - lo > 10) {
          best = score
          index = j
          channel = c
        }
      }
    })
    if (index < 0) break
    const pixels = groups[index].sort((a, b) => a[channel] - b[channel])
    let cut = Math.floor(pixels.length / 2)
    const mid = pixels[cut][channel]
    if (mid === pixels[0][channel]) {
      while (pixels[cut][channel] === mid) cut++
    } else while (pixels[cut - 1][channel] === mid) cut--
    groups.push(pixels.splice(cut))
  }
  return groups
    .map((g) => [0, 1, 2].map((c) => Math.round(g.reduce((sum, p) => sum + p[c], 0) / g.length)))
    .sort(([r, g, b], [x, y, z]) => (r - x) * 0.213 + (g - y) * 0.715 + (b - z) * 0.072)
    .map((pixel) => '#' + pixel.map((v) => v.toString(16).padStart(2, '0')).join(''))
}
export async function extract(src: string, crop?: import('./model.ts').Rect, flip = false, count = 6) {
  const img = new Image()
  img.crossOrigin = 'anonymous'
  img.src = src
  await img.decode()
  const canvas = document.createElement('canvas')
  canvas.width = 80
  canvas.height = 80
  const c = canvas.getContext('2d')!
  if (crop) {
    const { x, y, w, h } = crop
    const iw = img.naturalWidth,
      ih = img.naturalHeight
    c.drawImage(img, (flip ? 1 - x - w : x) * iw, y * ih, w * iw, h * ih, 0, 0, 80, 80)
  } else c.drawImage(img, 0, 0, 80, 80)
  const result = paletteOf(c.getImageData(0, 0, 80, 80).data, count)
  if (!result.length) throw Error(tr('Transparent image has no visible colors'))
  return result
}
