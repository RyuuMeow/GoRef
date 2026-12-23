import { createContext, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { findOpening } from './videoPoster.ts'

// Moving the camera must never remount a playing media element or
// change its playback position.
export const Panning = createContext(false)

// A dozen decoders starting on the same pointerup can block the next drag.
// Keep the still visible and spread cold starts over subsequent frames.
const wakeups = new Set<() => void>()
let wakeTimer = 0
function wakeNext() {
  const next = wakeups.values().next().value
  if (next) {
    wakeups.delete(next)
    next()
  }
  wakeTimer = wakeups.size ? window.setTimeout(wakeNext, 80) : 0
}
export function queueWake(wake: () => void) {
  wakeups.add(wake)
  if (!wakeTimer) wakeTimer = window.setTimeout(wakeNext, 80)
  return () => {
    wakeups.delete(wake)
    if (!wakeups.size) {
      clearTimeout(wakeTimer)
      wakeTimer = 0
    }
  }
}

// Limit both the total RGBA pixels and the number of backing stores. Eviction
// leaves the native player in charge, including on devices without a 2D context.
const cache = new Map<HTMLCanvasElement, () => void>()
const maxPixels = 6 * 1024 * 1024
let pixels = 0
function release(canvas: HTMLCanvasElement) {
  if (!cache.delete(canvas)) return
  pixels -= canvas.width * canvas.height
  canvas.width = canvas.height = 0
}

// Opening a project can produce dozens of loadeddata events at once. Copy
// at most one paused frame per paint, never synchronously on pointerdown.
const queue = new Set<() => void>()
let scheduled = false
function drain() {
  const next = queue.values().next().value
  if (next) {
    queue.delete(next)
    next()
  }
  scheduled = queue.size > 0
  if (scheduled) requestAnimationFrame(drain)
}

// loadeddata and canplay can both fire before the compositor has a frame.
// A paused video that has already presented its frame may never call back,
// so give it a bounded fallback and keep all copies on the shared queue.
function schedule(video: HTMLVideoElement, capture: () => void, wait: number) {
  let timer: number | undefined
  let frame: number | undefined
  function cancel() {
    clearTimeout(timer)
    if (frame !== undefined) video.cancelVideoFrameCallback(frame)
    queue.delete(capture)
  }
  function enqueue() {
    cancel()
    queue.add(capture)
    if (!scheduled) {
      scheduled = true
      requestAnimationFrame(drain)
    }
  }
  if (wait) {
    timer = window.setTimeout(enqueue, wait)
    frame = video.requestVideoFrameCallback?.(enqueue)
  } else enqueue()
  return cancel
}

function hasPixels(ctx: CanvasRenderingContext2D, width: number, height: number) {
  // A failed video copy may silently leave the destination transparent.
  // Test coverage, not brightness: a black opening frame is legitimate.
  const row = ctx.getImageData(0, Math.floor(height / 2), width, 1).data
  for (let i = 3; i < row.length; i += 4) if (row[i]) return true
  return false
}

// The library's muted thumbnail is independent of the canvas playhead.
export function useLibraryPoster(src: string | undefined) {
  const pending = useRef<() => void>(undefined)
  useLayoutEffect(() => () => pending.current?.(), [src])
  return (video: HTMLVideoElement) => {
    if (!src || video.currentTime !== 0) return
    pending.current?.()
    pending.current = schedule(
      video,
      () => {
        pending.current = findOpening(src, video, (frame) => {
          video.currentTime = frame.currentTime
        })
      },
      100,
    )
  }
}

export function useVideoStill(enabled: boolean, openingSrc?: string) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const pending = useRef<() => void>(undefined)
  const captured = useRef<number>(undefined)
  const [state, setState] = useState<'empty' | 'saved' | 'restoring'>('empty')
  const [poster, setPoster] = useState(false)

  useEffect(() => {
    const element = canvas.current
    if (!openingSrc || !element || state === 'empty' || captured.current !== 0 || poster) return
    return findOpening(openingSrc, element, (frame) => {
      if (captured.current !== 0 || !cache.has(element)) return
      const ctx = element.getContext('2d')
      if (!ctx) return
      ctx.drawImage(frame, 0, 0, element.width, element.height)
      setPoster(true)
    })
  }, [state, openingSrc, poster])

  function cancel() {
    pending.current?.()
    pending.current = undefined
  }
  function clear() {
    cancel()
    if (canvas.current) release(canvas.current)
    captured.current = undefined
    setPoster(false)
    setState('empty')
  }
  useLayoutEffect(() => {
    const element = canvas.current
    return () => {
      cancel()
      if (element) release(element)
      captured.current = undefined
    }
  }, [enabled])

  function seeking(video: HTMLVideoElement) {
    // A seek back to our saved frame after reloading must keep it visible.
    if (poster || captured.current !== video.currentTime) clear()
  }
  function ready(video: HTMLVideoElement, edge: number) {
    const element = canvas.current
    if (!element || !video.paused || video.seeking || video.readyState < 2) return
    if (captured.current === video.currentTime) {
      setState('saved')
      return
    }
    clear()
    let retries = 0
    const capture = () => {
      pending.current = undefined
      if (!video.paused || video.seeking || video.readyState < 2 || !video.videoWidth || !video.videoHeight)
        return
      const scale = Math.min(
        1,
        Math.min(768, Math.max(320, edge)) / Math.max(video.videoWidth, video.videoHeight),
      )
      try {
        element.width = Math.max(1, Math.round(video.videoWidth * scale))
        element.height = Math.max(1, Math.round(video.videoHeight * scale))
        const ctx = element.getContext('2d', { willReadFrequently: true })
        if (!ctx) return
        ctx.drawImage(video, 0, 0, element.width, element.height)
        if (!hasPixels(ctx, element.width, element.height)) {
          if (retries < 4) pending.current = schedule(video, capture, 50 * 2 ** retries++)
          return
        }
        captured.current = video.currentTime
        cache.set(element, clear)
        pixels += element.width * element.height
        while (pixels > maxPixels || cache.size > 96) {
          const [oldest, forget] = cache.entries().next().value!
          release(oldest)
          forget()
        }
        setState('saved')
      } catch {
        // A protected or unavailable frame can still use native playback.
      } finally {
        if (!cache.has(element)) element.width = element.height = 0
      }
    }
    const waiting = video.getVideoPlaybackQuality?.().totalVideoFrames === 0
    pending.current = schedule(video, capture, waiting ? 100 : 0)
  }
  return {
    canvas,
    clear,
    ready,
    seeking,
    poster,
    saved: state !== 'empty',
    restoring: state === 'restoring',
    suspend() {
      cancel()
      if (captured.current !== undefined) setState('restoring')
    },
  }
}
