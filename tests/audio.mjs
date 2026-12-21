import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'

export function sound() {
  const rate = 24000,
    frames = rate * 8
  const b = Buffer.alloc(44 + 2 * frames)
  b.write('RIFF')
  b.writeUInt32LE(b.length - 8, 4)
  b.write('WAVEfmt ', 8)
  b.writeUInt32LE(16, 16)
  b.writeUInt16LE(1, 20)
  b.writeUInt16LE(1, 22)
  b.writeUInt32LE(rate, 24)
  b.writeUInt32LE(2 * rate, 28)
  b.writeUInt16LE(2, 32)
  b.writeUInt16LE(16, 34)
  b.write('data', 36)
  b.writeUInt32LE(b.length - 44, 40)
  const notes = [
    220, 330, 440, 493.88, 554.36, 440, 329.63, 246.94, 293.66, 369.99, 440, 554.36, 659.26, 493.88, 369.99,
    329.63,
  ]
  for (let i = 0; i < frames; i++) {
    let amp = 0
    for (let n = 0; n < notes.length; n++) {
      const t = i / rate - n * 0.5
      if (t < 0) break
      let a = 2 * Math.PI * t * notes[n]
      amp +=
        (Math.sin(a) + 0.25 * Math.sin(2.005 * a) + 0.1 * Math.sin(3 * a)) *
        Math.exp(-3 * t) *
        (1 - Math.exp(-50 * t)) *
        (n % 4 === 0 ? 1 : n % 2 ? 0.44 : 0.7)
    }
    b.writeInt16LE(Math.round(amp * 5200 * Math.min(1, (frames - i) / 6000)), 44 + i * 2)
  }
  return b
}
export async function audioBoard() {
  const items = [],
    assets = {},
    buffers = [Buffer.from('GOREF01\n')]
  for (const [id, name, x, w] of [
    ['station', '觀測站', 0, 384],
    ['fog', '海霧', 402, 192],
  ]) {
    const img = await readFile('tests/media/' + id + '.webp')
    const asset = { id, name: id + '.webp', size: img.length, missing: false }
    assets[id] = {
      name: asset.name,
      size: asset.size,
      path: null,
      offset: buffers.reduce((s, b) => s + b.length, 0),
    }
    buffers.push(img)
    items.push({
      kind: 'image',
      id,
      name,
      asset,
      x,
      y: 0,
      w,
      h: 256,
      added: 1,
      ...(id === 'fog' ? { crop: { x: 0.25, y: 0, w: 0.5, h: 1 } } : {}),
    })
  }
  items.push({
    id: 'folder',
    kind: 'box',
    name: '調色參考',
    added: 2,
    x: 402,
    y: 281,
    w: 192,
    h: 126.72,
    color: '#8db9dd',
  })
  const board = JSON.stringify({ name: '潮汐聲景', items })
  const meta = Buffer.from(JSON.stringify({ mode: 'copy', board, assets }))
  const length = Buffer.alloc(8)
  length.writeBigUInt64LE(BigInt(meta.length))
  return Buffer.concat([...buffers, meta, length])
}
function unpack(b) {
  const manifest = JSON.parse(b.subarray(-8 - Number(b.readBigUInt64LE(b.length - 8)), -8))
  const tag = b.length - 20 - Number(b.readBigUInt64LE(b.length - 8))
  assert.equal(b.toString('ascii', tag + 4, tag + 12), 'GRTN001\n')
  const preview = b.subarray(tag - b.readUInt32LE(tag), tag)
  assert.equal(preview.toString('ascii', 1, 4), 'PNG')
  assert.equal(Math.max(preview.readUInt32BE(16), preview.readUInt32BE(20)), 512)
  const items = JSON.parse(manifest.board).items
  const bytes = (a) => {
    const { size, offset } = manifest.assets[a.asset.id]
    return b.subarray(offset, offset + size)
  }
  return { items, bytes }
}
export async function verifyAudio(page, dir, doc) {
  const native = !!doc
  const $ = (s) => page.locator(s),
    key = (s) => page.keyboard.press(s)
  if (!native) {
    await page.reload()
    await $('.empty').waitFor()
    await $('input[type=file]')
      .last()
      .setInputFiles({
        name: '潮汐聲景.goref',
        mimeType: 'application/octet-stream',
        buffer: await audioBoard(),
      })
  }
  const img = $('[data-item="station"].node')
  await img.waitFor()
  await page.waitForTimeout(220)
  const box = $('.node.box')
  const im = await img.boundingBox(),
    folder = await box.boundingBox()
  const wave = $('.waveform').first()
  const soundTrack = sound()
  const x = im.x + im.width / 2,
    y = folder.y + folder.height / 2
  await page.evaluate(
    ({ x, y, data }) => {
      const transfer = new DataTransfer()
      transfer.items.add(
        new File([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], '潮汐回聲.wav', {
          type: 'audio/wav',
        }),
      )
      document.querySelector('.board').dispatchEvent(
        new DragEvent('drop', {
          bubbles: true,
          cancelable: true,
          clientX: x,
          clientY: y,
          dataTransfer: transfer,
        }),
      )
    },
    { x, y, data: soundTrack.toString('base64') },
  )
  await wave.locator('path').first().waitFor({ timeout: 10000 })
  const audio = $('.trackTile audio').first()
  const tile = $('.node.audio').first()
  assert.equal(await audio.evaluate((el) => el.duration), 8)
  const r = await wave.boundingBox(),
    bounds = await tile.boundingBox()
  const drag = async (l, t) => {
    await page.mouse.move(r.x + l * r.width, r.y + r.height / 2)
    await page.mouse.down()
    await page.mouse.move(r.x + t * r.width, r.y + r.height / 2, { steps: 8 })
    await page.mouse.up()
  }
  await page.keyboard.down('Alt')
  await $('.cutSpan').waitFor()
  assert.equal(await $('.cropEdges[data-crop-item="folder"]').count(), 0)
  assert.equal(await $('.cropEdges').count(), 2)
  await drag(0.01, 0.25)
  await drag(0.99, 0.75)
  await page.mouse.move(120, 110)
  if (native) await page.screenshot({ path: path.join(dir, 'trim.png') })
  await page.keyboard.up('Alt')
  await page.waitForTimeout(150)
  assert.deepEqual(await tile.boundingBox(), bounds)
  const length = () =>
    tile
      .locator('input')
      .first()
      .evaluate((el) => +el.max)
  assert.ok(Math.abs((await length()) - 4) < 0.08, 'trim length ' + (await length()))
  await key('Control+z')
  assert.ok(Math.abs((await length()) - 6) < 0.08)
  await key('Control+y')
  // A subsecond trim used to display 00:00 / 00:00 and stick at its boundary.
  await page.keyboard.down('Alt')
  await $('.cutSpan').waitFor()
  await drag(0.75, 0.31)
  await page.keyboard.up('Alt')
  assert.ok((await length()) > 0.4 && (await length()) < 0.6)
  await tile.locator('button').last().click()
  for (let i = 0; i < 2; i++) {
    await tile.locator('.play').click()
    await page.waitForFunction(() => {
      const v = document.querySelector('.trackTile audio')
      return !v.paused && v.currentTime >= 2 && v.currentTime < 2.4
    })
    await page.waitForFunction(() => {
      const v = document.querySelector('.trackTile audio')
      return v.paused && v.currentTime >= 2.4
    })
    assert.match(await tile.locator('.audioControls span').innerText(), /00:00\.\d{3} \/ 00:00\.\d{3}/)
  }
  await tile.locator('button').last().click()
  await key('Control+z')
  assert.ok(Math.abs((await length()) - 4) < 0.08)
  const before = await audio.evaluate((el) => el.currentTime)
  await drag(0.35, 0.55)
  assert.ok((await tile.boundingBox()).x > bounds.x + 30, 'paused waveform moves the tile')
  assert.ok(Math.abs((await audio.evaluate((el) => el.currentTime)) - before) < 0.01)
  await key('Control+z')
  assert.deepEqual(await tile.boundingBox(), bounds)
  await tile.locator('button').last().click()
  assert.ok(await audio.evaluate((el) => el.muted))
  await tile.locator('.play').click()
  await $('.waveform.scrubbing').waitFor()
  await drag(0.5, 0.5)
  await page.waitForFunction(() => document.querySelector('.trackTile audio').currentTime > 4.1)
  await drag(0.93, 0.95)
  await page.waitForFunction(() => {
    const el = document.querySelector('.trackTile audio')
    return el.paused && Math.abs(el.currentTime - 6) < 0.1
  })
  await tile.locator('.play').click()
  await page.waitForFunction(() => {
    const el = document.querySelector('.trackTile audio')
    return !el.paused && el.currentTime >= 2 && el.currentTime < 3
  })
  await tile.locator('.play').click()
  await tile.locator('button').last().click()
  await page.mouse.click(120, 110)
  if (native) {
    await page.screenshot({ path: path.join(dir, 'audioPreview.png') })
    await key('Control+s')
    await $('.caption b').waitFor({ state: 'detached' })
    const source = await readFile(doc)
    const { items, bytes } = unpack(source)
    const a = items.find((i) => i.kind === 'audio')
    assert.deepEqual(bytes(a), soundTrack)
    assert.ok(Math.abs(a.trim.start - 2) < 0.05 && Math.abs(a.trim.end - 6) < 0.05)
    assert.ok(!(await $('.toast').count()))
    await writeFile('../Audio.goref', source)
    const track = tile.locator('.audioControls input').first()
    const slider = await track.boundingBox()
    await page.mouse.click(slider.x + slider.width * 0.63, slider.y + slider.height / 2)
    await page.waitForFunction(() => {
      const el = document.querySelector('.trackTile audio')
      return el.paused && !el.seeking && Math.abs(el.currentTime - 4.52) < 0.1
    })
    const stoppedAt = await audio.evaluate((el) => el.currentTime)
    await page.reload()
    await page.waitForFunction((sec) => {
      const el = document.querySelector('.trackTile audio')
      return el?.paused && !el.seeking && Math.abs(el.currentTime - sec) < 0.075
    }, stoppedAt)
    assert.equal(await $('.caption b').count(), 0)
    assert.ok(Math.abs((await track.evaluate((el) => el.valueAsNumber)) - (stoppedAt - a.trim.start)) < 0.08)
    assert.deepEqual(await readFile(doc), source)
    console.log('PASS trimmed audio resumed paused at', stoppedAt, 'file unchanged')
    // Exercise the real export conversions without publishing anything to the Windows clipboard.
    await $('.board').click({ position: { x: 100, y: 75 } })
    await $('[data-item="fog"].node').click()
    await key('Control+d')
    await page.waitForFunction(() => document.querySelectorAll('.node.image img')[2]?.naturalWidth > 0)
    assert.equal(
      await $('.node.image img')
        .nth(2)
        .evaluate((el) => el.naturalWidth),
      Math.round(await $('[data-item="fog"].node img').evaluate((el) => el.naturalWidth / 2)),
    )
    await key('Control+z')
  } else {
    await $('#menu0').click()
    const entry = (name) => $('.commands').getByText(name, { exact: true })
    assert.equal(await entry('新增色票').count(), 0)
    await $('#menu1').hover()
    await entry('加入網址…').waitFor()
    await $('#menu3').hover()
    await entry('依類型選取').hover()
    await entry('音訊').click()
    await $('#menu3').click()
    await entry('還原完整音訊').click()
    assert.equal(await length(), 8)
    await key('Control+z')
    await key('Control+a')
    const before = await img.boundingBox()
    await $('#menu4').click()
    await entry('素材庫排序').hover()
    await entry('類型').click()
    await $('.library').waitFor()
    assert.deepEqual(await img.boundingBox(), before)
    await key('Control+l')
    await $('#menu4').click()
    await entry('排序選取項並套用網格').hover()
    await entry('名稱').click()
    await key('Control+z')
    const download = page.waitForEvent('download')
    await $('#menu0').click()
    await entry('匯出專案分享…').click()
    const file = path.join(dir, 'audio-share.goref')
    await (await download).saveAs(file)
    const { items, bytes } = unpack(await readFile(file))
    const a = items.find((i) => i.kind === 'audio'),
      im = items.find((i) => i.id === 'fog')
    assert.ok(!a.trim && !im.crop && !im.src)
    const wav = bytes(a)
    assert.equal(wav.toString('ascii', 0, 4), 'RIFF')
    assert.ok(Math.abs((wav.length - 44) / wav.readUInt32LE(28) - 4) < 0.1)
    const png = bytes(im)
    assert.equal(png.toString('ascii', 1, 4), 'PNG')
    assert.equal(
      png.readUInt32BE(16),
      Math.round(await $('[data-item="fog"].node img').evaluate((el) => el.naturalWidth / 2)),
    )
    assert.ok(Math.abs((await length()) - 4) < 0.08)
  }
  await box.click({ position: { x: 25, y: 34 } })
  const corner = $('.frame .c3')
  const b = await corner.boundingBox()
  assert.ok(b)
  await page.mouse.move(b.x + 4, b.y + 4)
  await page.mouse.down()
  await page.mouse.move(b.x + 44, b.y + 30, { steps: 5 })
  await page.mouse.up()
  assert.ok((await box.boundingBox()).width > folder.width + 20)
  await key('Control+z')
  await tile.click({ position: { x: 4, y: 14 } })
  if (native) await key('Control+d')
  else {
    await page.evaluate(() =>
      Object.defineProperty(navigator, 'clipboard', { value: { writeText: async () => {} } }),
    )
    await key('Control+c')
    await page.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { ctrlKey: true, key: 'v' })))
  }
  await $('.node.audio').nth(1).waitFor()
  await page.waitForFunction(
    () => Math.abs(document.querySelectorAll('.node.audio audio')[1].duration - 4) < 0.08,
  )
  const clipInfo = await $('.node.audio audio')
    .nth(1)
    .evaluate(async (el) => {
      const data = new DataView(await (await fetch(el.src)).arrayBuffer())
      return [data.byteLength - 44, data.getUint32(40, true), data.getUint32(28, true)]
    })
  assert.equal(clipInfo[0], clipInfo[1])
  assert.ok(Math.abs(clipInfo[1] / clipInfo[2] - 4) < 0.08)
  if (native) assert.ok(clipInfo[0] < soundTrack.length / 1.9)
  console.log('Trimmed WAV data bytes and bytes/sec', clipInfo[0], clipInfo[2])
  await key('Control+z')
  await key('Control+l')
  const kind = $('.kinds [title="音訊"]')
  await kind.click()
  assert.equal(await $('.entry').count(), 1)
  await $('.entry').first().click()
  await key('Delete')
  await kind.waitFor({ state: 'detached' })
  assert.equal(await $('.entry').count(), 3)
  console.log(
    'PASS WAV drop, real peaks, Alt trim, seek, mute, playback end, restore, visible-only copy, Box scaling, dynamic library and ' +
      (native ? 'lossless saved source' : 'menus and cropped share bytes'),
  )
}
