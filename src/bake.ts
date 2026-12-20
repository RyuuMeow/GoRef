import { tr } from './i18n.ts'
import { type CanvasPrefs, type Item, rect } from './model.ts'
import { resolution } from './framing.ts'
import { uncrop } from './crop.ts'
import { source } from './storage.ts'
import { initialPose } from './orbit.ts'

export function png(canvas: HTMLCanvasElement, name: string) {
  return new Promise<File>((resolve, reject) =>
    canvas.toBlob((blob) => {
      if (!blob) return reject(Error(tr('Could not create PNG image')))
      resolve(new File([blob], name + '.png', { type: 'image/png' }))
    }, 'image/png'),
  )
}
async function ready(video: HTMLVideoElement, signal: AbortSignal) {
  signal.throwIfAborted()
  if (video.readyState >= 2 && !video.seeking) return
  if (video.error) throw Error(tr('Could not load video'))
  await new Promise<void>((resolve, reject) => {
    const done = () => {
      clearTimeout(timer)
      signal.removeEventListener('abort', done)
      for (const event of events) video.removeEventListener(event, check)
      if (video.readyState >= 2 && !video.seeking) resolve()
      else reject(Error(tr('Play the video to load a frame first')))
    }
    const check = () => {
      if (video.error || (video.readyState >= 2 && !video.seeking)) done()
    }
    const events = ['loadeddata', 'seeked', 'canplay', 'error']
    const timer = window.setTimeout(done, 8000)
    for (const event of events) video.addEventListener(event, check)
    signal.addEventListener('abort', done)
    video.preload = 'auto'
  })
}
export async function bake(a: Item, video: HTMLVideoElement | null, signal: AbortSignal, prefs: CanvasPrefs) {
  let input: HTMLVideoElement | HTMLCanvasElement, w: number, h: number
  let name = a.name
    .replace(/\.[a-z0-9]{2,5}$/i, '')
    .replace(/[\\/:*?"<>|]/g, '_')
    .slice(0, 90)
  const full = uncrop(a)
  if (a.kind === 'model') {
    const studio = await import('./studio.ts')
    const frame = document.createElement('canvas')
    Object.assign(frame, resolution(prefs.bakeWidth, a.modelRatio))
    await studio.drawPose(
      a.asset!,
      source(a)!,
      a.pose ?? initialPose,
      frame,
      signal,
      a.light,
      prefs,
      a.modelRatio,
    )
    input = frame
    w = frame.width
    h = frame.height
    name += tr(' Snapshot')
  } else {
    if (!video) throw Error(tr('This player cannot read video frames'))
    if (video.readyState < 2 || video.seeking) await ready(video, signal)
    input = video
    w = video.videoWidth
    h = video.videoHeight
    const ms = Math.round(video.currentTime * 1000)
    name +=
      ' ' +
      [Math.floor(ms / 60000), Math.floor(ms / 1000) % 60].map((x) => String(x).padStart(2, '0')).join('-') +
      '.' +
      String(ms % 1000).padStart(3, '0')
  }
  signal.throwIfAborted()
  const c = a.crop ?? rect(0, 0, 1, 1)
  // Match the tile's contain (model) or cover (video) before clipping the frame.
  const ratio = (a.kind === 'model' ? Math.max : Math.min)(w / full.w, h / full.h)
  const wholeVideo = a.kind === 'video' && !a.crop
  const fw = wholeVideo ? w : full.w * ratio,
    fh = wholeVideo ? h : full.h * ratio
  const scale = Math.min(1, 8192 / (fw * c.w), 8192 / (fh * c.h), Math.sqrt(24e6 / (fw * fh * c.w * c.h)))
  const out = document.createElement('canvas')
  out.width = Math.max(1, Math.round(fw * c.w * scale))
  out.height = Math.max(1, Math.round(fh * c.h * scale))
  const ctx = out.getContext('2d')!
  if (a.kind === 'model' && prefs.modelBackground !== 'transparent') {
    ctx.fillStyle = prefs.modelBackground
    ctx.fillRect(0, 0, out.width, out.height)
  }
  ctx.scale(out.width / (fw * c.w), out.height / (fh * c.h))
  ctx.drawImage(input, (fw - w) / 2 - c.x * fw, (fh - h) / 2 - c.y * fh)
  try {
    return await png(out, name)
  } catch (error) {
    if (error instanceof DOMException && error.name === 'SecurityError')
      throw Error(tr('This source blocks frame capture. Use a local video.'))
    throw error
  }
}
