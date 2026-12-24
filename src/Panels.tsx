import { useShortcuts } from './ShortcutContext'
import { actionFor, keysFor, type Action as Shortcut } from './shortcuts'
import { ControlsGuide } from './ControlsGuide'
import { FileText, FilePenLine, FileBox, Network } from 'lucide-react'
import { tr, localized } from './i18n.ts'
import { InlineName, type Rename } from './InlineName.tsx'
import { layerTree, orderedItems, type Branch, type Slot } from './layers.ts'
import { useLayerDrag } from './LayerDrag.tsx'
import { groupPath } from './objects.ts'
import { LibraryFrame } from './LibraryFrame.tsx'
import { NumberField } from './NumberField.tsx'
import { Choice } from './Choice.tsx'
import { useRef, useState, useLayoutEffect, type ReactNode } from 'react'
import {
  Box,
  Sun,
  SunDim,
  AudioLines,
  Scan,
  RotateCcw,
  ArrowDownWideNarrow,
  ArrowUpWideNarrow,
  Search,
  GalleryHorizontalEnd,
  Grid2X2,
  LayoutDashboard,
  Rows3,
  Columns3,
  AlignStartVertical,
  AlignCenterVertical,
  AlignEndVertical,
  AlignStartHorizontal,
  AlignCenterHorizontal,
  AlignEndHorizontal,
  AlignVerticalDistributeCenter,
  AlignHorizontalDistributeCenter,
  Group,
  FolderSync,
  Ungroup,
  Lock,
  LockOpen,
  Trash2,
  Copy,
  SlidersHorizontal,
  Ellipsis,
  BringToFront,
  SendToBack,
  FlipHorizontal2,
  PencilLine,
  Layers,
  ChevronRight,
  ChevronDown,
  FolderOpen,
  Blend,
  Folder,
  FolderInput,
  Shapes,
  Link2,
  Image as ImageIcon,
  Film,
  Palette,
  Type,
  TextCursorInput,
  ArrowUpRight,
  Focus,
  SquareDashedMousePointer,
  MoveHorizontal,
  MoveVertical,
} from 'lucide-react'
import {
  type Layout,
  type Item,
  type Sort,
  type Kind,
  type Point,
  clamp,
  types,
  sorts,
  bytes,
  validURL,
} from './model.ts'
import { Thumbnail, Button, CloseButton } from './Media.tsx'
import { desktop, visit } from './storage.ts'
export const icons = {
  box: Folder,
  shape: Shapes,
  model: Box,
  image: ImageIcon,
  video: Film,
  audio: AudioLines,
  ink: PencilLine,
  markdown: FilePenLine,
  mindmap: Network,
  pdf: FileText,
  file: FileBox,
  text: Type,
  link: Link2,
  palette: Palette,
}
export type Order = { sort: Sort; reverse: boolean; cols: number; gap: number }
function SortOptions({ o, set }: { o: Order; set: (a: Order) => void }) {
  return (
    <div className="sorts">
      <Choice
        label={tr('Sort by')}
        value={o.sort}
        options={Object.entries(sorts)}
        onChange={(value) => set({ ...o, sort: value as Sort })}
      />
      <Button
        title={o.reverse ? tr('Descending') : tr('Ascending')}
        onClick={() => set({ ...o, reverse: !o.reverse })}
      >
        {o.reverse ? <ArrowDownWideNarrow /> : <ArrowUpWideNarrow />}
      </Button>
    </div>
  )
}
export function Library({
  rightRail,
  list,
  ids,
  select,
  o,
  set,
  layout,
  close,
  preview,
  context,
  reorder,
  locate,
  editLocked,
  folderMenu,
  renaming,
  rename,
  done,
}: {
  rightRail: boolean
  list: Item[]
  ids: string[]
  select: (a: string[], show?: boolean) => void
  o: Order
  set: (v: Order) => void
  layout: (l: Layout, items: Item[]) => void
  close: () => void
  preview: (id: string) => void
  context: (id: string, p: Point) => void
  renaming?: Rename
  rename: (edit: Rename) => void
  done: (s?: string) => void
  reorder: (members: string[], slot: Slot, from?: string[]) => void
  locate: (members: string[], fit?: boolean) => void
  editLocked: boolean
  folderMenu: (members: string[], path: string[], at: Point) => void
}) {
  const { prefs } = useShortcuts()
  const lockedIds = new Set(list.filter((a) => a.locked).map((a) => a.id))
  const kinds = new Set(list.map((a) => a.kind))
  const [filter, K] = useState<Kind | ''>(''),
    [q, Q] = useState('')
  const k = filter && kinds.has(filter) ? filter : ''
  useLayoutEffect(() => {
    if (filter && !k) K('')
  }, [filter, k])
  const [closed, collapse] = useState(new Set<string>())
  const second = useRef({ id: '', at: 0 })
  function delayed(r: Rename) {
    if (editLocked) return false
    const now = performance.now(),
      gap = now - second.current.at
    if (second.current.id === r.id && gap >= 450 && gap <= 1800) {
      second.current = { id: '', at: 0 }
      rename(r)
      return true
    }
    second.current = { id: r.id, at: now }
    return false
  }
  const anchor = useRef<string>('')
  const found = orderedItems(
    list.filter(
      (a) =>
        (!k || a.kind === k) &&
        [a.name, ...groupPath(a), a.text, a.src, ...(a.tags ?? [])]
          .join(' ')
          .toLowerCase()
          .includes(q.toLowerCase()),
    ),
    o.sort,
    o.reverse,
  )
  const matches = new Set(found.map((a) => a.id))
  const tree = layerTree(
    found,
    list.filter((a) => !matches.has(a.id)),
  )
  const visible: { node: Item | Branch; depth: number; key: string; folded: boolean }[] = []
  function flatten(parent: Branch) {
    for (const node of parent.rows) {
      const branch = 'members' in node
      const key = branch ? JSON.stringify(node.path) : node.id
      const folded = branch && closed.has(key)
      visible.push({ node, depth: parent.path.length, key, folded })
      if (branch && !folded) flatten(node)
    }
  }
  flatten(tree)
  const {
    start,
    handlers,
    preview: dragPreview,
    ghost,
  } = useLayerDrag(visible, list, o.sort === 'order' && o.reverse, editLocked, reorder)
  const target = dragPreview?.inside
  const ordered = visible.flatMap(({ node }) => ('id' in node ? [node] : []))
  return (
    <LibraryFrame rightRail={rightRail}>
      <div className="title">
        <Layers />
        <b>{tr('Asset library')}</b>
        <small>{list.length}</small>
        <div className="spacer" />
        <CloseButton title={tr('Close asset library')} onClick={close} />
      </div>
      <div className="search">
        <Search />
        <input
          placeholder={tr('Search names, URLs, or groups')}
          aria-label={tr('Search assets')}
          value={q}
          onChange={(e) => Q(e.target.value)}
        />
      </div>
      <div className="kinds">
        <Button title={tr('All assets')} active={!k} onClick={() => K('')}>
          <Layers />
        </Button>
        {(Object.keys(icons) as Kind[]).map((key) => {
          if (!kinds.has(key)) return null
          const Icon = icons[key]
          return (
            <Button key={key} title={types[key]} onClick={() => K(k === key ? '' : key)} active={key === k}>
              <Icon />
            </Button>
          )
        })}
      </div>
      <SortOptions o={o} set={set} />
      <div className={'list' + (dragPreview ? ' regrouping' : '')} {...handlers}>
        {ghost}
        {dragPreview && (
          <div className={'rootDrop' + (target === '[]' ? ' receiving' : '')} data-group-path="[]">
            {tr('Move to top level')}{' '}
          </div>
        )}
        {visible.map(({ node, depth, key, folded }, index) => {
          const indent = Math.min(depth, 9) * 14
          if ('members' in node) {
            const readOnly = editLocked || node.members.some((id) => lockedIds.has(id))
            const all = node.members.every((id) => ids.includes(id))
            const Icon = folded ? Folder : FolderOpen
            const Arrow = folded ? ChevronRight : ChevronDown
            return (
              <div
                key={key}
                data-layer-index={index}
                data-group-path={key}
                className={'groupRow' + (all ? ' picked' : '') + (target === key ? ' receiving' : '')}
                style={{ paddingLeft: indent }}
                role="group"
                aria-label={node.title}
                onContextMenu={(e) => {
                  e.preventDefault()
                  e.stopPropagation()
                  const box = e.currentTarget.getBoundingClientRect()
                  folderMenu(node.members, node.path, {
                    x: e.clientX || box.left + 24,
                    y: e.clientY || box.top + 14,
                  })
                }}
              >
                <button
                  className="fold"
                  aria-label={(folded ? tr('Expand') : tr('Collapse')) + node.title}
                  aria-expanded={!folded}
                  onClick={() => {
                    const next = new Set(closed)
                    if (folded) next.delete(key)
                    else next.add(key)
                    collapse(next)
                  }}
                >
                  <Arrow />
                </button>
                {renaming?.where === 'group' && renaming.id === key ? (
                  <InlineName label={tr('Group name')} name={node.title} done={done} />
                ) : (
                  <button
                    className="folderRow"
                    onKeyDown={(e) => {
                      if (!readOnly && actionFor(prefs, e.nativeEvent) === 'rename') {
                        e.preventDefault()
                        e.stopPropagation()
                        rename({ where: 'group', id: key, name: node.title })
                      }
                    }}
                    onPointerDown={(e) => start(e, node, node.members, node.path)}
                    onDoubleClick={(e) => {
                      if (!e.ctrlKey && !e.shiftKey) locate(node.members, true)
                    }}
                    aria-pressed={all}
                    title={node.title}
                    onClick={(e) => {
                      if (
                        !e.ctrlKey &&
                        all &&
                        !readOnly &&
                        e.detail < 2 &&
                        delayed({ where: 'group', id: key, name: node.title })
                      )
                        return
                      if (!all) second.current = { id: key, at: performance.now() }
                      anchor.current = ''
                      if (e.ctrlKey)
                        select(
                          all
                            ? ids.filter((i) => !node.members.includes(i))
                            : [...new Set([...ids, ...node.members])],
                        )
                      else locate(node.members)
                    }}
                  >
                    <Icon />
                    <span>{node.title}</span>
                    <small>{node.members.length}</small>
                  </button>
                )}
              </div>
            )
          }
          const a = node
          const selected = ids.includes(a.id)
          const editing = renaming?.where === 'list' && renaming.id === a.id
          return (
            <div
              role={editing ? undefined : 'button'}
              tabIndex={editing ? undefined : 0}
              key={a.id}
              data-layer-index={index}
              data-row={a.id}
              title={editing ? undefined : a.name}
              onPointerDown={(e) => !editing && start(e, a, selected ? ids : [a.id])}
              style={{ paddingLeft: 5 + indent }}
              className={'entry ' + (selected || editing ? 'picked' : '')}
              aria-pressed={editing ? undefined : selected}
              onContextMenu={(e) => {
                if (editing) return
                e.preventDefault()
                e.stopPropagation()
                const r = e.currentTarget.getBoundingClientRect()
                context(a.id, { x: e.clientX || r.left + 32, y: e.clientY || r.top + 12 })
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  e.stopPropagation()
                  locate([a.id], true)
                  return
                }
                if (e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey)) {
                  e.stopPropagation()
                  e.preventDefault()
                  const b = e.currentTarget.getBoundingClientRect()
                  context(a.id, { x: b.left + 32, y: b.top + 12 })
                }
              }}
              onDoubleClick={() => !editing && preview(a.id)}
              onClick={(e) => {
                if (editing) return
                if (
                  !e.ctrlKey &&
                  !e.shiftKey &&
                  selected &&
                  !a.locked &&
                  e.detail < 2 &&
                  delayed({ where: 'list', id: a.id, name: a.name })
                )
                  return
                if (!selected) second.current = { id: a.id, at: performance.now() }
                const index = ordered.findIndex((f) => f.id === anchor.current)
                if (e.shiftKey && index !== -1) {
                  const end = ordered.indexOf(a)
                  const range = ordered.slice(Math.min(index, end), Math.max(index, end) + 1).map((f) => f.id)
                  select(e.ctrlKey ? [...new Set([...ids, ...range])] : range)
                } else {
                  anchor.current = a.id
                  if (e.ctrlKey) select(selected ? ids.filter((i) => i !== a.id) : [...ids, a.id])
                  else locate([a.id])
                }
              }}
            >
              <Thumbnail a={a} />
              {editing ? (
                <InlineName label={tr('Asset name')} name={a.name} done={done} />
              ) : (
                <span>
                  <b>{a.name}</b>
                  <small>
                    {types[a.kind]}
                    {a.asset?.missing
                      ? tr(' · Missing')
                      : a.asset && a.kind !== 'audio' && a.kind !== 'video'
                        ? ' · ' + bytes(a.asset.size)
                        : ''}
                  </small>
                </span>
              )}
              {a.locked ? <Lock /> : a.asset?.missing ? <FolderSync /> : null}
            </div>
          )
        })}
        {!found.length && <p>{tr('No matching assets')}</p>}
      </div>
      <div className="libFoot">
        <button
          disabled={!found.length}
          onClick={() =>
            select(
              found.map((a) => a.id),
              true,
            )
          }
        >
          <SquareDashedMousePointer />
          {tr('Select all')} {found.length}
          {tr(' items')}{' '}
        </button>
        <button
          disabled={editLocked || found.length < 2}
          title={tr('Arrange filtered assets in list order')}
          onClick={() => layout('grid', found)}
        >
          <Grid2X2 />
          {tr('Apply grid')}{' '}
        </button>
      </div>
    </LibraryFrame>
  )
}
export function MenuRow({
  icon,
  label,
  hint = '',
  run,
  danger = false,
}: {
  icon: ReactNode
  label: string
  hint?: string
  run: () => void
  danger?: boolean
}) {
  return (
    <button className={'row ' + (danger ? 'danger' : '')} onClick={run}>
      <span className="menuGlyph">{icon}</span>
      <span className="commandLabel">{label}</span>
      <span className="spacer" />
      <small>{hint}</small>
    </button>
  )
}
export type Action =
  | 'light'
  | 'fitModel'
  | 'resetPose'
  | 'extract'
  | 'group'
  | 'lock'
  | 'delete'
  | 'duplicate'
  | 'front'
  | 'back'
  | 'raise'
  | 'lower'
  | 'flip'
  | 'gray'
  | 'box'
  | 'rename'
  | 'focus'
  | 'edit'
  | 'relink'
type Commands = {
  items: Item[]
  act: (a: Action) => void
  arrange: (l: Layout) => void
  o: Order
  set: (v: Order) => void
}
export const layouts: [Layout, string, typeof Grid2X2][] = localized(() => [
  ['justify', tr('Equal-height rows'), GalleryHorizontalEnd],
  ['grid', tr('Grid layout'), Grid2X2],
  ['masonry', tr('Masonry'), LayoutDashboard],
  ['row', tr('Arrange horizontally'), Columns3],
  ['column', tr('Arrange vertically'), Rows3],
])
export const alignments: [Layout, string, typeof Grid2X2][] = localized(() => [
  ['left', tr('Align left'), AlignStartVertical],
  ['center', tr('Center horizontally'), AlignCenterVertical],
  ['right', tr('Align right'), AlignEndVertical],
  ['top', tr('Align top'), AlignStartHorizontal],
  ['middle', tr('Center vertically'), AlignCenterHorizontal],
  ['bottom', tr('Align bottom'), AlignEndHorizontal],
  ['spaceX', tr('Distribute horizontally'), AlignHorizontalDistributeCenter],
  ['spaceY', tr('Distribute vertically'), AlignVerticalDistributeCenter],
  ['equalW', tr('Match width'), MoveHorizontal],
  ['equalH', tr('Match height'), MoveVertical],
])
export function QuickBar({
  rightRail,
  items,
  act,
  arrange,
  o,
  set,
  at,
  revision,
  width,
  height,
  menu,
  toggle,
  format,
  editing,
  drawer,
  wheel,
  modelMode,
}: Commands & {
  rightRail: boolean
  modelMode?: { active: boolean; button: ReactNode }
  revision: number
  at: Point
  width: number
  height: number
  menu: string
  format?: ReactNode
  editing?: boolean
  drawer: boolean
  wheel?: (step: number) => void
  toggle: (s: string) => void
}) {
  const { hint, title } = useShortcuts()
  const n = items.length,
    a = items[0],
    many = n > 1,
    hasLocked = items.some((a) => a.locked),
    locked = items.every((a) => a.locked),
    grouped = !!a.group && items.every((c) => c.group === a.group)
  const more = menu === 'more'
  const bar = useRef<HTMLDivElement>(null)
  const [barWidth, measure] = useState(0)
  useLayoutEffect(() => {
    const el = bar.current!
    const update = () => measure(el.offsetWidth)
    update()
    const observer = new ResizeObserver(update)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  const [panel, obstacle] = useState<{ l: number; r: number; t: number; b: number }>()
  useLayoutEffect(() => {
    const lib = bar.current?.parentElement?.querySelector<HTMLElement>('.library')
    if (!lib || !drawer) {
      obstacle(undefined)
      return
    }
    const update = () =>
      obstacle({
        l: lib.offsetLeft,
        r: lib.offsetLeft + lib.offsetWidth,
        t: lib.offsetTop,
        b: lib.offsetTop + lib.offsetHeight,
      })
    update()
    const observer = new MutationObserver(update)
    observer.observe(lib, { attributes: true, attributeFilter: ['style'] })
    return () => observer.disconnect()
  }, [drawer])
  // Formatting and layout can change the selection bounds or reorder IDs.
  // Pin the first screen position until the selection or navigation changes.
  // Still apply the live viewport and library constraints below.
  const snapshot = () => ({ at, revision, width, height, ids: new Set(items.map((item) => item.id)) })
  const [anchor, setAnchor] = useState(snapshot)
  if (
    anchor.revision !== revision ||
    anchor.width !== width ||
    anchor.height !== height ||
    anchor.ids.size !== n ||
    items.some((item) => !anchor.ids.has(item.id))
  )
    setAnchor(snapshot())
  const half = barWidth / 2,
    edge = half + 8
  // Leave the tool rail accessible, even for the longer text toolbar.
  const inset = width >= barWidth + 80 ? 62 : 0
  const left = edge + (rightRail ? 0 : inset)
  const right = width - edge - (rightRail ? inset : 0)
  let x = clamp(anchor.at.x, left, right),
    y = clamp(anchor.at.y, 6, height - 44)
  if (panel && x + edge > panel.l && x - edge < panel.r && y + 44 > panel.t && y - 8 < panel.b) {
    const options = [
      { x: panel.l - edge, y },
      { x: panel.r + edge, y },
      { x, y: panel.t - 44 },
      { x, y: panel.b + 8 },
    ].filter((p) => p.x >= left && p.x <= right && p.y >= 6 && p.y <= height - 44)
    const distance = (p: Point) => Math.hypot(p.x - x, p.y - y)
    const nearest = options.sort((a, b) => distance(a) - distance(b))[0]
    if (nearest) {
      x = nearest.x
      y = nearest.y
    }
  }
  const make = (k: Action) => () => act(k)
  const expanded = more || menu === 'align'
  if (locked)
    return (
      <div className="quickWrap" ref={bar} style={{ left: x, top: y }}>
        <div className="quick panel" aria-label="QuickBar">
          <Button title={title('focus', tr('Fit selection  F'))} onClick={make('focus')}>
            <Focus />
          </Button>
          <Button title={tr('Duplicate')} onClick={make('duplicate')}>
            <Copy />
          </Button>
          <i />
          <Button title={tr('Unlock')} onClick={make('lock')} active>
            <Lock />
          </Button>
        </div>
      </div>
    )
  return (
    <div className="quickWrap" ref={bar} style={{ left: x, top: y }}>
      <div
        className="quick panel"
        aria-label="QuickBar"
        onWheel={(e) => {
          if (wheel && e.deltaY) {
            e.stopPropagation()
            wheel((e.deltaY < 0 ? 1 : -1) * (e.shiftKey ? 10 : 1))
          }
        }}
        onPointerDown={(e) => {
          if (editing && !(e.target as HTMLElement).closest('input,select')) e.preventDefault()
        }}
      >
        {format}
        {!editing && (
          <>
            {format && <i />}
            {many ? (
              <>
                <strong>
                  {n}
                  {tr(' items')}
                </strong>
                <i />
                {layouts.map(([l, label, Icon]) => (
                  <Button key={l} title={label} onClick={() => arrange(l)}>
                    <Icon />
                  </Button>
                ))}
                <Button
                  title={tr('Sort, space, and align')}
                  active={menu === 'align'}
                  onClick={() => toggle('align')}
                >
                  <SlidersHorizontal />
                </Button>
                <i />
                <Button
                  title={grouped ? tr('Ungroup') : tr('Create group')}
                  disabled={hasLocked}
                  onClick={make('group')}
                >
                  {grouped ? <Ungroup /> : <Group />}
                </Button>
              </>
            ) : (
              <>
                {a.kind === 'model' && !a.asset?.missing && (
                  <>
                    {modelMode?.button ?? (
                      <span
                        className="orbitHint"
                        title={tr(
                          'Alt＋left mouse to rotate · Middle mouse to pan · Right mouse to light · Scroll to zoom',
                        )}
                      >
                        <Box />
                        Alt
                      </span>
                    )}
                    <Button
                      cls={modelMode?.active ? 'modelLight' : ''}
                      title={tr('Lighting')}
                      active={!a.light?.unlit}
                      disabled={a.locked}
                      onClick={make('light')}
                    >
                      {a.light?.unlit ? <SunDim /> : <Sun />}
                    </Button>
                    <Button title={tr('Fit model bounds')} onClick={make('fitModel')} disabled={a.locked}>
                      <Scan />
                    </Button>
                    <Button
                      title={tr('Reset 3D view')}
                      onClick={make('resetPose')}
                      disabled={a.locked || !a.pose}
                    >
                      <RotateCcw />
                    </Button>
                    <i />
                  </>
                )}
                {a.kind === 'audio' || a.kind === 'video' || a.kind === 'model' || a.kind === 'image' ? (
                  <Button title={title('focus', tr('Fit selection  F'))} onClick={make('focus')}>
                    <Focus />
                  </Button>
                ) : a.kind === 'box' ? (
                  <Button title={tr('Enter Box')} onClick={make('edit')}>
                    <Folder />
                  </Button>
                ) : a.kind === 'file' ? (
                  <Button
                    title={desktop ? tr('Open in default app') : tr('Download original')}
                    onClick={make('edit')}
                    disabled={!!a.asset?.missing}
                  >
                    <ArrowUpRight />
                  </Button>
                ) : a.kind === 'link' ? (
                  <Button title={tr('Open web page')} onClick={() => visit(a.src)}>
                    <ArrowUpRight />
                  </Button>
                ) : ['palette', 'ink', 'shape', 'mindmap', 'markdown', 'pdf'].includes(a.kind) ? null : (
                  <Button title={tr('Edit content')} onClick={make('edit')}>
                    <PencilLine />
                  </Button>
                )}
                {a.asset?.missing && (
                  <Button title={tr('Relink local file')} onClick={make('relink')}>
                    <FolderSync />
                  </Button>
                )}
                {a.kind === 'image' && !a.asset?.missing && (
                  <Button title={tr('Extract palette from image')} onClick={make('extract')}>
                    <Palette />
                  </Button>
                )}
                {a.kind === 'image' && (
                  <Button title={tr('Grayscale preview')} active={!!a.grayscale} onClick={make('gray')}>
                    <Blend />
                  </Button>
                )}
                {a.kind === 'image' && (
                  <Button title={tr('Flip horizontally')} onClick={make('flip')}>
                    <FlipHorizontal2 />
                  </Button>
                )}
                <Button title={title('rename', tr('Rename  F2'))} onClick={make('rename')}>
                  <TextCursorInput />
                </Button>
                <Button title={tr('Duplicate')} onClick={make('duplicate')}>
                  <Copy />
                </Button>
                <i />
              </>
            )}
            <Button title={tr('Lock object')} onClick={make('lock')} active={false}>
              <LockOpen />
            </Button>
            <Button title={tr('Delete')} onClick={make('delete')} cls="danger">
              <Trash2 />
            </Button>
            <Button title={tr('More actions')} active={more} onClick={() => toggle('more')}>
              <Ellipsis />
            </Button>
          </>
        )}
      </div>
      {expanded && (
        <div
          style={
            y + 15 > height / 2 ? { bottom: 41, maxHeight: y - 14 } : { top: 41, maxHeight: height - y - 48 }
          }
          className={'sub panel ' + (more ? 'menu' : 'align')}
        >
          {more ? (
            <>
              <MenuRow
                icon={<Focus />}
                label={tr('Focus selection')}
                run={make('focus')}
                hint={hint('focus')}
              />
              {!many && (
                <MenuRow
                  icon={<TextCursorInput />}
                  label={tr('Rename')}
                  run={make('rename')}
                  hint={hint('rename')}
                />
              )}
              {a.asset && !many && (
                <MenuRow icon={<FolderSync />} label={tr('Relink local file')} run={make('relink')} />
              )}
              {!many && validURL(a.src || '') && (
                <MenuRow icon={<ArrowUpRight />} label={tr('Open in browser')} run={() => visit(a.src)} />
              )}
              <MenuRow icon={<FolderInput />} label={tr('Move into new Box')} run={make('box')} />
              {!hasLocked && (
                <>
                  <MenuRow icon={<BringToFront />} label={tr('Bring to front')} run={make('front')} />
                  <MenuRow icon={<SendToBack />} label={tr('Send to back')} run={make('back')} />
                </>
              )}
              <MenuRow
                icon={<Copy />}
                label={tr('Duplicate')}
                run={make('duplicate')}
                hint={hint('duplicate')}
              />
              {items.some((i) => i.kind === 'image' && !i.locked) && (
                <MenuRow
                  icon={<FlipHorizontal2 />}
                  label={tr('Flip image horizontally')}
                  run={make('flip')}
                />
              )}
            </>
          ) : (
            <>
              <SortOptions o={o} set={set} />
              <div className="num">
                <span>{tr('Columns')}</span>
                <NumberField
                  name={tr('Columns')}
                  lo={0}
                  hi={n}
                  auto
                  value={o.cols}
                  change={(cols) => set({ ...o, cols })}
                />
                <span>{tr('Spacing')}</span>
                <NumberField
                  name={tr('Spacing')}
                  lo={0}
                  hi={999}
                  value={o.gap}
                  change={(gap) => set({ ...o, gap })}
                />
              </div>
              <button className="primary" onClick={() => arrange('grid')}>
                <Grid2X2 />
                {tr('Sort and arrange in a grid')}{' '}
              </button>
              <div className="aligns">
                {alignments.map(([l, label, Icon]) => (
                  <Button key={l} title={label} onClick={() => arrange(l)}>
                    <Icon />
                  </Button>
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  )
}
export function Help({ tabs }: { tabs: boolean }) {
  const { prefs } = useShortcuts()
  const keys = (...commands: Shortcut[]) =>
    commands.map((a) => keysFor(prefs, a).join(' / ') || '—').join(' / ')
  return (
    <ControlsGuide>
      <div className="keys">
        {[
          [tr('Pan canvas'), tr('Right drag / Middle mouse / Space + drag')],
          [tr('Return to Select or Pan'), tr('Right-click')],
          [tr('Zoom around cursor'), tr('Mouse wheel')],
          [tr('Select, pan'), keys('select', 'pan')],
          [tr('Pen, text, erase'), keys('pen', 'text', 'erase')],
          [tr('Decrease tool size'), keys('smaller')],
          [tr('Increase tool size'), keys('larger')],
          [tr('Eyedropper'), keys('eyedropper')],
          [tr('Rectangle, line, arrow'), keys('rectangle', 'line', 'arrow')],
          [tr('Add Box, go up one level'), keys('box') + ' / Alt ←'],
          [tr('Skip back or forward 5 seconds'), '← / →'],
          [tr('Trim audio'), tr('Alt + drag waveform edges')],
          [tr('Grayscale preview, rename'), keys('grayscale', 'rename')],
          [tr('Multi-select, select an individual group member'), 'Shift / Alt'],
          [tr('Select all, group or ungroup'), keys('selectAll', 'group')],
          [tr('Focus selection, fit all'), keys('focus', 'fitAll')],
          ...(desktop ? [[tr('New project in new window'), 'Ctrl Shift N']] : []),
          [tr('Open, save, save as'), keys('open', 'save', 'saveAs')],
          [tr('Undo, redo'), keys('undo', 'redo')],
          [tr('Rotate, pan, and light 3D models'), tr('Alt + left, middle, or right mouse button')],
          [tr('Zoom model, crop bounds'), tr('Alt + scroll, drag edges')],
          [tr('Copy objects, paste'), 'Ctrl C / V'],
          [tr('Lock editing'), keys('lock')],
          [tr('Focus mode'), keys('focusMode')],
          [tr('Exit focus mode'), 'Esc'],
          ...(tabs
            ? [
                [tr('Next tab'), 'Ctrl Tab / Ctrl PgDn'],
                [tr('Previous tab'), 'Ctrl Shift Tab / Ctrl PgUp'],
                [tr('Project tabs'), 'Ctrl 1–9'],
                [tr('New tab'), keys('newTab')],
                [tr('Close tab'), keys('closeTab')],
                [tr('Reopen closed tab'), keys('reopen')],
                ...(desktop ? [[tr('Move to separate window'), 'Ctrl Shift M']] : []),
              ]
            : []),
          [tr('Add link, import'), keys('link', 'import')],
          [tr('Asset library, settings'), keys('library', 'settings')],
        ].map(([title, key]) => (
          <div key={title}>
            {title}
            <kbd>{key}</kbd>
          </div>
        ))}
      </div>
    </ControlsGuide>
  )
}
