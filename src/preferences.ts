import { readShortcuts, type Shortcuts } from './shortcuts.ts'
import { originalPins, readPins, type Pin } from './toolbar.ts'
import { tr, localized, setLanguage, parseLanguage, type LanguagePreference } from './i18n.ts'
import { clamp, type CanvasPrefs, type Item, type Mode } from './model.ts'
import { studioDefault } from './orbit.ts'
import { colorFormats, type ColorFormat } from './paint.ts'
export const accents = localized(() => ({
  mint: ['#89ebc7', '#007758', tr('Mint green')],
  blue: ['#8ec5ff', '#005bba', tr('Lake blue')],
  violet: ['#bba2ff', '#6840b7', tr('Violet')],
  orange: ['#ffb380', '#aa4800', tr('Warm orange')],
  mono: ['#ffffff', '#000000', tr('Black and white')],
}))
export type BoxOpenMode = 'page' | 'tab' | 'expand'
export type AppPrefs = {
  boxOpen: BoxOpenMode
  hasStickyToolPrefs: boolean
  toolbar: Pin[]
  toolbarSide: 'left' | 'right'
  autoHideToolbar: boolean
  showCanvasControls: boolean
  tabs: boolean
  hideSingleTab: boolean
  restoreTabs: boolean
  pauseTabs: boolean
  language: LanguagePreference
  autoUpdate: boolean
  autoHideTitlebar: boolean
  theme: 'system' | 'dark' | 'light'
  accent: keyof typeof accents
  blank: boolean
  wheel: number
  paletteSize: number
  shortcuts: Shortcuts
  colorFormats: ColorFormat[]
  stabilization: number
  snapObjects: boolean
  snapGrid: boolean
  editLocked: boolean
  panWhenLocked: boolean
  locateOnClick: boolean
  importAxis: 'auto' | 'long' | 'width' | 'height'
  importSize: number
  previewWidth: import('./orbit.ts').PreviewWidth
  loopVideo: boolean
  gifHover: boolean
  videoClick: boolean
  copyEdge: 0 | 1024 | 1536 | 2048
  copyTransparent: boolean
  continuousTools: boolean
  enterNewline: boolean
  scalePlacement: boolean
  quick: boolean
}
export type Settings = AppPrefs &
  CanvasPrefs & { mode: Mode; name: string; project: string; count: number; tabsBlocked?: boolean }
export type Update = Partial<CanvasPrefs & AppPrefs & { mode: Mode }>
export const appDefault: AppPrefs = {
  hasStickyToolPrefs: true,
  toolbar: originalPins,
  toolbarSide: 'left',
  autoHideToolbar: false,
  showCanvasControls: true,
  tabs: true,
  hideSingleTab: false,
  restoreTabs: true,
  pauseTabs: true,
  theme: 'light',
  language: 'system',
  autoUpdate: true,
  autoHideTitlebar: false,
  accent: 'blue',
  blank: false,
  wheel: 100,
  paletteSize: 6,
  shortcuts: {},
  colorFormats: ['HSV'],
  stabilization: 100,
  snapObjects: false,
  snapGrid: false,
  editLocked: false,
  panWhenLocked: true,
  boxOpen: 'expand',
  locateOnClick: true,
  importAxis: 'auto',
  importSize: 420,
  previewWidth: 1024,
  loopVideo: false,
  gifHover: false,
  videoClick: true,
  copyEdge: 0,
  copyTransparent: true,
  continuousTools: true,
  enterNewline: true,
  scalePlacement: true,
  quick: true,
}
export const canvasDefault: CanvasPrefs = {
  ...studioDefault,
  modelBackground: 'transparent',
  bakeWidth: 2048,
  grid: 'dots',
  pitch: 24,
  contrast: 16,
  gap: 16,
  cols: 0,
}
const number = (n: unknown, d: number, lo: number, hi: number) =>
  typeof n === 'number' && Number.isFinite(n) ? clamp(Math.round(n), lo, hi) : d
export function canvasPrefs(value?: Partial<CanvasPrefs>): CanvasPrefs {
  const v = value ?? {}
  return {
    grid: v.grid && ['none', 'dots', 'lines', 'cross'].includes(v.grid) ? v.grid : 'dots',
    pitch: number(v.pitch, 24, 12, 56),
    contrast: number(v.contrast, 16, 4, 55),
    gap: number(v.gap, 16, 0, 999),
    cols: number(v.cols, 0, 0, 50),
    modelBackground:
      typeof v.modelBackground === 'string' && /^#[\da-f]{6}$/i.test(v.modelBackground)
        ? v.modelBackground.toLowerCase()
        : canvasDefault.modelBackground,
    ambientColor:
      typeof v.ambientColor === 'string' && /^#[\da-f]{6}$/i.test(v.ambientColor)
        ? v.ambientColor.toLowerCase()
        : studioDefault.ambientColor,
    keyColor:
      typeof v.keyColor === 'string' && /^#[\da-f]{6}$/i.test(v.keyColor)
        ? v.keyColor.toLowerCase()
        : studioDefault.keyColor,
    keyStrength: number(v.keyStrength, studioDefault.keyStrength, 0, 250),
    ambient: number(v.ambient, studioDefault.ambient, 0, 100),
    shadows: v.shadows !== false,
    bakeWidth: v.bakeWidth === 1024 || v.bakeWidth === 4096 ? v.bakeWidth : 2048,
  }
}
export function appPrefs(v: Partial<AppPrefs>): AppPrefs {
  const formats = v.colorFormats
  // Offer the new note tool once, including on customized toolbars. Keep
  // subsequent choices to hide it and all other custom pins intact.
  const saved = readPins(v.toolbar)
  const toolbar = v.hasStickyToolPrefs ? saved : readPins([...saved, 'sticky'])
  const oldDefault =
    toolbar.every((k) => originalPins.includes(k)) &&
    originalPins.every((k) => toolbar.includes(k) || (k === 'eyedropper' && formats === undefined))
  return {
    hasStickyToolPrefs: true,
    toolbar: oldDefault ? originalPins : toolbar,
    toolbarSide: v.toolbarSide === 'right' ? 'right' : appDefault.toolbarSide,
    autoHideToolbar: v.autoHideToolbar === true,
    showCanvasControls: v.showCanvasControls !== false,
    tabs: typeof v.tabs === 'boolean' ? v.tabs : appDefault.tabs,
    hideSingleTab: v.hideSingleTab === true,
    restoreTabs: v.restoreTabs !== false,
    pauseTabs: v.pauseTabs !== false,
    language: parseLanguage(v.language),
    autoUpdate: typeof v.autoUpdate === 'boolean' ? v.autoUpdate : appDefault.autoUpdate,
    autoHideTitlebar: v.autoHideTitlebar === true,
    theme: v.theme === 'dark' || v.theme === 'system' ? v.theme : appDefault.theme,
    accent: v.accent && Object.hasOwn(accents, v.accent) ? v.accent : appDefault.accent,
    blank: v.blank === true,
    wheel: number(v.wheel, 100, 50, 200),
    paletteSize: number(v.paletteSize, appDefault.paletteSize, 1, 64),
    shortcuts: readShortcuts(v.shortcuts),
    colorFormats: Array.isArray(formats)
      ? colorFormats.filter((key) => formats.includes(key))
      : appDefault.colorFormats,
    stabilization: number(v.stabilization, appDefault.stabilization, 0, 100),
    snapObjects: v.snapObjects === true,
    snapGrid: v.snapGrid === true,
    editLocked: v.editLocked === true,
    panWhenLocked: typeof v.panWhenLocked === 'boolean' ? v.panWhenLocked : appDefault.panWhenLocked,
    boxOpen:
      v.boxOpen === 'page' || v.boxOpen === 'tab' || v.boxOpen === 'expand' ? v.boxOpen : appDefault.boxOpen,
    locateOnClick: v.locateOnClick !== false,
    importAxis:
      v.importAxis === 'width' || v.importAxis === 'height' || v.importAxis === 'long'
        ? v.importAxis
        : appDefault.importAxis,
    importSize: number(v.importSize, appDefault.importSize, 32, 8192),
    previewWidth: v.previewWidth === 768 || v.previewWidth === 1600 ? v.previewWidth : 1024,
    loopVideo: v.loopVideo === true,
    gifHover: v.gifHover === true,
    videoClick: v.videoClick !== false,
    copyEdge: v.copyEdge === 1024 || v.copyEdge === 1536 || v.copyEdge === 2048 ? v.copyEdge : 0,
    copyTransparent: v.copyTransparent !== false,
    continuousTools: v.continuousTools !== false,
    enterNewline: v.enterNewline !== false,
    scalePlacement: v.scalePlacement !== false,
    quick: v.quick !== false,
  }
}
// Apply once, after probing and before layout. The original file and pixel
// dimensions stay untouched. Internal paste, relink and baking retain their size.
export function sizeOnImport(
  a: Item,
  { importAxis, importSize }: Pick<AppPrefs, 'importAxis' | 'importSize'>,
) {
  if (importAxis === 'auto' || !['image', 'video', 'model', 'audio', 'pdf', 'file'].includes(a.kind)) return a
  const axis = importAxis === 'width' ? a.w : importAxis === 'height' ? a.h : Math.max(a.w, a.h)
  if (!(axis > 0)) return a
  const scale = importSize / axis
  return { ...a, w: a.w * scale, h: a.h * scale }
}
export function readApp(): AppPrefs {
  try {
    const value = JSON.parse(localStorage.getItem('goref-preferences') || '{}')
    return appPrefs({ blank: localStorage.getItem('blank') === 'true', ...value })
  } catch {
    return appDefault
  }
}
const light = () => window.matchMedia('(prefers-color-scheme: light)')
export function theme(v: AppPrefs) {
  setLanguage(v.language)
  const isLight = v.theme === 'system' ? light().matches : v.theme === 'light'
  const root = document.documentElement
  root.dataset.theme = isLight ? 'light' : 'dark'
  const bar = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
  if (bar) bar.content = isLight ? '#f4f5f7' : '#1e1f22'
  if (v.accent === 'mono') root.style.setProperty('--ink', isLight ? '#fff' : '#000')
  else root.style.removeProperty('--ink')
  root.style.setProperty('--mint', accents[v.accent][isLight ? 1 : 0])
}
export function trackTheme() {
  const load = () => theme(readApp())
  const m = light()
  m.addEventListener('change', load)
  window.addEventListener('storage', (e) => {
    if (e.key === 'goref-preferences') load()
  })
  load()
}
export function menuColors() {
  return {
    light: document.documentElement.dataset.theme === 'light',
    accent: parseInt(document.documentElement.style.getPropertyValue('--mint').slice(1), 16),
  }
}
export const gridStep = (pitch: number, z: number) => pitch * 2 ** -Math.floor(Math.log2(z))
export function gridStyle(v: CanvasPrefs, z = 1, x = 0, y = 0) {
  const unit = gridStep(v.pitch, z) * z
  const line = 'color-mix(in srgb,var(--text) ' + v.contrast + '%,transparent)'
  const stroke = (a: string) => 'linear-gradient(' + a + ',' + line + ' 1px,transparent 1px)'
  const size = unit + 'px ' + unit + 'px'
  const offset = v.grid === 'lines' ? 0 : unit / 2
  const pos = x - offset + 'px ' + (y - offset) + 'px'
  if (v.grid === 'cross') {
    const mark =
      '<svg xmlns="http://www.w3.org/2000/svg" width="' +
      unit +
      '" height="' +
      unit +
      '"><path stroke="' +
      (document.documentElement.dataset.theme === 'light' ? '#222630' : '#eceef1') +
      '" stroke-opacity="' +
      v.contrast / 100 +
      '" transform="translate(' +
      (Math.floor(unit / 2) - 3) +
      ' ' +
      (Math.floor(unit / 2) - 3) +
      ')" d="M0 3.5h7M3.5 0v7"/></svg>'
    return {
      backgroundImage: 'url("data:image/svg+xml,' + encodeURIComponent(mark) + '")',
      backgroundPosition: pos,
      backgroundSize: size,
    }
  }
  return {
    backgroundImage:
      v.grid === 'dots'
        ? 'radial-gradient(circle,' + line + ' 0.9px,transparent 1.25px)'
        : v.grid === 'lines'
          ? stroke('90deg') + ',' + stroke('180deg')
          : 'none',
    backgroundPosition: pos,
    backgroundSize: size,
  }
}
