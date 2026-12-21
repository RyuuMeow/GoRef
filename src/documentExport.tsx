import { createRoot } from 'react-dom/client'
import { flushSync } from 'react-dom'
import { toCanvas } from 'html-to-image'
import { MindMap } from './DocumentTile'
import { formatMarkdown } from './markdown'
import { source } from './storage'
import { tr } from './i18n'
import type { Item } from './model'

// Render one tile at a time, including items in closed boxes and offscreen pages.
// The export has no editor chrome and does not modify live nodes or their scale.
export async function documentCanvas(a: Item, edge = 2048) {
  const scale = Math.min(edge / Math.max(a.w, a.h), Math.sqrt(6e6 / a.w / a.h))
  const width = Math.max(1, Math.round(a.w * scale)),
    height = Math.max(1, Math.round(a.h * scale))
  if (a.kind === 'pdf') {
    const url = source(a)
    if (!url) throw Error(tr('Asset not found'))
    const { renderPDF } = await import('./pdf')
    const page = await renderPDF(url, a.page!, width, height, new AbortController().signal)
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    canvas.getContext('2d')!.drawImage(page, (width - page.width) / 2, (height - page.height) / 2)
    return canvas
  }
  const host = document.createElement('div')
  const parent = document.createElement('div')
  parent.style.cssText = 'position:fixed;top:0;left:-20000px;pointer-events:none'
  document.body.append(parent)
  parent.append(host)
  host.style.width = '420px'
  host.style.height = (420 * a.h) / a.w + 'px'
  const root = createRoot(host)
  try {
    flushSync(() =>
      root.render(
        a.kind === 'markdown' ? (
          <article className="mdPage" dangerouslySetInnerHTML={{ __html: formatMarkdown(a.text ?? '') }} />
        ) : (
          <MindMap nodes={a.topics!} />
        ),
      ),
    )
    await document.fonts.ready
    return await toCanvas(host, { pixelRatio: 1, canvasWidth: width, canvasHeight: height, skipFonts: true })
  } finally {
    root.unmount()
    parent.remove()
  }
}
