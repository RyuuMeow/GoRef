import { Zip, ZipPassThrough } from 'fflate'
import { uniqueNames } from './exportLayout.ts'
import { tr } from './i18n.ts'

// Assets are mostly compressed already. Feed bounded chunks into a store-only
// ZIP without loading every original into a second large array.
export async function selectionZip(files: { name: string; blob: Blob }[]) {
  const nextName = uniqueNames()
  const parts: Blob[] = []
  let size = 0
  const zip = new Zip((error, data) => {
    if (error) throw error
    size += data.length
    if (size >= 2 ** 32) throw Error(tr('Selection too large for ZIP. Export smaller batches.'))
    parts.push(new Blob([data as Uint8Array<ArrayBuffer>]))
  })
  if (files.length >= 65535 || files.reduce((n, f) => n + f.blob.size, 0) >= 2 ** 32)
    throw Error(tr('Selection too large for ZIP. Export smaller batches.'))
  const chunk = 1024 * 1024
  for (const { name, blob } of files) {
    const entry = new ZipPassThrough(nextName(name))
    zip.add(entry)
    for (let i = 0; i < blob.size; i += chunk)
      entry.push(new Uint8Array(await blob.slice(i, i + chunk).arrayBuffer()))
    entry.push(new Uint8Array(), true)
  }
  zip.end()
  return new Blob(parts, { type: 'application/zip' })
}
