import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import { Scan } from 'lucide-react'
import { Choice } from './Choice'
import { tr } from './i18n.ts'
import {
  box,
  clamp,
  type Board,
  type CanvasPrefs,
  type Item,
  type Point,
  type Rect,
  type View,
} from './model.ts'
import { dragFrame, exportFrame, imageSize, type ImageOptions } from './exportLayout.ts'
import './export.css'

export function RegionPicker({
  area,
  view,
  choose,
  close,
}: {
  area: HTMLElement
  view: View
  choose: (r: Rect) => void
  close: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const drag = useRef<{ id: number; from: Point } | null>(null)
  const [frame, setFrame] = useState<Rect>()
  useLayoutEffect(() => {
    const el = dialog.current!
    const resize = () => {
      const r = area.getBoundingClientRect()
      Object.assign(el.style, {
        top: r.top + 'px',
        left: r.left + 'px',
        width: r.width + 'px',
        height: r.height + 'px',
      })
    }
    resize()
    const observer = new ResizeObserver(resize)
    observer.observe(area)
    el.showModal()
    return () => {
      observer.disconnect()
      el.close()
    }
  }, [area])
  function local(e: PointerEvent) {
    const r = area.getBoundingClientRect()
    return { x: clamp(e.clientX - r.left, 0, r.width), y: clamp(e.clientY - r.top, 0, r.height) }
  }
  function reset() {
    drag.current = null
    setFrame(undefined)
  }
  return (
    <dialog
      ref={dialog}
      className="regionPicker"
      aria-label={tr('Export area…')}
      onCancel={close}
      onContextMenu={(e) => {
        e.preventDefault()
        close()
      }}
      onPointerDown={(e) => {
        if (!e.isPrimary || e.button !== 0) return
        e.currentTarget.setPointerCapture(e.pointerId)
        drag.current = { id: e.pointerId, from: local(e) }
      }}
      onPointerMove={(e) => {
        if (drag.current?.id === e.pointerId) setFrame(box(drag.current.from, local(e)))
      }}
      onPointerCancel={reset}
      onLostPointerCapture={reset}
      onPointerUp={(e) => {
        if (drag.current?.id !== e.pointerId || e.button !== 0) return
        const { from } = drag.current
        const to = local(e)
        reset()
        if (Math.abs(to.x - from.x) >= 3 && Math.abs(to.y - from.y) >= 3) choose(dragFrame(from, to, view))
      }}
    >
      {frame ? (
        <div
          className="regionFrame"
          style={{ left: frame.x, top: frame.y, width: frame.w, height: frame.h }}
        />
      ) : (
        <div className="regionHint panel">
          <Scan size={16} />
          {tr('Drag to mark the export area')}
          <button onPointerDown={(e) => e.stopPropagation()} onClick={close}>
            {tr('Cancel')}
          </button>
        </div>
      )}
    </dialog>
  )
}

function Preview({
  board,
  canvas,
  list,
  frame,
  options,
}: {
  board: Board
  canvas: CanvasPrefs
  list: Item[]
  frame: Rect
  options: ImageOptions
}) {
  const image = useRef<HTMLDivElement>(null)
  const [failed, fail] = useState(false)
  useEffect(() => {
    let alive = true
    async function draw() {
      const { boardCanvas } = await import('./preview.ts')
      await document.fonts.ready
      if (!alive) return
      const preview = await boardCanvas(
        { ...board, canvas, items: list.map((a) => ({ ...a, parent: undefined })) },
        false,
        768,
        true,
        frame,
      )
      if (alive && preview) image.current?.replaceChildren(preview)
    }
    void draw().catch(() => alive && fail(true))
    return () => {
      alive = false
    }
  }, [board, canvas, list, frame])
  const { width, height } = imageSize(frame, options.edge, options.margin)
  const transparent = options.format !== 'jpg' && options.transparent
  return (
    <div className="exportPreview">
      {failed ? (
        tr('Preview unavailable')
      ) : (
        <div
          className={transparent ? 'exportSheet checkered' : 'exportSheet'}
          style={{
            aspectRatio: width / height,
            width: 'min(100%, ' + (100 * width) / height + 'cqh)',
            backgroundColor: transparent
              ? undefined
              : getComputedStyle(document.querySelector('.board') ?? document.body).backgroundColor,
          }}
        >
          <div
            ref={image}
            style={{ inset: (100 * options.margin) / height + '% ' + (100 * options.margin) / width + '%' }}
          />
        </div>
      )}
    </div>
  )
}

export function ExportPanel({
  board,
  canvas,
  list,
  region,
  again,
  cancel,
  save,
}: {
  board: Board
  canvas: CanvasPrefs
  list: Item[]
  region?: Rect
  again: () => void
  cancel: () => void
  save: (items: Item[], frame: Rect, options: ImageOptions) => void
}) {
  const { items, frame } = useMemo(() => exportFrame(list, region), [list, region])
  const [format, setFormat] = useState<ImageOptions['format']>('png')
  const [edge, setEdge] = useState(2048)
  const [margin, setMargin] = useState(region ? 0 : 8)
  const [transparent, setTransparent] = useState(false)
  const options = { format, edge, margin, transparent }
  const size = imageSize(frame, edge, margin)
  return (
    <div className="exportOptions">
      {items.length ? (
        <>
          <Preview {...{ board, canvas, list: items, frame, options }} />
          <div className="exportDimensions">
            {size.width} × {size.height} px
          </div>
          <div className="exportSetting">
            {tr('Format')}
            <div className="exportFormats">
              {(['png', 'jpg', 'webp'] as const).map((f) => (
                <button key={f} aria-pressed={format === f} onClick={() => setFormat(f)}>
                  {f === 'webp' ? 'WebP' : f.toUpperCase()}
                </button>
              ))}
            </div>
          </div>
          <div className="exportSetting">
            {tr('Long edge')}
            <Choice
              label={tr('Long edge')}
              value={String(edge)}
              onChange={(v) => setEdge(+v)}
              options={[1024, 2048, 4096].map((n) => [String(n), n + ' px'])}
            />
          </div>
          <div className="exportSetting">
            {tr('Padding')}
            <Choice
              label={tr('Padding')}
              value={String(margin)}
              onChange={(v) => setMargin(+v)}
              options={[0, 8, 16, 32, 64, 128].map((n) => [String(n), n + ' px'])}
            />
          </div>
          <label className="exportSetting">
            {tr('Transparent background')}
            <input
              type="checkbox"
              disabled={format === 'jpg'}
              checked={format !== 'jpg' && transparent}
              onChange={(e) => setTransparent(e.target.checked)}
            />
          </label>
          {items.some((a) => a.kind === 'box' || a.asset?.missing || a.kind === 'video') && (
            <small>
              {tr('Boxes and unavailable media show their names. Pause videos on the frame you want.')}
            </small>
          )}
        </>
      ) : (
        <p>{tr('No objects in this area')}</p>
      )}
      <div className="actions">
        {region && <button onClick={again}>{tr('Redraw area')}</button>}
        <div className="spacer" />
        <button onClick={cancel}>{tr('Cancel')}</button>
        <button className="primary" disabled={!items.length} onClick={() => save(items, frame, options)}>
          {tr('Export')}
        </button>
      </div>
    </div>
  )
}
