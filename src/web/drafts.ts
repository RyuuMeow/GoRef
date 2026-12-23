import { tr } from '../i18n.ts'
import { restoreMapBounds } from '../documents'
import { browserFile, remember } from '../storage'
import { uid, type Board } from '../model'

// Older records without a file name are local drafts. The file itself is
// never a target for background writes.
export type Backup = { fileName?: string; unsaved?: boolean }
type Entry = Backup & {
  id: string
  name: string
  updated: number
  revision: string
  media: string[]
}
type Stored = Entry & { board: Board }
type StoredMedia = Blob | { bytes: ArrayBuffer; type: string }
let connection: Promise<IDBDatabase> | undefined
function connect() {
  if (!connection) {
    connection = new Promise<IDBDatabase>((resolve, reject) => {
      const open = indexedDB.open('goref-web', 1)
      open.onupgradeneeded = () => {
        open.result.createObjectStore('documents', { keyPath: 'id' })
        open.result.createObjectStore('media')
        open.result.createObjectStore('session')
      }
      open.onsuccess = () => resolve(open.result)
      open.onerror = () => reject(open.error)
    })
    connection.catch(() => {
      connection = undefined
    })
  }
  return connection
}
function read<T>(req: IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}
function complete(tx: IDBTransaction) {
  return new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onabort = () => reject(tx.error || Error(tr('Another tab updated this project. Download a copy.')))
  })
}
export async function listDrafts(): Promise<Entry[]> {
  const db = await connect()
  // Project metadata is small, but getAll() would also clone every board
  // (including all pen points) at once when the project picker opens.
  const tx = db.transaction('documents')
  const cursor = tx.objectStore('documents').openCursor()
  const rows: Entry[] = []
  cursor.onsuccess = () => {
    const next = cursor.result
    if (!next) return
    const { board, ...row } = next.value as Stored
    rows.push(row)
    next.continue()
  }
  await complete(tx)
  return rows.sort((a, b) => b.updated - a.updated)
}
export async function deleteDraft(id: string) {
  const db = await connect()
  const tx = db.transaction(['documents', 'media', 'session'], 'readwrite')
  const docs = tx.objectStore('documents'),
    session = tx.objectStore('session')
  const req = docs.get(id)
  req.onsuccess = () => {
    for (const key of req.result?.media ?? []) tx.objectStore('media').delete([id, key])
    docs.delete(id)
  }
  const current = session.get('current')
  current.onsuccess = () => {
    if (current.result === id) session.delete('current')
  }
  await complete(tx)
}

export async function restoreDraft(id?: string) {
  const db = await connect()
  id ??= await read(db.transaction('session').objectStore('session').get('current'))
  if (!id) return
  const tx = db.transaction(['documents', 'media'])
  const row: Stored = await read(tx.objectStore('documents').get(id))
  if (!row) return
  const files: StoredMedia[] = await Promise.all(
    row.media.map((key) => read(tx.objectStore('media').get([row.id, key]))),
  )
  if (files.some((file) => !file)) throw Error(tr('Missing draft assets'))
  row.media.forEach((key, i) => {
    if (browserFile(key)) return
    const file = files[i]
    const blob = file instanceof Blob ? file : new Blob([file.bytes], { type: file.type })
    remember(row.board.items.find((a) => a.asset?.id === key)!.asset!.name, blob, key)
  })
  row.board.items = row.board.items.map(restoreMapBounds)
  return row
}

export type Session = { id: string; revision?: string }
export async function write(session: Session, board: Board, backup: Backup) {
  const media = [...new Set(board.items.flatMap((a) => (a.asset && !a.asset.missing ? [a.asset.id] : [])))]
  const files: StoredMedia[] = media.map((key) => {
    const file = browserFile(key)
    if (!file) throw Error(tr('Missing asset'))
    return file
  })
  const db = await connect()
  const revision = uid()
  const added = new Set<number>()
  function commit() {
    const tx = db.transaction(['documents', 'media', 'session'], 'readwrite')
    const docs = tx.objectStore('documents'),
      store = tx.objectStore('media')
    const { id } = session
    const prev = docs.get(id)
    // Keep unchanged media out of repeated edits. Metadata and all Blob changes
    // commit together, so quota errors leave the previous revision readable.
    prev.onsuccess = () => {
      const old: Stored | undefined = prev.result
      if (old?.revision !== session.revision) {
        tx.abort()
        return
      }
      const existing = new Set(old?.media)
      media.forEach((key, i) => {
        if (existing.delete(key)) return
        added.add(i)
        store.put(files[i], [id, key])
      })
      existing.forEach((key) => store.delete([id, key]))
      docs.put({
        id,
        revision,
        ...backup,
        updated: Date.now(),
        name: board.name,
        board,
        media,
      })
      tx.objectStore('session').put(id, 'current')
    }
    return complete(tx)
  }
  try {
    await commit()
  } catch (e) {
    // Private WebKit sessions may accept IndexedDB records but reject Blobs.
    // Retry only the new media as bytes. Recheck the revision in the new transaction.
    if (!(e instanceof DOMException) || !/preparing Blob\/File data/i.test(e.message) || !added.size) throw e
    for (const i of added) {
      const file = files[i]
      if (file instanceof Blob) files[i] = { type: file.type, bytes: await file.arrayBuffer() }
    }
    await commit()
  }
  session.revision = revision
}

export async function rememberCurrent(id: string) {
  const db = await connect()
  const tx = db.transaction('session', 'readwrite')
  tx.objectStore('session').put(id, 'current')
  await complete(tx)
}
