import { isLine, validAnchor, resolveConnections } from './connections.ts'
import { filePreview, pruneFilePreviews } from './filePreview.ts'
import { validEffects } from './rich.ts'
import { validDocument, maxNote, isDocument, restoreMapBounds } from './documents.ts'
import { tr } from './i18n.ts'
import { validCrop } from './crop.ts'
import { validPose, validLight, type PreviewPrefs } from './orbit.ts'
import { checkParents, shapes } from './objects.ts'
import { invoke, isTauri, convertFileSrc, Channel } from '@tauri-apps/api/core'
import { getCurrentWindow } from '@tauri-apps/api/window'
import {
  type Asset,
  type Board,
  type Item,
  type Mode,
  uid,
  kindOf,
  item,
  rect,
  types,
  validURL,
} from './model.ts'
export const desktop = isTauri()
export const win = desktop ? getCurrentWindow() : null
const local = new Map<string, { file: Blob; url?: string }>()
export function browserFile(id: string) {
  return local.get(id)?.file
}
export function remember(name: string, file: Blob, id: string = uid()): Asset {
  if (local.has(id)) throw Error('Asset already loaded')
  local.set(id, { file })
  return { id, name, size: file.size, missing: false }
}
export function source(a: Item) {
  if (!a.asset) return a.kind === 'video' || a.kind === 'audio' ? a.playbackSrc || a.src : a.src
  if (desktop) return convertFileSrc(a.asset.id, 'gorefmedia')
  const value = local.get(a.asset.id)
  return value && (value.url ??= URL.createObjectURL(value.file))
}
// Keep the original Blob for undo, clipboard and project export. A dormant
// tab does not need live media URLs, which can pin the browser's decoded data.
export function sleepMedia(active: Item[]) {
  const keep = new Set(active.flatMap((a) => (a.asset ? [a.asset.id] : [])))
  for (const [id, value] of local) {
    if (!value.url || keep.has(id)) continue
    URL.revokeObjectURL(value.url)
    value.url = undefined
  }
}
export function visit(url?: string) {
  if (!url || !validURL(url)) return
  if (desktop) void invoke('launch_url', { url })
  else window.open(url, '_blank', 'noopener,noreferrer')
}
type WebView = {
  postMessageWithAdditionalObjects: (key: string, files: File[]) => void
  addEventListener: (type: 'message', receive: (e: MessageEvent) => void) => void
  removeEventListener: (type: 'message', receive: (e: MessageEvent) => void) => void
}
export async function droppedFiles(files: File[]): Promise<File[] | string[]> {
  const view = (window as Window & { chrome?: { webview?: WebView } }).chrome?.webview
  if (!desktop || !view?.postMessageWithAdditionalObjects) return files
  return new Promise((resolve) => {
    const key = crypto.randomUUID()
    function done(paths: string[]) {
      view!.removeEventListener('message', receive)
      clearTimeout(timer)
      resolve(paths.length === files.length ? paths : files)
    }
    function receive(e: MessageEvent) {
      if (e.data?.gorefFiles === key && Array.isArray(e.data.paths)) done(e.data.paths)
    }
    const timer = window.setTimeout(() => done([]), 2500)
    view.addEventListener('message', receive)
    try {
      view.postMessageWithAdditionalObjects('goref-files:' + key, files)
    } catch {
      done([])
    }
  })
}
export const choose = (paths?: string[], single = false) => invoke<Asset[]>('pick', { paths, single })
export async function fromFile(f: File) {
  if (!desktop) return remember(f.name, f)
  return invoke<Asset>('paste_media', new Uint8Array(await f.arrayBuffer()), {
    headers: { 'x-name': encodeURIComponent(f.name) },
  })
}
export function release(items: Item[]) {
  const ids = new Set(items.flatMap((a) => (a.asset ? [a.asset.id] : [])))
  pruneFilePreviews((id) => !ids.has(id))
  if (desktop) void invoke('release', { keep: [...ids] })
  else
    for (const [k, v] of local)
      if (!ids.has(k)) {
        if (v.url) URL.revokeObjectURL(v.url)
        local.delete(k)
      }
}
export async function discard(assets: Asset[]) {
  const ids = assets.map((a) => a.id)
  if (!ids.length) return
  pruneFilePreviews((id) => ids.includes(id))
  if (desktop) await invoke('discard_assets', { ids })
  else
    for (const id of ids) {
      const src = local.get(id)
      if (src?.url) URL.revokeObjectURL(src.url)
      local.delete(id)
    }
}
export async function probe(
  a: Item,
  signal?: AbortSignal,
  timeout = 6500,
  preview?: PreviewPrefs,
  strict = false,
): Promise<Item> {
  signal?.throwIfAborted()
  if (a.kind === 'file' && a.asset) {
    const preview = await filePreview(a, signal)
    signal?.throwIfAborted()
    if (!preview) return { ...a, w: 280, h: 240 }
    const { naturalWidth: naturalW, naturalHeight: naturalH } = preview
    const scale = Math.min(420 / naturalW, 300 / naturalH)
    return { ...a, naturalW, naturalH, w: naturalW * scale, h: naturalH * scale }
  }
  const src = source(a)
  if (src && a.kind === 'markdown' && a.asset) {
    if (a.asset.size > maxNote) throw Error(tr('Markdown exceeds 2 MB'))
    const response = await fetch(src, { signal })
    if (!response.ok) throw Error(tr('Asset not found'))
    const text = new TextDecoder('utf-8', { fatal: true }).decode(await response.arrayBuffer())
    const { measureNote } = await import('./markdown')
    signal?.throwIfAborted()
    return { ...a, asset: undefined, text, ...measureNote(text) }
  }
  if (src && a.kind === 'pdf' && a.asset) {
    const { measurePDF } = await import('./pdf')
    return { ...a, ...(await measurePDF(src, signal, strict)) }
  }
  if (src && a.kind === 'model' && a.asset) {
    const { snapshot, measureModel } = await import('./studio.ts')
    const frame = await measureModel(a.asset, src, a.pose, signal)
    const modelRatio = frame.w / frame.h
    await snapshot(a.asset, src, a.pose, signal, a.light, preview, preview?.previewWidth, modelRatio)
    return { ...a, w: frame.w, h: frame.h, modelRatio }
  }
  if (!src || !['image', 'video', 'audio'].includes(a.kind)) return a
  if (a.kind === 'audio') a = { ...a, w: 384, h: 104 }
  const el = a.kind === 'image' ? new Image() : document.createElement('video')
  return new Promise((resolve, reject) => {
    let complete = false
    const done = (ok = false) => {
      if (complete) return
      complete = true
      clearTimeout(timer)
      signal?.removeEventListener('abort', cancel)
      if (ok) {
        const [w, h] =
          el instanceof HTMLVideoElement
            ? [el.videoWidth, el.videoHeight]
            : [el.naturalWidth, el.naturalHeight]
        if (
          el instanceof HTMLVideoElement &&
          (a.kind === 'audio' || (!w && !h && a.src)) &&
          Number.isFinite(el.duration)
        ) {
          a = { ...a, kind: 'audio', w: 384, h: 104, duration: el.duration }
        } else if (w && h) {
          const scale = Math.min(420 / w, 360 / h, 1)
          a = { ...a, naturalW: w, naturalH: h, w: w * scale, h: h * scale }
          if (el instanceof HTMLVideoElement && Number.isFinite(el.duration)) a.duration = el.duration
        }
      }
      el.removeAttribute('src')
      if (el instanceof HTMLVideoElement) el.load()
      if (strict && !(a.kind === 'audio' ? a.duration : a.naturalW && a.naturalH))
        reject(Error(tr('Invalid asset data')))
      else resolve(a)
    }
    const cancel = () => done()
    signal?.addEventListener('abort', cancel, { once: true })
    const timer = setTimeout(done, timeout)
    el.onerror = () => done()
    if (el instanceof HTMLVideoElement) {
      el.preload = 'metadata'
      el.onloadedmetadata = () => done(true)
    } else el.onload = () => done(true)
    el.src = src
  })
}
export async function importAssets(
  assets: Asset[],
  signal: AbortSignal,
  progress: (done: number, total: number) => void,
  preview: PreviewPrefs,
) {
  const result: Item[] = []
  let done = 0
  progress(0, assets.length)
  for (let i = 0; i < assets.length; i += 8) {
    signal.throwIfAborted()
    result.push(
      ...(await Promise.all(
        assets.slice(i, i + 8).map(async (asset) => {
          const entry = await probe(
            item(kindOf(asset.name), asset.name, rect(0, 0, 360, 220), { asset }),
            signal,
            undefined,
            preview,
          )
          progress(++done, assets.length)
          return entry
        }),
      )),
    )
  }
  return result
}
export type Saved = { doc: string; path: string; size: number }
type Loaded = { board: string; doc: string; path: string; mode: Mode; assets: Record<string, Asset> }
const invalidFamily = (name?: string) =>
  name !== undefined && (typeof name !== 'string' || name.length > 256 || /[\x00-\x1f]/.test(name))
function parse(info: Loaded) {
  const board = JSON.parse(info.board) as Board & { documentVersion?: number }
  if (board.documentVersion !== undefined && board.documentVersion !== 1)
    throw Error(tr('Invalid project format'))
  delete board.documentVersion
  if (typeof board.name !== 'string' || !Array.isArray(board.items)) throw Error(tr('Invalid project format'))
  const seen = new Set<string>()
  for (const a of board.items) {
    if (
      !a ||
      typeof a.id !== 'string' ||
      seen.has(a.id) ||
      (a.hidden !== undefined && typeof a.hidden !== 'boolean') ||
      typeof a.name !== 'string' ||
      !Object.hasOwn(types, a.kind) ||
      ![a.w, a.h, a.x, a.y].every(Number.isFinite) ||
      a.w <= 0 ||
      a.h <= 0
    )
      throw Error(tr('Invalid asset data'))
    seen.add(a.id)
    if (a.asset) {
      if (!Object.hasOwn(info.assets, a.asset.id)) throw Error(tr('Missing asset index'))
      a.asset = info.assets[a.asset.id]
      delete a.src
    }
    if (!validDocument(a)) throw Error(tr('Invalid asset data'))
    const designFile = !!a.asset && kindOf(a.asset.name) === 'file'
    if (designFile !== (a.kind === 'file') || (designFile && (a.crop || a.flip)))
      throw Error(tr('Invalid asset data'))
    if (a.kind === 'video' && a.audioOnly && !a.asset) {
      a.kind = 'audio'
      delete a.audioOnly
      delete a.crop
    }
    if (
      a.trim !== undefined &&
      (a.kind !== 'audio' ||
        !a.trim ||
        ![a.trim.start, a.trim.end].every(Number.isFinite) ||
        a.trim.start < 0 ||
        a.trim.end <= a.trim.start)
    )
      throw Error(tr('Invalid audio range'))
    if (a.kind === 'audio' && ((!a.asset && !a.src) || a.crop)) throw Error(tr('Invalid audio data'))
    if (
      a.modelRatio !== undefined &&
      (a.kind !== 'model' || !Number.isFinite(a.modelRatio) || a.modelRatio < 0.01 || a.modelRatio > 100)
    )
      throw Error(tr('Invalid model scale'))
    if (a.crop !== undefined && !validCrop(a.crop)) throw Error(tr('Invalid crop range'))
    if (a.light !== undefined && (a.kind !== 'model' || !validLight(a.light)))
      throw Error(tr('Invalid lighting data'))
    if (
      a.kind === 'model' &&
      (!a.asset || kindOf(a.asset.name) !== 'model' || (a.pose !== undefined && !validPose(a.pose)))
    )
      throw Error(tr('Invalid 3D model data'))
    if (a.pinUrl && (typeof a.pinUrl !== 'string' || !validURL(a.pinUrl))) delete a.pinUrl
    if (a.src && !/^\/sample\/[a-z]+\.(webp|mp4)$/.test(a.src) && !validURL(a.src))
      throw Error(tr('Invalid URL'))
    if (
      a.playbackSrc !== undefined &&
      ((a.kind !== 'video' && a.kind !== 'audio') ||
        a.asset ||
        !a.src ||
        typeof a.playbackSrc !== 'string' ||
        !validURL(a.playbackSrc))
    )
      throw Error(tr('Invalid playback URL'))
    if (a.kind === 'link' && !validURL(a.src || '')) throw Error(tr('Invalid URL'))
    if (
      (a.kind === 'shape' &&
        (!a.shape ||
          !Object.hasOwn(shapes, a.shape) ||
          !Number.isFinite(a.weight) ||
          !a.weight ||
          a.weight < 0 ||
          a.weight > 256 ||
          !/^#[0-9a-f]{6}$/i.test(a.color ?? ''))) ||
      (a.strokeScale !== undefined &&
        ((a.kind !== 'shape' && a.kind !== 'ink') ||
          !Number.isFinite(a.strokeScale) ||
          a.strokeScale <= 0)) ||
      (a.fill !== undefined &&
        (a.kind !== 'shape' ||
          a.shape !== 'rectangle' ||
          typeof a.fill !== 'string' ||
          !/^#[0-9a-f]{8}$/i.test(a.fill))) ||
      (a.paper !== undefined &&
        (a.kind !== 'text' || typeof a.paper !== 'string' || !/^#[0-9a-f]{6}$/i.test(a.paper))) ||
      (a.fixedPaperWidth !== undefined && (!a.paper || a.fixedPaperWidth !== true)) ||
      (a.paperMin !== undefined &&
        (!a.paper || !a.paperMin || ![a.paperMin.w, a.paperMin.h].every((n) => Number.isFinite(n) && n > 0))) ||
      (a.noteBranch !== undefined &&
        (a.kind !== 'shape' || a.shape !== 'arrow' || typeof a.noteBranch !== 'boolean')) ||
      ((a.startAnchor !== undefined ||
        a.endAnchor !== undefined ||
        a.routing !== undefined ||
        a.lineLabel !== undefined) &&
        (!isLine(a) ||
          !validAnchor(a.startAnchor) ||
          !validAnchor(a.endAnchor) ||
          (a.routing !== undefined && !['straight', 'elbow', 'curve'].includes(a.routing)) ||
          (a.lineLabel !== undefined && (typeof a.lineLabel !== 'string' || a.lineLabel.length > 160)))) ||
      (a.pattern !== undefined && !['solid', 'dashed', 'dotted'].includes(a.pattern)) ||
      (a.color !== undefined && !/^#[0-9a-f]{6}$/i.test(a.color)) ||
      invalidFamily(a.family) ||
      (a.kind === 'text' && !validEffects(a)) ||
      (a.grayscale !== undefined && typeof a.grayscale !== 'boolean') ||
      (a.runs !== undefined &&
        (!Array.isArray(a.runs) ||
          a.runs.some(
            (r) =>
              !r ||
              typeof r.text !== 'string' ||
              typeof r.script !== 'boolean' ||
              invalidFamily(r.family) ||
              !validEffects(r) ||
              !Number.isFinite(r.weight) ||
              r.weight < 1 ||
              r.weight > 256 ||
              !/^#[0-9a-f]{6}$/i.test(r.color),
          ) ||
          a.runs.map((r) => r.text).join('') !== a.text)) ||
      (a.kind === 'text' && typeof a.text !== 'string') ||
      (a.inkScale !== undefined && (a.kind !== 'ink' || !Number.isFinite(a.inkScale) || a.inkScale <= 0)) ||
      (a.textScale !== undefined &&
        (a.kind !== 'text' || !Number.isFinite(a.textScale) || a.textScale <= 0)) ||
      (a.subgroups !== undefined &&
        (!Array.isArray(a.subgroups) ||
          a.subgroups.length > 96 ||
          a.subgroups.some((g) => typeof g !== 'string'))) ||
      (a.group && typeof a.group !== 'string') ||
      (a.tags && (!Array.isArray(a.tags) || a.tags.some((t) => typeof t !== 'string'))) ||
      (a.points && (!Array.isArray(a.points) || a.points.some((p) => !Number.isFinite(p.x + p.y)))) ||
      (a.spareColors &&
        (!Array.isArray(a.spareColors) || a.spareColors.some((c) => !/^#[0-9a-f]{6}$/i.test(c)))) ||
      (a.colorPin !== undefined &&
        (a.colorPin !== true || a.kind !== 'palette' || a.palette?.length !== 1)) ||
      (a.pinCorner !== undefined &&
        (!a.colorPin || !['above-left', 'above-right', 'below-left', 'below-right'].includes(a.pinCorner))) ||
      (a.palette && (!Array.isArray(a.palette) || a.palette.some((c) => !/^#[0-9a-f]{6}$/i.test(c)))) ||
      (a.clips &&
        (!Array.isArray(a.clips) ||
          a.clips.some((c) => typeof c.name !== 'string' || !Number.isFinite(c.start + c.end))))
    )
      throw Error(tr('Invalid annotation data'))
  }
  board.items = board.items.map(restoreMapBounds)
  checkParents(board.items)
  board.items = resolveConnections(board.items)
  return { board, doc: info.doc, path: info.path, mode: info.mode }
}
export async function load(file?: File | string, recent = false, placeholders = false) {
  if (desktop) {
    const r = await invoke<Loaded | null>('load_board', { path: file, recent })
    return r ? parse(r) : null
  }
  if (!(file instanceof File)) return null
  if ((await file.slice(0, 8).text()) !== 'GOREF01\n') throw Error(tr('Select a GoRef project'))
  const n = Number(new DataView(await file.slice(-8).arrayBuffer()).getBigUint64(0, true))
  if (n > 64 * 1024 * 1024 || n > file.size - 16) throw Error(tr('Invalid project index'))
  const data = JSON.parse(await file.slice(-8 - n, -8).text())
  const assets: Record<string, Asset> = Object.create(null)
  for (const [id, m] of Object.entries(data.assets) as [
    string,
    { path?: string; offset: number; name: string; size: number },
  ][]) {
    if (!m || typeof m.name !== 'string' || !Number.isSafeInteger(m.size) || m.size < 0)
      throw Error(tr('Invalid asset data'))
    if (m.path) {
      if (!placeholders) throw Error(tr('Use the GoRef desktop app to open linked files'))
      // Never read an OS path from a project in the browser. Keep one placeholder per source.
      assets[id] = { id: uid(), name: m.name, size: m.size, missing: true }
      continue
    }
    if (!Number.isSafeInteger(m.offset) || m.offset < 8 || m.offset + m.size > file.size - n - 8)
      throw Error(tr('Invalid asset data'))
    const audio = kindOf(m.name) === 'audio'
    const video = kindOf(m.name) === 'video'
    const ext = m.name.split('.').pop()?.toLowerCase()
    const bytes = file.slice(
      m.offset,
      m.offset + m.size,
      kindOf(m.name) === 'pdf'
        ? 'application/pdf'
        : ['model', 'file'].includes(kindOf(m.name))
          ? 'application/octet-stream'
          : audio
            ? 'audio/' +
              (ext === 'mp3' ? 'mpeg' : ext === 'm4a' ? 'mp4' : ext === 'opus' || ext === 'oga' ? 'ogg' : ext)
            : (video ? 'video/' : 'image/') + (ext === 'jpg' ? 'jpeg' : ext),
    )
    // Retain the source revision for the local thumbnail cache after reopening.
    const blob =
      kindOf(m.name) === 'file'
        ? new File([bytes], m.name, { type: bytes.type, lastModified: file.lastModified })
        : bytes
    assets[id] = remember(m.name, blob)
  }
  return parse({ board: data.board, doc: '', path: file.name, mode: data.mode, assets })
}
export async function save(
  data: Board,
  mode: Mode,
  doc: string,
  share: boolean,
  report: (value: number) => void,
  previewBoard = data,
) {
  const assets = new Map(data.items.flatMap((a) => (a.asset ? [[a.asset.id, a.asset] as const] : [])))
  const board = JSON.stringify(data.items.some(isDocument) ? { ...data, documentVersion: 1 } : data)
  if (new TextEncoder().encode(board).byteLength > 64 * 1024 * 1024) throw Error(tr('Invalid project index'))
  const preview = await import('./preview.ts')
    .then((m) => m.boardPreview(previewBoard, share && !desktop))
    .catch(() => undefined)
  if (desktop) {
    const progress = new Channel<number>()
    progress.onmessage = report
    return invoke<Saved | null>('save_board', {
      share,
      preview,
      progress,
      doc: doc || null,
      name: data.name,
      board,
      mode,
      ids: [...assets.keys()],
    })
  }
  const parts: BlobPart[] = ['GOREF01\n']
  const entries: Record<string, unknown> = {}
  let offset = 8
  for (const [key, a] of assets) {
    const f = local.get(key)?.file
    if (!f) throw Error(tr('Asset not found') + ' · ' + a.name)
    entries[key] = { offset, name: a.name, size: f.size, path: null }
    offset += f.size
    parts.push(f)
  }
  if (preview) {
    const bytes = Uint8Array.from(atob(preview), (ch) => ch.charCodeAt(0))
    const size = new ArrayBuffer(4)
    new DataView(size).setUint32(0, bytes.length, true)
    parts.push(bytes, size, 'GRTN001\n')
  }
  const index = new TextEncoder().encode(JSON.stringify({ board, mode: 'copy', assets: entries }))
  if (index.length > 64 * 1024 * 1024) throw Error(tr('Invalid project index'))
  const length = new ArrayBuffer(8)
  new DataView(length).setBigUint64(0, BigInt(index.length), true)
  const blob = new Blob([...parts, index, length])
  const link = document.createElement('a')
  link.download = data.name + (share ? tr(' - Share') : '') + '.goref'
  link.href = URL.createObjectURL(blob)
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 30000)
  return { doc: '', path: link.download, size: blob.size }
}
