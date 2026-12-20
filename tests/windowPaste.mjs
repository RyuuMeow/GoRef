import assert from 'node:assert/strict'
import { setTimeout as delay } from 'node:timers/promises'
import { readFile } from 'node:fs/promises'
import { camera } from './fixture.mjs'

const note = 'Source  /  Studio camera'
const parts = [
  {
    kind: 'model',
    x: -60,
    y: 85,
    w: 460,
    h: 345,
    pose: { yaw: 1.21, pitch: 0.38, zoom: 1.6, x: 0.05, y: -0.08 },
    light: { yaw: -0.94, pitch: 0.41, unlit: false },
  },
  {
    kind: 'text',
    x: 3,
    y: -40,
    w: 353,
    h: 32,
    text: note,
    weight: 16,
    color: '#243754',
    runs: [
      { text: 'Source  /  ', weight: 16, color: '#007758', script: false },
      { text: 'Studio camera', weight: 19, color: '#243754', script: false },
    ],
  },
  { kind: 'shape', x: -7, y: -47, w: 383, h: 42, shape: 'rectangle', color: '#ff6741', weight: 2 },
  {
    kind: 'ink',
    x: 147,
    y: 6,
    w: 56,
    h: 80,
    weight: 4,
    color: '#222222',
    points: [
      { x: 54, y: 0 },
      { x: 15, y: 47 },
      { x: 27, y: 76 },
    ],
  },
  {
    kind: 'ink',
    x: 163,
    y: 65,
    w: 29,
    h: 22,
    weight: 4,
    color: '#222222',
    points: [
      { x: 0, y: 8 },
      { x: 11, y: 17 },
      { x: 26, y: 2 },
    ],
  },
].map((a, i) => ({ ...a, id: 'part-' + i, name: 'Part ' + i, added: 1 }))

export async function windowPasteBoard() {
  const bytes = await camera()
  const asset = { id: 'subject', name: 'Camera.glb', size: bytes.length, missing: false }
  const items = parts.map((a) => (a.kind === 'model' ? { ...a, asset } : a))
  const manifest = Buffer.from(
    JSON.stringify({
      board: JSON.stringify({ name: 'Camera', items }),
      mode: 'copy',
      assets: { subject: { name: asset.name, offset: 8, size: asset.size, path: null } },
    }),
  )
  const size = Buffer.alloc(8)
  size.writeBigUInt64LE(BigInt(manifest.length))
  return Buffer.concat([Buffer.from('GOREF01\n'), bytes, manifest, size])
}

export async function verifyWindowPaste(page, browser, doc) {
  const read = async () => {
    const buf = await readFile(doc)
    const size = Number(buf.readBigUInt64LE(buf.length - 8))
    return JSON.parse(JSON.parse(buf.subarray(-size - 8, -8)).board).items
  }
  const picture = (p) =>
    p
      .locator('.node.model img')
      .first()
      .evaluate((el) => {
        const canvas = document.createElement('canvas')
        canvas.width = 100
        canvas.height = 75
        canvas.getContext('2d').drawImage(el, 0, 0, 100, 75)
        return canvas.toDataURL()
      })
  const initial = await picture(page)
  await page.keyboard.press('Control+a')
  await page.keyboard.press('Control+c')
  await page.waitForFunction(() => window.__TAURI_INTERNALS__.invoke('owns_clipboard'))
  await page.keyboard.press('Control+Shift+n')
  let sheet
  for (let i = 0; i < 70 && !sheet; i++) {
    await delay(100)
    sheet = browser
      .contexts()
      .flatMap((c) => c.pages())
      .find((p) => p !== page && p.url().includes('tauri.localhost'))
  }
  assert.ok(sheet)
  sheet.setDefaultTimeout(10000)
  await sheet.locator('.empty').waitFor()
  await sheet.bringToFront()
  await sheet.mouse.move(530, 360)
  await sheet.mouse.wheel(0, 160)
  await delay(220)
  await sheet.mouse.move(576, 395)
  await sheet.keyboard.press('Control+v')
  await sheet.waitForFunction(() => document.querySelector('.node.model img')?.naturalWidth > 0)
  await delay(250)
  assert.equal(await sheet.locator('.node.selected').count(), 5)
  assert.equal(await sheet.locator('.node.ink').count(), 2)
  assert.equal(await sheet.locator('.node.shape').count(), 1)
  assert.equal(await sheet.locator('.node.text').textContent(), note)
  const box = await sheet.locator('.node.selected').evaluateAll((els) => {
    const r = els.map((e) => e.getBoundingClientRect())
    return ['x', 'y'].map(
      (axis, i) =>
        (Math.min(...r.map((b) => b[axis])) + Math.max(...r.map((b) => b[i ? 'bottom' : 'right']))) / 2,
    )
  })
  assert.ok(Math.abs(box[0] - 576) < 1 && Math.abs(box[1] - 395) < 1, 'cursor anchor ' + box)
  assert.equal((await picture(sheet)) === initial, true, '3D preview differs')
  console.log('PASS mixed paste into a newly detached window at the zoomed cursor, including 3D preview')
  await sheet.keyboard.press('Control+c')
  await delay(480)
  await page.bringToFront()
  await page.waitForFunction(() => window.__TAURI_INTERNALS__.invoke('owns_clipboard'))
  await page.mouse.move(890, 438)
  await page.keyboard.press('Control+v')
  await page.waitForFunction(() => document.querySelectorAll('.node').length === 10)
  await page.keyboard.press('Control+s')
  await page.waitForFunction(() => !document.querySelector('.projectTab[aria-selected=true] b'))
  const saved = await read()
  assert.equal(saved.length, 10)
  const old = saved.slice(0, 5),
    added = saved.slice(5)
  const dx = added[0].x - old[0].x,
    dy = added[0].y - old[0].y
  for (const [i, a] of added.entries()) {
    const source = old[i]
    assert.notEqual(a.id, source.id)
    assert.ok(Math.abs(a.x - source.x - dx) < 1e-6 && Math.abs(a.y - source.y - dy) < 1e-6)
    for (const field of ['kind', 'w', 'h', 'text', 'runs', 'pose', 'light', 'points', 'shape', 'color'])
      assert.deepEqual(a[field], source[field], field)
  }
  await page.keyboard.press('Control+z')
  await page.waitForFunction(() => document.querySelectorAll('.node').length === 5)
  console.log('PASS return paste, original geometry, text runs, pose, light, save and one-step undo')
}
