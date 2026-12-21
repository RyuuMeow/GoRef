import test from 'node:test'
import assert from 'node:assert/strict'
import { appPrefs } from '../src/preferences.ts'
import { originalPins, pins, presets, readPins } from '../src/toolbar.ts'
import { kindOf, resizable } from '../src/model.ts'
import {
  layoutTopics,
  maxDepth,
  removeBranch,
  toggleFormat,
  validDocument,
  validTopics,
} from '../src/documents.ts'

test('favorite tools migrate, deduplicate, and stay independent of snapping', () => {
  assert.deepEqual(appPrefs({}).toolbar, originalPins)
  assert.equal(pins.length, 13)
  assert.deepEqual(readPins(['pen', 'unknown', 'text', 'pen', 'pan']), ['pen', 'text'])
  assert.deepEqual(appPrefs({ toolbar: [] }).toolbar, [])
  assert.equal(appPrefs({ toolbar: [], snapObjects: true }).snapObjects, true)
  assert.deepEqual(readPins([...presets[2], ...presets[3]]), [
    'pen',
    'text',
    'erase',
    'box',
    'import',
    'link',
    'markdown',
    'mindmap',
  ])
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
