import { noteDensity } from './documents.ts'
import { Marked } from 'marked'
import DOMPurify from 'dompurify'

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
// Measure imported text once at reading width. Short documents shrink to
// their content and longer documents scroll within a portrait page.
export function measureNote(text: string) {
  const w = 720
  const page = document.createElement('article')
  page.className = 'mdPage'
  page.style.cssText =
    'position:fixed;visibility:hidden;pointer-events:none;left:0;top:0;height:auto;width:' + w + 'px'
  // Use the same glyph metrics as the canvas preview.
  page.style.zoom = String(noteDensity)
  page.style.textRendering = 'geometricPrecision'
  page.innerHTML = formatMarkdown(text)
  document.body.append(page)
  try {
    return { w, h: Math.max(144, Math.min(960, page.offsetHeight + 2)), noteWidth: w }
  } finally {
    page.remove()
  }
}
export function formatMarkdown(text: string) {
  const html = parser.parse(text, { async: false })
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
