import type { Read } from './bytes.ts'

// Illustrator can embed an XMP JPEG thumbnail even when PDF compatibility
// was disabled. Read just the metadata near either end and never execute EPS.
export async function illustratorThumbnail(read: Read, size: number) {
  const span = 2 * 1024 * 1024
  const offsets = size <= span ? [0] : [0, size - span]
  for (const offset of offsets) {
    const bytes = await read(offset, Math.min(size, span))
    const xml = new TextDecoder('latin1').decode(bytes)
    const match = /(?:<xmpGImg:image\s*>|xmpGImg:image\s*=\s*["'])([^<"']{4,1500000})/i.exec(xml)
    if (!match) continue
    const base64 = match[1].replace(/\s|&#(?:x0?[ad]|10|13);/gi, '')
    if (!base64.startsWith('/9j/') && !base64.startsWith('iVBOR')) continue
    return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))
  }
}
