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
