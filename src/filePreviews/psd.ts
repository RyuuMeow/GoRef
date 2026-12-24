import { check, is, maxPreview, reader, u16, u32, view, type Read } from './bytes.ts'

const MiB = 1 << 20
const maxEdge = 768

// Thumbnail resources are optional. Photoshop's version info may also say
// that the composite is just a "compatibility disabled" placeholder.
async function resources(read: Read, p: number, end: number, imageBlob?: (bytes: Uint8Array) => Blob) {
  let hasComposite = true
  for (let i = 0; p + 12 <= end && i < 1024; i++) {
    const rec = await read(p, 7)
    check(is(rec, '8BIM'))
    const key = u16(rec, 4)
    p += 6 + ((rec[6] + 2) & ~1)
    const length = u32(await read(p, 4), 0)
    p += 4
    check(p + length <= end)
    if (key === 1057 && length >= 5) hasComposite = (await read(p, 5))[4] !== 0
    if (imageBlob && (key === 1036 || key === 1033) && length > 28) {
      const info = await read(p, 28)
      const n = u32(info, 20)
      if (u32(info, 0) === 1 && n > 0 && n <= length - 28 && n <= maxPreview) {
        const bytes = await read(p + 28, n)
        try {
          return { thumbnail: imageBlob(bytes), hasComposite }
        } catch {
          // An invalid thumbnail does not invalidate the image data section.
        }
      }
    }
    p += length + (length % 2)
  }
  return { hasComposite }
}

// Each PackBits packet is a literal run, a repeated byte, or a no-op (128).
function unpack(bytes: Uint8Array, row: Uint8Array) {
  let p = 0
  for (let i = 0; i < bytes.length;) {
    const tag = bytes[i++]
    if (tag === 128) continue
    const n = tag < 128 ? tag + 1 : 257 - tag
    check(p + n <= row.length)
    if (tag < 128) {
      check(i + n <= bytes.length)
      row.set(bytes.subarray(i, i + n), p)
      i += n
    } else {
      check(i < bytes.length)
      row.fill(bytes[i++], p, p + n)
    }
    p += n
  }
  check(p === row.length)
  return row
}

// ZIP uses one stream for the whole composite. Retain only one scanline,
// checking the expanded length even if the file advertises tiny dimensions.
async function zipRows(
  read: Read,
  p: number,
  size: number,
  stride: number,
  count: number,
  save: (i: number, row: Uint8Array) => void,
) {
  check(count * stride <= 192 * MiB)
  const input = new ReadableStream({
    async pull(controller) {
      if (p === size) return controller.close()
      const bytes = await read(p, Math.min(size - p, 256 * 1024))
      controller.enqueue(bytes)
      p += bytes.length
    },
  })
  const stream = input.pipeThrough(new DecompressionStream('deflate')).getReader()
  const row = new Uint8Array(stride)
  let used = 0,
    i = 0
  try {
    for (;;) {
      const { done, value } = await stream.read()
      if (done) break
      for (let k = 0; k < value.length;) {
        check(i < count)
        const n = Math.min(stride - used, value.length - k)
        row.set(value.subarray(k, k + n), used)
        k += n
        used += n
        if (used === stride) {
          save(i++, row)
          used = 0
        }
      }
    }
    check(i === count && !used)
  } finally {
    await stream.cancel().catch(() => {})
  }
}

function undoPrediction(row: Uint8Array, step: number) {
  if (step === 1) {
    for (let x = 1; x < row.length; x++) row[x] += row[x - 1]
  } else {
    const data = view(row)
    for (let x = 2; x < row.length; x += 2) data.setUint16(x, data.getUint16(x) + data.getUint16(x - 2))
  }
}

export async function psd(file: Blob | string, size: number, imageBlob?: (bytes: Uint8Array) => Blob) {
  const read = reader(file, size)
  const head = await read(0, 30)
  check(is(head, '8BPS') && u16(head, 4) === 1)
  const start = 30 + u32(head, 26)
  const layers = start + 4 + u32(await read(start, 4), 0)
  check(layers <= size)
  const { thumbnail, hasComposite } = await resources(read, start + 4, layers, imageBlob)
  if (thumbnail || !hasComposite || layers + 6 > size) return thumbnail

  const channels = u16(head, 12),
    h = u32(head, 14),
    w = u32(head, 18)
  const depth = u16(head, 22),
    mode = u16(head, 24)
  check(w && h && w <= 30000 && h <= 30000 && (depth === 8 || depth === 16))
  const colors = mode === 3 ? 3 : mode === 4 ? 4 : mode === 1 || mode === 2 ? 1 : 0
  check(colors && channels >= colors && channels <= 56)
  if (mode === 2) check(start >= 798 && depth === 8)
  const palette = mode === 2 ? await read(30, 768) : undefined

  // Skip layer pixels entirely. A negative layer count distinguishes merged
  // transparency from extra channels such as saved selections.
  const length = u32(await read(layers, 4), 0)
  const pixels = layers + 4 + length
  if (pixels + 2 > size) return
  const info = channels > colors && length >= 6 ? await read(layers + 4, 6) : undefined
  const alpha = !!info && u32(info, 0) >= 2 && view(info).getInt16(4) < 0
  const planes = colors + Number(alpha)
  const compression = u16(await read(pixels, 2), 0)
  check(compression <= 3)
  const step = depth / 8,
    stride = w * step
  const scale = Math.min(1, maxEdge / Math.max(w, h))
  const width = Math.max(1, Math.round(w * scale)),
    height = Math.max(1, Math.round(h * scale))
  const data = Array.from({ length: planes }, () => new Uint8Array(width * height))
  // Coalesce nearby native ranges for typical files. On large canvases seek
  // to the required rows instead of reading hundreds of MB of intervening data.
  const sparse = size - pixels > 80 * MiB || stride * h * planes > 128 * MiB
  const source =
    size <= 32768 ? read : reader(file, size, { budget: 128 * MiB, readAhead: sparse ? 32768 : 256 * 1024 })
  // Average the source area of each output pixel to preserve fine strokes.
  // Indices into a palette cannot be averaged, so sample those at the center.
  const rows = new Int32Array(h).fill(-1)
  const columns = new Uint32Array(width + 1)
  for (let x = 0; x <= width; x++) columns[x] = Math.round((x * w) / width)
  for (let y = 0; y < height; y++) {
    if (sparse || palette) rows[Math.floor(((y + 0.5) * h) / height)] = y
    else rows.fill(y, Math.round((y * h) / height), Math.round(((y + 1) * h) / height))
  }
  const sums = new Uint32Array(width)
  let lines = 0
  function save(i: number, row: Uint8Array) {
    const plane = data[Math.floor(i / h)],
      line = i % h,
      y = rows[line]
    if (!plane || y < 0) return
    if (compression === 3) undoPrediction(row, step)
    const last = rows[line + 1] !== y
    lines++
    for (let x = 0; x < width; x++) {
      const left = columns[x],
        right = columns[x + 1]
      if (palette) {
        plane[y * width + x] = row[(left + right) >> 1]
        continue
      }
      for (let j = left; j < right; j++) sums[x] += row[j * step]
      if (last) plane[y * width + x] = Math.round(sums[x] / (lines * (right - left)))
    }
    if (last) {
      sums.fill(0)
      lines = 0
    }
  }

  let pos = pixels + 2
  if (compression >= 2) {
    await zipRows(source, pos, size, stride, channels * h, save)
  } else {
    const table = compression === 1 ? view(await source(pos, planes * h * 2)) : undefined
    if (table) pos += 2 * channels * h
    const row = new Uint8Array(stride)
    for (let i = 0; i < planes * h; i++) {
      const n = table ? table.getUint16(2 * i) : stride
      check(n > 0 && pos + n <= size)
      if (rows[i % h] >= 0) {
        const bytes = await source(pos, n)
        save(i, table ? unpack(bytes, row) : bytes)
      }
      pos += n
    }
  }
  const rgba = new Uint8ClampedArray(width * height * 4)
  for (let i = 0; i < width * height; i++) {
    const a = alpha ? data[colors][i] : 255
    for (let c = 0; c < 3; c++) {
      let v = data[colors === 1 ? 0 : c][i]
      if (palette) v = palette[c * 256 + v]
      if (mode === 4) v *= data[3][i] / 255 // PSD stores inverted CMYK.
      if (mode === 3 && a && a < 255) v = 255 + ((v - 255) * 255) / a // Remove white matte.
      rgba[4 * i + c] = v
    }
    rgba[4 * i + 3] = a
  }
  return { width, height, rgba }
}
