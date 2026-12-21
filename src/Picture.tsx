import { useEffect, useState, useLayoutEffect } from 'react'
import { type Item } from './model.ts'
import { imageEdge, previewPixels } from './performance.ts'
import { browserFile } from './storage.ts'

// Zoom can cross several resolution thresholds in one gesture. Keep the
// previous frame until the user settles on a size.
export function useSettledSize(wanted: number) {
  const [size, resize] = useState(wanted)
  useEffect(() => {
    if (wanted === size) return
    const timer = setTimeout(() => resize(wanted), 140)
    return () => clearTimeout(timer)
  }, [wanted, size])
  return size
}

const cache = new Map<string, Blob>()
let bytes = 0
const waiting = new Map<string, { task: Promise<Blob | undefined>; users: AbortSignal[] }>()
// Copies of an asset can share a single decoded URL. Revoke it when its last
// canvas or library view unmounts, even though the compressed preview is cached.
const active = new WeakMap<Blob, { url: string; users: number }>()
function useImageURL(blob: Blob | undefined) {
  const [url, set] = useState<string>()
  useLayoutEffect(() => {
    if (!blob) {
      set(undefined)
      return
    }
    const image = active.get(blob) ?? { url: URL.createObjectURL(blob), users: 0 }
    active.set(blob, image)
    image.users++
    set(image.url)
    return () => {
      if (!--image.users) {
        active.delete(blob)
        URL.revokeObjectURL(image.url)
      }
    }
  }, [blob])
  return url
}
// Bound simultaneous full-size decodes even if a board reveals hundreds of images.
const slots = [Promise.resolve(), Promise.resolve()]
let next = 0

async function shrink(a: Item, src: string, edge: number) {
  const file = browserFile(a.asset!.id) ?? (await (await fetch(src)).blob())
  // Keep animated formats on the browser's native playback path.
  if (/\.(png|webp|avif)$/i.test(a.asset!.name)) {
    const header = await file.slice(0, 1024).text()
    if (/acTL|ANIM|avis/.test(header)) return
  }
  const bitmap = await createImageBitmap(file, {
    ...(a.naturalW! >= a.naturalH! ? { resizeWidth: edge } : { resizeHeight: edge }),
    resizeQuality: 'high',
  })
  const canvas = document.createElement('canvas')
  try {
    if (Math.max(bitmap.width, bitmap.height) > edge) return
    canvas.width = bitmap.width
    canvas.height = bitmap.height
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.drawImage(bitmap, 0, 0)
    return await new Promise<Blob | undefined>((resolve) =>
      canvas.toBlob((b) => resolve(b ?? undefined), 'image/png'),
    )
  } finally {
    bitmap.close()
    canvas.width = canvas.height = 0
  }
}

function request(a: Item, src: string, edge: number, signal: AbortSignal) {
  const key = src + ':' + edge
  const hit = cache.get(key)
  if (hit) {
    cache.delete(key)
    cache.set(key, hit)
    return Promise.resolve(hit)
  }
  const pending = waiting.get(key)
  if (pending) {
    pending.users.push(signal)
    return pending.task
  }
  const users = [signal]
  const slot = next++ % slots.length
  const task = slots[slot]
    .then(async () => {
      if (users.every((user) => user.aborted)) return
      const blob = await shrink(a, src, edge)
      if (!blob) return
      cache.set(key, blob)
      bytes += blob.size
      while (bytes > 16 * 1024 * 1024 || cache.size > 96) {
        const [first, old] = cache.entries().next().value!
        cache.delete(first)
        bytes -= old.size
      }
      return blob
    })
    .catch(() => undefined)
    .finally(() => waiting.delete(key))
  slots[slot] = task.then(() => {})
  waiting.set(key, { task, users })
  return task
}

type Props = { a: Item; src: string; zoom: number; thumbnail?: boolean; fail?: () => void }

export function Picture(props: Props) {
  const { a, src, fail } = props
  const image = {
    draggable: false,
    alt: a.name,
    style: { filter: a.grayscale ? 'grayscale(1)' : '' },
    decoding: 'async' as const,
    crossOrigin: a.asset ? ('anonymous' as const) : undefined,
  }
  if (!src || !imageEdge(a, 1)) return <img {...image} src={src} onError={fail} />
  return <Scaled key={src} {...props} image={image} />
}

function Scaled({
  a,
  src,
  zoom,
  thumbnail,
  fail,
  image,
}: Props & { image: React.ImgHTMLAttributes<HTMLImageElement> }) {
  const edge = useSettledSize(imageEdge(a, thumbnail ? 200 : previewPixels(a, zoom, devicePixelRatio)))
  const [preview, show] = useState<Blob | null>()
  const url = useImageURL(preview ?? undefined)
  useEffect(() => {
    if (!edge) {
      show(undefined)
      return
    }
    const controller = new AbortController()
    void request(a, src, edge, controller.signal).then((blob) => {
      if (!controller.signal.aborted) show(blob ?? null)
    })
    return () => controller.abort()
  }, [src, edge])
  return (
    <img
      {...image}
      src={edge && preview !== null ? url : src}
      onError={() => (url && edge ? show(null) : fail?.())}
    />
  )
}
