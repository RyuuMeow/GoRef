import { tr } from './i18n.ts'
import { useLayoutEffect, useRef } from 'react'
import { studioDefault, type StudioPrefs, defaultLight, initialPose } from './orbit.ts'
import { clamp, type Item, type Rect } from './model.ts'

// Project the world-space key light into the current camera's axes.
export function LightBall({
  a,
  frame,
  w,
  h,
  prefs = studioDefault,
}: {
  a?: Item
  frame?: Rect
  w: number
  h: number
  prefs?: StudioPrefs
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  const light = a?.light ?? defaultLight,
    pose = a?.pose ?? initialPose
  useLayoutEffect(() => {
    const ctx = ref.current!.getContext('2d')!
    const az = light.yaw - pose.yaw,
      vertical = Math.sin(light.pitch),
      depth = Math.cos(light.pitch) * Math.cos(az)
    const lx = Math.cos(light.pitch) * Math.sin(az)
    const ly = vertical * Math.cos(pose.pitch) - depth * Math.sin(pose.pitch)
    const lz = depth * Math.cos(pose.pitch) + vertical * Math.sin(pose.pitch)
    const size = 128,
      r = 62
    const rgb = [1, 3, 5].map((i) => parseInt(prefs.keyColor.slice(i, i + 2), 16) / 255)
    const sky = [1, 3, 5].map((i) => parseInt(prefs.ambientColor.slice(i, i + 2), 16) / 255)
    const fill = Math.sqrt(prefs.ambient / 16),
      strength = Math.sqrt(prefs.keyStrength / 100)
    const image = ctx.createImageData(size, size)
    for (let j = 0; j < size; j++)
      for (let i = 0; i < size; i++) {
        const x = (i + 0.5 - 64) / r,
          y = (64 - j - 0.5) / r,
          t = x * x + y * y
        if (t > 1) continue
        const z = Math.sqrt(1 - t)
        const lightness = Math.max(0, x * lx + y * ly + z * lz)
        const sheen = lightness > 0 ? Math.pow(Math.max(0, 2 * lightness * z - lz), 24) : 0
        const ambient = (43 + 12 * y + 25 * (1 - z) ** 3) * fill
        const key = (168 * Math.pow(lightness, 0.7) + 65 * sheen) * strength
        const pixel = (j * size + i) * 4
        for (let i = 0; i < 3; i++) image.data[pixel + i] = ambient * sky[i] + key * rgb[i]
        image.data[pixel + 3] = 255
      }
    ctx.putImageData(image, 0, 0)
    if (!frame) return
    ctx.beginPath()
    ctx.arc(64 + lx * 57, 64 - ly * 57, 6, 0, Math.PI * 2)
    ctx.strokeStyle = '#ffffff'
    ctx.lineWidth = 2
    if (lz >= 0) {
      ctx.fillStyle = getComputedStyle(ref.current!).getPropertyValue('--mint')
      ctx.fill()
    }
    ctx.stroke()
  }, [light, pose, prefs.ambientColor, prefs.keyColor, prefs.keyStrength, prefs.ambient, !!frame])
  if (!frame)
    return (
      <canvas className="ballSample" aria-label={tr('Lighting preview')} width={128} height={128} ref={ref} />
    )
  const left = frame.x + frame.w + 84 < w ? frame.x + frame.w + 10 : frame.x - 74
  return (
    <canvas
      className="lightBall"
      aria-label={tr('Light direction')}
      width={128}
      height={128}
      ref={ref}
      style={{ left: clamp(left, 8, w - 72), top: clamp(frame.y, 8, h - 72) }}
    />
  )
}
