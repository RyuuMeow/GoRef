import assert from 'node:assert/strict'
import test from 'node:test'
import { appPrefs } from '../src/preferences.ts'
import {
  actionFor,
  actions,
  assigned,
  assignable,
  keysFor,
  readShortcuts,
  keyTitle,
} from '../src/shortcuts.ts'

test('default shortcuts have unique owners and keep secondary keys until changed', () => {
  for (const action of actions)
    for (const key of keysFor({}, action)) {
      assert.equal(assignable(key), true, key)
      assert.equal(assigned({}, key), action, key)
    }
  assert.equal(assigned({}, 'Backspace'), 'remove')
  assert.equal(assigned({ remove: '' }, 'Backspace'), undefined)
  assert.equal(assigned({ redo: 'Q' }, 'Ctrl+Shift+Z'), undefined)
  assert.equal(assigned({ pen: 'Q' }, 'P'), undefined)
  assert.equal(keyTitle({ pen: 'Q' }, 'pen', 'Pen  P'), 'Pen  Q')
  assert.equal(keyTitle({ pen: '' }, 'pen', 'Pen  P'), 'Pen')
})
test('shortcut preferences allow swaps and reject unknown, duplicate and reserved keys', () => {
  const swaps = { pen: 'T', text: 'P', zoomIn: '', snap: 'Ctrl+Shift+=' }
  assert.deepEqual(appPrefs({ shortcuts: swaps }).shortcuts, swaps)
  assert.deepEqual(
    readShortcuts({
      fake: 'Q',
      select: 'P',
      pen: 'T',
      pan: 'Ctrl+C',
      text: 3,
      undo: 'Space',
      redo: 'Ctrl+Shift+M',
    }),
    {},
  )
  assert.deepEqual(readShortcuts({ eyedropper: 'Q', pen: 'Q' }), { pen: 'Q' })
  assert.equal(actionFor({}, { key: 'p', isComposing: true }), undefined)
  assert.equal(actionFor({}, { key: 's', metaKey: true }), 'save')
  assert.equal(actionFor({}, { key: 'p', keyCode: 229 }), undefined)
  assert.equal(actionFor({ larger: 'Shift+]' }, { key: '}', code: 'BracketRight', shiftKey: true }), 'larger')
  for (const key of [
    'Alt+F',
    'Shift+F10',
    'Ctrl+V',
    'Ctrl+1',
    'Ctrl+Tab',
    'Escape',
    'ArrowDown',
    'Enter',
    'Control',
    'Ctrl+',
    'F5',
  ])
    assert.ok(!assignable(key), key)
})
