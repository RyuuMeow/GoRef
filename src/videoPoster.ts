// Inspect a small copy. A white page with just a few ink strokes is a useful
// preview, even if its average brightness is almost indistinguishable from white.
export function frameKind(rgba: Uint8ClampedArray) {
  let visible = 0,
    dark = 0,
    light = 0
  for (let i = 0; i < rgba.length; i += 4) {
    if (!rgba[i + 3]) continue
    visible++
    if (Math.max(rgba[i], rgba[i + 1], rgba[i + 2]) <= 16) dark++
    if (Math.min(rgba[i], rgba[i + 1], rgba[i + 2]) >= 239) light++
  }
  if (!visible) return 'empty'
  return visible - Math.max(dark, light) <= visible * 0.0005 ? 'blank' : 'content'
}

let sampler: CanvasRenderingContext2D | null
function inspect(frame: HTMLVideoElement | HTMLCanvasElement) {
  if (!sampler) {
    const canvas = document.createElement('canvas')
    canvas.width = 96
    canvas.height = 64
    sampler = canvas.getContext('2d', { willReadFrequently: true })
    if (!sampler) return 'empty'
    sampler.imageSmoothingQuality = 'high'
  }
  const { width, height } = sampler.canvas
  sampler.clearRect(0, 0, width, height)
  sampler.drawImage(frame, 0, 0, width, height)
  return frameKind(sampler.getImageData(0, 0, width, height).data)
}

// A short, bounded search. Never seek the board player or write preview times
// to the local playhead. Only one extra decoder can be alive across all tiles.
export function openingTimes(duration: number) {
  if (!Number.isFinite(duration) || duration <= 0) return []
  const end = Math.min(8, duration * 0.96)
  return [...[0.125, 0.25, 0.5, 1, 2, 3, 4, 6].filter((t) => t < end), end]
}

type Consumer = (frame: HTMLVideoElement) => void
const jobs = new Map<string, Set<Consumer>>()
const times = new Map<string, number>()
let active: { src: string; stop: () => void } | undefined

function next() {
  if (active || !jobs.size) return
  const [src, users] = jobs.entries().next().value!
  const probe = document.createElement('video')
  const known = times.get(src)
  let remaining: number[] = []
  let blank = 0,
    found = 0
  let retry = 0
  const limit = window.setTimeout(stop, 5000)
  function stop() {
    clearTimeout(limit)
    clearTimeout(retry)
    probe.onloadedmetadata = probe.onseeked = probe.onerror = null
    probe.remove()
    probe.removeAttribute('src')
    probe.load()
    jobs.delete(src)
    active = undefined
    next()
  }
  function finish(time: number) {
    times.set(src, time)
    if (times.size > 128) times.delete(times.keys().next().value!)
    if (time) for (const show of users) show(probe)
    stop()
  }
  function advance() {
    // Narrow the first transition without decoding the whole intro.
    const time = found ? (found - blank <= 0.125 ? found : (found + blank) / 2) : remaining.shift()
    if (time === undefined) return finish(0)
    probe.currentTime = time
  }
  function check() {
    try {
      const kind = inspect(probe)
      if (kind === 'empty') {
        retry = window.setTimeout(check, 50)
        return
      }
      if (kind === 'content') {
        found = probe.currentTime
        if (known || found - blank <= 0.125) return finish(found)
      } else {
        blank = probe.currentTime
        if (known || (found && blank >= found)) return stop()
      }
      advance()
    } catch {
      sampler = null
      stop()
    }
  }
  active = { src, stop }
  probe.muted = true
  probe.playsInline = true
  probe.crossOrigin = 'anonymous'
  probe.preload = 'metadata'
  probe.onerror = stop
  probe.onloadedmetadata = () => {
    remaining = known ? [known] : openingTimes(probe.duration)
    advance()
  }
  probe.onseeked = check
  // WebKit can return transparent pixels indefinitely for detached or
  // display:none video. Give the probe a layout box outside the viewport.
  probe.setAttribute('aria-hidden', 'true')
  probe.style.cssText = 'position:fixed;left:-2px;top:-2px;width:1px;height:1px;pointer-events:none'
  document.body.append(probe)
  probe.src = src
}

export function findOpening(src: string, first: HTMLCanvasElement | HTMLVideoElement, show: Consumer) {
  try {
    const known = times.get(src)
    if (known === 0) return
    if (known && first instanceof HTMLVideoElement) {
      // The library already has its own muted video and needs only the time.
      first.currentTime = known
      return
    }
    if (inspect(first) !== 'blank') return
  } catch {
    // A protected source can still play normally.
    sampler = null
    return
  }
  const users = jobs.get(src) ?? new Set<Consumer>()
  users.add(show)
  jobs.set(src, users)
  next()
  return () => {
    users.delete(show)
    if (users.size || jobs.get(src) !== users) return
    if (active?.src === src) active.stop()
    else jobs.delete(src)
  }
}
