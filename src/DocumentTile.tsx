import {
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  memo,
  type CSSProperties,
} from 'react'
import { ChevronLeft, ChevronRight, FolderSync } from 'lucide-react'
import { PreviewZoom, useSettledSize } from './Picture'
import type { Item } from './model'
import { noteWidth, layoutTopics, topicWidth, topicHeight, type Topic } from './documents'
import { tr } from './i18n'
import './documents.css'

export const Note = memo(function Note({ text }: { text: string }) {
  const [result, show] = useState('')
  useEffect(() => {
    let active = true
    void import('./markdown')
      .then(({ formatMarkdown }) => {
        if (active) show(formatMarkdown(text))
      })
      .catch(() => {
        if (active) show('')
      })
    return () => {
      active = false
    }
  }, [text])
  return result ? (
    <div className="mdText" dangerouslySetInnerHTML={{ __html: result }} />
  ) : (
    <div className="mdText">{text || 'Markdown'}</div>
  )
})
export type MapProps = {
  nodes: Topic[]
  current?: number
  drop?: number
  moving?: number
  rename?: (i: number) => void
  editing?: number
  save?: (i: number, s: string) => void
  cancel?: () => void
}
export const MindMap = memo(function MindMap({
  nodes,
  current,
  moving,
  drop,
  rename,
  editing,
  save,
  cancel,
}: MapProps) {
  const { points, width, height } = useMemo(() => layoutTopics(nodes), [nodes])
  const positions = new Map(points.map((p) => [p.i, p]))
  return (
    <svg
      className={'mapTree' + (current !== undefined ? ' topicEditor' : '')}
      viewBox={'0 0 ' + width + ' ' + height}
      preserveAspectRatio="xMinYMid meet"
    >
      {points.slice(1).map(({ x, y, i }) => {
        const parent = positions.get(nodes[i].parent)!
        return (
          <path
            key={i}
            d={`M${x - 50} ${parent.y} C${x - 18} ${parent.y} ${x - 32} ${y} ${x} ${y}`}
            fill="none"
            stroke="var(--sub)"
            strokeWidth="2"
          />
        )
      })}
      {points.map(({ x, y, i, branch }) => (
        <g
          key={i}
          transform={'translate(' + x + ' ' + y + ')'}
          className={drop === i ? 'dropTopic' : moving === i ? 'movingTopic' : current === i ? 'current' : ''}
          data-topic={i}
          onDoubleClick={(e) => {
            if (!rename) return
            e.stopPropagation()
            if (!(e.target as Element).closest('input,[data-add],[data-fold]')) rename(i)
          }}
        >
          <rect
            width={topicWidth}
            height={topicHeight}
            y={-topicHeight / 2}
            rx="9"
            fill={i ? 'var(--surface)' : 'var(--mint)'}
            stroke={current === i ? 'var(--mint)' : 'var(--edge)'}
            strokeWidth={current === i ? 4 : 1}
          />
          <foreignObject x="6" y="-21" width="142" height="42">
            {i === editing ? (
              <input
                aria-label={tr('Rename topic')}
                autoFocus
                maxLength={256}
                defaultValue={nodes[i].label}
                onFocus={(e) => e.target.select()}
                onBlur={(e) => save?.(i, e.target.value)}
                onKeyDown={(e) => {
                  if (e.nativeEvent.isComposing) return
                  if (e.key === 'Escape') {
                    e.preventDefault()
                    e.stopPropagation()
                    cancel?.()
                  }
                  if (e.key === 'Enter' || e.key === 'Tab') {
                    e.preventDefault()
                    e.stopPropagation()
                    e.currentTarget.blur()
                  }
                }}
              />
            ) : (
              <div title={nodes[i].label} style={{ color: i ? 'var(--text)' : 'var(--ink)' }}>
                <span>{nodes[i].label}</span>
              </div>
            )}
          </foreignObject>
          {branch && (
            <g
              data-fold={i}
              transform={current === i && editing === undefined ? 'translate(0 -14)' : undefined}
            >
              <title>{nodes[i].folded ? tr('Expand branch') : tr('Collapse branch')}</title>
              <circle cx="166" r="12" fill="var(--panel)" stroke="var(--sub)" />
              <path
                d={nodes[i].folded ? 'M164 -5l5 5-5 5' : 'M161 -2l5 5 5-5'}
                stroke="var(--text)"
                strokeWidth="2"
                fill="none"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </g>
          )}
          {current === i && editing === undefined && moving === undefined && (
            <g
              data-add={i}
              role="button"
              aria-label={tr('Add child')}
              transform={branch ? 'translate(0 14)' : undefined}
            >
              <title>{tr('Add child')}</title>
              <circle cx="166" r="12" fill="var(--mint)" />
              <path d="M160 0h12M166 -6V6" stroke="var(--ink)" strokeWidth="2" strokeLinecap="round" />
            </g>
          )}
        </g>
      ))}
    </svg>
  )
})
function PdfTile({ a, url, zoom, relink }: { a: Item; url: string; zoom: number; relink?: () => void }) {
  const host = useRef<HTMLDivElement>(null)
  const [failed, error] = useState('')
  const live = useContext(PreviewZoom) ?? zoom
  const longest = Math.max(a.w, a.h)
  // Resolve fine strokes before downsampling. Limit the extra pixels to
  // smaller previews and retain the overall edge and area budgets.
  const pixels = live * longest * devicePixelRatio
  const target = Math.max(pixels, Math.min(2 * pixels, 1200))
  const edge = useSettledSize(Math.min(3072, Math.max(128, Math.ceil(target))))
  const aspect = a.w / a.h
  const page = a.page!
  useEffect(() => {
    const controller = new AbortController()
    const signal = controller.signal
    const height = Math.min(edge, edge / aspect, Math.sqrt(5e6 / aspect))
    void import('./pdf')
      .then((m) => m.renderPDF(url, page, height * aspect, height, signal))
      .then((canvas) => {
        if (signal.aborted) return
        host.current?.replaceChildren(canvas)
        error('')
      })
      .catch((e) => {
        if (!signal.aborted) error(e.message)
      })
    return () => controller.abort()
  }, [url, page, aspect, edge])
  return (
    <div className="pdfTile">
      <div className="pdfPage" ref={host} />
      {failed && (
        <div className="missingMedia">
          <strong>{failed}</strong>
          {relink && (
            <button onClick={relink}>
              <FolderSync />
              {tr('Relink')}
            </button>
          )}
        </div>
      )}
    </div>
  )
}
// Handle taps through the board gesture recognizer. It suppresses synthetic
// clicks after a touch release. A page change here must never dirty the project.
export function usePdfReader(project: string, viewer: boolean) {
  const [reading, set] = useState<{ item: Item; page: number; visible: boolean }>()
  useEffect(() => set(undefined), [project, viewer])
  const active = viewer && reading
  const preview = useMemo(() => (active ? { ...active.item, page: active.page } : undefined), [active])
  function tap(item?: Item) {
    set((previous) => {
      if (!item || item.kind !== 'pdf' || item.asset?.missing)
        return previous ? { ...previous, visible: false } : undefined
      return previous?.item.id === item.id
        ? { ...previous, visible: !previous.visible }
        : { item, page: item.page!, visible: true }
    })
  }
  const controls = active && active.visible && (
    <div className="phonePages panel">
      <button
        aria-label={tr('Previous page')}
        disabled={active.page <= 1}
        onClick={() => set({ ...active, page: active.page - 1 })}
      >
        <ChevronLeft />
      </button>
      {active.page} / {active.item.pages}
      <button
        aria-label={tr('Next page')}
        disabled={active.page >= active.item.pages!}
        onClick={() => set({ ...active, page: active.page + 1 })}
      >
        <ChevronRight />
      </button>
    </div>
  )
  return { preview, tap, controls }
}
// Keep the first visible block in place if glyph rounding changes line breaks.
// Skip synchronous layout reads for notes that haven't been scrolled.
function zoomArticle(page: HTMLElement, scale: number, scrolled: boolean) {
  const blocks = page.firstElementChild!.children
  const top = scrolled && blocks.length ? page.scrollTop : 0
  let anchor: HTMLElement | undefined
  if (top > 0) {
    let lo = 0,
      hi = blocks.length - 1
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      const child = blocks[mid] as HTMLElement
      if (child.offsetTop + child.offsetHeight <= top) lo = mid + 1
      else hi = mid
    }
    anchor = blocks[lo] as HTMLElement
  }
  const offset = anchor ? top - anchor.offsetTop : 0
  page.parentElement!.style.zoom = String(scale)
  if (anchor) page.scrollTop = anchor.offsetTop + offset
}

function MarkdownTile({ a, zoom }: { a: Item; zoom: number }) {
  const width = noteWidth(a)
  const scale = (a.w * zoom) / width
  // Lay out at the live scale in the same frame as the board. A delayed
  // second pass would shift glyphs after the user has stopped zooming.
  const live = useContext(PreviewZoom) ?? zoom
  const renderScale = Math.max(0.5, (a.w * live) / width)
  const page = useRef<HTMLElement>(null)
  const scrolled = useRef(false)
  useLayoutEffect(() => zoomArticle(page.current!, renderScale, scrolled.current), [renderScale])
  return (
    <div
      className="mdScale"
      style={{
        width,
        height: (width * a.h) / a.w,
        transform: scale === renderScale ? undefined : 'scale(' + scale / renderScale + ')',
      }}
    >
      <article
        ref={page}
        className="mdPage"
        style={{ '--note-width': width + 'px' } as CSSProperties}
        onScroll={(e) => (scrolled.current = e.currentTarget.scrollTop > 0)}
      >
        <Note text={a.text ?? ''} />
      </article>
    </div>
  )
}

export function DocumentTile({
  a,
  url,
  zoom,
  relink,
}: {
  a: Item
  url?: string
  zoom: number
  relink?: () => void
}) {
  if (a.kind === 'markdown') return <MarkdownTile a={a} zoom={zoom} />
  if (a.kind === 'mindmap') return <MindMap nodes={a.topics!} />
  return <PdfTile a={a} url={url!} zoom={zoom} relink={relink} />
}
