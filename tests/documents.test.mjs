import test from 'node:test'
import assert from 'node:assert/strict'
import { appPrefs } from '../src/preferences.ts'
import { originalPins, pins, presets, readPins } from '../src/toolbar.ts'
import { kindOf, resizable } from '../src/model.ts'
import { detectMarkdown } from '../src/markdown.ts'
import { clipboardMarkdown, pastedNote } from '../src/paste.ts'
import {
  canAttach,
  moveBranch,
  pageWheel,
  layoutTopics,
  updateMindMap,
  initialMapSize,
  restoreMapBounds,
  maxDepth,
  removeBranch,
  toggleFormat,
  validDocument,
  resizeNote,
  validTopics,
} from '../src/documents.ts'

test('favorite tools migrate, deduplicate, and stay independent of snapping', () => {
  assert.deepEqual(appPrefs({}).toolbar, originalPins)
  assert.equal(pins.length, 15)
  const legacy = originalPins.filter((key) => key !== 'eyedropper')
  assert.deepEqual(appPrefs({ toolbar: legacy }).toolbar, originalPins)
  assert.deepEqual(appPrefs({ toolbar: legacy, colorFormats: [] }).toolbar, legacy)
  assert.deepEqual(readPins(['pen', 'unknown', 'text', 'pen', 'pan']), ['pen', 'text'])
  assert.deepEqual(appPrefs({ toolbar: [] }).toolbar, ['sticky'])
  assert.deepEqual(appPrefs({ toolbar: [], hasStickyToolPrefs: true }).toolbar, [])
  assert.equal(appPrefs({ toolbar: [], snapObjects: true }).snapObjects, true)
  assert.deepEqual(appPrefs({ toolbar: ['markdown'] }).toolbar, ['sticky', 'markdown'])
})
test('both activities include notes among the common tools and combine in toolbar order', () => {
  const common = ['pen', 'text', 'sticky', 'erase', 'box', 'snap']
  assert.deepEqual(readPins(presets.art.filter((key) => presets.writing.includes(key))), common)
  assert.ok(common.every((key) => originalPins.includes(key)))
  assert.deepEqual(readPins([...presets.writing, ...presets.art]), pins)
})
test('documents are resizable and local file types are distinct from web links', () => {
  assert.equal(kindOf('essay.MARKDOWN'), 'markdown')
  assert.equal(kindOf('筆記.Md'), 'markdown')
  assert.equal(kindOf('lecture.PDF'), 'pdf')
  assert.equal(kindOf('https://example.org/lecture.pdf'), 'link')
  for (const kind of ['pdf', 'markdown', 'mindmap']) assert.ok(resizable({ kind }))
  const pdf = { kind: 'pdf', asset: { name: 'Book.pdf' }, pages: 20, page: 2 }
  assert.equal(validDocument(pdf), true)
  for (const page of [0, -1, 4.5, 21, Infinity]) assert.equal(validDocument({ ...pdf, page }), false)
  assert.equal(validDocument({ kind: 'markdown', text: 'test' }), true)
  assert.equal(validDocument({ kind: 'markdown', text: 'test', asset: pdf.asset }), false)
})
test('clipboard detects Markdown source without treating everyday text and URLs as notes', async () => {
  for (const source of [
    '# 企劃',
    '海岸\n===',
    '- [x] sketch',
    '1. 草稿\n2. 上色',
    '> 引用',
    '~~~ts\nconst a = 1\n~~~',
    '| name | value |\n|---|---|\n| a | b |',
    '段落中的 **粗體** 和 *斜體*',
    '~~刪除~~',
    '用 `Ctrl+V` 貼上',
    '[範例](https://example.org)',
    '![封面](cover.png)',
  ])
    assert.ok(detectMarkdown(source), source)
  for (const source of [
    '一般段落\n\n第二段',
    'a_b_c.png',
    '2*3*4',
    '#94EFD1',
    '12:00 ~ 13:00',
    '    縮排',
    '一封信 user@example.org',
    'https://example.org/foo_bar#link',
    '<b>plain HTML</b>',
    '\\*\\*literal\\*\\*',
  ]) {
    assert.equal(detectMarkdown(source), undefined, source)
    assert.equal(await pastedNote(source, false), undefined, source)
  }
})
test('explicit clipboard Markdown takes priority and respects the UTF-8 import limit', async () => {
  for (const type of ['text/markdown', 'text/x-markdown', 'web text/markdown', 'text/markdown;charset=utf-8']) {
    const data = { types: ['text/plain', type], getData: (key) => key === type ? '筆記' : 'fallback' }
    assert.equal(clipboardMarkdown(data), '筆記')
  }
  assert.equal(clipboardMarkdown({ types: ['text/markdown'], getData: () => '  ' }), undefined)
  await assert.rejects(pastedNote('字'.repeat(700000), true), /2 MB/)
})
test('Markdown formatting preserves the selected Unicode text and toggles', () => {
  const text = 'A\n窗光\n🎨'
  const b = toggleFormat(text, 2, 4, '**')
  assert.equal(b.text, 'A\n**窗光**\n🎨')
  assert.deepEqual(toggleFormat(b.text, b.start, b.end, '**'), { text, start: 2, end: 4 })
  const lines = toggleFormat(text, 3, 7, '- ', true)
  assert.equal(lines.text, 'A\n- 窗光\n- 🎨')
  assert.equal(toggleFormat(lines.text, lines.start, lines.end, '- ', true).text, text)
})
test('mind maps refuse cycles, deep trees and invalid references; folding preserves hidden nodes', () => {
  const nodes = [-1, 0, 0, 1, 2].map((parent, i) => ({ label: String(i), parent }))
  assert.ok(validTopics(nodes))
  assert.ok(!validTopics([]))
  for (const parent of [1, -1, 2, 0.1]) assert.ok(!validTopics([nodes[0], { ...nodes[1], parent }]))
  assert.ok(!validTopics(Array.from({ length: maxDepth + 2 }, (_, i) => ({ label: '', parent: i - 1 }))))
  const next = removeBranch(nodes, 1)
  assert.deepEqual(
    next.map((n) => n.parent),
    [-1, 0, 1],
  )
  assert.equal(next[2].label, '4')
  assert.equal(layoutTopics(nodes).points.length, 5)
  nodes[1].folded = true
  assert.equal(layoutTopics(nodes).points.length, 4)
  assert.equal(nodes.length, 5)
})

test('direct topic reparenting moves descendants intact and preserves the source for undo', () => {
  const nodes = [-1, 0, 0, 1, 2, 3, 0].map((parent, i) => ({ label: String(i), parent, folded: i === 4 }))
  for (const target of [0, 1, 3, 5, 8, -1]) assert.equal(canAttach(nodes, 1, target), false)
  assert.equal(moveBranch(nodes, 0, 4), undefined)
  const { topics, current } = moveBranch(nodes, 1, 4)
  assert.ok(validTopics(topics))
  assert.equal(topics[current].label, '1')
  assert.equal(topics[topics[current].parent].label, '4')
  assert.equal(topics[topics[current].parent].folded, false)
  assert.equal(topics[topics.at(-1).parent].label, '3')
  assert.equal(nodes[4].folded, true)
  assert.equal(nodes[1].parent, 0)
  assert.deepEqual(
    topics.filter((n) => n.parent === 0).map((n) => n.label),
    ['2', '6'],
  )
})

test('Box double-click expands below for missing or invalid preferences', () => {
  for (const mode of ['page', 'tab', 'expand']) assert.equal(appPrefs({ boxOpen: mode }).boxOpen, mode)
  for (const mode of [null, false, 'unknown', undefined])
    assert.equal(appPrefs({ boxOpen: mode }).boxOpen, 'expand')
})

test('map grows around its stationary root and preserves manual scale through folds and reload', () => {
  const topics = [-1, 0, 0, 1, 3, 3, 3].map((parent, i) => ({ parent, label: String(i) }))
  const a = {
    kind: 'mindmap',
    x: 55,
    y: 75,
    w: initialMapSize.w * 3,
    h: initialMapSize.h * 3,
    topics: topics.slice(0, 2),
  }
  const next = updateMindMap(a, topics)
  assert.ok(next.w > a.w && next.h > a.h)
  const root = (a) => {
    const layout = layoutTopics(a.topics)
    return a.y + (layout.points[0].y * a.w) / layout.width
  }
  assert.ok(Math.abs(root(a) - root(next)) < 1e-7)
  const folded = updateMindMap(
    next,
    topics.map((t, i) => (i === 0 ? { ...t, folded: true } : t)),
  )
  assert.ok(Math.abs(folded.h - a.h) < 1e-7)
  assert.ok(Math.abs(root(a) - root(folded)) < 1e-7)
  assert.equal(restoreMapBounds(folded), folded)
  assert.equal(restoreMapBounds(next), next)
  const legacy = restoreMapBounds({ ...a, w: 400, h: 200 })
  assert.equal(legacy.x, a.x + 12)
  assert.equal(legacy.y + legacy.h / 2, a.y + 100)
  assert.equal(restoreMapBounds(legacy), legacy)
})

test('Alt reshapes either note type without scaling the font or moving the opposite edge', () => {
  for (const noteWidth of [undefined, 720]) {
    const a = { kind: 'markdown', text: 'hi', x: 25, y: 15, w: (noteWidth ?? 420) / 2, h: 214, noteWidth }
    const next = resizeNote(a, 'nw', -70, 32)
    assert.equal(next.w, a.w + 70)
    assert.equal(next.h, a.h - 32)
    assert.equal(next.x + next.w, a.x + a.w)
    assert.equal(next.y + next.h, a.y + a.h)
    assert.equal(next.w / next.noteWidth, 0.5)
    assert.equal(resizeNote(a, 'e', -500, 99).w, 80)
    assert.equal(resizeNote(a, 's', -500, 99).w, a.w)
    assert.equal(validDocument(next), true)
    assert.equal(validDocument({ ...a, noteWidth: Infinity }), false)
  }
})

test('PDF wheel steps are immediate while one touchpad swipe turns just one page', () => {
  const turn = pageWheel()
  let timeStamp = 0
  const scroll = (deltaY, deltaMode = 0) => turn({ deltaY, deltaMode, timeStamp: (timeStamp += 12) })
  assert.deepEqual([scroll(100), scroll(100), scroll(-120), scroll(-3, 1)], [1, 1, -1, -1])
  assert.deepEqual(
    [4, 9, 18, 36, 85, 24, 7, 1].map((d) => scroll(d)),
    [0, 0, 1, 0, 0, 0, 0, 0],
  )
  timeStamp += 200
  assert.equal(scroll(32), 1)
  assert.equal(scroll(-42), -1)
})
