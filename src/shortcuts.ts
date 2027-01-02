// Only differences from these defaults are stored. An empty string explicitly
// unbinds a command, including any secondary keys it had by default.
export const defaultKeys = {
  select: 'V',
  pan: 'H',
  pen: 'P',
  text: 'T',
  sticky: '',
  erase: 'E',
  eyedropper: 'I',
  rectangle: 'R',
  line: 'L',
  arrow: 'A',
  smaller: '[',
  larger: ']',
  snap: '',
  box: 'B',
  import: 'Ctrl+I',
  link: 'Ctrl+K',
  palette: '',
  markdown: '',
  mindmap: '',
  undo: 'Ctrl+Z',
  redo: 'Ctrl+Y',
  selectAll: 'Ctrl+A',
  copyImage: 'Ctrl+Shift+C',
  duplicate: 'Ctrl+D',
  group: 'Ctrl+G',
  rename: 'F2',
  remove: 'Delete',
  grayscale: 'G',
  capture: 'Ctrl+Shift+B',
  lock: 'Ctrl+R',
  focus: 'F',
  fitAll: '0',
  actual: 'Ctrl+0',
  zoomIn: 'Ctrl+=',
  zoomOut: 'Ctrl+-',
  focusMode: 'Tab',
  library: 'Ctrl+L',
  settings: 'Ctrl+,',
  help: 'F1',
  open: 'Ctrl+O',
  save: 'Ctrl+S',
  saveAs: 'Ctrl+Shift+S',
  newProject: 'Ctrl+N',
  newTab: 'Ctrl+T',
  closeTab: 'Ctrl+W',
  reopen: 'Ctrl+Shift+T',
}
export type Action = keyof typeof defaultKeys
export type Shortcuts = Partial<Record<Action, string>>
export const actions = Object.keys(defaultKeys) as Action[]
const alternatives: Shortcuts = {
  redo: 'Ctrl+Shift+Z',
  remove: 'Backspace',
  focusMode: 'F11',
  zoomIn: 'Ctrl+Shift+=',
}

const reserved = new Set([
  'Ctrl+C',
  'Ctrl+V',
  'Ctrl+X',
  'Ctrl+Shift+N',
  'Ctrl+Shift+M',
  'Ctrl+Tab',
  'Ctrl+Shift+Tab',
  'Alt+F',
  'Alt+I',
  'Alt+E',
  'Alt+S',
  'Alt+A',
  'Alt+V',
  'Alt+F4',
  'Alt+Tab',
  'Shift+F10',
  'Ctrl+F5',
  'F5',
  'Ctrl+Shift+R',
])
export function assignable(key: string) {
  if (reserved.has(key) || /^Ctrl\+(Shift\+)?[1-9]$/.test(key)) return false
  return (
    /^(Ctrl\+)?(Alt\+)?(Shift\+)?([A-Z0-9,./;'\x60=\\[\]\-]|Delete|Backspace|F[1-9]|F1[0-2])$/.test(key) ||
    key === 'Tab'
  )
}

const shifted: Record<string, string> = {
  BracketLeft: '[',
  BracketRight: ']',
  Equal: '=',
  Minus: '-',
  Backslash: '\\',
  Comma: ',',
  Period: '.',
  Slash: '/',
  Semicolon: ';',
  Quote: "'",
  Backquote: '\x60',
}
export function shortcutKey(e: KeyboardEvent) {
  if (e.isComposing || e.keyCode === 229 || e.getModifierState?.('AltGraph')) return ''
  let key = e.key
  if (e.shiftKey && shifted[e.code]) key = shifted[e.code]
  else if (e.shiftKey && /^Digit\d$/.test(e.code)) key = e.code.slice(-1)
  else if (key.length === 1) key = key.toUpperCase()
  return [e.ctrlKey || e.metaKey ? 'Ctrl' : '', e.altKey ? 'Alt' : '', e.shiftKey ? 'Shift' : '', key]
    .filter(Boolean)
    .join('+')
}

export function binding(prefs: Shortcuts, action: Action) {
  return prefs[action] ?? defaultKeys[action]
}
export function keysFor(prefs: Shortcuts, action: Action) {
  return [binding(prefs, action), prefs[action] === undefined ? alternatives[action] : ''].filter(
    Boolean,
  ) as string[]
}
export function assigned(prefs: Shortcuts, key: string) {
  if (!key) return
  return actions.find(
    (action) =>
      binding(prefs, action) === key || (prefs[action] === undefined && alternatives[action] === key),
  )
}
export function actionFor(prefs: Shortcuts, e: KeyboardEvent) {
  return assigned(prefs, shortcutKey(e))
}

export function readShortcuts(raw: unknown): Shortcuts {
  if (!raw || typeof raw !== 'object') return {}
  const keys: Shortcuts = {}
  for (const action of actions) {
    const value = (raw as Shortcuts)[action]
    if (typeof value === 'string' && value !== defaultKeys[action] && (!value || assignable(value)))
      keys[action] = value
  }
  // Let defaults win over malformed or stale overrides. Resolve again when
  // dropping a conflicting override restores another default.
  const used = new Set<string>()
  for (const action of actions)
    if (keys[action] === undefined) {
      for (const key of keysFor(keys, action)) used.add(key)
    }
  for (const action of actions) {
    const key = keys[action]
    if (!key) continue
    if (used.has(key)) {
      delete keys[action]
      return readShortcuts(keys)
    }
    used.add(key)
  }
  return keys
}

export function keyTitle(prefs: Shortcuts, action: Action, title: string) {
  if (prefs[action] === undefined) return title
  return [title.split('  ')[0], prefs[action]].filter(Boolean).join('  ')
}
