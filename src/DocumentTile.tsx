import { useContext, useEffect, useMemo, useRef, useState, memo } from 'react'
import { ChevronLeft, ChevronRight, FolderSync } from 'lucide-react'
import { PreviewZoom, useSettledSize } from './Picture'
import type { Item } from './model'
import { layoutTopics, type Topic } from './documents'
import { tr } from './i18n'
import { webBuild } from './platform'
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
    <article className="mdPage" dangerouslySetInnerHTML={{ __html: result }} />
  ) : (
    <article className="mdPage">{text || 'Markdown'}</article>
  )
})
type MapProps = {
  nodes: Topic[]
  current?: number
  select?: (i: number) => void
  rename?: (i: number) => void
  toggle?: (i: number) => void
  editing?: number
  save?: (i: number, s: string) => void
  cancel?: () => void
}
export const MindMap = memo(function MindMap({
  nodes,
  current,
  select,
  rename,
  toggle,
  editing,
  save,
  cancel,
}: MapProps) {
  const { points, width, height } = useMemo(() => layoutTopics(nodes), [nodes])
  const positions = new Map(points.map((p) => [p.i, p]))
  return (
    <svg className="mapTree" viewBox={'0 0 ' + width + ' ' + height} preserveAspectRatio="xMinYMid meet">
      {points.slice(1).map(({ x, y, i }) => {
        const parent = positions.get(nodes[i].parent)!
        return (
          <path
            key={i}
            d={
              'M' +
              (x - 50) +
              ' ' +
              parent.y +
              ' C' +
              (x - 18) +
              ' ' +
              parent.y +
              ' ' +
              (x - 32) +
              ' ' +
              y +
              ' ' +
              x +
              ' ' +
              y
            }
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
          className={current === i ? 'current' : ''}
          data-topic={i}
          onClick={() => select?.(i)}
          onDoubleClick={() => rename?.(i)}
        >
          <rect
            width="154"
            height="48"
            y="-24"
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
                {nodes[i].label}
              </div>
            )}
          </foreignObject>
          {branch && (
            <g
              data-fold={i}
              onDoubleClick={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation()
                toggle?.(i)
              }}
            >
              <circle cx="165" r="12" fill="var(--panel)" stroke="var(--sub)" />
              <text textAnchor="middle" x="165" y="6" fill="var(--text)" fontSize="18">
                {nodes[i].folded ? '+' : '−'}
              </text>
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
  const [peek, preview] = useState<number>()
  const [controls, setControls] = useState(false)
  const live = useContext(PreviewZoom) ?? zoom
  const longest = Math.max(a.w, a.h)
  const edge = useSettledSize(
    Math.min(3072, Math.max(128, Math.round((live * longest * devicePixelRatio) / 64) * 64)),
  )
  const aspect = a.w / a.h
  const page = peek ?? a.page!
  useEffect(() => {
    if (!webBuild) return
    const mq = matchMedia('(max-width: 599px), (max-height: 519px)')
    const reset = () => {
      preview(undefined)
      setControls(false)
    }
    mq.addEventListener('change', reset)
    return () => mq.removeEventListener('change', reset)
  }, [])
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
    <div
      className="pdfTile"
      onClick={(e) => {
        if (webBuild && (e.target as Element).closest('.viewer') && !(e.target as Element).closest('button'))
          setControls((v) => !v)
      }}
    >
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
      {controls && (
        <div
          className="phonePages panel"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
        >
          <button aria-label={tr('Previous page')} disabled={page <= 1} onClick={() => preview(page - 1)}>
            <ChevronLeft />
          </button>
          {page} / {a.pages}
          <button aria-label={tr('Next page')} disabled={page >= a.pages!} onClick={() => preview(page + 1)}>
            <ChevronRight />
          </button>
        </div>
      )}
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
  if (a.kind === 'markdown')
    return (
      <div
        className="mdScale"
        style={{ width: 420, height: (420 * a.h) / a.w, transform: 'scale(' + (a.w * zoom) / 420 + ')' }}
      >
        <Note text={a.text ?? ''} />
      </div>
    )
  if (a.kind === 'mindmap') return <MindMap nodes={a.topics!} />
  return <PdfTile a={a} url={url!} zoom={zoom} relink={relink} />
}
