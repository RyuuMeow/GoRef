import { createContext, useContext, useEffect, useState, useRef } from 'react'
import { resolution } from './framing.ts'
import { modelEdge, previewPixels } from './performance.ts'
import { PreviewZoom, useSettledSize } from './Picture.tsx'
import { webBuild } from './platform.ts'
import { Box } from 'lucide-react'
import { type Item } from './model.ts'
import { initialPose, studioDefault, type StudioPrefs, type PreviewPrefs } from './orbit.ts'

export const StudioContext = createContext<PreviewPrefs>({
  ...studioDefault,
  previewWidth: 1024,
})
export function useStudioPrefs({ ambientColor, keyColor, keyStrength, ambient, shadows }: StudioPrefs) {
  const [preview, setPreview] = useState({ ambientColor, keyColor, keyStrength, ambient, shadows })
  // Batch slider updates before rebuilding all the stills on a board.
  useEffect(() => {
    const timer = setTimeout(() => setPreview({ ambientColor, keyColor, keyStrength, ambient, shadows }), 110)
    return () => clearTimeout(timer)
  }, [ambientColor, keyColor, keyStrength, ambient, shadows])
  return preview
}

// Keep the previous frame visible until the new one is decoded, including
// the handoff from a live gesture to the final compressed still.
export function ModelSurface({
  a,
  src,
  live,
  zoom,
  fail,
}: {
  a: Item
  src: string
  live: boolean
  zoom: number
  fail: () => void
}) {
  const [still, setStill] = useState('')
  const [painted, showCanvas] = useState(false)
  const visible = useRef<HTMLCanvasElement>(null)
  const project = useContext(StudioContext)
  const liveZoom = useContext(PreviewZoom) ?? zoom
  const size = useSettledSize(
    modelEdge(previewPixels(a, liveZoom, devicePixelRatio), project.previewWidth, webBuild || liveZoom < 0.5),
  )
  const width = project.previewWidth === 768 ? 480 : project.previewWidth === 1024 ? 640 : 1024
  const prefs = a.light?.unlit ? studioDefault : project
  const pose = a.pose ?? initialPose
  const onError = useRef(fail)
  onError.current = fail
  useEffect(
    () => () => {
      if (still) URL.revokeObjectURL(still)
    },
    [still],
  )
  useEffect(() => {
    let ignore = false
    const abort = new AbortController()
    const frame = requestAnimationFrame(async () => {
      let url = ''
      try {
        const studio = await import('./studio.ts')
        if (ignore) return
        if (live) {
          await studio.drawPose(
            a.asset!,
            src,
            pose,
            visible.current!,
            abort.signal,
            a.light,
            prefs,
            a.modelRatio,
          )
          if (!abort.signal.aborted) showCanvas(true)
        } else {
          const blob = await studio.snapshot(
            a.asset!,
            src,
            pose,
            undefined,
            a.light,
            prefs,
            size,
            a.modelRatio,
          )
          if (ignore) return
          url = URL.createObjectURL(blob)
          const image = new Image()
          image.src = url
          await image.decode()
          if (!ignore) {
            setStill(url)
            url = ''
            showCanvas(false)
          }
        }
      } catch {
        if (!ignore) onError.current()
      } finally {
        if (url) URL.revokeObjectURL(url)
      }
    })
    return () => {
      ignore = true
      cancelAnimationFrame(frame)
      abort.abort()
    }
  }, [src, pose, live, a.light, prefs, size, a.modelRatio])
  return (
    <>
      {still ? (
        <img
          style={{ visibility: painted ? 'hidden' : 'visible' }}
          draggable={false}
          alt={a.name}
          src={still}
        />
      ) : (
        <Box className="studioPlaceholder" />
      )}
      {(live || painted) && (
        <canvas
          ref={visible}
          {...resolution(width, a.modelRatio)}
          style={{ visibility: painted ? 'visible' : 'hidden' }}
        />
      )}
    </>
  )
}
