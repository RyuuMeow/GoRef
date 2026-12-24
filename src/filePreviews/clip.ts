import { check, is, maxPreview, u16, u32, u64, type Read } from './bytes.ts'

// CLIP stores the rendered canvas in a SQLite table. Visit just the schema
// and CanvasPreview, following overflow pages for large PNGs. Never run SQL.
const decode = (v: Uint8Array) => new TextDecoder().decode(v)
function varint(a: Uint8Array, c: { i: number }) {
  let x = 0
  for (let i = 0; i < 8; i++) {
    const b = a[c.i++]
    check(b !== undefined)
    x = x * 128 + (b & 127)
    if (b < 128) return x
  }
  check(c.i < a.length)
  return x * 256 + a[c.i++]
}
function record(bytes: Uint8Array) {
  const c = { i: 0 },
    end = varint(bytes, c),
    row: (number | string | Uint8Array)[] = []
  let p = end
  check(end >= c.i && end <= bytes.length)
  while (c.i < end) {
    check(row.length < 256)
    const type = varint(bytes, c)
    const len = type >= 12 ? Math.floor((type - 12) / 2) : [0, 1, 2, 3, 4, 6, 8, 8, 0, 0][type]
    check(p + len <= bytes.length)
    const data = bytes.subarray(p, p + len)
    // Only need text, blobs and positive page numbers from the schema.
    if (type >= 12) row.push(type % 2 ? decode(data) : data)
    else if (type < 7) row.push(data.reduce((n, b) => n * 256 + b, 0))
    else row.push(type === 9 ? 1 : 0)
    p += len
  }
  return row
}
async function sqlitePreview(read: Read, base: number, len: number) {
  const head = await read(base, 100)
  check(is(head, 'SQLite format 3\0'))
  const size = u16(head, 16) === 1 ? 65536 : u16(head, 16)
  const usable = size - head[20]
  check(size >= 512 && size <= 65536 && (size & (size - 1)) === 0 && usable >= 480)
  const seen = new Set<number>()
  async function page(id: number) {
    check(id > 0 && id * size <= len && !seen.has(id) && seen.size < 4096)
    seen.add(id)
    return read(base + (id - 1) * size, size)
  }
  async function* rows(id: number, depth = 0): AsyncGenerator<ReturnType<typeof record>> {
    check(depth < 12)
    const a = await page(id),
      offset = id === 1 ? 100 : 0
    const interior = a[offset] === 5
    check(interior || a[offset] === 13)
    const count = u16(a, offset + 3)
    check(count <= usable / 4)
    for (let j = 0; j < count; j++) {
      const i = u16(a, offset + (interior ? 12 : 8) + j * 2)
      if (interior) {
        yield* rows(u32(a, i), depth + 1)
        continue
      }
      const c = { i },
        n = varint(a, c)
      varint(a, c) // skip rowid
      check(n > 0 && n <= maxPreview)
      if (n <= usable - 35) {
        check(c.i + n <= usable)
        yield record(a.subarray(c.i, c.i + n))
      } else {
        // SQLite table leaf payload split, per the SQLite file format.
        const min = Math.floor(((usable - 12) * 32) / 255) - 23,
          k = min + ((n - min) % (usable - 4))
        let done = k <= usable - 35 ? k : min
        const bytes = new Uint8Array(n)
        check(c.i + done + 4 <= usable)
        bytes.set(a.subarray(c.i, c.i + done))
        let next = u32(a, c.i + done)
        while (done < n) {
          const more = await page(next)
          const chunk = Math.min(usable - 4, n - done)
          bytes.set(more.subarray(4, 4 + chunk), done)
          next = u32(more, 0)
          done += chunk
        }
        yield record(bytes)
      }
    }
    if (interior) yield* rows(u32(a, offset + 8), depth + 1)
  }
  for await (const [type, name, , root] of rows(1)) {
    if (
      type !== 'table' ||
      typeof name !== 'string' ||
      name.toLowerCase() !== 'canvaspreview' ||
      typeof root !== 'number'
    )
      continue
    for await (const row of rows(root)) {
      const img = row.find(
        (x) => x instanceof Uint8Array && (is(x, '\x89PNG\r\n\x1a\n') || is(x, '\xff\xd8\xff')),
      )
      if (img instanceof Uint8Array) return img
    }
    break
  }
}
export async function clip(read: Read) {
  const head = await read(0, 24)
  check(is(head, 'CSFCHUNK'))
  let p = u64(head, 16) || 24
  for (let i = 0; i < 512; i++) {
    const header = await read(p, 16),
      n = u64(header, 8)
    check(is(header, 'CHNK'))
    if (is(header, 'CHNKSQLi')) return sqlitePreview(read, p + 16, n)
    if (i === 0 && is(header, 'CHNKHead') && n >= 16) {
      const offset = u64(await read(p + 16, 16), 8)
      if (offset > p + 16 && is(await read(offset, 8), 'CHNKSQLi')) {
        p = offset
        continue
      }
    }
    p += 16 + n
  }
}
