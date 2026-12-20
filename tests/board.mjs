import { item, rect } from '../src/model.ts'
import { readFile } from 'node:fs/promises'
export function sample() {
  const photo = (key, name, r) =>
    item('image', name, r, {
      src: '/sample/' + key + '.webp',
      naturalW: 764,
      naturalH: r.h > r.w ? 1020 : 508,
    })
  return {
    name: '潮汐計畫',
    items: [
      photo('station', '01  海岸觀測站', rect(0, 0, 480, 320)),
      photo('coat', '02  橘色防風衣', rect(494, 0, 240, 320)),
      photo('fog', '03  海霧', rect(748, 0, 294, 196)),
      photo('tower', '04  信號塔', rect(748, 210, 294, 392)),
      item('video', '05  浪潮運鏡', rect(0, 334, 320, 214), {
        src: '/sample/surf.mp4',
        duration: 12,
        naturalW: 750,
        naturalH: 500,
      }),
      photo('structure', '06  光影與結構', rect(334, 334, 400, 268)),
      item('palette', '海岸色票', rect(0, 562, 320, 40), {
        palette: ['#173537', '#396168', '#849c9c', '#c0ccc6', '#e6ddc6', '#ee6128'],
      }),
    ],
  }
}
export async function testProject() {
  const board = sample(),
    assets = {},
    parts = [Buffer.from('GOREF01\n')]
  let offset = 8
  for (const a of board.items) {
    if (!a.src) continue
    const name = a.src.split('/').at(-1)
    const bytes = await readFile('tests/media/' + name)
    assets[a.id] = { name, offset, size: bytes.length, path: null }
    a.asset = { id: a.id, name, size: bytes.length, missing: false }
    delete a.src
    offset += bytes.length
    parts.push(bytes)
  }
  const index = Buffer.from(JSON.stringify({ board: JSON.stringify(board), mode: 'copy', assets }))
  const size = Buffer.alloc(8)
  size.writeBigUInt64LE(BigInt(index.length))
  return Buffer.concat([...parts, index, size])
}
