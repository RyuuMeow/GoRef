import type { FileFormat } from '../model.ts'
import { check, is, maxPreview, reader, u16, u32, view, type Read } from './bytes.ts'
import { clip } from './clip.ts'
import { blend } from './blend.ts'

// Adobe image resource 1036 is a flattened JPEG, independent of the layers.
async function psd(read: Read) {
  const head = await read(0, 30)
  check(is(head, '8BPS') && u16(head, 4) === 1)
  let p = 30 + u32(head, 26)
  const end = p + 4 + u32(await read(p, 4), 0)
  p += 4
  for (let i = 0; p + 12 <= end && i < 1024; i++) {
    const rec = await read(p, 7)
    check(is(rec, '8BIM'))
    const key = u16(rec, 4)
    p += 6 + ((rec[6] + 2) & ~1)
    const length = u32(await read(p, 4), 0)
    p += 4
    check(p + length <= end)
    if ((key === 1036 || key === 1033) && length > 28) {
      const info = await read(p, 28),
        n = u32(info, 20)
      if (u32(info, 0) === 1 && n > 0 && n <= length - 28 && n <= maxPreview) return read(p + 28, n)
    }
    p += length + (length % 2)
  }
}

// Look up Krita's preview.png in the ZIP directory, skipping all paint layers.
async function kra(read: Read, size: number) {
  const length = Math.min(size, 65557)
  const tail = view(await read(size - length, length))
  let end = length - 22
  while (end >= 0 && tail.getUint32(end, true) !== 0x06054b50) end--
  check(end >= 0)
  const entries = tail.getUint16(end + 10, true)
  let pos = tail.getUint32(end + 16, true)
  let merged: number | undefined
  for (let i = 0; i < Math.min(entries, 8192); i++) {
    const record = view(await read(pos, 46))
    check(record.getUint32(0, true) === 0x02014b50)
    const n = record.getUint16(28, true)
    if (n === 11 || n === 15) {
      const name = new TextDecoder().decode(await read(pos + 46, n))
      if (name === 'preview.png') return zipImage(read, record)
      if (name === 'mergedimage.png') merged = pos
    }
    pos += 46 + n + record.getUint16(30, true) + record.getUint16(32, true)
  }
  if (merged !== undefined) return zipImage(read, view(await read(merged, 46)))
}
async function zipImage(read: Read, record: DataView) {
  const pos = record.getUint32(42, true)
  const header = view(await read(pos, 30))
  check(header.getUint32(0, true) === 0x04034b50 && !(header.getUint16(6, true) & 1))
  const method = record.getUint16(10, true)
  const length = record.getUint32(24, true)
  check(length > 0 && length <= maxPreview && (method === 0 || method === 8))
  const compressed = await read(
    pos + 30 + header.getUint16(26, true) + header.getUint16(28, true),
    record.getUint32(20, true),
  )
  if (!method) {
    check(compressed.length === length)
    return compressed
  }
  const stream = new Blob([compressed.slice()])
    .stream()
    .pipeThrough(new DecompressionStream('deflate-raw'))
    .getReader()
  const result = new Uint8Array(length)
  let offset = 0
  try {
    for (;;) {
      const { done, value } = await stream.read()
      if (done) break
      check(offset + value.length <= length)
      result.set(value, offset)
      offset += value.length
    }
    check(offset === length)
    return result
  } finally {
    await stream.cancel().catch(() => {})
  }
}
function dimensions(b: Uint8Array): [string, number, number] {
  if (is(b, '\x89PNG\r\n\x1a\n')) return ['image/png', u32(b, 16), u32(b, 20)]
  check(is(b, '\xff\xd8\xff'))
  for (let p = 2; p + 9 <= b.length;) {
    check(b[p++] === 255)
    while (b[p] === 255) p++
    const tag = b[p++],
      n = u16(b, p)
    if ([192, 193, 194].includes(tag)) return ['image/jpeg', u16(b, p + 5), u16(b, p + 3)]
    check(n >= 2)
    p += n
  }
  throw Error('Invalid thumbnail')
}
export type PreviewRequest = { format: FileFormat; file: Blob | string; size: number }
export async function extractPreview({ format, file, size }: PreviewRequest) {
  const read = reader(file, size)
  if (format === 'blend') return blend(read, size)
  if (format === 'ai') {
    const head = await read(0, Math.min(1024, size))
    return new TextDecoder().decode(head).includes('%PDF-') ? 'pdf' : undefined
  }
  const bytes = await (format === 'clip' ? clip(read) : format === 'kra' ? kra(read, size) : psd(read))
  if (!bytes) return
  const [type, w, h] = dimensions(bytes)
  check(w > 0 && h > 0 && w * h <= 10000000 && Math.max(w, h) <= 8192)
  return new Blob([bytes.slice()], { type })
}
export type PreviewData = Awaited<ReturnType<typeof extractPreview>>
