import { exportFrame, fileStem, type ImageOptions } from './exportLayout.ts'
import { embedded } from './links.ts'
import { drawFileTile, filePreview } from './filePreview'
import { isDocument } from './documents'
import { tr } from './i18n.ts'
import { invoke } from '@tauri-apps/api/core'
import { type Item, type Asset, type Board, type Rect, type CanvasPrefs, textScale } from './model.ts'
import { bake, png } from './bake.ts'
import { shortAudio } from './wave.ts'
import { raster } from './clipboard.ts'
import { source, desktop, fromFile, discard, browserFile } from './storage.ts'
import { gif } from './Playback.tsx'
import { runsOf, runFont } from './rich.ts'
import { uncrop } from './crop.ts'

function exportName(a: Item) {
  if (a.kind === 'text' && a.crop && a.name === a.text?.split('\n')[0].slice(0, 60)) return tr('Text')
  return a.name
}
function stem(a: Item) {
  return (
    exportName(a)
      .replace(/\.(?:[a-z0-9]{2,5}|markdown)$/i, '')
      .replace(/[\\/:*?"<>|]/g, '_')
      .slice(0, 75) || 'GoRef'
  )
}
function surface(w: number, h: number) {
  const c = document.createElement('canvas')
  const zoom = Math.min(1, 16384 / w, 16384 / h, Math.sqrt(48e6 / w / h))
  c.width = Math.max(1, Math.round(w * zoom))
  c.height = Math.max(1, Math.round(h * zoom))
  const ctx = c.getContext('2d')!
  ctx.scale(c.width / w, c.height / h)
  return ctx
}
async function imageFile(a: Item) {
  const img = new Image()
  img.crossOrigin = 'anonymous'
  img.src = source(a)!
  await img.decode()
  const c = a.crop!,
    w = img.naturalWidth,
    h = img.naturalHeight
  const ctx = surface(c.w * w, c.h * h)
  if (a.grayscale) ctx.filter = 'grayscale(1)'
  if (a.flip) {
    ctx.translate(c.w * w, 0)
    ctx.scale(-1, 1)
  }
  ctx.drawImage(img, (a.flip ? 1 - c.x - c.w : c.x) * w, c.y * h, c.w * w, c.h * h, 0, 0, c.w * w, c.h * h)
  return png(ctx.canvas, stem(a) + tr(' Crop'))
}
export function words(a: Item, scale = 2) {
  const full = uncrop(a)
  const ctx = surface(a.w * scale, a.h * scale)
  ctx.scale(scale, scale)
  ctx.translate(full.x - a.x, full.y - a.y)
  ctx.scale(textScale(a), textScale(a))
  ctx.textBaseline = 'alphabetic'
  const widthLimit = full.w / textScale(a) - 36
  if (a.paper) {
    ctx.fillStyle = a.paper
    ctx.beginPath()
    ctx.roundRect(0, 0, full.w / textScale(a), full.h / textScale(a), 12)
    ctx.fill()
    ctx.translate(18, 14)
  }
  const lines: ReturnType<typeof runsOf>[] = [[]]
  let widthUsed = 0
  for (const run of runsOf(a)) {
    for (const [i, text] of run.text.split('\n').entries()) {
      if (i) {
        lines.push([])
        widthUsed = 0
      }
      if (!a.paper) {
        lines.at(-1)!.push({ ...run, text })
        continue
      }
      ctx.font = runFont(run)
      let chunk = ''
      for (const char of text) {
        const advance = ctx.measureText(char).width
        if (widthUsed && widthUsed + advance > widthLimit) {
          if (chunk) lines.at(-1)!.push({ ...run, text: chunk })
          lines.push([])
          chunk = ''
          widthUsed = 0
        }
        chunk += char
        widthUsed += advance
      }
      lines.at(-1)!.push({ ...run, text: chunk })
    }
  }
  const heights = lines.map((line) => Math.max(a.weight ?? 24, ...line.map((r) => r.weight)))
  let y = a.paperMin
    ? Math.max(0, (full.h / textScale(a) - 28 - heights.reduce((sum, h) => sum + h * 1.32, 0)) / 2)
    : 0
  for (const [i, line] of lines.entries()) {
    const height = heights[i]
    let x = 0
    if (a.paper) {
      const width = line.reduce((sum, run) => {
        ctx.font = runFont(run)
        return sum + ctx.measureText(run.text).width
      }, 0)
      x = (widthLimit - width) / 2
    }
    for (const run of line) {
      ctx.font = runFont(run)
      ctx.fillStyle = run.color
      ctx.shadowColor = run.shadow ? '#0008' : 'transparent'
      ctx.shadowOffsetY = scale * textScale(a)
      ctx.shadowBlur = 4 * scale * textScale(a)
      const baseline = y + height * 1.02
      const width = ctx.measureText(run.text).width
      ctx.fillText(run.text, x, baseline)
      if (run.underline) ctx.fillRect(x, baseline + run.weight * 0.08, width, Math.max(1, run.weight / 16))
      x += width
    }
    y += height * 1.32
  }
  return ctx.canvas
}
async function localSource(a: Item) {
  const url = source(a)
  if (!url) throw Error(tr('Asset has no readable source'))
  const response = await fetch(url)
  if (!response.ok) throw Error(tr('Asset not found'))
  const blob = await response.blob()
  const extension: Record<string, string> = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
    'image/gif': 'gif',
    'video/mp4': 'mp4',
    'video/webm': 'webm',
    'video/ogg': 'ogv',
    'video/quicktime': 'mov',
    'audio/mpeg': 'mp3',
    'audio/flac': 'flac',
    'audio/wav': 'wav',
    'audio/mp4': 'm4a',
    'audio/ogg': 'ogg',
  }
  const ext = extension[blob.type] ?? url.match(/\.(\w{2,5})(?=$|[?#])/)?.[1]
  if (!ext) throw Error(tr('Could not determine file format'))
  return fromFile(new File([blob], stem(a) + '.' + ext, { type: blob.type }))
}
async function movie(a: Item) {
  if (!desktop) throw Error(tr('Use GoRef for Windows to export cropped video or GIFs'))
  const original = a.asset ?? (await localSource(a))
  const { x, y, w, h } = a.crop!
  try {
    return await invoke<Asset>('crop_movie', {
      id: original.id,
      area: [x, y, w, h],
      flip: !!a.flip,
      gray: !!a.grayscale,
    })
  } finally {
    if (!a.asset) await discard([original])
  }
}
type MovieEncoder = (a: Item) => Promise<Asset>
async function render(a: Item, canvas: CanvasPrefs, encode: MovieEncoder = movie): Promise<Asset> {
  if (a.kind === 'file') {
    const scale = 1024 / Math.max(a.w, a.h)
    const ctx = surface(a.w * scale, a.h * scale)
    ctx.scale(scale, scale)
    drawFileTile(ctx, a, await filePreview(a))
    return fromFile(await png(ctx.canvas, stem(a)))
  }
  if (isDocument(a)) {
    const { documentCanvas } = await import('./documentExport')
    return fromFile(await png(await documentCanvas(a), stem(a)))
  }
  if (a.trim) return shortAudio(a)
  if (a.kind === 'model') return fromFile(await bake(a, null, new AbortController().signal, canvas))
  if (a.kind === 'video' || gif(a)) return encode(a)
  if (a.kind === 'image') return fromFile(await imageFile(a))
  const drawn = a.kind === 'text' ? words(a) : raster([a])
  if (!drawn) throw Error(tr('Could not export the cropped area of this object'))
  return fromFile(await png(drawn, stem(a) + (a.crop ? tr(' Crop') : '')))
}
export const hasCut = (a: Item) => !!(a.trim || a.crop)
// A public copy has a new source. Never spread the old item here, since URLs,
// hidden runs, spare swatches and original asset IDs must all stay private.
export async function materialize(list: Item[], canvas: CanvasPrefs, encode?: MovieEncoder, legacy = false) {
  const generated: Asset[] = [],
    items: Item[] = []
  try {
    for (const a of list) {
      if (!hasCut(a) && !(legacy && (isDocument(a) || a.kind === 'file'))) {
        items.push(a)
        continue
      }
      const asset = await render(a, canvas, encode)
      generated.push(asset)
      const { x, y, w, h, id, added, locked, group, subgroups, parent } = a
      const result: Item = {
        x,
        y,
        w,
        h,
        id,
        name: exportName(a),
        added,
        locked,
        group,
        subgroups,
        parent,
        asset,
        kind: a.trim ? 'audio' : a.kind === 'video' ? 'video' : 'image',
      }
      if (a.trim) result.duration = a.trim.end - a.trim.start
      else if (a.kind === 'video') result.duration = a.duration
      if (a.crop && a.naturalW && a.naturalH) {
        result.naturalW = Math.round(a.naturalW * a.crop.w)
        result.naturalH = Math.round(a.naturalH * a.crop.h)
      }
      items.push(result)
    }
    return { items, generated }
  } catch (e) {
    await discard(generated)
    throw e
  }
}
function markdownAsset(a: Item) {
  return fromFile(new File([a.text ?? ''], stem(a) + '.md', { type: 'text/markdown' }))
}

export async function openInDefaultApp(a: Item, linked: boolean) {
  const asset = a.kind === 'markdown' ? await markdownAsset(a) : a.asset
  if (!asset || asset.missing) throw Error(tr('Asset not found'))
  try {
    return await invoke<boolean>('open_media', { id: asset.id, linked })
  } finally {
    if (asset !== a.asset) await discard([asset])
  }
}

function download(blob: Blob, name: string) {
  const el = document.createElement('a')
  el.href = URL.createObjectURL(blob)
  el.download = name
  el.click()
  setTimeout(() => URL.revokeObjectURL(el.href), 30000)
}

async function fileFor(a: Item, canvas: CanvasPrefs, encode?: MovieEncoder): Promise<Asset> {
  if (a.asset?.missing) throw Error(tr('Asset not found'))
  if (a.kind === 'markdown') return markdownAsset(a)
  if (hasCut(a)) return render(a, canvas, encode)
  if (a.kind === 'box' || a.kind === 'link' || embedded(a.src) || a.kind === 'shape') {
    const { boardCanvas } = await import('./preview.ts')
    const { frame } = exportFrame([a])
    const image = await boardCanvas(
      { name: a.name, canvas, items: [{ ...a, parent: undefined }] },
      false,
      Math.min(4096, Math.max(640, Math.ceil(Math.max(frame.w, frame.h)))),
      true,
      frame,
    )
    if (!image) throw Error(tr('Could not create PNG image'))
    return fromFile(await png(image, stem(a)))
  }
  return a.asset ?? (source(a) ? localSource(a) : render(a, canvas, encode))
}

async function saveAsset(asset: Asset) {
  if (desktop) return invoke<boolean>('export_media', { id: asset.id })
  const blob = browserFile(asset.id)
  if (!blob) throw Error(tr('Asset not found'))
  download(blob, asset.name)
  return true
}

export async function exportOne(a: Item, canvas: CanvasPrefs, encode?: MovieEncoder) {
  const asset = await fileFor(a, canvas, encode)
  try {
    return await saveAsset(asset)
  } finally {
    if (asset !== a.asset) await discard([asset])
  }
}

export async function exportSeparate(list: Item[], canvas: CanvasPrefs, name: string, encode?: MovieEncoder) {
  const generated: Asset[] = []
  const assets: Asset[] = []
  try {
    await document.fonts.ready
    for (const a of list) {
      try {
        const asset = await fileFor(a, canvas, encode)
        assets.push(asset)
        if (asset !== a.asset) generated.push(asset)
      } catch (error) {
        throw Error(a.name + ' · ' + (error instanceof Error ? error.message : String(error)))
      }
    }
    if (desktop) return await invoke<boolean>('export_batch', { ids: assets.map((a) => a.id) })
    const { selectionZip } = await import('./zipExport.ts')
    const files = assets.map((asset) => {
      const blob = browserFile(asset.id)
      if (!blob) throw Error(tr('Asset not found'))
      return { name: asset.name, blob }
    })
    download(await selectionZip(files), fileStem(name) + '.zip')
    return true
  } finally {
    await discard(generated)
  }
}

export async function renderPicture(board: Board, list: Item[], frame: Rect, options: ImageOptions) {
  await document.fonts.ready
  const { boardCanvas } = await import('./preview.ts')
  const { edge, margin, transparent, format } = options
  const canvas = await boardCanvas(
    { ...board, items: list.map((a) => ({ ...a, parent: undefined })) },
    false,
    edge,
    transparent && format !== 'jpg',
    frame,
    margin,
  )
  if (!canvas) throw Error(tr('There is nothing to export on this canvas'))
  const type = 'image/' + (format === 'jpg' ? 'jpeg' : format)
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, type, 0.95))
  if (!blob || blob.type !== type) throw Error(tr('Image format unavailable. Try PNG.'))
  const file = new File([blob], fileStem(board.name) + '.' + format, { type })
  return { file, width: canvas.width, height: canvas.height }
}

export async function exportPicture(board: Board, list: Item[], frame: Rect, options: ImageOptions) {
  const { file } = await renderPicture(board, list, frame, options)
  const asset = await fromFile(file)
  try {
    return await saveAsset(asset)
  } finally {
    await discard([asset])
  }
}
