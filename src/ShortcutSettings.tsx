import { useState } from 'react'
import { RotateCcw, Search, X } from 'lucide-react'
import { tr } from './i18n'
import { toolNames } from './ToolSetup'
import {
  assignable,
  assigned,
  binding,
  defaultKeys,
  keysFor,
  shortcutKey,
  type Action,
  type Shortcuts,
} from './shortcuts'

export function ShortcutSettings({ value, change }: { value: Shortcuts; change: (keys: Shortcuts) => void }) {
  const [query, search] = useState('')
  const [listening, listen] = useState<Action>()
  const [problem, report] = useState<{ action: Action; text: string }>()
  const names: Record<Action, string> = {
    ...toolNames(),
    select: tr('Select'),
    pan: tr('Pan  H').split('  ')[0],
    smaller: tr('Decrease tool size'),
    larger: tr('Increase tool size'),
    undo: tr('Undo'),
    redo: tr('Redo'),
    selectAll: tr('Select all'),
    copyImage: tr('Copy merged image'),
    duplicate: tr('Duplicate'),
    group: tr('Group or ungroup'),
    rename: tr('Rename'),
    remove: tr('Delete'),
    grayscale: tr('Grayscale preview'),
    capture: tr('Capture as image'),
    lock: tr('Lock editing'),
    focus: tr('Fit selection'),
    fitAll: tr('Fit all'),
    actual: tr('Actual size'),
    zoomIn: tr('Zoom in'),
    zoomOut: tr('Zoom out'),
    focusMode: tr('Focus mode'),
    library: tr('Asset library'),
    settings: tr('Settings…'),
    help: tr('Controls guide'),
    open: tr('Open project…'),
    save: tr('Save'),
    saveAs: tr('Save as…'),
    newProject: tr('New blank project'),
    newTab: tr('New tab'),
    closeTab: tr('Close tab'),
    reopen: tr('Reopen closed tab'),
  }
  const groups: [string, Action[]][] = [
    [
      tr('Canvas and tools'),
      [
        'select',
        'pan',
        'pen',
        'smaller',
        'larger',
        'text',
        'sticky',
        'erase',
        'eyedropper',
        'rectangle',
        'line',
        'arrow',
        'snap',
      ],
    ],
    [tr('Insert'), ['box', 'import', 'link', 'palette', 'markdown', 'mindmap']],
    [
      tr('Edit'),
      [
        'undo',
        'redo',
        'selectAll',
        'copyImage',
        'duplicate',
        'group',
        'rename',
        'remove',
        'grayscale',
        'capture',
        'lock',
      ],
    ],
    [
      tr('View'),
      ['focus', 'fitAll', 'actual', 'zoomIn', 'zoomOut', 'focusMode', 'library', 'settings', 'help'],
    ],
    [tr('File'), ['open', 'save', 'saveAs', 'newProject', 'newTab', 'closeTab', 'reopen']],
  ]
  function set(action: Action, key: string) {
    const next = { ...value, [action]: key }
    if (key === defaultKeys[action]) delete next[action]
    for (const candidate of keysFor(next, action)) {
      const owner = assigned(value, candidate)
      if (owner && owner !== action) {
        report({
          action,
          text: tr('{key} is assigned to {command}')
            .replace('{key}', candidate)
            .replace('{command}', names[owner]),
        })
        return
      }
    }
    report(undefined)
    listen(undefined)
    change(next)
  }
  const term = query.trim().toLowerCase()
  const results = groups
    .map(([name, group]) => ({
      name,
      rows: group.filter((a) =>
        [name, names[a], ...keysFor(value, a)].some((s) => s.toLowerCase().includes(term)),
      ),
    }))
    .filter((g) => g.rows.length)
  return (
    <>
      <label className="shortcutSearch">
        <Search />
        <input
          type="search"
          placeholder={tr('Search commands or keys')}
          aria-label={tr('Search commands or keys')}
          value={query}
          onChange={(e) => {
            search(e.target.value)
            report(undefined)
          }}
        />
      </label>
      {!results.length && <p>{tr('No matching commands')}</p>}
      {results.map(({ name, rows }) => (
        <section className="shortcutList" key={name}>
          <h4>{name}</h4>
          {rows.map((action) => {
            const current = binding(value, action)
            const active = listening === action
            const error = problem?.action === action ? problem.text : ''
            return (
              <div key={action} className="shortcutRow">
                <span>{names[action]}</span>
                <button
                  type="button"
                  className="shortcutKey"
                  aria-label={names[action]}
                  aria-pressed={active}
                  aria-description={active ? tr('Press keys · Esc to cancel') : current || tr('Unassigned')}
                  onClick={(e) => {
                    e.currentTarget.focus()
                    report(undefined)
                    listen(active ? undefined : action)
                  }}
                  onBlur={() => {
                    listen(undefined)
                    report(undefined)
                  }}
                  onKeyDown={(e) => {
                    if (!active) return
                    e.preventDefault()
                    e.stopPropagation()
                    if (e.key === 'Escape') {
                      listen(undefined)
                      report(undefined)
                      return
                    }
                    if (
                      e.repeat ||
                      e.nativeEvent.isComposing ||
                      ['Control', 'Meta', 'Alt', 'Shift', 'AltGraph'].includes(e.key)
                    )
                      return
                    const key = shortcutKey(e.nativeEvent)
                    if (!assignable(key))
                      report({ action, text: tr('This key is reserved. Try another combination.') })
                    else set(action, key)
                  }}
                >
                  {active ? (
                    tr('Press keys · Esc to cancel')
                  ) : current ? (
                    keysFor(value, action).map((key) => <kbd key={key}>{key}</kbd>)
                  ) : (
                    <span>{tr('Unassigned')}</span>
                  )}
                </button>
                <button
                  type="button"
                  title={tr('Clear shortcut')}
                  aria-label={tr('Clear shortcut') + ' · ' + names[action]}
                  disabled={!current}
                  onClick={() => set(action, '')}
                >
                  <X />
                </button>
                <button
                  type="button"
                  title={tr('Reset shortcut')}
                  aria-label={tr('Reset shortcut') + ' · ' + names[action]}
                  disabled={value[action] === undefined}
                  onClick={() => set(action, defaultKeys[action])}
                >
                  <RotateCcw />
                </button>
                {error && <small role="alert">{error}</small>}
              </div>
            )
          })}
        </section>
      ))}
    </>
  )
}
