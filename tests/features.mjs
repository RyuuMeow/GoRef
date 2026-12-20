import assert from 'node:assert/strict'
import { camera } from './fixture.mjs'
import { readFile } from 'node:fs/promises'
import path from 'node:path'

export async function checkFeatures(page, dir, native = false) {
  const label = (name) => page.getByLabel(name, { exact: true }).first()
  const find = (key) => page.locator(key)
  const key = (k) => page.keyboard.press(k)
  const model = find('.node.model').first()
  const waitForImage = async (previous = '') =>
    page.waitForFunction(
      (previous) => {
        const el = document.querySelector('.model img')
        return (
          el &&
          Math.max(el.naturalWidth, el.naturalHeight) === 1024 &&
          el.src !== previous &&
          !document.querySelector('.model canvas')
        )
      },
      previous,
      { timeout: 20000 },
    )
  const data = await camera()
  if (native) {
    await page.evaluate((data) => {
      const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0))
      const transfer = new DataTransfer()
      transfer.items.add(new File([bytes], 'GoRef-35.glb'))
      window.dispatchEvent(new ClipboardEvent('paste', { clipboardData: transfer }))
    }, data.toString('base64'))
  } else {
    await find('input[type=file]')
      .first()
      .setInputFiles([{ name: 'GoRef-35.glb', mimeType: 'model/gltf-binary', buffer: data }])
  }
  try {
    await waitForImage()
  } catch (e) {
    console.log(
      '3D failed',
      await page.locator('body').innerText(),
      await page.evaluate(() => !!document.createElement('canvas').getContext('webgl2')),
    )
    throw e
  }
  assert.equal(await model.getAttribute('aria-label'), 'GoRef-35.glb')
  const current = () => model.locator('img').getAttribute('src')
  const initial = await model.boundingBox()
  const src = await current()
  const x = initial.x + initial.width / 2,
    y = initial.y + initial.height / 2
  const rotate = async (button, dx, dy) => {
    const old = await current()
    await page.mouse.move(x, y)
    await page.keyboard.down('Alt')
    await page.mouse.down({ button })
    await page.mouse.move(x + dx, y + dy, { steps: 5 })
    await model.locator('canvas').waitFor({ state: 'visible', timeout: 10000 })
    if (button === 'right') {
      await find('.lightBall').waitFor()
      await page.screenshot({ path: path.join(dir, 'lightView.png') })
    }
    await page.mouse.up({ button })
    await page.keyboard.up('Alt')
    await waitForImage(old)
    assert.deepEqual(await model.boundingBox(), initial)
  }
  await rotate('left', -31, 14)
  assert.notEqual(src, await current())
  await rotate('middle', 10, 6)
  await rotate('right', -65, 32)
  assert.equal(await find('.lightBall').count(), 0)
  const lighting = label('光照')
  const lit = await current()
  await lighting.click()
  await waitForImage(lit)
  const flat = await current()
  assert.equal(await lighting.getAttribute('aria-pressed'), 'false')
  await lighting.click()
  await waitForImage(flat)
  const staticSrc = await current()
  const percent = await find('.percent').textContent()
  await page.mouse.move(x, y)
  await page.keyboard.down('Alt')
  await page.mouse.wheel(0, -95)
  await page.waitForTimeout(90)
  await page.keyboard.up('Alt')
  await waitForImage(staticSrc)
  assert.equal(await find('.percent').textContent(), percent)
  assert.equal(
    await model.locator('img').evaluate((img) => {
      const c = document.createElement('canvas').getContext('2d')
      c.drawImage(img, 0, 0)
      return c.getImageData(1, 1, 1, 1).data[3]
    }),
    0,
  )
  await page.keyboard.down('Alt')
  await page.mouse.move(initial.x - 2, y)
  await page.waitForFunction(
    ([x, y]) => getComputedStyle(document.elementFromPoint(x, y)).cursor === 'ew-resize',
    [initial.x - 2, y],
  )
  await page.mouse.move(initial.x + 1, y)
  await page.mouse.down()
  await page.mouse.move(initial.x + initial.width / 4, y, { steps: 5 })
  await find('.cropGhost').waitFor()
  await page.mouse.up()
  await page.keyboard.up('Alt')
  assert.ok(Math.abs((await model.boundingBox()).width - initial.width * 0.75) < 2)
  if (!native) {
    await model.click({ button: 'right' })
    await find('.commands').getByText('烘焙成圖片').click()
    const baked = find('.node.image img')
    await baked.waitFor({ timeout: 15000 })
    await page.waitForFunction(() => document.querySelector('.node.image img')?.naturalWidth > 0)
    assert.ok(
      Math.abs(
        (await baked.evaluate((el) => el.naturalWidth)) -
          (1536 * initial.width) / Math.max(initial.width, initial.height),
      ) < 10,
    )
    assert.equal(await model.count(), 1)
    await page.screenshot({ path: path.join(dir, 'baked.png') })
    await key('Control+z')
    await model.click({ button: 'right' })
    await find('.commands').getByText('還原裁切').click()
  } else await key('Control+z')
  assert.deepEqual(await model.boundingBox(), initial)
  await waitForImage()
  await model.click()
  console.log('PASS visible light ball, Unlit, model-only zoom, transparent pixels and non-destructive crop')
  const adjusted = await current()
  await label('重設 3D 視角').click()
  await waitForImage(adjusted)
  const reset = await current()
  await key('Control+z')
  await waitForImage(reset)
  const base = await model.boundingBox()
  assert.equal(base.width, initial.width)
  await model.click()
  await label('吸附物件').click()
  await label('吸附格線').click()
  await page.mouse.move(40, 80)
  await page.waitForTimeout(200)
  await page.screenshot({ path: path.join(dir, 'modelView.png') })
  await key('Control+d')
  await page.waitForFunction(() => document.querySelectorAll('.node.model').length === 2)
  const clone = find('.node.model').last()
  const item = await clone.boundingBox()
  const tx = base.x + base.width + 2,
    ty = base.y - 3
  await page.mouse.move(item.x + 30, item.y + 30)
  await page.mouse.down()
  await page.mouse.move(tx + 30, ty + 30, { steps: 6 })
  assert.equal(await find('.snapGuide').count(), 2)
  const snapped = await clone.boundingBox()
  assert.ok(Math.abs(snapped.x - base.x - base.width) < 1)
  assert.equal(snapped.y, base.y)
  await page.screenshot({ path: path.join(dir, 'snapView.png') })
  await page.mouse.up()
  assert.equal(await find('.snapGuide').count(), 0)
  const resizeClone = async (dx, dy) => {
    const corner = await find('.c3').boundingBox()
    await page.mouse.move(corner.x + 4, corner.y + 4)
    await page.mouse.down()
    await page.mouse.move(corner.x + 4 + dx, corner.y + 4 + dy, { steps: 6 })
  }
  await resizeClone(-snapped.width / 2 + 1, -snapped.height / 2 + 1)
  await find('.snapGuide.y').first().waitFor()
  const aligned = await clone.boundingBox()
  assert.ok(Math.abs(aligned.height - base.height / 2) < 1)
  assert.equal(aligned.x, snapped.x)
  await page.mouse.up()
  assert.equal(await find('.snapGuide').count(), 0)
  await key('Control+z')
  await label('吸附物件').click()
  const delta = await clone.boundingBox()
  await page.mouse.move(delta.x + 20, delta.y + 40)
  await page.mouse.down()
  await page.mouse.move(delta.x - 35, delta.y + 103, { steps: 5 })
  await page.mouse.up()
  const grid = await clone.boundingBox()
  const [ox, oy, gap] = await find('.board').evaluate((el) => {
    const unit = parseFloat(el.style.backgroundSize)
    return [
      parseFloat(el.style.backgroundPositionX) + unit / 2,
      parseFloat(el.style.backgroundPositionY) + unit / 2 + el.getBoundingClientRect().y,
      unit,
    ]
  })
  for (const n of [(grid.x - ox) / gap, (grid.y - oy) / gap]) assert.ok(Math.abs(Math.round(n) - n) < 0.01)
  await resizeClone(-40, -42)
  await page.mouse.up()
  const sized = await clone.boundingBox()
  const nearGrid = (n) => Math.abs(Math.round(n) - n) < 0.01
  assert.ok(sized.width < grid.width - 15)
  assert.ok(nearGrid((sized.x + sized.width - ox) / gap) || nearGrid((sized.y + sized.height - oy) / gap))
  await key('Control+z')
  console.log('PASS resize to adjacent center and to grid while preserving aspect')
  await label('吸附格線').click()
  await key('Control+z')
  await key('Control+z')
  await key('Control+z')
  assert.equal(await find('.node.model').count(), 1)
  const snap = await model.locator('img').evaluate(async (el) => {
    const r = await fetch(el.src)
    return (await r.blob()).size
  })
  assert.ok(snap > 2200)
  await model.click()
  const handle = await find('.c3').boundingBox()
  await page.mouse.move(handle.x + 4, handle.y + 4)
  await page.mouse.down()
  await page.mouse.move(handle.x + 84, handle.y + 64)
  await page.mouse.up()
  assert.ok((await model.boundingBox()).width > base.width + 60)
  if (!native) {
    // Simulate the browser fallback without touching the system clipboard.
    await page.evaluate(() =>
      Object.defineProperty(navigator, 'clipboard', { value: { writeText: async () => {} } }),
    )
    await key('Control+c')
    await page.mouse.move(324, 265)
    await page.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'v', ctrlKey: true })))
    await page.waitForFunction(() => document.querySelectorAll('.node.model').length === 2)
    const pasted = await find('.node.model').last().boundingBox()
    assert.ok(
      Math.abs(pasted.x + pasted.width / 2 - 324) < 1 && Math.abs(pasted.y + pasted.height / 2 - 265) < 1,
    )
    await key('Control+z')
    const file = path.join(dir, 'view.goref')
    const download = page.waitForEvent('download')
    await key('Control+s')
    await (await download).saveAs(file)
    const bytes = await readFile(file)
    const manifest = JSON.parse(bytes.subarray(-8 - Number(bytes.readBigUInt64LE(bytes.length - 8)), -8))
    const { pose, light } = JSON.parse(manifest.board).items[0]
    assert.ok(light && !light.unlit && light.pitch < 0.6)
    assert.ok(pose.zoom > 1 && pose.x > 0 && pose.pitch > 0.26 && pose.yaw > 0.48)
    assert.deepEqual(bytes.subarray(8, 8 + data.length), data)
    await key('Control+n')
    await find('.empty').waitFor()
    await find('input[type=file]').last().setInputFiles(file)
    await waitForImage()
    assert.equal(
      await model.locator('img').evaluate(async (el) => (await (await fetch(el.src)).blob()).size),
      snap,
    )
    console.log('PASS object copy/paste, scene and pose persistence, identical still on reopen')
    await key('Control+n')
    await find('.empty').waitFor()
    const jsonLength = data.readUInt32LE(12)
    const gltf = JSON.parse(data.subarray(20, 20 + jsonLength))
    gltf.buffers[0].uri =
      'data:application/octet-stream;base64,' + data.subarray(28 + jsonLength).toString('base64')
    const obj = 'v 0 0 0\nv 1 0 0\nv 0 6 0\nf 1 2 3\n'
    const stl =
      'solid one\nfacet normal 0 0 1\n outer loop\n vertex 0 0 0\n vertex 1 0 0\n vertex 0 1 0\n endloop\nendfacet\nendsolid one'
    await find('input[type=file]')
      .first()
      .setInputFiles(
        [
          ['相機.gltf', JSON.stringify(gltf)],
          ['範例.obj', obj],
          ['三角.stl', stl],
        ].map(([name, body]) => ({ name, mimeType: 'application/octet-stream', buffer: Buffer.from(body) })),
      )
    await page.waitForFunction(() => document.querySelectorAll('.model img').length === 3)
    const portrait = find('.node.model[aria-label="範例.obj"]')
    await page.waitForFunction(
      () => document.querySelector('.node.model[aria-label="範例.obj"] img')?.naturalWidth > 0,
    )
    const { width, height } = await portrait.boundingBox()
    assert.ok(width / height < 0.45, 'narrow OBJ bounds ' + width + '/' + height)
    const occupancy = await portrait.locator('img').evaluate((img) => {
      const c = document.createElement('canvas')
      c.width = img.naturalWidth
      c.height = img.naturalHeight
      const ctx = c.getContext('2d')
      ctx.drawImage(img, 0, 0)
      const pixels = ctx.getImageData(0, 0, c.width, c.height).data
      let top = c.height,
        bottom = 0,
        left = c.width,
        right = 0
      for (let i = 3; i < pixels.length; i += 4) {
        if (!pixels[i]) continue
        const x = (i >> 2) % c.width,
          y = Math.floor((i >> 2) / c.width)
        top = Math.min(top, y)
        bottom = Math.max(bottom, y)
        left = Math.min(left, x)
        right = Math.max(right, x)
      }
      return [(right - left) / c.width, (bottom - top) / c.height]
    })
    console.log('Narrow OBJ coverage', occupancy)
    assert.ok(occupancy[0] > 0.6 && occupancy[1] > 0.85)
    assert.ok(occupancy.every((n) => n < 0.99))
    await key('Control+g')
    await key('Control+c')
    await page.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'v', ctrlKey: true })))
    await page.waitForFunction(() => document.querySelectorAll('.node.model').length === 6)
    await find('.libButton').click()
    assert.equal(await find('.folderRow').count(), 2)
    await key('Control+l')
    console.log('PASS embedded glTF, OBJ, STL and group copy/paste')
  }
  console.log(
    'PASS live GLB orbit, pan, dolly, static snapshot, independent frame scale, edge/center guides and grid snap',
  )
}
