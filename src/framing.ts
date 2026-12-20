import { rect, type Rect, type Item, clamp } from './model.ts'
import { uncrop } from './crop.ts'
import { initialPose } from './orbit.ts'

// 400 by 300 is the neutral projection space. Auto-framed objects only use
// the visible part. The stored ratio keeps the object stable while orbiting.
export function silhouette(data: Uint8Array, width: number, height: number): Rect {
  let l = width,
    r = -1,
    t = height,
    b = -1
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] < 4) continue
      l = Math.min(l, x)
      r = Math.max(r, x)
      t = Math.min(t, y)
      b = Math.max(b, y)
    }
  if (r < l) return rect(0, 0, 400, 300)
  const dx = 400 / width,
    dy = 300 / height
  const w = (r - l + 1) * dx,
    h = (b - t + 1) * dy
  const pad = Math.max(2, Math.max(w, h) * 0.03)
  // WebGL readbacks are bottom-up.
  return rect(l * dx - pad, (height - 1 - b) * dy - pad, w + 2 * pad, h + 2 * pad)
}
export function filmGate(subject: Rect, ratio: number) {
  const w = Math.max(subject.w, subject.h * ratio),
    h = w / ratio
  return rect(subject.x + (subject.w - w) / 2, subject.y + (subject.h - h) / 2, w, h)
}
export function resolution(size: number, ratio = 4 / 3) {
  return {
    width: Math.max(1, Math.round(size * Math.min(1, ratio))),
    height: Math.max(1, Math.round(size / Math.max(1, ratio))),
  }
}
export function fitModel(a: Item, subject: Rect): Item {
  const full = uncrop(a)
  const gate = a.modelRatio ? filmGate(subject, a.modelRatio) : rect(0, 0, 400, 300)
  const p = a.pose ?? initialPose
  const scale = Math.min(full.w / gate.w, full.h / gate.h)
  const cx = full.x + full.w / 2 + (subject.x + subject.w / 2 - gate.x - gate.w / 2) * scale
  const cy = full.y + full.h / 2 + (subject.y + subject.h / 2 - gate.y - gate.h / 2) * scale
  const w = subject.w * scale,
    h = subject.h * scale
  return {
    ...full,
    modelRatio: clamp(w / h, 0.01, 100),
    x: cx - w / 2,
    y: cy - h / 2,
    w,
    h,
    pose: a.pose ? { ...p, x: 0, y: 0, zoom: 1 } : undefined,
  }
}
