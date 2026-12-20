import { clamp } from './model.ts'

export const studioDefault = {
  ambientColor: '#ffffff',
  keyColor: '#fff7ed',
  keyStrength: 100,
  ambient: 16,
  shadows: true,
}
export type PreviewWidth = 768 | 1024 | 1600
export type PreviewPrefs = StudioPrefs & { previewWidth: PreviewWidth }
export type BakeWidth = 1024 | 2048 | 4096
export type StudioPrefs = typeof studioDefault

// Pan is expressed as fractions of the model frame, independent of canvas zoom.
export type Pose = { yaw: number; pitch: number; zoom: number; x: number; y: number }
export const initialPose: Pose = { yaw: 0.48, pitch: 0.26, zoom: 1, x: 0, y: 0 }
export type Light = { yaw: number; pitch: number; unlit: boolean }
export const defaultLight: Light = { yaw: Math.atan2(4, 3), pitch: Math.atan2(6, 5), unlit: false }
export const validLight = (v: Light) =>
  !!v &&
  Number.isFinite(v.yaw) &&
  Number.isFinite(v.pitch) &&
  Math.abs(v.pitch) <= Math.PI / 2 &&
  typeof v.unlit === 'boolean'
export function aimLight(light: Light, dx: number, dy: number): Light {
  return {
    yaw: (light.yaw + dx * 0.013) % (2 * Math.PI),
    pitch: clamp(light.pitch - dy * 0.012, -Math.PI / 2, Math.PI / 2),
    unlit: false,
  }
}
export function wheelPose(pose: Pose, factor: number) {
  return { ...pose, zoom: clamp(pose.zoom * factor, 0.15, 12) }
}
const limit = Math.PI / 2 - 0.001
export function validPose(p: Pose) {
  return (
    !!p &&
    [p.yaw, p.pitch, p.zoom, p.x, p.y].every(Number.isFinite) &&
    Math.abs(p.pitch) <= limit &&
    p.zoom >= 0.15 &&
    p.zoom <= 12 &&
    Math.abs(p.x) <= 1 &&
    Math.abs(p.y) <= 1
  )
}
export function orbit(p: Pose, button: number, dx: number, dy: number, w: number, h: number): Pose {
  const width = Math.max(80, w),
    height = Math.max(60, h)
  if (button === 1) return { ...p, x: clamp(p.x + dx / width, -1, 1), y: clamp(p.y + dy / height, -1, 1) }
  if (button !== 0) return p
  return {
    ...p,
    yaw: (p.yaw - (dx * Math.PI * 2) / width) % (Math.PI * 2),
    pitch: clamp(p.pitch + (dy * Math.PI) / height, -limit, limit),
  }
}
