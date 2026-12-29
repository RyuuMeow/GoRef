import type { CanvasPrefs, Item } from './model.ts'
import { check, type Args } from './cliEdits.ts'
import { frameTimes, pageNumbers, integer, imageArea, viewPose, timecode } from './cliRanges.ts'
import { resolution } from './framing.ts'
import { source } from './storage.ts'

function surface(width: number, height: number) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return canvas
}
function png(canvas: HTMLCanvasElement) {
  const url = canvas.toDataURL('image/png')
  check(url.startsWith('data:image/png;base64,'), 'Unable to render PNG')
  return url.slice('data:image/png;base64,'.length)
}
function fit(width: number, height: number, edge: number) {
  return resolution(Math.min(edge, Math.max(width, height)), width / height)
}

// Draw each tile before seeking again. Only one decoder and one output sheet
// are needed even for a long movie. A single PNG has no captions or margins.
async function tiles(
  arg: Args,
  separate: boolean,
  values: number[],
  label: (n: number) => string,
  render: (n: number, size: number) => Promise<HTMLVideoElement | HTMLCanvasElement>,
  signal: AbortSignal,
) {
  const grid = !separate && values.length > 1
  const cols = integer(arg.cols ?? Math.ceil(Math.sqrt(values.length)), 1, values.length)
  const rows = Math.ceil(values.length / cols)
  const edge = integer(arg.edge ?? (grid ? 2048 : separate ? 768 : 2048), 128, 4096)
  let sheet: HTMLCanvasElement | undefined
  let cellW = 0,
    cellH = 0,
    caption = 0
  const files: string[] = []
  let length = 0
  for (const [i, v] of values.entries()) {
    signal.throwIfAborted()
    const image = await render(v, grid ? Math.ceil(edge / Math.max(cols, 1)) : edge)
    const w = image instanceof HTMLVideoElement ? image.videoWidth : image.width
    const h = image instanceof HTMLVideoElement ? image.videoHeight : image.height
    check(w > 0 && h > 0, 'Empty media frame')
    if (!grid) {
      const size = fit(w, h, edge)
      const canvas = image instanceof HTMLCanvasElement ? image : surface(size.width, size.height)
      if (image !== canvas) canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height)
      const data = png(canvas)
      if (!separate) return { png: data }
      length += data.length
      check(length <= 44_739_000, 'Images exceed 32 MiB. Reduce edge or request fewer images.')
      files.push(data)
      continue
    }
    if (!sheet) {
      caption = Math.max(20, Math.min(36, Math.floor(edge / rows / 10)))
      const ratio = Math.min(2.5, Math.max(0.5, w / h))
      cellW = Math.floor(Math.min(edge / cols, (edge / rows - caption) * ratio))
      cellH = Math.floor(cellW / ratio)
      check(cellW >= 96 && cellH >= 48, 'Increase edge or adjust cols for legible captions')
      sheet = surface(cellW * cols, (cellH + caption) * rows)
      const ctx = sheet.getContext('2d')!
      ctx.fillStyle = '#1f2228'
      ctx.fillRect(0, 0, sheet.width, sheet.height)
      ctx.fillStyle = '#fafafa'
      ctx.font = Math.floor(caption * 0.58) + 'px Consolas,monospace'
      ctx.textBaseline = 'middle'
      ctx.textAlign = 'center'
    }
    const ctx = sheet.getContext('2d')!
    const x = (i % cols) * cellW,
      y = Math.floor(i / cols) * (cellH + caption)
    const k = Math.min((cellW - 4) / w, (cellH - 4) / h)
    ctx.drawImage(image, x + (cellW - w * k) / 2, y + (cellH - h * k) / 2, w * k, h * k)
    ctx.fillText(label(v), x + cellW / 2, y + cellH + caption / 2, cellW - 8)
  }
  return sheet ? { png: png(sheet) } : { files, values }
}

function wait(
  video: HTMLVideoElement,
  event: 'loadeddata' | 'seeked',
  signal: AbortSignal,
  begin: () => void,
) {
  return new Promise<void>((resolve, reject) => {
    signal.throwIfAborted()
    const timer = setTimeout(() => finish(Error('Video decode timed out')), 12000)
    function finish(error?: Error) {
      clearTimeout(timer)
      signal.removeEventListener('abort', failed)
      video.removeEventListener(event, ready)
      video.removeEventListener('error', failed)
      if (error) reject(error)
      else resolve()
    }
    function ready() {
      finish()
    }
    function failed() {
      finish(Error('Cannot decode video or request expired'))
    }
    signal.addEventListener('abort', failed, { once: true })
    video.addEventListener(event, ready, { once: true })
    video.addEventListener('error', failed, { once: true })
    try {
      begin()
    } catch {
      failed()
    }
  })
}

async function frames(url: string, arg: Args, separate: boolean, signal: AbortSignal) {
  const video = document.createElement('video')
  video.crossOrigin = 'anonymous'
  video.preload = 'auto'
  video.muted = true
  try {
    await wait(video, 'loadeddata', signal, () => {
      video.src = url
    })
    const times = frameTimes(arg, video.duration)
    return await tiles(
      arg,
      separate,
      times,
      timecode,
      async (time) => {
        if (time !== video.currentTime)
          await wait(video, 'seeked', signal, () => {
            video.currentTime = time
          })
        return video
      },
      signal,
    )
  } finally {
    video.removeAttribute('src')
    video.load()
  }
}

export async function inspectMedia(cmd: string, a: Item, arg: Args, separate: boolean, prefs: CanvasPrefs) {
  // No arbitrary paths or network URLs. Resolve handles on the requested board.
  check(a.asset && !a.asset.missing, 'Expected an available imported file')
  const url = source(a)
  check(url, 'File unavailable')
  const signal = AbortSignal.timeout(75000)
  if (cmd === 'frames') {
    check(a.kind === 'video' && !a.audioOnly, 'Expected a video')
    return frames(url, arg, separate, signal)
  }
  if (cmd === 'pages') {
    check(a.kind === 'pdf', 'Expected a PDF')
    const pages = pageNumbers(arg, a.pages!, a.page!)
    const { renderPDF } = await import('./pdf.ts')
    return tiles(
      arg,
      separate,
      pages,
      (v) => 'Page ' + v,
      (v, size) => renderPDF(url, v, size, size, signal),
      signal,
    )
  }
  if (cmd === 'model') {
    check(a.kind === 'model', 'Expected a 3D model')
    const pose = viewPose(arg, a.pose)
    const size = resolution(integer(arg.edge ?? 1600, 128, 4096), a.modelRatio)
    const canvas = surface(size.width, size.height)
    const { drawPose } = await import('./studio.ts')
    await drawPose(a.asset, url, pose, canvas, signal, a.light, prefs, a.modelRatio)
    return { png: png(canvas) }
  }
  check(cmd === 'image' && a.kind === 'image', 'Expected an image')
  const img = new Image()
  img.crossOrigin = 'anonymous'
  img.src = url
  await img.decode()
  const {
    area: { x, y, w, h },
    outW,
    outH,
  } = imageArea(arg, img.naturalWidth, img.naturalHeight)
  const canvas = surface(outW, outH)
  canvas.getContext('2d')!.drawImage(img, x, y, w, h, 0, 0, outW, outH)
  return { png: png(canvas) }
}
