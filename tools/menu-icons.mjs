import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { readFile, writeFile } from 'node:fs/promises'
import sharp from 'sharp'
import { glyphs } from '../src/menuIcons.ts'

// Store only coverage, so the same stroke works in both themes and all states.
// 4x supersampling supports fractional Windows scale factors without nearest-neighbor aliasing.
const masks = []
for (const [key, Icon] of Object.entries(glyphs)) {
  const svg = renderToStaticMarkup(
    createElement(Icon, { size: 64, strokeWidth: key === 'close' ? 2 : 1.85, color: '#fff' }),
  )
  const mask = await sharp(Buffer.from(svg)).ensureAlpha().extractChannel('alpha').raw().toBuffer()
  if (mask.length !== 4096 || !mask.some((v) => v)) throw Error('Empty menu icon ' + key)
  const name = Buffer.alloc(24)
  if (key.length > 23) throw Error(key)
  name.write(key)
  masks.push(name, mask)
}
const path = 'src-tauri/icons/lucide.mask'
const data = Buffer.concat(masks)
const old = await readFile(path).catch(() => null)
if (!data.equals(old ?? Buffer.alloc(0))) await writeFile(path, data)
console.log(Object.keys(glyphs).length + ' Lucide masks')
