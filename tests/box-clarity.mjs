// Moving into a small Box must not freeze the raster scale. A wide photo
// cropped by object-fit: cover needs more pixels than its visible width.
import sharp from 'sharp'
import assert from 'node:assert/strict'

async function boxBoard() {
  const width = 4096,
    height = 1024
  const stripe = Buffer.alloc(width)
  for (let x = 0; x < width; x += 16) stripe.fill(255, x, x + 8)
  const image = await sharp(Buffer.concat(Array(height).fill(stripe)), {
    raw: { width, height, channels: 1 },
  })
    .png()
    .toBuffer()
  const name = 'lines.png'
  const asset = { id: 'lines', name, size: image.length, missing: false }
  const box = {
    id: 'folder',
    name: 'Yuanyu',
    kind: 'box',
    x: 0,
    y: 0,
    w: 200,
    h: 132,
    added: 1,
  }
  const photo = {
    id: 'photo',
    name,
    kind: 'image',
    x: 320,
    y: 0,
    w: 320,
    h: 80,
    added: 1,
    asset,
    naturalW: width,
    naturalH: height,
  }
  const items = [
    box,
    photo,
    { ...photo, id: 'inside1', parent: 'folder' },
    { ...photo, id: 'inside2', parent: 'folder' },
  ]
  // Enough distant objects to trigger deferred layout during zoom gestures.
  for (let i = 0; i < 65; i++)
    items.push({
      id: 'far' + i,
      name: 'far',
      kind: 'text',
      text: 'far',
      w: 40,
      h: 20,
      x: 1700 + i,
      y: 450,
      added: 1,
    })
  const board = JSON.stringify({ name: 'Box', items })
  const index = Buffer.from(
    JSON.stringify({
      board,
      mode: 'copy',
      assets: { lines: { name, offset: 8, size: image.length, path: null } },
    }),
  )
  const length = Buffer.alloc(8)
  length.writeBigUInt64LE(BigInt(index.length))
  return Buffer.concat([Buffer.from('GOREF01\n'), image, index, length])
}
export async function boxClarity(page, density, prior = false) {
  await page.locator('input[accept=".goref"]').setInputFiles({
    name: 'box.goref',
    mimeType: 'application/octet-stream',
    buffer: await boxBoard(),
  })
  const box = page.locator('.node.box')
  const photo = page.locator('.node.image')
  const cover = box.locator('.covers img').last()
  await cover.waitFor()
  await page.waitForFunction(() => document.querySelector('.covers img')?.naturalWidth > 0)
  const initial = await box.boundingBox()
  assert.ok(initial.width < 165)
  await photo.dragTo(box)
  await page.waitForFunction(() => document.querySelectorAll('.covers img').length === 3)
  await page.waitForFunction(() => [...document.querySelectorAll('.covers img')].every((i) => i.naturalWidth))
  const small = await cover.evaluate((i) => i.naturalWidth)
  await page.evaluate(() => {
    window.checkBox = true
    window.missing = 0
    function tick() {
      if (!window.checkBox) return
      const images = document.querySelectorAll('.covers img')
      if (images.length !== 3 || Array.from(images).some((i) => !i.naturalWidth)) window.missing++
      requestAnimationFrame(tick)
    }
    tick()
  })
  await page.keyboard.press('f')
  await page.waitForTimeout(450)
  const r = await box.boundingBox()
  await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2)
  const zoomByWheel = async (dy) => {
    for (let i = 0; i < 3; i++) await page.mouse.wheel(0, dy)
    await page.waitForTimeout(700)
  }
  if (r.width < 510) await zoomByWheel(-200)
  else await page.waitForTimeout(300)
  if (!prior)
    await page.waitForFunction(() => {
      const i = document.querySelector('.covers img:last-child')
      return i.naturalWidth >= Math.min(4096, i.getBoundingClientRect().height * 4 * devicePixelRatio - 1)
    })
  const metrics = await cover.evaluate((i) => ({
    source: i.naturalWidth,
    slot: i.getBoundingClientRect().height,
    box: i.closest('.box').offsetWidth,
    transform: getComputedStyle(i.closest('.box')).transform,
    label: parseFloat(getComputedStyle(document.querySelector('.folderFront b')).fontSize),
  }))
  if (process.env.SHOTS)
    await page.screenshot({
      path: process.env.SHOTS + '/box-' + density + '.png',
    })
  console.log('Box', density, { small, ...metrics })
  if (!prior) {
    assert.equal(metrics.transform, 'none')
    assert.ok(metrics.source >= Math.min(4096, metrics.slot * 4 * density - 1))
    assert.ok(metrics.source > small)
    assert.ok(Math.abs(metrics.label - 0.095 * metrics.box) < 0.12)
  }
  const bounds = await cover.boundingBox()
  const sample = await sharp(await page.screenshot())
    .extract({
      left: Math.round((bounds.x + bounds.width / 2) * density) - 40,
      top: Math.round((bounds.y + bounds.height / 2) * density) - 20,
      width: 80,
      height: 40,
    })
    .greyscale()
    .raw()
    .toBuffer()
  const contrast = Math.max(...sample) - Math.min(...sample)
  console.log('Box stripe contrast', contrast)
  if (!prior) assert.ok(contrast > 120)
  await zoomByWheel(200)
  // Fit the whole board to restore the original overview at either density.
  await page.keyboard.press('0')
  if (!prior)
    await page.waitForFunction(
      (small) => document.querySelector('.covers img:last-child')?.naturalWidth === small,
      small,
    )
  const blanks = await page.evaluate(() => {
    window.checkBox = false
    return window.missing
  })
  if (!prior) {
    assert.equal(blanks, 0)
    assert.equal(await cover.evaluate((i) => i.naturalWidth), small)
  }
  console.log('Box blank frames', blanks)
  await page.close()
}
