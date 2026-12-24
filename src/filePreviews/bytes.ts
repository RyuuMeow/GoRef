// Preview parsers only see a bounded, random-access source. On Windows the
// native protocol also limits each range to 4 MiB; a .goref may be much larger.
const MiB = 1 << 20
export const maxPreview = 6 * MiB
export type Read = (offset: number, length: number) => Promise<Uint8Array>
export function check(ok: unknown): asserts ok {
  if (!ok) throw Error('No readable preview')
}
export function reader(
  file: Blob | string,
  size: number,
  { budget = 16 * MiB, readAhead = 32768 } = {},
): Read {
  let remaining = budget
  let start = -1
  let cache: Uint8Array = new Uint8Array()
  return async (offset, length) => {
    check(
      Number.isSafeInteger(offset) &&
        offset >= 0 &&
        length > 0 &&
        length <= maxPreview &&
        offset + length <= size,
    )
    if (start >= 0 && offset >= start && offset + length <= start + cache.length)
      return cache.subarray(offset - start, offset - start + length)
    const count = Math.min(size - offset, Math.max(length, readAhead))
    check((remaining -= count) >= 0)
    const bytes = new Uint8Array(count)
    if (typeof file === 'string') {
      for (let i = 0; i < count; i += 4 * MiB) {
        const n = Math.min(count - i, 4 * MiB)
        const response = await fetch(file, {
          headers: { Range: 'bytes=' + (offset + i) + '-' + (offset + i + n - 1) },
        })
        check(response.status === 206)
        const part = new Uint8Array(await response.arrayBuffer())
        check(part.length === n)
        bytes.set(part, i)
      }
    } else {
      const part = new Uint8Array(await file.slice(offset, offset + count).arrayBuffer())
      check(part.length === count)
      bytes.set(part)
    }
    start = offset
    cache = bytes
    return bytes.subarray(0, length)
  }
}

export const view = (v: Uint8Array) => new DataView(v.buffer, v.byteOffset, v.byteLength)
export const u16 = (v: Uint8Array, n: number) => view(v).getUint16(n)
export const u32 = (v: Uint8Array, n: number) => view(v).getUint32(n)
export const u64 = (v: Uint8Array, n: number) => u32(v, n) * 4294967296 + u32(v, n + 4)
export const is = (v: Uint8Array, s: string) => s.split('').every((c, i) => c.charCodeAt(0) === v[i])
