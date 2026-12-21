import { useSettledSize } from './Picture.tsx'
import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react'
import type { Item } from './model.ts'
import { source } from './storage.ts'

import { Playheads } from './playheads.ts'
export const PlaybackContext = createContext({
  loopVideo: false,
  gifHover: false,
  playheads: new Playheads(),
})
export function usePlayhead(a: Item) {
  const { playheads } = useContext(PlaybackContext)
  const entry = useMemo(
    () => playheads.forItem(a),
    [playheads, a.id, a.kind, a.added, a.asset?.size, a.playbackSrc, a.src],
  )
  useEffect(() => () => entry.flush(), [entry])
  return entry
}
export const gif = (a: Item) =>
  /\.gif(?:$|[?#])|[?&](?:format|fm)=gif(?:$|&)/i.test(a.asset?.name || a.src || '')

// Unmount the animated image outside the viewport. A canvas holds the GIF's
// first frame without running an animation for every library thumbnail.
export function Gif({
  a,
  thumbnail,
  thumbnailPixels,
  fail,
}: {
  a: Item
  thumbnail?: boolean
  thumbnailPixels?: number
  fail?: () => void
}) {
  const edge = useSettledSize(
    thumbnail ? Math.max(180, Math.min(2048, Math.ceil((thumbnailPixels ?? 0) / 128) * 128)) : 2048,
  )
  const { gifHover } = useContext(PlaybackContext)
  const wrap = useRef<HTMLSpanElement>(null)
  const poster = useRef<HTMLCanvasElement>(null)
  const [visible, show] = useState(false)
  const [hover, point] = useState(false)
  const src = source(a)!
  useEffect(() => {
    if (thumbnail) return
    const el = wrap.current!.closest('.node') || wrap.current!
    const observer = new IntersectionObserver(([entry]) => show(entry.isIntersecting))
    observer.observe(wrap.current!)
    const enter = () => point(true),
      leave = () => point(false)
    point(el.matches(':hover'))
    el.addEventListener('pointerenter', enter)
    el.addEventListener('pointerleave', leave)
    return () => {
      observer.disconnect()
      el.removeEventListener('pointerenter', enter)
      el.removeEventListener('pointerleave', leave)
    }
  }, [thumbnail])
  const playing = !thumbnail && visible && (!gifHover || hover)
  const failed = useRef(fail)
  failed.current = fail
  useEffect(() => {
    if (playing || (!thumbnail && !visible)) return
    const canvas = poster.current!
    const img = new Image()
    img.onload = () => {
      const scale = Math.min(1, edge / Math.max(img.naturalWidth, img.naturalHeight))
      canvas.width = Math.max(1, Math.round(img.naturalWidth * scale))
      canvas.height = Math.max(1, Math.round(img.naturalHeight * scale))
      canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height)
    }
    img.onerror = () => failed.current?.()
    img.src = src
    return () => {
      img.onload = null
      img.onerror = null
      img.removeAttribute('src')
    }
  }, [playing, visible, thumbnail, src, edge])
  return (
    <span ref={wrap} className="gifSurface" style={{ filter: a.grayscale ? 'grayscale(1)' : '' }}>
      {playing ? (
        <img draggable={false} alt={a.name} src={src} onError={fail} />
      ) : (
        <canvas ref={poster} aria-label={a.name} />
      )}
    </span>
  )
}
