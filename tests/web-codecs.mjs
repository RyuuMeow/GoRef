import { returningVisit, localBuild } from './webFixture.mjs'
// Exercise the production WebAssembly worker with a short clip and an animated GIF.
import { chromium } from 'playwright-core'
import { execFileSync } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import sharp from 'sharp'

const browser = await chromium.launch(
  process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : { channel: 'msedge' },
)
const page = await browser.newPage({ viewport: { width: 1024, height: 768 }, isMobile: true, hasTouch: true })
page.setDefaultTimeout(10000)
const issues = []
page.on('pageerror', (err) => issues.push(err.message))
page.on('console', (m) => {
  if (m.type() === 'error') console.error(m.text().slice(0, 260))
})
const click = (name) => page.getByRole('button', { name, exact: true }).click()
try {
  let core = 0
  page.on('request', (r) => {
    if (r.url().endsWith('.bin')) core++
  })
  if (process.env.WEB_LOCAL) await localBuild(page)
  await page.goto(process.env.WEB_URL || 'http://localhost:4173/')
  await returningVisit(page)
  await page.waitForSelector('.stage:not([inert]) .empty')
  assert.equal(core, 0)
  for (const ext of ['gif', 'mp4']) {
    await page.locator('.tabStrip button').last().click()
    await page.waitForSelector('.empty')
    const buffer = execFileSync('ffmpeg', [
      '-v',
      'error',
      '-i',
      'tests/media/surf.mp4',
      '-vf',
      'scale=180:120',
      '-t',
      '0.6',
      '-r',
      '10',
      ...(ext === 'mp4' ? ['-vcodec', 'libx264', '-movflags', 'frag_keyframe+empty_moov'] : []),
      '-f',
      ext,
      'pipe:1',
    ])
    await page
      .locator('input[multiple]')
      .setInputFiles({ name: 'movie.' + ext, mimeType: ext === 'mp4' ? 'video/mp4' : 'image/gif', buffer })
    await page.locator('.node.selected').waitFor()
    assert.equal(core, ext === 'gif' ? 0 : 1)
    await page.locator('.node.selected').click({ button: 'right', position: { x: 20, y: 18 } })
    await page.getByRole('menuitem', { name: '裁切', exact: true }).click()
    const rect = await page.locator('.cropControl').boundingBox()
    await page.mouse.move(rect.x + 8, rect.y + 8)
    await page.mouse.down()
    await page.mouse.move(rect.x + rect.width * 0.5 + 8, rect.y + 8, { steps: 6 })
    await page.mouse.up()
    await page.keyboard.press('Enter')
    await page.locator('.node.cropped').waitFor()
    await page.locator('#menu0').click()
    await page.getByRole('menuitem', { name: '匯出與分享' }).click()
    const download = page.waitForEvent('download', { timeout: 45000 })
    await click(ext === 'gif' ? '匯出單一素材' : '匯出分享副本 .goref')
    const bytes = await readFile(await (await download).path())
    if (ext === 'gif') {
      const gif = await sharp(bytes).metadata()
      assert.equal(gif.width, 90)
      assert(gif.pages >= 4)
    } else {
      const index = JSON.parse(bytes.subarray(-8 - Number(bytes.readBigUInt64LE(bytes.length - 8)), -8))
      const [info] = Object.values(index.assets)
      const input = bytes.subarray(info.offset, info.offset + info.size)
      const probe = JSON.parse(
        execFileSync('ffprobe', ['-loglevel', 'error', '-show_streams', '-print_format', 'json', 'pipe:0'], {
          input,
        }),
      )
      assert.equal(probe.streams[0].width, 90)
      assert.equal(probe.streams[0].height, 120)
      assert.equal(probe.streams[0].codec_name, 'h264')
      assert(!JSON.parse(index.board).items[0].crop)
    }
    console.log('Cropped', ext, 'export passed.')
  }
  assert.deepEqual(issues, [])
} catch (e) {
  console.error((await page.locator('body').innerText()).slice(-320), issues)
  throw e
} finally {
  await browser.close()
}
