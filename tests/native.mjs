import { verifyInk } from './ink.mjs'
import { verifyTools } from './tools.mjs'
import { replayBoard, checkReplay } from './replay.mjs'
import { audioBoard, verifyAudio } from './audio.mjs'
import { materialBoard, verifyMaterials } from './materials.mjs'
import { camera, studioBoard } from './fixture.mjs'
import { checkFeatures } from './features.mjs'
import { chromium } from 'playwright-core'
import { spawn } from 'node:child_process'
import { createServer } from 'node:net'
import { once } from 'node:events'
import path from 'node:path'
import { readFile, mkdtemp, writeFile, rename, mkdir, unlink } from 'node:fs/promises'
import { setTimeout as delay } from 'node:timers/promises'
import assert from 'node:assert/strict'
const dir = await mkdtemp(path.resolve('../goref-native-'))
console.log('Native test', dir)
const linkedBox = process.argv.includes('--linked-box')
const crossPaste = process.argv.includes('--window-paste')
const fixture = process.argv.includes('--project')
const studio = process.argv.includes('--studio')
const bakeDemo = process.argv.includes('--bake')
const review = process.argv.includes('--review-bake')
const demo = bakeDemo || review
const checkAudio = process.argv.includes('--reopen-audio')
const replay = process.argv.includes('--replay')
const audioTest = replay || checkAudio || process.argv.includes('--audio')
const materials = process.argv.includes('--materials')
const doc = path.join(
  dir,
  audioTest
    ? '潮汐聲景.goref'
    : materials
      ? '光照比較.goref'
      : demo
        ? '烘焙示範.goref'
        : studio
          ? 'GoRef-35.goref'
          : '實測 01.goref',
)
if (crossPaste) await writeFile(doc, await (await import('./windowPaste.mjs')).windowPasteBoard())
else if (replay) await writeFile(doc, await replayBoard(process.argv[process.argv.indexOf('--replay') + 1]))
else if (audioTest) await writeFile(doc, checkAudio ? await readFile('../Audio.goref') : await audioBoard())
if (materials) await writeFile(doc, await materialBoard())
if (review) await writeFile(doc, await readFile('../Baking.goref'))
if (bakeDemo) {
  const model = await camera(),
    movie = await readFile('tests/media/surf.mp4')
  const asset = { id: 'cam', name: 'GoRef-35.glb', size: model.length, missing: false }
  const clip = { id: 'sea', name: 'surf.mp4', size: movie.length, missing: false }
  const items = [
    {
      id: 'cam',
      name: '相機 3D 模型',
      added: 1,
      kind: 'model',
      asset,
      x: 0,
      y: 0,
      w: 405,
      h: 270,
      crop: { x: 0, y: 1 / 18, w: 1, h: 8 / 9 },
      pose: { yaw: -0.55, pitch: 0.34, zoom: 1.55, x: 0.06, y: 0 },
      light: { yaw: -1.1, pitch: 0.82, unlit: false },
    },
    {
      id: 'sea',
      name: '浪潮 影片',
      added: 2,
      kind: 'video',
      asset: clip,
      x: 0,
      y: 312,
      w: 405,
      h: 270,
      naturalW: 750,
      naturalH: 500,
      duration: 12,
    },
  ]
  const manifest = Buffer.from(
    JSON.stringify({
      board: JSON.stringify({ name: '烘焙示範', items }),
      mode: 'copy',
      assets: {
        cam: { name: asset.name, path: null, offset: 8, size: model.length },
        sea: { name: clip.name, path: null, offset: 8 + model.length, size: movie.length },
      },
    }),
  )
  const size = Buffer.alloc(8)
  size.writeBigUInt64LE(BigInt(manifest.length))
  await writeFile(doc, Buffer.concat([Buffer.from('GOREF01\n'), model, movie, manifest, size]))
}
if (studio) await writeFile(doc, studioBoard(await camera()))
if (fixture) {
  const img = await readFile('tests/media/coat.webp')
  const video = await readFile('tests/media/surf.mp4')
  const clip = { id: 'local-2', size: video.length, name: 'surf.mp4', missing: false }
  const asset = { id: 'local-1', size: img.length, name: 'coat.webp', missing: false }
  const board = JSON.stringify({
    name: '舊名稱',
    items: [
      { id: 'test', name: '取色測試', added: 1, x: 10, y: 10, w: 191, h: 255, kind: 'image', asset },
      {
        id: 'test-video',
        name: '跳轉測試',
        added: 2,
        x: 220,
        y: 10,
        w: 380,
        h: 255,
        kind: 'video',
        asset: clip,
      },
    ],
  })
  const manifest = Buffer.from(
    JSON.stringify({
      board,
      mode: 'copy',
      assets: {
        [asset.id]: { name: asset.name, size: asset.size, path: null, offset: 8 },
        [clip.id]: { name: clip.name, size: clip.size, path: null, offset: 8 + img.length },
      },
    }),
  )
  const length = Buffer.alloc(8)
  length.writeBigUInt64LE(BigInt(manifest.length))
  await writeFile(doc, Buffer.concat([Buffer.from('GOREF01\n'), img, video, manifest, length]))
}
const software = process.argv.includes('--software')
if (software) {
  await mkdir(path.join(dir, 'studio.goref.board'))
  await writeFile(path.join(dir, 'studio.goref.board', 'graphics.txt'), 'software')
}
if (!crossPaste && !audioTest && !materials && !fixture && !studio && !demo) {
  // Start with real history in the isolated test profile, without a CLI path.
  const { testProject } = await import('./board.mjs')
  const last = path.join(dir, '潮汐計畫.goref')
  await writeFile(last, await testProject())
  await writeFile(path.join(dir, 'recent-projects.json'), JSON.stringify([last]))
  await writeFile(path.join(dir, 'settings-position.json'), '[90,70]')
}
// Some Windows runners do not write DevToolsActivePort into the supplied
// profile. Request a loopback-only port for this isolated WebView2 test.
async function testPort() {
  const server = createServer().listen(0, '127.0.0.1')
  await once(server, 'listening')
  const { port } = server.address()
  await new Promise((resolve) => server.close(resolve))
  return port
}
const localPort = linkedBox ? await testPort() : 0
const app = spawn(
  path.resolve('src-tauri/target/release/goref.exe'),
  crossPaste || audioTest || materials || fixture || studio || demo ? [doc] : [],
  {
    windowsHide: true,
    env: {
      ...process.env,
      LOCALAPPDATA: dir,
      WEBVIEW2_USER_DATA_FOLDER: dir,
      WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS:
        '--remote-debugging-port=' + localPort + ' --remote-debugging-address=127.0.0.1',
    },
  },
)
let browser, page
try {
  let port
  for (let i = 0; i < 60 && !port; i++) {
    await delay(250)
    assert.equal(app.exitCode, null, 'GoRef stopped during startup')
    try {
      if (localPort) {
        const res = await fetch('http://127.0.0.1:' + localPort + '/json/version', {
          signal: AbortSignal.timeout(1000),
        })
        if (res.ok && (await res.json()).webSocketDebuggerUrl) port = localPort
        continue
      }
      port = Number(
        (await readFile(path.join(dir, 'EBWebView', 'DevToolsActivePort'), 'utf8')).split('\n')[0],
      )
    } catch {}
  }
  if (!port) throw Error('No WebView test endpoint')
  browser = await chromium.connectOverCDP('http://127.0.0.1:' + port)
  for (let i = 0; i < 30 && !page; i++) {
    page = browser
      .contexts()
      .flatMap((c) => c.pages())
      .find((p) => p.url().includes('tauri.localhost'))
    await delay(250)
  }
  assert.ok(page)
  page.setDefaultTimeout(6000)
  page.on('console', (m) => {
    if (m.type() === 'error') console.log(m.text())
  })
  page.on('pageerror', (e) => console.log(e))
  await page.locator('.node').first().waitFor()
  const defaults = process.argv.includes('--defaults')
  // The other scenarios exercise an existing, single-board Traditional Chinese profile.
  const singleBoard = { language: 'zh-TW', tabs: false }
  if (!defaults && !crossPaste && !linkedBox) {
    await page.evaluate((pref) => {
      const key = 'goref-preferences'
      localStorage.setItem(key, JSON.stringify(pref))
      window.dispatchEvent(new StorageEvent('storage', { key, newValue: localStorage.getItem(key) }))
    }, singleBoard)
    await page.locator('.tabStrip').waitFor({ state: 'detached' })
  }
  if (replay) await page.locator('.node.audio').waitFor()
  else if (materials || demo || crossPaste)
    await page.waitForFunction(() => document.querySelector('.node.model img')?.naturalWidth === 1024)
  else if (studio)
    await page.waitForFunction(
      () =>
        [...document.querySelectorAll('.node.model img')].filter((i) => i.naturalWidth === 1024).length === 3,
      null,
      { timeout: 18000 },
    )
  else await page.waitForFunction(() => document.querySelector('.node.image img')?.naturalWidth > 0)
  await delay(350)
  async function checkClose(win) {
    const styles = await win
      .locator('.closeButton svg')
      .evaluateAll((nodes) =>
        nodes.map((n) => [
          getComputedStyle(n).width,
          getComputedStyle(n).height,
          getComputedStyle(n).strokeWidth,
          n.classList.contains('lucide-x'),
        ]),
      )
    assert.ok(styles.length)
    for (const values of styles) assert.deepEqual(values, ['16px', '16px', '2px', true])
  }
  async function prompt() {
    for (let i = 0; i < 40; i++) {
      await delay(120)
      const p = browser
        .contexts()
        .flatMap((c) => c.pages())
        .find((p) => p !== page && p.url().includes('tauri.localhost'))
      if (p && (await p.locator('.saveChanges').count())) {
        p.setDefaultTimeout(5000)
        await p.locator('#filename').filter({ hasText: /./ }).waitFor()
        assert.equal(await page.locator('.veil').count(), 0)
        return p
      }
    }
    throw Error('獨立儲存視窗未顯示')
  }
  if (linkedBox) {
    // Restoring a recent file normally bypasses onboarding.
    if (await page.locator('.toolSetup').isVisible()) await page.keyboard.press('Escape')
    await page.locator('.stage:not([inert]) .node.image').first().waitFor()
    await page.evaluate(() => {
      const key = 'goref-preferences'
      const value = JSON.stringify({ language: 'zh-TW', tabs: true, boxOpen: 'tab', autoUpdate: false })
      localStorage.setItem(key, value)
      window.dispatchEvent(new StorageEvent('storage', { key, newValue: value }))
    })
    const make = async (p, name) => {
      await p.keyboard.press('b')
      await p.mouse.click(257, 192)
      await p.locator('.folderFront input').fill(name)
      await p.keyboard.press('Enter')
      await p.locator('.node.box[aria-label="' + name + '"]').waitFor()
    }
    await make(page, 'North')
    // The fixture photos can overlap the Box, so target it directly.
    const folder = page.locator('.node.box[aria-label="North"]')
    await folder.evaluate((el) => el.dispatchEvent(new MouseEvent('dblclick', { bubbles: true })))
    const tab = page.locator('[data-box-tab]')
    await tab.waitFor()
    const r = await tab.boundingBox()
    await page.mouse.move(r.x + 25, r.y + 12)
    await page.mouse.down()
    await page.mouse.move(310, 238, { steps: 5 })
    await page.mouse.up()
    await tab.waitFor({ state: 'detached', timeout: 18000 })
    let child
    for (let i = 0; i < 80 && !child; i++) {
      for (const p of browser.contexts().flatMap((c) => c.pages())) {
        if (
          p !== page &&
          p.url().includes('tauri.localhost') &&
          (await p.locator('.caption').filter({ hasText: 'North' }).count())
        )
          child = p
      }
      if (!child) await delay(150)
    }
    assert.ok(child, 'The linked Box did not open in a WebView2 window')
    child.setDefaultTimeout(6000)
    await child.locator('.stage:not([inert]) .empty').waitFor()
    await make(child, 'Tide')
    await folder.locator('.folderFront span').filter({ hasText: '1' }).waitFor()
    await child.keyboard.press('Control+s')
    await page.locator('.projectTab b').waitFor({ state: 'detached', timeout: 12000 })
    await child.locator('.caption b').waitFor({ state: 'detached' })
    const file = await readFile(path.join(dir, '潮汐計畫.goref'))
    const n = Number(file.readBigUInt64LE(file.length - 8))
    const items = JSON.parse(JSON.parse(file.subarray(-n - 8, -8)).board).items
    const box = items.find((a) => a.name === 'North')
    assert.equal(items.find((a) => a.name === 'Tide').parent, box.id)
    assert.ok(items.some((a) => a.kind === 'image'))
    await child.keyboard.press('Control+Shift+m')
    await tab.waitFor()
    await page.locator('.node.box[aria-label="Tide"]').waitFor()
    assert.equal(await page.locator('.projectTab').count(), 2)
    console.log('PASS native Box tear-off, linked save of the complete project, and dock')
  } else if (crossPaste) {
    const { verifyWindowPaste } = await import('./windowPaste.mjs')
    await verifyWindowPaste(page, browser, doc)
  } else if (defaults) {
    const { checkDefaults } = await import('./defaults.mjs')
    await checkDefaults(page, dir, browser)
  } else if (process.argv.includes('--tabs')) {
    const { checkTabs } = await import('./tabs.mjs')
    await checkTabs(page, dir, browser)
  } else if (process.argv.includes('--ink')) {
    await page.keyboard.press('Control+n')
    await page.locator('.empty').waitFor()
    await verifyInk(page)
  } else if (process.argv.includes('--tools')) await verifyTools(page)
  else if (replay) await checkReplay(page, doc)
  else if (checkAudio) {
    await page.locator('.waveform .audioPeaks').waitFor()
    await page.waitForFunction(
      () => Math.abs(document.querySelector('.trackTile audio').currentTime - 2) < 0.06,
    )
    const total = await page
      .locator('.audioControls input')
      .first()
      .evaluate((el) => +el.max)
    assert.ok(Math.abs(total - 4) < 0.08)
    assert.equal(await page.locator('.caption b').count(), 0)
    await page.mouse.move(105, 115)
    await delay(220)
    await page.screenshot({ path: '../audioWave.png' })
    await page.keyboard.down('Alt')
    await page.locator('.cutSpan').waitFor()
    await page.screenshot({ path: '../audioTrim.png' })
    await page.keyboard.up('Alt')
    console.log('PASS sample reopened with live waveform, correct playback start and saved duration')
  } else if (audioTest) {
    await verifyAudio(page, dir, doc)
  } else if (software) {
    const session = await browser.newBrowserCDPSession()
    const { commandLine, gpu } = await session.send('SystemInfo.getInfo')
    assert.ok(commandLine.includes('--disable-gpu'))
    console.log(
      'PASS software mode at WebView2 startup',
      gpu.featureStatus?.gpu_compositing,
      gpu.featureStatus?.webgl2,
    )
  } else if (materials) {
    await verifyMaterials(page)
    const sources = () => page.locator('.node.model img').evaluateAll((nodes) => nodes.map((i) => i.src))
    const before = await sources()
    await page.keyboard.press('Control+,')
    let pref
    for (let i = 0; i < 50 && !pref; i++) {
      await delay(130)
      pref = browser
        .contexts()
        .flatMap((c) => c.pages())
        .find((p) => p !== page && p.url().includes('tauri.localhost'))
    }
    assert.ok(pref)
    pref.setDefaultTimeout(6000)
    const click = (s) => pref.getByText(s, { exact: true }).click()
    await click('3D 模型')
    const background = pref.getByRole('group', { name: '模型背景' })
    assert.equal(await background.getByTitle('透明').getAttribute('aria-pressed'), 'true')
    await background.getByTitle('深灰').click()
    const waitForColor = (color) =>
      page.waitForFunction(
        (rgb) =>
          [...document.querySelectorAll('.node.model .studioTile')].every(
            (el) => getComputedStyle(el).backgroundColor === rgb,
          ),
        color,
      )
    await waitForColor('rgb(37, 40, 46)')
    await background.getByTitle('自訂背景').click()
    await pref.getByLabel('HEX 色碼').fill('2A6080')
    await pref.keyboard.press('Enter')
    await waitForColor('rgb(42, 96, 128)')
    assert.deepEqual(await sources(), before)
    await pref.getByTitle('冷白', { exact: true }).click()
    await pref.getByTitle('環境光 淡紫', { exact: true }).click()
    await pref.getByLabel('環境光強度', { exact: true }).press('ArrowRight')
    await pref.getByLabel('模型陰影', { exact: true }).getByText('關閉').click()
    await click('4K')
    await pref.waitForTimeout(550)
    await pref.screenshot({ path: '../settings3D.png' })
    await page.waitForFunction((s) => document.querySelector('.node.model img').src !== s, before[0])
    const after = await sources()
    assert.equal(before[2], after[2])
    await pref.getByTitle('自訂主光顏色').click()
    await pref.getByLabel('HEX 色碼').waitFor()
    await pref.keyboard.press('Escape')
    await pref.locator('.pickerLayer').waitFor({ state: 'detached' })
    await pref.keyboard.press('Control+s')
    await page.locator('.caption b').waitFor({ state: 'detached' })
    await delay(300)
    const buf = await readFile(doc)
    const manifest = JSON.parse(buf.subarray(-8 - Number(buf.readBigUInt64LE(buf.length - 8)), -8))
    const settings = JSON.parse(manifest.board).canvas
    console.log('Saved 3D project', settings)
    assert.equal(settings.ambientColor, '#d5b4ff')
    assert.equal(settings.modelBackground, '#2a6080')
    assert.deepEqual(
      [settings.keyColor, settings.ambient, settings.shadows, settings.bakeWidth],
      ['#c5e2ff', 17, false, 4096],
    )
    await click('效能與播放')
    await pref.getByLabel('GPU 硬體加速', { exact: true }).getByText('關閉').click()
    await pref.getByText(/請完全關閉/).waitFor()
    assert.equal(await readFile(path.join(dir, 'studio.goref.board', 'graphics.txt'), 'utf8'), 'software')
    await pref.getByLabel('GPU 硬體加速', { exact: true }).getByText('自動').click()
    await click('高畫質')
    await page.waitForFunction(
      () =>
        [...document.querySelectorAll('.node.model img')].filter((a) => a.naturalWidth === 1600).length === 4,
      null,
      { timeout: 16000 },
    )
    await pref.screenshot({ path: '../performance.png' })
    await pref.getByTitle('還原此頁預設值').click()
    await page.waitForFunction(() => document.querySelector('.node.model img').naturalWidth === 1024)
    await pref.getByTitle('關閉設定').click()
    await page.bringToFront()
    await page.locator('.node.model').first().click()
    await page.keyboard.press('Control+Shift+b')
    await page.waitForFunction(
      () => document.querySelector('.node.image.selected img')?.naturalWidth === 4096,
      null,
      { timeout: 22000 },
    )
    assert.equal(
      await page
        .locator('.node.image.selected')
        .getAttribute('aria-label')
        .then((s) => s.includes('·')),
      false,
    )
    console.log(
      'PASS 3D prefs, independent Unlit, original resolution reset, persisted project settings, 4096px PNG and GPU startup preference',
    )
    assert.deepEqual(
      await page.locator('.node.image.selected img').evaluate((img) => {
        const ctx = document.createElement('canvas').getContext('2d')
        ctx.drawImage(img, 0, 0)
        return Array.from(ctx.getImageData(0, 0, 1, 1).data)
      }),
      [42, 96, 128, 255],
    )
    console.log('PASS custom model background on canvas, Unlit, saved project and baked PNG')
  } else if (demo) {
    const capture = async (n) => {
      await page.keyboard.press('Control+Shift+b')
      await page.waitForFunction(
        (n) =>
          [...document.querySelectorAll('.node.image img')].filter((a) => a.naturalWidth > 0).length === n,
        n,
      )
    }
    const movie = page.locator('.node.video')
    if (!review) {
      await page.locator('.node.model').click()
      await capture(1)
    }
    await movie.hover()
    await movie.locator('video').evaluate((video) => {
      video.currentTime = 4.75
    })
    await page.waitForFunction(() => {
      const v = document.querySelector('.node.video video')
      return !v.seeking && v.readyState >= 2 && Math.abs(v.currentTime - 4.75) < 0.05
    })
    if (!review) {
      await movie.click({ position: { x: 40, y: 40 } })
      await capture(2)
      await page.keyboard.press('Control+s')
      await page.locator('.caption b').waitFor({ state: 'detached' })
      const bytes = await readFile(doc)
      const meta = JSON.parse(bytes.subarray(-8 - Number(bytes.readBigUInt64LE(bytes.length - 8)), -8))
      assert.equal(Object.keys(meta.assets).length, 4)
      assert.ok(Object.values(meta.assets).every((a) => !a.path && a.offset >= 8))
      await writeFile('../Baking.goref', bytes)
    } else {
      await page.waitForFunction(() => document.querySelectorAll('.node.image img').length === 2)
      const widths = await page
        .locator('.node.image img')
        .evaluateAll((list) => list.map((i) => i.naturalWidth))
      assert.deepEqual(widths, [2048, 750])
      await page.mouse.move(53, 92)
      await delay(1200)
      await movie.hover({ position: { x: 90, y: 50 } })
      await delay(190)
      await page.screenshot({ path: '../bakingDemo.png' })
    }
    console.log(
      'PASS',
      review ? 'reopened PNGs, live video and cropped 3D frame' : 'baked and saved four embedded assets',
    )
  } else if (studio) {
    await page.mouse.move(45, 105)
    await page.screenshot({ path: '../studioSample.png' })
    const model = page.locator('.node.model').first()
    await model.click()
    await page.getByLabel('重設 3D 視角').click()
    await page.locator('.caption b').waitFor()
    await page.keyboard.press('Control+s')
    await page.locator('.caption b').waitFor({ state: 'detached' })
    const buffer = await readFile(doc)
    const index = JSON.parse(buffer.subarray(-8 - Number(buffer.readBigUInt64LE(buffer.length - 8)), -8))
    assert.equal(Object.keys(index.assets).length, 1)
    const items = JSON.parse(index.board).items
    assert.equal(items[0].pose, undefined)
    assert.equal(items[1].pose.zoom, 2.35)
    assert.equal(items[2].pose.pitch, 1.22)
    assert.equal(items[0].asset.id, items[2].asset.id)
    await page.keyboard.press('Control+Shift+b')
    await page.waitForFunction(
      () => document.querySelector('.node.image.selected img')?.naturalWidth === 2048,
    )
    await page.keyboard.press('Control+s')
    await page.locator('.caption b').waitFor({ state: 'detached' })
    const bakedFile = await readFile(doc)
    const bakedManifest = JSON.parse(
      bakedFile.subarray(-8 - Number(bakedFile.readBigUInt64LE(bakedFile.length - 8)), -8),
    )
    assert.equal(Object.keys(bakedManifest.assets).length, 2)
    const png = Object.values(bakedManifest.assets).find((a) => a.name.endsWith('.png'))
    assert.equal(bakedFile.subarray(png.offset + 1, png.offset + 4).toString(), 'PNG')
    assert.equal(JSON.parse(bakedManifest.board).items.filter((i) => i.kind === 'model').length, 3)
    console.log('PASS 2048px PNG saved as separate embedded file together with source models')
    console.log(
      'PASS desktop 3D project open, three independent views, reset and resave with single embedded asset',
    )
  } else if (fixture) {
    await page.getByText('實測 01.goref', { exact: true }).waitFor()
    assert.equal(await page.locator('.node.image').count(), 1)
    async function checkClip(fraction) {
      const media = page.locator('.node.video video')
      await page.locator('.node.video').hover()
      const input = page.locator('.seek .timeline:enabled')
      await input.waitFor()
      const track = await input.boundingBox()
      await page.mouse.click(track.x + track.width * fraction, track.y + track.height / 2)
      await delay(550)
      const time = await media.evaluate((v) => v.currentTime)
      assert.ok(Math.abs(time - 12 * fraction) < 0.35, 'embedded and linked clips are seekable, got ' + time)
    }
    await checkClip(0.4)
    const embedded = page.locator('.node.video')
    const waitPaused = async (t) => {
      await page.waitForFunction((position) => {
        const el = document.querySelector('.node.video video')
        return el?.paused && !el.seeking && Math.abs(el.currentTime - position) < 0.08
      }, t)
      assert.equal(await page.locator('.caption b').count(), 0)
    }
    const mediaElement = embedded.locator('video')
    const pausedAt = await mediaElement.evaluate(async (v) => {
      v.muted = true
      await v.play()
      await new Promise((resolve) => setTimeout(resolve, 420))
      v.pause()
      return v.currentTime
    })
    await page.reload()
    await waitPaused(pausedAt)
    console.log('PASS paused video reopened at', pausedAt, 'without editing the project')
    await embedded.click({ position: { x: 28, y: 36 } })
    const time = await embedded.locator('video').evaluate((v) => v.currentTime)
    await page.keyboard.press('Control+Shift+b')
    await page.waitForFunction(() => document.querySelector('.node.image.selected img')?.naturalWidth === 750)
    assert.equal(await embedded.locator('video').evaluate((v) => v.currentTime), time)
    await page.screenshot({ path: '../videoBake.png' })
    await page.keyboard.press('Control+z')
    await page.keyboard.press('0')
    assert.equal(await page.locator('.node.image').count(), 1)
    console.log('PASS desktop video frame to PNG, playhead retained and independent undo')
    if (process.argv.includes('--movie-crop')) {
      const r = await embedded.boundingBox()
      await page.keyboard.down('Alt')
      await page.mouse.move(r.x + 1, r.y + r.height / 2)
      await page.mouse.down()
      await page.mouse.move(r.x + r.width * 0.4, r.y + r.height / 2, { steps: 8 })
      await page.mouse.up()
      await page.keyboard.up('Alt')
      await page.locator('.node.video.cropped').waitFor()
      await page.keyboard.press('Control+d')
      await page.waitForFunction(
        () => document.querySelectorAll('.node.video video')[1]?.videoWidth > 0,
        null,
        { timeout: 18000 },
      )
      const [w, h, length] = await page
        .locator('.node.video video')
        .nth(1)
        .evaluate((el) => [el.videoWidth, el.videoHeight, el.duration])
      assert.ok(Math.abs(w - 450) < 5 && h === 500 && Math.abs(length - 12) < 0.2)
      assert.equal(await page.locator('.node.video.cropped').count(), 1)
      console.log('PASS real video crop, resulting pixels and duration', w, h, length)
      await page.keyboard.press('Control+z')
      await page.keyboard.press('Control+z')
      await page.locator('.node.video.cropped').waitFor({ state: 'detached' })
    }
    await page.keyboard.press('Control+,')
    let pref
    for (let i = 0; i < 32 && !pref; i++) {
      await delay(200)
      pref = browser
        .contexts()
        .flatMap((c) => c.pages())
        .find((p) => p !== page && p.url().includes('tauri.localhost'))
    }
    assert.ok(pref)
    pref.setDefaultTimeout(5500)
    for (const [label, mode] of [
      ['引用', 'reference'],
      ['複製', 'copy'],
    ]) {
      await pref.getByText(label, { exact: true }).click()
      await page.locator('.caption b').waitFor()
      await page.bringToFront()
      await page.keyboard.press('Control+s')

      await page.locator('.caption b').waitFor({ state: 'detached' })
      const data = await readFile(doc)
      const meta = JSON.parse(data.subarray(-8 - Number(data.readBigUInt64LE(data.length - 8)), -8))
      assert.equal(meta.mode, mode)
      for (const media of Object.values(meta.assets)) {
        assert.equal(!!media.path, mode === 'reference')
        if (media.path)
          assert.deepEqual(await readFile(media.path), await readFile('tests/media/' + media.name))
      }
      await checkClip(mode === 'reference' ? 0.78 : 0.22)
      if (mode === 'reference') {
        const position = await mediaElement.evaluate((el) => el.currentTime)
        await page.reload()
        await waitPaused(position)
        await page.waitForFunction(
          () =>
            document.querySelector('.node.image img')?.naturalWidth > 0 &&
            document.querySelector('.node.video video')?.videoWidth > 0,
        )
        await checkClip(0.35)
        console.log('PASS linked project reopened directly with both image and seekable video')
        const files = Object.values(meta.assets).map((m) => m.path)
        assert.ok(files.every((f) => path.dirname(f) === doc + '.media'))
        const before = await page
          .locator('.node')
          .evaluateAll((ns) => ns.map((n) => n.getBoundingClientRect().toJSON()))
        for (const f of files) await rename(f, f + '.temporarily-moved')
        await page.evaluate(() => window.dispatchEvent(new Event('focus')))
        await page.waitForFunction(() => document.querySelectorAll('.node .missingMedia').length === 2)
        assert.equal(await page.locator('.node .missingMedia button').count(), 2)
        assert.deepEqual(
          await page.locator('.node').evaluateAll((ns) => ns.map((n) => n.getBoundingClientRect().toJSON())),
          before,
        )
        await page.keyboard.press('Control+l')
        await page.locator('.entry .missingMedia').first().waitFor()
        await page.screenshot({ path: '../missingMedia.png' })
        await page.keyboard.press('Control+l')
        for (const f of files) await rename(f + '.temporarily-moved', f)
        await page.evaluate(() => window.dispatchEvent(new Event('focus')))
        await page.waitForFunction(() => document.querySelectorAll('.node .missingMedia').length === 0)
        assert.equal(await page.locator('.caption b').count(), 0)
        await checkClip(0.6)
      }
    }
    await pref.getByText('畫布與網格', { exact: true }).click()
    await pref.getByText('方格', { exact: true }).click()
    await page.waitForFunction(() =>
      document.querySelector('.board').style.backgroundImage.includes('linear-gradient'),
    )
    await pref.keyboard.press('Control+s')
    await page.locator('.caption b').waitFor({ state: 'detached' })
    const gridFile = await readFile(doc)
    const gridIndex = JSON.parse(
      gridFile.subarray(-8 - Number(gridFile.readBigUInt64LE(gridFile.length - 8)), -8),
    )
    assert.equal(JSON.parse(gridIndex.board).canvas.grid, 'lines')
    await pref.keyboard.press('Escape')
    await delay(400)
    await page.bringToFront()
    await page.keyboard.press('Control+a')
    await page.keyboard.press('Control+d')
    await page.locator('.caption b').waitFor()
    await page.keyboard.press('Control+n')
    const saveDialog = await prompt()
    assert.equal(await saveDialog.locator('#filename').textContent(), '實測 01.goref')
    await saveDialog.keyboard.press('Enter')
    await page.locator('.empty').waitFor()
    const saved = await readFile(doc)
    const manifest = JSON.parse(saved.subarray(-8 - Number(saved.readBigUInt64LE(saved.length - 8)), -8))
    assert.equal(JSON.parse(manifest.board).items.length, 4)
    assert.equal(JSON.parse(manifest.board).canvas.grid, 'lines')
    const recent = await page.evaluate(() => window.__TAURI_INTERNALS__.invoke('recent_projects'))
    assert.deepEqual(recent, [doc])
    const reopened = await page.evaluate(
      (path) => window.__TAURI_INTERNALS__.invoke('load_board', { path, recent: true }),
      doc,
    )
    assert.equal(JSON.parse(reopened.board).items.length, 4)
    assert.deepEqual(
      await page.evaluate(() => window.__TAURI_INTERNALS__.invoke('recent_projects', { clear: true })),
      [],
    )
    await assert.rejects(
      page.evaluate((path) => window.__TAURI_INTERNALS__.invoke('load_board', { path, recent: true }), doc),
    )
    console.log('PASS missing media and restored links, recent projects reopen and clear')
    console.log(
      'PASS Windows launch with project path, centered file title, pending marker, native save both directions, video seeking, default dialog action',
    )
  } else {
    assert.equal(await page.locator('.caption').innerText(), '潮汐計畫.goref')
    await page.evaluate(
      (pref) => localStorage.setItem('goref-preferences', JSON.stringify({ ...pref, blank: true })),
      singleBoard,
    )
    await page.reload()
    await page.locator('.empty').waitFor()
    await delay(350)
    assert.equal(await page.locator('.node').count(), 0)
    await page.evaluate(
      (pref) => localStorage.setItem('goref-preferences', JSON.stringify(pref)),
      singleBoard,
    )
    await page.reload()
    await page.waitForFunction(() => document.querySelector('.node.image img')?.naturalWidth > 0)
    await delay(220)
    console.log('PASS last-opened and blank startup preferences in an isolated desktop session')
    await page.screenshot({ path: '../desktop.png' })
    async function testPicker(theme) {
      const chip = page.locator('.node [data-swatch]').first()
      const bg = () => chip.evaluate((el) => el.style.backgroundColor)
      const before = await bg()
      await chip.dblclick()
      await page.getByLabel('HEX 色碼').fill('006A8C')
      await page.getByLabel('紅色', { exact: true }).fill('42')
      assert.equal(await bg(), 'rgb(42, 106, 140)')
      await page.locator('.pickerHead strong').click()
      await delay(180)
      await page.screenshot({ path: '../picker' + theme + '.png' })
      await page.keyboard.press('Escape')
      assert.equal(await bg(), before)
      await page.keyboard.press('Escape')
    }
    assert.deepEqual(
      await page.evaluate(() => [
        document.documentElement.dataset.theme,
        document.documentElement.style.getPropertyValue('--mint'),
      ]),
      ['light', '#005bba'],
    )
    await testPicker('Light')
    await page.keyboard.press('Control+a')
    await page.locator('.quick').waitFor()
    assert.ok((await page.locator('.quick').boundingBox()).height >= 36)
    await page.screenshot({ path: '../desktopQuick.png' })
    await page.keyboard.press('Escape')
    await page.locator('.node.image').first().dblclick()
    await page.waitForFunction(() => document.querySelector('.node.image').offsetWidth > 800)
    assert.equal(await page.locator('.veil').count(), 0)
    await page.keyboard.press('Escape')
    await page.keyboard.press('0')
    const vid = page.locator('.node.video')
    const vrect = await vid.boundingBox()
    const spot = { x: Math.floor(vrect.width * 0.2), y: Math.floor(vrect.height * 0.27) }
    const cursor = () => vid.evaluate((node) => getComputedStyle(node).cursor)
    assert.equal(await cursor(), 'default')
    await page.mouse.move(vrect.x + spot.x, vrect.y + spot.y)
    await page.mouse.down()
    await page.mouse.move(vrect.x + spot.x + 10, vrect.y + spot.y + 10, { steps: 6 })
    await page.locator('.moveItem').waitFor()
    assert.equal(await cursor(), 'move')
    await page.mouse.up()
    assert.equal(await cursor(), 'default')
    await delay(350)
    assert.ok(await vid.locator('video').evaluate((v) => v.paused))
    await page.keyboard.press('Control+z')
    await vid.dblclick({ position: spot })
    await delay(350)
    assert.ok((await vid.boundingBox()).width > vrect.width * 1.5)
    assert.ok(await vid.locator('video').evaluate((v) => v.paused))
    await page.keyboard.press('0')
    await page.keyboard.press('Escape')
    await vid.click({ position: spot })
    await delay(380)
    assert.ok(await vid.locator('video').evaluate((v) => v.paused))
    assert.equal(await page.locator('.node.video.selected').count(), 1)
    await vid.click({ position: spot })
    await page.waitForFunction(() => !document.querySelector('.node.video video').paused)
    await delay(140)
    const seconds = () => vid.locator('video').evaluate((v) => v.currentTime)
    const initial = await seconds()
    await page.keyboard.press('ArrowRight')
    await delay(90)
    assert.ok(Math.abs((await seconds()) - initial - 5) < 0.6)
    await page.keyboard.press('ArrowLeft')
    await delay(110)
    assert.ok(Math.abs((await seconds()) - initial) < 0.8)
    await page.locator('.sound input').fill('38')
    await page.locator('.mute').click()
    assert.deepEqual(await vid.locator('video').evaluate((v) => [v.muted, v.volume]), [true, 0.38])
    await page.locator('.mute').click()
    assert.deepEqual(await vid.locator('video').evaluate((v) => [v.muted, v.volume]), [false, 0.38])
    await delay(310)
    await vid.click({ position: spot })
    await page.waitForFunction(() => document.querySelector('.node.video video').paused)
    console.log('PASS idle cursor, move cursor, video drag, double-click fit, surface play/pause')
    await page.keyboard.press('Escape')
    await page.locator('.play').click()
    await page.waitForFunction(() => document.querySelector('.node.video video')?.currentTime > 0.3)
    const media = page.locator('.node.video video')
    const trace = async (label) =>
      console.log(
        label,
        await media.evaluate((v) => ({
          time: v.currentTime,
          paused: v.paused,
          duration: v.duration,
          seekable: v.seekable.length ? [v.seekable.start(0), v.seekable.end(0)] : [],
          src: v.currentSrc.slice(0, 40),
        })),
      )
    const jump = async (fraction) => {
      const bar = await page.locator('.seek .timeline').boundingBox()
      await page.mouse.click(bar.x + fraction * bar.width, bar.y + bar.height / 2)
    }
    await trace('sample start')
    await jump(0.65)
    await delay(700)
    await trace('sample seek')
    assert.ok(
      await media.evaluate((v) => v.currentTime > 7 && v.currentTime < 10),
      'playback must remain at requested frame after timeupdate',
    )
    await page.locator('.node.video').hover()
    await page.locator('.seek').hover()
    await delay(350)
    await page.screenshot({ path: '../desktopPlayer.png' })
    await page.locator('.play').click()
    await page.mouse.move(200, 50)
    await delay(920)
    assert.deepEqual(
      await page
        .locator('.startPlay,.seek')
        .evaluateAll((es) => es.map((el) => getComputedStyle(el).opacity)),
      ['0', '0'],
    )
    await vid.hover()
    await delay(240)
    assert.deepEqual(
      await page
        .locator('.startPlay,.seek')
        .evaluateAll((es) => es.map((el) => getComputedStyle(el).opacity)),
      ['1', '1'],
    )
    const track = page.locator('.seek .timeline')
    const box = await track.boundingBox()
    const btn = await page.locator('.seek .play').boundingBox()
    assert.ok(btn.x < box.x && Math.abs(btn.y - box.y) < 2)
    assert.equal(await page.locator('.seek .play').getAttribute('aria-label'), '播放影片')
    assert.equal(await page.locator('.startPlay').count(), 1)
    await page.mouse.move(box.x + box.width * 0.74, box.y + box.height / 2)
    await page.mouse.down()
    await page.mouse.move(box.x + box.width * 0.25, box.y + box.height / 2, { steps: 14 })
    await delay(450)
    await page.mouse.up()
    await delay(700)
    await trace('paused after drag')
    assert.ok(await media.evaluate((v) => v.paused && v.currentTime > 2.65 && v.currentTime < 3.35))
    await page.locator('.play').click()
    await page.waitForFunction(() => {
      const v = document.querySelector('.node.video video')
      return !v.paused && v.currentTime > 3.35
    })
    assert.equal(await page.locator('.startPlay').count(), 0)
    await page.locator('.node.video').hover()
    await page.locator('.play').click()
    const snapshot = () =>
      page
        .locator('.node,.bottom,.board')
        .evaluateAll((nodes) => nodes.map((n) => n.getBoundingClientRect().toJSON()))
    const before = await snapshot()
    assert.equal((await page.locator('header').boundingBox()).height, 28)
    assert.equal((await page.locator('.rail').boundingBox()).width, 39)
    await page.keyboard.press('Control+a')
    await page.locator('.libButton').click()
    await page.locator('.library').waitFor()
    assert.equal(await page.locator('.libButton').getAttribute('aria-pressed'), 'true')
    assert.ok((await page.locator('button.choice').count()) > 0)
    assert.deepEqual(await snapshot(), before)
    const library = await page.locator('.library').boundingBox()
    assert.ok(library.width === 262 && library.height < 530)
    assert.equal((await page.locator('.entry').first().boundingBox()).height, 40)
    assert.equal(await page.locator('.entry.picked').count(), 7)
    assert.equal(
      await page
        .locator('.entry.picked')
        .first()
        .evaluate((el) => getComputedStyle(el).borderRadius),
      '5px',
    )
    await page.mouse.move(620, 480)
    await delay(200)
    await checkClose(page)
    assert.equal(await page.locator('.closeButton').count(), 2)
    await page.screenshot({ path: '../desktopLibrary.png' })
    await page.keyboard.press('Control+g')
    await page.locator('.fold').hover()
    await delay(220)
    await page.screenshot({ path: '../desktopGroup.png' })
    await page.keyboard.press('Control+z')
    await page.keyboard.press('Escape')
    await page.locator('.library').waitFor({ state: 'detached' })
    assert.deepEqual(await snapshot(), before)
    console.log('PASS paused drag, resume, persistent left button and overlay geometry')
    await page.locator('.libButton').click()
    const dragRows = page.locator('.entry')
    const sourceBox = await dragRows.nth(4).boundingBox(),
      toBox = await dragRows.nth(1).boundingBox()
    const sourceId = await dragRows.nth(4).getAttribute('data-row')
    await page.mouse.move(sourceBox.x + 42, sourceBox.y + 16)
    await page.mouse.down()
    await page.mouse.move(toBox.x + 88, toBox.y + 5, { steps: 10 })
    await page.locator('.layerLine').waitFor()
    await page.screenshot({ path: '../desktopDrag.png' })
    await page.mouse.up()
    assert.equal(await dragRows.nth(1).getAttribute('data-row'), sourceId)
    assert.equal(await page.locator('.node').nth(5).getAttribute('data-item'), sourceId)
    await page.keyboard.press('Control+z')
    await dragRows.nth(1).click()
    await dragRows.nth(2).click({ modifiers: ['Control'] })
    await page.keyboard.press('Control+g')
    await page.locator('.folderRow').dblclick()
    const focused = await page.locator('.frame').boundingBox()
    assert.ok(focused.x + focused.width < library.x)
    await page.mouse.move(63, 140)
    await delay(230)
    await page.screenshot({ path: '../desktopFitGroup.png' })
    await page.keyboard.press('Control+z')
    await page.locator('.libButton').click()
    console.log('PASS desktop drag indicator, layer order and fit around panel')
    await page.keyboard.press('Control+n')
    await page.locator('.empty').waitFor()
    await page.evaluate(() => {
      const input = document.createElement('input')
      input.type = 'file'
      input.hidden = true
      input.id = 'testFile'
      document.body.append(input)
    })
    const cdp = await page.context().newCDPSession(page)
    const { root } = await cdp.send('DOM.getDocument')
    const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector: '#testFile' })
    await cdp.send('DOM.setFileInputFiles', { nodeId, files: [path.resolve('tests/media/coat.webp')] })
    await page.evaluate(() => {
      const dataTransfer = new DataTransfer()
      dataTransfer.items.add(document.getElementById('testFile').files[0])
      document.querySelector('.board').dispatchEvent(
        new DragEvent('drop', {
          bubbles: true,
          cancelable: true,
          dataTransfer,
          clientX: 520,
          clientY: 340,
        }),
      )
      document.getElementById('testFile').remove()
    })
    await page.locator('.node.image').waitFor()
    assert.equal(await page.locator('.node.image').getAttribute('aria-label'), 'coat.webp')
    await page.evaluate(() => {
      const dataTransfer = new DataTransfer()
      dataTransfer.setData('text/uri-list', 'https://example.org/')
      document.querySelector('.board').dispatchEvent(
        new DragEvent('drop', {
          bubbles: true,
          cancelable: true,
          dataTransfer,
          clientX: 890,
          clientY: 230,
        }),
      )
    })
    await page.locator('.bookmark').waitFor()
    assert.equal(await page.locator('.drop,.veil').count(), 0)
    const dropUrl = async (url) =>
      page.evaluate((src) => {
        const dataTransfer = new DataTransfer()
        dataTransfer.setData('text/uri-list', src)
        document.querySelector('.board').dispatchEvent(
          new DragEvent('drop', {
            bubbles: true,
            cancelable: true,
            dataTransfer,
            clientX: 500,
            clientY: 380,
          }),
        )
      }, url)
    if (process.argv.includes('--pin')) {
      await dropUrl(process.argv[process.argv.indexOf('--pin') + 1])
      const pin = page.locator('.node.image.selected img')
      await pin.waitFor({ timeout: 52000 })
      const info = await pin.evaluate((img) => [
        img.naturalWidth,
        img.naturalHeight,
        new URL(img.src).hostname,
      ])
      assert.ok(info[0] > 0 && info[1] > 0 && info[2] === 'gorefmedia.localhost', JSON.stringify(info))
      console.log('PASS public Pin downloaded to GoRef native media', info)
      await page.keyboard.press('Control+z')
      await pin.waitFor({ state: 'detached' })
    }
    await page.route('https://media.test/show', (r) =>
      r.fulfill({
        status: 200,
        headers: { 'Access-Control-Allow-Origin': '*' },
        contentType: 'text/html',
        body: '<iframe src="https://player.vimeo.com/video/1234567"></iframe>',
      }),
    )
    await page.route('https://player.vimeo.com/video/**', (r) =>
      r.fulfill({ status: 200, contentType: 'text/html', body: '<div>Fixture player</div>' }),
    )
    await dropUrl('https://media.test/show')
    await page.locator('.node.selected .externalPlayer').hover()
    await page.locator('.node.selected .externalPlayer .startPlay').click()
    await page.frameLocator('.externalPlayer iframe').getByText('Fixture player').waitFor()
    await page.locator('.externalPlayer .exitPlayer').click()
    await page.keyboard.press('Control+z')
    await page.locator('.externalPlayer').waitFor({ state: 'detached' })
    console.log(
      'PASS WebView2 embedded player detection and interactive iframe via intercepted media fixture',
    )
    const clip64 = (await readFile('tests/media/surf.mp4')).toString('base64')
    let loads = 0
    await page.route('https://player.bilibili.com/**', (route) => {
      loads++
      return route.fulfill({
        contentType: 'text/html',
        body:
          '<body style="margin:0"><video muted loop autoplay playsinline style="width:100%;height:100%" src="data:video/mp4;base64,' +
          clip64 +
          '"></video><button style="position:absolute;left:8px;bottom:8px" onclick="this.textContent=123">Test controls</button>',
      })
    })
    await dropUrl('https://www.bilibili.com/video/BV1a12345678')
    const service = page.locator('.node.selected .externalPlayer')
    await service.hover()
    await service.locator('.startPlay').click()
    const controls = page.frameLocator('.externalPlayer iframe').locator('button')
    await controls.waitFor()
    const embeddedClip = page.frameLocator('.externalPlayer iframe').locator('video')
    await embeddedClip.evaluate((el) => el.play())
    const startTime = await embeddedClip.evaluate((el) => el.currentTime)
    assert.equal(await service.locator('iframe').evaluate((el) => getComputedStyle(el).pointerEvents), 'none')
    const checkViewport = async () => {
      const frame = service.locator('iframe')
      assert.deepEqual(await frame.evaluate((f) => [f.clientWidth, f.clientHeight]), [960, 540])
      const box = await service.boundingBox()
      const picture = await frame.boundingBox()
      for (const edge of ['x', 'y', 'width', 'height'])
        assert.ok(Math.abs(box[edge] - picture[edge]) < 1, edge)
    }
    const original = await service.boundingBox()
    await checkViewport()
    await page.mouse.move(original.x + 44, original.y + 60)
    await page.mouse.down()
    await page.mouse.move(original.x + 82, original.y + 90, { steps: 6 })
    await page.mouse.up()
    const moved = await service.boundingBox()
    assert.ok(Math.abs(moved.x - original.x - 38) < 1 && Math.abs(moved.y - original.y - 30) < 1)
    await page.mouse.wheel(0, -100)
    await page.waitForFunction(
      (w) => document.querySelector('.externalPlayer').getBoundingClientRect().width > w,
      moved.width,
    )
    const zoomed = await service.boundingBox()
    const grip = await page.locator('.c3').boundingBox()
    await page.mouse.move(grip.x + 4, grip.y + 4)
    await page.mouse.down()
    await page.mouse.move(grip.x + 50, grip.y + 30, { steps: 5 })
    await page.mouse.up()
    assert.ok((await service.boundingBox()).width > zoomed.width + 30)
    await checkViewport()
    await service.hover()
    await service.locator('.playerInput').click()
    assert.equal(await service.locator('iframe').evaluate((el) => getComputedStyle(el).pointerEvents), 'auto')
    // Click the visible point on the scaled child frame, using real screen coordinates.
    const frameRect = await service.locator('iframe').boundingBox()
    const target = await controls.evaluate((el) => {
      const r = el.getBoundingClientRect()
      return [(r.x + r.width / 2) / window.innerWidth, (r.y + r.height / 2) / window.innerHeight]
    })
    await page.mouse.click(
      frameRect.x + target[0] * frameRect.width,
      frameRect.y + target[1] * frameRect.height,
    )
    assert.equal(await controls.innerText(), '123')
    await page.mouse.move(10, 60)
    await service.locator('.playerInput[aria-pressed=false]').waitFor({ state: 'attached' })
    assert.equal(await controls.innerText(), '123')
    const finalTime = await embeddedClip.evaluate((el) => (el.paused ? -1 : el.currentTime))
    assert.ok(finalTime > startTime, [startTime, finalTime].join(' -> '))
    assert.equal(loads, 1)
    console.log('PASS uninterrupted iframe video', startTime, finalTime)
    await page.waitForFunction(
      () => getComputedStyle(document.querySelector('.externalPlayer .exitPlayer')).opacity === '0',
    )
    await service.hover()
    await service.locator('.exitPlayer').click()
    console.log('PASS WebView2 Bilibili fixture kept one iframe for drag, zoom, resize and player input')
    console.log('PASS WebView2 file path bridge and URL drop')
    await page.keyboard.press('Control+n')
    const firstDiscard = await prompt()
    await firstDiscard.getByText('不儲存', { exact: true }).click()
    await page.locator('.empty').waitFor()
    await page.keyboard.press('b')
    await page.mouse.move(660, 425)
    await page.locator('.boxPreview').waitFor()
    await page.mouse.click(660, 425)
    await page.locator('.folderFront input').fill('風景參考')
    await page.keyboard.press('Enter')
    await page.getByLabel('Box 湖藍').click()
    await page.keyboard.press('r')
    await page.getByLabel('虛線', { exact: true }).click()
    await page.mouse.move(260, 355)
    await page.mouse.down()
    await page.mouse.move(488, 490, { steps: 12 })
    await page.mouse.up()
    await page.locator('.shapeHandle').first().waitFor()
    await page.keyboard.press('a')
    await page.mouse.move(850, 459)
    await page.mouse.down()
    await page.mouse.move(1075, 372, { steps: 10 })
    await page.mouse.up()
    await page.getByLabel('實線', { exact: true }).click()
    await page.mouse.move(759, 670)
    await delay(240)
    await page.screenshot({ path: '../desktopShapes.png' })
    await page.locator('.libButton').click()
    await page.locator('.typeThumb[data-type="arrow"]').waitFor()
    const movedQuick = await page.locator('.quick').boundingBox()
    assert.ok(movedQuick.x + movedQuick.width < (await page.locator('.library').boundingBox()).x)
    await page.screenshot({ path: '../desktopThumbs.png' })
    await page.locator('.libButton').click()
    await page.locator('[data-box-label]').click()
    await delay(140)
    await page.screenshot({ path: '../desktopBox.png' })
    await page.locator('.node.box').dblclick()
    await page.locator('.boxTrail').waitFor()
    await page.keyboard.press('t')
    const fonts = page.getByLabel('字體', { exact: true })
    await fonts.click()
    await page.waitForFunction(() => document.querySelectorAll('.fontList button').length > 10)
    const fontList = page.locator('.fontList')
    await fontList.hover()
    await page.screenshot({ path: '../fontList.png' })
    await page.mouse.wheel(0, 450)
    await page.waitForFunction(() => document.querySelector('.fontList').scrollTop > 0)
    await page.getByLabel('搜尋字體或語系').fill('英文')
    await page.locator('[data-font="Georgia"]').waitFor()
    assert.match(
      await page.locator('[data-font="Georgia"] span').evaluate((el) => getComputedStyle(el).fontFamily),
      /Georgia/,
    )
    await page.keyboard.press('Escape')
    await fontList.waitFor({ state: 'detached' })
    console.log('PASS Windows DirectWrite script filter, family preview, mouse scroll and Escape')
    await page.getByLabel('文字大小', { exact: true }).fill('36')
    await page.keyboard.press('Enter')
    await page.mouse.click(525, 400)
    await page.keyboard.insertText('GoRef  畫布筆記')
    await delay(160)
    await page.screenshot({ path: '../desktopText.png' })
    await page.keyboard.press('Escape')
    await page.keyboard.press('Control+n')
    const blank = await prompt()
    await blank.getByText('不儲存', { exact: true }).click()
    await page.locator('.boxTrail').waitFor({ state: 'detached' })
    await page.locator('.empty').waitFor()
    await page.keyboard.press('t')
    await page.mouse.click(340, 320)
    await page.keyboard.type('GoRef')
    await page.keyboard.insertText(' 原生輸入')
    await page.keyboard.press('Enter')
    assert.equal(await page.locator('.node.text').textContent(), 'GoRef 原生輸入')
    await page.keyboard.press('Control+z')
    await page.locator('.empty').waitFor()
    const testMedia = await Promise.all(
      ['coat.webp', 'surf.mp4'].map(async (name) => [
        name,
        (await readFile('tests/media/' + name)).toString('base64'),
      ]),
    )
    await page.evaluate((files) => {
      const dt = new DataTransfer()
      for (const [name, b64] of files)
        dt.items.add(
          new File([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], name, {
            type: name.endsWith('mp4') ? 'video/mp4' : 'image/webp',
          }),
        )
      window.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt }))
    }, testMedia)
    await page.waitForFunction(() => document.querySelector('.node.image img')?.naturalWidth > 0)
    await page.locator('.node.image').click()
    await page.getByLabel('從圖片擷取色票').click()
    await page.locator('.node.palette').waitFor()
    await page.locator('.node.video').hover()
    await page.locator('.startPlay').click()
    await page.waitForFunction(() => document.querySelector('.node.video video')?.currentTime > 0)
    const slider = await page.locator('.seek .timeline').boundingBox()
    await page.mouse.click(slider.x + slider.width * 0.7, slider.y + slider.height / 2)
    await page.waitForFunction(() => document.querySelector('.node.video video')?.currentTime > 7)
    await page.locator('.play').click()
    await delay(600)
    assert.ok(await media.evaluate((v) => v.paused && v.currentTime > 7))
    await page.locator('.node.video').click({ position: { x: 12, y: 12 } })
    await page.keyboard.press('Control+d')
    await page.locator('.node.video video').nth(1).waitFor()
    await page.locator('.node.video video').evaluateAll((els) =>
      els.forEach((v) => {
        v.pause()
        v.muted = true
      }),
    )
    await page.locator('[title="設定  Ctrl ,"]').click()
    let prefs
    for (let i = 0; i < 30 && !prefs; i++) {
      await delay(200)
      prefs = browser
        .contexts()
        .flatMap((c) => c.pages())
        .find((p) => p !== page && p.url().includes('tauri.localhost'))
    }
    console.log(browser.contexts().flatMap((c) => c.pages().map((p) => p.url())))
    assert.ok(prefs)
    prefs.setDefaultTimeout(5000)
    const [left, top] = await prefs.evaluate(() => [screenX * devicePixelRatio, screenY * devicePixelRatio])
    assert.ok(
      Math.abs(left - 90) < 12 && Math.abs(top - 70) < 12,
      'restored settings position ' + [left, top],
    )
    await prefs.locator('.settingsPage nav button').nth(6).click()
    await prefs.getByRole('switch', { name: '跟隨系統啟動' }).waitFor()
    await prefs.locator('.aboutProduct small').waitFor()
    const autoUpdate = prefs.getByRole('switch', { name: '自動檢查更新' })
    assert.equal(await autoUpdate.getAttribute('aria-checked'), 'true')
    assert.equal(await prefs.getByRole('switch').last().isEnabled(), true)
    await prefs.mouse.move(240, 12)
    await prefs.waitForTimeout(180)
    await prefs.screenshot({ path: '../settingsAbout.png' })
    await prefs.locator('.aboutLegal button').first().click()
    assert.match(await prefs.locator('.legalCopy').innerText(), /GNU GENERAL PUBLIC LICENSE/)
    await prefs.locator('.aboutLegal button').last().click()
    await prefs.waitForFunction(() =>
      document.querySelector('.legalCopy')?.innerText.includes('Third-party notices'),
    )
    console.log('PASS About, version, startup status, GPL-3.0 and third-party notices')
    await prefs.getByText('外觀主題', { exact: true }).click()
    await prefs.locator('.language button').waitFor()
    await prefs.getByText('效能與播放', { exact: true }).click()
    const autoLoop = prefs.getByRole('group', { name: '影片自動循環播放' })
    await autoLoop.getByText('開啟').click()
    await page.waitForFunction(() =>
      [...document.querySelectorAll('.node.video video')].every((v) => v.loop && !v.paused),
    )
    await media.first().evaluate(async (v) => {
      v.currentTime = v.duration - 0.25
      v.muted = true
      await v.play()
    })
    await page.waitForFunction(() => {
      const v = document.querySelector('.node.video video')
      return !v.paused && v.currentTime > 0 && v.currentTime < 2
    })
    await autoLoop.getByText('關閉').click()
    await page.waitForFunction(() =>
      [...document.querySelectorAll('.node.video video')].every((v) => !v.loop && v.paused),
    )
    console.log('PASS WebView2 actual end-to-start loop')
    await prefs.getByText('專案與儲存', { exact: true }).click()
    await prefs.getByText('引用', { exact: true }).click()
    await prefs.locator('button[aria-pressed="true"]').filter({ hasText: '引用' }).waitFor()
    await prefs.locator('.prefsHeader').waitFor()
    await delay(200)
    assert.equal(await prefs.locator('.docRow, .preferencesBody footer').count(), 0)
    await checkClose(prefs)
    await prefs.getByTitle('最小化', { exact: true }).click()
    await delay(300)
    const minimized = () =>
      page.evaluate(() =>
        window.__TAURI_INTERNALS__.invoke('plugin:window|is_minimized', { label: 'settings' }),
      )
    assert.equal(await minimized(), true)
    await page.locator('[title="設定  Ctrl ,"]').click()
    await delay(300)
    assert.equal(await minimized(), false)
    const sf = prefs.getByLabel('預設間距', { exact: true })
    const pos = await sf.boundingBox()
    await prefs.mouse.move(pos.x + 6, pos.y + 12)
    await prefs.mouse.down()
    await prefs.mouse.move(pos.x + 21, pos.y + 12, { steps: 5 })
    await prefs.mouse.up()
    await delay(200)
    assert.equal(await sf.inputValue(), '21')
    await sf.click()
    await sf.press('ArrowDown')
    await sf.press('Enter')
    await delay(200)
    assert.equal(await sf.inputValue(), '20')
    await prefs.mouse.move(100, 85)
    await prefs.screenshot({ path: '../settingsProject.png' })
    await prefs.getByText('畫布與網格', { exact: true }).click()
    await prefs.getByText('隱藏', { exact: true }).click()
    await page.waitForFunction(() => document.querySelector('.board').style.backgroundImage === 'none')
    await delay(300)
    assert.ok(await prefs.locator('.settingsPage').evaluate((el) => el.scrollHeight <= el.clientHeight))
    await prefs.getByText('十字', { exact: true }).click()
    await page.waitForFunction(() => document.querySelector('.board').style.backgroundImage.includes('svg'))
    await prefs.getByLabel('網格間距', { exact: true }).press('ArrowRight')
    await delay(250)
    assert.equal(await prefs.getByLabel('網格間距', { exact: true }).inputValue(), '25')
    await prefs.locator('.prefsTitle').click()
    await prefs.screenshot({ path: '../settings.png' })
    const settingsSize = await prefs.evaluate(() => innerWidth)
    await prefs.locator('[title="最大化視窗"]').click()
    await prefs.waitForFunction((w) => innerWidth > w, settingsSize)
    await prefs.locator('[title="還原視窗"]').click()
    await prefs.waitForFunction((w) => innerWidth === w, settingsSize)
    await prefs.getByText('外觀主題', { exact: true }).click()
    await prefs.getByTitle('黑白').click()
    for (const [label, color] of [
      ['淺色', '#000000'],
      ['深色', '#ffffff'],
      ['淺色', '#000000'],
    ]) {
      await prefs.getByText(label, { exact: true }).click()
      await page.waitForFunction(
        (c) => document.documentElement.style.getPropertyValue('--mint') === c,
        color,
      )
    }
    await prefs.screenshot({ path: '../settingsMono.png' })
    await prefs.getByTitle('湖水藍').click()
    await prefs.getByText('淺色', { exact: true }).click()
    await page.waitForFunction(
      () =>
        document.documentElement.dataset.theme === 'light' &&
        document.documentElement.style.getPropertyValue('--mint') === '#005bba',
    )
    await delay(250)
    await prefs.screenshot({ path: '../settingsLight.png' })
    assert.ok(await prefs.locator('.preferencesBody').evaluate((el) => el.clientHeight >= el.scrollHeight))
    const hideBar = prefs.getByRole('switch', { name: '自動隱藏頂部列' })
    assert.equal(await hideBar.getAttribute('aria-checked'), 'false')
    await hideBar.click()
    await page.waitForFunction(() => document.querySelector('header').ariaHidden === 'true')
    assert.equal((await page.locator('.board').boundingBox()).y, 0)
    await page.locator('header').waitFor({ state: 'hidden' })
    await page.mouse.move(800, 50)
    await page.mouse.move(800, 19)
    await page.waitForFunction(
      () =>
        document.querySelector('header').getBoundingClientRect().top === 0 &&
        !document.querySelector('header').ariaHidden,
    )
    await page.mouse.move(800, 31)
    await delay(350)
    assert.equal((await page.locator('header').boundingBox()).y, 0)
    assert.equal((await page.locator('.board').boundingBox()).y, 0)
    await page.mouse.move(800, 76)
    await page.locator('header').waitFor({ state: 'hidden' })
    await hideBar.click()
    await page.waitForFunction(() => document.querySelector('.board').getBoundingClientRect().top === 28)
    console.log('PASS native auto-hide switch, wider edge, stable hover buffer and canvas')
    await prefs.getByText('深色', { exact: true }).click()
    await page.waitForFunction(() => document.documentElement.dataset.theme === 'dark')
    await testPicker('Dark')
    await prefs.getByText('淺色', { exact: true }).click()
    await prefs.getByText('操作偏好', { exact: true }).click()
    const stabilizer = prefs.getByLabel('筆跡穩定化數值', { exact: true })
    await stabilizer.fill('62')
    await stabilizer.press('Enter')
    await page.waitForFunction(
      () => JSON.parse(localStorage.getItem('goref-preferences') || '{}').stabilization === 62,
    )
    assert.equal(await prefs.getByLabel('筆跡穩定化', { exact: true }).inputValue(), '62')
    console.log('PASS native settings apply stroke stabilization to main window')
    assert.equal(await prefs.getByText('上次開啟', { exact: true }).getAttribute('aria-pressed'), 'true')
    assert.equal(await prefs.getByText('範例畫布', { exact: true }).count(), 0)
    await prefs.getByLabel('素材庫單擊定位').waitFor()
    await prefs.screenshot({ path: '../settingsActions.png' })
    await prefs.getByText('僅選取', { exact: true }).click()
    await prefs.getByText('僅選取', { exact: true }).locator('xpath=self::*[@aria-pressed="true"]').waitFor()
    await prefs.getByText('專案與儲存', { exact: true }).click()
    await prefs.getByText('複製', { exact: true }).click()
    await prefs.keyboard.press('Escape')
    await delay(300)
    assert.deepEqual(JSON.parse(await readFile(path.join(dir, 'settings-position.json'), 'utf8')), [90, 70])
    await page.bringToFront()
    await page.keyboard.press('Escape')
    await page.locator('[title="置頂視窗"]').click()
    await page.waitForSelector('[title="置頂視窗"].active')
    await page.locator('[title="置頂視窗"][aria-pressed="true"]').waitFor()
    await page.locator('[title="置頂視窗"]').click()
    await page.locator('[title="關閉視窗"]').click()
    const cancel = await prompt()
    await checkClose(cancel)
    await cancel.screenshot({ path: '../saveChanges.png' })
    await cancel.keyboard.press('Escape')
    await delay(500)
    assert.ok(cancel.isClosed())
    assert.ok(await page.locator('.node.palette').count())
    await page.keyboard.press('Control+a')
    const windowState = async () =>
      page.evaluate(() => [
        document.querySelector('.caption').textContent,
        document.querySelector('.quick')?.textContent,
        [...document.querySelectorAll('.node')].map((el) => el.getBoundingClientRect().toJSON()),
      ])
    const firstWindow = await windowState()
    assert.ok(firstWindow[0].includes('*'))
    await page.keyboard.press('Control+Shift+n')
    let secondWindow
    for (let i = 0; i < 45 && !secondWindow; i++) {
      await delay(140)
      secondWindow = browser
        .contexts()
        .flatMap((c) => c.pages())
        .find((p) => p !== page && p.url().includes('tauri.localhost'))
    }
    assert.ok(secondWindow, 'Expected a separate blank project window')
    try {
      secondWindow.setDefaultTimeout(4800)
      await secondWindow.locator('.empty').waitFor()
      await delay(500)
      assert.equal(await secondWindow.locator('.node').count(), 0)
      assert.equal(await secondWindow.locator('.caption b').count(), 0)
      assert.equal(
        await secondWindow.evaluate(() => JSON.parse(localStorage.getItem('goref-preferences')).blank),
        false,
      )
      assert.deepEqual(await windowState(), firstWindow)
    } finally {
      await secondWindow
        .locator('[title="關閉視窗"]')
        .click({ timeout: 1800 })
        .catch(() => {})
    }
    await delay(400)
    assert.ok(secondWindow.isClosed())
    assert.deepEqual(await windowState(), firstWindow)
    await page.bringToFront()
    console.log(
      'PASS Ctrl+Shift+N opens a blank project, original dirty state, canvas, selection and startup preference preserved',
    )
    await page.keyboard.press('Control+n')
    const close = await prompt()
    // Exercise the Tauri CloseRequested path used by Alt+F4 and the system close button.
    await close
      .evaluate(() => window.__TAURI_INTERNALS__.invoke('plugin:window|close', { label: 'save-changes' }))
      .catch((e) => {
        if (!close.isClosed()) throw e
      })
    await delay(400)
    assert.ok(close.isClosed())
    assert.ok(await page.locator('.node.palette').count())
    await page.keyboard.press('Control+n')
    const discard = await prompt()
    await discard.getByText('不儲存', { exact: true }).click()
    await page.locator('.empty').waitFor()
    await checkFeatures(page, path.resolve('..'), true)
    console.log(
      'PASS independent settings window, click-to-type, Fit Selected, packaged WebView, rendered images, video playback, native IPC media import, range seeking, pin, unsaved dialog',
    )
  }
} finally {
  if (page) await page.screenshot({ path: '../desktopLast.png' }).catch(() => {})
  await browser?.close().catch(() => {})
  if (app.exitCode === null) app.kill()
  if (replay) await unlink(doc)
}
