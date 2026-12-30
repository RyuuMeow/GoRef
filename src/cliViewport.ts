import { check } from './cliEdits.ts'
import { windowPixels } from './windowFrame.ts'

// Crop inward at fractional DPI. No title bar, tab strip or other windows.
export async function viewportCanvas(edge: number, stillCurrent: () => boolean) {
  const board = document.querySelector<HTMLElement>('.board')
  check(board && !document.hidden, 'Show the GoRef canvas first')
  const rect = board.getBoundingClientRect()
  const width = innerWidth,
    height = innerHeight
  const { w, h, bgra } = await windowPixels()
  const now = board.getBoundingClientRect()
  check(
    stillCurrent() &&
      !document.hidden &&
      width === innerWidth &&
      height === innerHeight &&
      rect.left === now.left &&
      rect.top === now.top &&
      rect.width === now.width &&
      rect.height === now.height,
    'View changed during capture. Read context again.',
  )
  const x = Math.max(0, Math.ceil((rect.left * w) / width))
  const y = Math.max(0, Math.ceil((rect.top * h) / height))
  const cw = Math.min(w, Math.floor((rect.right * w) / width)) - x
  const ch = Math.min(h, Math.floor((rect.bottom * h) / height)) - y
  check(cw > 0 && ch > 0, 'Canvas unavailable')
  const pixels = new ImageData(cw, ch)
  let dest = 0
  for (let row = 0; row < ch; row++) {
    let pos = 4 * ((y + row) * w + x)
    for (let col = 0; col < cw; col++, pos += 4) {
      pixels.data[dest++] = bgra[pos + 2]
      pixels.data[dest++] = bgra[pos + 1]
      pixels.data[dest++] = bgra[pos]
      pixels.data[dest++] = 255
    }
  }
  const full = document.createElement('canvas')
  full.width = cw
  full.height = ch
  full.getContext('2d')!.putImageData(pixels, 0, 0)
  const scale = edge / Math.max(cw, ch)
  if (scale >= 1) return full
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(cw * scale))
  canvas.height = Math.max(1, Math.round(ch * scale))
  const ctx = canvas.getContext('2d')!
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(full, 0, 0, canvas.width, canvas.height)
  return canvas
}
