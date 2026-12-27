import test from 'node:test'
import assert from 'node:assert/strict'
import { paletteColors, propertyUpdate, toolPrefs, updateTools } from '../src/toolPrefs.ts'
import { Playheads, resumeAt, prunePlayheads } from '../src/playheads.ts'

test('tool presets are isolated, validated and keep hidden swatches', () => {
  const p = toolPrefs(
    {
      text: { weight: 36, color: '#AABBCC', family: 'Georgia' },
      line: { weight: 13, color: '#102030', pattern: 'dashed' },
      arrow: { weight: 0, color: 'broken', pattern: 'other' },
      palette: { count: 1, swatches: ['#123456', '#abcdef'] },
      order: { sort: '__proto__', reverse: false },
      layout: { cols: -100, gap: 5 },
    },
    '#005bba',
  )
  assert.deepEqual(p.text, { weight: 36, color: '#aabbcc', family: 'Georgia' })
  assert.deepEqual(p.line, { weight: 13, color: '#102030', pattern: 'dashed' })
  assert.deepEqual(p.arrow, { weight: 3, color: '#005bba', pattern: 'solid' })
  assert.deepEqual(p.pen, p.arrow)
  assert.equal(p.order.sort, 'order')
  assert.deepEqual(p.layout, { cols: 0, gap: 5 })
  assert.deepEqual(paletteColors(p.palette), { palette: ['#123456'], spareColors: ['#abcdef'] })
  assert.deepEqual(paletteColors({ ...p.palette, count: 3 }).palette, ['#123456', '#abcdef', '#ffbf66'])
  assert.equal(toolPrefs({ text: { family: '\n' }, urlMode: 'other' }, '#000000').text.family, 'Segoe UI')
})

test('Properties and QuickBar merge the edited field with the latest settings for that tool', () => {
  const accent = '#005bba'
  const before = { kind: 'shape', shape: 'arrow', name: 'old', color: '#ff0011', weight: 9, pattern: 'solid' }
  assert.equal(propertyUpdate(before, { ...before, name: 'new' }), undefined)
  const accept = propertyUpdate(before, { ...before, color: '#abcdef' })
  const recent = updateTools({}, accent, propertyUpdate(before, { ...before, weight: 2.75, pattern: 'dashed' }))
  const next = updateTools(recent, accent, accept)
  assert.deepEqual(Object.keys(next), ['arrow'])
  const prefs = toolPrefs(JSON.parse(JSON.stringify(next)), accent)
  assert.deepEqual(prefs.arrow, { color: '#abcdef', weight: 2.75, pattern: 'dashed' })
  assert.equal(prefs.pen.weight, 3)
  assert.deepEqual(propertyUpdate({ kind: 'box' }, { color: '#3388ff' }), { box: '#3388ff' })
  assert.equal(propertyUpdate({ kind: 'image' }, { color: '#00ff33' }), undefined)
})

test('last text edits keep other settings without persisting the selected tool or project content', () => {
  const accent = '#005bba'
  const start = { handwriting: true, text: { family: 'Georgia', weight: 37, bold: true } }
  const next = updateTools(start, accent, ({ text }) => ({ text: { ...text, italic: true, bold: false } }))
  const stored = JSON.parse(JSON.stringify(next))
  assert.deepEqual(Object.keys(stored).sort(), ['handwriting', 'text'])
  const prefs = toolPrefs(stored, accent)
  assert.equal(prefs.handwriting, true)
  assert.deepEqual(prefs.text, { family: 'Georgia', weight: 37, color: accent, italic: true })
})

function mockStorage() {
  const data = new Map()
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      get length() {
        return data.size
      },
      key: (n) => [...data.keys()][n],
      getItem: (k) => data.get(k) ?? null,
      setItem: (k, v) => data.set(k, v),
      removeItem: (k) => data.delete(k),
    },
  })
  return data
}
test('pause positions follow first save, save as and copy/reference, with independent projects and duplicates', () => {
  const data = mockStorage()
  const clip = {
    id: '1',
    kind: 'video',
    added: 17,
    asset: { id: 'temporary', name: 'film.mp4', size: 33000 },
  }
  const other = { ...clip, id: '2' }
  const path = 'C:\\work\\test.goref'
  const a = new Playheads()
  a.forItem(clip).update(3.72, true)
  a.forItem(other).update(7.1, true)
  assert.equal(data.size, 0)
  a.savedAs(path, [clip, other])
  const b = new Playheads('c:/WORK/test.goref')
  assert.equal(
    b.forItem({ ...clip, asset: { ...clip.asset, id: 'loaded', name: 'extracted.mp4' } }).position,
    3.72,
  )
  assert.equal(b.forItem({ ...clip, asset: { ...clip.asset, size: 72 } }).position, 0)
  assert.equal(new Playheads('other.goref').forItem(clip).position, 0)
  b.savedAs('other.goref', [clip, other])
  b.forItem(clip).update(4.9, true)
  const saved = new Playheads('other.goref')
  assert.equal(saved.forItem(clip).position, 4.9)
  assert.equal(saved.forItem(other).position, 7.1)
  assert.equal(new Playheads(path).forItem(clip).position, 3.72)
  saved.forItem(clip).update(0, true)
  assert.equal(new Playheads('other.goref').forItem(clip).position, 0)
  const remote = { ...clip, asset: undefined, src: 'https://example.org/watch?key=private' }
  b.forItem(remote).update(42, true)
  assert.equal(new Playheads('other.goref').forItem({ ...remote, src: 'https://example.org/b' }).position, 0)
  assert.doesNotMatch(JSON.stringify([...data]), /private|test.goref|film.mp4/)
})
test('document reading positions are local, independent and never change the saved page', () => {
  mockStorage()
  const pdf = Object.freeze({ id: 'book', added: 20, kind: 'pdf', page: 2, pages: 5 })
  const note = { id: 'note', added: 21, kind: 'markdown' }
  const heads = new Playheads()
  heads.forItem(pdf).update(4)
  heads.forItem(note).update(37.5)
  heads.savedAs('books.goref', [pdf, note])
  const reopened = new Playheads('books.goref')
  assert.equal(reopened.pdfView(pdf).page, 4)
  assert.equal(reopened.forItem(note).position, 37.5)
  assert.equal(reopened.pdfView({ ...pdf, id: 'second' }).page, 2)
  assert.equal(new Playheads('other.goref').pdfView(pdf), pdf)
  for (const n of [0, 1.5, 6]) {
    reopened.forItem(pdf).update(n)
    assert.equal(reopened.pdfView(pdf), pdf)
  }
  assert.equal(pdf.page, 2)
})
test('playhead trims, final frames, damaged records and bounded local history', () => {
  const data = mockStorage()
  for (const value of [0, 1.7, 5.99, 6, 100, NaN]) assert.equal(resumeAt(value, 10, 2, 6), 2)
  assert.equal(resumeAt(3.81, 10, 2, 6), 3.81)
  assert.equal(resumeAt(0.01, 0.03), 0.01)
  assert.equal(resumeAt(9.99, 10), 0)
  const project = new Playheads('a.goref')
  const clip = { id: 'sample', kind: 'audio', added: 1 }
  project.forItem(clip).update(2, true)
  data.set([...data.keys()][0], 'bad:NaN')
  assert.equal(new Playheads('a.goref').forItem(clip).position, 0)
  data.set('goref-tools', 'preserve')
  for (let i = 0; i < 2050; i++) data.set('goref-playhead:' + i, i + 1 + ':1')
  prunePlayheads()
  assert.equal(data.size, 2049)
  assert.ok(data.has('goref-tools') && data.has('goref-playhead:2049'))
})
