import { tr } from './i18n.ts'
import { useLayoutEffect, useRef } from 'react'
import type { Item, View } from './model.ts'
import { screen, textScale } from './model.ts'
import { paperStyle, fontFamily, typeStyle, textZoom, runsOf, type Span } from './rich.ts'
function selection(el: HTMLElement) {
  const sel = window.getSelection()
  if (!sel?.rangeCount) return
  const range = sel.getRangeAt(0)
  if (!el.contains(range.commonAncestorContainer)) return
  const before = range.cloneRange()
  before.selectNodeContents(el)
  before.setEnd(range.startContainer, range.startOffset)
  const start = before.toString().length
  return { start, end: start + range.toString().length }
}
function restore(el: HTMLElement, s: Span) {
  const point = (index: number): [Node, number] => {
    const iter = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
    let n
    while ((n = iter.nextNode())) {
      const len = n.textContent?.length ?? 0
      if (len >= index) return [n, index]
      index -= len
    }
    return [el, el.childNodes.length]
  }
  window.getSelection()?.setBaseAndExtent(...point(s.start), ...point(s.end))
}
// Leave WebView2 in control of composition, native caret movement and undo
// while typing. Rebuild spans only when a formatting command changes them.
export function TextEditor({
  a,
  view,
  span,
  select,
  update,
  finish,
  revision,
  picking,
  enterNewline,
}: {
  a: Item
  view: View
  span: Span
  select: (s: Span) => void
  update: (s: string) => void
  finish: () => void
  revision: number
  picking: boolean
  enterNewline: boolean
}) {
  const ref = useRef<HTMLDivElement>(null)
  const pos = screen(a, view)
  const scale = view.z * textScale(a)
  const layout = textZoom(scale, a.paper ? 1 : scale)
  useLayoutEffect(() => {
    const el = ref.current!
    const listen = () => {
      const r = selection(el)
      if (r) select(r)
    }
    document.addEventListener('selectionchange', listen)
    return () => document.removeEventListener('selectionchange', listen)
  }, [])
  useLayoutEffect(() => {
    const el = ref.current!
    el.replaceChildren(
      ...runsOf(a).map((r) => {
        const node = document.createElement('span')
        node.style.fontSize = r.weight + 'px'
        Object.assign(node.style, typeStyle(r))
        node.style.color = r.color
        node.style.fontFamily = fontFamily(r)
        if (r.script) node.className = 'script'
        node.textContent = r.text
        return node
      }),
    )
    if (picking) return
    if (!(document.activeElement instanceof HTMLInputElement) || !document.activeElement.closest('.quick')) {
      el.focus({ preventScroll: true })
      restore(el, span)
    }
  }, [revision])
  return (
    <div
      className={'draft words' + (a.paper ? ' stickyPaper' : '') + (!a.runs && a.script ? ' script' : '')}
      ref={ref}
      contentEditable="plaintext-only"
      role="textbox"
      aria-label={tr('Text content')}
      spellCheck={false}
      onInput={(e) => update(e.currentTarget.innerText.replaceAll('\r', ''))}
      onKeyDown={(e) => {
        if (e.nativeEvent.isComposing || e.keyCode === 229 || e.key !== 'Enter') return
        e.stopPropagation()
        e.preventDefault()
        if (!e.ctrlKey && !e.metaKey && (e.shiftKey || enterNewline))
          document.execCommand('insertText', false, '\n')
        else finish()
      }}
      style={{
        ...layout,
        left: pos.x / layout.zoom,
        top: pos.y / layout.zoom,
        minWidth: Math.max(90, 128 / scale),
        color: a.color,
        ...paperStyle(a),
        fontSize: a.weight,
        fontFamily: fontFamily(a),
        ...(!a.runs && typeStyle(a)),
      }}
    />
  )
}
