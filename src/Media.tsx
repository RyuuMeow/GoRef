import { FileTile } from './FileTile'
import { DocumentTile } from './DocumentTile'
import { isDocument } from './documents'
import { FileText, FilePenLine, Network } from 'lucide-react'
import { coverPixels, previewPixels } from './performance.ts'
import { Panning, queueWake, useLibraryPoster, useVideoStill } from './videoStill'
import { flushSync } from 'react-dom'
import { Picture, PreviewZoom } from './Picture.tsx'
import { tr, localized } from './i18n.ts'
import { provider } from './links.ts'
import { ModelSurface } from './ModelSurface.tsx'
import { paperStyle, fontFamily, typeStyle, textZoom } from './rich.ts'
import { pinPath, rgbOf } from './paint.ts'
import { AudioTile, type AudioEdit } from './AudioTile.tsx'
import { useAudio } from './audio.ts'
import { Choice } from './Choice.tsx'
import { resumeAt } from './playheads.ts'
import { PlaybackContext, Gif, gif, usePlayhead } from './Playback.tsx'
import { useContext, useState, useRef, useEffect, type ReactNode } from 'react'
import {
  AudioLines,
  MonitorPlay,
  MousePointerClick,
  Volume1,
  Volume2,
  VolumeX,
  X,
  Play,
  Pause,
  ArrowUpRight,
  Globe,
  Folder,
  PencilLine,
  Type,
  Square,
  Slash,
  MoveUpRight,
  ImageOff,
  Box,
  VideoOff,
  FolderSync,
  Link2,
  Check,
} from 'lucide-react'
import { lineRoute, labelWidth } from './routes.ts'
import { rectangleFill, shapePaths, strokePattern } from './paths.ts'
import { cropStyle } from './crop.ts'
import { type Item, time, youtube, validURL, clamp, inkScale, strokeSize, textScale } from './model.ts'
import { source, visit } from './storage.ts'
export function Button({
  title,
  children,
  onClick,
  active,
  disabled = false,
  cls = '',
}: {
  title: string
  children: ReactNode
  onClick: () => void
  active?: boolean
  disabled?: boolean
  cls?: string
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      aria-label={title}
      aria-pressed={active}
      title={title}
      className={'icon ' + (active ? 'active ' : '') + cls}
      onClick={onClick}
    >
      {children}
    </button>
  )
}
export function CloseButton({ title, onClick }: { title: string; onClick: () => void }) {
  return (
    <Button cls="closeButton" title={title} onClick={onClick}>
      <X style={{ width: 16, height: 16, strokeWidth: 2, display: 'block' }} />
    </Button>
  )
}
export const boxColors = localized(
  () =>
    [
      [tr('Sky blue'), '#80b7ec'],
      [tr('Mint'), '#6bd0b5'],
      [tr('Apricot'), '#f4c66f'],
      [tr('Coral'), '#f39c8b'],
      [tr('Wisteria'), '#b2a1f1'],
      [tr('Mist gray'), '#a6b2c1'],
    ] as const,
)

// Share the open silhouette with the selection outline. The front flares
// out at the top and meets the back at (0,118) and (200,118).
const openBack = 'M0 39V13Q0 1 12 1H69Q76 1 81 6L91 16Q95 20 102 20H186Q200 20 200 34V39'
const openFront = 'Q208 39 207 49L200 118Q198.5 132 186 132H14Q1.5 132 0 118L-7 49Q-8 39 0 39'

export function BoxFace({
  a,
  contents,
  zoom = 1,
  expanded = false,
  target,
  children,
}: {
  a: Item
  contents: Item[]
  zoom?: number
  expanded?: boolean
  target: boolean
  children?: ReactNode
}) {
  // Paint the vector shape and labels at the layout size. Only the common
  // canvas plane may be temporarily scaled during a continuous gesture.
  const scale = (a.w * zoom) / 200
  const liveScale = (a.w * (useContext(PreviewZoom) ?? zoom)) / 200
  const color = a.color ?? boxColors[0][1]
  const [r, g, b] = rgbOf(color)
  const ink = r * 299 + g * 587 + b * 114 > 145000 ? '#14212e' : '#fff'
  const covers = contents
    .filter((i) => !i.hidden && (i.kind === 'image' || i.kind === 'file') && !i.asset?.missing)
    .slice(-3)
  return (
    <div
      className={'boxFace' + (target ? ' target' : '') + (expanded ? ' open' : '')}
      style={{ color: ink, '--folder': color, '--box-scale': scale } as React.CSSProperties}
    >
      <svg viewBox="0 0 200 132" preserveAspectRatio="none" className="folderBody" aria-hidden="true">
        {expanded ? (
          <>
            <path d={openBack + 'V118H0Z'} fill="color-mix(in srgb,var(--folder) 76%,black)" />
            <rect x="12" y="22" width="175" height="80" rx="6" fill="#fff" opacity=".56" />
            <rect x="8" y="29" width="184" height="80" rx="6" fill="#fff" opacity=".95" />
            <path d={'M200 39' + openFront + 'Z'} fill="var(--folder)" />
            <path
              className="boxContour"
              vectorEffect="non-scaling-stroke"
              d={openBack + openFront + 'Z'}
              fill="none"
            />
            <path
              d="M87 73L100 60L113 73"
              stroke="currentColor"
              strokeWidth="5"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
          </>
        ) : (
          <>
            <path
              d="M0 34V13Q0 1 12 1H69Q76 1 81 6L91 16Q95 20 102 20H186Q199 20 199 34V50H0Z"
              fill="color-mix(in srgb,var(--folder) 65%,white)"
            />
            <path
              d="M0 34Q0 20 14 20H186Q200 20 200 34V118Q200 132 186 132H14Q0 132 0 118Z"
              fill="var(--folder)"
            />
            <path
              className="boxContour"
              vectorEffect="non-scaling-stroke"
              d="M0 118V13Q0 1 12 1H69Q76 1 81 6L91 16Q95 20 102 20H186Q200 20 200 34V118Q200 132 186 132H14Q0 132 0 118Z"
              fill="none"
            />
          </>
        )}
      </svg>
      {!expanded && !!covers.length && (
        <div className="covers">
          {covers.map((i) => {
            const pixels = coverPixels(i, covers.length, liveScale, devicePixelRatio)
            if (i.kind === 'file') return <FileTile key={i.id} a={i} thumbnail />
            return gif(i) ? (
              <Gif key={i.id} a={i} thumbnail thumbnailPixels={pixels} />
            ) : (
              <Picture key={i.id} a={i} src={source(i)!} thumbnail thumbnailPixels={pixels} zoom={zoom} />
            )
          })}
        </div>
      )}
      <div className="folderFront">
        {children ?? (
          <b title={a.name} data-box-label>
            {a.name}
          </b>
        )}
        <span>{target ? tr('Move into Box') : contents.length + tr(' items')}</span>
      </div>
    </div>
  )
}
// Size the viewport in screen pixels and scale the geometry inside the SVG.
// Scaling a composited HTML wrapper can magnify a cached low-resolution stroke.
function Stroke({ zoom, children }: { zoom: number; children: ReactNode }) {
  return (
    <svg className="stroke">
      <g transform={'scale(' + zoom + ')'}>{children}</g>
    </svg>
  )
}
export function ShapePath({ a, zoom }: { a: Item; zoom: number }) {
  const path = a.lineLabel ? lineRoute(a) : undefined
  const { d, head } = path ?? shapePaths(a)
  const scale = a.strokeScale ?? 1
  const fill = rectangleFill(a)
  return (
    <>
      <Stroke zoom={zoom}>
        <path
          d={d + head}
          stroke="transparent"
          strokeWidth={Math.max(a.weight ?? 3, 9) * scale}
          fill="none"
        />
        <path
          d={d}
          fill={fill ?? 'none'}
          className={fill ? 'filled' : undefined}
          strokeLinecap="round"
          strokeLinejoin="round"
          stroke={a.color}
          strokeWidth={strokeSize(a)}
          strokeDasharray={strokePattern(a)}
        />
        {head && (
          <path
            d={head}
            stroke={a.color}
            strokeWidth={strokeSize(a)}
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
      </Stroke>
      {a.lineLabel && path && (
        <span
          className="lineCaption"
          title={a.lineLabel}
          style={{
            left: path.label.x * zoom,
            top: path.label.y * zoom,
            maxWidth: labelWidth(a.lineLabel),
            transform: 'translate(-50%, -50%) scale(' + scale * zoom + ')',
          }}
        >
          {a.lineLabel}
        </span>
      )}
    </>
  )
}
const thumbnailIcons = {
  audio: AudioLines,
  box: Folder,
  markdown: FilePenLine,
  mindmap: Network,
  pdf: FileText,
  text: Type,
  ink: PencilLine,
  link: Link2,
  rectangle: Square,
  line: Slash,
  arrow: MoveUpRight,
}
export function Thumbnail({ a }: { a: Item }) {
  if (
    a.kind === 'image' ||
    a.kind === 'video' ||
    a.kind === 'model' ||
    a.kind === 'palette' ||
    a.kind === 'file'
  )
    return (
      <span className="thumb">
        <Content a={a} thumbnail notify={() => {}} />
      </span>
    )
  const key = a.kind === 'shape' ? (a.shape ?? 'rectangle') : a.kind
  const Icon = thumbnailIcons[key]
  return (
    <span className="thumb typeThumb" data-type={key}>
      <Icon aria-hidden />
    </span>
  )
}
function TextContent({ a, zoom }: { a: Item; zoom: number }) {
  const live = useContext(PreviewZoom) ?? zoom
  const scale = textScale(a)
  return (
    <div
      className={'words ' + (a.paper ? ' stickyPaper' : '') + (!a.runs && a.script ? ' script' : '')}
      style={{
        // Keep line breaks on a note fixed when resizing it or zooming the board.
        ...textZoom(zoom * scale, a.paper ? 1 : live * scale),
        width: 'max-content',
        ...paperStyle(a),
        fontSize: a.weight,
        color: a.color,
        fontFamily: fontFamily(a),
        ...(!a.runs && typeStyle(a)),
      }}
    >
      {a.runs?.map((r, i) => (
        <span
          key={i}
          className={r.script ? 'script' : ''}
          style={{ fontSize: r.weight, color: r.color, fontFamily: fontFamily(r), ...typeStyle(r) }}
        >
          {r.text}
        </span>
      )) ?? a.text}
    </div>
  )
}
type MediaProps = {
  zoom?: number
  audioEdit?: AudioEdit
  a: Item
  notify: (s: string) => void
  live?: boolean
  thumbnail?: boolean
  nearby?: boolean
  selected?: boolean
  relink?: () => void
  recolor?: (i: number, anchor: HTMLElement) => void
}
export function Content({
  a,
  zoom = 1,
  live = false,
  notify,
  thumbnail = false,
  nearby = true,
  selected = false,
  recolor,
  relink,
  audioEdit,
}: MediaProps) {
  const src = a.kind === 'file' ? undefined : source(a)
  const [failed, setFailed] = useState(false)
  useEffect(() => setFailed(false), [src])
  if (a.kind === 'file') return <FileTile key={a.asset?.id} a={a} thumbnail={thumbnail} relink={relink} />
  if (a.kind === 'text') return <TextContent a={a} zoom={zoom} />
  if (a.kind === 'shape') return <ShapePath a={a} zoom={zoom} />
  if (a.kind === 'ink')
    return (
      <Stroke zoom={zoom}>
        <polyline
          transform={'scale(' + inkScale(a) + ')'}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
          stroke={a.color}
          strokeWidth={strokeSize(a)}
          strokeDasharray={strokePattern(a)}
          points={a.points?.map((p) => p.x + ',' + p.y).join(' ')}
        />
      </Stroke>
    )
  if (a.colorPin && a.palette)
    return (
      <svg className="colorPin" viewBox="0 0 32 40" aria-label={a.palette[0].toUpperCase()}>
        <path d={pinPath} fill="white" />
        <circle cx="16" cy="16" r="11" fill={a.palette[0]} stroke="#16191e40" />
      </svg>
    )
  if (a.kind === 'palette')
    return (
      <div className="palette">
        {a.palette?.map((c, i) => (
          <div
            key={i}
            style={{ backgroundColor: c }}
            data-swatch={i}
            title={
              c +
              (recolor ? tr(' · Double-click to edit color') : '') +
              tr(' · Shift + double-click to copy color code')
            }
            onDoubleClick={(e) => {
              e.stopPropagation()
              if (!e.shiftKey) {
                recolor?.(i, e.currentTarget)
                return
              }
              void navigator.clipboard
                .writeText(c)
                .then(() => notify(tr('Copied ') + c))
                .catch(() => notify(c))
            }}
          />
        ))}
      </div>
    )
  if (a.kind === 'link')
    return (
      <div className="bookmark">
        <span className="globe">
          <Globe />
        </span>
        <div>
          <b title={a.name}>{a.name}</b>
          <small title={src}>{new URL(src!).hostname}</small>
        </div>
        <button className="icon" title={tr('Open web page')} onClick={() => visit(src)}>
          <ArrowUpRight />
        </button>
      </div>
    )
  const yt = youtube(src)
  const service = provider(src)
  if (service && a.kind === 'video')
    return thumbnail ? (
      <span className="embedThumb" title={service.name}>
        <MonitorPlay />
      </span>
    ) : (
      <ServicePlayer key={src} a={a} zoom={zoom} service={service} />
    )
  if (a.audioOnly && thumbnail)
    return (
      <span className="embedThumb">
        <AudioLines />
      </span>
    )
  const missing = a.asset?.missing || a.src?.startsWith('/sample/')
  if ((missing || failed) && !yt) {
    const Icon =
      a.kind === 'model' ? Box : a.kind === 'video' ? VideoOff : a.kind === 'audio' ? AudioLines : ImageOff
    const message = missing
      ? a.kind === 'model'
        ? tr('Model missing')
        : a.kind === 'video'
          ? tr('Video missing')
          : a.kind === 'audio'
            ? tr('Audio missing')
            : tr('Image missing')
      : tr('Preview unavailable')
    const name = a.asset?.name || a.name
    return (
      <div className="missingMedia" title={message + ' · ' + name}>
        <Icon aria-label={message} />
        {!thumbnail && (
          <>
            <strong>{message}</strong>
            <span>{name}</span>
            {(a.asset || missing) && relink && (
              <button onClick={relink}>
                <FolderSync />
                {tr('Relink')}{' '}
              </button>
            )}
          </>
        )}
      </div>
    )
  }
  if (isDocument(a)) return <DocumentTile a={a} url={src} zoom={zoom} relink={relink} />
  if (a.kind === 'audio')
    return (
      <AudioTile
        key={src}
        a={a}
        src={src!}
        edit={audioEdit}
        listen={listenAudio}
        fail={() => setFailed(true)}
      />
    )
  if (a.kind === 'model')
    return (
      <div className="studioTile">
        <ModelSurface zoom={zoom} a={a} src={src!} live={live} fail={() => setFailed(true)} />
      </div>
    )
  if (a.kind === 'image' && gif(a)) return <Gif a={a} thumbnail={thumbnail} fail={() => setFailed(true)} />
  if (a.kind === 'image')
    return (
      <Picture key={src} a={a} src={src!} thumbnail={thumbnail} zoom={zoom} fail={() => setFailed(true)} />
    )
  if (thumbnail)
    return yt ? (
      <img draggable={false} alt={a.name} src={ytPoster(yt)} />
    ) : (
      <LibraryVideo key={src} src={src} local={!!a.asset} fail={() => setFailed(true)} />
    )
  return (
    <InlineVideo
      nearby={nearby}
      selected={selected}
      key={src}
      a={a}
      zoom={zoom}
      src={src!}
      yt={yt}
      notify={notify}
      fail={() => setFailed(true)}
    />
  )
}

function LibraryVideo({ src, local, fail }: { src?: string; local: boolean; fail: () => void }) {
  const ready = useLibraryPoster(local ? src : undefined)
  return (
    <video
      muted
      playsInline
      src={src}
      preload="metadata"
      onLoadedData={(e) => ready(e.currentTarget)}
      onError={fail}
    />
  )
}

// Keep the embedded site's layout viewport constant. Only the compositor
// transform follows the canvas, so player labels do not reflow at low zoom.
function playerStyle(a: Item, zoom: number, audio = false): React.CSSProperties {
  const width = audio ? 480 : 960
  const w = a.w / (a.crop?.w ?? 1)
  const h = a.h / (a.crop?.h ?? 1)
  const height = clamp(Math.round((width * h) / w), 100, 1440)
  const { left, top } = a.crop ? cropStyle(a.crop) : { left: 0, top: 0 }
  return {
    position: 'absolute',
    left,
    top,
    width,
    height,
    transformOrigin: '0 0',
    transform: 'scale(' + (w * zoom) / width + ',' + (h * zoom) / height + ')',
  }
}

function ServicePlayer({
  a,
  service,
  zoom,
}: {
  a: Item
  zoom: number
  service: NonNullable<ReturnType<typeof provider>>
}) {
  const [open, set] = useState(false)
  const [interactive, interact] = useState(false)
  const player = useRef<HTMLIFrameElement>(null)
  const { loopVideo } = useContext(PlaybackContext)
  const lastLoop = useRef(loopVideo)
  useEffect(() => {
    if (lastLoop.current === loopVideo) return
    lastLoop.current = loopVideo
    if (!('audio' in service && service.audio)) {
      interact(false)
      set(loopVideo)
    }
  }, [loopVideo, service])
  const url = service.url + (loopVideo && service.name === 'Vimeo' ? '&loop=1' : '')
  return (
    <div
      className={'externalPlayer' + (interactive ? ' interactive' : '')}
      onPointerLeave={() => {
        if (!interactive) return
        player.current?.blur()
        interact(false)
      }}
    >
      {open ? (
        <iframe
          ref={player}
          tabIndex={interactive ? 0 : -1}
          title={a.name}
          src={url}
          style={playerStyle(a, zoom, !!service.audio)}
          sandbox="allow-scripts allow-same-origin allow-presentation"
          allow="autoplay; encrypted-media"
          referrerPolicy="strict-origin-when-cross-origin"
        />
      ) : (
        <div className="serviceLabel">
          <MonitorPlay />
          <span title={a.name}>{a.name === new URL(a.src!).hostname ? service.name : a.name}</span>
        </div>
      )}
      {open && (
        <button
          type="button"
          className="playerInput"
          aria-pressed={interactive}
          title={interactive ? tr('Return to canvas controls') : tr('Interact with player')}
          aria-label={tr('Interact with player')}
          onClick={() => interact(!interactive)}
        >
          <MousePointerClick />
        </button>
      )}
      <button
        type="button"
        className={open ? 'play exitPlayer' : 'play startPlay'}
        title={open ? tr('Close player') : tr('Open {name} player').replace('{name}', () => service.name)}
        aria-label={open ? tr('Close player') : tr('Play video')}
        onClick={() => {
          interact(false)
          set(!open)
        }}
      >
        {open ? <X /> : <Play fill="currentColor" />}
      </button>
    </div>
  )
}

const host = 'https://www.youtube-nocookie.com'
const ytPoster = (id: string) => 'https://i.ytimg.com/vi/' + id + '/hqdefault.jpg'
const players = new Map<string, (seconds: number) => void>()
let activeVideo = ''
function listenAudio(id: string, jump: (seconds: number) => void) {
  players.set(id, jump)
  activeVideo = id
  return () => {
    players.delete(id)
  }
}
export function skipPlaying(selected: Set<string>, seconds: number) {
  const ids = Array.from(players.keys()).reverse()
  const id =
    ids.find((id) => selected.has(id) && id === activeVideo) ??
    ids.find((id) => selected.has(id)) ??
    (players.has(activeVideo) ? activeVideo : ids[0])
  if (!id) return false
  players.get(id)!(seconds)
  return true
}
function InlineVideo({
  nearby,
  selected,
  a,
  zoom,
  src,
  yt,
  notify,
  fail,
}: {
  nearby: boolean
  selected: boolean
  a: Item
  zoom: number
  src: string
  yt?: string
  notify: (s: string) => void
  fail: () => void
}) {
  const full = a.crop && cropStyle(a.crop)
  const crop = full && {
    position: 'absolute' as const,
    ...full,
    minWidth: `round(up, ${full.width}, 1px)`,
    minHeight: `round(up, ${full.height}, 1px)`,
  }
  const { loopVideo } = useContext(PlaybackContext)
  const loop = useRef(loopVideo)
  loop.current = loopVideo
  const [allowCors, setAllowCors] = useState(true)
  const movie = useRef<HTMLVideoElement>(null),
    frame = useRef<HTMLIFrameElement>(null)
  const { volume, muted, setVolume, toggleMute } = useAudio()
  const effective = muted ? 0 : volume
  const Speaker = muted ? VolumeX : volume < 50 ? Volume1 : Volume2
  const [ytReady, markReady] = useState(false)
  const [loaded, load] = useState(false),
    [playing, play] = useState(false)
  const playhead = usePlayhead(a)
  const initialTime = useRef(playhead.position)
  const restoring = useRef(initialTime.current > 0)
  const [position, tick] = useState(initialTime.current),
    [length, setLength] = useState(a.duration || 0)
  const dragging = useRef(false)
  const target = useRef<{ sec: number; until: number } | null>(null)
  const [preview, scrub] = useState<number | null>(null)
  const [started, start] = useState(false)
  const [readyToSeek, allowSeek] = useState(false)
  const panning = useContext(Panning)
  const localVideo = !!a.asset && !yt && !a.audioOnly
  const still = useVideoStill(localVideo, localVideo && nearby && !started && !playing ? src : undefined)
  const pixels = previewPixels(a, zoom, devicePixelRatio)
  function frameReady(video: HTMLVideoElement) {
    if (localVideo && !restoring.current && !dragging.current) still.ready(video, pixels)
  }
  // A sleeping clip can cross the viewport repeatedly in a single pan.
  // Wake gradually on release. Selection, playback and evicted frames
  // take the immediate path.
  const idle = localVideo && !nearby && !playing && !loopVideo
  const [asleep, suspend] = useState(idle)
  const deferWake = asleep && still.saved && !selected && !playing && !loopVideo
  const returnedByPan = useRef(false)
  const thumbnail = pixels <= 320
  useEffect(() => {
    if (idle || !deferWake) {
      returnedByPan.current = false
      return
    }
    if (panning) {
      returnedByPan.current = true
      return
    }
    // Overview tiles already have enough pixels. Keep their decoders
    // unloaded until hover, selection, playback or a closer look.
    if (returnedByPan.current && thumbnail) return
    return queueWake(() => suspend(false))
  }, [idle, deferWake, panning, thumbnail])
  useEffect(() => {
    if (!idle) {
      if (!deferWake) suspend(false)
      return
    }
    if (asleep) return
    const timer = setTimeout(() => {
      const video = movie.current
      if (!video?.paused || video.seeking || dragging.current || restoring.current) return
      syncMovie(video, true)
      initialTime.current = video.currentTime
      restoring.current = initialTime.current > 0
      still.suspend()
      suspend(true)
    }, 900)
    return () => clearTimeout(timer)
  }, [idle, asleep, deferWake])
  const videoUrl = asleep && (idle || deferWake) ? undefined : src
  const showStill = still.restoring || (!playing && still.saved && (panning || still.poster))
  useEffect(() => {
    if (!videoUrl) movie.current?.load()
  }, [videoUrl])
  function canSeek(video: HTMLVideoElement) {
    // play/progress may arrive before metadata on a cold start. Reading
    // seekable this early can leave WebKit reporting a near-zero duration.
    if (video.readyState < HTMLMediaElement.HAVE_METADATA) return
    const r = video.seekable
    allowSeek(r.length > 0 && r.end(r.length - 1) > r.start(0))
    if (Number.isFinite(video.duration)) setLength(video.duration)
    if (!restoring.current) return
    if (!Number.isFinite(video.duration) || video.duration <= 0) return
    const time = resumeAt(initialTime.current, video.duration)
    let available = time === 0
    for (let i = 0; i < r.length && !available; i++) available = time >= r.start(i) && time < r.end(i)
    if (!available) {
      if (video.paused) return
      restoring.current = false
      return
    }
    restoring.current = false
    if (time > 0) {
      video.currentTime = time
      start(true)
    }
    tick(time)
  }
  function syncMovie(video: HTMLVideoElement, flush = false) {
    if (!video.readyState || video.seeking || restoring.current) return
    tick(video.currentTime)
    if (Number.isFinite(video.duration)) playhead.update(video.ended ? 0 : video.currentTime, flush)
  }
  const shown = preview ?? position
  const send = (func: string, ...args: unknown[]) =>
    frame.current?.contentWindow?.postMessage(JSON.stringify({ event: 'command', func, args }), host)
  useEffect(() => {
    if (!yt || !loaded) return
    let ready = false
    let ended = false
    const timer = setInterval(() => {
      if (!ready)
        frame.current?.contentWindow?.postMessage(JSON.stringify({ event: 'listening', id: 1 }), host)
    }, 400)
    const receive = (e: MessageEvent) => {
      if (e.origin !== host || e.source !== frame.current?.contentWindow) return
      try {
        const msg = JSON.parse(e.data),
          info = msg.info
        if (msg.event === 'onError') {
          play(false)
          notify(tr('This source blocks playback. Open the page from the context menu.'))
        }
        if (info?.duration > 0) {
          ready = true
          markReady(true)
          setLength(info.duration)
          allowSeek(true)
          if (restoring.current) {
            restoring.current = false
            const t = resumeAt(initialTime.current, info.duration)
            if (t > 0) {
              target.current = { sec: t, until: performance.now() + 1800 }
              send('seekTo', t, true)
            }
          }
        }
        if (!restoring.current && typeof info?.currentTime === 'number') {
          const pending = target.current
          if (
            !pending ||
            Math.abs(pending.sec - info.currentTime) < 0.6 ||
            performance.now() >= pending.until
          ) {
            target.current = null
            tick(info.currentTime)
            playhead.update(info.currentTime, info.playerState === 2)
          }
        }
        if (info?.playerState === 2) playhead.flush()
        if (info?.playerState === 0) playhead.update(0, true)
        if (info?.playerState === 0 && loop.current && !ended) {
          ended = true
          send('seekTo', 0, true)
          send('playVideo')
        }
        if (info?.playerState === 1) ended = false
        if (typeof info?.playerState === 'number') play(info.playerState === 1 || info.playerState === 3)
      } catch {}
    }
    window.addEventListener('message', receive)
    return () => {
      clearInterval(timer)
      window.removeEventListener('message', receive)
    }
  }, [yt, loaded])
  useEffect(() => {
    if (yt) {
      if (!ytReady) return
      send('setVolume', volume)
      send(muted ? 'mute' : 'unMute')
    } else if (movie.current) {
      movie.current.volume = volume / 100
      movie.current.muted = muted
    }
  }, [volume, muted, yt, ytReady])
  // Apply an explicit preference change to mounted movies. Remounting a tile
  // (e.g. returning from a Box) must not override a manual pause.
  const previousLoop = useRef(loopVideo)
  const pendingPlay = useRef<boolean | undefined>(undefined)
  useEffect(() => {
    if (previousLoop.current !== loopVideo) {
      previousLoop.current = loopVideo
      if (a.audioOnly) return
      pendingPlay.current = loopVideo
    }
    const requested = pendingPlay.current
    if (requested === undefined) return
    if (yt) {
      if (requested && !loaded) {
        start(true)
        load(true)
        return
      }
      if (!ytReady) return
      send(requested ? 'playVideo' : 'pauseVideo')
    } else {
      const video = movie.current
      if (!video || !videoUrl) return
      if (requested) {
        start(true)
        if (video.paused)
          void video.play().catch((e) => {
            if (e.name !== 'AbortError' && loop.current)
              notify(tr('Autoplay failed. Click Play to start the video.'))
          })
      } else video.pause()
    }
    pendingPlay.current = undefined
  }, [loopVideo, videoUrl, yt, ytReady, loaded, allowCors])
  const skip = useRef<(seconds: number) => void>(() => {})
  skip.current = (seconds) => {
    if (dragging.current || !readyToSeek) return
    const now = movie.current?.currentTime ?? target.current?.sec ?? position
    seek(now + seconds)
  }
  useEffect(() => {
    if (!playing) return
    activeVideo = a.id
    players.set(a.id, (s) => skip.current(s))
    return () => {
      players.delete(a.id)
    }
  }, [playing, a.id])
  function toggle() {
    pendingPlay.current = undefined
    activeVideo = a.id
    start(true)
    if (yt) {
      if (!loaded) {
        load(true)
        play(true)
      } else send(playing ? 'pauseVideo' : 'playVideo')
    } else {
      if (!videoUrl) flushSync(() => suspend(false))
      const video = movie.current
      if (video?.paused)
        void video.play().catch(() => notify(tr('Cannot play this video. Check its format or source.')))
      else video?.pause()
    }
  }
  function seek(t: number) {
    if (!Number.isFinite(length) || length <= 0) return
    activeVideo = a.id
    const sec = clamp(t, 0, length)
    restoring.current = false
    playhead.update(sec >= length ? 0 : sec, true)
    if (yt) {
      target.current = { sec, until: performance.now() + 1600 }
      send('seekTo', sec, true)
    } else if (!videoUrl) {
      initialTime.current = sec
      restoring.current = true
      suspend(false)
    } else if (movie.current) movie.current.currentTime = sec
    tick(sec)
    start(true)
  }
  function commit(input: HTMLInputElement) {
    if (!dragging.current) return
    dragging.current = false
    seek(input.valueAsNumber)
    scrub(null)
    input.blur()
  }
  return (
    <div
      onPointerEnter={() => {
        if (deferWake && !panning && nearby) suspend(false)
      }}
      className={
        'inlineVideo ' +
        (started ? 'started ' : '') +
        (playing ? 'running ' : '') +
        (showStill ? 'showStill ' : '') +
        (preview !== null ? 'scrub' : '')
      }
    >
      {a.audioOnly && (
        <div className="serviceLabel audioLabel">
          <AudioLines />
          <span title={a.name}>{a.name}</span>
        </div>
      )}
      {yt ? (
        loaded ? (
          <iframe
            ref={frame}
            style={playerStyle(a, zoom)}
            tabIndex={-1}
            title={a.name}
            src={
              host +
              '/embed/' +
              yt +
              '?enablejsapi=1&autoplay=1&playsinline=1&controls=0&fs=0&origin=' +
              encodeURIComponent(location.origin)
            }
            allow="autoplay; encrypted-media"
          />
        ) : (
          <img style={crop} draggable={false} alt={a.name} src={ytPoster(yt)} />
        )
      ) : (
        <video
          ref={movie}
          style={crop}
          crossOrigin={allowCors ? 'anonymous' : undefined}
          playsInline
          muted={muted}
          loop={loopVideo}
          disablePictureInPicture
          data-paused-at={videoUrl ? undefined : initialTime.current}
          src={videoUrl}
          preload="metadata"
          onError={() => {
            if (!videoUrl) return
            if (allowCors && !a.asset) setAllowCors(false)
            else fail()
          }}
          key={allowCors ? 'readable' : 'stream'}
          onLoadedMetadata={(e) => canSeek(e.currentTarget)}
          onLoadedData={(e) => frameReady(e.currentTarget)}
          onCanPlay={(e) => {
            canSeek(e.currentTarget)
            frameReady(e.currentTarget)
          }}
          onProgress={(e) => canSeek(e.currentTarget)}
          onDurationChange={(e) => canSeek(e.currentTarget)}
          onSeeking={(e) => {
            start(true)
            still.seeking(e.currentTarget)
          }}
          onSeeked={(e) => {
            syncMovie(e.currentTarget, true)
            frameReady(e.currentTarget)
          }}
          onTimeUpdate={(e) => syncMovie(e.currentTarget)}
          onPlay={(e) => {
            start(true)
            if (!still.restoring) still.clear()
            canSeek(e.currentTarget)
            play(true)
          }}
          onPlaying={() => still.clear()}
          onPause={(e) => {
            syncMovie(e.currentTarget, true)
            frameReady(e.currentTarget)
            play(false)
          }}
          onEnded={() => playhead.update(0, true)}
        />
      )}
      {localVideo && (
        <canvas
          ref={still.canvas}
          className="videoStill"
          aria-hidden="true"
          width={0}
          height={0}
          style={crop}
        />
      )}
      {!playing && (
        <button
          className="startPlay"
          onClick={toggle}
          aria-label={started ? tr('Resume playback') : tr('Start playback')}
        >
          <Play fill="currentColor" />
        </button>
      )}
      <div className="seek">
        <button
          className="play"
          aria-label={playing ? tr('Pause video') : tr('Play video')}
          onClick={(e) => {
            toggle()
            e.currentTarget.blur()
          }}
        >
          {playing ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}
        </button>
        {length > 0 && (
          <>
            <input
              className="timeline"
              aria-label={tr('Playback progress')}
              title={
                readyToSeek
                  ? tr('Playback progress')
                  : tr('The video source has yet to provide a seekable range')
              }
              type="range"
              min={0}
              max={length}
              step="0.01"
              value={shown}
              disabled={!readyToSeek}
              style={{
                background:
                  'linear-gradient(to right, var(--mint) ' +
                  (100 * shown) / length +
                  '%,#ffffff55 0) center / 100% 3px no-repeat',
              }}
              onChange={(e) =>
                dragging.current ? scrub(e.target.valueAsNumber) : seek(e.target.valueAsNumber)
              }
              onPointerDown={(e) => {
                if (e.button !== 0) return
                dragging.current = true
                e.currentTarget.setPointerCapture(e.pointerId)
                scrub(e.currentTarget.valueAsNumber)
              }}
              onPointerUp={(e) => commit(e.currentTarget)}
              onLostPointerCapture={(e) => commit(e.currentTarget)}
              onPointerCancel={() => {
                dragging.current = false
                scrub(null)
              }}
            />
            <span>
              {time(Math.floor(shown))} / {time(length)}
            </span>
          </>
        )}
        <div className="sound">
          <button
            className="mute"
            aria-label={muted ? tr('Unmute') : tr('Mute')}
            aria-pressed={muted}
            title={muted ? tr('Unmute') : tr('Mute')}
            onClick={(e) => {
              activeVideo = a.id
              toggleMute()
              e.currentTarget.blur()
            }}
          >
            <Speaker />
          </button>
          <input
            type="range"
            aria-label={tr('Volume')}
            min={0}
            max={100}
            step={1}
            value={effective}
            title={tr('Volume ') + effective + '%'}
            aria-valuetext={effective + '%'}
            onChange={(e) => {
              activeVideo = a.id
              setVolume(e.target.valueAsNumber)
            }}
            onPointerUp={(e) => e.currentTarget.blur()}
            style={{
              background:
                'linear-gradient(to right, var(--mint) ' +
                effective +
                '%,#ffffff55 0) center / 100% 3px no-repeat',
            }}
          />
        </div>
      </div>
    </div>
  )
}
export function UrlForm({
  add,
  mode,
  initial = '',
}: {
  add: (s: string, k: 'auto' | 'image' | 'video' | 'link', name: string) => void
  initial?: string
  mode: string
}) {
  const [v, V] = useState(initial),
    [n, N] = useState(''),
    [k, K] = useState(mode)
  const u = validURL(v)
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        if (u) add(u, k as 'auto' | 'image' | 'video' | 'link', n.trim())
      }}
    >
      <label>
        {tr('URL')}{' '}
        <input
          type="url"
          autoFocus
          placeholder="https://"
          required
          value={v}
          onChange={(e) => V(e.target.value)}
        />
      </label>
      <label>
        {tr('Name')}{' '}
        <input placeholder={tr('Use name from URL')} value={n} onChange={(e) => N(e.target.value)} />
      </label>
      <label>
        {tr('Open as')}{' '}
        <Choice
          label={tr('Open as')}
          value={k}
          onChange={K}
          options={[
            ['auto', tr('Auto-detect')],
            ['image', tr('Direct image link')],
            ['video', tr('Video, audio, or player')],
            ['link', tr('Web bookmark')],
          ]}
        />
      </label>
      <p>
        <Link2 />
        {tr('Online assets keep their original URLs. Playback requires the source to allow embedding.')}{' '}
      </p>
      <button disabled={!u} className="primary">
        <Check />
        {tr('Add to canvas')}{' '}
      </button>
    </form>
  )
}
