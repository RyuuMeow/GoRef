import { tr } from './i18n.ts'
import { useEffect, useMemo, useRef, useState, type PointerEvent as PE } from 'react'
import { AudioLines, Play, Pause, RotateCcw, Volume2, VolumeX } from 'lucide-react'
import { usePlayhead } from './Playback.tsx'
import { resumeAt } from './playheads.ts'
import { useAudio } from './audio.ts'
import { clamp, time, type Item } from './model.ts'
import { waveform } from './wave.ts'
import './wave.css'

function audioTime(n: number, total: number) {
  if (total >= 1 || !total) return time(n)
  return '00:' + n.toFixed(3).padStart(6, '0')
}
type Cut = NonNullable<Item['trim']>
export type AudioEdit = { alt: boolean; change: (cut?: Cut) => void }
type Drag = { edge: 'start' | 'end' | 'scrub'; cut: Cut }
type Props = {
  a: Item
  src: string
  edit?: AudioEdit
  fail: () => void
  listen: (id: string, fn: (seconds: number) => void) => () => void
}
export function AudioTile({ a, src, edit, fail, listen }: Props) {
  const ref = useRef<HTMLAudioElement>(null)
  const playhead = usePlayhead(a)
  const [playing, setPlaying] = useState(false)
  const [retry, setRetry] = useState(false)
  const loaded = useRef(false)
  const [duration, setLength] = useState(a.duration ?? 0)
  const [stamp, setStamp] = useState(a.trim?.start ?? 0)
  const [peaks, setPeaks] = useState<number[]>()
  const [preview, setPreview] = useState<Cut>()
  const drag = useRef<Drag | null>(null)
  // WebView may report a seek a fraction of a sample before the requested end.
  const reachedEnd = useRef(false)
  const { muted, volume, toggleMute, setVolume } = useAudio()
  const start = Math.min(a.trim?.start ?? 0, duration),
    end = Math.min(a.trim?.end ?? duration, duration)
  const showFull = !!(edit?.alt || preview)
  const range = preview ?? { start, end }
  const total = Math.max(0, end - start)
  const tolerance = Math.min(0.025, total / 10)
  const elapsed = clamp(stamp - start, 0, total)
  const progress = total > 0 ? elapsed / total : 0
  useEffect(() => {
    const audio = ref.current!
    audio.muted = muted
    audio.volume = volume / 100
  }, [muted, volume])
  useEffect(() => {
    if (!duration) return
    let alive = true
    waveform(a, duration).then(
      (v) => {
        if (alive) setPeaks(v)
      },
      () => {
        if (alive) setPeaks([])
      },
    )
    return () => {
      alive = false
    }
  }, [src, duration])
  useEffect(() => {
    if (!preview) return
    const cancel = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        drag.current = null
        setPreview(undefined)
      }
    }
    window.addEventListener('keydown', cancel, true)
    return () => window.removeEventListener('keydown', cancel, true)
  }, [!!preview])
  // The end marker is a UI position, not necessarily a seekable audio frame.
  // In particular, seeking an MP3 to its reported duration can fail in WebView2.
  function finish(el: HTMLAudioElement) {
    reachedEnd.current = true
    playhead.update(start, true)
    if (!el.paused) el.pause()
    setPlaying(false)
    setStamp(end)
  }
  function syncPosition(el: HTMLAudioElement, flush = false) {
    if (!loaded.current) return
    const value = clamp(el.currentTime, start, end)
    if (!reachedEnd.current && !el.seeking) playhead.update(value >= end - tolerance ? start : value, flush)
    setStamp(reachedEnd.current ? end : value)
  }
  // Seeking an MP3 to its final compressed frame can break replay in WebView2.
  function safeSeek(t: number, from: number, duration: number) {
    const mp3 = /\.mp3(?:$|[?#])/i.test(a.asset?.name ?? a.playbackSrc ?? a.src ?? '')
    return clamp(t, from, mp3 ? Math.max(from, duration - 0.05) : duration)
  }
  function seek(t: number) {
    const el = ref.current!
    if (!duration || !el.readyState) return
    if (t >= end) return finish(el)
    const value = safeSeek(t, start, duration)
    reachedEnd.current = false
    if (el.currentTime !== value) el.currentTime = value
    setStamp(value)
    playhead.update(value, true)
  }
  function playbackError(el: HTMLAudioElement) {
    if (el !== ref.current) return
    if (!loaded.current) return fail()
    setPlaying(false)
    setRetry(true)
  }
  function toggle() {
    const el = ref.current!
    if (retry || el.error) {
      setRetry(false)
      loaded.current = false
      reachedEnd.current = false
      el.load()
    } else if (!el.paused) {
      el.pause()
      return
    } else reset()
    void el.play().catch((e) => {
      if (e.name !== 'AbortError') playbackError(el)
    })
  }
  function reset() {
    const audio = ref.current!
    if (
      reachedEnd.current ||
      audio.ended ||
      audio.currentTime < start ||
      audio.currentTime >= end - tolerance
    )
      seek(start)
  }
  useEffect(() => {
    if (!loaded.current) return
    reachedEnd.current = false
    reset()
    syncPosition(ref.current!)
  }, [start, end])
  useEffect(() => {
    const el = ref.current!
    if (!playing) return
    let frame = 0,
      timer = 0
    function check() {
      if (el.paused || el.seeking) return
      if (end < duration && el.currentTime >= end) finish(el)
      else syncPosition(el)
    }
    function tick() {
      check()
      if (!el.paused) frame = requestAnimationFrame(tick)
    }
    function schedule() {
      clearTimeout(timer)
      if (el.paused || end >= duration) return
      timer = window.setTimeout(
        () => {
          check()
          if (!el.paused) schedule()
        },
        Math.max(8, (end - el.currentTime) * 1000),
      )
    }
    const unlisten = listen(a.id, (seconds) => seek(el.currentTime + seconds))
    el.addEventListener('seeked', schedule)
    schedule()
    frame = requestAnimationFrame(tick)
    return () => {
      unlisten()
      el.removeEventListener('seeked', schedule)
      cancelAnimationFrame(frame)
      clearTimeout(timer)
    }
  }, [playing, start, end, duration])
  const path = useMemo(() => {
    if (!peaks?.length || !duration) return ''
    const lo = showFull ? 0 : start / duration,
      hi = showFull ? 1 : end / duration
    const peak = Math.max(0.01, ...peaks)
    return Array.from({ length: 146 }, (_, i) => {
      const from = Math.floor((lo + ((hi - lo) * i) / 146) * peaks.length)
      const to = Math.ceil((lo + ((hi - lo) * (i + 1)) / 146) * peaks.length)
      let h = 0
      for (let j = from; j < to; j++) h = Math.max(h, peaks[j] || 0)
      const height = Math.max(0.3, (h / peak) * 22)
      return 'M' + (i * 2.5 + 1.25) + ' ' + (24 - height).toFixed(1) + 'v' + (2 * height).toFixed(1)
    }).join('')
  }, [peaks, start, end, showFull, duration])
  function ratio(e: PE) {
    const r = e.currentTarget.getBoundingClientRect()
    return clamp((e.clientX - r.left) / r.width, 0, 1)
  }
  function adjust(e: PE) {
    const op = drag.current
    if (!op) return
    const f = ratio(e)
    if (op.edge === 'scrub') return seek(start + f * total)
    const min = Math.min(0.04, duration)
    op.cut =
      op.edge === 'start'
        ? { start: clamp(f * duration, 0, op.cut.end - min), end: op.cut.end }
        : { start: op.cut.start, end: clamp(f * duration, op.cut.start + min, duration) }
    setPreview(op.cut)
  }
  const pct = (x: number) => (100 * x) / (duration || 1) + '%'
  const mark = showFull ? pct(range.start) : '0%'
  const tail = showFull ? pct(duration - range.end) : '0%'
  const progressPct = progress * 100 + '%'
  const bar = (filled: string) =>
    'linear-gradient(to right,var(--mint) ' + filled + ',var(--fieldEdge) 0) center / 100% 3px no-repeat'
  const Speaker = muted ? VolumeX : Volume2
  const label = retry ? tr('Retry audio playback') : playing ? tr('Pause audio') : tr('Play audio')
  return (
    <div className="trackTile">
      <audio
        ref={ref}
        src={src}
        preload="metadata"
        onError={(e) => playbackError(e.currentTarget)}
        onLoadedMetadata={(e) => {
          const el = e.currentTarget
          if (Number.isFinite(el.duration)) {
            loaded.current = true
            setLength(el.duration)
            const from = a.trim && a.trim.start < el.duration ? a.trim.start : 0
            const wanted = resumeAt(playhead.position, el.duration, from, a.trim?.end)
            const initial = safeSeek(wanted, from, el.duration)
            if (initial > 0) el.currentTime = initial
            setStamp(initial)
          }
        }}
        onPlaying={() => setPlaying(true)}
        onEnded={(e) => finish(e.currentTarget)}
        onPause={(e) => {
          setPlaying(false)
          syncPosition(e.currentTarget, true)
        }}
        onSeeked={(e) => syncPosition(e.currentTarget, true)}
      />
      <div
        className={'waveform' + (showFull ? ' trimming' : playing ? ' scrubbing' : '')}
        title={showFull ? tr('Drag the waveform edges to trim') : playing ? tr('Drag to seek') : undefined}
        onPointerDown={(e) => {
          if (e.button !== 0 || !duration) return
          const cut = edit && (e.altKey || edit.alt)
          if (!cut && (!playing || ref.current!.paused)) return
          e.stopPropagation()
          e.currentTarget.setPointerCapture(e.pointerId)
          if (cut) ref.current!.pause()
          drag.current = {
            edge: cut ? (ratio(e) * duration < (start + end) / 2 ? 'start' : 'end') : 'scrub',
            cut: { start, end },
          }
          adjust(e)
        }}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) adjust(e)
        }}
        onLostPointerCapture={() => {
          drag.current = null
          setPreview(undefined)
        }}
        onPointerUp={(e) => {
          if (!drag.current) return
          adjust(e)
          const { edge, cut } = drag.current
          drag.current = null
          setPreview(undefined)
          if (edge !== 'scrub' && (cut.start !== start || cut.end !== end))
            edit?.change(!cut.start && cut.end === duration ? undefined : cut)
        }}
      >
        {path ? (
          <svg className="audioPeaks" viewBox="0 0 365 48" preserveAspectRatio="none" aria-hidden>
            <path d={path} stroke="var(--dim)" opacity={showFull ? 0.28 : 0.68} />
            <path
              d={path}
              stroke="var(--mint)"
              style={{
                clipPath: 'inset(0 ' + (showFull ? tail : 100 - progress * 100 + '%') + ' 0 ' + mark + ')',
              }}
            />
          </svg>
        ) : (
          <AudioLines aria-label={peaks ? tr('Could not load waveform') : tr('Loading waveform')} />
        )}
        {showFull ? (
          <div className="cutSpan" style={{ left: mark, right: tail }}>
            <i />
            <i />
          </div>
        ) : (
          <i className="audioHead" style={{ left: progressPct }} />
        )}
      </div>
      <div className="audioControls">
        <button className="play" aria-label={label} title={label} onClick={toggle}>
          {retry ? <RotateCcw /> : playing ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}
        </button>
        <span>
          {showFull
            ? time(range.start, true) + ' – ' + time(range.end, true)
            : audioTime(elapsed, total) + ' / ' + audioTime(total, total)}
        </span>
        <input
          type="range"
          aria-label={tr('Audio progress')}
          min={0}
          max={total || 1}
          step="any"
          value={elapsed}
          style={{ background: bar(progressPct) }}
          onChange={(e) => seek(start + e.target.valueAsNumber)}
          onPointerUp={(e) => e.currentTarget.blur()}
        />
        <button
          aria-pressed={muted}
          title={muted ? tr('Unmute') : tr('Mute')}
          aria-label={muted ? tr('Unmute') : tr('Mute')}
          onClick={toggleMute}
        >
          <Speaker />
        </button>
        <input
          type="range"
          aria-label={tr('Audio volume')}
          min={0}
          max={100}
          value={muted ? 0 : volume}
          style={{ background: bar((muted ? 0 : volume) + '%') }}
          onChange={(e) => setVolume(e.target.valueAsNumber)}
          onPointerUp={(e) => e.currentTarget.blur()}
        />
      </div>
    </div>
  )
}
