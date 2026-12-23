import { tr } from '../i18n.ts'
import { useEffect, useRef, useState } from 'react'
import { FolderOpen, ArrowLeft } from 'lucide-react'
import type { Tabs } from '../tabs'
import type { Board, Item, CanvasPrefs } from '../model'
import { pt, uid, clamp, bounds } from '../model'
import type { Command } from '../Menu'
import { sleepMedia } from '../storage'
import { firstVisit } from './startup'
import { example, openBoard } from './board'
import { Documents, Offline } from './Controls'
import { restoreDraft, write, rememberCurrent, type Session, type Backup } from './drafts'
import { Exports, Relink, unavailable } from './Files'
import { AudioEditor } from './Editors'
export { useCanvasEdit } from './CanvasEdit'
import { Properties } from './Format'
import { Online, localCopy, AddLink, bookmark } from './Online'
export { useTransfer } from './transfer'
export { useScreen, useMatch, useTouch, OpenButton } from './touch'
import './browser.css'

export function fitReading(items: Item[], w: number, h: number, limit: number) {
  if (!items.length) return { x: w / 2, y: h / 2, z: 1 }
  const b = bounds(items)
  const gap = 14
  const top = w > h ? gap : 58
  const z = clamp(Math.min((w - gap * 2) / Math.max(1, b.w), (h - top - gap) / Math.max(1, b.h)), 0.03, limit)
  return { x: w / 2 - (b.x + b.w / 2) * z, y: (h + top - gap) / 2 - (b.y + b.h / 2) * z, z }
}
type Snapshot = Backup & { board: Board; canvas: CanvasPrefs }
type Entry = Session & { snapshot: Snapshot; pending?: boolean; failure?: string }
const sessionKey = 'goref-open-boards'
type SavedTab = { id: string; pinned: boolean }
type Source = () => Promise<Board>
async function cameraExample() {
  const r = await fetch(import.meta.env.BASE_URL + 'camera.goref')
  if (!r.ok) throw Error(tr('Could not load the example'))
  return openBoard(new File([await r.blob()], 'camera.goref'))
}
export function useProjects(
  tabs: Tabs,
  board: Board,
  viewer: boolean,
  modal: (s: string) => void,
  notify: (s: string) => void,
) {
  const cache = useRef(new Map<string, Entry>()).current
  const queue = useRef(Promise.resolve())
  const [, refresh] = useState(0)
  const [loading, busy] = useState(true)
  const { project, canvas, path, dirty } = tabs.active.sheet
  const entry = cache.get(project)
  const unsaved = !!path && dirty
  const changed =
    entry &&
    (entry.snapshot.board !== board ||
      entry.snapshot.canvas !== canvas ||
      entry.snapshot.fileName !== path ||
      entry.snapshot.unsaved !== unsaved)
  function display(board: Board, source: Partial<Session> & Backup = {}, pinned = false) {
    const { id = uid(), revision, fileName = '', unsaved = false } = source
    modal('')
    const existing = tabs.list.some((t) => t.sheet.project === id)
    tabs.openBrowser(board, id, pinned, fileName, unsaved)
    if (existing) return
    const s = tabs.active.sheet
    const snapshot = { board: s.board, canvas: s.canvas, fileName, unsaved }
    const row = { id, revision, snapshot }
    cache.set(id, row)
    if (fileName && !revision && !viewer) persist(row, snapshot)
    if (unavailable(board.items).length && !viewer && !tabs.editor.options.editLocked) modal('Relink assets')
  }
  function persist(entry: Entry, snapshot: Snapshot) {
    Object.assign(entry, { snapshot, pending: true, failure: '' })
    queue.current = queue.current
      .then(async () => {
        // A newer keystroke can supersede a queued snapshot. Only the latest
        // one may clear pending or report a storage failure for this tab.
        if (entry.snapshot !== snapshot) return
        const { board, canvas, fileName, unsaved } = snapshot
        await write(entry, { ...board, canvas }, { fileName, unsaved })
        if (entry.snapshot === snapshot) entry.pending = false
      })
      .catch((e) => {
        if (entry.snapshot !== snapshot) return
        entry.pending = false
        entry.failure = String(e.message || tr('Local save failed. Download a backup of the project.'))
        notify(entry.failure!)
      })
      .finally(() => {
        if (entry.snapshot === snapshot) refresh((n) => n + 1)
      })
  }
  async function load(task: () => Promise<void>) {
    busy(true)
    try {
      await task()
    } catch (e) {
      tabs.editor.error(e)
    } finally {
      busy(false)
    }
  }
  function file(source: Source, fileName?: string) {
    void load(async () => display(await source(), { fileName }))
  }
  function recovered(row: Backup) {
    if (row.unsaved && !viewer) notify(tr('Changes restored. Choose Save to download the updated project.'))
  }
  function resume(task: () => ReturnType<typeof restoreDraft>) {
    void load(async () => {
      const row = await task()
      if (!row) throw Error(tr('Local project not found'))
      display(row.board, row)
      recovered(row)
    })
  }
  useEffect(() => {
    void load(async () => {
      const requested = location.hash.match(/^#board=([a-f0-9-]+)$/)?.[1]
      const { blank, restoreTabs } = tabs.editor.options
      if (!requested && blank && !viewer) return
      const current = await restoreDraft(requested).catch(() => {
        notify(tr('Could not read local projects. Check the save status.'))
        return undefined
      })
      if (!current) {
        if (firstVisit && !requested) display(await cameraExample())
        return
      }
      let list: SavedTab[] = []
      if (!requested || requested === current.id) {
        try {
          const stored = JSON.parse(sessionStorage.getItem(sessionKey) || '[]')
          if (restoreTabs && tabs.enabled && !viewer && Array.isArray(stored)) list = stored
        } catch {}
      }
      for (const tab of list) {
        const row = tab.id === current.id ? current : await restoreDraft(tab.id).catch(() => undefined)
        if (row) display(row.board, row, tab.pinned)
      }
      display(current.board, current)
      recovered(current)
    })
  }, [])
  useEffect(() => {
    if (loading) return
    const snapshot = { board, canvas, fileName: path, unsaved }
    // Leave untouched blank tabs and examples out of the drafts list.
    if (!entry) cache.set(project, { id: project, snapshot })
    else if (!viewer && changed) persist(entry, snapshot)
    const live = new Set([...tabs.list, ...tabs.closed].map((t) => t.sheet.project))
    for (const id of cache.keys()) if (!live.has(id)) cache.delete(id)
  }, [project, board, canvas, path, unsaved, loading, viewer])
  const pauseTabs = tabs.editor.options.pauseTabs
  useEffect(() => {
    if (loading || !pauseTabs) return
    const timer = setTimeout(() => {
      if (tabs.active.sheet.project === project && !tabs.busy && tabs.editor.ready())
        sleepMedia(tabs.active.sheet.board.items)
    }, 4000)
    return () => clearTimeout(timer)
  }, [loading, project, pauseTabs, tabs])
  const doc = entry?.revision ? project : ''
  const open = tabs.list.flatMap(({ sheet, pinned }) =>
    cache.get(sheet.project)?.revision ? [{ id: sheet.project, pinned }] : [],
  )
  const signature = JSON.stringify(open)
  useEffect(() => {
    if (loading) return
    if (doc) {
      history.replaceState(null, '', '#board=' + doc)
      void rememberCurrent(doc).catch(() => {})
    } else if (location.hash.startsWith('#board='))
      history.replaceState(null, '', location.pathname + location.search)
    if (!viewer)
      try {
        sessionStorage.setItem(sessionKey, signature)
      } catch {}
  }, [doc, loading, signature, viewer])
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if ([...cache.values()].some((row) => row.pending || row.failure)) {
        e.preventDefault()
        e.returnValue = true
      }
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [])
  const examples: Command = [
    tr('Examples'),
    [
      ['Basic', () => file(example), '', false, 'image'],
      ['3D', () => file(cameraExample), '', false, 'model'],
    ],
    '',
    false,
    'folder',
  ]
  const rows: Command[] = [
    [tr('Local projects'), () => modal('Local projects'), '', false, 'recent'],
    examples,
    [tr('Export & share'), () => modal('Export & share'), '', false, 'share'],
  ]
  if (unavailable(board.items).length)
    rows.push([
      tr('Relink assets'),
      () => modal('Relink assets'),
      '',
      tabs.editor.options.editLocked,
      'relink',
    ])
  const documents = (
    <Documents
      protectedIds={new Set(tabs.list.map((t) => t.sheet.project))}
      current={doc}
      open={resume}
      removed={viewer ? undefined : (id) => cache.delete(id)}
    />
  )
  const pending = entry?.pending || (!viewer && changed)
  const kind = path ? 'project' : 'draft'
  const status =
    entry?.failure ||
    (pending
      ? tr('Saving in this browser…')
      : path
        ? unsaved
          ? tr(
              'Unsaved changes are in this browser. Choose Save to download an updated .goref file. The original stays unchanged.',
            )
          : tr('Save project files manually. This browser keeps a recovery copy automatically.')
        : doc
          ? tr('Draft saved in this browser. Choose Save to download a .goref project file.')
          : tr('Drafts are saved automatically in this browser after you edit.'))
  return {
    loading,
    documents,
    status,
    rows,
    kind,
    state: entry?.failure ? 'error' : pending ? 'pending' : doc ? 'saved' : 'clean',
    open: (f: File) => file(() => openBoard(f), f.name),
    canLeave: !!entry?.revision && !pending && !entry.failure,
  }
}
export function settings(page: number, status: string) {
  if (page === 0)
    return (
      <div className="webPanel">
        <h4>{tr('Local projects')}</h4>
        <p>{status}</p>
        <Offline />
      </div>
    )
  if (page === 6)
    return (
      <p>
        <a href={import.meta.env.BASE_URL + 'FFMPEG.txt'} target="_blank" rel="noreferrer">
          FFmpeg
        </a>
      </p>
    )
}
export function extras(
  a: Item,
  open: (s: string) => void,
  edit: (mode: 'model' | 'crop') => void,
): Command[] {
  const rows: Command[] = []
  if (a.src) rows.push([tr('Online preview'), () => open('Online preview'), '', false, 'play'])
  if (!a.locked) {
    if (a.asset && !a.asset.missing) {
      if (a.kind === 'model') rows.push([tr('3D mode'), () => edit('model'), '', false, 'model'])
      if (a.kind === 'audio' && a.duration)
        rows.push([tr('Edit audio clip'), () => open('Edit audio clip'), '', false, 'audio'])
    }
    if (
      !a.src &&
      !a.colorPin &&
      !a.asset?.missing &&
      !['audio', 'box', 'link', 'markdown', 'pdf', 'mindmap'].includes(a.kind)
    )
      rows.push([tr('Crop'), () => edit('crop'), '', false, 'edit'])
    rows.push([tr('Asset properties'), () => open('Asset properties'), '', false, 'rename'])
  }
  return rows
}
const panels = [
  'Open project',
  'Local projects',
  'Export & share',
  'Relink assets',
  'Edit audio clip',
  'Asset properties',
  'Online preview',
  'Add link',
] as const
type WebPanel = (typeof panels)[number]
export function isPanel(name: string): name is WebPanel {
  return panels.some((panel) => panel === name)
}
type WebPanelProps = {
  name: WebPanel
  picker: () => void
  back?: () => void
  projects: ReturnType<typeof useProjects>
  board: Board
  items: Item[]
  selected: Item[]
  canvas: CanvasPrefs
  open: (s: string) => void
  apply: (a: Item) => void
  commit: (b: Board) => void
  insert: (a: Item) => void
  run: React.ComponentProps<typeof Exports>['run']
  locked: boolean
}
export function WebPanel({
  name,
  picker,
  back,
  projects,
  selected,
  board,
  items,
  canvas,
  open,
  apply,
  commit,
  insert,
  run,
  locked,
}: WebPanelProps) {
  const a = selected[0]
  const props = { a, apply }
  return (
    <div className="webPanel">
      {name === 'Open project' && (
        <>
          <p>
            {board.name} · {tr('Read-only')}
          </p>
          {back && (
            <button onClick={back}>
              <ArrowLeft />
              {tr('Back to parent')}
            </button>
          )}
          <button className="primary" onClick={picker}>
            <FolderOpen />
            {tr('Open .goref')}
          </button>
          <h4>{tr('Local projects')}</h4>
          {projects.documents}
        </>
      )}
      {name === 'Local projects' && projects.documents}
      {name === 'Add link' && (
        <AddLink add={(url, label, mode) => insert(bookmark(url, pt(0, 0), label, mode))} />
      )}
      {name === 'Export & share' && (
        <Exports
          board={board}
          chosen={selected}
          items={items}
          canvas={canvas}
          run={run}
          relink={() => open('Relink assets')}
        />
      )}
      {a && name === 'Asset properties' && <Properties {...props} />}
      {a && name === 'Edit audio clip' && <AudioEditor {...props} />}
      {a && name === 'Online preview' && (
        <Online
          a={a}
          importFile={
            locked
              ? undefined
              : () =>
                  run(async () => {
                    const result = await localCopy(a, new AbortController().signal)
                    insert({ ...result, name: a.name })
                  })
          }
        />
      )}
      {name === 'Relink assets' && !locked && (
        <Relink
          list={board.items}
          replace={(asset, next) => {
            commit({
              ...board,
              items: board.items.map((a) =>
                a.asset?.id === asset.id
                  ? {
                      ...a,
                      asset: next.asset,
                      ...(a.kind === 'pdf'
                        ? { pages: next.pages, page: Math.min(a.page!, next.pages!) }
                        : {}),
                      naturalW: next.naturalW,
                      naturalH: next.naturalH,
                      duration: next.duration,
                    }
                  : a,
              ),
            })
          }}
        />
      )}
    </div>
  )
}
export async function encode(a: Item, signal: AbortSignal, report: (s: string) => void) {
  return (await import('./encode')).encode(a, signal, report)
}
