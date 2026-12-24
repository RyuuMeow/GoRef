import { Decompress } from 'fzstd'
import { check, is, view, type Read } from './bytes.ts'

// Blender puts REND and TEST before the actual scene. Only decompress the
// beginning, even when a project has gigabytes of meshes and textures.
// Allow one 1024-square RGBA thumbnail plus its block headers.
const prefixLimit = 4 * 1024 * 1024 + 65536
function zstdPrefix(bytes: Uint8Array) {
  const out = new Uint8Array(prefixLimit)
  const data = view(bytes)
  let pos = 0,
    used = 0
  // Recent Blender writes independent Zstandard frames. Check each frame's
  // window before letting the streaming decoder allocate its history buffer.
  for (let i = 0; i < 64 && pos + 8 <= bytes.length && used < prefixLimit; i++) {
    if (data.getUint32(pos, true) !== 0xfd2fb528) break
    const start = pos
    const flags = bytes[pos + 4]
    const single = !!(flags & 32)
    const contentBytes = flags >> 6 ? 1 << (flags >> 6) : Number(single)
    pos += single ? 5 : 6
    pos += [0, 1, 2, 4][flags & 3]
    if (single) {
      const size =
        contentBytes === 1
          ? bytes[pos]
          : contentBytes === 2
            ? data.getUint16(pos, true) + 256
            : contentBytes === 4
              ? data.getUint32(pos, true)
              : Number(data.getBigUint64(pos, true))
      check(size <= 16 * 1024 * 1024)
    } else check(bytes[start + 5] <= 112)
    pos += contentBytes
    const stream = new Decompress((chunk) => {
      const take = Math.min(chunk.length, out.length - used)
      out.set(chunk.subarray(0, take), used)
      used += take
    })
    let block = start
    while (pos + 3 <= bytes.length && used < prefixLimit) {
      const header = bytes[pos] | (bytes[pos + 1] << 8) | (bytes[pos + 2] << 16)
      const type = (header >>> 1) & 3
      check(type !== 3)
      pos += 3 + (type === 1 ? 1 : header >>> 3)
      const last = !!(header & 1)
      if (last && flags & 4) pos += 4
      if (pos > bytes.length) return out.subarray(0, used)
      stream.push(bytes.subarray(block, pos), last)
      block = pos
      if (last) break
    }
  }
  return out.subarray(0, used)
}

async function gzipPrefix(bytes: Uint8Array) {
  const stream = new Blob([bytes.slice()]).stream().pipeThrough(new DecompressionStream('gzip')).getReader()
  const out = new Uint8Array(prefixLimit)
  let used = 0
  try {
    while (used < out.length) {
      const { done, value } = await stream.read()
      if (done) break
      const chunk = value.subarray(0, out.length - used)
      out.set(chunk, used)
      used += chunk.length
    }
  } catch {
    // A truncated input prefix may still contain the entire TEST block.
  } finally {
    await stream.cancel().catch(() => {})
  }
  return out.subarray(0, used)
}

export async function blend(read: Read, size: number) {
  const magic = await read(0, 12)
  let bytes: Uint8Array | undefined
  if (is(magic, '\x28\xb5\x2f\xfd')) bytes = zstdPrefix(await read(0, Math.min(size, prefixLimit)))
  else if (is(magic, '\x1f\x8b')) bytes = await gzipPrefix(await read(0, Math.min(size, prefixLimit)))
  const get = bytes ? async (offset: number, n: number) => bytes.subarray(offset, offset + n) : read
  const header = await get(0, 17)
  check(is(header, 'BLENDER'))
  const modern = is(header, 'BLENDER17-01')
  const little = header[modern ? 12 : 8] === 118
  const blockSize = modern ? 32 : header[7] === 45 ? 24 : 20
  let p = modern ? 17 : 12
  for (let i = 0; i < 64; i++) {
    const block = await get(p, blockSize)
    const len = modern ? Number(view(block).getBigUint64(16, little)) : view(block).getUint32(4, little)
    p += blockSize
    if (is(block, 'TEST')) {
      const dims = view(await get(p, 8))
      const width = dims.getUint32(0, little),
        height = dims.getUint32(4, little)
      const stride = width * 4
      check(width && height && width <= 1024 && height <= 1024 && len === stride * height + 8)
      const pixels = await get(p + 8, len - 8)
      check(pixels.length === len - 8)
      const rgba = new Uint8ClampedArray(pixels.length)
      for (let y = 0; y < height; y++)
        rgba.set(pixels.subarray(y * stride, (y + 1) * stride), (height - y - 1) * stride)
      return { width, height, rgba }
    }
    if (!is(block, 'REND')) return
    p += len
  }
}
