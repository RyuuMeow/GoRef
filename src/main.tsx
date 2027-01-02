import {
  RoutingButtons,
  Ports,
  LineEditor,
  stickyItem,
  noteBounds,
  traceLine,
  ConnectionPreview,
  type PendingLine,
  type LineStart,
} from './IdeaBoard'
import { isLine, nearestPort, port, anchorFor, resolveConnections, type Nearby } from './connections'
import { routeBounds } from './routes'
import { textScale, type Side } from './model.ts'
import { ShortcutContext } from './ShortcutContext'
import { actionFor, binding, keyTitle, type Action as Shortcut } from './shortcuts'
import { ToolRail } from './ToolRail'
import { MindMap, usePdfReader } from './DocumentTile'
import { ToolSetup, FavoriteSettings, toolIcons, toolNames } from './ToolSetup'
import { toolGroups, type Pin } from './toolbar'
import { useDocuments } from './useDocuments'
import { initialMapSize, initialRootOffset, isDocument, resizeNote } from './documents'
import { Bold, Italic, Underline, Blend, Ellipsis } from 'lucide-react'
import { appendHistory, planeRegion, viewportIndex } from './performance.ts'
import { tr, localized, setSystemLocale, systemLanguage } from './i18n.ts'
import { ExportPanel, RegionPicker } from './ExportPanel.tsx'
import { clipboardEdge, exportFrame } from './exportLayout.ts'
import {
  hasCut,
  materialize,
  exportOne,
  exportPicture,
  exportSeparate,
  openInDefaultApp,
  renderPicture,
} from './output.ts'
import { hasMediaFile, isLinked, withSource } from './linkedAssets.ts'
import { discard, fromFile } from './storage.ts'
import { publish, plainText } from './clipboard.ts'
import { captureTree, clipboardMarkdown, pastedNote, pasteTree, rebindMedia } from './paste.ts'
import { LightBall } from './LightBall.tsx'
import { bake } from './bake.ts'
import { CanvasNode, type NodeActions } from './CanvasNode.tsx'
import { PreviewZoom } from './Picture.tsx'
import { Panning } from './videoStill'
import { CropEdges, cropCursor } from './CropView.tsx'
import { fitModel } from './framing.ts'
import { uncrop, cropped, trimEdge, edgeAt } from './crop.ts'
import { StudioContext, useStudioPrefs } from './ModelSurface.tsx'
import { embedded, transferURL } from './links.ts'
import { orbit, initialPose, defaultLight, aimLight, wheelPose } from './orbit.ts'
import { snapGroup, snapMove, snapResize, snapReshape, type Guide } from './snap.ts'
import { topLayers, orderedItems, layerCommand, moveLayers, type Slot, type LayerAction } from './layers.ts'
import { ColorSampler, startPinDrag, type SamplerHandle } from './ColorSampler'
import { pinLayout, pinCorner, pinHeight, pinWidth } from './paint'
import { ColorPicker, type ColorSession } from './ColorPicker.tsx'
import { TextEditor } from './TextEditor.tsx'
import { FontChoice } from './Choice.tsx'
import {
  fontName,
  at as runAt,
  measure,
  resizePaper,
  restyle,
  retext,
  type Format,
  type Span,
} from './rich.ts'
import { InlineName, type Rename } from './InlineName.tsx'
import {
  groupPath,
  regroup,
  withGroup,
  under,
  copyTree,
  subTree,
  transfer,
  shapeHandles,
  shapes,
} from './objects.ts'
import { NumberField } from './NumberField.tsx'
import {
  useLayoutEffect,
  useEffect,
  useState,
  useReducer,
  useMemo,
  useRef,
  type PointerEvent as PE,
  type ReactNode,
} from 'react'
import { createRoot } from 'react-dom/client'
import { flushSync } from 'react-dom'
import {
  Grid3X3,
  CornerLeftUp,
  Square,
  Slash,
  MoveUpRight,
  MousePointer2,
  Hand,
  Type,
  Pencil,
  Pipette,
  Eraser,
  Link2,
  Palette,
  ImagePlus,
  Minus,
  Settings2,
  Focus,
  Plus,
  Scan,
  Lock,
  LockOpen,
} from 'lucide-react'
import {
  type Item,
  type Board,
  type Layout,
  type Mode,
  type Point,
  type Rect,
  type View,
  type Tool,
  type PlaceTool,
  screen,
  pt,
  rect,
  world,
  zoom,
  fit,
  fitAround,
  arrange,
  display,
  bounds,
  box,
  intersects,
  types,
  sorts,
  type Sort,
  item,
  resizable,
  scaleSize,
  uid,
  clamp,
  validURL,
  kindOf,
  fileFormat,
} from './model.ts'
import { TabTransfer } from './TabTransfer.tsx'
import { inlineBoxes, expandedBoxes, visibleItems, type Expanded, type Drop } from './inlineBoxes'
import './boxViews.css'
import { Tabs, detached, type Sheet, type BoxViews, type BoxPosition } from './tabs.ts'
import { TabBar } from './TabBar.tsx'
import { beginStroke } from './ink.ts'
import { refineHandwriting } from './handwriting.ts'
import { marqueeHits } from './paths.ts'
import { extract } from './colors.ts'
import { source, droppedFiles, win, desktop, release, load, save, visit } from './storage.ts'
import { useImports } from './imports.ts'
import { Channel, invoke } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import { UpdatePrompt, useAutoUpdate } from './Updates.tsx'
import { Preferences, SaveChanges, Titlebar, useDesktop, useMenu, type Command } from './Desktop.tsx'
import { SettingsPanel } from './SettingsPanel.tsx'
import {
  type BoxOpenMode,
  type Settings,
  type Update,
  appPrefs,
  readApp,
  theme,
  gridStep,
  gridStyle,
  trackTheme,
  canvasPrefs,
  sizeOnImport,
} from './preferences.ts'
import { colors, useToolPrefs, paletteColors, propertyUpdate, type StrokePrefs } from './toolPrefs.ts'
import { Playheads, prunePlayheads } from './playheads.ts'
import { PlaybackContext } from './Playback.tsx'
import { boxColors, skipPlaying, BoxFace, Button, CloseButton, UrlForm } from './Media.tsx'
import { layouts, alignments, Help, QuickBar, Library, type Order, type Action } from './Panels.tsx'
import '@fontsource/caveat/latin-600.css'
import './style.css'
import './settings.css'
import './canvasTools.css'

// Only the web build loads the browser adapters. The editor, toolbar,
// tab strip, panels, menus and settings stay shared with the Windows app.
// Inline the build flag at the import so Vite skips web assets entirely on Windows.
const browser = import.meta.env.VITE_GOREF_WEB ? await import('./web/browser') : undefined
async function syncLocale() {
  const locale = desktop ? await invoke<string>('system_locale').catch(() => '') : ''
  setSystemLocale(locale || navigator.language)
}
await syncLocale()
trackTheme()
const defaultGrid = localStorage.getItem('grid') === 'false' ? 'none' : 'dots'
const initial: Board = { name: tr('Untitled project'), items: [] }
const tools: [Exclude<Tool, PlaceTool>, typeof Hand, string][] = localized(() => [
  ['select', MousePointer2, tr('Select  V')],
  ['pan', Hand, tr('Pan  H')],
  ['pen', Pencil, tr('Pen  P')],
  ['text', Type, tr('Text  T')],
  ['sticky', Type, tr('Sticky note')],
  ['erase', Eraser, tr('Erase strokes  E')],
  ['eyedropper', Pipette, tr('Eyedropper  I')],
  ['rectangle', Square, tr('Rectangle  R')],
  ['line', Slash, tr('Line  L')],
  ['arrow', MoveUpRight, tr('Arrow  A')],
])
const placeSize = {
  palette: { w: 300, h: 48 },
  markdown: { w: 420, h: 320 },
  mindmap: initialMapSize,
}
const basicColors = localized(() =>
  colors.map(
    (color, i) =>
      [
        [tr('White'), tr('Mint green'), tr('Amber orange'), tr('Coral red'), tr('Lake blue'), tr('Black')][i],
        color,
      ] as const,
  ),
)
function ColorDots({
  label,
  choices = basicColors,
  value,
  pick,
  custom,
}: {
  label: string
  choices?: readonly (readonly [string, string])[]
  value: string
  pick: (color: string) => void
  custom: (el: HTMLButtonElement) => void
}) {
  const current = value.toLowerCase()
  return (
    <div className="dots boxColors" role="group" aria-label={label + tr('Choose')}>
      {choices.map(([name, c]) => (
        <button
          key={c}
          title={name}
          aria-label={(label === tr('Box color') ? 'Box' : label) + ' ' + name}
          aria-pressed={current === c}
          onClick={() => {
            if (current !== c) pick(c)
          }}
          style={{ backgroundColor: c }}
        />
      ))}
      <button
        className="custom"
        title={tr('Custom') + label}
        aria-label={label === tr('Box color') ? tr('Custom Box color') : label}
        aria-pressed={!choices.some(([, c]) => c === current)}
        style={{ '--paint': value } as React.CSSProperties}
        onClick={(e) => custom(e.currentTarget)}
      />
    </div>
  )
}
type Gesture = {
  button?: number
  edge?: string
  type:
    | 'crop'
    | 'noteResize'
    | 'orbit'
    | 'reshape'
    | 'shape'
    | 'sticky'
    | 'pan'
    | 'box'
    | 'move'
    | 'resize'
    | 'pen'
    | 'erase'
  start: Point
  v: View
  items: Item[]
  ids: string[]
  add: string[]
  line?: LineStart
  pen?: ReturnType<typeof beginStroke>
  corner?: number
  snap?: ReturnType<typeof snapGroup>
  moved?: boolean
  clickIds?: string[]
  boxLabel?: Item
  video?: HTMLElement
  copyRow?: HTMLButtonElement
  rightClickUntil?: number
  target?: string
  pinDrag?: ReturnType<typeof startPinDrag>
  movePoint?: Point & { shift: boolean }
  moveFrame?: number
  alternate?: boolean
}
const pos = (r: Rect) => ({ left: r.x, top: r.y, width: r.w, height: r.h })
const center = (r: Rect) => pt(r.x + r.w / 2, r.y + r.h / 2)
function merge(all: Item[], updates: Item[]) {
  const byId = new Map(updates.map((a) => [a.id, a]))
  return all.map((a) => byId.get(a.id) || a)
}
function Modal({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const panel = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const dialog = panel.current!
    dialog.showModal()
    const input = dialog.querySelector('.settingsPage')
      ? null
      : dialog.querySelector<HTMLInputElement>(
          'input:not([type=color],[type=range],[type=file],[type=checkbox])',
        )
    if (input) {
      input.focus()
      input.select()
    }
    return () => dialog.close()
  }, [])
  return (
    <dialog
      className="panel dialog"
      aria-label={title}
      ref={panel}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
    >
      <div className="title">
        <b>{title}</b>
        <div className="spacer" />
        <CloseButton title={tr('Close')} onClick={close} />
      </div>
      {children}
    </dialog>
  )
}
const activeSheet = [null]
function App() {
  const [tabs] = useState(() => new Tabs())
  const [automation, setAutomation] = useState<typeof import('./automation')>()
  const [, refreshTabs] = useState(0)
  const [board, B] = useState(initial),
    [saved, mark] = useState(initial)
  const past = useRef<Board[]>([]),
    future = useRef<Board[]>([])
  const [doc, setDoc] = useState(''),
    [path, setPath] = useState('')
  const [mode, setMode] = useState<Mode>('copy'),
    [savedMode, markMode] = useState<Mode>('copy')
  const clipboard = useRef<{ tree: Item[]; token: string; project: string; ready: Promise<boolean> } | null>(
    null,
  )
  const webTransfer = browser?.useTransfer()
  const [canPaste, setCanPaste] = useState(false)
  useEffect(() => {
    if (!win) return
    const check = () => void invoke<boolean>('owns_clipboard').then(setCanPaste, () => setCanPaste(false))
    check()
    const stop = win.onFocusChanged(({ payload }) => {
      if (payload) check()
    })
    return () => {
      void stop.then((f) => f())
    }
  }, [])
  const pasteTimer = useRef(0)
  const pointer = useRef<Point | undefined>(undefined)
  const pasteAt = () => pointer.current ?? mid
  const [project, setProject] = useState<string>(() => uid())
  const [playheads, setPlayheads] = useState(() => new Playheads(browser ? project : ''))
  useEffect(prunePlayheads, [])
  useEffect(() => {
    const flush = () => playheads.flush()
    window.addEventListener('pagehide', flush)
    return () => {
      window.removeEventListener('pagehide', flush)
      flush()
    }
  }, [playheads])
  const [recents, setRecents] = useState<string[]>([])
  const recentVersion = useRef(0)
  function recentProjects(doc?: string, clear = false) {
    if (!desktop) return
    const version = ++recentVersion.current
    void invoke<string[]>('recent_projects', { doc, clear })
      .then((paths) => {
        if (version === recentVersion.current) setRecents(paths)
      })
      .catch(error)
  }
  useEffect(() => {
    recentProjects()
    const refresh = () => recentProjects()
    const sync = (event: StorageEvent) => {
      if (event.key === 'goref-preferences') setOptions(readApp())
      if (event.key === 'goref-object-names') setShowNames(event.newValue !== 'off')
    }
    window.addEventListener('focus', refresh)
    window.addEventListener('storage', sync)
    return () => {
      window.removeEventListener('focus', refresh)
      window.removeEventListener('storage', sync)
    }
  }, [])
  const [draft, edit] = useState<Item | null>(null)
  const [ids, S] = useState<string[]>([]),
    [temp, preview] = useState<Item[] | null>(null)
  const idSet = useMemo(() => new Set(ids), [ids])
  const [scope, setScope] = useState<string | undefined>()
  const [boxViews, setBoxViews] = useState<BoxViews>()
  const [lockedExpansion, expandLocked] = useState<Expanded>()
  const expanded = useMemo(() => lockedExpansion ?? expandedBoxes(board.items), [lockedExpansion, board.items])
  const boxes = useMemo(() => {
    const map = new Map<string, Item>()
    if (boxViews) for (const a of board.items) if (a.kind === 'box') map.set(a.id, a)
    return map
  }, [board.items, !!boxViews])
  const returnViews = useRef(
    new Map<string, { parent?: string; view: View; fit: boolean; w: number; h: number }>(),
  )
  const folder = useMemo(
    () => (scope ? board.items.find((i) => i.kind === 'box' && i.id === scope) : undefined),
    [board.items, scope],
  )
  const [destination, highlightBox] = useState<string>()
  const [renaming, setRename] = useState<Rename>()
  const [showNames, setShowNames] = useState(() => localStorage.getItem('goref-object-names') !== 'off')
  const savedAssets = useMemo(
    () => new Set(saved.items.flatMap((a) => (a.asset ? [a.asset.id] : []))),
    [saved],
  )
  const [linkStatus, setLinkStatus] = useState<Record<string, boolean>>({})
  const linked = (a: Item) => isLinked(a, mode, savedAssets, linkStatus)
  useEffect(() => {
    if (!desktop) return
    if (savedMode !== 'reference' || !savedAssets.size) {
      setLinkStatus({})
      return
    }
    const ids = [...savedAssets]
    let version = 0
    function refresh() {
      const request = ++version
      void invoke<Record<string, boolean>>('refresh_links', { ids })
        .then((status) => {
          if (request === version) setLinkStatus(status)
        })
        .catch(error)
    }
    refresh()
    window.addEventListener('focus', refresh)
    return () => {
      version++
      window.removeEventListener('focus', refresh)
    }
  }, [savedAssets, savedMode])
  const [pageRevision, refreshReading] = useReducer((n: number) => n + 1, 0)
  function turnPage(a: Item, page: number) {
    if (a.kind !== 'pdf' || !Number.isSafeInteger(page) || page < 1 || page > a.pages! || page === a.page) return
    playheads.forItem(a).update(page, true)
    refreshReading()
  }
  const { level: roots, contents } = useMemo(() => {
    const level: Item[] = []
    const contents = new Map<string, Item[]>()
    for (const item of board.items) {
      const { asset } = item
      const missing = asset && linkStatus[asset.id]
      const a =
        asset && missing !== undefined && missing !== asset.missing
          ? { ...item, asset: { ...asset, missing } }
          : item
      if (a.parent === folder?.id) level.push(a)
      if (a.parent) {
        if (!contents.has(a.parent)) contents.set(a.parent, [])
        contents.get(a.parent)!.push(a)
      }
    }
    return { level, contents }
  }, [board.items, folder?.id, linkStatus])
  const inline = useMemo(
    () => inlineBoxes(roots, contents, expanded, folder?.id),
    [roots, contents, expanded, folder?.id],
  )
  const { level, all: layerItems } = inline
  const livePaper = draft?.paper ? draft : undefined
  const { items, frames } = useMemo(() => {
    const preview = inline.preview(temp)
    if (!temp && !livePaper) return preview
    const list = livePaper ? merge(preview.items, [livePaper]) : preview.items
    // Hidden targets are still valid anchors for visible connectors.
    const resolved = resolveConnections(inline.withHidden(list))
    return { ...preview, items: inline.all === inline.level ? resolved : resolved.filter((a) => !a.hidden) }
  }, [inline, temp, livePaper])
  const selected = useMemo(() => items.filter((a) => idSet.has(a.id)), [items, idSet]),
    one = selected[0]
  // A hidden Box can remove an entire subtree from the current canvas.
  useLayoutEffect(() => {
    if (ids.length && !temp && selected.length !== ids.length) S(selected.map((a) => a.id))
  }, [ids, selected, temp])
  const expandedBox = one?.kind === 'box' && expanded.has(one.id)
  const lockedItems = useMemo(
    () => new Map(layerItems.filter((a) => a.locked).map((a) => [a.id, a])),
    [layerItems],
  )
  const hasLocked = selected.some((a) => a.locked)
  const allLocked = !!one && selected.every((a) => a.locked)
  // Box containers always sit behind artwork. Ordering tools work inside each band.
  const layers = useMemo(() => topLayers(items).reverse(), [items])
  const [options, setOptions] = useState(readApp)
  const hint = (action: Shortcut) => binding(options.shortcuts, action)
  const titleFor = (action: Shortcut, label: string) => keyTitle(options.shortcuts, action, label)
  const baseLabels = useMemo(() => pinLayout(level, options.colorFormats), [level, options.colorFormats])
  const pinLabels = useMemo(
    () => (temp ? pinLayout(items, options.colorFormats, baseLabels) : baseLabels),
    [temp, items, options.colorFormats, baseLabels],
  )
  const itemFrame = (a: Item) => pinLabels.get(a.id) ?? routeBounds(a)
  const pendingGuide = useRef<boolean | undefined>(undefined)
  if (pendingGuide.current === undefined) {
    try {
      pendingGuide.current =
        !detached &&
        (localStorage.getItem('goref-tool-guide') === 'pending' ||
          (!browser &&
            !localStorage.getItem('goref-tool-guide') &&
            !localStorage.getItem('goref-preferences') &&
            !localStorage.getItem('goref-tabs-used')))
    } catch {
      pendingGuide.current = false
    }
  }
  const playback = useMemo(
    () => ({ playheads, loopVideo: options.loopVideo, gifHover: options.gifHover }),
    [playheads, options.loopVideo, options.gifHover],
  )
  const [size, setSize] = useState({ w: innerWidth, h: innerHeight - (options.autoHideTitlebar ? 0 : 28) })
  const sizeRef = useRef(size),
    isFit = useRef(true),
    layoutRef = useRef(board.items)
  const [view, V] = useState<View>(() => fit(initial.items, size.w, size.h, 1.28))
  const screenRect = rect(-80, -80, size.w + 160, size.h + 160)
  // While scrolling or pinching, scale one layer instead of laying out every
  // item. Keep hit testing, culling, labels and handles at the live zoom.
  const [scaleFrom, setScaleFrom] = useState<number>()
  const zoomTimer = useRef(0)
  useEffect(() => () => clearTimeout(zoomTimer.current), [])
  function holdLayout() {
    // A single visible Markdown card can contain thousands of elements.
    // On small boards paint isolated wheel steps at their final resolution,
    // then reuse the plane only if the gesture continues.
    const first = !zoomTimer.current
    const small = layers.length < 64
    if (small && first) {
      const visibleNote = layers.some((a) => a.kind === 'markdown' && intersects(display(a, view), screenRect))
      if (!visibleNote) return
    }
    clearTimeout(zoomTimer.current)
    zoomTimer.current = window.setTimeout(() => {
      zoomTimer.current = 0
      setScaleFrom(undefined)
    }, 140)
    if (small && first) return
    if (!scaleFrom || view.z / scaleFrom > 2 || view.z / scaleFrom < 0.5) setScaleFrom(view.z)
  }
  const [menu, M] = useState(''),
    [modal, D] = useState('')
  const [exportRegion, setExportRegion] = useState<Rect>()
  const menus = useMenu()
  const viewer: boolean =
    browser?.useScreen(() => {
      if (docs.active) docs.finish()
    }) ?? false
  const reading = useRef(viewer)
  reading.current = viewer
  const editLocked = viewer || options.editLocked
  useEffect(() => {
    if (!editLocked) {
      tabs.clearLockedExpansion()
      expandLocked(undefined)
    }
  }, [editLocked, tabs])
  function toggleEditLock() {
    dismiss()
    if (!editLocked) {
      importer.cancel()
      if (gesture.current) end(true)
      if (draft) finishText()
      if (tool !== 'pan') T('select')
      setRename(undefined)
    }
    updatePrefs({ editLocked: !editLocked })
  }
  const [defaults, remember] = useToolPrefs(
    document.documentElement.dataset.theme === 'light' ? colors[4] : colors[1],
  )
  const getCanvas = (b: Board) => canvasPrefs(b.canvas ?? { grid: defaultGrid, ...defaults.layout })
  const [canvas, setCanvas] = useState(() => getCanvas(initial))
  const studioPrefs = useStudioPrefs(canvas)
  const previewPrefs = useMemo(
    () => ({ ...studioPrefs, previewWidth: options.previewWidth }),
    [studioPrefs, options.previewWidth],
  )
  const [savedCanvas, markCanvas] = useState(canvas)
  const { grid } = canvas
  const videoClick = useRef<{ el: HTMLElement; timer: number } | null>(null)
  const cancelClick = () => {
    if (videoClick.current) clearTimeout(videoClick.current.timer)
    videoClick.current = null
  }
  useEffect(() => cancelClick, [])
  const pendingClick = (el: HTMLElement) => {
    if (videoClick.current?.el === el) {
      cancelClick()
      return
    }
    cancelClick()
    videoClick.current = {
      el,
      timer: window.setTimeout(() => {
        videoClick.current = null
        if (el.isConnected) el.querySelector<HTMLButtonElement>('.play:not(.exitPlayer)')?.click()
      }, 250),
    }
  }
  const [span, setSpan] = useState<Span>({ start: 0, end: 0 })
  const [revision, redraw] = useState(0)
  const lastBoxName = useRef({ id: '', at: 0 })
  const multiClick = useRef<{ id: string; ids: string[]; time: number } | null>(null)
  const [busy, setBusy] = useState(''),
    [toast, toastText] = useState(''),
    timer = useRef<number>(0)
  const order: Order = { ...defaults.order, cols: canvas.cols, gap: canvas.gap }
  function setOrder({ sort, reverse, cols, gap }: Order) {
    if (sort !== order.sort || reverse !== order.reverse) remember({ order: { sort, reverse } })
    if (cols !== canvas.cols || gap !== canvas.gap) updatePrefs({ cols, gap })
  }
  const colorSampler = useRef<SamplerHandle>(null)
  const [chosenTool, T] = useState<Tool>('select'),
    [space, setSpace] = useState(false)
  const navigationTool = useRef<'select' | 'pan'>('select')
  useLayoutEffect(() => {
    if (chosenTool === 'select' || chosenTool === 'pan') navigationTool.current = chosenTool
  }, [chosenTool])
  const [drawer, library] = useState(false),
    [focused, hide] = useState(false)
  const hidden = focused || viewer
  const [guides, setGuides] = useState<Guide[]>([])
  const [alt, setAlt] = useState(false)
  const [wheelModel, setWheelModel] = useState<Item>()
  const wheelTimer = useRef(0)
  useEffect(() => () => clearTimeout(wheelTimer.current), [])
  const [active, drag] = useState(false),
    [marquee, outline] = useState<Rect | null>(null)
  const { family, color: textColor } = defaults.text
  const [previewColor, previewPaint] = useState<string>()
  const [previewFill, setPreviewFill] = useState<string>()
  const [picker, setPicker] = useState<ColorSession>()
  const [caption, editCaption] = useState<string>()
  const [nearby, showPorts] = useState<Nearby>()
  const [paperRect, setPaperRect] = useState<Rect>()
  const [pendingLine, setPendingLine] = useState<PendingLine>()
  useLayoutEffect(() => {
    setPendingLine(undefined)
  }, [project, scope, board, chosenTool, editLocked, modal, viewer, busy])
  const placementScale = options.scalePlacement ? 1 / view.z : 1
  const previewScale = placementScale * view.z
  useEffect(() => {
    showPorts(undefined)
    editCaption(undefined)
  }, [project, scope, chosenTool, editLocked])
  const [url, setURL] = useState(''),
    [awaiting, confirm] = useState<(() => void) | null>(null)
  const area = useRef<HTMLDivElement>(null),
    upload = useRef<HTMLInputElement>(null),
    file = useRef<HTMLInputElement>(null),
    replace = useRef('')
  const gesture = useRef<Gesture | null>(null)
  // A restored backup has no in-memory undo point for the original file.
  const wasDirty =
    !!(browser && path && tabs.active?.recovered) ||
    JSON.stringify(canvas) !== JSON.stringify(savedCanvas) ||
    mode !== savedMode ||
    board !== saved ||
    !!draft?.paper ||
    !!draft?.text?.trim()
  const aw = size.w,
    ah = size.h,
    mid = pt(aw / 2, ah / 2)
  layoutRef.current = level
  const frame = draft ? display(draft, view) : bounds(selected.map((a) => display(itemFrame(a), view)))
  const docs = useDocuments({
    selected: !editLocked && selected.length === 1 && !draft ? playheads.pdfView(one) : undefined,
    frame,
    project,
    replace: (a) => change(merge(level, [a])),
    turnPage,
    extract: bakeStill,
    download: (a) => void exportAsset(a),
    notify,
    undo: history,
  })
  // Let inline editors handle clicks until they close. The toolbar keeps
  // the placement tool and remembers the user's last navigation tool.
  const editingPlacement =
    (chosenTool === 'box' && renaming?.where === 'canvas') ||
    ((chosenTool === 'markdown' || chosenTool === 'mindmap') && docs.active)
  const tool = editingPlacement ? 'select' : chosenTool
  const drawingTool = tool === 'line' || tool === 'rectangle' || tool === 'arrow' ? tool : 'pen'
  const { color, weight, pattern } = defaults[drawingTool]
  // A new branch may extend past a screen edge. Bring the text field into
  // reach without fitting the whole map or changing the canvas zoom.
  useLayoutEffect(() => {
    if (docs.topicEditor?.editing === undefined) return
    const board = area.current
    const input = board?.querySelector('.topicEditor input')
    if (!board || !input) return
    const r = input.getBoundingClientRect()
    const viewport = board.getBoundingClientRect()
    const dx = Math.max(viewport.left + 70 - r.left, Math.min(0, viewport.right - 42 - r.right))
    const dy = Math.max(viewport.top + 60 - r.top, Math.min(0, viewport.bottom - 62 - r.bottom))
    if (!dx && !dy) return
    isFit.current = false
    V((v) => ({ ...v, x: v.x + dx, y: v.y + dy }))
  }, [one?.id, docs.topicEditor?.editing])
  const dirty = wasDirty || !!docs.changed
  const canCrop = (a: Item) =>
    !isDocument(a) &&
    !a.colorPin &&
    !['box', 'audio', 'link', 'file'].includes(a.kind) &&
    !(a.kind === 'video' && embedded(source(a)))
  const hasTag = (a: Item) =>
    showNames &&
    !a.colorPin &&
    !['text', 'shape', 'ink', 'box'].includes(a.kind) &&
    !(a.kind === 'mindmap' && a.name === a.topics?.[0]?.label)
  const aboveTags = !draft && selected.some((a) => hasTag(a) && a.w * view.z >= 48)
  const [quickRevision, repositionQuick] = useReducer((n: number) => n + 1, 0)
  const portClearance = draft?.paper || (selected.length === 1 && one.paper) ? 42 : 0
  const quickAt = pt(
    frame.x + frame.w / 2,
    frame.y >= (aboveTags ? 76 : 52) + portClearance
      ? frame.y - (aboveTags ? 69 : 46) - portClearance
      : frame.y + frame.h + 8 + portClearance <= ah - 44
        ? frame.y + frame.h + 8 + portClearance
        : 6,
  )
  const showDirty = dirty && (!browser || !!path)
  const title =
    (!browser && path.split(/[\\/]/).pop()) || (board === initial ? tr('Untitled project') : board.name)
  useAutoUpdate(options.autoUpdate && !detached)
  const prefs: Settings = {
    ...options,
    ...canvas,
    mode,
    project,
    name: title,
    count: board.items.length,
    tabsBlocked: options.tabs && (detached || tabs.list.length > 1 || tabs.children.size > 0),
  }
  function updatePrefs(p: Update) {
    if (p.tabs === false && tabs.enabled && !tabs.canDisable) {
      notify(tr('Close extra tabs and windows to leave tab mode.'))
      void import('@tauri-apps/api/event').then(({ emit }) => emit('settings-data', prefs))
      return
    }
    const next = appPrefs({ ...options, ...p })
    if (JSON.stringify(options) !== JSON.stringify(next)) {
      setOptions(next)
      theme(next)
      localStorage.setItem('goref-preferences', JSON.stringify(next))
    }
    if (editLocked) return
    if (p.mode) setMode(p.mode)
    if (
      p.bakeWidth !== undefined ||
      p.modelBackground !== undefined ||
      p.ambientColor !== undefined ||
      p.keyColor !== undefined ||
      p.ambient !== undefined ||
      p.shadows !== undefined ||
      p.keyStrength !== undefined ||
      p.grid !== undefined ||
      p.pitch !== undefined ||
      p.contrast !== undefined ||
      p.gap !== undefined ||
      p.cols !== undefined
    ) {
      const c = canvasPrefs({ ...canvas, ...p })
      setCanvas(c)
      if (p.cols !== undefined || p.gap !== undefined) remember({ layout: { gap: c.gap, cols: c.cols } })
    }
  }
  useDesktop(
    prefs,
    updatePrefs,
    (f, recent) => void openProject(f, recent),
    showDirty,
    () => {
      if (busy || modal || gesture.current) return
      if (picker) {
        picker.close()
        requestAnimationFrame(() => state.current.save())
        return
      }
      if (draft || docs.active) {
        if (docs.active) docs.finish()
        if (draft) finishText()
        requestAnimationFrame(() => state.current.save())
      } else void write()
    },
  )
  function notify(s: string) {
    toastText(s)
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => toastText(''), 3000)
  }
  function error(e: unknown) {
    notify(String(e instanceof Error ? e.message : e).slice(0, 180))
  }
  function dismiss() {
    M('')
    menus.clear()
  }
  function toggle(k: string) {
    menus.clear()
    M(menu === k ? '' : k)
  }
  function modalOpen(k: string) {
    dismiss()
    D(k)
  }
  function chooseTool(t: Tool) {
    if (editLocked && t !== 'select' && t !== 'pan' && t !== 'eyedropper') return
    dismiss()
    setPendingLine(undefined)
    T(t)
    if (t !== 'select') S([])
  }
  const adjustment = useRef<{ key: string; at: number; next: Board } | null>(null)
  function commit(next: Board, key?: string) {
    if (editLocked) return
    const resolved = resolveConnections(next.items)
    if (resolved !== next.items) next = { ...next, items: resolved }
    const prev = adjustment.current,
      now = performance.now()
    if (!key || prev?.key !== key || prev.next !== board || board === saved || now - prev.at > 500) {
      past.current = appendHistory(past.current, board)
    }
    adjustment.current = key ? { key, at: now, next } : null
    future.current = []
    B(next)
    return next
  }
  function change(list: Item[], key?: string, drop?: Drop, placement?: Point) {
    // Locking and unlocking have their own transaction. Ordinary edits, even
    // batched edits from mixed selections, must retain locked item contents.
    if (lockedItems.size) list = list.map((a) => lockedItems.get(a.id) ?? a)
    if (list.length === level.length && list.every((a, i) => a === level[i])) return
    const next = { ...board, items: inline.write(board.items, list, drop, placement) }
    return commit(next, key)
  }
  // Only refine a burst of fresh strokes on its exact board revision. A new
  // gesture suspends the timer. Switching tabs, undoing or saving cancels it.
  const writing = useRef<{ board: Board; ids: Set<string> } | undefined>(undefined)
  const writingEnabled = defaults.handwriting && tool === 'pen' && !editLocked && !busy && !modal
  const drawing = active || !!temp
  useLayoutEffect(() => {
    const batch = writing.current
    if (!batch) return
    if (!writingEnabled || batch.board !== board || board === saved) {
      writing.current = undefined
      return
    }
    if (drawing) return
    const timer = window.setTimeout(() => {
      if (gesture.current || writing.current !== batch) return
      writing.current = undefined
      const items = refineHandwriting(board.items, batch.ids)
      if (items !== board.items) commit({ ...board, items })
    }, 700)
    return () => clearTimeout(timer)
  }, [board, saved, writingEnabled, drawing])
  function setLayerVisibility(members: string[], visible: boolean) {
    if (editLocked || !members.length) return
    const targets = new Set(members)
    const hidden = !visible
    const next = board.items.map((a) =>
      targets.has(a.id) && Boolean(a.hidden) !== hidden ? { ...a, hidden: hidden || undefined } : a,
    )
    commit({ ...board, items: next })
    dismiss()
  }
  function toggleItemLock(members: string[]) {
    if (editLocked || !members.length) return
    const targets = new Set(members)
    const locked = members.some((id) => !lockedItems.has(id))
    commit({
      ...board,
      items: board.items.map((a) => (targets.has(a.id) && a.locked !== locked ? { ...a, locked } : a)),
    })
    dismiss()
  }
  function patch(changes: Partial<Item>) {
    change(items.map((a) => (ids.includes(a.id) ? { ...a, ...changes } : a)))
  }
  function history(redo = false, keepModel?: string) {
    if (editLocked) return
    adjustment.current = null
    const from = redo ? future : past,
      to = redo ? past : future
    const next = from.current.pop()
    if (next) {
      to.current.push(board)
      B(next)
      if (folder && !next.items.some((i) => i.id === folder.id)) {
        setScope(undefined)
        V(
          fitCanvas(
            visibleItems(next.items),
            aw,
            ah,
            1.28,
          ),
        )
      }
      const keep =
        keepModel &&
        next.items.some(
          (a) =>
            a.id === keepModel &&
            (a.kind === 'model' || a.kind === 'mindmap') &&
            (a.parent === folder?.id || (a.parent && inline.panels.has(a.parent))) &&
            !a.locked &&
            !a.asset?.missing,
        )
      S(keep ? [keepModel] : [])
      dismiss()
    }
  }
  function fitCanvas(list: Item[], w: number, h: number, limit: number) {
    const host = area.current
    if (browser && reading.current) return browser.fitReading(list, w, h, limit)
    const panel = host?.parentElement?.querySelector('.library')
    const visible = list.map(itemFrame)
    if (!host || !panel) return fit(visible, w, h, limit)
    const origin = host.getBoundingClientRect(),
      r = panel.getBoundingClientRect()
    return fitAround(visible, w, h, limit, rect(r.left - origin.left, r.top - origin.top, r.width, r.height))
  }
  function focus(list = items, limit = 16) {
    repositionQuick()
    isFit.current = list === items
    V(fitCanvas(list, aw, ah, limit))
    dismiss()
  }
  function pick(ids: string[], go = false) {
    S(ids)
    chooseTool('select')
    if (go)
      focus(
        items.filter((a) => ids.includes(a.id)),
        1.8,
      )
  }
  // Selection and the tool used for the next placement are independent.
  function selectPlaced(id: string, repeat = options.continuousTools) {
    if (repeat) S([id])
    else pick([id])
  }
  function locate(ids: string[], fitSelection = false) {
    pick(ids)
    if (!fitSelection && !options.locateOnClick) return
    const included = new Set(ids)
    const objects = items.filter((a) => included.has(a.id))
    if (!objects.length) return
    if (fitSelection) return focus(objects)
    // Single click centers the selection without changing the current scale.
    const target = fitCanvas(objects, aw, ah, 16)
    const p = center(bounds(objects.map(itemFrame)))
    const c = screen(p, target)
    isFit.current = false
    repositionQuick()
    V({ x: c.x - p.x * view.z, y: c.y - p.y * view.z, z: view.z })
  }
  function zoomBy(factor: number, anchor = mid) {
    repositionQuick()
    isFit.current = false
    V((v) => zoom(v, anchor, factor))
    dismiss()
  }
  function arrangeNow(l: Layout, list = selected) {
    if (editLocked) return
    const movable = list === selected ? orderedItems(list, order.sort, order.reverse) : list
    const { changes, frames } = inline.layout(movable, l, order.gap, order.cols)
    if (changes.length === 0) return notify(tr('Unlock this item first'))
    // A second click on the same layout shouldn't add an empty undo step.
    const next = merge(items, changes)
    const axes = ['x', 'y', 'w', 'h'] as const
    if (next.some((a, i) => a !== items[i] && axes.some((k) => Math.abs(a[k] - items[i][k]) > 1e-6)))
      change(next)
    S(list.map((a) => a.id))
    dismiss()
    const b = bounds(frames.map((a) => display(a, view)))
    // Fitting a layout is part of the command. Keep the next button under the pointer.
    if (b.x < 0 || b.y < 0 || b.x + b.w > aw || b.y + b.h > ah) {
      isFit.current = false
      V(fitCanvas(frames, aw, ah, view.z))
    }
  }
  function newProjectWindow() {
    if (tabs.enabled) return tabs.create(true)
    if (!desktop) return
    void invoke('new_project_window').catch(() => notify(tr('Could not open a new window')))
  }
  function newBoard(next: Board, doc = '', path = '', mode: Mode = 'copy') {
    cancelClick()
    const c = getCanvas(next)
    setCanvas(c)
    markCanvas(c)
    setRename(undefined)
    setBoxViews(undefined)
    expandLocked(undefined)
    returnViews.current.clear()
    setScope(undefined)
    importer.cancel()
    if (!tabs.enabled) release([...next.items, ...(clipboard.current?.tree ?? [])])
    past.current = []
    future.current = []
    B(next)
    mark(next)
    setDoc(doc)
    setPath(path)
    setMode(mode)
    markMode(mode)
    const id = uid()
    setProject(id)
    setPlayheads(new Playheads(path || (browser ? id : '')))
    S([])
    T('select')
    dismiss()
    D('')
    library(false)
    hide(false)
    edit(null)
    isFit.current = true
    V(
      fit(
        visibleItems(next.items),
        size.w,
        ah,
        1.28,
      ),
    )
  }
  useEffect(() => {
    if (!desktop || modal !== 'confirm') return
    void invoke<string>('ask_changes', {
      name: title,
      light: document.documentElement.dataset.theme === 'light',
    })
      .then(async (answer) => {
        D('')
        confirm(null)
        if (answer === 'discard' || (answer === 'save' && (await write()))) awaiting?.()
      })
      .catch((e) => {
        D('')
        confirm(null)
        error(e)
      })
  }, [modal])
  function guard(fn: () => void) {
    if (modal === 'confirm' || busy) return
    if (tabs.hasLinks(tabs.active)) return void tabs.close([tabs.active], false, fn)
    picker?.close()
    if (draft) finishText()
    if (docs.active) docs.finish()
    dismiss()
    if (!dirty || (projects?.canLeave && !draft)) return fn()
    confirm(() => fn)
    D('confirm')
  }
  const [savePercent, setSavePercent] = useState<number>()
  async function installRelease(version: string) {
    setBusy(tr('Downloading update…'))
    const progress = new Channel<number>()
    progress.onmessage = setSavePercent
    try {
      await invoke('install_update', { version, progress })
    } catch (e) {
      notify(
        e === 'other-windows'
          ? tr('Close the other GoRef windows before updating.')
          : e === 'signature'
            ? tr('Signature verification failed. Installation stopped.')
            : tr('Could not install automatically. Download the update from GitHub.'),
      )
    } finally {
      setBusy('')
      setSavePercent(undefined)
    }
  }
  const [conversion, setConversion] = useState<{ controller: AbortController; status: string }>()
  const encodeWeb = browser
    ? async (a: Item) => {
        const controller = new AbortController()
        const report = (status: string) => setConversion({ controller, status })
        report(tr('Preparing to convert…'))
        try {
          return await browser.encode(a, controller.signal, report)
        } finally {
          setConversion(undefined)
        }
      }
    : undefined
  function releaseUnusedMedia() {
    if (tabs.enabled) tabs.release()
    else if (!importer.active.current && !automation?.importing())
      release([
        ...(clipboard.current?.tree ?? []),
        ...board.items,
        ...past.current.flatMap((b) => b.items),
        ...future.current.flatMap((b) => b.items),
      ])
  }
  async function write(as = false, storage = mode, share = false, legacy = false) {
    if (busy || viewer) return false
    if (tabs.linkedKey && !share) {
      dismiss()
      return tabs.saveOwner(as)
    }
    if (browser && board.items.some((a) => a.asset?.missing)) {
      if (editLocked) notify(tr('Unlock editing to relink assets'))
      else modalOpen('Relink assets')
      return false
    }
    dismiss()
    const isFile = (a: Item) => a.kind === 'file'
    if (
      !as &&
      !share &&
      path &&
      ((!saved.items.some(isDocument) && board.items.some(isDocument)) ||
        (!saved.items.some(isFile) && board.items.some(isFile)))
    ) {
      as = true
      notify(tr('Documents need a newer GoRef. Save a new copy to keep the original.'))
    }
    setBusy(share ? tr('Exporting share file') : tr('Saving project'))
    let active = true
    let prepared: Awaited<ReturnType<typeof materialize>> | undefined
    try {
      if (share && (legacy || board.items.some(hasCut)))
        prepared = await materialize(
          legacy ? board.items.map((a) => playheads.pdfView(a)) : board.items,
          canvas,
          encodeWeb,
          legacy,
        )
      const result = await save(
        { ...board, items: prepared?.items ?? board.items, canvas },
        storage,
        as ? '' : doc,
        share,
        (percent) => {
          if (active) setSavePercent(percent)
        },
        { ...board, canvas },
      )
      if (!result) return false
      if (share) {
        notify(tr('Share file exported'))
        return true
      }
      // Finish committing this save point before a sequential close can
      // activate another document, even when the next prompt is cancelled.
      if (projects) {
        tabs.active.recovered = false
        notify(tr('Your .goref download has started. Check your downloads.'))
      }
      flushSync(() => {
        mark(board)
        markCanvas(canvas)
        playheads.savedAs(result.path, board.items)
        setPath(result.path)
        setDoc(result.doc)
        recentProjects(result.doc)
        setMode(storage)
        markMode(storage)
        D('')
      })
      releaseUnusedMedia()
      return true
    } catch (e) {
      error(e)
      return false
    } finally {
      active = false
      if (prepared) void discard(prepared.generated)
      setSavePercent(undefined)
      setBusy('')
    }
  }
  function blankProject() {
    if (tabs.enabled) tabs.create()
    else guard(() => newBoard({ name: tr('Untitled project'), items: [] }))
  }
  function requestOpen(f?: File | string, recent = false) {
    if (tabs.enabled) void openProject(f, recent)
    else guard(() => void openProject(f, recent))
  }
  async function openProject(f?: File | string, recent = false) {
    if (!desktop && !f) {
      file.current?.click()
      return
    }
    if (projects && f instanceof File) return projects.open(f)
    if (tabs.enabled) return tabs.openMany([f], recent)
    setBusy(tr('Opening project'))
    try {
      const data = await load(f, recent)
      if (data) {
        newBoard(data.board, data.doc, data.path, data.mode)
        recentProjects(data.doc)
        const n = data.board.items.filter((a) => a.asset?.missing).length
        if (n) notify(n + tr(' missing assets can be relinked in place'))
      }
    } catch (e) {
      error(e)
    } finally {
      setBusy('')
    }
  }
  function add(list: Item[], where?: Point, at = world(where || mid, view)) {
    if (editLocked || !list.length) return
    const arranged = list.length > 1 ? arrange(list, 'grid', canvas.gap, canvas.cols) : list
    const b = center(bounds(arranged))
    const placed = arranged.map((a) => ({ ...a, x: a.x + at.x - b.x, y: a.y + at.y - b.y }))
    change([...items, ...placed], undefined, undefined, at)
    pick(placed.map((a) => a.id))
    const region = bounds(placed.map((a) => display(a, view)))
    if (region.w > aw * 0.9 || region.h > ah * 0.9) focus(placed, view.z)
  }
  const importer = useImports(
    (list, { relink, at, bake, editURL }) => {
      if (editLocked) return false
      if (bake) {
        const a = items.find((i) => i.id === bake.id)
        if (!a) return false
        const gap = Math.max(12 / view.z, canvas.gap)
        const positions = [
          pt(a.x + a.w + gap, a.y),
          pt(a.x - a.w - gap, a.y),
          pt(a.x, a.y + a.h + gap),
          pt(a.x, a.y - a.h - gap),
        ]
        const space =
          positions.find((p) => !items.some((b) => intersects({ ...p, w: a.w, h: a.h }, b))) ??
          pt(items.reduce((end, i) => Math.max(end, i.x + i.w), a.x + a.w) + gap, a.y)
        const still = { ...list[0], ...space, w: a.w, h: a.h }
        change([...items, still])
        pick([still.id])
        const bounds = display(still, view)
        if (bounds.x + bounds.w > aw || bounds.y + bounds.h > ah - 45 || bounds.x < 56 || bounds.y < 30)
          focus([a, still], view.z)
        return true
      }
      if (editURL) {
        const old = items.find((a) => a.id === editURL)
        if (!old || old.locked) return false
        const next = list[0]
        const replaced: Item = {
          ...old,
          src: next.src,
          asset: next.asset,
          pinUrl: next.pinUrl,
          playbackSrc: next.playbackSrc,
          kind: next.kind,
          audioOnly: next.audioOnly,
          trim: undefined,
          naturalW: next.naturalW,
          naturalH: next.naturalH,
          duration: next.duration,
          crop: undefined,
          h: (old.w * next.h) / next.w,
        }
        change(items.map((a) => (a === old ? replaced : a)))
        return true
      }
      if (relink) {
        const a = items.find((a) => a.id === relink)
        if (!a || a.locked) return false
        if (
          list[0].kind !== a.kind ||
          (a.kind === 'file' && fileFormat(a.asset!.name) !== fileFormat(list[0].asset!.name))
        ) {
          notify(tr('Choose an asset of the same type'))
          return false
        }
        commit({
          ...board,
          items: board.items.map((b) =>
            !b.locked && (a.asset ? b.asset?.id === a.asset.id : b.src === a.src && b.kind === a.kind)
              ? withSource(b, list[0])
              : b,
          ),
        })
        notify(tr('Relinked'))
      } else
        add(
          list.map((a) => sizeOnImport(a, options)),
          undefined,
          at,
        )
      return true
    },
    (sources, total) => {
      const retained = new Set<string>()
      if (editLocked || mode !== 'reference') return retained
      const next = board.items.map((a) => {
        const fresh = a.asset && sources.get(a.asset.id)
        if (!fresh?.asset || fresh.kind !== a.kind || a.locked || !linked(a)) return a
        const updated = withSource(a, fresh)
        retained.add(fresh.asset.id)
        if (a.kind === 'pdf')
          playheads.forItem(updated).update(Math.min(playheads.pdfView(a).page!, updated.pages!), true)
        if (a.kind === 'video' || a.kind === 'audio')
          playheads.forItem(updated).update(playheads.forItem(a).position, true)
        return updated
      })
      if (retained.size) commit({ ...board, items: next })
      notify(
        retained.size === total
          ? tr('Linked assets reloaded')
          : tr('Could not reload {count} file(s). Check the originals.').replace(
              '{count}',
              String(total - retained.size),
            ),
      )
      return retained
    },
    () => !!(busy || modal || picker || draft || gesture.current || renaming),
    error,
    previewPrefs,
  )
  const uploadAt = useRef<Point>(undefined)
  function importFiles(data?: string[] | File[], where?: Point, relink = '') {
    dismiss()
    if (editLocked) return
    replace.current = relink
    if (!data && !desktop) {
      uploadAt.current = where
      upload.current?.click()
      return
    }
    replace.current = ''
    return importer.run({ data, at: world(where ?? mid, view), relink })
  }
  function bakeStill(a: Item) {
    if (a.kind === 'pdf' && !editLocked && !a.asset?.missing) {
      const pdf = playheads.pdfView(a)
      void importer.run({
        at: center(a),
        bake: { id: a.id, render: async (signal) => (await import('./pdf')).capturePDF(pdf, signal) },
      })
      return
    }
    if (
      editLocked ||
      a.asset?.missing ||
      a.audioOnly ||
      embedded(source(a)) ||
      !['video', 'model'].includes(a.kind)
    )
      return
    const video =
      area.current?.querySelector<HTMLVideoElement>('.node[data-item="' + CSS.escape(a.id) + '"] video') ??
      null
    void importer.run({
      at: center(a),
      bake: { id: a.id, render: (signal) => bake(a, video, signal, canvas) },
    })
  }
  const urlAt = useRef<Point | undefined>(undefined)
  function link(initial = '', p?: Point) {
    if (editLocked) return
    urlAt.current = p
    setURL(initial)
    modalOpen('url')
  }
  async function addURL(
    src: string,
    k: string,
    name: string,
    at?: Point,
    editURL?: string,
    pinPreview?: string,
  ) {
    if (editLocked) return
    const u = new URL(src),
      kind = k === 'auto' ? kindOf(src) : k === 'image' ? 'image' : k === 'video' ? 'video' : 'link'
    const a = item(
      kind,
      name || u.hostname,
      rect(0, 0, kind === 'link' ? 306 : 400, kind === 'link' ? 82 : 225),
      { src },
    )
    D('')
    urlAt.current = undefined
    await importer.run({ link: a, auto: k === 'auto', editURL, pinPreview, at: world(at ?? mid, view) })
  }
  function textEntry(raw: string) {
    const text = raw.replace(/\r\n?/g, '\n')
    return measure(
      item(
        'text',
        text
          .split('\n')
          .find((line) => line.trim())
          ?.slice(0, 60) ?? tr('Text'),
        rect(0, 0, 1, 1),
        {
          text,
          ...defaults.text,
          script: family === 'Caveat',
        },
      ),
    )
  }
  const repeatText = useRef(false)
  const initialPaper = useRef<Item | undefined>(undefined)
  function beginPaper(r: ReturnType<typeof noteBounds>) {
    const note = stickyItem(r, defaults.sticky)
    beginText(note, note)
    repeatText.current = tool === 'sticky' && options.continuousTools
  }
  function beginText(p: Point, a?: Item, content = '') {
    if (editLocked) return
    repeatText.current = !a && tool === 'text' && options.continuousTools
    const b =
      (a ? uncrop(a) : undefined) ||
      item('text', tr('Text'), rect(p.x, p.y, 200, 36), {
        ...defaults.text,
        textScale: placementScale,
        script: family === 'Caveat',
      })
    S([])
    T(b.paper ? 'sticky' : 'text')
    const text = b.text || content
    setSpan({ start: text.length, end: text.length })
    const value = { ...b, text }
    initialPaper.current = b.paper ? value : undefined
    edit(value)
    dismiss()
  }
  // When a connected note grows, leave its first attached port in place.
  function measureText(a: Item) {
    const measured = measure(a)
    if (!a.paper) return measured
    const first = level.find((b) => b.endAnchor?.id === a.id || b.startAnchor?.id === a.id)
    const side = first?.endAnchor?.id === a.id ? first.endAnchor.side : first?.startAnchor?.side
    if (!side) return measured
    const p = port(a, side),
      q = port(measured, side)
    return { ...measured, x: measured.x + p.x - q.x, y: measured.y + p.y - q.y }
  }
  function textItem() {
    if (!draft) return
    const text = draft.text?.trimEnd() ?? ''
    if (!text.trim() && !draft.paper) return
    const prior = level.find((a) => a.id === draft.id)
    const named =
      prior &&
      prior.name !== prior.text?.split('\n')[0].slice(0, 60) &&
      !(prior.paper && !prior.text && prior.name === tr('Sticky note'))
    return cropped(
      measureText({
        ...retext(draft, text),
        name: named ? prior.name : text.split('\n')[0].slice(0, 60) || tr('Sticky note'),
      }),
      prior?.crop,
    )
  }
  function finishText() {
    if (!draft) return
    edit(null)
    if (!repeatText.current) T('select')
    // A branch has already placed the note and arrow in one undo step.
    // An untouched editor must not add another step. A fresh standalone
    // note still needs to be inserted, even if it is empty.
    if (draft === initialPaper.current && level.some((a) => a.id === draft.id)) {
      S([draft.id])
      return
    }
    const a = textItem()
    if (!a) return
    change(items.some((b) => b.id === a.id) ? merge(items, [a]) : [...items, a], undefined, undefined, a)
    S([a.id])
  }
  const targetText = draft ?? (selected.length === 1 && !one.locked && one.kind === 'text' ? one : null)
  const toolsStyle = Object.hasOwn(shapes, tool) || tool === 'pen'
  const stickyStyle = !!targetText?.paper || tool === 'sticky'
  const paperColor = targetText?.paper ?? defaults.sticky.paper
  const textStyle = targetText
    ? runAt(targetText, draft ? span.start : 0)
    : tool === 'sticky'
      ? { ...defaults.sticky, color: previewColor ?? defaults.sticky.color }
      : tool === 'text'
        ? { ...defaults.text, color: previewColor ?? textColor }
        : undefined
  function defaultsText(p: Format) {
    const { script, ...style } = p
    const key = stickyStyle ? 'sticky' : 'text'
    remember((prefs) => ({ [key]: { ...prefs[key], ...style } }))
  }
  function formatText(p: Format, saveDefault = true) {
    if (saveDefault) defaultsText(p)
    if (!targetText) return
    const next = measureText(restyle(targetText, p, draft ? span : undefined))
    if (draft) {
      edit(next)
      redraw((n) => n + 1)
    } else change(merge(items, [next]), targetText.id + Object.keys(p)[0])
  }
  const palette =
    selected.length === 1 && !one.locked && one.kind === 'palette' && !one.colorPin ? one.palette : undefined
  function resizePalette(n: number) {
    if (!palette || !one) return
    n = clamp(n, 1, 64)
    if (n === palette.length) return
    remember(({ palette }) => ({ palette: { ...palette, count: n } }))
    const all = [...palette, ...(one.spareColors ?? [])]
    while (all.length < n) all.push(colors[all.length % colors.length])
    change(
      merge(items, [{ ...one, palette: all.slice(0, n), spareColors: all.slice(n) }]),
      one.id + '-colors',
    )
  }
  // Preview against the immutable board from when the picker opened. A drag
  // is one history entry, regardless of how many intermediate colors it hit.
  function chooseColor(
    el: HTMLElement,
    initial: string,
    apply: (value: string) => Item | void,
    accept: (value: string) => void,
  ) {
    if (editLocked) return
    const anchor = el
    let next: Board | undefined
    let current = initial
    let closed = false
    const unchanged = () => current.toLowerCase() === initial.toLowerCase()
    setPicker({
      anchor,
      initial,
      preview(value) {
        if (closed) return
        current = value
        const result = apply(value)
        if (result && !lockedItems.has(result.id)) {
          next = unchanged() ? board : { ...board, items: merge(board.items, [inline.local(result)]) }
          B(next)
        }
      },
      close(cancel = false) {
        if (closed) return
        closed = true
        setPicker(undefined)
        previewPaint(undefined)
        setPreviewFill(undefined)
        if (cancel || unchanged()) {
          if (next) B(board)
          if (draft) edit(draft)
        } else {
          accept(current)
          if (next) commit(next)
        }
        if (draft) {
          setSpan(span)
          redraw((n) => n + 1)
        }
      },
    })
  }
  const stroke =
    !draft && selected.length === 1 && !one.locked && ['ink', 'shape'].includes(one.kind) ? one : undefined
  const strokeTool = stroke?.kind === 'ink' ? 'pen' : (stroke?.shape ?? drawingTool)
  const strokeColor = stroke?.color ?? previewColor ?? color
  const strokeWidth = stroke?.weight ?? weight
  const fill = (stroke ? stroke.fill : (previewFill ?? defaults.rectangle.fill)) ?? strokeColor + '00'
  const strokePattern = stroke ? (stroke.pattern ?? 'solid') : pattern
  function rememberStroke(p: Partial<StrokePrefs>) {
    const key = stroke?.noteBranch ? 'branch' : strokeTool
    remember((current) => ({ [key]: { ...current[key], ...p } }))
  }
  function formatStroke(p: Partial<StrokePrefs>) {
    rememberStroke(p)
    if (stroke) {
      if (p.weight !== undefined && stroke.weight === p.weight) return
      change(merge(items, [{ ...stroke, ...p }]), p.weight !== undefined ? stroke.id + '-weight' : undefined)
    }
  }
  function resizeStroke(weight: number) {
    formatStroke({ weight })
  }
  const selectedBox = selected.length === 1 && !one.locked && one.kind === 'box' ? one : undefined
  const format = textStyle ? (
    <>
      {stickyStyle && (
        <>
          <button
            className="paperColor"
            title={tr('Note color')}
            aria-label={tr('Note color')}
            onClick={(e) =>
              chooseColor(
                e.currentTarget,
                paperColor,
                (paper) => {
                  if (draft) return edit({ ...draft, paper })
                  if (targetText) return { ...targetText, paper }
                },
                (paper) => remember(({ sticky }) => ({ sticky: { ...sticky, paper } })),
              )
            }
          >
            <span style={{ backgroundColor: paperColor }} />
          </button>
          <i />
        </>
      )}
      <ColorDots
        label={tr('Text color')}
        value={textStyle.color}
        pick={(c) => formatText({ color: c })}
        custom={(el) =>
          chooseColor(
            el,
            textStyle.color,
            (c) => {
              if (!targetText) return previewPaint(c)
              if (draft) return formatText({ color: c }, false)
              return measureText(restyle(targetText, { color: c }))
            },
            (color) => defaultsText({ color }),
          )
        }
      />
      <NumberField
        name={tr('Text size')}
        lo={1}
        hi={256}
        value={textStyle.weight}
        unit="px"
        change={(weight) => formatText({ weight })}
      />
      <FontChoice
        value={fontName(textStyle)}
        onChange={(family) => formatText({ family, script: family === 'Caveat' })}
      />
      <i />
      {(
        [
          ['bold', tr('Bold'), Bold],
          ['italic', tr('Italic'), Italic],
          ['underline', tr('Underline'), Underline],
          ['shadow', tr('Text shadow'), Blend],
        ] as const
      ).map(([flag, title, Icon]) => (
        <Button
          key={flag}
          title={title}
          active={!!textStyle[flag]}
          onClick={() => formatText({ [flag]: !textStyle[flag] })}
        >
          <Icon />
        </Button>
      ))}
    </>
  ) : stroke || toolsStyle ? (
    <>
      {strokeTool === 'rectangle' && (
        <>
          <button
            className="paperColor"
            title={tr('Fill color')}
            aria-label={tr('Fill color')}
            onClick={(e) =>
              chooseColor(
                e.currentTarget,
                fill,
                (value) => (stroke ? { ...stroke, fill: value } : setPreviewFill(value)),
                (value) => rememberStroke({ fill: value }),
              )
            }
          >
            <span
              className={'fillSwatch' + (fill.endsWith('00') ? ' emptyFill' : '')}
              style={{ '--fill': fill } as React.CSSProperties}
            />
          </button>
          <i />
        </>
      )}
      <ColorDots
        label={tr('Line color')}
        value={strokeColor}
        pick={(color) => formatStroke({ color })}
        custom={(el) =>
          chooseColor(
            el,
            strokeColor,
            (c) => (stroke ? { ...stroke, color: c } : previewPaint(c)),
            (color) => rememberStroke({ color }),
          )
        }
      />
      <NumberField
        name={tr('Line width')}
        lo={1}
        hi={80}
        value={strokeWidth}
        unit="px"
        change={resizeStroke}
      />
      <i />
      <div className="lineStyles" role="group" aria-label={tr('Line style')}>
        {(['solid', 'dashed', 'dotted'] as const).map((p, i) => {
          const label = [tr('Solid'), tr('Dashed'), tr('Dotted')][i]
          return (
            <button
              key={p}
              title={label}
              aria-label={label}
              aria-pressed={p === strokePattern}
              onClick={() => {
                if (p !== strokePattern) formatStroke({ pattern: p })
              }}
            >
              <svg viewBox="0 0 22 10">
                <path
                  d="M2 5H20"
                  stroke="currentColor"
                  strokeWidth={2}
                  strokeLinecap="round"
                  strokeDasharray={['', '4 3', '0 4.5'][i]}
                />
              </svg>
            </button>
          )
        })}
      </div>
      {(strokeTool === 'line' || strokeTool === 'arrow') && (
        <>
          <i />
          <RoutingButtons
            value={(stroke ? stroke.routing : defaults[strokeTool].routing) ?? 'straight'}
            change={(routing) => formatStroke({ routing })}
          />
        </>
      )}
      {tool === 'pen' && (
        <>
          <i />
          <Button
            title={tr('Refine handwriting')}
            active={defaults.handwriting}
            onClick={() => remember({ handwriting: !defaults.handwriting })}
          >
            <Type />
          </Button>
        </>
      )}
    </>
  ) : selectedBox ? (
    <ColorDots
      label={tr('Box color')}
      value={selectedBox.color ?? boxColors[0][1]}
      choices={boxColors}
      pick={(c) => {
        remember({ box: c })
        patch({ color: c })
      }}
      custom={(el) =>
        chooseColor(
          el,
          selectedBox.color ?? boxColors[0][1],
          (c) => ({ ...selectedBox, color: c }),
          (box) => remember({ box }),
        )
      }
    />
  ) : palette ? (
    <NumberField
      icon={Palette}
      name={tr('Number of colors')}
      lo={1}
      hi={64}
      value={palette.length}
      change={resizePalette}
    />
  ) : undefined
  const formatWheel = textStyle
    ? (step: number) => formatText({ weight: clamp(textStyle.weight + step, 1, 256) })
    : stroke || toolsStyle
      ? (step: number) => resizeStroke(clamp(strokeWidth + step, 1, 80))
      : palette
        ? (step: number) => resizePalette(palette.length + step)
        : undefined
  function inspect(id: string) {
    const a = items.find((a) => a.id === id)
    if (!a) return
    pick([id])
    if (a.kind === 'file') {
      if (a.asset?.missing) notify(tr('Relink the asset first.'))
      else if (desktop) void openExternal(a)
      else void exportAsset(a)
      return
    }
    if (a.kind === 'box') enterBox(a.id)
    else if ((editLocked || a.locked) && a.kind !== 'link') focus([a])
    else if (a.kind === 'markdown' || a.kind === 'mindmap') docs.start(a)
    else if (a.kind === 'text') beginText(a, a)
    else if (isLine(a) && !a.crop) editCaption(a.id)
    else if (a.kind === 'link') visit(a.src)
    else if (a.kind === 'image' || a.kind === 'video' || a.kind === 'audio' || a.kind === 'model') {
      if (a.asset?.missing) void importFiles(undefined, undefined, a.id)
      else focus([a])
    } else if (a.kind === 'ink' || a.kind === 'shape') {
      M('stroke')
    } else focus([a])
  }
  const extracting = useRef(false)
  const [sampling, setSampling] = useState(false)
  const sampleTarget = useRef({
    board,
    folder,
    busy,
    modal,
    editLocked,
    draft,
    picker,
    items,
    view,
    change,
    pick,
    focus,
    ah,
  })
  sampleTarget.current = {
    board,
    folder,
    busy,
    modal,
    editLocked,
    draft,
    picker,
    items,
    view,
    change,
    pick,
    focus,
    ah,
  }
  async function sampleColors(a: Item) {
    const src = source(a)
    if (!src || extracting.current) return
    extracting.current = true
    const hint = window.setTimeout(() => setSampling(true), 450)
    let timer = 0
    try {
      const palette = await Promise.race([
        extract(src, a.crop, a.flip, options.paletteSize),
        new Promise<never>((_, reject) => {
          timer = window.setTimeout(() => reject(Error('timeout')), 8000)
        }),
      ])
      const current = sampleTarget.current
      if (
        current.folder !== folder ||
        current.board !== board ||
        current.busy ||
        current.modal ||
        current.editLocked ||
        current.draft ||
        current.picker ||
        gesture.current
      )
        return
      const bar = item(
        'palette',
        a.name + tr(' Palette'),
        rect(a.x, a.y + a.h + 12 / view.z, a.w, clamp(a.w * 0.12, 24 / view.z, 60 / view.z)),
        { palette },
      )
      current.change([...current.items, bar])
      current.pick([bar.id])
      const at = display(bar, current.view)
      if (at.x < 56 || at.x + at.w > sizeRef.current.w - 8 || at.y < 30 || at.y + at.h > current.ah - 52)
        current.focus([a, bar], current.view.z)
    } catch {
      notify(tr('Could not read colors. Check the image or use a local file.'))
    } finally {
      clearTimeout(timer)
      clearTimeout(hint)
      extracting.current = false
      setSampling(false)
    }
  }
  // The empty key is the original canvas. Only inactive tabs need a snapshot.
  function showBoxTab(
    key: string,
    close?: string,
    next = board.items,
    select?: string[],
    parent?: string,
    position?: BoxPosition,
  ) {
    const positions = new Map(boxViews?.positions)
    if (position) positions.set(key, position)
    const from = boxViews?.active ?? ''
    if (key === from && close === undefined) return
    if (close !== undefined) positions.delete(close)
    for (const id of positions.keys()) if (id && id !== key && !boxes.has(id)) positions.delete(id)
    if (key !== from) {
      importer.cancel()
      cancelClick()
      dismiss()
      if (from !== close && (!from || boxes.has(from)))
        positions.set(from, {
          scope: folder?.id,
          view,
          fit: isFit.current,
          w: aw,
          h: ah,
          back: returnViews.current,
          ids,
        })
      const saved = positions.get(key)
      const restore =
        saved &&
        (!saved.scope ||
          boxes.has(saved.scope) ||
          (position && next.some((a) => a.kind === 'box' && a.id === saved.scope))) &&
        (!select || saved.scope === parent)
      const target = restore ? saved.scope : key || parent
      const roots = next.filter((i) => i.parent === target && !i.hidden)
      const list =
        expanded.size && next === board.items ? inlineBoxes(roots, contents, expanded, target).level : roots
      const picked = restore && saved.ids.length ? new Set(saved.ids) : undefined
      setScope(target)
      T('select')
      S(select ?? (picked ? list.filter((a) => picked.has(a.id)).map((a) => a.id) : []))
      returnViews.current = restore ? saved.back : new Map()
      isFit.current = restore ? saved.fit : true
      V(
        restore && (!saved.fit || (aw === saved.w && ah === saved.h))
          ? { ...saved.view, x: saved.view.x + (aw - saved.w) / 2, y: saved.view.y + (ah - saved.h) / 2 }
          : fitCanvas(list, aw, ah, 1.28),
      )
      positions.set(key, undefined)
    }
    setBoxViews(positions.size > 1 ? { active: key, positions } : undefined)
  }
  function closeBoxTab(key: string) {
    if (!boxViews || !key || !tabs.prepare()) return
    const keys = [...boxViews.positions.keys()]
    const next = boxViews.active === key ? keys[keys.indexOf(key) - 1] : boxViews.active
    showBoxTab(next ?? '', key)
  }
  useLayoutEffect(() => {
    if (!boxViews) return
    // Deleting or undoing a Box can also remove all of its nested tabs.
    const removed = [...boxViews.positions.keys()].find((key) => key && !boxes.has(key))
    if (removed) showBoxTab(boxes.has(boxViews.active) ? boxViews.active : '', removed)
  }, [boxes, boxViews])
  function openBox(a: Item, mode: BoxOpenMode = options.boxOpen) {
    if (viewer || mode === 'page') return enterBox(a.id)
    if (mode === 'tab') {
      if (!tabs.focusBox(tabs.active, a.id)) showBoxTab(a.id)
      return
    }
    pick([a.id])
    const next = new Map(expanded)
    if (next.has(a.id)) next.delete(a.id)
    else {
      next.set(a.id, bounds((contents.get(a.id) ?? []).filter((child) => !child.hidden)))
      // Leave room for the first row of content without changing the zoom.
      const r = display(a, view)
      const dy = Math.min(0, ah - r.y - r.h - 196)
      if (dy < 0) {
        isFit.current = false
        V({ ...view, y: view.y + dy })
      }
    }
    if (editLocked) expandLocked(next)
    else
      commit({
        ...board,
        items: board.items.map((item) =>
          item.id === a.id ? { ...item, expandedBounds: next.get(a.id) } : item,
        ),
      })
  }
  function doubleClickBox(a: Item) {
    openBox(a, expanded.has(a.id) ? 'expand' : options.boxOpen)
  }
  function enterBox(parent?: string, next = board.items, select: string[] = []) {
    if (folder && boxViews?.active === folder.id && parent === folder.parent) {
      const dest = parent && boxViews.positions.has(parent) ? parent : ''
      return showBoxTab(dest, undefined, next, select, parent)
    }
    importer.cancel()
    cancelClick()
    const leaving = folder && parent === folder.parent
    const prior = leaving ? returnViews.current.get(folder.id) : undefined
    if (leaving) returnViews.current.delete(folder.id)
    else if (parent)
      returnViews.current.set(parent, { parent: folder?.id, view, fit: isFit.current, w: aw, h: ah })
    setScope(parent)
    dismiss()
    S(select)
    T('select')
    if (prior && prior.parent === parent) {
      isFit.current = prior.fit
      V({ ...prior.view, x: prior.view.x + (aw - prior.w) / 2, y: prior.view.y + (ah - prior.h) / 2 })
      return
    }
    isFit.current = true
    V(
      fitCanvas(
        visibleItems(next, parent, lockedExpansion),
        aw,
        ah,
        1.28,
      ),
    )
  }
  const panWhenLocked = !viewer && editLocked && options.panWhenLocked && tool === 'select'
  const placing = tool === 'palette' || tool === 'markdown' || tool === 'mindmap' ? tool : undefined
  const awaitingPlacement =
    tool === 'eyedropper' ||
    !!placing ||
    tool === 'box' ||
    ((tool === 'sticky' || tool === 'text') && !draft) ||
    toolsStyle
  const boxPreview = useRef<HTMLDivElement>(null)
  // An inline editor can unmount the ghost. Don't show it over the newly
  // created item when editing ends, even if the pointer is still there.
  const previewAt = useRef<Point | undefined>(undefined)
  function movePreview(pos?: Point) {
    previewAt.current = pos
    const ghost = boxPreview.current
    if (!ghost) return
    ghost.hidden = !pos
    if (pos) {
      ghost.style.left = pos.x + 'px'
      ghost.style.top = pos.y + 'px'
    }
  }
  const packBox = useRef(false)
  function requestBox(pack = false) {
    if (editLocked) return
    packBox.current = pack
    dismiss()
    cancelClick()
    if (!pack) S([])
    T('box')
  }
  function nextBoxName() {
    let i = 1
    while (layerItems.some((a) => a.name === 'Box ' + i)) i++
    return 'Box ' + i
  }
  function placeBox(p: Point) {
    if (editLocked) return
    const pack = packBox.current
    const name = nextBoxName()
    const at = world(p, view)
    const box = item(
      'box',
      name,
      rect(
        at.x - 100 * placementScale,
        at.y - 66 * placementScale,
        200 * placementScale,
        132 * placementScale,
      ),
      {
        parent: folder?.id,
        color: defaults.box,
      },
    )
    const next = [...board.items, inline.local({ ...box, parent: inline.at(at) })]
    commit({ ...board, items: pack ? transfer(next, inline.rootsOnly(idSet), box.id) : next })
    selectPlaced(box.id, !pack && options.continuousTools)
    movePreview()
    setRename({ where: 'canvas', id: box.id, name })
    const r = display(box, view)
    if (r.x < 0 || r.y < 0 || r.x + r.w > aw || r.y + r.h > ah || previewScale < 0.28 || previewScale > 3)
      focus([box], 1.28)
  }
  function moveInto(dest?: string) {
    const next = transfer(board.items, inline.rootsOnly(idSet), dest)
    if (next === board.items) return
    commit({ ...board, items: next })
    if (folder && dest === folder.parent)
      enterBox(
        dest,
        next,
        selected.filter((i) => !i.locked).map((i) => i.id),
      )
    else pick(dest ? [dest] : [])
  }
  function startRename(a: Item) {
    if (a.locked || editLocked) return
    const row = Array.from(document.querySelectorAll<HTMLElement>('[data-row]')).find(
      (r) => r.dataset.row === a.id,
    )
    if (row) row.scrollIntoView({ block: 'nearest' })
    else if (!intersects(display(a, view), rect(0, 25, aw, ah - 25))) focus([a], 1.28)
    setRename({ where: row ? 'list' : 'canvas', id: a.id, name: a.name })
  }
  function finishName(name?: string) {
    setRename(undefined)
    if (!renaming || !name) return
    const { where, id } = renaming
    if (where === 'project') {
      commit({ ...board, name })
      return
    }
    if (where === 'group') {
      const old = JSON.parse(id) as string[]
      const next = [...old.slice(0, -1), name]
      if (paths.has(JSON.stringify(next)))
        return notify(tr('A group with this name already exists at this level'))
      change(
        layerItems.map((a) => {
          const p = groupPath(a)
          return under(p, old) ? withGroup(a, [...next, ...p.slice(old.length)]) : a
        }),
      )
    } else change(items.map((a) => (a.id === id ? { ...a, name } : a)))
  }
  function reorder(members: string[], slot: Slot, from?: string[]) {
    if (editLocked) return
    const next = moveLayers(layerItems, members, slot, from)
    if (next === layerItems) return
    change(next)
    if (order.sort !== 'order') setOrder({ ...order, sort: 'order', reverse: false })
    pick(members)
  }
  function joinGroup(members: string[], to: string[], from?: string[]) {
    const next = regroup(layerItems, members, to, from)
    if (next === layerItems) return
    change(next)
    pick(members)
  }
  const paths = useMemo(() => {
    const paths = new Map<string, string[]>()
    for (const a of layerItems) {
      const path = groupPath(a)
      for (let n = 1; n <= path.length; n++) {
        const prefix = path.slice(0, n)
        paths.set(JSON.stringify(prefix), prefix)
      }
    }
    return paths
  }, [layerItems])
  function freshGroup(members: string[], nest: boolean) {
    if (members.some((id) => lockedItems.has(id))) return
    let i = 1
    while (paths.has(JSON.stringify([tr('Group ') + i]))) i++
    const name = tr('Group ') + i
    const next = layerItems.map((a) =>
      members.includes(a.id) ? withGroup(a, [name, ...(nest ? groupPath(a) : [])]) : a,
    )
    if (next.some((a) => groupPath(a).length > 96)) return
    change(next)
    pick(members)
  }
  function groupChoices(members: string[], from?: string[]): Command[] {
    const choices: Command[] = [
      [tr('Create new group'), () => freshGroup(members, !!from), '', false, 'group'],
    ]
    const existing: Command[] = Array.from(paths.values())
      .filter((p) => !from || !under(p, from))
      .map((path) => [
        path.join(' / ').replaceAll('\t', ' '),
        () => joinGroup(members, path, from),
        '',
        false,
        'folder',
      ])
    if (existing.length) choices.push(null, ...existing)
    return choices
  }
  function shiftLayers(set: Set<string>, action: LayerAction) {
    const next = layerCommand(layerItems, set, action)
    if (next === layerItems || editLocked) return
    change(next)
    if (order.sort !== 'order') setOrder({ ...order, sort: 'order', reverse: false })
  }
  function layerMenu(set: Set<string>): Command {
    const canUp = layerCommand(layerItems, set, 'raise') !== layerItems
    const canDown = layerCommand(layerItems, set, 'lower') !== layerItems
    return [
      tr('Layer order'),
      [
        [tr('Bring to front'), () => shiftLayers(set, 'front'), '', !canUp, 'front'],
        [tr('Bring forward'), () => shiftLayers(set, 'raise'), '', !canUp, 'up'],
        [tr('Send backward'), () => shiftLayers(set, 'lower'), '', !canDown, 'down'],
        [tr('Send to back'), () => shiftLayers(set, 'back'), '', !canDown, 'back'],
      ],
      '',
      !canUp && !canDown,
      'layers',
    ]
  }
  function folderMenu(members: string[], path: string[], at: Point) {
    pick(members)
    if (editLocked) {
      menus.popup(
        [
          [tr('Fit selection'), () => focus(items.filter((a) => members.includes(a.id))), 'F', false, 'fit'],
          lockRow,
        ],
        at,
      )
      return
    }
    if (members.some((id) => lockedItems.has(id))) {
      menus.popup(
        [
          [tr('Fit selection'), () => focus(items.filter((a) => members.includes(a.id))), 'F', false, 'fit'],
          [
            tr('Unlock'),
            () => toggleItemLock(members.filter((id) => lockedItems.has(id))),
            '',
            false,
            'unlock',
          ],
        ],
        at,
      )
      return
    }
    const index = path.length - 1
    menus.popup(
      [
        [
          tr('Rename group'),
          () => setRename({ where: 'group', id: JSON.stringify(path), name: path[index] }),
          '',
          false,
          'edit',
        ],
        layerMenu(new Set(members)),
        [tr('Add to group'), groupChoices(members, path), '', false, 'folder'],
        ...(index
          ? [[tr('Move to top level'), () => joinGroup(members, [], path), '', false, 'out'] as Command]
          : []),
        [
          tr('Ungroup'),
          () =>
            change(
              layerItems.map((a) => {
                const p = groupPath(a)
                return under(p, path)
                  ? withGroup(
                      a,
                      p.filter((_, i) => i !== index),
                    )
                  : a
              }),
            ),
          '',
          false,
          'ungroup',
        ],
        null,
        [tr('Fit selection'), () => focus(items.filter((a) => members.includes(a.id))), 'F', false, 'fit'],
      ],
      at,
    )
  }
  async function refitModels() {
    if (editLocked || busy) return
    const target = selected.filter((a) => a.kind === 'model' && !a.locked && a.asset && !a.asset.missing)
    if (!target.length) return
    setBusy(tr('Fit model bounds'))
    try {
      const { measureModel } = await import('./studio.ts')
      const next: Item[] = []
      for (const a of target) next.push(fitModel(a, await measureModel(a.asset!, source(a)!, a.pose)))
      change(merge(items, next))
    } catch (e) {
      error(e)
    } finally {
      setBusy('')
    }
  }
  function act(action: Action) {
    dismiss()
    if (!one || editLocked) return
    if (allLocked && !['focus', 'duplicate', 'lock', 'extract', 'hide'].includes(action)) return

    switch (action) {
      case 'box':
        requestBox(true)
        break
      case 'gray': {
        const gray = !selected.filter((i) => !i.locked && i.kind === 'image').every((i) => i.grayscale)
        change(
          items.map((i) =>
            idSet.has(i.id) && !i.locked && i.kind === 'image' ? { ...i, grayscale: gray } : i,
          ),
        )
        break
      }
      case 'light':
        if (one.kind === 'model' && !one.locked)
          patch({ light: { ...(one.light ?? defaultLight), unlit: !one.light?.unlit } })
        break
      case 'fitModel':
        void refitModels()
        break
      case 'resetPose':
        if (one.kind === 'model' && !one.locked && one.pose) patch({ pose: undefined })
        break
      case 'extract':
        void sampleColors(one)
        break
      case 'focus':
        focus(selected)
        break
      case 'rename':
        startRename(one)
        break
      case 'delete': {
        const remain = selected.filter((a) => a.locked)
        if (remain.length) notify(tr('Locked assets were kept'))
        if (remain.length < selected.length) {
          const removed = new Set(
            subTree(board.items, new Set(selected.filter((a) => !a.locked).map((a) => a.id))).map(
              (a) => a.id,
            ),
          )
          commit({ ...board, items: board.items.filter((a) => !removed.has(a.id)) })
        }
        S(remain.map((a) => a.id))
        break
      }
      case 'duplicate': {
        const copies = copyTree(board.items, inline.rootsOnly(idSet), 28 / view.z, (from, to) => {
          if (from.kind === 'pdf' || from.kind === 'markdown')
            playheads.forItem(to).update(playheads.forItem(from).position, true)
        })
        if (copies.some(hasCut)) {
          void duplicateCut(copies)
          break
        }
        commit({ ...board, items: [...board.items, ...copies] })
        S(
          copies
            .filter((a) => a.parent === folder?.id || (a.parent && inline.panels.has(a.parent)))
            .map((a) => a.id),
        )
        break
      }
      case 'hide':
        setLayerVisibility([...inline.rootsOnly(idSet)], false)
        break
      case 'lock':
        toggleItemLock(ids)
        break
      case 'front':
      case 'back':
      case 'raise':
      case 'lower':
        shiftLayers(idSet, action)
        break
      case 'flip':
        change(
          merge(
            items,
            selected.map((a) => (!a.locked && a.kind === 'image' ? { ...a, flip: !a.flip } : a)),
          ),
        )
        break
      case 'group': {
        if (hasLocked) return
        if (one.group && selected.every((a) => a.group === one.group))
          change(items.map((a) => (idSet.has(a.id) ? withGroup(a, groupPath(a).slice(1)) : a)))
        else freshGroup(ids, true)
        break
      }
      case 'edit':
        inspect(one.id)
        break
      case 'relink':
        void importFiles(undefined, undefined, one.id)
        break
    }
  }
  function grouped(list: Item[], alt = false) {
    const groups = new Set(list.filter((a) => a.group).map((a) => JSON.stringify([a.parent, a.group])))
    return !groups.size || alt
      ? list.map((a) => a.id)
      : items
          .filter((a) => (a.group && groups.has(JSON.stringify([a.parent, a.group]))) || list.includes(a))
          .map((a) => a.id)
  }
  function local(e: { clientX: number; clientY: number }) {
    const r = area.current!.getBoundingClientRect()
    return pt(e.clientX - r.left, e.clientY - r.top)
  }
  function hit(e: PE<HTMLDivElement>) {
    const target = e.target as HTMLElement
    return (
      target.closest<HTMLElement>('[data-crop-item]')?.dataset.cropItem ??
      target.closest<HTMLElement>('[data-item]')?.dataset.item
    )
  }
  function topicGesture(a: Item | undefined, el: Element, p?: Point, twice = false) {
    if (
      a?.kind !== 'mindmap' ||
      a.locked ||
      a.group ||
      editLocked ||
      tool !== 'select' ||
      space ||
      draft ||
      !el.closest('[data-topic]') ||
      (idSet.has(a.id) && ids.length > 1)
    )
      return false
    if (!docs.topic(a, el, p, twice)) return false
    // The root is the handle for the entire map. Children drag individual branches.
    if (p && el.closest('[data-topic="0"]') && !el.closest('[data-add],[data-fold]')) {
      const ids = [a.id]
      gesture.current = {
        type: 'move',
        start: p,
        v: view,
        ids,
        items: level,
        add: [],
        snap: snapGroup(level, ids, pinLabels),
      }
    }
    cancelClick()
    dismiss()
    S([a.id])
    return true
  }
  const lineTool = tool === 'line' || tool === 'arrow'
  const hoverNotes = useMemo(() => level.filter((a) => a.paper && !a.locked), [level])
  function hoverPorts(e: PE<HTMLDivElement>, point: Point) {
    if (
      editLocked ||
      draft ||
      space ||
      caption ||
      !(lineTool || tool === 'select') ||
      e.pointerType === 'touch'
    ) {
      if (nearby) showPorts(undefined)
      return
    }
    if ((e.target as Element).closest('[data-branch]')) return
    if (!lineTool && !hoverNotes.length && !nearby) return
    const next = nearestPort(
      lineTool ? level : hoverNotes,
      world(point, view),
      view.z,
      undefined,
      undefined,
      !lineTool,
    )
    if (
      next?.target !== nearby?.target ||
      next?.side !== nearby?.side ||
      (lineTool && nearby?.snap !== next?.snap)
    )
      showPorts(next)
  }
  function trace(start: PendingLine, p: Point, shift: boolean, v = view) {
    const at = world(p, v)
    const style = start.branch ? defaults.branch : defaults[start.kind]
    return traceLine(start, at, v.z, level, style, shift, inline.at(at), options.scalePlacement ? 1 / v.z : 1)
  }
  function finishBranch(g: Gesture, start: LineStart, cursor: Point) {
    const source = g.items.find((a) => a.id === start.source?.id)
    if (!source) return
    // Only a drag released on another port connects immediately. Recheck the
    // release position, since the last preview may be a pointer event behind.
    if (g.moved) {
      const { line } = trace(start, cursor, false, g.v)
      if (line.endAnchor) {
        commit({ ...board, items: [...board.items, inline.local(line)] })
        pick([line.id])
        return
      }
    }
    // The source already includes wrapping and corner scaling in board units.
    const scale = textScale(source)
    const { w, h } = source
    const note = stickyItem(
      { ...start.from, w, h, textScale: scale },
      {
        ...defaults.sticky,
        paper: source.paper,
        weight: source.weight ?? defaults.sticky.weight,
        family: source.family ?? defaults.sticky.family,
      },
    )
    note.fixedPaperWidth = source.fixedPaperWidth
    note.paperMin = { w: w / scale, h: h / scale }
    note.parent = source.parent
    S([])
    setPendingLine({ ...start, cursor, note })
  }
  function placeConnection(p: Point, shift = false) {
    if (!pendingLine || editLocked) return
    const { line, note, visible } = trace(pendingLine, p, shift)
    if (!visible && !note) return
    setPendingLine(undefined)
    showPorts(undefined)
    if (note) {
      commit({ ...board, items: [...board.items, inline.local(line), inline.local(note)] })
      beginText(note, note)
    } else {
      commit({ ...board, items: [...board.items, inline.local(line)] })
      selectPlaced(line.id)
    }
  }
  function down(e: PE<HTMLDivElement>) {
    if (viewer || gesture.current || busy || modal) return
    showPorts(undefined)
    if (e.button !== 2 && (e.target as HTMLElement).closest('.draft')) return
    if (pendingLine && !space && e.button === 0) {
      e.preventDefault()
      cancelClick()
      placeConnection(local(e), e.shiftKey)
      return
    }
    if (tool === 'eyedropper' && !space && e.button === 0) {
      e.preventDefault()
      dismiss()
      cancelClick()
      e.currentTarget.setPointerCapture(e.pointerId)
      colorSampler.current?.start(e.currentTarget, local(e), e.pointerType === 'touch')
      return
    }
    if (e.altKey && tool === 'select' && !space && !draft && !editLocked && e.button <= 2) {
      const target = e.target as HTMLElement
      const a =
        items.find((a) => a.id === hit(e)) ??
        (target.closest('.corner,.shapeHandle') && selected.length === 1 ? one : undefined)
      const edge =
        a && (canCrop(a) || a.kind === 'markdown') && e.button === 0
          ? target.dataset.edge ||
            (a.kind === 'markdown' && target.dataset.corner !== undefined
              ? ['nw', 'ne', 'sw', 'se'][+target.dataset.corner]
              : edgeAt(local(e), display(a, view)))
          : ''
      if (
        a &&
        (edge || (a.kind === 'model' && !a.asset?.missing)) &&
        !a.locked &&
        !(e.target as HTMLElement).closest('button,input')
      ) {
        e.preventDefault()
        dismiss()
        cancelClick()
        S([a.id])
        gesture.current = {
          type: a.kind === 'markdown' ? 'noteResize' : edge ? 'crop' : 'orbit',
          edge,
          button: e.button,
          start: local(e),
          v: view,
          items: level,
          ids: [a.id],
          add: [],
        }
        e.currentTarget.setPointerCapture(e.pointerId)
        return
      }
    }
    if (e.button === 2) {
      e.preventDefault()
      cancelClick()
      // Decide on release so a right drag always pans without cancelling the tool.
      dismiss()
      const start = local(e)
      gesture.current = {
        type: 'pan',
        start,
        v: view,
        items: level,
        ids,
        add: [],
        rightClickUntil: performance.now() + 350,
        target: hit(e) ?? ((e.target as HTMLElement).closest('.frame,.shapeHandle') ? ids[0] : undefined),
        alternate: e.altKey,
      }
      e.currentTarget.setPointerCapture(e.pointerId)
      return
    }
    if ((placing || tool === 'box') && !space && e.button === 0) {
      e.preventDefault()
      if (placing) placeObject(placing, local(e))
      else placeBox(local(e))
      return
    }
    const row = (e.target as Element).closest<HTMLButtonElement>('.pinInfo button.colorValue')
    if (!row && (e.target as HTMLElement).closest('button,textarea,input,.seek')) return
    if (draft) {
      finishText()
      return
    }
    const p = local(e),
      a = items.find((a) => a.id === hit(e)),
      handle = (e.target as HTMLElement).dataset.handle,
      corner = (e.target as HTMLElement).dataset.corner,
      paperEdge = (e.target as HTMLElement).dataset.paperEdge
    const add = e.shiftKey || e.ctrlKey || e.metaKey
    if (!add && !e.altKey && e.button === 0 && topicGesture(a, e.target as Element, p)) {
      e.preventDefault()
      const topic = (e.target as Element).closest('[data-topic]')
      topic?.setPointerCapture(e.pointerId)
      return
    }
    dismiss()
    const g: Gesture = {
      type: 'box',
      start: p,
      v: view,
      ids,
      items: level,
      add: add ? ids : [],
    }
    if (row && e.button === 0 && !space && tool === 'select' && !add) {
      // Capture on the node below. Only a completed click activates the button.
      e.preventDefault()
      g.copyRow = row
    }
    if (e.button === 1 || space || tool === 'pan') {
      g.type = 'pan'
    } else if (panWhenLocked && e.button === 0) {
      // Do not change the selection until release. A drag should leave the
      // previously selected objects and the project itself untouched.
      g.type = 'pan'
      const all = a ? grouped([a], e.altKey) : []
      g.clickIds = !a
        ? g.add
        : !add
          ? all
          : idSet.has(a.id)
            ? ids.filter((id) => !all.includes(id))
            : [...new Set([...ids, ...all])]
      if (a?.kind === 'video' && !add && !e.altKey && options.videoClick && idSet.has(a.id))
        g.video = (e.target as Element).closest<HTMLElement>('[data-item]') ?? undefined
    } else if (tool === 'sticky') {
      e.preventDefault()
      g.type = 'sticky'
    } else if (tool === 'text') {
      e.preventDefault()
      beginText(world(p, view))
      return
    } else if (Object.hasOwn(shapes, tool) || (e.target as HTMLElement).closest('[data-branch]')) {
      g.type = 'shape'
      const branch = (e.target as HTMLElement).closest<HTMLElement>('[data-branch]')
      const source = branch && level.find((a) => a.id === branch.dataset.source && a.paper && !a.locked)
      const from = world(p, view)
      if (branch && source) {
        const side = branch.dataset.branch as Side
        g.line = {
          kind: 'arrow',
          id: uid(),
          from: port(source, side),
          source: { id: source.id, side },
          branch: true,
        }
        e.preventDefault()
      } else {
        const near = lineTool ? nearestPort(level, from, view.z) : undefined
        g.line = {
          kind: tool as keyof typeof shapes,
          id: uid(),
          from: near?.snap ? near.point : from,
          source: anchorFor(near),
        }
      }
    } else if (tool === 'pen') {
      g.type = 'pen'
      // Restrict live smoothing to about two screen pixels in writing mode.
      // The second pass works at letter scale, after the stroke is complete.
      const stabilization = writingEnabled ? Math.min(30, options.stabilization) : options.stabilization
      g.pen = beginStroke(world(p, view), defaults.pen, stabilization, view.z, placementScale)
      preview([...items, g.pen.draw()])
    } else if (tool === 'erase') {
      g.type = 'erase'
      if (a?.kind === 'ink' && !a.locked) {
        g.ids = [a.id]
        preview(items.filter((b) => b.id !== a.id))
      } else g.ids = []
    } else if (handle !== undefined && one?.kind === 'shape' && !one.locked) {
      g.type = 'reshape'
      g.corner = +handle
    } else if (paperEdge && selected.length === 1 && one.paper && !one.locked && !editLocked) {
      g.type = 'noteResize'
      g.edge = paperEdge
      g.ids = [one.id]
      showPorts(undefined)
    } else if (corner !== undefined) {
      g.type = 'resize'
      g.corner = +corner
    } else if (a) {
      const all = grouped([a], e.altKey)
      if (add) {
        const next = ids.includes(a.id) ? ids.filter((id) => !all.includes(id)) : [...new Set([...ids, ...all])]
        if (e.ctrlKey || e.metaKey || e.altKey || editLocked) {
          S(next)
          return
        }
        // A Shift-click toggles membership on release. Crossing the drag
        // threshold instead moves the original selection or the hit object.
        g.clickIds = next
        g.ids = ids.includes(a.id) ? ids : all
      } else {
        if (ids.includes(a.id) && ids.length > all.length && !e.altKey)
          multiClick.current = { id: a.id, ids, time: performance.now() }
        if (a.kind === 'video' && options.videoClick && !e.altKey && idSet.has(a.id))
          g.video = (e.target as HTMLElement).closest<HTMLElement>('[data-item]') ?? undefined
        if (a.kind === 'box' && (e.target as HTMLElement).closest('[data-box-label]')) g.boxLabel = a
        g.clickIds = all
        g.ids = ids.includes(a.id) && !e.altKey ? ids : all
        S(g.ids)
      }
      g.type = 'move'
    } else S(g.add)
    if (g.type === 'move' || g.type === 'resize' || g.type === 'reshape')
      g.snap = snapGroup(g.items, g.ids, pinLabels)
    gesture.current = g
    // A pan can unmount the node under the original pointer.
    const capture =
      g.type === 'pan' && !g.clickIds
        ? e.currentTarget
        : ((e.target as HTMLElement).closest<HTMLElement>('[data-swatch],[data-item],[data-paper-edge]') ??
          e.currentTarget)
    capture.setPointerCapture(e.pointerId)
  }
  function resizedNote(g: Gesture, p: Point) {
    const a = g.items.find((a) => a.id === g.ids[0])!
    const dx = (p.x - g.start.x) / g.v.z
    const next = a.paper
      ? resizePaper(a, g.edge!, dx)
      : resizeNote(a, g.edge!, dx, (p.y - g.start.y) / g.v.z)
    return merge(g.items, [next])
  }
  function moveResult(g: Gesture, p: Point, shift: boolean) {
    const group = g.snap!
    const z = g.v.z
    const at = world(p, g.v)
    const moving = inline.rootsOnly(group.ids)
    if (g.pinDrag === undefined && area.current)
      g.pinDrag = startPinDrag(area.current, g.items, moving, g.v)
    const parent = inline.at(at, moving)
    // Do not drop onto a closed folder hidden behind another Box's canvas.
    const target = group.boxes.find(
      (a) => a.parent === parent && !inline.within(a.parent, moving) && intersects(a, rect(at.x, at.y, 0, 0)),
    )
    const snap = snapMove(
      group.frame,
      pt((p.x - g.start.x) / z, (p.y - g.start.y) / z),
      !target && options.snapObjects !== shift ? group.others : [],
      z,
      !target && options.snapGrid ? gridStep(canvas.pitch, z) : 0,
    )
    return {
      target: target?.id,
      highlight: target?.id ?? (parent !== folder?.id ? parent : undefined),
      drop: inline.panels.size ? { ids: moving, parent } : undefined,
      guides: snap.guides,
      items: g.items.map((a) =>
        moving.has(a.id)
          ? {
              ...a,
              x: a.x + snap.delta.x,
              y: a.y + snap.delta.y,
              ...(isLine(a) && moving.size === 1 ? { startAnchor: undefined, endAnchor: undefined } : {}),
            }
          : a,
      ),
    }
  }
  function queueMove(g: Gesture, p: Point, shift: boolean) {
    // Coalesce high-frequency input, then paint the latest position before
    // this frame is presented, including the Box highlight and snap guides.
    g.movePoint = { x: p.x, y: p.y, shift }
    if (g.moveFrame === undefined)
      g.moveFrame = requestAnimationFrame(() => {
        g.moveFrame = undefined
        if (gesture.current !== g) return
        const point = g.movePoint!
        const next = moveResult(g, point, point.shift)
        const pins = !next.target ? g.pinDrag?.(next.items) : undefined
        pins?.pending?.then((apply) => {
          if (gesture.current === g && g.movePoint === point) preview(apply(pins.items))
        })
        flushSync(() => {
          drag(true)
          highlightBox(next.highlight)
          setGuides(next.guides)
          preview(pins?.items ?? next.items)
        })
      })
  }
  function shiftMove(held: boolean) {
    const g = gesture.current
    // Recompute the guides even if the pointer stays still.
    if (g?.movePoint && g.movePoint.shift !== held) queueMove(g, g.movePoint, held)
  }
  function move(e: PE<HTMLDivElement>) {
    const g = gesture.current,
      p = local(e)
    if (!g) {
      if (pendingLine) {
        setPendingLine({ ...pendingLine, cursor: p, shift: e.shiftKey })
        return
      }
      hoverPorts(e, p)
      if (colorSampler.current) return colorSampler.current.move(p)
      docs.moveTopic(p, e.clientX, e.clientY)
      return
    }
    const dx = p.x - g.start.x,
      dy = p.y - g.start.y,
      z = g.v.z
    const selectPan = g.type === 'pan' && g.clickIds !== undefined
    const threshold = g.line?.branch ? 6 : g.rightClickUntil ? 5 : g.type === 'move' || selectPan ? 4 : 2
    if (g.type !== 'pen' && !g.moved && Math.hypot(dx, dy) < threshold) return
    if (!g.moved) {
      cancelClick()
      if (selectPan) e.currentTarget.setPointerCapture(e.pointerId)
      if (g.type === 'move' && g.ids !== ids) S(g.ids)
    }
    g.moved = true
    if (editLocked && g.type !== 'pan' && g.type !== 'box') return
    if (g.type === 'move') {
      if (!g.snap) return
      queueMove(g, p, e.shiftKey)
      return
    }
    drag(true)
    switch (g.type) {
      case 'noteResize':
        preview(resizedNote(g, p))
        break
      case 'crop':
      case 'orbit': {
        const a = g.items.find((a) => a.id === g.ids[0])!
        const full = uncrop(a)
        const next =
          g.type === 'crop'
            ? trimEdge(a, g.edge!, dx / z, dy / z, z)
            : g.button === 2
              ? { ...a, light: aimLight(a.light ?? defaultLight, dx, dy) }
              : { ...a, pose: orbit(a.pose ?? initialPose, g.button!, dx, dy, full.w * z, full.h * z) }
        preview(merge(g.items, [next]))
        break
      }
      case 'pan':
        if (pendingLine) setPendingLine({ ...pendingLine, cursor: p })
        isFit.current = false
        V({ ...g.v, x: g.v.x + dx, y: g.v.y + dy })
        break
      case 'sticky':
        setPaperRect(display(noteBounds(world(g.start, g.v), world(p, g.v)), g.v))
        break
      case 'shape': {
        const { line, near } = trace(g.line!, p, e.shiftKey, g.v)
        showPorts(near)
        preview([...g.items, line])
        break
      }
      case 'reshape':
      case 'resize': {
        const group = g.snap
        if (!group) break
        const delta = pt(dx / z, dy / z)
        const others = options.snapObjects ? group.others : []
        const step = options.snapGrid ? gridStep(canvas.pitch, z) : 0
        if (g.type === 'reshape') {
          const original = g.items.find((a) => a.id === g.ids[0])!
          const snapped = snapReshape(original, g.corner!, delta, e.shiftKey, others, z, step)
          if (isLine(original)) {
            const other = g.corner === 0 ? original.endAnchor : original.startAnchor
            const near = nearestPort(g.items, world(p, g.v), z, other?.id, { id: original.parent })
            showPorts(near)
            snapped.item = {
              ...snapped.item,
              [g.corner === 0 ? 'startAnchor' : 'endAnchor']: anchorFor(near),
            }
            if (near?.snap) snapped.guides = []
          }
          setGuides(snapped.guides)
          preview(merge(g.items, [snapped.item]))
          break
        }
        const { anchor, scale, guides } = snapResize(group.frame, g.corner!, delta, others, z, step)
        setGuides(guides)
        preview(
          g.items.map((a) =>
            group.ids.has(a.id)
              ? {
                  ...a,
                  x: anchor.x + (a.x - anchor.x) * scale,
                  y: anchor.y + (a.y - anchor.y) * scale,
                  ...scaleSize(a, scale),
                }
              : a,
          ),
        )
        break
      }
      case 'box': {
        outline(box(p, g.start))
        const selection = box(world(p, g.v), world(g.start, g.v))
        S([
          ...new Set([
            ...g.add,
            ...grouped(
              g.items.filter((a) =>
                a.colorPin ? intersects(itemFrame(a), selection) : marqueeHits(a, selection),
              ),
              e.altKey,
            ),
          ]),
        ])
        break
      }
      case 'pen': {
        const pen = g.pen!
        const points = e.nativeEvent.getCoalescedEvents?.() || []
        for (const q of points)
          pen.append(world(pt(p.x + q.clientX - e.clientX, p.y + q.clientY - e.clientY), g.v))
        pen.append(world(p, g.v))
        preview([...g.items, pen.draw()])
        break
      }
      case 'erase': {
        const a = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-item]')
          ?.dataset.item
        if (a && g.items.some((i) => i.id === a && i.kind === 'ink' && !i.locked)) {
          g.ids.push(a)
          preview(g.items.filter((i) => !g.ids.includes(i.id)))
        }
        break
      }
    }
  }
  function end(cancel = false, release?: Point, shift?: boolean) {
    if (!gesture.current && colorSampler.current) return colorSampler.current.end(cancel, release)
    if (docs.endTopic(cancel || !release)) return
    if (!gesture.current) return
    const g = gesture.current
    if (g.moveFrame !== undefined) cancelAnimationFrame(g.moveFrame)
    if (cancel && browser && g.type === 'box') S(g.ids)
    const rightClick =
      !cancel && !g.moved && g.rightClickUntil !== undefined && performance.now() <= g.rightClickUntil
    if (rightClick && pendingLine) {
      setPendingLine(undefined)
    } else if (rightClick && chosenTool !== 'select' && chosenTool !== 'pan') {
      if (draft) finishText()
      chooseTool(navigationTool.current)
    } else if (rightClick) {
      const a = g.items.find((i) => i.id === g.target)
      // Only the hit target chooses the menu. A blank click preserves selection.
      if (a) {
        T('select')
        if (!g.ids.includes(a.id)) S(grouped([a], g.alternate))
      }
      contextRequest.current = { p: g.start, onItem: !!a }
      setContextPending(true)
    }
    if (!cancel && !g.moved && g.clickIds) {
      S(g.clickIds)
      if (release) g.copyRow?.click()
      if (g.video) pendingClick(g.video)
      if (g.boxLabel && !g.boxLabel.locked && !editLocked) {
        const { id, name } = g.boxLabel
        const now = performance.now(),
          gap = now - lastBoxName.current.at
        if (lastBoxName.current.id === id && gap >= 450 && gap <= 1800) {
          setRename({ where: 'canvas', id, name })
          lastBoxName.current = { id: '', at: 0 }
        } else lastBoxName.current = { id, at: now }
      } else lastBoxName.current = { id: '', at: 0 }
    }
    if (g.type === 'sticky' && !cancel) {
      beginPaper(
        noteBounds(world(g.start, g.v), g.moved && release ? world(release, g.v) : undefined, placementScale),
      )
    } else if (g.line?.branch) {
      if (!cancel && release) finishBranch(g, g.line, release)
    } else if (!cancel && !g.moved && g.line && release) {
      // A press and drag still commits on release. A tap fixes the first end
      // in board coordinates while the pointer is free to pan or zoom.
      S([])
      setPendingLine({ ...g.line, cursor: release })
    } else if (g.movePoint && !cancel) {
      repositionQuick()
      // A release can arrive before the last preview, or across a Box boundary.
      const next = moveResult(g, release ?? g.movePoint, shift ?? g.movePoint.shift)
      if (next.target) moveInto(next.target)
      else {
        const pins = g.pinDrag?.(next.items)
        const moved = change(pins?.items ?? next.items, undefined, next.drop)
        // Finish an asynchronous read in the same undo step. Never overwrite
        // a later edit, tab change or undo with a stale result.
        if (moved && pins?.pending)
          pins.pending.then((apply) =>
            B((current) => (current === moved ? { ...current, items: apply(current.items) } : current)),
          )
      }
    } else if (g.type === 'noteResize' && g.moved && release && !cancel) {
      change(resizedNote(g, release))
    } else if (g.pen && !cancel) {
      if (release) g.pen.append(world(release, g.v))
      const ink = g.pen.draw()
      const next = change([...g.items, ink])
      if (next) S([ink.id])
      if (next && writingEnabled) {
        const batch = writing.current
        const ids = batch?.board === board ? batch.ids : new Set<string>()
        ids.add(ink.id)
        writing.current = { board: next, ids }
      }
    } else if (temp && !cancel) {
      const shape = temp.at(-1)!
      if (g.type === 'shape' && (shape.startAnchor || shape.endAnchor)) {
        const line = inline.local(shape)
        commit({ ...board, items: [...board.items, line] })
      } else change(temp)
      if (g.type === 'shape') selectPlaced(shape.id)
    }
    showPorts(undefined)
    setPaperRect(undefined)
    setGuides([])
    highlightBox(undefined)
    gesture.current = null
    preview(null)
    outline(null)
    drag(false)
  }
  function drop(data: File[] | string[], p?: Point) {
    if (viewer || projects?.loading) return
    if (projects && data[0] instanceof File && /\.goref$/i.test(data[0].name)) {
      requestOpen(data[0])
      return
    }
    if (tabs.busy || busy || modal || picker || draft || !data.length) return
    const first = data[0]
    if (tabs.enabled) {
      const files = data.filter((f) => /\.goref$/i.test(typeof f === 'string' ? f : f.name))
      if (files.length) {
        void tabs.openMany(files)
        return
      }
    }
    if (/\.goref$/i.test(typeof first === 'string' ? first : first.name)) guard(() => void openProject(first))
    else void importFiles(data, p)
  }

  function reloadLinked(target?: Item) {
    if (editLocked || !desktop) return
    const ids = new Set<string>()
    for (const a of target ? [target] : board.items) {
      if (a.asset && !a.locked && linked(a)) ids.add(a.asset.id)
    }
    if (ids.size) void importer.run({ at: mid, reload: [...ids] })
  }
  async function openExternal(a: Item) {
    if (busy) return
    setBusy(tr('Opening file…'))
    try {
      if (await openInDefaultApp(a, linked(a)))
        notify(tr('Opened a temporary copy. External edits won’t update this project.'))
    } catch (e) {
      error(e)
    } finally {
      setBusy('')
    }
  }
  async function runExport(task: () => Promise<boolean>) {
    if (busy) return
    dismiss()
    D('')
    setBusy(tr('Exporting assets'))
    try {
      if (await task()) notify(tr('Export complete'))
    } catch (e) {
      error(e)
    } finally {
      setBusy('')
    }
  }
  function exportMenu(): Command {
    const choices: Command[] = [
      [
        tr('Export separately…'),
        () => void runExport(() => exportSeparate(selected, canvas, board.name, encodeWeb)),
        '',
        !one,
        'folder',
      ],
      [tr('Export as one image…'), () => modalOpen('exportSelection'), '', !one, 'image'],
      [tr('Export area…'), () => modalOpen('pickRegion'), '', !items.length, 'selectAll'],
    ]
    return [tr('Export'), choices, '', !items.length, 'share']
  }
  async function exportAsset(a: Item) {
    if (busy) return
    setBusy(tr('Exporting assets'))
    try {
      await exportOne(a, canvas, encodeWeb)
    } catch (e) {
      error(e)
    } finally {
      setBusy('')
    }
  }
  async function duplicateCut(copies: Item[]) {
    setBusy(tr('Copying cropped area'))
    try {
      const out = await materialize(copies, canvas, encodeWeb)
      commit({ ...board, items: [...board.items, ...out.items] })
      S(
        out.items
          .filter((a) => a.parent === folder?.id || (a.parent && inline.panels.has(a.parent)))
          .map((a) => a.id),
      )
    } catch (e) {
      error(e)
    } finally {
      setBusy('')
    }
  }
  async function copyImage() {
    if (!one || busy || draft || renaming || gesture.current || pendingLine) return
    dismiss()
    setBusy(tr('Copying image'))
    try {
      if (!desktop && (!navigator.clipboard?.write || typeof ClipboardItem === 'undefined'))
        throw Error(tr('Could not copy image'))
      const { frame } = exportFrame(selected)
      const picture = renderPicture({ ...board, canvas }, selected, frame, {
        format: 'png',
        edge: options.copyEdge || clipboardEdge(frame),
        margin: 0,
        transparent: options.copyTransparent,
      })
      // Start the browser write in the original click/keypress, before any
      // asynchronous font, document or media rendering consumes user activation.
      const [{ file, width, height }] = await Promise.all([
        picture,
        desktop
          ? undefined
          : navigator.clipboard.write([new ClipboardItem({ 'image/png': picture.then(({ file }) => file) })]),
      ])
      const asset = await fromFile(file)
      const tree = [item('image', file.name, frame, { asset, naturalW: width, naturalH: height })]
      const token = uid()
      try {
        // Windows publishes a single PNG asset as both PNG and DIB. In-app
        // paste also gets only the flattened image at the original board size.
        if (desktop) await publish(tree, token)
        else webTransfer?.copy(tree)
      } catch (e) {
        await discard([asset])
        throw e
      }
      // A previous clipboard PNG might have been pasted, or still be in undo
      // history. Prune only media that is no longer referenced by any of them.
      const replacedMedia = clipboard.current?.tree.some((a) => a.asset)
      clipboard.current = { tree, token, project, ready: Promise.resolve(true) }
      if (replacedMedia) releaseUnusedMedia()
      setCanPaste(true)
      notify(tr('Image copied'))
    } catch (e) {
      if (e instanceof DOMException && e.name === 'NotAllowedError') notify(tr('Could not copy image'))
      else error(e)
    } finally {
      setBusy('')
    }
  }
  function copySelection() {
    if (!selected.length || draft || renaming || gesture.current) return
    dismiss()
    const tree = captureTree(board.items, inline.rootsOnly(idSet))
    const token = uid()
    const send = async (tree: Item[], key: string) => {
      if (!projects) return publish(tree, key)
      webTransfer?.copy(tree)
      await publish(tree, key).catch(() => {})
    }
    const task = tree.some(hasCut)
      ? materialize(tree, canvas, encodeWeb).then(async (out) => {
          if (clipboard.current?.token !== token) {
            await discard(out.generated)
            return
          }
          tree.splice(0, tree.length, ...out.items)
          try {
            await send(tree, token)
          } catch (e) {
            await discard(out.generated)
            throw e
          }
        })
      : send(tree, token)
    const ready = task
      .then(() => {
        setCanPaste(true)
        return true
      })
      .catch((e) => {
        error(e)
        return false
      })
    clipboard.current = { tree, token, project, ready }
  }
  const pasteHere = useRef<(tree: Item[] | Item, at: Point, destination: string, parent?: string) => void>(
    () => {},
  )
  pasteHere.current = (tree, at, destination, parent) => {
    if (
      busy ||
      draft ||
      renaming ||
      modal ||
      picker ||
      editLocked ||
      gesture.current ||
      tabs.busy ||
      destination !== project ||
      parent !== folder?.id
    )
      return
    // New clipboard content uses normal import sizing. Only copied GoRef
    // trees need their IDs, groups and hierarchy remapped.
    if (!Array.isArray(tree)) return add([tree], undefined, at)
    const target = inline.at(at)
    const origin = target && inline.panels.get(target)?.origin
    const { copies, roots } = pasteTree(
      tree,
      items,
      target,
      origin ? pt(at.x - origin.x, at.y - origin.y) : at,
    )
    commit({ ...board, items: [...board.items, ...copies] })
    pick(roots)
  }
  async function pasteCopied(p?: Point, fromEvent = false) {
    // Capture in the destination's coordinate system before waiting for the OS.
    const at = world(p ?? pasteAt(), view)
    const clip = clipboard.current
    if (clip) await clip.ready
    if (clip !== clipboard.current) return true
    try {
      let tree = clip?.tree
      if (desktop) {
        const result = await invoke<{ tree: string | null; keys: Record<string, string> } | null>(
          'paste_objects',
          {
            localToken: clip?.project === project ? clip.token : null,
          },
        )
        if (!result) {
          setCanPaste(false)
          if (!fromEvent) notify(tr('The clipboard changed. Press Ctrl + V to paste its new contents.'))
          if (clip === clipboard.current) clipboard.current = null
          return false
        }
        if (result.tree !== null) tree = rebindMedia(JSON.parse(result.tree), result.keys)
      } else if (webTransfer?.available) tree = await webTransfer.paste()
      else if (!clip || !(await clip.ready)) return false
      if (!tree) return false
      pasteHere.current(tree, at, project, folder?.id)
      return true
    } catch (e) {
      error(e)
      return true
    }
  }
  function keys(e: KeyboardEvent) {
    const k = e.key.toLowerCase(),
      ctrl = e.ctrlKey || e.metaKey
    if (projects?.loading) return
    if (viewer) {
      if (modal) return
      if (ctrl && k === 'o') {
        e.preventDefault()
        file.current?.click()
      } else if (k === '0' || k === 'f') focus()
      else if (k === 'escape' && folder) enterBox(folder.parent)
      else if (k === '+' || k === '=') zoomBy(1.25)
      else if (k === '-') zoomBy(0.8)
      return
    }
    const typing =
      e.target instanceof HTMLInputElement ||
      e.target instanceof HTMLTextAreaElement ||
      e.target instanceof HTMLSelectElement ||
      (e.target instanceof HTMLElement && e.target.isContentEditable)
    const command = actionFor(options.shortcuts, e)
    const action = (typing || draft || docs.active || picker) && !ctrl && !e.altKey ? undefined : command
    const saving = action === 'save' || action === 'saveAs'
    // Never allow WebView refresh to replace an unsaved canvas.
    if ((ctrl && k === 'r') || k === 'f11' || (desktop && k === 'f5')) e.preventDefault()
    if (e.key === 'Alt' && !e.repeat) setAlt(true)
    if (picker) {
      if (e.key === 'Escape') {
        e.preventDefault()
        picker.close(true)
      }
      if (saving) {
        e.preventDefault()
        picker.close()
        requestAnimationFrame(() => state.current.save(action === 'saveAs'))
      }
      return
    }
    if (e.isComposing || busy || tabs.dragging) return
    if (!modal && pendingLine && k === 'escape') {
      e.preventDefault()
      setPendingLine(undefined)
      return
    }
    if (!modal && gesture.current && k === 'escape') {
      end(true)
      return
    }
    if (!modal && action === 'closeTab' && boxViews?.active) {
      e.preventDefault()
      closeBoxTab(boxViews.active)
      return
    }
    if (!modal && docs.active) {
      if (saving) {
        e.preventDefault()
        docs.finish()
        requestAnimationFrame(() => state.current.save(action === 'saveAs'))
        return
      }
      if (docs.key(e, command)) return
    }
    if (tabAnswer) {
      if (k === 'escape') answerClose('cancel')
      return
    }
    const tabKey = action === 'closeTab' ? 'w' : action === 'newTab' || action === 'reopen' ? 't' : ''
    const fixedTab =
      ctrl &&
      !e.altKey &&
      (['tab', 'pageup', 'pagedown'].includes(k) || /^[1-9]$/.test(k) || (e.shiftKey && k === 'm'))
    if (
      !modal &&
      ((tabKey && tabs.shortcut(tabKey, action === 'reopen')) || (fixedTab && tabs.shortcut(k, e.shiftKey)))
    ) {
      e.preventDefault()
      return
    }
    if (tabs.busy && !modal) {
      e.preventDefault()
      return
    }
    if (desktop && k === 'f5') return
    if (action === 'help') {
      e.preventDefault()
      if (!draft && !modal) modalOpen('help')
      return
    }
    if (action === 'library' && drawer && !modal && !draft && !busy) {
      e.preventDefault()
      toggleLibrary()
      return
    }
    if (k === 'escape' && menus.body) {
      menus.clear()
      return
    }
    if (draft && ctrl && !e.altKey && textStyle && ['b', 'i', 'u'].includes(k)) {
      e.preventDefault()
      const flag = k === 'b' ? 'bold' : k === 'i' ? 'italic' : 'underline'
      formatText({ [flag]: !textStyle[flag] })
      return
    }
    if (draft && saving) {
      e.preventDefault()
      finishText()
      requestAnimationFrame(() => state.current.save(action === 'saveAs'))
      return
    }
    if (k === 'escape') {
      if (draft) {
        edit(null)
        T('select')
        return
      }
      if (modal) {
        e.preventDefault()
        if (desktop && modal === 'confirm') return
        D('')
        return
      }
      if (menu) {
        dismiss()
        return
      }
      if (awaitingPlacement) {
        chooseTool('select')
        return
      }
      if (hidden) {
        hide(false)
        return
      }
      if (drawer) {
        toggleLibrary()
        return
      }
      S([])
      T('select')
      return
    }
    if (busy || modal || draft || gesture.current || typing) return
    if (action) {
      e.preventDefault()
      if (e.repeat && !['smaller', 'larger', 'zoomIn', 'zoomOut', 'undo', 'redo'].includes(action)) return
      switch (action) {
        case 'select':
        case 'pan':
        case 'eyedropper':
          chooseTool(action)
          break
        case 'smaller':
        case 'larger':
          if (!editLocked && !palette) formatWheel?.(action === 'larger' ? 1 : -1)
          break
        case 'lock':
          toggleEditLock()
          break
        case 'capture':
          if (selected.length === 1) bakeStill(one)
          break
        case 'library':
          toggleLibrary()
          break
        case 'settings':
          settings()
          break
        case 'selectAll':
          pick(items.map((a) => a.id))
          break
        case 'save':
        case 'saveAs':
          void write(action === 'saveAs')
          break
        case 'open':
          requestOpen()
          break
        case 'newProject':
          blankProject()
          break
        case 'undo':
        case 'redo':
          history(action === 'redo')
          break
        case 'copyImage':
          void copyImage()
          break
        case 'duplicate':
        case 'group':
          act(action)
          break
        case 'zoomIn':
        case 'zoomOut':
          zoomBy(action === 'zoomIn' ? 1.2 : 1 / 1.2)
          break
        case 'actual':
          zoomBy(1 / view.z)
          break
        case 'focusMode':
          hide(!hidden)
          dismiss()
          break
        case 'rename':
          if (selected.length === 1) act('rename')
          break
        case 'grayscale':
          if (selected.some((a) => a.kind === 'image')) act('gray')
          break
        case 'remove':
          act('delete')
          break
        case 'focus':
        case 'fitAll':
          focus(action === 'focus' && selected.length ? selected : items)
          break
        case 'newTab':
        case 'reopen':
        case 'closeTab':
          break // tab mode is disabled
        default:
          buttons[action]()
      }
      return
    }
    if (ctrl) {
      if (k === 'n' && e.shiftKey && !e.altKey) {
        e.preventDefault()
        if (!e.repeat) newProjectWindow()
        return
      }
      if (k === 'c' && !e.shiftKey && !e.altKey && one) {
        e.preventDefault()
        if (!e.repeat) copySelection()
        return
      }
      if (k === 'v' && !editLocked && (desktop || clipboard.current || webTransfer?.available)) {
        // WebView2 may skip DOM paste when Explorer's file-drop format is the only public type.
        clearTimeout(pasteTimer.current)
        const point = pasteAt()
        pasteTimer.current = window.setTimeout(() => {
          void pasteCopied(point, true)
        }, 120)
        return
      }
      return
    }
    if (e.altKey && ['f', 'i', 'e', 's', 'a', 'v'].includes(k)) {
      e.preventDefault()
      document.getElementById('menu' + ['f', 'i', 'e', 's', 'a', 'v'].indexOf(k))?.click()
      return
    }
    if (e.key === 'ContextMenu' || (e.shiftKey && k === 'f10')) {
      e.preventDefault()
      openContext(!!one, one ? center(frame) : mid)
      return
    }
    if (
      e.target instanceof HTMLButtonElement &&
      e.target.matches('.play,.startPlay,.mute,.choice') &&
      (k === ' ' || k === 'enter')
    )
      return
    if (k === ' ') {
      setSpace(true)
      e.preventDefault()
    }
    if (e.altKey && k === 'arrowleft' && folder) {
      e.preventDefault()
      enterBox(folder.parent)
      return
    }
    if (k === 'enter' && one) selected.length > 1 ? focus(selected) : inspect(one.id)
    if (
      !e.shiftKey &&
      !e.altKey &&
      (k === 'arrowright' || k === 'arrowleft') &&
      skipPlaying(idSet, k === 'arrowright' ? 5 : -5)
    ) {
      e.preventDefault()
      return
    }
    if (!editLocked && !allLocked && k.startsWith('arrow') && one) {
      e.preventDefault()
      repositionQuick()
      const d = (e.shiftKey ? 10 : 1) / view.z
      change(
        merge(
          items,
          selected.map((a) =>
            a.locked
              ? a
              : {
                  ...a,
                  x: a.x + (k === 'arrowright' ? d : k === 'arrowleft' ? -d : 0),
                  y: a.y + (k === 'arrowdown' ? d : k === 'arrowup' ? -d : 0),
                },
          ),
        ),
      )
    }
  }
  const state = useRef({
    applyUpdate: (_version: string) => {},
    drop,
    save: (_as = false) => {},
    exit: () => {},
    wheel: (_e: WheelEvent) => {},
    key: keys,
    shiftMove,
    paste: (_e: ClipboardEvent) => {},
    altUp: () => {},
    blur: () => {},
    dirty: false,
  })
  useEffect(() => {
    if (!desktop) return
    const unlisten = listen<{ version: string }>('apply-update', (e) =>
      state.current.applyUpdate(e.payload.version),
    )
    return () => {
      void unlisten.then((f) => f())
    }
  }, [])
  state.current = {
    applyUpdate: (version) => {
      void win?.setFocus()
      if (busy || modal || picker || renaming || gesture.current || importer.active.current || sampling) {
        notify(tr('Update canceled'))
        return
      }
      if (draft || docs.active) {
        if (docs.active) docs.finish()
        if (draft) finishText()
        requestAnimationFrame(() => state.current.applyUpdate(version))
        return
      }
      if (tabs.enabled) void tabs.close([...tabs.list], false, () => void installRelease(version))
      else guard(() => void installRelease(version))
    },
    drop,
    save: (as = false) => {
      if (draft || docs.active) {
        if (docs.active) docs.finish()
        if (draft) finishText()
        requestAnimationFrame(() => state.current.save(as))
      } else void write(as)
    },
    dirty,
    altUp: () => {
      setAlt(false)
      if (gesture.current?.type === 'orbit' || gesture.current?.type === 'crop') end()
    },
    exit: () => {
      if (tabs.enabled || tabs.hasLinks(tabs.active)) {
        void tabs.close([...tabs.list], true)
        return
      }
      if (!busy)
        guard(() => {
          playheads.flush()
          void win?.destroy()
        })
    },
    key: keys,
    shiftMove,
    blur: () => {
      setAlt(false)
      setSpace(false)
      end(!!gesture.current?.rightClickUntil || (!!gesture.current?.video && !gesture.current.moved))
      if ((tabs.linkedKey || tabs.hasLinks(tabs.active)) && !document.hasFocus()) {
        if (docs.active) docs.finish()
        if (draft) finishText()
      }
    },
    wheel: (e) => {
      const scroll = (e.target as Element).closest('.docEditor,.mdPage')
      if (scroll && scroll.scrollHeight > scroll.clientHeight && !e.ctrlKey) {
        // Native pixel deltas are divided by CSS zoom. Scroll the preview in
        // document units so higher paint density never slows down the wheel.
        if (scroll.matches('.mdScale > .mdPage') && e.deltaMode === 0 && e.cancelable) {
          e.preventDefault()
          scroll.scrollBy(e.deltaX, e.deltaY)
        }
        return
      }
      e.preventDefault()
      if (busy || draft || gesture.current) return
      if (!viewer && docs.pdfWheel(e)) return
      const factor = Math.exp(
        (-clamp(e.deltaY * (e.deltaMode ? 20 : 1), -200, 200) * 0.0017 * options.wheel) / 100,
      )
      if (
        !viewer &&
        (e.altKey || (canvasEdit?.mode === 'model' && (e.target as Element).closest('.modelControl'))) &&
        selected.length === 1 &&
        one.kind === 'model'
      ) {
        if (!editLocked && !one.locked && !one.asset?.missing) {
          const pose = wheelPose(one.pose ?? initialPose, factor)
          setWheelModel((prev) => (prev?.id === one.id ? prev : one))
          clearTimeout(wheelTimer.current)
          wheelTimer.current = window.setTimeout(() => setWheelModel(undefined), 180)
          change(merge(items, [{ ...one, pose }]), 'modelZoom-' + one.id)
        }
        return
      }
      holdLayout()
      zoomBy(factor, local(e))
    },
    paste: async (e) => {
      clearTimeout(pasteTimer.current)
      if (
        editLocked ||
        busy ||
        draft ||
        picker ||
        modal ||
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      )
        return
      const files = Array.from(e.clipboardData?.files || [])
      const point = pasteAt()
      const text = e.clipboardData?.getData('text/plain') ?? ''
      const markdown = e.clipboardData && clipboardMarkdown(e.clipboardData)
      const pastedURL = e.clipboardData && transferURL(e.clipboardData)
      e.preventDefault()
      if (
        (desktop ||
          (!markdown &&
            clipboard.current &&
            text ===
              (plainText(clipboard.current.tree) ||
                clipboard.current.tree.map((a) => a.name).join('\r\n')))) &&
        (await pasteCopied(point, true))
      )
        return
      if (files.length && (!pastedURL || files.some((f) => kindOf(f.name) !== 'link')))
        return void importFiles(files, point)
      const at = world(point, view)
      // Check the source before acting on media URLs in an HTML preview.
      if (markdown || text) {
        try {
          const note = await pastedNote(markdown || text, !!markdown)
          if (note) return pasteHere.current(note, at, project, folder?.id)
        } catch (e) {
          return error(e)
        }
      }
      if (pastedURL) void addURL(pastedURL.url, 'auto', '', point, undefined, pastedURL.hint)
      else if (text.trim()) pasteHere.current(textEntry(text), at, project, folder?.id)
    },
  }
  useEffect(() => {
    const canvas = area.current!
    const resize = new ResizeObserver(() => {
      const w = canvas.clientWidth,
        h = canvas.clientHeight
      const prev = sizeRef.current
      if (prev.w !== w || prev.h !== h) {
        if (isFit.current) V(fitCanvas(layoutRef.current, w, h, 1.28))
        else V((v) => ({ ...v, x: v.x + (w - prev.w) / 2, y: v.y + (h - prev.h) / 2 }))
        sizeRef.current = { w, h }
        setSize({ w, h })
      }
    })
    resize.observe(canvas)
    const wheel = (e: WheelEvent) => state.current.wheel(e)
    const kd = (e: KeyboardEvent) => {
      if (e.key === 'Shift') state.current.shiftMove(e.shiftKey)
      state.current.key(e)
    }
    const ku = (e: KeyboardEvent) => {
      if (e.key === 'Shift') state.current.shiftMove(e.shiftKey)
      if (e.key === 'Alt') state.current.altUp()
      if (e.code === 'Space') setSpace(false)
    }
    const paste = (e: ClipboardEvent) => state.current.paste(e)
    const playerFocus = (active: boolean) => canvas.toggleAttribute('data-inactive', !active)
    const focus = () => playerFocus(true)
    const blur = () => {
      state.current.blur()
      // Focusing an iframe fires blur on the parent while the app still has focus.
      if (!document.hasFocus()) playerFocus(false)
    }
    const nativeFocus = win?.onFocusChanged(({ payload }) => playerFocus(payload))
    const unload = (e: BeforeUnloadEvent) => {
      if (!desktop && !browser && state.current.dirty) {
        e.preventDefault()
        e.returnValue = true
      }
    }
    canvas.addEventListener('wheel', wheel, { passive: false })
    window.addEventListener('keydown', kd)
    window.addEventListener('keyup', ku)
    window.addEventListener('paste', paste)
    window.addEventListener('blur', blur)
    window.addEventListener('focus', focus)
    window.addEventListener('beforeunload', unload)
    const exit = win?.onCloseRequested((e) => {
      e.preventDefault()
      state.current.exit()
    })
    return () => {
      resize.disconnect()
      canvas.removeEventListener('wheel', wheel)
      window.removeEventListener('keydown', kd)
      window.removeEventListener('keyup', ku)
      window.removeEventListener('paste', paste)
      window.removeEventListener('blur', blur)
      window.removeEventListener('focus', focus)
      void nativeFocus?.then((stop) => stop())
      window.removeEventListener('beforeunload', unload)

      void exit?.then((f) => f())
    }
  }, [])
  const rename = () => {
    dismiss()
    setRename({ where: 'project', id: project, name: board.name })
  }
  function toggleLibrary() {
    dismiss()
    library((v) => !v)
  }
  function settings() {
    dismiss()
    if (desktop) void invoke('open_settings').catch(error)
    else D('prefs')
  }
  const fitSelected = () => focus(selected.length ? selected : items)
  const all = () => pick(items.map((a) => a.id))
  function initialTopics() {
    return [
      { label: tr('Main topic'), parent: -1 },
      { label: tr('New topic'), parent: 0 },
    ]
  }
  function placeObject(kind: PlaceTool, p?: Point) {
    if (editLocked) return
    if (!p) {
      cancelClick()
      chooseTool(kind === tool ? 'select' : kind)
      return
    }
    const w = placeSize[kind].w * placementScale
    const h = placeSize[kind].h * placementScale
    const at = world(p, view)
    const size = rect(
      at.x - w / 2 + (kind === 'mindmap' ? initialRootOffset * placementScale : 0),
      at.y - h / 2,
      w,
      h,
    )
    const a =
      kind === 'palette'
        ? item(kind, tr('Custom palette'), size, paletteColors(defaults.palette))
        : kind === 'markdown'
          ? item(kind, 'Markdown', size, { text: '' })
          : item(kind, tr('Mind map'), size, { topics: initialTopics() })
    change([...items, a], undefined, undefined, at)
    selectPlaced(a.id, options.continuousTools && tool === kind)
    movePreview()
    if (kind !== 'palette') docs.start(a)
  }
  function placeColorPin(hex: string, p: Point) {
    if (editLocked) return notify(tr('Unlock editing to place a color pin.'))
    const at = world(p, view)
    const w = pinWidth * placementScale
    const h = pinHeight * placementScale
    const pin = item(
      'palette',
      tr('Color pin') + ' ' + hex.toUpperCase(),
      rect(at.x - w / 2, at.y - h, w, h),
      {
        colorPin: true,
        palette: [hex],
        pinCorner: pinCorner(p, aw, ah, options.colorFormats, hex, previewScale),
      },
    )
    change([...items, pin], undefined, undefined, at)
    selectPlaced(pin.id)
  }
  const pinned = (k: string) => options.toolbar.includes(k as Pin)
  const imports = (p?: Point, filter: (k: Pin) => boolean = () => true): Command[] => {
    const rows: Array<[Pin, Command]> = [
      [
        'import',
        [tr('Import assets…'), () => void importFiles(undefined, p), hint('import'), editLocked, 'picture'],
      ],
      ['link', [tr('Add URL…'), () => link('', p), hint('link'), editLocked, 'link']],
    ]
    if (browser)
      rows.push([
        'link',
        [
          tr('Add link'),
          () => {
            uploadAt.current = p
            modalOpen('Add link')
          },
          '',
          editLocked,
          'link',
        ],
      ])
    rows.push(
      [
        'palette',
        [tr('Add palette'), () => placeObject('palette', p), hint('palette'), editLocked, 'colors'],
      ],
      ['box', [tr('Add Box…'), () => requestBox(), hint('box'), editLocked, 'newBox']],
      [
        'markdown',
        [tr('Add Markdown'), () => placeObject('markdown', p), hint('markdown'), editLocked, 'text'],
      ],
      [
        'mindmap',
        [tr('Add mind map'), () => placeObject('mindmap', p), hint('mindmap'), editLocked, 'tools'],
      ],
      [
        'sticky',
        [
          tr('Sticky note'),
          () =>
            p ? beginPaper(noteBounds(world(p, view), undefined, placementScale)) : chooseTool('sticky'),
          hint('sticky'),
          editLocked,
          'sticky',
        ],
      ],
      [
        'text',
        [
          tr('Add text'),
          () => (p ? beginText(world(p, view)) : chooseTool('text')),
          hint('text'),
          editLocked,
          'text',
        ],
      ],
    )
    return rows.filter(([key]) => filter(key)).map(([, row]) => row)
  }
  const moveSnap = options.snapObjects !== !!gesture.current?.movePoint?.shift
  const snapAction = () => updatePrefs({ snapObjects: !options.snapObjects })
  const buttons: Record<Pin, () => void> = {
    pen: () => chooseTool('pen'),
    text: () => chooseTool('text'),
    sticky: () => chooseTool('sticky'),
    erase: () => chooseTool('erase'),
    eyedropper: () => chooseTool(tool === 'eyedropper' ? 'select' : 'eyedropper'),
    rectangle: () => chooseTool('rectangle'),
    line: () => chooseTool('line'),
    arrow: () => chooseTool('arrow'),
    box: () => requestBox(),
    import: () => void importFiles(),
    link: () => link(),
    palette: () => placeObject('palette'),
    markdown: () => placeObject('markdown'),
    mindmap: () => placeObject('mindmap'),
    snap: snapAction,
  }
  const tooltip = {
    ...toolNames(),
    ...Object.fromEntries(tools.map(([k, , title]) => [k, title])),
    box: tr('Add Box  B'),
    import: tr('Import images, videos, audio, or 3D models'),
    link: tr('Add URL  Ctrl K'),
    palette: tr('Add palette'),
    markdown: tr('Add Markdown'),
    mindmap: tr('Add mind map'),
  }
  const coarse = browser?.useMatch('(any-pointer: coarse)')
  const rowHeight = coarse ? clamp((innerHeight - 120) / 14, 28, 40) : innerHeight <= 470 ? 26 : 31
  const rightRail = options.toolbarSide === 'right'
  // Reserve the lower corner for zoom and settings when sharing that edge.
  const reserve = rightRail ? (coarse ? 98 : 82) : 48
  const room = Math.max(1, Math.floor((ah - reserve) / (rowHeight + 1)) - 2)
  const visible = options.toolbar.slice(0, options.toolbar.length > room ? room - 1 : room)
  const overflow = options.toolbar.slice(visible.length)
  const railRef = useRef<HTMLElement>(null)
  const configureRail = () => modalOpen('tools')
  function moreTools() {
    const r = railRef.current!.getBoundingClientRect()
    menus.popup(
      overflow.map((k) => [
        tooltip[k].split('  ')[0],
        buttons[k],
        hint(k),
        k !== 'snap' && k !== 'eyedropper' && editLocked,
        undefined,
        k === 'snap' ? options.snapObjects : tool === k,
      ]),
      { x: rightRail ? r.left - 236 : r.right + 4, y: r.bottom - 32 },
    )
  }
  const undo: Command = [
    tr('Undo'),
    () => history(),
    hint('undo'),
    editLocked || !past.current.length,
    'undo',
  ]
  const redo: Command = [
    tr('Redo'),
    () => history(true),
    hint('redo'),
    editLocked || !future.current.length,
    'redo',
  ]
  const selectAll: Command = [tr('Select all'), all, hint('selectAll'), !items.length, 'selectAll']
  const duplicate: Command = [
    tr('Duplicate'),
    () => act('duplicate'),
    hint('duplicate'),
    editLocked || !one,
    'duplicate',
  ]
  function moreActions(trigger: HTMLElement) {
    M('')
    const rows: Command[] = [[tr('Focus selection'), () => act('focus'), hint('focus'), false, 'fit']]
    if (selected.length === 1) {
      rows.push([tr('Rename'), () => act('rename'), hint('rename'), false, 'rename'])
      if (one.asset) rows.push([tr('Relink local file'), () => act('relink'), '', false, 'relink'])
      if (validURL(one.src || one.pinUrl || ''))
        rows.push([tr('Open in browser'), () => visit(one.src || one.pinUrl), '', false, 'visit'])
    }
    rows.push(null, [tr('Move into new Box'), () => act('box'), '', false, 'into'])
    if (!hasLocked)
      rows.push(
        [tr('Bring to front'), () => act('front'), '', false, 'front'],
        [tr('Send to back'), () => act('back'), '', false, 'back'],
      )
    rows.push(null, duplicate)
    if (selected.some((a) => a.kind === 'image' && !a.locked))
      rows.push([tr('Flip image horizontally'), () => act('flip'), '', false, 'flip'])
    menus.popup(rows, trigger.getBoundingClientRect())
  }
  const group: Command = [
    one?.group && selected.every((a) => a.group === one.group) ? tr('Ungroup') : tr('Create group'),
    () => act('group'),
    hint('group'),
    editLocked || hasLocked || (selected.length < 2 && !one?.group),
    one?.group && selected.every((a) => a.group === one.group) ? 'ungroup' : 'group',
  ]
  const remove: Command = [
    tr('Delete'),
    () => act('delete'),
    hint('remove'),
    editLocked || !one || selected.every((a) => a.locked),
    'trash',
  ]
  const lockRow: Command = [tr('Lock editing'), toggleEditLock, hint('lock'), false, 'lock', editLocked]
  const copyRow: Command = [tr('Copy'), copySelection, 'Ctrl+C', !one, 'duplicate']
  const copyImageRow: Command = [
    tr('Copy merged image'),
    () => void copyImage(),
    hint('copyImage'),
    !one,
    'image',
  ]
  const pasteRow = (p?: Point): Command => [
    tr('Paste objects'),
    () => void pasteCopied(p),
    'Ctrl+V',
    editLocked || !(canPaste || webTransfer?.available),
    'paste',
  ]
  const editRows: Command[] = [
    undo,
    redo,
    null,
    selectAll,
    copyRow,
    copyImageRow,
    pasteRow(),
    duplicate,
    group,
    remove,
    null,
    lockRow,
  ]
  const fitRows: Command[] = [
    [tr('Fit selection'), fitSelected, hint('focus'), !one, 'fit'],
    [tr('Fit all'), () => focus(), hint('fitAll'), !items.length, 'view'],
    [tr('Actual size'), () => zoomBy(1 / view.z), hint('actual'), false, 'zoom'],
    lockRow,
  ]
  const libraryRow: Command = [
    drawer ? tr('Close asset library') : tr('Asset library'),
    toggleLibrary,
    hint('library'),
    false,
    'layers',
  ]
  const prefRow: Command = [tr('Settings…'), settings, hint('settings'), false, 'settings']
  const canvasGrid: Command = [
    tr('Background grid'),
    (
      [
        ['none', tr('Hide')],
        ['dots', tr('Dots')],
        ['lines', tr('Squares')],
        ['cross', tr('Crosses')],
      ] as const
    ).map(
      ([id, name]) => [name, () => updatePrefs({ grid: id }), '', false, undefined, id === grid] as Command,
    ),
    '',
    editLocked,
    'grid',
  ]
  const namesRow: Command = [
    tr('Show object names'),
    () => {
      localStorage.setItem('goref-object-names', showNames ? 'off' : 'on')
      setShowNames(!showNames)
    },
    '',
    false,
    'rename',
    showNames,
  ]
  const toggleGridSnap = () => updatePrefs({ snapGrid: !options.snapGrid })
  const { showCanvasControls, snapGrid } = options
  const viewRows: Command[] = [
    ...fitRows,
    [tr('Snap to objects'), snapAction, hint('snap'), false, undefined, options.snapObjects],
    [tr('Snap to grid'), toggleGridSnap, '', false, 'grid', snapGrid],
    null,
    libraryRow,
    namesRow,
    [
      tr('Show bottom-right controls'),
      () => updatePrefs({ showCanvasControls: !showCanvasControls }),
      '',
      false,
      undefined,
      showCanvasControls,
    ],
    [
      hidden ? tr('Exit focus mode') : tr('Focus mode'),
      () => hide(!hidden),
      hint('focusMode'),
      false,
      'view',
    ],
    canvasGrid,
    ...(tabs.enabled && !detached
      ? [
          null,
          [
            tr('Previous tab'),
            () => tabs.shortcut('tab', true),
            'Ctrl+Shift+Tab',
            tabs.views.length < 2,
            'previousTab',
          ] as Command,
          [
            tr('Next tab'),
            () => tabs.shortcut('tab', false),
            'Ctrl+Tab',
            tabs.views.length < 2,
            'nextTab',
          ] as Command,
        ]
      : []),
  ]
  function arrangementRows(scopeSelected: boolean): Command[] {
    const target = scopeSelected ? selected : items
    const canArrange = !editLocked && target.filter((a) => !a.locked).length >= 2
    const arrangeRows: Command[] = layouts.map(([id, label]) => [
      label,
      () => arrangeNow(id, orderedItems(target, order.sort, order.reverse)),
      '',
      !canArrange,
      id,
    ])
    const arrangeAll: Command[] = layouts.map(([id, label]) => [
      label,
      () => arrangeNow(id, orderedItems(items, order.sort, order.reverse)),
      '',
      false,
      id,
    ])
    const lineUp: Command[] = alignments.map(([id, label]) => [
      label,
      () => arrangeNow(id, orderedItems(target, order.sort, order.reverse)),
      '',
      !canArrange ||
        ((id === 'equalW' || id === 'equalH') && target.filter((a) => !a.locked && resizable(a)).length < 2),
      id,
    ])
    lineUp.splice(8, 0, null)
    lineUp.splice(6, 0, null)
    const sortRows: Command[] = Object.entries(sorts).map(([id, label]) => [
      label,
      () => {
        const updated = { ...order, sort: id as Sort }
        setOrder(updated)
        arrangeNow('grid', orderedItems(target, updated.sort, updated.reverse))
      },
      '',
      false,
      undefined,
      order.sort === id,
    ])
    sortRows.push(null, [
      order.reverse ? tr('Sort ascending') : tr('Sort descending'),
      () => {
        setOrder({ ...order, reverse: !order.reverse })
        arrangeNow('grid', orderedItems(target, order.sort, !order.reverse))
      },
      '',
      false,
      'sort',
    ])
    if (scopeSelected)
      arrangeRows.push(null, [
        tr('Columns, spacing, and sort order…'),
        () => {
          hide(false)
          if (!intersects(frame, screenRect)) focus(selected)
          M('align')
        },
        '',
        false,
        'settings',
      ])

    return [
      [tr('Quick layout'), arrangeRows, '', !canArrange, 'grid'],
      [tr('Align and distribute'), lineUp, '', !canArrange, 'align'],
      [
        scopeSelected ? tr('Sort selection and arrange in a grid') : tr('Sort all and arrange in a grid'),
        sortRows,
        '',
        !canArrange,
        'sort',
      ],
      ...(!scopeSelected
        ? []
        : [
            [
              tr('Arrange all'),
              arrangeAll,
              '',
              editLocked || items.filter((a) => !a.locked).length < 2,
              'grid',
            ] as Command,
          ]),
    ]
  }
  function selectionRows(p?: Point): Command[] {
    const single = selected.length === 1
    const rows: Command[] = [
      fitRows[0],
      [tr('View canvas'), [...fitRows.slice(1), namesRow], '', false, 'view'],
    ]
    if (single && (one.kind === 'video' || one.kind === 'audio')) {
      const player = Array.from(area.current?.querySelectorAll<HTMLElement>('.node.video,.node.audio') ?? [])
        .find((n) => n.dataset.item === one.id)
        ?.querySelector<HTMLButtonElement>('.play')
      if (player) {
        const exitPlayer = player.classList.contains('exitPlayer')
        const playing = exitPlayer || player.getAttribute('aria-label')?.startsWith(tr('Pause'))
        rows.push([
          exitPlayer
            ? tr('Close player')
            : (playing ? tr('Pause') : tr('Play')) + (one.kind === 'audio' ? tr('Audio') : tr('Video')),
          () => player.click(),
          '',
          false,
          playing ? 'pause' : 'play',
        ])
      }
    }
    if (desktop && single && (one.kind === 'markdown' || hasMediaFile(one))) {
      rows.push([tr('Open in default app'), () => void openExternal(one), '', !!one.asset?.missing, 'visit'])
      if (linked(one))
        rows.push([tr('Reload from disk'), () => reloadLinked(one), '', editLocked || !!one.locked, 'refresh'])
    }
    if (single && !['box', 'link'].includes(one.kind) && !embedded(source(one)))
      rows.push([
        !desktop && one.kind === 'file' ? tr('Download original') : tr('Export asset…'),
        () => void exportAsset(one),
        '',
        !!one.asset?.missing,
        'share',
      ])
    rows.push(exportMenu())
    if (single && one.kind === 'box')
      rows.push(
        [tr('Enter Box'), () => openBox(one, 'page'), 'Enter', false, 'folder'],
        [tr('Open in separate tab'), () => openBox(one, 'tab'), '', false, 'mergeWindow'],
        [
          expandedBox ? tr('Collapse Box') : tr('Expand below'),
          () => openBox(one, 'expand'),
          '',
          false,
          expandedBox ? 'up' : 'down',
        ],
      )
    if (single && validURL(one.src || one.pinUrl || ''))
      rows.push([tr('Open in browser'), () => visit(one.src || one.pinUrl), '', false, 'visit'])
    if (editLocked) return [...rows, null, copyRow, copyImageRow, lockRow]
    if (browser && single && canvasEdit) rows.push(...browser.extras(one, modalOpen, canvasEdit.start))
    if (single && one.kind === 'pdf' && !one.asset?.missing) {
      const pdf = playheads.pdfView(one)
      const go = (page: number) => turnPage(pdf, page)
      rows.push(
        [tr('Previous page'), () => go(pdf.page! - 1), '', one.locked || pdf.page === 1],
        [tr('Next page'), () => go(pdf.page! + 1), '', one.locked || pdf.page === one.pages],
        [tr('Capture page as image'), () => bakeStill(one), hint('capture'), false, 'picture'],
      )
    }
    if (single && (one.kind === 'video' || one.kind === 'model'))
      rows.push([
        one.kind === 'model' ? tr('Bake to image') : tr('Bake current frame to an image'),
        () => bakeStill(one),
        hint('capture'),
        !!one.asset?.missing || !!one.audioOnly || embedded(source(one)),
        'picture',
      ])
    if (single && one.kind === 'image')
      rows.push([tr('Extract palette'), () => act('extract'), '', !!one.asset?.missing, 'colors'])
    if (allLocked)
      return [
        ...rows,
        null,
        [tr('Unlock'), () => act('lock'), '', false, 'unlock'],
        null,
        copyRow,
        copyImageRow,
        duplicate,
      ]
    if (single && ['text', 'ink', 'shape', 'markdown', 'mindmap'].includes(one.kind))
      rows.push([tr('Edit content'), () => inspect(one.id), 'Enter', false, 'edit'])
    if (selected.some((a) => a.kind === 'audio' && a.trim))
      rows.push([
        tr('Restore full audio'),
        () =>
          change(items.map((a) => (idSet.has(a.id) && a.trim && !a.locked ? { ...a, trim: undefined } : a))),
        '',
        !selected.some((a) => a.trim && !a.locked),
        'undo',
      ])
    if (selected.some((a) => a.crop))
      rows.push([
        tr('Reset crop'),
        () => change(items.map((a) => (idSet.has(a.id) && !a.locked ? uncrop(a) : a))),
        '',
        !selected.some((a) => a.crop && !a.locked),
        'undo',
      ])
    if (selected.some((a) => a.kind === 'model'))
      rows.push([
        tr('Fit model bounds'),
        () => act('fitModel'),
        '',
        !selected.some((a) => a.kind === 'model' && !a.locked && !a.asset?.missing),
        'view',
      ])
    if (single && one.kind === 'model')
      rows.push([tr('Reset 3D view'), () => act('resetPose'), '', !one.pose, 'undo'])
    if (single && (one.asset || one.src?.startsWith('/sample/')))
      rows.push([tr('Relink…'), () => act('relink'), '', false, 'relink'])
    if (!single) rows.push(null, ...arrangementRows(true), group)
    if (!hasLocked) rows.push([tr('Add to group'), groupChoices(ids), '', false, 'folder'])
    if (!hasLocked && selected.some((a) => a.group))
      rows.push([tr('Remove from group'), () => joinGroup(ids, []), '', false, 'ungroup'])
    rows.push(null, layerMenu(idSet))
    if (selected.some((a) => !a.locked && a.kind === 'image'))
      rows.push(
        [
          tr('Grayscale preview'),
          () => act('gray'),
          hint('grayscale'),
          false,
          'gray',
          selected.filter((a) => !a.locked && a.kind === 'image').every((a) => a.grayscale),
        ],
        [tr('Flip image horizontally'), () => act('flip'), '', false, 'flip'],
      )
    const targets = items.filter((a) => a.kind === 'box' && !idSet.has(a.id) && !a.locked)
    const destinations: Command[] = [
      [tr('Add Box…'), () => requestBox(true), '', false, 'newBox'],
      ...targets.map((a) => [a.name, () => moveInto(a.id), '', false, 'folder'] as Command),
    ]
    if (folder)
      destinations.push(null, [tr('Move up one level'), () => moveInto(folder.parent), '', false, 'out'])
    rows.push([tr('Move to Box'), destinations, '', false, 'into'])
    rows.push(
      [tr('Lock object'), () => act('lock'), '', false, 'lock'],
      ...(single ? [[tr('Rename'), () => act('rename'), hint('rename'), false, 'rename'] as Command] : []),
      ...(single && validURL(one.src ?? '')
        ? [
            [
              tr('Edit URL…'),
              () => {
                setURL(one.src!)
                modalOpen('editUrl')
              },
              '',
              false,
              'link',
            ] as Command,
          ]
        : []),
      null,
      copyRow,
      copyImageRow,
      pasteRow(p),
      duplicate,
      remove,
    )

    return rows
  }
  function fileMenu(i: number, p: Point, keyboard: boolean) {
    M('')
    const recentRows: Command[] = recents.map((file, i) => {
      const parts = file.split(/[\\/]/)
      let depth = 1
      const suffix = (v: string) => v.split(/[\\/]/).slice(-depth).join('\\')
      while (
        depth < parts.length &&
        recents.some((other) => other !== file && suffix(other) === suffix(file))
      )
        depth++
      const name = suffix(file).replace(/[\t\r\n]/g, ' ')
      return [i + 1 + '   ' + name, () => requestOpen(file, true), '', false, 'folder']
    })
    if (recentRows.length)
      recentRows.push(null, [
        tr('Clear recent projects'),
        () => recentProjects(undefined, true),
        '',
        false,
        'trash',
      ])
    else recentRows.push([tr('No recent projects'), () => {}, '', true])
    const tabRows: Command[] = !tabs.enabled
      ? []
      : [
          [tr('New tab'), () => tabs.create(), hint('newTab'), false, 'add'],
          [
            tr('Reopen closed tab'),
            () => tabs.reopen(),
            hint('reopen'),
            !detached && !tabs.closed.length,
            'recent',
          ],
          ...(desktop
            ? [
                [
                  tr(detached ? 'Merge into main window' : 'Move to separate window'),
                  () =>
                    detached ? tabs.merge() : void tabs.detach(tabs.active, undefined, false, tabs.activeKey),
                  'Ctrl+Shift+M',
                  !tabs.activeKey && tabs.hasLinks(tabs.active),
                  detached ? 'mergeWindow' : 'newWindow',
                ] as Command,
              ]
            : []),
          [
            tr('Close tab'),
            () => tabs.closeView(tabs.active, tabs.activeKey),
            hint('closeTab'),
            false,
            'close',
          ],
          null,
        ]
    const fileRows: Command[] = [
      ...tabRows,
      ...(!tabs.enabled
        ? [[tr('New blank project'), blankProject, hint('newProject'), false, 'add'] as Command]
        : []),
      ...(desktop
        ? [[tr('New project in new window'), newProjectWindow, 'Ctrl+Shift+N', false, 'newWindow'] as Command]
        : []),
      [tr('Open project…'), () => requestOpen(), hint('open'), false, 'folder'],
      ...(projects ? projects.rows : [[tr('Open recent'), recentRows, '', false, 'recent'] as Command]),
      ...(desktop && mode === 'reference'
        ? [
            [
              tr('Reload all linked assets'),
              () => reloadLinked(),
              '',
              editLocked || !board.items.some((a) => !a.locked && linked(a)),
              'refresh',
            ] as Command,
          ]
        : []),
      [tr('Save'), () => void write(), hint('save'), false, 'save'],
      [tr('Save as…'), () => void write(true), hint('saveAs'), false, 'saveAs'],
      exportMenu(),
      [tr('Export project for sharing…'), () => void write(false, 'copy', true), '', false, 'share'],
      ...(board.items.some((a) => isDocument(a) || a.kind === 'file')
        ? [
            [
              tr('Export copy for older versions (documents as images)…'),
              () => void write(false, 'copy', true, true),
              '',
              false,
              'share',
            ] as Command,
          ]
        : []),
      [tr('Rename project…'), rename, '', editLocked, 'edit'],
      null,
      prefRow,
      [tr('Controls guide'), () => modalOpen('help'), hint('help'), false, 'help'],
      ...(desktop
        ? [null, [tr('Quit GoRef'), () => state.current.exit(), 'Alt+F4', false, 'close'] as Command]
        : []),
    ]
    const kindIcons = {
      file: 'picture',
      pdf: 'picture',
      markdown: 'text',
      mindmap: 'tools',
      box: 'folder',
      shape: 'shape',
      model: 'model',
      image: 'image',
      video: 'video',
      audio: 'audio',
      link: 'link',
      text: 'text',
      ink: 'pen',
      palette: 'colors',
    } as const
    const byType: Command[] = Object.entries(types)
      .filter(([kind]) => items.some((a) => a.kind === kind))
      .map(([kind, label]) => [
        label,
        () => pick(items.filter((a) => a.kind === kind).map((a) => a.id)),
        '',
        false,
        kindIcons[kind as Item['kind']],
      ])
    const selection: Command[] = [
      selectAll,
      [tr('Deselect'), () => pick([]), 'Esc', !one, 'deselect'],
      [
        tr('Invert selection'),
        () => pick(items.filter((a) => !idSet.has(a.id)).map((a) => a.id)),
        '',
        !items.length,
        'inverse',
      ],
      [tr('Select by type'), byType, '', !byType.length, 'selectAll'],
    ]
    if (one) selection.push(null, ...selectionRows())
    const sortLibrary = (sort: Sort, reverse: boolean) => {
      setOrder({ ...order, sort, reverse })
      library(true)
    }
    const librarySort: Command[] = Object.entries(sorts).map(([id, label]) => [
      label,
      () => sortLibrary(id as Sort, order.reverse),
      '',
      false,
      undefined,
      id === order.sort,
    ])
    librarySort.push(null, [
      order.reverse ? tr('Sort ascending') : tr('Sort descending'),
      () => sortLibrary(order.sort, !order.reverse),
      '',
      false,
      'sort',
    ])
    const arrange: Command[] = [
      [tr('Asset library sort order'), librarySort, '', !items.length, 'sort'],
      null,
      ...arrangementRows(!!one),
    ]
    if (one && !editLocked) arrange.push(null, layerMenu(idSet), group)
    const drawing = (show: boolean): Command[] =>
      tools
        .filter(([id]) => !['select', 'pan', 'text', 'sticky'].includes(id) && pinned(id) === show)
        .map(([id, , label]) => [
          label.split('  ')[0],
          () => chooseTool(id),
          hint(id),
          editLocked && id !== 'eyedropper',
          id === 'box' ? 'newBox' : id,
        ])
    const more: Command[] = [...imports(undefined, (k) => k !== 'import' && !pinned(k)), ...drawing(false)]
    const insert: Command[] = [...imports(undefined, (k) => k === 'import' || pinned(k)), ...drawing(true)]
    if (more.length) insert.push(null, [tr('Other tools'), more, '', false, 'tools'])
    insert.push([tr('Favorite tools'), configureRail, '', false, 'settings'])
    const bar = [fileRows, insert, editRows, selection, arrange, viewRows]
    menus.popup(bar[i], p, bar, i, keyboard)
  }
  const contextRequest = useRef<{ p: Point; onItem: boolean } | null>(null)
  const [contextPending, setContextPending] = useState(false)
  useEffect(() => {
    if (!viewer && contextPending && contextRequest.current) {
      const { p, onItem } = contextRequest.current
      contextRequest.current = null
      setContextPending(false)
      openContext(onItem, p)
    }
  }, [contextPending])
  function openContext(onItem: boolean, p: Point) {
    const at = {
      x: clamp(p.x, 0, aw) + (area.current?.getBoundingClientRect().left || 0),
      y: clamp(p.y, 0, ah) + (area.current?.getBoundingClientRect().top || 0),
    }
    const toolRows: Command[] = tools
      .filter(([id]) => id === 'select' || id === 'pan' || pinned(id))
      .map(([id, , label]) => [
        label.split('  ')[0],
        () => chooseTool(id),
        hint(id),
        false,
        id === 'box' ? 'newBox' : id,
        id === tool,
      ])
    if ((!onItem || !one) && editLocked) {
      menus.popup([selectAll, exportMenu(), ...fitRows.slice(1), null, libraryRow, namesRow, prefRow], at)
      return
    }
    if (!onItem || !one) {
      menus.popup(
        [
          pasteRow(p),
          ...imports(p, pinned),
          null,
          undo,
          redo,
          selectAll,
          [
            tr('Arrange all'),
            layouts.map(
              ([id, label]) =>
                [
                  label,
                  () => arrangeNow(id, orderedItems(items, order.sort, order.reverse)),
                  '',
                  false,
                  id,
                ] as Command,
            ),
            '',
            items.filter((i) => !i.locked).length < 2,
            'grid',
          ],
          exportMenu(),
          [tr('Switch tool'), toolRows, '', false, 'tools'],
          null,
          [
            tr('View canvas'),
            [
              ...fitRows.slice(1),
              namesRow,
              [hidden ? tr('Exit focus mode') : tr('Focus mode'), () => hide(!hidden), hint('focusMode')],
            ],
            '',
            false,
            'view',
          ],
          canvasGrid,
          libraryRow,
          prefRow,
        ],
        at,
      )
      return
    }
    menus.popup(selectionRows(p), at)
  }
  function doubleClick(a: Item) {
    cancelClick()
    if (a.kind === 'box') return doubleClickBox(a)
    if (a.kind === 'model' && a.asset?.missing) return inspect(a.id)
    if (a.kind === 'image' || a.kind === 'video' || a.kind === 'audio' || a.kind === 'model') {
      const multi = multiClick.current
      const list =
        multi?.id === a.id && performance.now() - multi.time < 700
          ? items.filter((i) => multi.ids.includes(i.id))
          : selected.includes(a)
            ? selected
            : [a]
      multiClick.current = null
      S(list.map((i) => i.id))
      focus(list)
    } else inspect(a.id)
  }
  const [tabAnswer, answerTab] = useState<((s: string) => void) | null>(null)
  const [tabDragVisible, revealTabs] = useState(false)
  function answerClose(value: string) {
    tabAnswer?.(value)
    answerTab(null)
  }
  tabs.bind(
    {
      showBox: (key, position) => showBoxTab(key, undefined, board.items, undefined, undefined, position),
      closeBox: closeBoxTab,
      syncDocument: (s) => {
        // Never commit a preview built against a superseded board.
        if (gesture.current && board !== s.board) end(true)
        adjustment.current = null
        B(s.board)
        mark(s.saved)
        setDoc(s.doc)
        setPath(s.path)
        setMode(s.mode)
        markMode(s.savedMode)
        setCanvas(s.canvas)
        markCanvas(s.savedCanvas)
        past.current = s.past
        future.current = s.future
        if (scope && !s.board.items.some((a) => a.id === scope)) setScope(tabs.linkedKey)
        if (ids.length) {
          const existing = new Set(s.board.items.map((a) => a.id))
          S(ids.filter((id) => existing.has(id)))
        }
      },
      refresh: () => refreshTabs((x) => x + 1),
      options,
      recent: recentProjects,
      rename,
      error,
      save: write,
      open: () => void openProject(),
      disable: () => updatePrefs({ tabs: false }),
      ready: () =>
        !(busy || modal || picker || gesture.current || importer.active.current || sampling || tabAnswer),
      finish: () => {
        if (docs.active) docs.finish()
        if (draft) finishText()
        if (renaming) (document.activeElement as HTMLElement)?.blur()
        dismiss()
      },
      release: (keep) => {
        if (!importer.active.current && !automation?.importing())
          release([...keep, ...(clipboard.current?.tree ?? [])])
      },
      paste: (tree, p) => {
        if (p) {
          const r = area.current!.getBoundingClientRect()
          if (p.y < r.top) return
          p = pt(p.x - r.x, p.y - r.y)
        }
        pasteHere.current(tree, world(p ?? mid, view), project, folder?.id)
      },
      async ask() {
        if (!dirty || projects?.canLeave) return true
        const answer = desktop
          ? await invoke<string>('ask_changes', {
              name: title,
              light: document.documentElement.dataset.theme === 'light',
            })
          : await new Promise<string>((resolve) => answerTab(() => resolve))
        if (answer === 'discard') return true
        return answer === 'save' && (await write())
      },
      create: (data) => {
        const b = data?.board ?? { name: tr('Untitled project'), items: [] }
        const c = getCanvas(b),
          file = data?.path ?? '',
          storage = data?.mode ?? 'copy'
        const id = uid()
        return {
          project: id,
          board: b,
          saved: b,
          doc: data?.doc ?? '',
          path: file,
          mode: storage,
          savedMode: storage,
          canvas: c,
          savedCanvas: c,
          past: [],
          future: [],
          ids: [],
          drawer: false,
          fit: true,
          w: aw,
          h: ah,
          view: fit(
            visibleItems(b.items),
            aw,
            ah,
            1.28,
          ),
          back: new Map(),
          playheads: new Playheads(file || (browser ? id : '')),
          dirty: false,
          title: file.split(/[\\/]/).pop() || b.name,
        }
      },
      apply: (s) => {
        cancelClick()
        clearTimeout(wheelTimer.current)
        clearTimeout(pasteTimer.current)
        setWheelModel(undefined)
        setRename(undefined)
        setSpace(false)
        setAlt(false)
        pointer.current = undefined
        movePreview()
        adjustment.current = null
        multiClick.current = null
        dismiss()
        preview(null)
        edit(null)
        T('select')
        D('')
        setProject(s.project)
        B(s.board)
        mark(s.saved)
        setDoc(s.doc)
        setPath(s.path)
        setMode(s.mode)
        markMode(s.savedMode)
        setCanvas(s.canvas)
        markCanvas(s.savedCanvas)
        past.current = s.past
        future.current = s.future
        S(s.ids)
        setBoxViews(s.boxViews)
        const open = editLocked ? s.lockedExpansion : undefined
        expandLocked(open)
        setScope(s.scope)
        returnViews.current = s.back
        library(s.drawer)
        isFit.current = s.fit
        setPlayheads(s.playheads)
        V(
          browser && viewer && s.fit
            ? browser.fitReading(
                visibleItems(s.board.items, s.scope, open),
                aw,
                ah,
                1.28,
              )
            : s.fit && (aw !== s.w || ah !== s.h)
              ? fit(
                  visibleItems(s.board.items, s.scope, open),
                  aw,
                  ah,
                  1.28,
                )
              : { ...s.view, x: s.view.x + (aw - s.w) / 2, y: s.view.y + (ah - s.h) / 2 },
        )
      },
    },
    {
      project,
      board,
      saved,
      doc,
      path,
      mode,
      savedMode,
      canvas,
      savedCanvas,
      past: past.current,
      future: future.current,
      ids,
      view,
      fit: isFit.current,
      scope,
      back: returnViews.current,
      boxViews,
      lockedExpansion,
      drawer,
      w: aw,
      h: ah,
      playheads,
      title,
      dirty,
    },
  )
  useLayoutEffect(() => {
    automation?.bind({
      tabs,
      level,
      canCapture: !modal && !busy && !tabs.busy,
      blocked: !!(editLocked || draft || docs.active || renaming || pendingLine || placing),
      preview: previewPrefs,
      apply: (next) => {
        commit(next)
        S(ids.filter((id) => next.items.some((a) => a.id === id && a.parent === scope)))
      },
      select: pick,
      history,
    })
  })
  // Opening files and restoring tabs must never wait on the optional CLI.
  useEffect(() => {
    if (!import.meta.env.VITE_GOREF_WEB && !tabs.booting && win?.label === 'main')
      void import('./automation').then(setAutomation).catch(error)
  }, [tabs.booting])
  useEffect(() => {
    void automation?.connect().catch(error)
  }, [automation])
  // Include a note that is still being typed in the local copy only. Escape
  // will put the original board back without adding an undo step.
  const recoveryBoard = useMemo(() => {
    if (browser && docs.changed) return { ...board, items: merge(board.items, [inline.local(docs.changed)]) }
    if (!browser || !draft) return board
    const a = textItem()
    if (!a) return board
    const next = board.items.some((b) => b.id === a.id)
      ? merge(board.items, [inline.local(a)])
      : [...board.items, inline.local({ ...a, parent: inline.at(a) })]
    return { ...board, items: resolveConnections(next) }
  }, [board, draft, inline, docs.changed?.text, docs.changed?.id])
  const projects = browser?.useProjects(tabs, recoveryBoard, viewer, modalOpen, notify)
  useEffect(() => {
    if (!pendingGuide.current || tabs.booting || projects?.loading || viewer || busy || modal) return
    pendingGuide.current = false
    try {
      localStorage.setItem('goref-tool-guide', 'done')
    } catch {}
    if (!path && !tabs.active.recovered && !location.hash.startsWith('#board=')) D('guide')
  })
  const reader = usePdfReader(project, viewer, items, playheads, turnPage)
  const touch = browser?.useTouch({
    project,
    viewer,
    locked: editLocked,
    panWhenLocked,
    tool,
    disabled: !!(busy || modal || picker || (!viewer && draft) || projects?.loading || tabs.busy),
    editing: !!draft,
    local,
    hit,
    down,
    move,
    end,
    view,
    history,
    setView: (v) => {
      repositionQuick()
      isFit.current = false
      if (v.z !== view.z) holdLayout()
      V(v)
    },
    place:
      !space && !editLocked
        ? pendingLine
          ? placeConnection
          : placing
            ? (p) => placeObject(placing, p)
            : tool === 'box'
              ? placeBox
              : undefined
        : undefined,
    dragTopic: (id, el, start) =>
      topicGesture(
        items.find((a) => a.id === id),
        el,
        start,
      ),
    movable: (id) => idSet.has(id) && selected.every((a) => !a.locked),
    begin: (type, start) => {
      cancelClick()
      gesture.current = {
        type,
        start,
        v: view,
        ids,
        items: level,
        add: [],
        snap: type === 'move' ? snapGroup(level, ids, pinLabels) : undefined,
      }
    },
    hold: (id, p) => {
      cancelClick()
      if (pendingLine) return setPendingLine(undefined)
      if (awaitingPlacement) return chooseTool('select')
      const a = items.find((a) => a.id === id)
      if (a && !idSet.has(a.id)) S(grouped([a]))
      contextRequest.current = { p, onItem: !!a }
      setContextPending(true)
    },
    tap: (id, twice, el) => {
      const a = items.find((a) => a.id === id)
      if (viewer) reader.tap(twice ? undefined : a)
      else if (topicGesture(a, el, undefined, twice)) return
      if (twice) {
        cancelClick()
        const swatch = el.closest<HTMLElement>('[data-swatch]')
        if (swatch && a?.kind === 'palette') {
          swatch.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))
          return
        }
        if (!a) focus()
        else if (a.kind === 'box') doubleClickBox(a)
        else if (viewer) focus([a])
        else doubleClick(a)
        return
      }
      if (viewer) return
      if (!a) {
        S([])
        return
      }
      if (a.kind === 'video' && options.videoClick && idSet.has(a.id) && el.closest<HTMLElement>('.node'))
        pendingClick(el.closest<HTMLElement>('.node')!)
      S(grouped([a]))
    },
  })

  const canvasEdit = browser?.useCanvasEdit({
    project,
    item:
      selected.length === 1 &&
      !one.locked &&
      !one.asset?.missing &&
      !editLocked &&
      !draft &&
      !busy &&
      !modal &&
      !picker &&
      !renaming &&
      tool === 'select'
        ? one
        : undefined,
    view,
    history: touch?.historyEnabled ? (redo) => history(redo, one.id) : undefined,
    apply: (next) => change(merge(level, [next])),
  })

  useLayoutEffect(() => {
    if (!browser) return
    dismiss()
    if (viewer) {
      end(true)
      D('')
      picker?.close(true)
      setRename(undefined)
      setSpace(false)
      setAlt(false)
    }
    if (isFit.current && area.current) {
      const { clientWidth: w, clientHeight: h } = area.current
      V(fitCanvas(items, w, h, 1.28))
    }
  }, [viewer])
  useLayoutEffect(() => tabs.sync())
  useEffect(() => tabs.connect(), [tabs])
  useEffect(() => {
    if (!tabs.booting) void tabs.mode(options.tabs)
  }, [tabs, options.tabs])
  useEffect(() => {
    tabs.persist()
  })
  // Moving a mounted media element between DOM positions can pause playback in WebView2.
  const renderSheets: (Sheet | null)[] =
    tabs.enabled && !options.pauseTabs
      ? tabs.list
          .slice()
          .sort((a, b) => a.sheet.project.localeCompare(b.sheet.project))
          .map((t) => (t === tabs.active ? null : t.sheet))
      : activeSheet
  const handlers: NodeActions = {
    notify,
    finishName,
    doubleClick,
    selectAudio(a, alternate) {
      if (!space && tool === 'select' && !draft && !idSet.has(a.id)) S(grouped([a], alternate))
    },
    relink: (id) => void importFiles(undefined, undefined, id),
    trim: (id, trim) => change(items.map((b) => (b.id === id ? { ...b, trim } : b))),
    recolor(a, i, el) {
      chooseColor(
        el,
        a.palette![i],
        (c) => ({ ...a, palette: a.palette!.map((v, j) => (i === j ? c : v)) }),
        (color) => {
          remember(({ palette }) => {
            const swatches = [...palette.swatches]
            while (swatches.length <= i) swatches.push(colors[swatches.length % colors.length])
            swatches[i] = color
            return { palette: { ...palette, swatches } }
          })
        },
      )
    },
  }
  const actions = useRef(handlers)
  useLayoutEffect(() => {
    actions.current = handlers
  })
  const plane = useMemo(() => ({ x: 0, y: 0, z: view.z }), [view.z])
  // A fractional translation blends adjacent pixels across the whole layer.
  // Snap only the final paint offset, keeping zoom anchors and board coordinates precise.
  const pixel = (v: number) => Math.round(v * devicePixelRatio) / devicePixelRatio
  const pan = 'translate3d(' + pixel(view.x) + 'px,' + pixel(view.y) + 'px,0)'
  const layoutZoom = scaleFrom ?? view.z
  const panning = (active && gesture.current?.type === 'pan') || !!touch?.movingView
  // Translate one repeat of overscan instead of repainting a screen-sized
  // gradient on every move. Keep the same phase as the stationary grid.
  const pitch = panning && grid !== 'none' ? gridStep(canvas.pitch, view.z) * view.z : 0
  const border = Math.ceil(pitch)
  const region = planeRegion(view, screenRect, panning)
  const planeClip = useMemo(() => region, [region.x, region.y, region.w, region.h])
  const indexLevel = useMemo(
    () => (temp ? undefined : viewportIndex(layers, pinLabels)),
    [layers, temp, pinLabels],
  )
  const pinSelection = active && gesture.current?.type !== 'pan' && idSet.size > 0
  const onScreen = useMemo(
    () =>
      !indexLevel || pinSelection || renaming || canvasEdit?.mode ? layers : indexLevel(plane, planeClip),
    [indexLevel, pinSelection, renaming, canvasEdit?.mode, layers, plane, planeClip],
  )
  const nameLayers =
    (showNames && !hidden) || renaming?.where === 'canvas' ? (onScreen === layers ? items : onScreen) : []
  const moveOut = folder && one && !editLocked && (
    <button
      title={tr('Move up one level')}
      disabled={selected.every((a) => a.locked)}
      onClick={() => moveInto(folder.parent)}
    >
      {tr('Move out')}
    </button>
  )
  const inBoxTab = !!folder && folder.id === (boxViews?.active || tabs.linkedKey)
  const editingLine = caption && level.find((a) => a.id === caption && isLine(a) && !a.locked)
  const pendingTrace = pendingLine?.cursor
    ? trace(pendingLine, pendingLine.cursor, !!pendingLine.shift)
    : undefined
  const quickPort = tool === 'select' && !pendingLine && !active && !gesture.current
  const touchPorts = coarse && quickPort && selected.length === 1 && one?.paper && !one.locked && !nearby
  const portHint = pendingLine
    ? pendingTrace?.near
    : touchPorts
      ? { target: one, side: 'right' as const, point: port(one, 'right'), snap: false }
      : nearby && level.includes(nearby.target)
        ? nearby
        : undefined
  const drawn =
    selected.length > 0 &&
    intersects(frame, screenRect) &&
    !hidden &&
    (tool === 'select' || (awaitingPlacement && !drawing && !pendingLine))
  // Keep the pen's controls out of the way of the next stroke.
  const selectionQuick = drawn && tool !== 'pen' && (options.quick || menu === 'align' || menu === 'stroke')
  const orbiting = active && gesture.current?.type === 'orbit'
  const language = options.language === 'system' ? systemLanguage : options.language
  const topicEditor = docs.topicEditor
  // Reuse the whole list between region changes. Each tile still receives
  // current events via actions.current, and media can update independently.
  const sheetNodes = useMemo(
    () =>
      renderSheets.map((s) => (
        <PlaybackContext.Provider
          key={s?.project ?? project}
          value={s ? { ...playback, playheads: s.playheads } : playback}
        >
          {(s
            ? s.board.items.filter(
                (a) => !a.hidden && a.parent === s.scope && (a.kind === 'video' || a.kind === 'audio'),
              )
            : onScreen
          ).map((original) => {
            const a = !s && canvasEdit?.preview?.id === original.id ? canvasEdit.preview : original
            if (!viewer && !s && draft?.id === a.id) return null
            const r = display(itemFrame(a), plane)
            if (
              a.kind !== 'video' &&
              a.kind !== 'audio' &&
              renaming?.id !== a.id &&
              !intersects(r, planeClip) &&
              !(pinSelection && idSet.has(a.id))
            )
              return null
            return (
              <CanvasNode
                key={(s?.project ?? project) + ':' + a.id}
                a={playheads.pdfView(a)}
                pinLabel={pinLabels.get(a.id)}
                pinFormats={a.colorPin ? options.colorFormats : undefined}
                topicEditor={a.kind === 'mindmap' && one?.id === a.id ? topicEditor : undefined}
                zoom={layoutZoom}
                named={hasTag(a) && r.w >= 48}
                selected={drawn && idSet.has(a.id)}
                background={!!s}
                editing={!s && !!canvasEdit?.mode && one?.id === a.id}
                target={a.id === destination}
                expanded={frames.has(a.id)}
                layer={
                  frames.size
                    ? active && idSet.has(a.id)
                      ? frames.size * 3 + 3
                      : frames.has(a.id)
                        ? frames.get(a.id)!.depth * 3 + 2
                        : ((a.parent && frames.get(a.parent)?.depth) || 0) * 3 + 1
                    : undefined
                }
                contents={contents.get(a.id)}
                renaming={renaming?.where === 'canvas' && renaming.id === a.id}
                editable={!editLocked && !a.locked}
                selectTool={!viewer && tool === 'select'}
                alt={a.kind === 'audio' && alt}
                nearby={a.kind !== 'video' || !!s || idSet.has(a.id) || intersects(r, planeClip)}
                live={
                  (orbiting && idSet.has(a.id)) ||
                  wheelModel?.id === a.id ||
                  (canvasEdit?.mode === 'model' && !s && a.id === one.id)
                }
                language={language}
                actions={actions}
              />
            )
          })}
        </PlaybackContext.Provider>
      )),
    [
      renderSheets,
      project,
      playback,
      onScreen,
      plane,
      planeClip,
      layoutZoom,
      options.colorFormats,
      pinLabels,
      canvasEdit?.preview,
      canvasEdit?.mode,
      viewer,
      draft?.id,
      renaming,
      pinSelection,
      idSet,
      pageRevision,
      topicEditor,
      one,
      showNames,
      drawn,
      destination,
      frames,
      active,
      contents,
      editLocked,
      tool,
      alt,
      orbiting,
      wheelModel,
      language,
    ],
  )
  const ui = (
    <PlaybackContext.Provider value={playback}>
      <StudioContext.Provider value={previewPrefs}>
        <main
          data-draft={projects?.state}
          data-document={projects?.kind}
          className={viewer ? 'hide viewer' : hidden ? 'hide' : ''}
          style={
            {
              '--model-background':
                canvas.modelBackground === 'transparent' ? undefined : canvas.modelBackground,
            } as React.CSSProperties
          }
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault()
            if (!tabs.enabled || !(e.target as Element).closest('header')) return
            const files = Array.from(e.dataTransfer.files).filter((f) => /\.goref$/i.test(f.name))
            if (files.length)
              void droppedFiles(files)
                .then((files) => state.current.drop(files))
                .catch(error)
          }}
          onContextMenu={(e) => e.preventDefault()}
          onPointerDownCapture={(e) => {
            const el = e.target as Element
            if (docs.active && !el.closest('.docEditor,.quickWrap,.topicEditor [data-topic]'))
              flushSync(() => docs.finish())
            else if (docs.topicEditor && el.closest('[data-topic]') && !el.closest('input'))
              flushSync(() => document.querySelector<HTMLInputElement>('.topicEditor input')?.blur())
          }}
          onPointerDown={(e) => {
            if (!viewer && draft && !(e.target as HTMLElement).closest('.board,.format,.quickWrap'))
              finishText()
            if (!(e.target as HTMLElement).closest('.menu,.quickWrap,.menuTrigger,.align')) dismiss()
            if (
              !(e.target as HTMLElement).closest('input,textarea,select') &&
              document.activeElement instanceof HTMLSelectElement
            )
              document.activeElement.blur()
          }}
        >
          <input
            type="file"
            multiple
            hidden
            accept=".mp3,.m4a,.wav,.ogg,.oga,.opus,.aac,.flac,.weba,.glb,.gltf,.obj,.stl,image/jpeg,image/webp,image/png,image/gif,image/bmp,image/avif,video/mp4,video/webm,video/quicktime,video/ogg,.md,.markdown,.pdf,.psd,.clip,.kra,.blend,.ai"
            ref={upload}
            onChange={(e) => {
              void importFiles(Array.from(e.target.files || []), uploadAt.current, replace.current)
              uploadAt.current = undefined
              e.target.value = ''
            }}
          />
          <input
            type="file"
            hidden
            accept=".goref"
            ref={file}
            onChange={(e) => {
              if (e.target.files?.[0]) void openProject(e.target.files[0])
              e.target.value = ''
            }}
          />
          {!viewer && (
            <Titlebar
              tabs={tabs}
              tabBar={tabs.bar ? <TabBar tabs={tabs} popup={menus.popup} /> : undefined}
              autoHide={options.autoHideTitlebar}
              keepVisible={renaming?.where === 'project' || tabs.dockAt !== undefined || tabDragVisible}
              title={tabs.linkedKey && folder ? folder.name + ' · ' + title : title}
              dirty={showDirty}
              fileMenu={fileMenu}
              activeMenu={menus.active}
              drawer={drawer}
              toggleLibrary={toggleLibrary}
              close={() => state.current.exit()}
              focus={fitSelected}
            >
              {renaming?.where === 'project' && (
                <div className="projectEdit">
                  <InlineName name={renaming.name} label={tr('Project name')} done={finishName} />
                </div>
              )}
            </Titlebar>
          )}
          {!viewer && tabs.enabled && (
            <TabTransfer
              tabs={tabs}
              source={{
                ids: () => {
                  const g = gesture.current
                  return g?.moved && g.type === 'move' ? g.ids : undefined
                },
                cancel: () => end(true),
                board: () => area.current,
                reveal: revealTabs,
              }}
            />
          )}
          {!viewer && menus.body}
          {tabs.pending && (
            <div className="panel importStatus" role="status">
              <span className="spin" />
              {tr('Opening project')}
            </div>
          )}
          <div className="stage" inert={tabs.busy || projects?.loading}>
            <div
              className={
                'board tool-' +
                (viewer ? 'select' : space ? 'pan' : tool) +
                (active
                  ? gesture.current?.type === 'pan'
                    ? ' moving panning'
                    : gesture.current?.type === 'orbit'
                      ? ' moving orbiting orbit' + gesture.current.button
                      : gesture.current?.type === 'crop'
                        ? ' moving cropping'
                        : gesture.current?.type === 'move' && selected.some((a) => !a.locked)
                          ? ' moving moveItem'
                          : ' moving'
                  : '')
              }
              ref={area}
              onPointerMoveCapture={(e) => {
                const pos = (pointer.current = local(e))
                movePreview(e.pointerType === 'touch' || editingPlacement ? undefined : pos)
              }}
              onPointerLeave={(e) => {
                movePreview()
                if (pendingLine && e.pointerType !== 'touch') setPendingLine({ ...pendingLine, cursor: undefined })
                showPorts(undefined)
              }}
              onPointerDownCapture={(e) => {
                pointer.current = local(e)
              }}
              {...(touch?.handlers ?? {
                onPointerDown: down,
                onPointerMove: move,
                onPointerUp: (e: PE<HTMLDivElement>) => end(false, local(e), e.shiftKey),
                onPointerCancel: () => end(true),
              })}
              onDoubleClick={(e) => {
                if (!viewer && e.target === e.currentTarget && tool === 'select') focus()
              }}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault()
                if (viewer || busy || modal || picker || draft) return
                const at = local(e)
                const url = transferURL(e.dataTransfer)
                const files = Array.from(e.dataTransfer.files)
                if (
                  files.length &&
                  (!url || files.some((f) => kindOf(f.name) !== 'link' || /\.goref$/i.test(f.name)))
                ) {
                  void droppedFiles(files)
                    .then((files) => state.current.drop(files, at))
                    .catch(error)
                } else {
                  const text = e.dataTransfer.getData('text/plain')
                  if (url) void addURL(url.url, 'auto', '', at, undefined, url.hint)
                  else if (text.trim()) add([textEntry(text)], at)
                }
              }}
              style={{
                ...(pitch ? {} : gridStyle(canvas, view.z, view.x, view.y)),
                cursor:
                  active && (gesture.current?.type === 'crop' || gesture.current?.type === 'noteResize')
                    ? cropCursor(gesture.current.edge!)
                    : pendingLine && !space && !active
                      ? 'crosshair'
                      : undefined,
              }}
            >
              {pitch > 0 && (
                <div
                  aria-hidden="true"
                  style={{
                    position: 'absolute',
                    pointerEvents: 'none',
                    inset: -border,
                    ...gridStyle(canvas, view.z, border, border),
                    transform: `translate3d(${pixel(view.x % pitch)}px,${pixel(view.y % pitch)}px,0)`,
                  }}
                />
              )}
              {placing && !space && !active && (
                <div
                  className="placePreview"
                  ref={boxPreview}
                  aria-hidden="true"
                  hidden={!previewAt.current}
                  style={{
                    left: previewAt.current?.x,
                    top: previewAt.current?.y,
                    marginLeft: placing === 'mindmap' ? initialRootOffset * previewScale : 0,
                    width: placeSize[placing].w,
                    height: placeSize[placing].h,
                    transform: 'translate(-50%, -50%) scale(' + previewScale + ')',
                  }}
                >
                  {placing === 'palette' ? (
                    <div className="palette">
                      {paletteColors(defaults.palette).palette.map((c, i) => (
                        <div key={i} style={{ backgroundColor: c }} />
                      ))}
                    </div>
                  ) : placing === 'mindmap' ? (
                    <MindMap nodes={initialTopics()} />
                  ) : (
                    <div className="mdPage">Markdown</div>
                  )}
                </div>
              )}
              {tool === 'box' && !space && !active && (
                <div
                  className="boxPreview"
                  ref={boxPreview}
                  aria-hidden="true"
                  hidden={!previewAt.current}
                  style={{
                    left: previewAt.current?.x,
                    top: previewAt.current?.y,
                    transform: 'translate(-50%, -50%) scale(' + previewScale + ')',
                  }}
                >
                  <BoxFace
                    a={{
                      id: 'preview',
                      color: defaults.box,
                      name: nextBoxName(),
                      kind: 'box',
                      x: 0,
                      y: 0,
                      w: 200,
                      h: 132,
                      added: 0,
                    }}
                    contents={[]}
                    target={false}
                  />
                </div>
              )}
              {!layerItems.length && !draft && !editLocked && tool !== 'box' && !placing && (
                <div className="empty">
                  <div className="dropIcon">
                    <ImagePlus />
                  </div>
                  <h2>{tr('Drop images, videos, audio, or 3D models here')}</h2>
                  <p>
                    {projects && !folder && !path
                      ? tr('Drafts are saved in this browser. Choose File → Save to download the project.')
                      : tr('Press Ctrl + V to paste an image, text, or a URL')}
                  </p>
                  <div>
                    <button className="primary" onClick={() => void importFiles()}>
                      <Plus />
                      {tr('Import assets')}{' '}
                    </button>
                    <button onClick={() => link()}>
                      <Link2 />
                      {tr('Add URL')}{' '}
                    </button>
                  </div>
                </div>
              )}
              {/* Labels and controls stay at their normal screen size. */}
              <div
                className="canvasPlane"
                style={{
                  transform: pan + ' scale(' + view.z / layoutZoom + ')',
                }}
              >
                {[...frames.values()].map(({ box, area, depth }) => {
                  // Cull at the live zoom, but lay out the frame at the same
                  // zoom as its children. The shared plane applies the rest.
                  const live = display(area, plane)
                  const r = scaleFrom ? display(area, { ...plane, z: layoutZoom }) : live
                  return (
                    intersects(live, planeClip) && (
                      <div
                        key={box.id}
                        data-expanded-box={box.id}
                        className={'inlineBox' + (destination === box.id ? ' dropping' : '')}
                        style={
                          {
                            ...pos(r),
                            ...gridStyle(canvas, layoutZoom, -r.x, -r.y),
                            zIndex: depth * 3,
                            '--folder': box.color ?? '#80b7ec',
                            '--box-gap': 12 * layoutZoom + 'px',
                          } as React.CSSProperties
                        }
                      >
                        {!contents.get(box.id)?.length && <span>{tr('This Box is empty')}</span>}
                      </div>
                    )
                  )
                })}
                <Panning.Provider value={panning}>
                  <PreviewZoom.Provider value={scaleFrom ? view.z : undefined}>
                    {sheetNodes}
                  </PreviewZoom.Provider>
                </Panning.Provider>
              </div>
              <div className="canvasPlane" style={{ transform: pan }}>
                {nameLayers.map((a) => {
                  if (a.kind === 'box') return null
                  const editing = renaming?.where === 'canvas' && renaming.id === a.id
                  if (!editing && (!hasTag(a) || hidden || draft?.id === a.id)) return null
                  const r = display(a, plane)
                  if (!editing && (r.w < 48 || !intersects(r, planeClip))) return null
                  if (!editing && (frames.size || pinLabels.size) && !(active && idSet.has(a.id))) {
                    // Name tags live above the board. Keep them off expanded
                    // canvases and the interactive values of color pins.
                    const depth = (a.parent && frames.get(a.parent)?.depth) || 0
                    const tag = rect(a.x, a.y - 20 / view.z, Math.min(a.w, 225 / view.z), 20 / view.z)
                    for (const frame of frames.values())
                      if (frame.depth > depth && intersects(tag, frame.area)) return null
                    for (const label of pinLabels.values())
                      if (intersects(tag, label)) return null
                  }
                  const x = editing ? clamp(r.x + view.x, 4, aw - 190) - view.x : r.x
                  const y = editing ? clamp(r.y + view.y - 24, 1, ah - 26) - view.y : r.y - 20
                  return (
                    <div
                      key={a.id}
                      data-item={a.id}
                      className={'nameTag' + (editing ? ' editing' : '') + (idSet.has(a.id) ? ' chosen' : '')}
                      style={{
                        transform: 'translate(' + x + 'px,' + y + 'px)',
                        maxWidth: editing ? 188 : Math.min(225, r.w),
                      }}
                    >
                      {editing ? (
                        <InlineName label={tr('Asset name')} name={a.name} done={finishName} />
                      ) : (
                        <button
                          title={a.name}
                          onPointerDown={(e) => {
                            if (e.button === 0 && !space) e.stopPropagation()
                          }}
                          onClick={() => {
                            if (!space) {
                              pick([a.id])
                              if (!editLocked && !a.locked)
                                setRename({ where: 'canvas', id: a.id, name: a.name })
                            }
                          }}
                        >
                          {a.name}
                        </button>
                      )}
                    </div>
                  )
                })}
              </div>
              {alt &&
                !canvasEdit?.mode &&
                !active &&
                !draft &&
                !editLocked &&
                !space &&
                tool === 'select' &&
                onScreen.map((a) =>
                  (canCrop(a) || a.kind === 'markdown') &&
                  !a.locked &&
                  intersects(display(a, view), screenRect) ? (
                    <CropEdges key={a.id} r={display(a, view)} id={a.id} />
                  ) : null,
                )}
              {active && gesture.current?.type === 'crop' && one && (
                <div className="cropGhost" style={pos(display(uncrop(one), view))} />
              )}
              {active && gesture.current?.type === 'orbit' && gesture.current.button === 2 && one && (
                <LightBall prefs={canvas} a={one} frame={frame} w={aw} h={ah} />
              )}
              {canvasEdit?.lighting && (
                <LightBall prefs={canvas} a={canvasEdit.lighting} frame={frame} w={aw} h={ah} />
              )}
              {canvasEdit?.overlay}
              {docs.overlay}
              {drawn && !canvasEdit?.mode && selected.length === 1 && one.kind === 'shape' && !one.crop
                ? !editLocked &&
                  !one.locked &&
                  shapeHandles(one).map((p, i) => {
                    const at = screen(p, view)
                    return (
                      <span
                        key={i}
                        inert={tool !== 'select'}
                        data-handle={i}
                        className={'shapeHandle ' + (one.shape === 'rectangle' ? 'handle' + i : 'endpoint')}
                        style={{ left: at.x, top: at.y }}
                      />
                    )
                  })
                : drawn &&
                  tool !== 'pen' &&
                  !canvasEdit?.mode && (
                    <div className="frame" style={pos(frame)}>
                      {!editLocked &&
                        tool === 'select' &&
                        selected.length === 1 &&
                        one.paper &&
                        !one.locked &&
                        !one.crop &&
                        ['w', 'e'].map((side) => (
                          <span
                            key={side}
                            data-paper-edge={side}
                            title={tr('Drag to set width, double-click to fit text')}
                            onDoubleClick={(e) => {
                              e.stopPropagation()
                              if (one.fixedPaperWidth || one.paperMin) {
                                const next = measureText({
                                  ...one,
                                  fixedPaperWidth: undefined,
                                  paperMin: undefined,
                                })
                                change(merge(level, [next]))
                              }
                            }}
                          />
                        ))}
                      {!editLocked &&
                        tool === 'select' &&
                        !docs.topicEditor &&
                        selected.every((a) => resizable(a) && !a.locked) &&
                        [0, 1, 2, 3].map((i) => <span key={i} data-corner={i} className={'corner c' + i} />)}
                    </div>
                  )}
              {pendingLine && !space && !active && (
                <ConnectionPreview view={view} start={pendingLine.from} trace={pendingTrace} />
              )}
              {paperRect && (
                <div
                  className="stickyOutline"
                  style={{ ...pos(paperRect), background: defaults.sticky.paper }}
                />
              )}
              {portHint &&
                !editLocked &&
                !draft &&
                !space &&
                !caption &&
                !modal &&
                !picker &&
                (quickPort ||
                  lineTool ||
                  gesture.current?.type === 'shape' ||
                  gesture.current?.type === 'reshape') && (
                  <Ports nearby={portHint} view={view} quick={quickPort} touch={!!touchPorts} items={level} />
                )}
              {editingLine && !editLocked && (
                <LineEditor
                  a={editingLine}
                  view={view}
                  done={(label) => {
                    editCaption(undefined)
                    if (label !== undefined)
                      change(merge(level, [{ ...editingLine, lineLabel: label || undefined }]))
                  }}
                />
              )}
              {guides.map((g, i) => {
                const vertical = g.axis === 'x'
                const start = screen(vertical ? pt(g.value, g.from) : pt(g.from, g.value), view)
                const length = (g.to - g.from) * view.z
                return (
                  <span
                    key={g.axis + i}
                    aria-hidden
                    className={'snapGuide ' + g.axis + (g.gap ? ' distance' : '')}
                    style={{
                      left: Math.round(start.x),
                      top: Math.round(start.y),
                      width: vertical ? 1 : length,
                      height: vertical ? length : 1,
                    }}
                  >
                    {g.gap !== undefined && <b>{Number(g.gap.toFixed(2))} px</b>}
                  </span>
                )
              })}
              {marquee && <div className="marquee" style={pos(marquee)} />}
              {/* The draft stays in state while a narrow viewport hides its editor. */}
              {!viewer && draft && (
                <TextEditor
                  key={draft.id}
                  a={draft}
                  view={view}
                  span={span}
                  select={setSpan}
                  revision={revision}
                  picking={!!picker}
                  enterNewline={options.enterNewline}
                  finish={finishText}
                  update={(text) => edit((a) => (a ? measureText(retext(a, text)) : a))}
                />
              )}
            </div>
            {tool === 'eyedropper' && !space && !viewer && !busy && !modal && !picker && (
              <ColorSampler
                key={project + '/' + (folder?.id ?? '')}
                ref={colorSampler}
                width={aw}
                height={ah}
                formats={options.colorFormats}
                place={placeColorPin}
                notify={notify}
              />
            )}
            {!hidden && (
              <>
                {folder && !inBoxTab && (
                  <div className="boxTrail panel">
                    <button title={tr('Go up one level  Alt+←')} onClick={() => enterBox(folder.parent)}>
                      <CornerLeftUp />
                      <span>
                        {board.items.find((a) => a.id === folder.parent)?.name ?? tr('Main canvas')}
                      </span>
                    </button>
                    <i />
                    <b title={folder.name}>{folder.name}</b>
                    {moveOut}
                  </div>
                )}
                <ToolRail
                  key={options.toolbarSide + options.autoHideToolbar}
                  side={options.toolbarSide}
                  autoHide={options.autoHideToolbar}
                  rail={railRef}
                  configure={configureRail}
                >
                  {tools.slice(0, 2).map(([k, Icon, title]) => (
                    <Button
                      key={k}
                      title={titleFor(k, title)}
                      active={space ? k === 'pan' : chosenTool === k}
                      onClick={() => chooseTool(k)}
                    >
                      <Icon fill={k === 'select' ? 'currentColor' : 'none'} />
                    </Button>
                  ))}
                  {toolGroups.map((group, i) => {
                    const keys = group.filter((k) => visible.includes(k))
                    return (
                      keys.length > 0 && (
                        <div key={i}>
                          <hr />
                          {keys.map((k) => {
                            const Icon = toolIcons[k]
                            return (
                              <Button
                                key={k}
                                cls={k === 'snap' ? 'snapToggle' : ''}
                                title={titleFor(k, tooltip[k])}
                                disabled={editLocked && k !== 'snap' && k !== 'eyedropper'}
                                active={k === 'snap' ? moveSnap : !space && chosenTool === k}
                                onClick={buttons[k]}
                              >
                                <Icon />
                              </Button>
                            )
                          })}
                        </div>
                      )
                    )
                  })}
                  {!!overflow.length && (
                    <Button title={tr('Other tools')} onClick={moreTools}>
                      <Ellipsis />
                    </Button>
                  )}
                </ToolRail>
                {!draft &&
                  !active &&
                  !selectionQuick &&
                  (toolsStyle || tool === 'text' || tool === 'sticky') && (
                    <div
                      className="format quick panel"
                      aria-label="QuickBar"
                      onWheel={(e) => {
                        if (e.deltaY) {
                          e.stopPropagation()
                          formatWheel?.((e.deltaY < 0 ? 1 : -1) * (e.shiftKey ? 10 : 1))
                        }
                      }}
                      onPointerDown={(e) => {
                        if (!(e.target as HTMLElement).closest('input,select')) e.preventDefault()
                      }}
                    >
                      {format}
                    </div>
                  )}
                {(showCanvasControls || snapGrid || editLocked) && (
                  <div className="bottom">
                    <div className={showCanvasControls ? 'panel zoom' : 'floatingToggles'}>
                      {showCanvasControls && (
                        <>
                          <Button title={titleFor('zoomOut', tr('Zoom out'))} onClick={() => zoomBy(1 / 1.2)}>
                            <Minus />
                          </Button>
                          <button
                            title={titleFor('actual', tr('Reset to 100%'))}
                            className="percent"
                            onClick={() => zoomBy(1 / view.z)}
                          >
                            {Math.round(view.z * 100)}%
                          </button>
                          <Button title={titleFor('zoomIn', tr('Zoom in'))} onClick={() => zoomBy(1.2)}>
                            <Plus />
                          </Button>
                          <i />
                          <Button title={titleFor('fitAll', tr('Fit all  0'))} onClick={() => focus()}>
                            <Scan />
                          </Button>
                        </>
                      )}
                      {(showCanvasControls || snapGrid) && (
                        <Button
                          cls={showCanvasControls ? 'snapToggle' : 'snapToggle panel'}
                          title={tr('Snap to grid')}
                          active={snapGrid}
                          onClick={toggleGridSnap}
                        >
                          <Grid3X3 />
                        </Button>
                      )}
                      {(showCanvasControls || editLocked) && (
                        <Button
                          cls={showCanvasControls ? 'editLock' : 'editLock panel'}
                          active={editLocked}
                          title={titleFor(
                            'lock',
                            (editLocked ? tr('Unlock editing') : tr('Lock editing')) + '  Ctrl+R',
                          )}
                          onClick={toggleEditLock}
                        >
                          {editLocked ? <Lock /> : <LockOpen />}
                        </Button>
                      )}
                    </div>
                    {showCanvasControls && (
                      <Button
                        title={titleFor('settings', tr('Settings  Ctrl ,'))}
                        cls="panel"
                        onClick={settings}
                      >
                        <Settings2 />
                      </Button>
                    )}
                  </div>
                )}
                {drawer && (
                  <Library
                    rightRail={rightRail}
                    key={'library:' + (folder?.id ?? project)}
                    list={inline.withHidden(
                      gesture.current?.type === 'orbit'
                        ? level
                        : wheelModel
                          ? merge(items, [wheelModel])
                          : items,
                    )}
                    setVisibility={setLayerVisibility}
                    editLocked={editLocked}
                    ids={ids}
                    select={pick}
                    locate={locate}
                    o={order}
                    set={setOrder}
                    layout={arrangeNow}
                    close={toggleLibrary}
                    preview={(id) => {
                      const a = items.find((i) => i.id === id)
                      if (a?.kind === 'box') doubleClickBox(a)
                      else inspect(id)
                    }}
                    renaming={renaming}
                    rename={setRename}
                    done={finishName}
                    reorder={reorder}
                    folderMenu={folderMenu}
                    context={(id, at) => {
                      dismiss()
                      T('select')
                      if (!idSet.has(id)) S([id])
                      contextRequest.current = { p: local({ clientX: at.x, clientY: at.y }), onItem: true }
                      setContextPending(true)
                    }}
                  />
                )}
                {!editLocked &&
                  canvasEdit?.mode !== 'crop' &&
                  (draft || docs.active || selectionQuick) &&
                  !renaming &&
                  !editingLine &&
                  !active &&
                  !modal && (
                    <QuickBar
                      rightRail={rightRail}
                      key={'quick:' + project}
                      revision={quickRevision}
                      drawer={drawer}
                      modelMode={canvasEdit?.modelMode}
                      format={docs.controls ?? format}
                      wheel={formatWheel}
                      editing={!!draft || docs.active}
                      items={draft ? [draft] : selected}
                      act={act}
                      moreActions={moreActions}
                      arrange={arrangeNow}
                      o={order}
                      set={setOrder}
                      at={quickAt}
                      width={aw}
                      height={ah}
                      menu={menu}
                      toggle={toggle}
                    />
                  )}
              </>
            )}
            {reader.controls}
            {viewer && browser && <browser.OpenButton open={() => modalOpen('Open project')} />}
            {hidden && !viewer && (
              <button
                className="restore panel"
                title={titleFor('focusMode', tr('Exit focus mode  Tab'))}
                onClick={() => hide(false)}
              >
                <Focus />
              </button>
            )}
          </div>

          {picker && <ColorPicker session={picker} />}
          {!viewer && modal === 'pickRegion' && area.current && (
            <RegionPicker
              area={area.current}
              view={view}
              close={() => D('')}
              choose={(r) => {
                setExportRegion(r)
                D('exportRegion')
              }}
            />
          )}
          {!viewer && (modal === 'exportSelection' || modal === 'exportRegion') && (
            <Modal
              title={(modal === 'exportSelection' ? tr('Export as one image…') : tr('Export area…')).replace(/…$/, '')}
              close={() => D('')}
            >
              <ExportPanel
                board={board}
                canvas={canvas}
                list={modal === 'exportSelection' ? selected : items}
                region={modal === 'exportRegion' ? exportRegion : undefined}
                again={() => D('pickRegion')}
                cancel={() => D('')}
                save={(list, frame, options) =>
                  void runExport(() => exportPicture({ ...board, canvas }, list, frame, options))
                }
              />
            </Modal>
          )}
          {!viewer && modal === 'guide' && (
            <Modal title={tr('Welcome to GoRef')} close={() => D('')}>
              <ToolSetup
                value={options.toolbar}
                change={(toolbar) => updatePrefs({ toolbar })}
                close={() => D('')}
              />
            </Modal>
          )}
          {!viewer && modal === 'tools' && (
            <Modal title={tr('Favorite tools')} close={() => D('')}>
              <FavoriteSettings value={options.toolbar} change={(toolbar) => updatePrefs({ toolbar })} />
            </Modal>
          )}
          {modal === 'help' && (
            <Modal title={tr('Controls guide')} close={() => D('')}>
              <Help tabs={tabs.enabled && !detached} />
            </Modal>
          )}
          {modal === 'url' && (
            <Modal title={tr('Add URL')} close={() => D('')}>
              <UrlForm
                initial={url}
                mode={defaults.urlMode}
                add={(src, kind, name) => {
                  remember({ urlMode: kind })
                  void addURL(src, kind, name, urlAt.current)
                }}
              />
            </Modal>
          )}
          {modal === 'editUrl' && one && (
            <Modal title={tr('Edit URL')} close={() => D('')}>
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  const src = validURL(url)
                  if (src) {
                    void addURL(src, 'auto', one.name, undefined, one.id)
                  }
                }}
              >
                <input
                  autoFocus
                  aria-label={tr('Source URL')}
                  type="url"
                  value={url}
                  onChange={(e) => setURL(e.target.value)}
                />
                <button className="primary" disabled={!validURL(url)}>
                  {tr('Apply')}{' '}
                </button>
              </form>
            </Modal>
          )}
          {tabAnswer && (
            <Modal title={tr('Save changes?')} close={() => answerClose('cancel')}>
              <p>{tr('“{name}” has unsaved changes.').replace('{name}', () => title)}</p>
              <div className="actions">
                <button className="danger" onClick={() => answerClose('discard')}>
                  {tr('Discard changes')}
                </button>
                <div className="spacer" />
                <button onClick={() => answerClose('cancel')}>{tr('Cancel')}</button>
                <button className="primary" onClick={() => answerClose('save')}>
                  {tr('Save')}
                </button>
              </div>
            </Modal>
          )}
          {!desktop && modal === 'confirm' && (
            <Modal title={tr('Save changes?')} close={() => D('')}>
              <p>{tr('“{name}” has unsaved changes.').replace('{name}', () => board.name)}</p>
              <div className="actions">
                <button
                  className="danger"
                  onClick={() => {
                    D('')
                    awaiting?.()
                  }}
                >
                  {tr('Discard changes')}{' '}
                </button>
                <div className="spacer" />
                <button onClick={() => D('')}>{tr('Cancel')}</button>
                <button
                  className="primary"
                  onClick={() =>
                    void write().then((ok) => {
                      if (ok) awaiting?.()
                    })
                  }
                >
                  {tr('Save')}{' '}
                </button>
              </div>
            </Modal>
          )}
          {modal === 'prefs' && !browser && (
            <aside className="browserSettings panel">
              <SettingsPanel value={prefs} update={updatePrefs} />
              <button onClick={() => D('')}>{tr('Close')}</button>
            </aside>
          )}
          {modal === 'prefs' && browser && !viewer && (
            <Modal title={tr('Settings…').replace('…', '')} close={() => D('')}>
              <SettingsPanel
                value={prefs}
                update={updatePrefs}
                extra={(page) =>
                  page === 4 ? touch?.settings : browser?.settings(page, projects?.status ?? '')
                }
              />
            </Modal>
          )}
          {projects?.loading && (
            <div className="veil busy">
              <div className="panel" role="status">
                {tr('Opening project')}
              </div>
            </div>
          )}
          {browser && projects && browser.isPanel(modal) && (!viewer || modal === 'Open project') && (
            <Modal title={tr(modal)} close={() => D('')}>
              <browser.WebPanel
                name={modal}
                projects={projects}
                locked={editLocked}
                picker={() => {
                  D('')
                  file.current?.click()
                }}
                back={
                  folder
                    ? () => {
                        D('')
                        enterBox(folder.parent)
                      }
                    : undefined
                }
                {...{ board, items, selected, canvas }}
                open={modalOpen}
                insert={(a) => {
                  D('')
                  add([a], uploadAt.current)
                  uploadAt.current = undefined
                }}
                apply={(a) => {
                  if (modal === 'Asset properties' && one?.id === a.id) {
                    const update = propertyUpdate(one, a)
                    if (update) remember(update)
                  }
                  D('')
                  change(merge(items, [a]))
                }}
                commit={(b) => {
                  commit(b)
                  if (!b.items.some((a) => a.asset?.missing)) D('')
                }}
                run={(task) => {
                  D('')
                  setBusy(tr('Exporting assets'))
                  void task(encodeWeb!)
                    .catch(error)
                    .finally(() => setBusy(''))
                }}
              />
            </Modal>
          )}
          {sampling && !busy && !importer.progress && !toast && (
            <div role="status" className="panel importStatus">
              <span className="spin" />
              {tr('Extracting palette')}{' '}
            </div>
          )}
          {importer.progress && (
            <div role="status" className="panel importStatus">
              <span>
                {tr('Importing')}{' '}
                {importer.progress.total > 1
                  ? ' ' + importer.progress.done + ' / ' + importer.progress.total
                  : ''}
              </span>
              <div className="importTrack">
                {importer.progress.total > 1 ? (
                  <i style={{ width: (100 * importer.progress.done) / importer.progress.total + '%' }} />
                ) : (
                  <i className="indeterminate" />
                )}
              </div>
              <CloseButton title={tr('Cancel import')} onClick={importer.cancel} />
            </div>
          )}
          {(busy || conversion) && (
            <div className="veil busy">
              <div className="panel" role="status">
                {savePercent === undefined ? <span className="spin" /> : null}
                {conversion?.status ?? busy}
                {conversion && (
                  <CloseButton
                    title={tr('Cancel conversion')}
                    onClick={() => conversion.controller.abort()}
                  />
                )}
                {savePercent !== undefined && (
                  <>
                    <div
                      className="importTrack"
                      role="progressbar"
                      aria-label={busy}
                      aria-valuenow={savePercent}
                      aria-valuemin={0}
                      aria-valuemax={100}
                    >
                      <i style={{ width: savePercent + '%' }} />
                    </div>
                    <span className="savePercent">{savePercent}%</span>
                  </>
                )}
              </div>
            </div>
          )}
          {toast && !importer.progress && (
            <div role="status" className="toast">
              {toast}
            </div>
          )}
        </main>
      </StudioContext.Provider>
    </PlaybackContext.Provider>
  )
  return <ShortcutContext.Provider value={options.shortcuts}>{ui}</ShortcutContext.Provider>
}
const root = createRoot(document.getElementById('root')!)
function renderWindow() {
  root.render(
    win?.label === 'update' ? (
      <UpdatePrompt />
    ) : win?.label === 'save-changes' ? (
      <SaveChanges />
    ) : win?.label === 'settings' ? (
      <Preferences />
    ) : (
      <App />
    ),
  )
}
renderWindow()
async function checkLanguage() {
  const previous = systemLanguage
  await syncLocale()
  if (previous !== systemLanguage) {
    theme(readApp())
    renderWindow()
  }
}
window.addEventListener('languagechange', checkLanguage)
if (desktop) window.addEventListener('focus', checkLanguage)
