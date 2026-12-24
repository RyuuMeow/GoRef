import { invoke } from '@tauri-apps/api/core'
import type { PreviewRequest } from './formats.ts'

// Separate from projects and drafts. Eviction or unavailable storage must
// never affect the original file or prevent a fresh preview from rendering.
const maxBytes = 512 * 1024
const limit = 128
let database: Promise<IDBDatabase> | undefined

function connect() {
  if (!database) {
    database = new Promise<IDBDatabase>((resolve, reject) => {
      const open = indexedDB.open('goref-thumbnails', 1)
      open.onupgradeneeded = () => open.result.createObjectStore('images').createIndex('created', 'created')
      open.onsuccess = () => {
        const db = open.result
        db.onversionchange = db.onclose = () => {
          db.close()
          database = undefined
        }
        resolve(db)
      }
      open.onerror = () => reject(open.error)
      open.onblocked = () => reject(Error('Cache unavailable'))
    })
    database.catch(() => {
      database = undefined
    })
  }
  return database
}

async function browserKey(file: Blob) {
  let bytes = file
  if (file.size > 16 * 1024 * 1024) {
    // Do not hash huge layered documents on every visit. Use the file (or
    // containing project's) revision together with three content samples.
    if (!(file instanceof File) || !file.lastModified) return
    const span = 65536,
      middle = Math.floor((file.size - span) / 2)
    bytes = new Blob([
      JSON.stringify([file.name, file.size, file.lastModified]),
      file.slice(0, span),
      file.slice(middle, middle + span),
      file.slice(-span),
    ])
  }
  const digest = await crypto.subtle.digest('SHA-256', await bytes.arrayBuffer())
  return Array.from(new Uint8Array(digest), (n) => n.toString(16).padStart(2, '0')).join('')
}

export async function previewKey({ file, format }: PreviewRequest, id: string) {
  const key = typeof file === 'string' ? await invoke<string>('preview_key', { id }) : await browserKey(file)
  if (key) return 'v1:' + format + ':' + key
}

export async function readPreview(key: string) {
  const db = await connect()
  return new Promise<Blob | undefined>((resolve, reject) => {
    const get = db.transaction('images').objectStore('images').get(key)
    get.onsuccess = () => {
      const bytes = get.result?.bytes
      resolve(
        bytes instanceof ArrayBuffer && bytes.byteLength <= maxBytes
          ? new Blob([bytes], { type: get.result.type })
          : undefined,
      )
    }
    get.onerror = () => reject(get.error)
  })
}

export async function writePreview(key: string, image: Blob) {
  if (!image.size || image.size > maxBytes) return
  const bytes = await image.arrayBuffer()
  const db = await connect()
  const tx = db.transaction('images', 'readwrite')
  const images = tx.objectStore('images')
  images.put({ bytes, type: image.type, created: Date.now() }, key)
  const count = images.count()
  count.onsuccess = () => {
    let excess = count.result - limit
    if (excess <= 0) return
    const oldest = images.index('created').openKeyCursor()
    oldest.onsuccess = () => {
      const cursor = oldest.result
      if (!cursor) return
      images.delete(cursor.primaryKey)
      if (--excess > 0) cursor.continue()
    }
  }
  return new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onabort = () => reject(tx.error)
  })
}
