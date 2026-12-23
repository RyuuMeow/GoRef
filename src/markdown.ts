import { Marked, type TokensList } from 'marked'
import DOMPurify from 'dompurify'
import { noteDensity } from './documents.ts'

// Never insert source HTML, external resources or automatically followed URLs.
const parser = new Marked({
  gfm: true,
  renderer: {
    html() {
      return ''
    },
    image({ text }) {
      return text.replace(/[<&]/g, (s) => (s === '<' ? '&lt;' : '&amp;'))
    },
    link({ tokens }) {
      return this.parser.parseInline(tokens)
    },
  },
})

// A clipboard often carries Markdown source as text/plain. Use the same
// grammar as the preview, ignoring automatic links, raw HTML and indentation.
export function detectMarkdown(text: string) {
  const tokens = parser.lexer(text)
  const detected = tokens.some((block) => {
    switch (block.type) {
      case 'heading':
      case 'table':
      case 'list':
      case 'blockquote':
        return true
      case 'code':
        return block.codeBlockStyle !== 'indented'
      case 'paragraph':
        return block.tokens?.some((span) => {
          switch (span.type) {
            case 'strong':
            case 'codespan':
            case 'image':
              return true
            case 'link':
              return span.raw.startsWith('[')
            case 'del':
              return span.raw.startsWith('~~')
            case 'em':
              return !/^\*\d+\*$/.test(span.raw)
          }
        })
    }
  })
  return detected ? tokens : undefined
}

// Measure imported text once at reading width. Short documents shrink to
// their content and longer documents scroll within a portrait page.
export function measureNote(text: string, tokens?: TokensList) {
  const w = 720
  const page = document.createElement('article')
  page.className = 'mdPage'
  page.style.cssText =
    'position:fixed;visibility:hidden;pointer-events:none;left:0;top:0;height:auto;width:' + w + 'px'
  page.style.zoom = String(noteDensity)
  page.innerHTML = formatMarkdown(text, tokens)
  document.body.append(page)
  try {
    return { w, h: Math.max(144, Math.min(960, page.offsetHeight + 2)), noteWidth: w }
  } finally {
    page.remove()
  }
}
export function formatMarkdown(text: string, tokens?: TokensList) {
  const html = tokens ? parser.parser(tokens) : parser.parse(text, { async: false })
  return DOMPurify.sanitize(html, {
    ALLOWED_TAGS: [
      'p',
      'br',
      'h1',
      'h2',
      'h3',
      'h4',
      'h5',
      'h6',
      'strong',
      'em',
      'del',
      'code',
      'pre',
      'blockquote',
      'ol',
      'ul',
      'li',
      'hr',
      'table',
      'thead',
      'tbody',
      'tr',
      'th',
      'td',
      'input',
    ],
    ALLOWED_ATTR: ['disabled', 'checked', 'type'],
    ALLOW_DATA_ATTR: false,
  })
}
