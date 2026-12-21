// Small original hard-surface model. A self-contained fixture for both WebView2 and the editor.
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import { writeFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'

export async function camera() {
  const root = new T.Group()
  root.name = 'GoRef 35'
  const mat = (color, metalness = 0.1, roughness = 0.47) =>
    new T.MeshStandardMaterial({ color, metalness, roughness })
  const chrome = mat(0xc6cfd2, 0.76, 0.25),
    metal = mat(0x35414a, 0.45),
    black = mat(0x15232b),
    cream = mat(0xf5efe2, 0.22),
    orange = mat(0xef641f),
    glass = mat(0x193d50, 0.62, 0.14),
    red = mat(0xc33522)
  const put = (geo, material, x, y, z) => {
    const mesh = new T.Mesh(geo, material)
    mesh.position.set(x, y, z)
    root.add(mesh)
    return mesh
  }
  const block = (w, h, d, r, m, x, y, z) => put(new RoundedBoxGeometry(w, h, d, 3, r), m, x, y, z)
  const cyl = (r, d, m, x, y, z, front = false) => {
    const obj = put(new T.CylinderGeometry(r, r, d, 64), m, x, y, z)
    if (front) obj.rotation.x = Math.PI / 2
    return obj
  }
  block(3.7, 2.04, 1.15, 0.18, black, 0, 0, 0)
  block(3.76, 1.55, 1.2, 0.15, orange, 0, -0.13, 0)
  block(3.76, 0.52, 1.2, 0.1, cream, 0, 0.91, 0)
  block(3.75, 0.17, 1.19, 0.07, chrome, 0, -0.99, 0)
  block(0.74, 1.62, 1.14, 0.17, black, -1.53, -0.13, 0.22)
  for (let i = 0; i < 6; i++) block(0.024, 1.31, 0.035, 0.012, metal, -1.72 + i * 0.077, -0.15, 0.79)
  block(0.83, 0.38, 0.14, 0.055, black, 0.98, 0.925, 0.59)
  block(0.61, 0.27, 0.075, 0.04, glass, 0.98, 0.925, 0.645)
  block(0.42, 0.26, 0.072, 0.03, metal, -0.97, 0.94, 0.6)
  block(0.34, 0.2, 0.065, 0.024, chrome, -0.97, 0.94, 0.62)
  for (let i = 0; i < 9; i++) block(0.018, 0.16, 0.03, 0.006, cream, -1.105 + i * 0.034, 0.94, 0.655)
  block(0.18, 0.18, 0.07, 0.03, black, 0.28, 0.92, 0.6)
  cyl(0.09, 0.09, red, -0.91, 0.465, 0.62, true)
  for (const [r, d, m, z] of [
    [0.9, 0.12, metal, 0.64],
    [0.854, 0.12, chrome, 0.722],
    [0.806, 0.48, black, 0.99],
    [0.82, 0.08, orange, 1.05],
    [0.81, 0.14, metal, 1.21],
    [0.79, 0.12, black, 1.34],
    [0.76, 0.03, chrome, 1.411],
    [0.72, 0.05, metal, 1.43],
    [0.655, 0.045, black, 1.454],
    [0.59, 0.04, metal, 1.47],
    [0.54, 0.035, black, 1.492],
    [0.47, 0.025, glass, 1.51],
  ]) {
    cyl(r, d, m, 0.09, -0.12, z, true)
  }
  put(new T.SphereGeometry(0.39, 48, 16), glass, 0.09, -0.12, 1.512).scale.z = 0.29
  for (let i = 0; i < 68; i++) {
    const angle = (i * Math.PI) / 34
    const obj = put(
      new T.BoxGeometry(0.031, 0.033, 0.22),
      metal,
      0.09 + Math.sin(angle) * 0.81,
      -0.12 + Math.cos(angle) * 0.81,
      0.887,
    )
    obj.rotation.z = -angle
  }
  for (const x of [-1.34, 1.26]) {
    cyl(0.326, 0.08, black, x, 1.18, 0)
    cyl(0.291, 0.166, chrome, x, 1.284, 0)
    cyl(0.237, 0.028, x < 0 ? red : metal, x, 1.38, 0)
  }
  block(0.56, 0.07, 0.48, 0.03, chrome, 0, 1.2, 0)
  block(0.39, 0.08, 0.45, 0.018, black, 0, 1.22, 0)
  for (const x of [-1.93, 1.93]) {
    put(new T.TorusGeometry(0.112, 0.031, 8, 24), chrome, x, 0.56, 0)
  }
  const previous = globalThis.FileReader
  globalThis.FileReader = class {
    async readAsArrayBuffer(blob) {
      this.result = await blob.arrayBuffer()
      this.onloadend()
    }
    async readAsDataURL(blob) {
      this.result =
        'data:application/octet-stream;base64,' + Buffer.from(await blob.arrayBuffer()).toString('base64')
      this.onloadend()
    }
  }
  try {
    return Buffer.from(await new GLTFExporter().parseAsync(root, { binary: true }))
  } finally {
    globalThis.FileReader = previous
  }
}
export function studioBoard(data, name = 'GoRef 35  ·  相機視角') {
  const asset = { id: 'camera', name: 'GoRef-35.glb', size: data.length, missing: false }
  const view = (id, name, x, y, w, yaw, pitch, zoom, offset = 0) => ({
    id,
    name,
    kind: 'model',
    asset,
    x,
    y,
    w,
    h: w * 0.75,
    added: 1,
    pose: { yaw, pitch, zoom, x: offset, y: id === 'lens' ? -0.114 : 0 },
  })
  const items = [
    view('hero', '01  機身', 0, 0, 698, -0.55, 0.33, 1.34, 0.06),
    view('lens', '02  鏡頭', 718, 0, 328, 0.16, 0.05, 2.35, -0.016),
    view('top', '03  操作轉盤', 718, 278, 328, 0.26, 1.22, 1.32),
    {
      id: 'color',
      kind: 'palette',
      name: '機身配色',
      x: 0,
      y: 560,
      w: 1046,
      h: 49,
      added: 2,
      palette: ['#14232B', '#294254', '#889BA3', '#C3CBCB', '#F4EFE2', '#EF641F', '#B73524'],
    },
  ]
  const board = JSON.stringify({ name, items })
  const manifest = Buffer.from(
    JSON.stringify({
      board,
      mode: 'copy',
      assets: { camera: { name: asset.name, size: data.length, path: null, offset: 8 } },
    }),
  )
  const length = Buffer.alloc(8)
  length.writeBigUInt64LE(BigInt(manifest.length))
  return Buffer.concat([Buffer.from('GOREF01\n'), data, manifest, length])
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const data = await camera()
  await writeFile('../GoRef-35.glb', data)
  await writeFile('../GoRef-35.goref', studioBoard(data))
}
