// Small examples of just the preview-bearing sections. No layer data or external apps needed.
import { DatabaseSync } from 'node:sqlite'
import { crc32, deflateRawSync } from 'node:zlib'

export function psd(jpeg) {
  const header = Buffer.alloc(34)
  header.write('8BPS')
  header.writeUInt16BE(1, 4)
  if (!jpeg) return header
  const resource = Buffer.alloc(40)
  resource.write('8BIM')
  resource.writeUInt16BE(1036, 4)
  resource.writeUInt32BE(jpeg.length + 28, 8)
  resource.writeUInt32BE(1, 12)
  resource.writeUInt32BE(jpeg.length, 32)
  header.writeUInt32BE(resource.length + jpeg.length + (jpeg.length % 2), 30)
  return Buffer.concat([header, resource, jpeg, Buffer.alloc(jpeg.length % 2)])
}

// The merged image lives after the entire layer section. Pixel bytes are
// planar, including the per-channel scanline table when using PackBits.
export function compositePsd(
  pixels,
  { w = 2, h = 2, channels = 3, mode = 3, depth = 8, compression = 0, layers = Buffer.alloc(0), jpeg } = {},
) {
  const header = psd(jpeg)
  header.writeUInt16BE(channels, 12)
  header.writeUInt32BE(h, 14)
  header.writeUInt32BE(w, 18)
  header.writeUInt16BE(depth, 22)
  header.writeUInt16BE(mode, 24)
  const length = Buffer.alloc(4)
  length.writeUInt32BE(layers.length)
  return Buffer.concat([header, length, layers, Buffer.from([0, compression]), Buffer.from(pixels)])
}

export function clip(png) {
  const db = new DatabaseSync(':memory:')
  db.exec('PRAGMA page_size = 512')
  for (let i = 0; i < 32; i++) db.exec('CREATE TABLE Layer' + i + ' (id INTEGER PRIMARY KEY, data BLOB)')
  db.exec('CREATE TABLE CanvasPreview (MainId INTEGER PRIMARY KEY, ImageData BLOB)')
  db.prepare('INSERT INTO CanvasPreview VALUES (1,?)').run(png)
  const bytes = db.serialize()
  db.close()
  const header = Buffer.alloc(80)
  header.write('CSFCHUNK')
  header.writeBigUInt64BE(BigInt(96 + bytes.length), 8)
  header.writeBigUInt64BE(24n, 16)
  header.write('CHNKHead', 24)
  header.writeBigUInt64BE(40n, 32)
  header.writeBigUInt64BE(80n, 48)
  const sql = Buffer.alloc(16)
  sql.write('CHNKSQLi')
  sql.writeBigUInt64BE(BigInt(bytes.length), 8)
  return Buffer.concat([header, sql, bytes])
}

export function kra(png, filename = 'preview.png') {
  const name = Buffer.from(filename)
  const compressed = deflateRawSync(png)
  const header = Buffer.alloc(30)
  header.writeUInt32LE(0x04034b50)
  header.writeUInt16LE(20, 4)
  header.writeUInt16LE(8, 8)
  header.writeUInt32LE(crc32(png), 14)
  header.writeUInt32LE(compressed.length, 18)
  header.writeUInt32LE(png.length, 22)
  header.writeUInt16LE(name.length, 26)
  const directory = Buffer.alloc(46)
  directory.writeUInt32LE(0x02014b50)
  header.copy(directory, 6, 4)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50)
  end.writeUInt16LE(1, 8)
  end.writeUInt16LE(1, 10)
  end.writeUInt32LE(directory.length + name.length, 12)
  end.writeUInt32LE(header.length + name.length + compressed.length, 16)
  return Buffer.concat([header, name, compressed, directory, name, end])
}

export function blend(width, height, pixels) {
  const test = Buffer.alloc(32)
  test.write('TEST')
  test.writeUInt32LE(pixels.length + 8, 4)
  test.writeUInt32LE(width, 24)
  test.writeUInt32LE(height, 28)
  return Buffer.concat([Buffer.from('BLENDER-v403'), test, pixels])
}
