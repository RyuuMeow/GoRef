import { lineRoute, routeBounds, labelWidth } from './routes.ts'
import { tr } from './i18n.ts'
import { bounds, inkScale, strokeSize, type Item } from './model.ts'
import { uncrop } from './crop.ts'
import { rectangleFill, strokePattern, shapePaths } from './paths.ts'
import { pinPath } from './paint.ts'
import { invoke } from '@tauri-apps/api/core'
import { desktop } from './storage.ts'

export function plainText(tree: Item[]) {
  const parts = tree.flatMap((a) =>
    a.kind === 'text' || a.kind === 'markdown'
      ? [a.text ?? '']
      : a.src && /^https?:/i.test(a.src)
        ? [a.src]
        : [],
  )
  if (!parts.length && tree.every((a) => a.kind === 'box')) return tree.map((a) => a.name).join('\r\n')
  return parts.join('\r\n')
}
export function raster(tree: Item[]) {
  const visuals = tree.filter((a) => ['shape', 'ink', 'palette'].includes(a.kind))
  if (!visuals.length) return
  const r = bounds(visuals.map(routeBounds))
  const pad = visuals.reduce(
    (n, a) =>
      a.kind === 'palette' || a.crop ? n : Math.max(n, Math.ceil((strokeSize(a) * inkScale(a)) / 2) + 1),
    0,
  )
  const w = r.w + pad * 2,
    h = r.h + pad * 2
  const scale = Math.min(2048 / w, 2048 / h, Math.max(1, 512 / Math.max(w, h)))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(w * scale))
  canvas.height = Math.max(1, Math.round(h * scale))
  const ctx = canvas.getContext('2d')!
  ctx.scale(canvas.width / w, canvas.height / h)
  ctx.translate(pad - r.x, pad - r.y)
  paintVectors(ctx, visuals, scale)
  return canvas
}

export function paintVectors(ctx: CanvasRenderingContext2D, visuals: Item[], scale: number) {
  for (const a of visuals) {
    const full = uncrop(a)
    ctx.save()
    if (a.crop) {
      ctx.beginPath()
      ctx.rect(a.x, a.y, a.w, a.h)
      ctx.clip()
    }
    ctx.translate(full.x, full.y)
    if (a.colorPin && a.palette) {
      const pin = new Path2D(pinPath)
      ctx.scale(full.w / 32, full.h / 40)
      ctx.fillStyle = 'white'
      ctx.fill(pin)
      ctx.beginPath()
      ctx.arc(16, 16, 11, 0, 2 * Math.PI)
      ctx.fillStyle = a.palette[0]
      ctx.fill()
      ctx.strokeStyle = '#16191e40'
      ctx.lineWidth = 1
      ctx.stroke()
    } else if (a.kind === 'palette') {
      const colors = a.palette ?? []
      for (const [i, color] of colors.entries()) {
        ctx.fillStyle = color
        const x = (i * full.w) / colors.length
        ctx.fillRect(x, 0, full.w / colors.length + (i + 1 < colors.length ? 1 / scale : 0), full.h)
      }
    } else {
      if (a.kind === 'ink') ctx.scale(inkScale(a), inkScale(a))
      ctx.lineCap = 'round'
      ctx.lineJoin = 'round'
      ctx.strokeStyle = a.color ?? '#000'
      ctx.lineWidth = strokeSize(a)
      ctx.setLineDash(strokePattern(a)?.split(' ').map(Number) ?? [])
      if (a.kind === 'shape') {
        const { d, head } = shapePaths(full)
        const path = new Path2D(d)
        const fill = rectangleFill(a)
        if (fill) {
          ctx.fillStyle = fill
          ctx.fill(path)
        }
        ctx.stroke(path)
        if (head) {
          ctx.setLineDash([])
          ctx.stroke(new Path2D(head))
        }
        if (full.lineLabel) {
          const { label } = lineRoute(full)
          const width = labelWidth(full.lineLabel)
          ctx.translate(label.x, label.y)
          ctx.scale(a.strokeScale ?? 1, a.strokeScale ?? 1)
          ctx.fillStyle = '#ffffff'
          ctx.beginPath()
          ctx.roundRect(-width / 2, -13, width, 26, 6)
          ctx.fill()
          ctx.fillStyle = '#22242a'
          ctx.textAlign = 'center'
          ctx.textBaseline = 'middle'
          ctx.font = '500 15px "Segoe UI",sans-serif'
          ctx.fillText(full.lineLabel, 0, 0, width - 12)
        }
      } else {
        ctx.beginPath()
        for (const p of a.points ?? []) ctx.lineTo(p.x, p.y)
        ctx.stroke()
      }
    }
    ctx.restore()
  }
}
export async function publish(tree: Item[], token: string) {
  const ids = [...new Set(tree.flatMap((a) => (a.asset ? [a.asset.id] : [])))]
  const text = plainText(tree)
  const canvas = raster(tree)
  if (desktop)
    return invoke<void>('copy_objects', {
      token,
      tree: JSON.stringify(tree),
      ids,
      text,
      image: canvas?.toDataURL('image/png').split(',')[1],
    })
  if (canvas && navigator.clipboard.write) {
    const image = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(Error(tr('Could not copy image'))))),
    )
    return navigator.clipboard.write([
      new ClipboardItem({
        'image/png': image,
        ...(text ? { 'text/plain': new Blob([text], { type: 'text/plain' }) } : {}),
      }),
    ])
  }
  return navigator.clipboard.writeText(text || tree.map((a) => a.name).join('\r\n'))
}
