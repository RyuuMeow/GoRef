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
import { usePlayhead } from './Playback'
import type { Playheads } from './playheads'
import './documents.css'

function useMarkdown(text: string) {
  const [result, show] = useState<{ text: string; html: string }>()
  useEffect(() => {
    let active = true
    void import('./markdown')
      .then(({ formatMarkdown }) => {
        if (active) show({ text, html: formatMarkdown(text) })
      })
      .catch(() => {
        if (active) show({ text, html: '' })
      })
    return () => {
      active = false
    }
  }, [text])
  return result?.text === text ? result.html : undefined
}
const Note = memo(function Note({ text, html }: { text: string; html?: string }) {
  return html ? (
    <div className="mdText" dangerouslySetInnerHTML={{ __html: html }} />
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
export function usePdfReader(
  project: string,
  viewer: boolean,
  items: Item[],
  playheads: Playheads,
  turnPage: (a: Item, page: number) => void,
) {
  const [id, set] = useState<string>()
  useEffect(() => set(undefined), [project, viewer])
  const item = viewer && id && items.find((a) => a.id === id && a.kind === 'pdf')
  const active = item && playheads.pdfView(item)
  function tap(item?: Item) {
    set((previous) =>
      item?.kind === 'pdf' && !item.asset?.missing && previous !== item.id ? item.id : undefined,
    )
  }
  const controls = active && (
    <div className="phonePages panel">
      <button
        aria-label={tr('Previous page')}
        disabled={active.page! <= 1}
        onClick={() => turnPage(active, active.page! - 1)}
      >
        <ChevronLeft />
      </button>
      {active.page} / {active.pages}
      <button
        aria-label={tr('Next page')}
        disabled={active.page! >= active.pages!}
        onClick={() => turnPage(active, active.page! + 1)}
      >
        <ChevronRight />
      </button>
    </div>
  )
  return { tap, controls }
}

// Store a one-based block number plus progress within that block. This
// survives reflow at a different zoom, font or note width. Zero means unseen.
function blockTop(blocks: HTMLCollection, index: number) {
  if (!index) return 0
  if (index < blocks.length) return (blocks[index] as HTMLElement).offsetTop
  const last = blocks[index - 1] as HTMLElement
  return last.offsetTop + last.offsetHeight
}
function readingPosition(page: HTMLElement) {
  const blocks = page.firstElementChild!.children
  const top = page.scrollTop
  if (top <= 0 || !blocks.length) return 1
  let lo = 0,
    hi = blocks.length
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (blockTop(blocks, mid) <= top) lo = mid
    else hi = mid
  }
  const start = blockTop(blocks, lo)
  return lo + 1 + (top - start) / Math.max(1, blockTop(blocks, hi) - start)
}
function restorePosition(page: HTMLElement, position: number) {
  const blocks = page.firstElementChild!.children
  if (!blocks.length || position <= 1) return 0
  const index = Math.min(blocks.length - 1, Math.floor(position) - 1)
  const start = blockTop(blocks, index)
  return start + Math.min(1, position - index - 1) * (blockTop(blocks, index + 1) - start)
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
  const head = usePlayhead(a)
  const text = a.text ?? ''
  const html = useMarkdown(text)
  const width = noteWidth(a)
  const scale = (a.w * zoom) / width
  const live = useContext(PreviewZoom) ?? zoom
  const target = Math.max(0.5, (a.w * live) / width)
  // Avoid laying out a whole document for every wheel or pinch event. Keep
  // short notes live, and rasterize long articles at the final native size.
  const settled = useSettledSize(target)
  const renderScale = (html?.length ?? text.length) > 4096 ? settled : target
  const page = useRef<HTMLElement>(null)
  const scrolled = useRef(false)
  useLayoutEffect(() => zoomArticle(page.current!, renderScale, scrolled.current), [renderScale])
  useLayoutEffect(() => {
    // The plain text placeholder has a different height. Wait for real blocks.
    if (html === undefined) return
    const node = page.current!
    const mark = head.position || 1
    if (mark > 1 || scrolled.current) node.scrollTop = restorePosition(node, mark)
    scrolled.current = mark > 1
  }, [head, html])
  return (
    <div
      className="mdScale"
      style={{
        width,
        height: (width * a.h) / a.w,
        transform: scale === renderScale ? undefined : 'scale(' + scale / renderScale + ')',
        willChange: target !== renderScale ? 'transform' : undefined,
      }}
    >
      <article
        ref={page}
        className="mdPage"
        style={{ '--note-width': width + 'px' } as CSSProperties}
        onScroll={(e) => {
          if (html === undefined) return
          scrolled.current = e.currentTarget.scrollTop > 0
          head.update(readingPosition(e.currentTarget))
        }}
      >
        <Note text={text} html={html} />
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
