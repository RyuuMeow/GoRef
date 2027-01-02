import { verifyInk } from './ink.mjs'
import { verifyAudio } from './audio.mjs'
import { materialBoard, verifyMaterials } from './materials.mjs'
import { checkFeatures } from './features.mjs'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { readFile, mkdtemp } from 'node:fs/promises'

import path from 'node:path'
const dir = await mkdtemp(path.resolve('../goref-e2e-'))
const browser = await chromium.launch({
  ...(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : { channel: 'msedge' }),
  headless: true,
  args: ['--enable-unsafe-swiftshader'],
})
const page = await browser.newPage({ viewport: { width: 1320, height: 850 }, acceptDownloads: true })
const issues = []
page.on('pageerror', (e) => {
  issues.push(e.message)
  console.error(e)
})
page.on('console', (e) => {
  if (e.type() === 'error') console.error(e.text())
})
page.setDefaultTimeout(5000)
const key = (s) => page.keyboard.press(s),
  find = (s) => page.locator(s),
  click = (s) => find(s).first().click(),
  label = (s) => page.getByLabel(s, { exact: true }).first(),
  shot = (name) => page.screenshot({ path: path.join(dir, name + '.png') })
const move = async (x, y, X, Y) => {
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(X, Y, { steps: 12 })
  await page.mouse.up()
  await page.waitForTimeout(70)
}
async function run() {
  console.log('Screenshots', dir)
  await page.route('**/*', async (route) => {
    const u = new URL(route.request().url())
    if (u.hostname !== 'localhost') return route.abort()
    const file = u.pathname.startsWith('/sample/')
      ? 'tests/media/' + path.basename(u.pathname)
      : 'dist' + (u.pathname === '/' ? '/index.html' : u.pathname)
    const range = route.request().headers().range
    if (range && file.endsWith('.mp4')) {
      const buf = await readFile(file)
      const [s, e] = range.slice(6).split('-')
      const end = e ? Number(e) : buf.length - 1
      return route.fulfill({
        status: 206,
        contentType: 'video/mp4',
        headers: { 'Accept-Ranges': 'bytes', 'Content-Range': 'bytes ' + s + '-' + end + '/' + buf.length },
        body: buf.subarray(+s, end + 1),
      })
    }
    return route.fulfill({ path: file })
  })
  const { testProject } = await import('./board.mjs')
  const buffer = await testProject()
  const openFixture = async () =>
    find('input[type=file]')
      .last()
      .setInputFiles([{ name: '潮汐計畫.goref', mimeType: 'application/octet-stream', buffer }])
  const defaults = process.argv.includes('--defaults')
  if (!defaults) {
    // The single-board scenarios start in Traditional Chinese with raw pen input.
    await page.addInitScript(() => {
      if (window === window.top && !localStorage.getItem('goref-preferences'))
        localStorage.setItem(
          'goref-preferences',
          JSON.stringify({
            tabs: false,
            language: 'zh-TW',
            stabilization: 0,
            boxOpen: 'page',
            continuousTools: false,
            panWhenLocked: false, // The edit-lock scenario checks that the viewport stays still.
          }),
        )
    })
  }
  await page.goto('http://localhost/')
  await find('.empty').waitFor()
  if (defaults) {
    const { checkDefaults } = await import('./defaults.mjs')
    await checkDefaults(page, dir)
    assert.deepEqual(issues, [])
    return
  }
  if (process.argv.includes('--tabs')) {
    const { checkTabs } = await import('./tabs.mjs')
    await checkTabs(page, dir)
    assert.deepEqual(issues, [])
    return
  }
  if (!process.argv.includes('--audio')) {
    await verifyInk(page, dir)
    await key('Control+n')
    await find('.empty').waitFor()
    await key('Control+,')
    const nav = find('.settingsPage nav button')
    await nav.nth(3).click()
    for (const language of ['en', 'zh-CN', 'ja', 'ko', 'zh-TW']) {
      const strings = JSON.parse(await readFile('locales/' + language + '.json', 'utf8'))
      await find('.language .choice').click()
      await find(`[role=option][value="${language}"]`).click()
      assert.equal(await find('html').getAttribute('lang'), language)
      assert.equal((await find('.appMenu button').first().textContent()).trim(), strings.File)
      assert.equal((await nav.nth(6).textContent()).trim(), strings.About)
      assert.equal(
        await page.evaluate(() => JSON.parse(localStorage.getItem('goref-preferences')).language),
        language,
      )
      await shot('language-' + language)
    }
    await nav.nth(6).click()
    assert.equal(await find('.settingsPage [role=switch]').count(), 2)
    await find('.aboutLegal button').first().click()
    assert.match(await find('.legalCopy').innerText(), /GNU GENERAL PUBLIC LICENSE/)
    await find('.aboutLegal button').last().click()
    await page.waitForFunction(() =>
      document.querySelector('.legalCopy')?.innerText.includes('Third-party notices'),
    )
    await key('Escape')
    await find('.settingsPage').waitFor({ state: 'hidden' })
    console.log('PASS all five languages and About')
    await key('Control+,')
    await nav.nth(3).click()
    const toggle = page.getByRole('switch', { name: '自動隱藏頂部列' })
    await toggle.click()
    await key('Escape')
    await find('header').waitFor({ state: 'hidden' })
    await page.reload()
    await find('.empty').waitFor()
    await find('header.floatingTitle').waitFor({ state: 'hidden' })
    const stable = await find('.board').boundingBox()
    assert.equal(stable.y, 0)
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await page.evaluate(() => {
      window.titleSlides = []
      const bar = document.querySelector('.floatingTitle')
      bar.addEventListener('transitionend', (event) => {
        if (event.target === bar && event.propertyName === 'transform') {
          window.titleSlides.push(Math.round(event.elapsedTime * 1000))
        }
      })
    })
    await page.mouse.move(68, 22)
    assert.equal(await find('header').getAttribute('aria-hidden'), 'true')
    await page.mouse.move(68, 20)
    await page.waitForFunction(() => window.titleSlides.length === 1)
    await page.mouse.move(68, 31)
    await page.waitForTimeout(340)
    assert.equal((await find('header').boundingBox()).y, 0)
    await page.mouse.move(68, 90)
    await page.waitForTimeout(75)
    await page.mouse.move(68, 19)
    await page.waitForTimeout(240)
    assert.deepEqual(await page.evaluate(() => window.titleSlides), [100])
    await find('#menu0').waitFor()
    await find('#menu0').click()
    await page.mouse.move(728, 120)
    await page.waitForTimeout(520)
    assert.equal(await find('#menu0').getAttribute('aria-expanded'), 'true')
    assert.ok(await find('header').isVisible())
    assert.deepEqual(await find('.board').boundingBox(), stable)
    await key('Escape')
    await find('header').waitFor({ state: 'hidden' })
    await page.waitForFunction(() => window.titleSlides.length === 2)
    assert.deepEqual(await page.evaluate(() => window.titleSlides), [100, 120])
    await key('Alt')
    await find('header').waitFor()
    await key('Escape')
    await find('header').waitFor({ state: 'hidden' })
    await key('Alt+f')
    await find('[role=menu]').first().waitFor()
    const popup = await find('[role=menu]').first().boundingBox()
    assert.ok(popup.y >= 24 && popup.y <= 28, 'the menu must anchor below the sliding title')
    await key('Escape')
    await find('header').waitFor({ state: 'hidden' })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.mouse.move(68, 18)
    await find('header').waitFor()
    assert.equal(await find('header').evaluate((el) => getComputedStyle(el).transform), 'none')
    await page.mouse.move(68, 95)
    await find('header').waitFor({ state: 'hidden' })
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await key('Control+,')
    await nav.nth(3).click()
    assert.equal(await toggle.getAttribute('aria-checked'), 'true')
    await toggle.click()
    await key('Escape')
    await find('header').waitFor()
    assert.equal((await find('.board').boundingBox()).y, 28)
    console.log(
      'PASS auto-hide, 20px edge, slide in/out, reduced motion, Alt menu position, menu protection and stable canvas',
    )
    await key('Control+,')
    await nav.nth(5).click()
    const sizing = page.getByRole('group', { name: '匯入尺寸' })
    await sizing.getByText('長邊').click()
    await label('畫布上的尺寸').fill('256')
    await key('Enter')
    await key('Escape')
    await page.reload()
    await find('.empty').waitFor()
    await find('input[type=file]')
      .first()
      .setInputFiles(['tests/media/station.webp', 'tests/media/coat.webp', 'tests/media/surf.mp4'])
    await page.waitForFunction(() => document.querySelectorAll('.node').length === 3)
    const dims = () =>
      find('.node').evaluateAll((els) =>
        els.map((el) => [parseFloat(el.style.width), parseFloat(el.style.height)]),
      )
    const imported = await dims()
    assert.ok(imported.every(([w, h]) => Math.abs(Math.max(w, h) - 256) < 0.01))
    assert.ok(imported.some(([w, h]) => w > h) && imported.some(([w, h]) => w < h))
    await key('Control+,')
    await nav.nth(5).click()
    await sizing.getByText('自動').click()
    await key('Escape')
    assert.deepEqual(await dims(), imported)
    await page.reload()
    await find('.empty').waitFor()
    console.log('PASS import size persistence, mixed batch, aspect ratios and existing item geometry')
  }
  await openFixture()
  await find('.node').first().waitFor()
  await page.waitForTimeout(300)
  await shot('sample')
  if (process.argv.includes('--audio')) {
    await verifyAudio(page, dir)
    console.log('Audio tests done')
  } else {
    await page.evaluate(() =>
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: {
          write: async (items) => {
            const blob = await items[0].getType('image/png')
            const image = await createImageBitmap(blob)
            const ctx = document.createElement('canvas').getContext('2d')
            ctx.drawImage(image, 0, 0)
            window.paletteColor = Array.from(ctx.getImageData(4, 4, 1, 1).data)
          },
          writeText: async (s) => {
            window.copiedText = s
          },
        },
      }),
    )
    // Removing touch modifiers must leave Shift + marquee additive with a mouse.
    await find('.node.image').first().click()
    const second = await find('.node.image').nth(1).boundingBox()
    await page.keyboard.down('Shift')
    await move(second.x + 10, second.y - 40, second.x + second.width - 10, second.y + second.height / 2)
    await page.keyboard.up('Shift')
    assert.equal(await find('.node.image.selected').count(), 2)
    await key('Escape')
    await find('.node.image').first().click()
    await find('.node.palette').click({ button: 'right' })
    await find('[role=menu]').getByText('符合選取範圍').waitFor()
    assert.equal(await find('.node.palette.selected').count(), 1)
    assert.equal(await find('.node.image.selected').count(), 0)
    await key('Escape')
    await key('Control+c')
    await page.waitForFunction(() => window.paletteColor)
    assert.deepEqual(await page.evaluate(() => window.paletteColor), [23, 53, 55, 255])
    await key('Control+n')
    await find('.empty').waitFor()
    await label('吸附物件').click()
    for (const [i, x] of [440, 660, 931].entries()) {
      await page.evaluate(
        ({ i, x }) => {
          const dt = new DataTransfer()
          dt.setData('text/plain', ['調整光照', '確認取景', '烘焙圖片'][i])
          document
            .querySelector('.board')
            .dispatchEvent(
              new DragEvent('drop', { dataTransfer: dt, bubbles: true, clientX: x, clientY: 410 }),
            )
        },
        { i, x },
      )
      await find('.node.text').nth(i).waitFor()
    }
    await key('Control+c')
    await page.waitForFunction(() => window.copiedText === '烘焙圖片')
    await page.mouse.move(931, 410)
    await page.mouse.down()
    await page.mouse.move(882, 410, { steps: 6 })
    await find('.snapGuide.distance b').first().waitFor()
    const gaps = await find('.snapGuide.distance b').allTextContents()
    assert.equal(gaps.length, 2)
    assert.equal(gaps[0], gaps[1])
    await shot('spacing')
    await page.mouse.up()
    await label('吸附物件').click()
    await key('Control+a')
    await key('Delete')
    console.log('PASS equal gap guides and distance badges, external palette PNG and plain text formats')
    await find('.empty').waitFor()
    await checkFeatures(page, dir)
    await page.reload()
    await openFixture()
    await find('.node.image').first().waitFor()
    await find('input[type=file]')
      .last()
      .setInputFiles([
        { name: '光照比較.goref', mimeType: 'application/octet-stream', buffer: await materialBoard() },
      ])
    await verifyMaterials(page)
    await page.evaluate(() => {
      const dt = new DataTransfer()
      dt.setData('text/plain', '純文字拖入')
      document
        .querySelector('.board')
        .dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, clientX: 390, clientY: 321 }))
    })
    await find('.node.text').getByText('純文字拖入').waitFor()
    console.log('PASS plain text drop')
    await page.reload()
    await openFixture()
    await find('.node.image').first().waitFor()
    // Layer rows are paint order in reverse. Dragging must not pan the board.
    const layerIds = () => find('.entry').evaluateAll((es) => es.map((el) => el.dataset.row))
    const canvasIds = () => find('.node').evaluateAll((es) => es.map((el) => el.dataset.item).reverse())
    const rows = find('.entry')
    await click('.libButton')
    assert.ok(
      await find('.kinds').evaluate((el) => {
        const r = el.getBoundingClientRect(),
          buttons = Array.from(el.children).map((b) => b.getBoundingClientRect())
        return buttons.every((b) => b.right <= r.right && b.bottom <= r.bottom + 1) && buttons.length === 4
      }),
    )
    const startLayers = await layerIds()
    assert.deepEqual(startLayers, await canvasIds())
    const rowA = await rows.nth(4).boundingBox(),
      rowB = await rows.nth(1).boundingBox()
    const dragPreview = async () => {
      await page.mouse.move(rowA.x + 57, rowA.y + 12)
      await page.mouse.down()
      await page.mouse.move(rowB.x + 60, rowB.y + 5, { steps: 9 })
      const indicator = await find('.layerLine').boundingBox()
      const ghost = await find('.layerGhost').boundingBox()
      assert.ok(Math.abs(indicator.y - rowB.y) <= 2)
      assert.ok(Math.abs(ghost.y - rowB.y) < 50)
      await shot('dragLayers')
    }
    await dragPreview()
    await key('Escape')
    await page.mouse.up()
    assert.deepEqual(await layerIds(), startLayers)
    await dragPreview()
    await page.mouse.up()
    const reordered = startLayers.slice()
    reordered.splice(1, 0, ...reordered.splice(4, 1))
    assert.deepEqual(await layerIds(), reordered)
    assert.deepEqual(await canvasIds(), reordered)
    await key('Control+z')
    assert.deepEqual(await canvasIds(), startLayers)
    await rows.nth(2).click({ button: 'right' })
    await find('.commands').getByText('圖層順序', { exact: true }).hover()
    await find('.commands').getByText('移到最上層').click()
    assert.equal((await layerIds())[0], startLayers[2])
    assert.deepEqual(await canvasIds(), await layerIds())
    await key('Control+z')
    await rows.nth(1).click()
    await rows.nth(2).click({ modifiers: ['Control'] })
    await key('Control+g')
    const targetGroup = find('.folderRow')
    await click('.percent')
    await targetGroup.click()
    assert.equal(await find('.percent').textContent(), '100%')
    const frameBox = () => find('.frame').boundingBox()
    const centered = await frameBox()
    const panel = await find('.library').boundingBox()
    assert.ok(Math.abs(centered.x + centered.width / 2 - panel.x / 2) < 1)
    await targetGroup.dblclick()
    const fitGroup = await frameBox()
    assert.ok(fitGroup.x + fitGroup.width < panel.x)
    assert.ok(fitGroup.width !== centered.width)
    await shot('fitGroup')
    await key('Control+,')
    await page.getByText('操作偏好', { exact: true }).click()
    await label('素材庫單擊定位').getByText('關閉').click()
    await key('Escape')
    await key('0')
    const oldView = await frameBox()
    await rows.last().click()
    await targetGroup.click()
    assert.deepEqual(await frameBox(), oldView)
    await targetGroup.dblclick()
    assert.deepEqual(await frameBox(), fitGroup)
    await key('Control+z')
    await click('.editLock')
    await move(rowA.x + 50, rowA.y + 14, rowB.x + 50, rowB.y + 4)
    assert.deepEqual(await layerIds(), startLayers)
    await click('.editLock')
    await page.reload()
    await openFixture()
    await find('.node').first().waitFor()
    assert.equal(
      await page.evaluate(() => JSON.parse(localStorage.getItem('goref-preferences')).locateOnClick),
      false,
    )
    await key('Control+,')
    await page.getByText('操作偏好', { exact: true }).click()
    await label('素材庫單擊定位').getByText('開啟').click()
    await key('Escape')
    console.log(
      'PASS drag preview, insert and cancel, layer commands, locked library, group locate and fit, preference persistence',
    )
    const video = find('.node.video')
    const sound = video.locator('.sound input')
    const volume = () => video.locator('video').evaluate((v) => [v.muted, v.volume])
    await video.hover()
    await sound.fill('37')
    await click('.mute')
    assert.deepEqual(await volume(), [true, 0.37])
    await click('.editLock')
    await page.reload()
    await openFixture()
    await video.waitFor()
    assert.deepEqual(await volume(), [true, 0.37])
    assert.equal(await find('.editLock').getAttribute('aria-pressed'), 'true')
    const fixed = await video.boundingBox()
    await move(fixed.x + 16, fixed.y + 22, fixed.x + 110, fixed.y + 60)
    assert.deepEqual(await video.boundingBox(), fixed)
    await key('Control+a')
    for (const action of ['Delete', 'Control+d', 'Control+g', 'ArrowUp', 'b', 'r', 'F2']) await key(action)
    assert.equal(await find('.node').count(), 7)
    assert.equal(await find('.quick,.corner,.inlineName,.caption b').count(), 0)
    assert.ok(await label('新增色票').isDisabled())
    await find('.node [data-swatch]').first().dblclick()
    assert.equal(await find('.colorPicker').count(), 0)
    await page.mouse.move(450, 350)
    await page.mouse.wheel(0, -128)
    await page.mouse.down({ button: 'right' })
    await page.mouse.move(540, 450, { steps: 5 })
    await page.mouse.up({ button: 'right' })
    await key('Control+=')
    await page.waitForTimeout(120)
    assert.ok((await video.boundingBox()).width > fixed.width)
    await key('Escape')
    await key('0')
    await click('.editLock')
    await page.reload()
    await openFixture()
    await video.waitFor()
    await video.hover()
    await click('.mute')
    assert.deepEqual(await volume(), [false, 0.37])
    await page.route('http://localhost/slow.png', async (r) => {
      await new Promise((r) => setTimeout(r, 1000))
      await r.fulfill({ path: 'tests/media/coat.webp' }).catch(() => {})
    })
    async function dropAt(type, url) {
      await page.evaluate(
        ([type, url]) => {
          const dataTransfer = new DataTransfer()
          dataTransfer.setData('text/uri-list', url)
          document.querySelector('.board').dispatchEvent(
            new DragEvent(type, {
              dataTransfer,
              bubbles: true,
              cancelable: true,
              clientX: 350,
              clientY: 410,
            }),
          )
        },
        [type, url],
      )
    }
    await dropAt('dragover', 'http://localhost/slow.png')
    assert.equal(await find('.drop,.veil,.importStatus').count(), 0)
    await dropAt('drop', 'http://localhost/slow.png')
    await find('.importStatus').waitFor()
    assert.equal(await find('.veil').count(), 0)
    await label('取消匯入').click()
    await page.waitForTimeout(670)
    assert.equal(await find('.node').count(), 7)
    assert.equal(await find('.importStatus').count(), 0)
    await dropAt('drop', 'https://example.com/')
    await find('.bookmark').waitFor()
    await key('Control+z')
    assert.equal(await find('.node').count(), 7)
    console.log('PASS global volume, mute, edit lock, reload and silent drop, cancellation')
    const testMedia = async (uri, options, selector) => {
      await page.route(uri, (r) => r.fulfill(options))
      await dropAt('drop', uri)
      await find('.node.selected ' + selector)
        .first()
        .waitFor()
      await key('Control+z')
      assert.equal(await find('.node').count(), 7)
    }
    const mp4 = await readFile('tests/media/surf.mp4')
    await testMedia('http://localhost/not-photo.png', { contentType: 'video/mp4', body: mp4 }, 'video')
    await testMedia(
      'http://localhost/without-ext',
      { contentType: 'image/webp', path: 'tests/media/coat.webp' },
      'img',
    )
    await testMedia(
      'http://localhost/post',
      { contentType: 'text/html', body: '<meta property="og:video" content="/sample/surf.mp4">' },
      'video',
    )
    await testMedia(
      'http://localhost/channel',
      { contentType: 'text/html', body: '<iframe src="https://player.vimeo.com/video/123456"></iframe>' },
      '.externalPlayer',
    )
    const cors = { 'Access-Control-Allow-Origin': '*' }
    const requests = []
    await page.route('https://i.pinimg.com/**', (r) => {
      requests.push(new URL(r.request().url()).pathname)
      return r.fulfill({ headers: cors, contentType: 'image/webp', path: 'tests/media/coat.webp' })
    })
    await page.route('https://www.pinterest.com/pin/424605071126047814/', (r) =>
      r.fulfill({
        headers: cors,
        contentType: 'text/html',
        body:
          '<img src="https://i.pinimg.com/no.webp">' +
          ' '.repeat(1500000) +
          '<meta property="og:image" content="https://i.pinimg.com/736x/aa/test.webp">',
      }),
    )
    for (const uri of [
      'https://tw.pinterest.com/pin/424605071126047814/?test=1',
      'https://i.pinimg.com/236x/aa/test.webp',
    ]) {
      await dropAt('drop', uri)
      const pin = find('.node.image.selected img')
      await pin.waitFor()
      assert.ok(await pin.evaluate((img) => img.src.startsWith('blob:') && img.naturalWidth > 0))
      await key('Control+z')
    }
    assert.deepEqual(requests, ['/originals/aa/test.webp', '/originals/aa/test.webp'])
    await testMedia(
      'https://pin.it/shortPin',
      {
        headers: cors,
        contentType: 'text/html',
        body: '<meta property="og:image" content="https://i.pinimg.com.bad.test/x.jpg">',
      },
      '.bookmark',
    )
    console.log('PASS Pin metadata, local download, direct image and bookmark fallback')
    await page.route('https://i.ytimg.com/**', (r) =>
      r.fulfill({ path: 'tests/media/coat.webp', contentType: 'image/webp' }),
    )
    let ytLoads = 0
    await page.route('https://www.youtube-nocookie.com/embed/**', (r) => {
      ytLoads++
      return r.fulfill({ contentType: 'text/html', body: '<div>Fixture player</div>' })
    })
    await dropAt('drop', 'https://youtu.be/0123456789A')
    const yt = find('.node.video.selected .inlineVideo')
    await yt.hover()
    await yt.locator('.startPlay').click()
    const picture = yt.locator('iframe')
    await page.frameLocator('.inlineVideo iframe').getByText('Fixture player').waitFor()
    const checkPicture = async () => {
      assert.deepEqual(await picture.evaluate((f) => [f.clientWidth, f.clientHeight]), [960, 540])
      const box = await yt.boundingBox()
      const frame = await picture.boundingBox()
      for (const dim of ['x', 'y', 'width', 'height']) assert.ok(Math.abs(frame[dim] - box[dim]) < 1, dim)
      return box.width
    }
    const w = await checkPicture()
    await page.mouse.wheel(0, 200)
    await page.waitForFunction(
      (w) => document.querySelector('.selected .inlineVideo').getBoundingClientRect().width < w * 0.9,
      w,
    )
    await checkPicture()
    await page.mouse.wheel(0, -200)
    await page.waitForFunction(
      (w) => Math.abs(document.querySelector('.selected .inlineVideo').getBoundingClientRect().width - w) < 1,
      w,
    )
    await yt.hover()
    const opacity = (value) =>
      page.waitForFunction(
        (v) => getComputedStyle(document.querySelector('.selected .inlineVideo .seek')).opacity === v,
        value,
      )
    await opacity('1')
    await page.evaluate(() => {
      Object.defineProperty(document, 'hasFocus', { configurable: true, value: () => false })
      window.dispatchEvent(new Event('blur'))
      delete document.hasFocus
    })
    await opacity('0')
    await checkPicture()
    await page.evaluate(() => window.dispatchEvent(new Event('focus')))
    await opacity('1')
    await page.mouse.move(30, 60)
    await opacity('0')
    assert.equal(ytLoads, 1)
    await key('Control+z')
    await picture.waitFor({ state: 'detached' })
    console.log('PASS YouTube fixture scales as one viewport and hides controls on blur or pointer leave')
    for (const url of [
      'https://www.bilibili.com/video/BV1a12345678',
      'https://open.spotify.com/track/01234',
      'https://soundcloud.com/artist/title',
      'https://vimeo.com/123456',
    ]) {
      await dropAt('drop', url)
      await find('.node.selected .externalPlayer').waitFor()
      await key('Control+z')
    }
    const gif = Buffer.from(
      'R0lGODlhAQABAIAAAAAAAP///yH5BAAKAAAALAAAAAABAAEAAAIBTAAh+QQACgAAACwAAAAAAQABAAACAUIAOw==',
      'base64',
    )
    await page.route('http://localhost/test.gif', (r) => r.fulfill({ contentType: 'image/gif', body: gif }))
    await page.mouse.move(115, 150)
    await dropAt('drop', 'http://localhost/test.gif')
    await find('.node.selected .gifSurface img').waitFor({ state: 'attached' })
    const checkPlayback = async (enable) => {
      await key('Control+,')
      await page.getByText('效能與播放', { exact: true }).click()
      for (const name of ['影片自動循環播放', 'GIF 僅在滑鼠懸停時播放']) {
        const group = page.getByRole('group', { name })
        const active = group.locator('button[aria-pressed=true]')
        assert.equal(await active.textContent(), enable ? '關閉' : '開啟')
        await group.getByText(enable ? '開啟' : '關閉').click()
      }
      await key('Escape')
      assert.equal(await video.locator('video').evaluate((el) => el.loop), enable)
    }
    await checkPlayback(true)
    await find('.node.selected .gifSurface canvas').waitFor({ state: 'attached' })
    await find('.node.selected').evaluate((el) => el.dispatchEvent(new PointerEvent('pointerenter')))
    await find('.node.selected .gifSurface img').waitFor({ state: 'attached' })
    await find('.node.selected').evaluate((el) => el.dispatchEvent(new PointerEvent('pointerleave')))
    await find('.node.selected .gifSurface canvas').waitFor({ state: 'attached' })
    await checkPlayback(false)
    await key('Control+z')
    assert.equal(await find('.node').count(), 7)
    console.log(
      'PASS image-to-movie fallback, embedded media and direct image detection, loop & GIF hover defaults and switching',
    )
    await click('.node.image')
    await label('黑白預覽').click()
    assert.equal(await find('.image.selected img').evaluate((n) => n.style.filter), 'grayscale(1)')
    await key('Control+z')
    assert.equal(
      await find('.image img')
        .first()
        .evaluate((n) => n.style.filter),
      '',
    )
    await page.mouse.click(31, 83, { button: 'right' })
    await page.getByText('檢視畫布', { exact: true }).hover()
    await page.getByText('顯示物件名稱', { exact: true }).click()
    assert.equal(await find('.nameTag').count(), 0)
    await click('#menu5')
    await page.getByText('顯示物件名稱', { exact: true }).click()

    const caption = find('.caption')
    const cap = await caption.boundingBox()
    assert.ok(Math.abs(cap.x + cap.width / 2 - 660) < 1)
    assert.equal((await find('header').boundingBox()).height, 28)
    const beforeRight = await find('.node.image').first().boundingBox()
    await page.mouse.move(260, 260)
    await page.mouse.down({ button: 'right' })
    await page.mouse.move(312, 312, { steps: 10 })
    await page.mouse.up({ button: 'right' })
    const afterRight = await find('.node.image').first().boundingBox()
    assert.ok(Math.abs(afterRight.x - beforeRight.x - 52) < 1)
    assert.equal(await find('[role=menu]').count(), 0)
    await page.mouse.click(290, 310, { button: 'right' })
    await find('[role=menu]').waitFor()
    assert.ok(await find('[role=menu]').getByText('符合選取範圍').isVisible())
    await key('Escape')
    await page.mouse.click(36, 70, { button: 'right' })
    await find('[role=menu]').getByText('新增文字').waitFor()
    assert.equal(await find('[role=menu]').getByText('符合選取範圍').count(), 0)
    assert.equal(await find('.node.selected').count(), 1)
    await page.mouse.click(18, 60)
    assert.equal(await find('.node.selected').count(), 1)
    await page.mouse.click(18, 60)
    assert.equal(await find('.node.selected').count(), 0)
    await page.mouse.click(36, 70, { button: 'right' })
    await find('[role=menu]').getByText('新增文字').waitFor()
    await key('Escape')
    await key('0')
    await find('.node.image').first().dblclick()
    await page.waitForTimeout(100)
    const fitted = await find('.node.image').first().boundingBox()
    assert.ok(fitted.width > beforeRight.width * 1.5)
    assert.ok(Math.abs(fitted.x + fitted.width / 2 - 660) < 2)
    assert.equal(await find('.veil').count(), 0)
    await key('Escape')
    await key('0')
    await move(84, 75, 1260, 809)
    assert.equal(await find('.node.selected').count(), 7)
    await shot('selected')
    await page.mouse.click(36, 70, { button: 'right' })
    await find('[role=menu]').getByText('新增文字').waitFor()
    assert.equal(await find('[role=menu]').getByText('快速排版').count(), 0)
    assert.equal(await find('.node.selected').count(), 7)
    await key('Escape')
    await page.mouse.click(230, 270, { button: 'right' })
    await page.getByText('快速排版').hover()
    await page.getByText('瀑布流').waitFor()
    await shot('context')
    await page.getByText('垂直排列', { exact: true }).click()
    assert.equal(await find('.node.selected').count(), 7)
    await key('Control+z')
    await key('0')
    await key('Control+a')
    const orig = await find('.node.image').nth(1).boundingBox()
    await move(215, 225, 225, 235)
    const shifted = await find('.node.image').nth(1).boundingBox()
    assert.ok(Math.abs(shifted.x - orig.x - 10) < 1)
    assert.equal(await find('.node.selected').count(), 7)
    await key('Control+z')
    await key('Control+a')
    await click('.node.image')
    assert.equal(await find('.node.selected').count(), 1)
    await key('Control+a')
    await label('排序、間距與對齊').click()
    await label('排序依據').click()
    await find('[role=option][value=area]').click()
    await label('欄數').fill('3')
    await label('間距').fill('22')
    await page.getByText('依排序套用網格').click()
    await key('Control+z')
    await click('.node.image')
    await page.evaluate(() => {
      window.flashed = false
      window.observer = new MutationObserver((records) => {
        if (records.some((r) => [...r.addedNodes].some((n) => n.classList?.contains('busy'))))
          window.flashed = true
      })
      window.observer.observe(document.body, { childList: true, subtree: true })
    })
    await label('從圖片擷取色票').click()
    await page.waitForFunction(() => document.querySelectorAll('.node.palette').length === 2)
    assert.equal(
      await page.evaluate(() => {
        window.observer.disconnect()
        return window.flashed
      }),
      false,
    )
    await key('Control+z')
    await click('.node.image')
    await page.evaluate(() => {
      const original = HTMLImageElement.prototype.decode
      HTMLImageElement.prototype.decode = async function () {
        HTMLImageElement.prototype.decode = original
        await new Promise((r) => {
          window.finishSample = r
        })
        return original.call(this)
      }
    })
    await label('從圖片擷取色票').click()
    await find('.importStatus').filter({ hasText: '正在擷取色票' }).waitFor()
    assert.equal(await find('.veil.busy').count(), 0)
    await page.evaluate(() => window.finishSample())
    await page.waitForFunction(() => document.querySelectorAll('.node.palette').length === 2)
    await find('.importStatus').waitFor({ state: 'detached' })
    console.log('PASS fast extraction without flash, slow extraction shows delayed status only')
    await key('Control+z')
    await click('.node.image')
    const before = await find('.node.image').first().boundingBox()
    await move(before.x + 60, before.y + 70, before.x + 120, before.y + 100)
    const moved = await find('.node.image').first().boundingBox()
    assert.ok(Math.abs(moved.x - before.x - 60) < 2)
    await key('Control+z')
    await click('.node.image')
    const corner = await find('.c3').boundingBox()
    await move(corner.x + 4, corner.y + 4, corner.x - 40, corner.y - 40)
    assert.ok((await find('.node.image').first().boundingBox()).width < before.width - 20)
    await key('Control+z')
    await video.hover()
    await click('.startPlay')
    await page.waitForFunction(() => document.querySelector('.node.video video')?.currentTime > 0)
    const track = await find('.timeline').boundingBox()
    await page.mouse.click(track.x + track.width * 0.74, track.y + track.height / 2)
    await page.waitForFunction(() => document.querySelector('.node.video video')?.currentTime > 7)
    await shot('inline')
    await click('.play')
    assert.ok(await find('.node.video video').evaluate((el) => el.paused))
    const sec = await video.locator('video').evaluate((v) => v.currentTime)
    await video.click({ button: 'right', position: { x: 34, y: 34 } })
    await find('.commands').getByText('將目前影格烘焙成圖片').click()
    const baked = find('.node.image.selected img')
    await baked.waitFor()
    await page.waitForFunction(() => document.querySelector('.node.image.selected img')?.naturalWidth > 0)
    assert.equal(
      await baked.evaluate((i) => i.naturalWidth),
      await video.locator('video').evaluate((v) => v.videoWidth),
    )
    assert.equal(await video.locator('video').evaluate((v) => v.currentTime), sec)
    await key('Control+z')
    const original = await video.boundingBox()
    const surface = await video.locator('video').elementHandle()
    await page.keyboard.down('Alt')
    await move(
      original.x + 1,
      original.y + original.height / 2,
      original.x + original.width * 0.25,
      original.y + original.height / 2,
    )
    await page.keyboard.up('Alt')
    assert.ok((await video.boundingBox()).width < original.width * 0.77)
    assert.ok(await surface.evaluate((v) => v.isConnected && v.paused))
    await key('Control+Shift+b')
    await page.waitForFunction(() => document.querySelector('.node.image.selected img')?.naturalWidth > 0)
    const px = await baked.evaluate((i) => i.naturalWidth)
    assert.ok(px > 550 && px < 575)
    assert.equal(await surface.evaluate((v) => v.currentTime), sec)
    await key('Control+z')
    await key('Control+z')
    assert.ok(await surface.evaluate((v) => v.isConnected && v.paused))
    console.log('PASS full and cropped frame baking without changing playhead or remounting the player')
    assert.equal(await find('.veil').count(), 0)
    await key('t')
    await page.mouse.click(410, 400)
    assert.ok(await find('.draft').evaluate((el) => el === document.activeElement))
    await page.keyboard.type('GoRef')
    await page.keyboard.insertText(' 圖說')
    await key('Control+Enter')
    assert.equal(await find('.node.text').textContent(), 'GoRef 圖說')
    assert.equal(await caption.textContent(), '潮汐計畫.goref*')
    const size = async () => (await find('.node.text').boundingBox()).height
    const h = await size()
    await label('放大').click()
    assert.ok(Math.abs((await size()) - h * 1.2) < 0.1)
    await key('p')
    await move(150, 200, 305, 300)
    assert.equal(await find('.node.ink').count(), 1)
    assert.equal(await find('polyline').getAttribute('vector-effect'), null)
    const inkScale = () => find('polyline').evaluate((el) => el.getScreenCTM().a)
    const thick = await inkScale()
    await label('縮小').click()
    assert.ok(Math.abs((await inkScale()) * 1.2 - thick) < 0.01)
    assert.ok(Math.abs((await size()) - h) < 0.1)
    await key('v')
    await key('Control+k')
    await find('input[type=url]').fill('https://example.org')
    await click('form .primary')
    await find('.bookmark').waitFor()
    await find('input[type=file]').first().setInputFiles(['tests/media/coat.webp', 'tests/media/surf.mp4'])
    await page.waitForFunction(() => document.querySelectorAll('.node.selected').length === 2)
    await key('Control+g')
    await key('0')
    await click('.libButton')
    assert.equal(await find('.entry').filter({ hasText: 'surf.mp4' }).locator('small').textContent(), '影片')
    await find('.search input').fill('coat.webp')
    assert.equal(await find('.entry').count(), 1)
    await shot('library')
    await find('.entry').first().click({ button: 'right' })
    await find('.commands').getByText('圖層順序').waitFor()
    await key('Escape')
    await label('關閉素材庫').click()
    const dl = page.waitForEvent('download')
    await key('Control+s')
    const download = await dl,
      project = path.join(dir, 'roundtrip.goref')
    await download.saveAs(project)
    const buf = await readFile(project)
    assert.equal(buf.subarray(0, 8).toString(), 'GOREF01\n')
    const index = JSON.parse(buf.subarray(-8 - Number(buf.readBigUInt64LE(buf.length - 8)), -8))
    assert.equal(Object.keys(index.assets).length, 8)
    const saved = JSON.parse(index.board)
    assert.equal(await caption.textContent(), '潮汐計畫.goref')
    assert.equal(saved.items.filter((a) => a.group).length, 2)
    assert.equal(saved.items.length, 12)
    await key('Control+n')
    await find('.empty').waitFor()
    await find('input[type=file]').last().setInputFiles(project)
    await find('.node.text').waitFor()
    assert.equal(await find('.node').count(), 12)
    await page.setViewportSize({ width: 760, height: 520 })
    await page.waitForTimeout(150)
    await key('0')
    await key('Control+a')
    await shot('compact')
    await label('排序、間距與對齊').click()
    await shot('alignment')
    await key('Escape')
    await page.mouse.click(89, 88)
    await key('0')
    await key('Control+n')
    await find('.empty').waitFor()
    await find('input[type=file]').first().setInputFiles('tests/media/coat.webp')
    await find('.node.image').waitFor()
    await find('.node.image').dblclick()
    assert.equal(await find('.veil').count(), 0)
    await find('.node.image.selected').waitFor()
    await key('Escape')
    await key('Control+n')
    await page.getByText('捨棄變更').click()
    await find('.empty').waitFor()
    await key('Control+k')
    await find('input[type=url]').fill('http://localhost/sample/surf.mp4')
    await click('form .primary')
    await video.hover()
    await click('.startPlay')
    await page.waitForFunction(() => document.querySelector('.node.video video')?.currentTime > 0)
    await key('Escape')
    // Desktop editing, library and containment gestures.
    await page.setViewportSize({ width: 1320, height: 850 })
    await key('Control+n')
    await page.getByText('捨棄變更').click()
    await find('.empty').waitFor()
    await click('#menu0')
    await find('#menu2').hover()
    await find('.commands').getByText('全選').waitFor()
    await find('.commands').getByText('全選').hover()
    assert.deepEqual(
      await find('.menuTrigger').evaluateAll((nodes) =>
        nodes.map((n) => getComputedStyle(n).backgroundColor !== 'rgba(0, 0, 0, 0)'),
      ),
      [false, false, true, false, false, false],
    )
    await click('#menu2')
    assert.equal(await find('.commands').count(), 0)
    await key('t')
    await find('.format.quick').waitFor()
    assert.equal(await find('.format .dots button').count(), 7)
    await label('文字顏色 琥珀橘').click()
    await label('字體').click()
    await find('[data-font="Georgia"]').click()
    await page.mouse.click(450, 350)
    await page.keyboard.type('GoRef Studio')
    await key('Shift+Home')
    await key('ArrowLeft')
    await page.keyboard.down('Shift')
    for (let i = 0; i < 5; i++) await key('ArrowRight')
    await page.keyboard.up('Shift')
    await page.waitForTimeout(100)
    assert.equal(await page.evaluate(() => String(getSelection())), 'GoRef')
    assert.equal(await find('.format').count(), 0)
    await find('.quick').hover()
    await page.mouse.wheel(0, -110)
    await page.waitForTimeout(120)
    assert.equal(await label('文字大小').inputValue(), '25')
    await label('文字顏色 湖水藍').click()
    assert.equal(
      await find('.draft span')
        .first()
        .evaluate((el) => el.style.color),
      'rgb(0, 91, 186)',
    )
    assert.equal(await page.evaluate(() => String(getSelection())), 'GoRef')
    await label('文字顏色').click()
    await label('HEX 色碼').fill('FF2211')
    assert.equal(
      await find('.draft span')
        .first()
        .evaluate((el) => el.style.color),
      'rgb(255, 34, 17)',
    )
    assert.notEqual(
      await find('.draft span')
        .last()
        .evaluate((el) => el.style.color),
      'rgb(255, 34, 17)',
    )
    assert.ok(await label('HEX 色碼').evaluate((el) => el === document.activeElement))
    await key('Enter')
    assert.equal(await page.evaluate(() => String(getSelection())), 'GoRef')
    await label('字體').click()
    await find('[data-font="Consolas"]').click()
    assert.ok(
      await find('.draft span')
        .first()
        .evaluate((el) => el.style.fontFamily.includes('Consolas')),
    )
    assert.ok(
      await find('.draft span')
        .last()
        .evaluate((el) => el.style.fontFamily.includes('Georgia')),
    )
    await shot('rich')
    await page.mouse.click(230, 470)
    assert.equal(await find('.draft').count(), 0)
    assert.deepEqual(
      await find('.node.text span').evaluateAll((nodes) =>
        nodes.map((n) => [n.textContent, n.style.fontSize]),
      ),
      [
        ['GoRef', '25px'],
        [' Studio', '24px'],
      ],
    )
    await find('.quick').hover()
    await page.mouse.wheel(0, -110)
    await page.waitForTimeout(120)
    assert.equal(await find('.words').evaluate((el) => getComputedStyle(el).fontSize), '26px')
    const readRuns = () =>
      find('.node.text span').evaluateAll((els) =>
        els.map((el) => [el.textContent, el.style.color, el.style.fontSize, el.style.fontFamily]),
      )
    const beforeLock = await readRuns()
    await label('鎖定物件').click()
    await find('.node.text.locked').waitFor()
    assert.equal(await label('文字顏色').count(), 0)
    assert.equal(await label('文字大小').count(), 0)
    assert.equal(await find('.quick button').count(), 4)
    assert.ok(await label('隱藏圖層').isEnabled())
    await find('.quick').hover()
    await page.mouse.wheel(0, -110)
    await page.waitForTimeout(120)
    await key('Enter')
    assert.equal(await find('.draft').count(), 0)
    assert.deepEqual(await readRuns(), beforeLock)
    await label('解除鎖定').click()
    await label('文字顏色').waitFor()
    assert.deepEqual(await readRuns(), beforeLock)
    await key('Control+0')
    console.log('PASS locked text hides formatting and resists wheel and Enter edits')
    assert.equal(await find('.nameTag').count(), 0)
    await key('F2')
    assert.equal(
      await page.evaluate(
        () => document.activeElement.selectionStart === 0 && document.activeElement.selectionEnd === 12,
      ),
      true,
    )
    await label('素材名稱').fill('字級示範')
    await key('Enter')
    assert.equal(await find('.node.text').getAttribute('aria-label'), '字級示範')
    const beforeText = await find('.node.text').boundingBox()
    const cornerText = await find('.corner.c3').boundingBox()
    const currentFont = await label('文字大小').inputValue()
    await move(
      cornerText.x + 5,
      cornerText.y + 5,
      cornerText.x + 5 + beforeText.width / 2,
      cornerText.y + 5 + beforeText.height / 2,
    )
    const largerText = await find('.node.text').boundingBox()
    assert.ok(Math.abs(largerText.width / beforeText.width - 1.5) < 0.02)
    assert.equal(await label('文字大小').inputValue(), currentFont)
    assert.equal(await find('.words').evaluate((el) => getComputedStyle(el).fontSize), '26px')
    await shot('scaleText')
    await key('Control+z')
    assert.deepEqual(await find('.node.text').boundingBox(), beforeText)
    await key('Control+y')
    await find('.node.text').dblclick()
    await find('.draft').waitFor()
    assert.equal(await find('.draft').evaluate((el) => getComputedStyle(el).fontSize), '26px')
    await key('Control+Enter')
    assert.ok(Math.abs((await find('.node.text').boundingBox()).width - largerText.width) < 1)
    await click('#menu5')
    await page.getByText('顯示物件名稱', { exact: true }).click()
    assert.equal(await find('.nameTag').count(), 0)
    await click('#menu5')
    await page.getByText('顯示物件名稱', { exact: true }).click()
    await key('b')
    await page.mouse.move(1020, 465)
    await find('.boxPreview').waitFor()
    assert.equal(await find('.node.box').count(), 0)
    await key('Escape')
    assert.equal(await find('.boxPreview').count(), 0)
    await label('新增 Box  B').click()
    await page.mouse.move(1020, 465)
    const preview = await find('.boxPreview').boundingBox()
    await page.mouse.click(1020, 465)
    const placedBox = await find('.node.box').boundingBox()
    assert.ok(Math.abs(placedBox.x - preview.x) < 1 && Math.abs(placedBox.y - preview.y) < 1)
    await label('素材名稱').fill('字體參考')
    await key('Enter')
    await label('Box 薄荷').click()
    assert.equal(await label('Box 薄荷').getAttribute('aria-pressed'), 'true')
    await find('[data-box-label]').click()
    await page.waitForTimeout(600)
    await find('[data-box-label]').click()
    assert.equal(await find('.folderFront input').inputValue(), '字體參考')
    await key('Escape')
    await shot('folder')
    const box = await find('.node.box').boundingBox()
    const word = await find('.node.text').boundingBox()
    await move(word.x + 10, word.y + 12, box.x + 85, box.y + 70)
    await find('.node.text').waitFor({ state: 'detached' })
    await find('.node.box').dblclick()
    await find('.node.text').waitFor()
    assert.equal(await find('.boxTrail b').textContent(), '字體參考')
    const bread = await find('.boxTrail').boundingBox()
    assert.ok(bread.y < 65 && bread.x < 40 && bread.height >= 38)
    await key('Control+=')
    await key('Alt+ArrowLeft')
    await find('.node.box').waitFor()
    assert.deepEqual(await find('.node.box').boundingBox(), box)
    await key('r')
    await label('虛線').click()
    await move(220, 180, 430, 275)
    assert.equal(await find('.format').count(), 0)
    assert.equal(await find('.shapeHandle').count(), 8)
    assert.equal(await label('虛線').getAttribute('aria-pressed'), 'true')
    const side = await find('.handle7').boundingBox()
    await move(side.x + 8, side.y + 8, side.x + 41, side.y + 22)
    const ext = await find('.node.shape').boundingBox()
    assert.ok(Math.abs(ext.width - 243) < 1 && Math.abs(ext.height - 95) < 1)
    await key('l')
    await move(275, 550, 510, 575)
    await key('a')
    await move(410, 315, 545, 370)
    assert.equal(await find('.node.shape').count(), 3)
    assert.equal(await find('.nameTag').count(), 0)
    assert.equal(await find('.shapeHandle.endpoint').count(), 2)
    assert.equal(await find('.frame').count(), 0)
    const endpoint = await find('.endpoint').last().boundingBox()
    await move(endpoint.x + 8, endpoint.y + 8, endpoint.x + 117, endpoint.y + 51)
    const arrowEnd = await find('.endpoint').last().boundingBox()
    assert.ok(Math.abs(arrowEnd.x - endpoint.x - 109) < 1)
    await label('點線').click()
    await shot('arrow')
    assert.equal(await find('.quick .dots button').count(), 7)
    await label('線條顏色 珊瑚紅').click()
    assert.equal(await find('.node.shape.selected path').last().getAttribute('stroke'), '#ff7269')
    await label('線條顏色').click()
    await label('HEX 色碼').fill('aa1100')
    assert.equal(await find('.node.shape.selected path').last().getAttribute('stroke'), '#aa1100')
    await key('Enter')
    await label('線條粗細').fill('5')
    await key('Enter')
    assert.equal(await find('.node.shape.selected path').last().getAttribute('stroke-width'), '5')
    await key('Control+a')
    await key('Control+g')
    await click('.libButton')
    await find('.fold').hover()
    const rowStyle = () =>
      find('.groupRow').evaluate((el) =>
        [el, ...el.querySelectorAll('button')].map((b) => getComputedStyle(b).backgroundColor),
      )
    const hovered = await rowStyle()
    assert.notEqual(hovered[0], 'rgba(0, 0, 0, 0)')
    assert.equal(hovered.length, 4) // row, disclosure, group name and visibility
    assert.ok(hovered.slice(1).every((bg) => bg === 'rgba(0, 0, 0, 0)'))
    await find('.folderRow').hover()
    assert.deepEqual(await rowStyle(), hovered)
    await click('.fold')
    assert.equal(await find('.entry').count(), 0)
    await click('.fold')
    assert.equal(await find('.entry').count(), 4)
    await click('.folderRow')
    assert.equal(await find('.entry.picked').count(), 4)
    assert.ok(
      await find('.entry.picked,.groupRow.picked').evaluateAll((es) =>
        es.every((el) => {
          const s = getComputedStyle(el)
          return (
            s.boxShadow === 'none' &&
            s.borderRadius === '5px' &&
            el.offsetWidth < el.parentElement.clientWidth
          )
        }),
      ),
    )
    await shot('group')
    assert.equal(await find('.thumb[data-type="line"] svg.lucide-slash').count(), 1)
    assert.equal(await find('.thumb[data-type="rectangle"] svg.lucide-square').count(), 1)
    assert.equal(await find('.thumb[data-type="arrow"] svg.lucide-move-up-right').count(), 1)
    const lib = await find('.library').boundingBox()
    await move(lib.x + 1, lib.y + lib.height - 1, lib.x - 53, lib.y + lib.height + 62)
    const bigger = await find('.library').boundingBox()
    assert.ok(bigger.width > lib.width + 40 && bigger.height > lib.height + 40)
    await move(bigger.x + 75, bigger.y + 16, bigger.x + 32, bigger.y + 75)
    const placed = await find('.library').boundingBox()
    assert.ok(placed.x < bigger.x - 30 && placed.y > bigger.y + 45)
    await label('關閉素材庫').click()
    await click('.libButton')
    assert.deepEqual(await find('.library').boundingBox(), placed)
    await find('.folderRow').click({ button: 'right' })
    await page.getByText('重新命名群組', { exact: true }).click()
    await label('群組名稱').fill('分鏡')
    await key('Enter')
    await find('.folderRow').getByText('分鏡').waitFor()
    await find('.entry').getByText('字體參考', { exact: true }).click()
    await page.waitForTimeout(650)
    await find('.entry').getByText('字體參考', { exact: true }).click()
    await label('素材名稱').fill('文字參考')
    await key('Enter')
    await key('0')
    await page.mouse.click(390, 700)
    await label('新增色票').click()
    await page.mouse.click(480, 350)
    await label('顏色數量').hover()
    await page.mouse.wheel(0, 90)
    await page.waitForTimeout(120)
    assert.equal(await find('.node [data-swatch]').count(), 5)
    await page.mouse.wheel(0, -90)
    await page.waitForTimeout(120)
    assert.equal(await find('.node [data-swatch]').count(), 6)
    const chip = find('.node [data-swatch]').nth(1)
    const chipColor = () => chip.evaluate((el) => el.style.backgroundColor)
    const beforeColor = await chipColor()
    await chip.dblclick()
    const cell = await chip.boundingBox(),
      picker = await find('.colorPicker').boundingBox()
    assert.ok(Math.abs(picker.x - cell.x - cell.width - 8) <= 1)
    await label('HEX 色碼').fill('#0055EE')
    assert.equal(await chipColor(), 'rgb(0, 85, 238)')
    await key('Escape')
    assert.equal(await chipColor(), beforeColor)
    await chip.dblclick()
    const plane = await find('.colorPlane').boundingBox()
    await move(plane.x + 12, plane.y + 17, plane.x + 84, plane.y + 39)
    assert.notEqual(await chipColor(), beforeColor)
    await label('HEX 色碼').fill('FF00AA')
    await label('綠色').fill('35')
    assert.equal(await chipColor(), 'rgb(255, 35, 170)')
    await shot('picker')
    await page.mouse.click(60, 60)
    assert.equal(await find('.colorPicker').count(), 0)
    assert.equal(await chipColor(), 'rgb(255, 35, 170)')
    await key('Control+z')
    assert.equal(await chipColor(), beforeColor)
    await key('Control+y')
    assert.equal(await chipColor(), 'rgb(255, 35, 170)')
    const paletteEntry = find('.entry').filter({ has: find('.palette') })
    const originalThumb = await paletteEntry.locator('.palette').elementHandle()
    await paletteEntry.click()
    await page.waitForTimeout(560)
    await paletteEntry.click()
    await label('素材名稱').waitFor()
    assert.ok(await originalThumb.evaluate((n) => n.isConnected))
    await key('Escape')
    const swatch = await paletteEntry.boundingBox()
    const group = await find('.folderRow').boundingBox()
    await move(swatch.x + 74, swatch.y + 15, group.x + 40, group.y + 15)
    assert.equal(await find('.folderRow small').textContent(), '5')
    await move(460, 425, 370, 590)
    await key('0')
    await shot('objects')
    await label('關閉素材庫').click()
    const share = page.waitForEvent('download')
    const captionBefore = await find('.caption').textContent()
    await click('#menu0')
    await page.getByText('匯出專案分享…', { exact: true }).click()
    const exportFile = await share
    assert.ok(exportFile.suggestedFilename().endsWith(' - 分享.goref'))
    const exported = path.join(dir, 'share.goref')
    await exportFile.saveAs(exported)
    const exportBytes = await readFile(exported)
    const exportManifest = JSON.parse(
      exportBytes.subarray(-8 - Number(exportBytes.readBigUInt64LE(exportBytes.length - 8)), -8),
    )
    assert.equal(exportManifest.mode, 'copy')
    const exportedText = JSON.parse(exportManifest.board).items.find((a) => a.kind === 'text')
    assert.ok(Math.abs(exportedText.textScale - 1.5) < 0.02)
    assert.equal(exportedText.weight, 26)
    assert.equal(await find('.caption').textContent(), captionBefore)
    assert.equal(await find('.caption b').count(), 1)
    console.log('PASS scaled text font sizes, save data and independent share export')
    const pack = page.waitForEvent('download')
    await key('Control+s')
    const archive = path.join(dir, 'objects.goref')
    await (await pack).saveAs(archive)
    await key('Control+n')
    await find('input[type=file]').last().setInputFiles(archive)
    await find('.node.box').waitFor()
    assert.equal(await find('.node.shape').count(), 3)
    // The line no longer inherits a rectangle's dash pattern.
    assert.deepEqual(
      Object.fromEntries(
        JSON.parse(exportManifest.board)
          .items.filter((i) => i.kind === 'shape')
          .map((i) => [i.shape, i.pattern]),
      ),
      { rectangle: 'dashed', line: 'solid', arrow: 'dotted' },
    )
    assert.equal(await find('.node.shape [stroke-dasharray]').count(), 2)
    assert.equal(await find('.boxFace').evaluate((el) => el.style.getPropertyValue('--folder')), '#6bd0b5')
    await key('Control+l')
    await find('.entry').getByText('文字參考', { exact: true }).dblclick()
    await find('.boxTrail').waitFor()
    await click('.node.text')
    await page.getByText('移出', { exact: true }).click()
    await find('.node.box').waitFor()
    assert.equal(await find('.node.text').count(), 1)
    console.log(
      'PASS text range and wheel, color count and picker, overlay resize and movement, folders, nesting, naming, save and reopen',
    )
  }
  assert.deepEqual(issues, [])
  if (!process.argv.includes('--audio'))
    console.log(
      'PASS selection, layout, undo, right click, right pan, fit, inline seek, IME focus, scaled text and ink, URL, import, groups, search, file roundtrip, compact viewport, unsaved changes',
    )
}
try {
  await run()
} finally {
  await shot('last')
  await browser.close()
}
