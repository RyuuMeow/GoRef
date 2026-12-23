// Keep the scrollable reader in fixed document coordinates. In Chromium,
// reducing a large transformed glyph to ~12 px can lose fine CJK strokes.
// Repaint visible lines at the final CSS zoom without reflowing the source.
const ink = 'goref-note-ink'

// WebKit accepts the highlight selector but still paints the original ink.
// Leave it, older engines and forced colors on the single reader path.
export function nativeNoteText(scale: number) {
  return (
    scale >= 0.25 &&
    scale <= 1.25 &&
    'chrome' in window &&
    !!CSS.highlights &&
    CSS.supports('selector(::highlight(' + ink + '))') &&
    !matchMedia('(forced-colors: active)').matches
  )
}

function visibleText(root: HTMLElement, viewport: DOMRect, visit: (node: Text) => void) {
  function walk(parent: Element) {
    // Blocks and table rows are vertically ordered. Seek into long notes.
    if (parent === root || parent.matches('tbody, ol, ul')) {
      const list = parent.children
      let lo = 0,
        hi = list.length
      while (lo < hi) {
        const mid = (lo + hi) >>> 1
        if (list[mid].getBoundingClientRect().bottom < viewport.top) lo = mid + 1
        else hi = mid
      }
      for (let i = lo; i < list.length; i++) {
        if (list[i].getBoundingClientRect().top > viewport.bottom) break
        walk(list[i])
      }
      return
    }
    for (const node of parent.childNodes) {
      if (node instanceof Text) visit(node)
      else if (node instanceof HTMLElement) {
        const rect = node.getBoundingClientRect()
        if (rect.bottom >= viewport.top && rect.top <= viewport.bottom) walk(node)
      }
    }
  }
  walk(root)
}

// Locate a line break without measuring every glyph. Use the middle of the
// line so different fonts within one line don't register as a wrap.
function nextLine(range: Range, node: Text, start: number, row: DOMRect) {
  let lo = start,
    hi = node.length
  while (hi - lo > 1) {
    const mid = (lo + hi) >>> 1
    range.setStart(node, mid)
    range.setEnd(node, mid + 1)
    const box = range.getClientRects()[0]
    if (box && box.top > row.top + row.height / 2) hi = mid
    else lo = mid
  }
  return hi
}

export function paintNoteLines(page: HTMLElement, layer: HTMLElement, scale: number) {
  const bounds = page.getBoundingClientRect()
  if (!bounds.width || !bounds.height) return
  const fragment = document.createDocumentFragment()
  const marks: Range[] = []
  const probe = document.createRange()
  visibleText(page.firstElementChild as HTMLElement, bounds, (node) => {
    // Leave complex shaping, code, decorations and oversized runs intact.
    const parent = node.parentElement!
    if (
      marks.length >= 384 ||
      node.length > 8192 ||
      !node.data.trim() ||
      /[\u0590-\u08ff]/.test(node.data) ||
      parent.closest('code, pre, del')
    ) return
    const range = document.createRange()
    range.selectNodeContents(node)
    const rows = Array.from(range.getClientRects()).filter((r) => r.width > 0)
    if (!rows.length || rows.length > 120 || rows[0].top > bounds.bottom || rows.at(-1)!.bottom < bounds.top)
      return
    if (rows.some((r, i) => i && r.top < rows[i - 1].top + rows[i - 1].height / 2)) return
    const font = getComputedStyle(parent).font
    if (!font) return
    let start = 0
    for (const [i, r] of rows.entries()) {
      if (r.top > bounds.bottom) break
      const end = i === rows.length - 1 ? node.length : nextLine(probe, node, start, r)
      if (r.bottom >= bounds.top) {
        const line = document.createElement('span')
        const text = node.data.slice(start, end).trimStart()
        // A separate inline box would otherwise drop the gap after bold text.
        let left = r.left
        if (text && text.length < end - start) {
          probe.setStart(node, end - text.length)
          probe.setEnd(node, end)
          left = probe.getClientRects()[0]?.left ?? left
        }
        line.textContent = text
        Object.assign(line.style, {
          left: (left - bounds.left) / scale + 'px',
          top: (r.top - bounds.top) / scale + 'px',
          font,
          color: parent.closest('blockquote') ? 'var(--sub)' : 'var(--text)',
          lineHeight: r.height / scale + 'px',
        })
        fragment.append(line)
      }
      start = end
    }
    marks.push(range)
  })
  if (!marks.length) return

  // Swap only the ink in one paint. Original inline boxes, table rules,
  // checkboxes, scrolling and accessible text stay in the real document.
  const hidden = CSS.highlights.get(ink) ?? new Highlight()
  if (!CSS.highlights.has(ink)) CSS.highlights.set(ink, hidden)
  for (const mark of marks) hidden.add(mark)
  layer.style.zoom = String(scale)
  layer.replaceChildren(fragment)
  return () => {
    layer.replaceChildren()
    for (const mark of marks) hidden.delete(mark)
    if (!hidden.size) CSS.highlights.delete(ink)
  }
}
