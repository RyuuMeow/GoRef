import sharp from 'sharp'
import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { camera } from './fixture.mjs'

// Black albedo plus an emissive texture is a common export of a baked material.
// Keep a genuinely black swatch alongside it so we never "fix" black by tinting it.
async function materialStrip() {
  const png = await sharp({ create: { width: 4, height: 4, channels: 4, background: '#29bc82' } })
    .png()
    .toBuffer()
  const verts = new Float32Array([
    -0.46, -0.46, 0, 0.46, -0.46, 0, 0.46, 0.46, 0, -0.46, -0.46, 0, 0.46, 0.46, 0, -0.46, 0.46, 0,
  ])
  const uv = new Float32Array([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1])
  const colors = new Float32Array(Array(6).fill([0.03, 0.23, 0.82]).flat())
  const bytes = Buffer.concat([verts, uv, colors].map((v) => Buffer.from(v.buffer)))
  const black = { baseColorFactor: [0, 0, 0, 1] },
    tex = { index: 0 }
  const legacy = 'KHR_materials_pbrSpecularGlossiness'
  const materials = [
    { pbrMetallicRoughness: { baseColorFactor: [0.96, 0.12, 0.02, 1] } },
    { pbrMetallicRoughness: { baseColorTexture: tex } },
    { pbrMetallicRoughness: black, emissiveFactor: [0.75, 0.2, 0.02] },
    { pbrMetallicRoughness: black, emissiveFactor: [1, 1, 1], emissiveTexture: tex },
    { pbrMetallicRoughness: black },
    { pbrMetallicRoughness: {} },
    { pbrMetallicRoughness: { baseColorTexture: tex }, extensions: { KHR_materials_unlit: {} } },
    // Older GLBs can supply diffuse color solely through the spec/gloss extension.
    {
      extensions: {
        [legacy]: {
          diffuseTexture: tex,
          specularGlossinessTexture: tex,
          specularFactor: [0.11, 0.11, 0.11],
          glossinessFactor: 0.9,
        },
      },
    },
    {
      pbrMetallicRoughness: { baseColorFactor: [1, 1, 1, 1] },
      extensions: { [legacy]: { diffuseFactor: [0.96, 0.12, 0.02, 1] } },
    },
    {
      pbrMetallicRoughness: { baseColorTexture: tex },
      emissiveFactor: [1, 1, 1],
    },
    { emissiveFactor: [1, 1, 1], emissiveTexture: tex },
  ]
  return Buffer.from(
    JSON.stringify({
      asset: { version: '2.0' },
      extensionsUsed: ['KHR_materials_unlit', legacy],
      extensionsRequired: [legacy],
      scene: 0,
      scenes: [{ nodes: materials.map((_, i) => i) }],
      nodes: materials.map((_, i) => ({ mesh: i, translation: [i - (materials.length - 1) / 2, 0, 0] })),
      meshes: materials.map((_, i) => ({
        primitives: [
          { material: i, attributes: { POSITION: 0, TEXCOORD_0: 1, ...(i === 5 ? { COLOR_0: 2 } : {}) } },
        ],
      })),
      materials,
      buffers: [
        { uri: 'data:application/octet-stream;base64,' + bytes.toString('base64'), byteLength: bytes.length },
      ],
      images: [{ uri: 'data:image/png;base64,' + png.toString('base64') }],
      textures: [{ source: 0 }],
      bufferViews: [
        { buffer: 0, byteLength: 72 },
        { buffer: 0, byteOffset: 72, byteLength: 48 },
        { buffer: 0, byteOffset: 120, byteLength: 72 },
      ],
      accessors: ['VEC3', 'VEC2', 'VEC3'].map((type, i) => ({
        componentType: 5126,
        type,
        count: 6,
        bufferView: i,
        ...(i === 0 ? { min: [-0.46, -0.46, 0], max: [0.46, 0.46, 0] } : {}),
      })),
    }),
  )
}
export async function materialBoard(test = true) {
  const model = await camera()
  const asset = { id: 'cam', name: 'GoRef-35.glb', size: model.length, missing: false }
  const items = ['01  左側主光', '02  右側主光', '03  Unlit'].map((name, i) => ({
    id: 'cam' + i,
    kind: 'model',
    name,
    asset,
    added: 1,
    x: i * 376,
    y: 0,
    w: 360,
    h: 270,
    pose: { yaw: -0.58, pitch: 0.32, zoom: 1.55, x: 0.06, y: 0 },
    light: { yaw: -0.58 + (i === 0 ? -1.08 : 1.08), pitch: 0.48, unlit: i === 2 },
  }))
  const assets = { cam: { name: asset.name, size: model.length, offset: 8, path: null } }
  const chunks = [Buffer.from('GOREF01\n'), model]
  if (test) {
    const strip = await materialStrip()
    chunks.push(strip)
    assets.strip = { name: 'strip.gltf', size: strip.length, offset: model.length + 8, path: null }
    items.push({
      id: 'strip',
      kind: 'model',
      name: 'Unlit 材質檢查',
      asset: { id: 'strip', name: 'strip.gltf', size: strip.length, missing: false },
      added: 1,
      x: 0,
      y: 310,
      w: 1112,
      h: 139,
      crop: { x: 0, y: 5 / 12, w: 1, h: 1 / 6 },
      pose: { yaw: 0, pitch: 0, zoom: 1.32, x: 0, y: 0 },
      light: { yaw: 0, pitch: 0, unlit: true },
    })
  }
  const manifest = Buffer.from(
    JSON.stringify({ mode: 'copy', assets, board: JSON.stringify({ name: '光照比較', items }) }),
  )
  const size = Buffer.alloc(8)
  size.writeBigUInt64LE(BigInt(manifest.length))
  return Buffer.concat([...chunks, manifest, size])
}
export async function verifyMaterials(page) {
  await page.waitForFunction(
    () =>
      [...document.querySelectorAll('.node.model img')].filter((a) => a.naturalWidth === 1024).length === 4,
    null,
    { timeout: 16000 },
  )
  await page.mouse.move(110, 65)
  await page.screenshot({ path: '../materialCheck.png' })
  const result = await page.evaluate(() => {
    const pixels = [...document.querySelectorAll('.node.model img')].map((img) => {
      const c = document.createElement('canvas')
      c.width = 1024
      c.height = 768
      const ctx = c.getContext('2d')
      ctx.drawImage(img, 0, 0)
      return ctx.getImageData(0, 0, c.width, c.height).data
    })
    const row = pixels[3].subarray(384 * 4096, 385 * 4096)
    const swatches = []
    for (let x = 0; x < 1024; x++) {
      if (row[x * 4 + 3] < 200) continue
      let end = x
      while (end < 1024 && row[end * 4 + 3] >= 200) end++
      const k = Math.floor((x + end) / 2) * 4
      swatches.push([...row.subarray(k, k + 3)])
      x = end
    }
    let diff = 0,
      n = 0,
      orange = 0
    for (let k = 0; k < pixels[0].length; k += 4) {
      if (pixels[0][k + 3] < 250) continue
      n++
      for (let i = 0; i < 3; i++) diff += Math.abs(pixels[0][k + i] - pixels[1][k + i])
      if (pixels[2][k] > 213 && pixels[2][k + 1] < 135 && pixels[2][k + 2] < 70) orange++
    }
    return { swatches, difference: diff / n / 3, orange }
  })
  console.log(result)
  assert.ok(result.orange > 12000, 'keep the orange camera body')
  const expected = [
    [250, 97, 39],
    [41, 188, 130],
    [225, 124, 39],
    [41, 188, 130],
    [0, 0, 0],
    [48, 132, 234],
    [41, 188, 130],
    [41, 188, 130],
    [250, 97, 39],
    [41, 188, 130],
    [41, 188, 130],
  ]
  assert.equal(result.swatches.length, expected.length)
  for (const [i, color] of expected.entries())
    assert.ok(
      color.every((v, k) => Math.abs(v - result.swatches[i][k]) < 8),
      'material ' + i + ' should preserve its color',
    )
  assert.ok(result.difference > 30, 'directional contrast')
  await writeFile('../Lighting.goref', await materialBoard(false))
}
