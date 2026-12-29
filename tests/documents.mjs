import { chromium } from 'playwright-core'
import sharp from 'sharp'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { localBuild } from './webFixture.mjs'

const b = await chromium.launch(
  process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : { channel: 'msedge' },
)
const errors = []
const screenshots = process.env.SHOTS
const shot = async (p, name) => screenshots && p.screenshot({ path: screenshots + '/' + name + '.png' })
const parse = (buffer) => {
  const len = Number(buffer.readBigUInt64LE(buffer.length - 8))
  const index = JSON.parse(buffer.subarray(-len - 8, -8))
  return { items: JSON.parse(index.board).items, assets: index.assets }
}
async function download(p, run) {
  const d = p.waitForEvent('download')
  await run()
  return readFile(await (await d).path())
}
async function launch(web, isPhone = false, returning = false) {
  const p = await b.newPage({
    locale: 'zh-TW',
    viewport: isPhone ? { width: 390, height: 844 } : { width: 1024, height: 768 },
    hasTouch: web,
    isMobile: web,
  })
  p.setDefaultTimeout(6500)
  p.on('pageerror', (e) => {
    errors.push(e.message)
    console.log(e.stack)
  })
  p.on('console', (e) => {
    if (e.type() === 'error' || e.text().includes('Warning:')) console.log(e.text().slice(0, 260))
  })
  if (web) await localBuild(p)
  else
    await p.route('http://localhost/**', (route) => {
      const path = new URL(route.request().url()).pathname
      return route.fulfill({ path: 'dist' + (path === '/' ? '/index.html' : path) })
    })
  if (returning)
    await p.addInitScript(() => {
      localStorage.setItem(
        'goref-preferences',
        JSON.stringify({ tabs: true, language: 'zh-TW', theme: 'light', continuousTools: false }),
      )
    })
  await p.goto('http://localhost/')
  await p.locator('.stage:not([inert])').waitFor()
  return p
}
const run = async (web) => {
  const p = await launch(web)
  const key = (k) => p.keyboard.press(k)
  const el = (s) => p.locator(s)
  const button = (name) => p.getByRole('button', { name, exact: true }).first()
  const use = async (name) => (web ? button(name).tap() : button(name).click())
  const addFiles = (files) => el('input[type=file][multiple]').setInputFiles(files)
  try {
    await el('.roleChoices').waitFor()
    await shot(p, 'intro-' + web)
    assert.deepEqual(await el('.roleChoices b').allTextContents(), ['插畫與設計', '寫作與企劃'])
    const choose = (name) => {
      const option = el('.roleChoices button').filter({ hasText: name })
      return web ? option.tap() : option.click()
    }
    const checked = el('.pinGroup [aria-checked="true"]')
    const basic = ['畫筆', '文字', '便條紙', '擦除筆跡', 'Box', '吸附物件']
    const checkPreview = async (expected) => {
      await use('預覽工具列')
      assert.equal(await el('.pinGroup button').count(), 15)
      const names = await checked.evaluateAll((buttons) => buttons.map((b) => b.ariaLabel))
      assert.deepEqual(names.sort(), [...basic, ...expected].sort())
    }
    const art = ['取色器', '矩形', '線條', '箭頭', '匯入素材', '色票']
    const writing = ['連結', 'Markdown', '心智圖']
    await choose('插畫與設計')
    await checkPreview(art)
    await use('上一步')
    await choose('寫作與企劃')
    await checkPreview([...art, ...writing])
    const firstTool = el('.pinGroup button').first()
    const position = await firstTool.boundingBox()
    await use('上一步')
    await choose('插畫與設計')
    await checkPreview(writing)
    assert.deepEqual(await firstTool.boundingBox(), position)
    await shot(p, 'config-' + web)
    await use('套用')
    assert.equal(await el('.rail button').count(), 11)
    // These workflows immediately edit the newly selected object.
    await key('Control+,')
    await use('操作偏好')
    const continuous = p.getByRole('switch', { name: '連續使用工具' })
    if (await continuous.isChecked()) await continuous.click()
    await key('Escape')
    if (web) await el('.plusTab').click()
    await el('.rail').click({ button: 'right' })
    await el('.toolConfig').waitFor()
    assert.equal(await el('.dialog .pinActions, .toolConfig p, .toolConfig ~ button').count(), 0)
    for (const pin of await el('.pinGroup button').all()) if (await pin.isChecked()) await pin.click()
    await key('Escape')
    assert.equal(await el('.rail button').count(), 2)
    await el('.board').click({ position: { x: 120, y: 140 }, button: 'right' })
    assert.equal(await p.getByRole('menuitem', { name: '新增 Markdown' }).count(), 0)
    await key('Escape')
    await el('#menu1').click()
    await p.getByRole('menuitem', { name: '其他工具' }).click()
    await p.getByRole('menuitem', { name: '新增 Markdown' }).click()
    assert.equal(await el('textarea.mdInput').count(), 0)
    await p.mouse.click(390, 345)
    await el('textarea.mdInput').waitFor()
    await key('Escape')
    await key('Control+z')
    await el('.rail').click({ button: 'right' })
    await el('.pinGroup [aria-label="Markdown"]').click()
    await el('.pinGroup [aria-label="心智圖"]').click()
    await key('Escape')
    await use('新增 Markdown')
    await p.mouse.move(310, 385)
    await el('.placePreview').waitFor()
    await key('Escape')
    assert.equal(await el('.node.markdown').count(), 0)
    await use('新增 Markdown')
    if (web) await p.touchscreen.tap(310, 385)
    else await p.mouse.click(310, 385)
    const note = el('textarea.mdInput')
    await note.fill('## Notes\n窗光\n<script>alert(1)</script>')
    await note.evaluate((e) => e.setSelectionRange(9, 11))
    await use('粗體')
    assert.match(await note.inputValue(), /\*\*窗光\*\*/)
    await use('套用')
    await el('.mdPage strong').waitFor()
    assert.equal(await el('.mdPage strong').innerText(), '窗光')
    assert.equal(await el('.mdPage script').count(), 0)
    await shot(p, 'note-' + web)
    const file = await download(p, () => use('另存為 Markdown'))
    assert.match(file.toString(), /\*\*窗光\*\*/)
    await use('編輯 Markdown')
    await note.fill('cancel')
    await key('Escape')
    await el('.mdPage strong').waitFor()
    if (web) {
      await use('編輯 Markdown')
      await note.fill('## Notes\n**窗光**\n旋轉前的草稿')
      await p.setViewportSize({ width: 390, height: 844 })
      await el('.openBoard').waitFor()
      await p.setViewportSize({ width: 1024, height: 768 })
      await el('.rail').waitFor()
      await el('.mdPage').getByText('旋轉前的草稿', { exact: false }).waitFor()
    }
    await use('新增心智圖')
    await p.mouse.move(410, 395)
    const preview = await el('.placePreview').boundingBox()
    await p.mouse.click(410, 395)
    const placed = await el('.node.mindmap').boundingBox()
    for (const k of ['x', 'y', 'width', 'height']) assert.ok(Math.abs(placed[k] - preview[k]) < 1)
    const root = el('.node.mindmap [data-topic="0"] > rect')
    const initialRoot = await root.evaluate((el) => el.getBoundingClientRect().toJSON())
    assert.ok(Math.abs(initialRoot.x + initialRoot.width / 2 - 410) < 1)
    assert.ok(Math.abs(initialRoot.y + initialRoot.height / 2 - 395) < 1)
    const checkMap = async (stable = true) => {
      const frame = await el('.node.mindmap').boundingBox()
      const r = await root.evaluate((el) => el.getBoundingClientRect().toJSON())
      assert.ok(
        Math.abs(r.width - initialRoot.width) < 1 && Math.abs(r.height - initialRoot.height) < 1,
        JSON.stringify({ r, initialRoot, frame }),
      )
      if (stable) assert.ok(Math.abs(r.y - initialRoot.y) < 1 && Math.abs(r.x - initialRoot.x) < 1)
      const rects = await el('.node.mindmap [data-topic] > rect').evaluateAll((els) =>
        els.map((el) => el.getBoundingClientRect().toJSON()),
      )
      for (const [edge, expected, fn] of [
        ['left', frame.x, Math.min],
        ['top', frame.y, Math.min],
        ['right', frame.x + frame.width, Math.max],
        ['bottom', frame.y + frame.height, Math.max],
      ])
        assert.ok(Math.abs(fn(...rects.map((r) => r[edge])) - expected) < 1, edge)
      return frame
    }
    await checkMap()
    const foldRoot = el('.topicEditor [data-fold="0"]')
    const fold = () => (web ? foldRoot.tap() : foldRoot.click())
    await fold()
    assert.equal(await el('.topicEditor [data-topic]').count(), 1)
    assert.ok((await checkMap()).width < placed.width)
    // Touch resize handles used to intercept the collapsed root's controls.
    await fold()
    assert.equal(await el('.topicEditor [data-topic]').count(), 2)
    await checkMap()
    await use('新增子節點')
    assert.ok((await checkMap()).height > placed.height)
    await el('.topicEditor input').fill('海岸研究')
    await key('Enter')
    await key('Tab')
    assert.ok((await checkMap(false)).width > placed.width)
    await el('.topicEditor input').fill('細節')
    await key('Enter')
    await shot(p, 'map-' + web)
    assert.equal(await el('.topicEditor [data-topic]').count(), 4)
    await el('.topicEditor [data-fold="2"]').click()
    assert.equal(await el('.topicEditor [data-topic]').count(), 3)
    await key('Control+z')
    assert.equal(await el('.topicEditor [data-topic]').count(), 4)
    await use('完成')
    const topic = (i) => el('.node.mindmap [data-topic="' + i + '"]')
    const child = topic(1)
    const pick = async (node) => (web ? node.tap() : node.click())
    await p.mouse.click(125, 660)
    assert.equal(await el('.topicEditor').count(), 0)
    // Folding can replace the QuickBar. The library must keep its own identity.
    await key('Control+l')
    const library = el('.library')
    await library.waitFor()
    const original = await library.elementHandle()
    for (let i = 0; i < 8; i++) {
      await pick(el('.node.mindmap [data-fold="0"]'))
      assert.equal(await el('.node.mindmap [data-topic]').count(), i % 2 ? 4 : 1)
      assert.equal(await library.count(), 1)
      assert.ok(await original.evaluate((frame) => frame.isConnected))
    }
    await p.mouse.click(125, 660)
    await key('Control+l')
    assert.equal(await library.count(), 0)
    await pick(child)
    const plus = el('.node.mindmap [data-add="1"]')
    await plus.waitFor()
    await pick(plus)
    await el('.topicEditor input').fill('新想法')
    await key('Enter')
    await el('.topicEditor').getByText('新想法').waitFor()
    await key('Control+z')
    await el('.topicEditor').getByText('新想法').waitFor({ state: 'detached' })
    await key('Control+z')
    assert.equal(await el('.topicEditor [data-topic]').count(), 4)
    await use('完成')
    if (web) {
      await child.tap()
      await child.tap()
    } else await child.dblclick()
    await el('.topicEditor input').fill('第一個節點')
    await key('Enter')
    await use('完成')
    const drag = async (from, to) => {
      if (!web) return from.dragTo(to)
      const cdp = await p.context().newCDPSession(p)
      const xy = async (node) => {
        const r = await node.boundingBox()
        return { x: r.x + r.width / 2, y: r.y + r.height / 2 }
      }
      const a = await xy(from),
        b = await xy(to)
      const touch = (type, ...touchPoints) =>
        cdp.send('Input.dispatchTouchEvent', { type: 'touch' + type, touchPoints })
      await touch('Start', a)
      await touch('Move', { x: a.x + 12, y: a.y })
      await touch('Move', b)
      await touch('End')
      await cdp.detach()
    }
    const beforeDrag = await checkMap(false)
    assert.deepEqual(await el('.board').evaluate((e) => [e.scrollLeft, e.scrollTop]), [0, 0])
    const from = await root.evaluate((el) => el.getBoundingClientRect().toJSON())
    const x = from.x + from.width / 2,
      y = from.y + from.height / 2
    if (web) {
      const cdp = await p.context().newCDPSession(p)
      for (const [type, touchPoints] of [
        ['touchStart', [{ x, y }]],
        ['touchMove', [{ x: x - 20, y: y - 10 }]],
        ['touchMove', [{ x: x - 60, y: y - 40 }]],
        ['touchEnd', []],
      ])
        await cdp.send('Input.dispatchTouchEvent', { type, touchPoints })
      await cdp.detach()
    } else {
      await p.mouse.move(x, y)
      await p.mouse.down()
      await p.mouse.move(x - 60, y - 40, { steps: 4 })
      await p.mouse.up()
    }
    const moved = await checkMap(false)
    assert.ok(
      Math.abs(moved.x - beforeDrag.x + 60) < 1 && Math.abs(moved.y - beforeDrag.y + 40) < 1,
      JSON.stringify({ moved, beforeDrag }),
    )
    await key('Control+z')
    assert.ok(Math.abs((await checkMap(false)).x - beforeDrag.x) < 1)
    await drag(topic(2), topic(3))
    assert.equal(await el('.node.mindmap [data-topic]').count(), 4)
    await drag(topic(2), child)
    await el('.topicEditor [data-fold="1"]').waitFor()
    await shot(p, 'joined-' + web)
    await pick(el('.topicEditor [data-fold="1"]'))
    assert.equal(await el('.topicEditor [data-topic]').count(), 2)
    await key('Control+z')
    await key('Control+z')
    assert.equal(await el('.node.mindmap [data-fold="1"]').count(), 0)
    await key('Control+y')
    await el('.topicEditor [data-fold="1"]').waitFor()
    await pick(el('.topicEditor [data-fold="1"]'))
    await use('完成')
    console.log(
      'PASS',
      web ? 'tablet touch' : 'desktop',
      'place, select, add, rename, reparent, block cycles, undo and redo',
    )
    const doc = await b.newPage()
    await doc.setContent('<h1>Page One</h1><h1 style="break-before:page">Page Two</h1>')
    const buffer = await doc.pdf({ format: 'A5' })
    await doc.close()
    await addFiles([{ name: 'sample.pdf', mimeType: 'application/pdf', buffer }])
    await el('.pdfPage canvas').waitFor()
    assert.equal(await el('.pageCount').innerText(), '/ 2')
    const pdf = el('.node.pdf')
    const pdfWidth = async () => (await pdf.boundingBox()).width
    const initial = await pdfWidth()
    const pageIs = (number) =>
      p.waitForFunction((n) => document.querySelector('.pageNo')?.value === n, String(number))
    await pdf.hover()
    await p.mouse.wheel(0, 100)
    await pageIs(2)
    await p.mouse.wheel(0, 100)
    await p.waitForTimeout(100)
    assert.equal(await pdfWidth(), initial)
    assert.equal(await el('.pageNo').inputValue(), '2')
    await p.mouse.wheel(0, -100)
    await pageIs(1)
    await p.mouse.wheel(0, -100)
    await p.waitForTimeout(100)
    assert.equal(await pdfWidth(), initial)
    await p.mouse.move(110, 525)
    await p.mouse.wheel(0, 120)
    await p.waitForFunction(
      (w) => document.querySelector('.node.pdf').getBoundingClientRect().width < w,
      initial,
    )
    await pageIs(1)
    await key('Escape')
    await p.locator('.pageNo').waitFor({ state: 'detached' })
    const smaller = await pdfWidth()
    await pdf.hover()
    await p.mouse.wheel(0, 100)
    await p.waitForFunction(
      (w) => document.querySelector('.node.pdf').getBoundingClientRect().width < w,
      smaller,
    )
    await pdf.click()
    await pageIs(1)
    await p.waitForFunction(() => {
      const c = document.querySelector('.pdfPage canvas')
      return c && c.height >= c.getBoundingClientRect().height * 1.8
    })
    console.log('PASS selected PDF hover, page boundaries, unselected zoom and smaller preview')
    if (web) {
      const oneBook = await download(p, () => key('Control+s'))
      const phone = await launch(true, true)
      await phone
        .locator('input[accept=".goref"]')
        .setInputFiles([{ name: 'book.goref', mimeType: 'application/octet-stream', buffer: oneBook }])
      await phone.locator('.node.pdf canvas').waitFor()
      assert.equal(await phone.locator('.toolSetup,.rail').count(), 0)
      await phone.locator('.node.pdf canvas').tap({ position: { x: 24, y: 24 } })
      await phone.locator('.phonePages button').last().tap()
      assert.match(await phone.locator('.phonePages').innerText(), /2 \/ 2/)
      await shot(phone, 'phone-pdf')
      await phone.setViewportSize({ width: 1024, height: 768 })
      await phone.locator('.rail').waitFor()
      await phone.locator('.node.pdf canvas').tap({ position: { x: 24, y: 24 } })
      assert.equal(await phone.locator('.pageNo').inputValue(), '2')
      await phone.close()
      console.log('PASS phone PDF navigation')
    }
    await use('下一頁')
    assert.equal(await el('.pageNo').inputValue(), '2')
    await p.waitForTimeout(200)
    await shot(p, 'pdf-' + web)
    await key('Control+d')
    await p.waitForFunction(() => document.querySelectorAll('.node.pdf').length === 2)
    await use('上一頁')
    await use('擷取為圖片')
    await el('.node.image img').first().waitFor()
    await addFiles([{ name: 'sample.md', mimeType: 'text/markdown', buffer: Buffer.from('# Hello') }])
    await el('.mdPage h1').waitFor()
    const data = await download(p, () => key('Control+s'))
    const { items, assets } = parse(data)
    assert.deepEqual(
      items
        .filter((i) => i.kind === 'pdf')
        .map((i) => i.page)
        .sort(),
      [1, 1],
    )
    assert.equal(Object.values(assets).filter((i) => i.name.endsWith('.pdf')).length, 1)
    const tree = items.find((i) => i.kind === 'mindmap').topics
    assert.equal(tree[1].folded, true)
    assert.equal(tree[3].label, '細節')
    assert.equal(tree[2].parent, 1)
    assert.equal(tree[1].label, '第一個節點')
    assert.equal(items.filter((i) => i.kind === 'markdown').length, 2)
    console.log('PASS multi-page PDF, shared source, capture, import .md, save .goref')
    {
      await el('#menu0').click()
      const copy = await download(p, () => p.getByRole('menuitem', { name: /舊版相容/ }).click())
      assert.ok(parse(copy).items.every((i) => i.kind === 'image'))
      console.log('PASS compatible project export')
    }
    return data
  } catch (e) {
    await shot(p, 'fail-' + web)
    console.log((await el('body').innerText()).slice(-420))
    throw e
  } finally {
    await p.close()
  }
}
async function checkQuickPosition(web) {
  const p = await launch(web, false, true)
  const bar = p.locator('.quickWrap')
  const key = (name) => p.keyboard.press(name)
  const press = (name) => {
    const button = bar.getByRole('button', { name, exact: true })
    return web ? button.tap() : button.click()
  }
  try {
    await p.locator('.empty').waitFor()
    await p.locator('input[type=file][multiple]').setInputFiles(
      ['海岸', '燈塔', '窗光'].map((title) => ({
        name: title + '.md',
        mimeType: 'text/markdown',
        buffer: Buffer.from('# ' + title),
      })),
    )
    await p.locator('.node.markdown h1').nth(2).waitFor()
    await key('Control+a')
    const horizontal = bar.getByRole('button', { name: '水平排列', exact: true })
    await horizontal.waitFor()
    const initial = await horizontal.boundingBox()
    for (const layout of ['垂直排列', '水平排列', '網格排版', '瀑布流', '等高拼排']) {
      await press(layout)
      assert.deepEqual(await horizontal.boundingBox(), initial, layout)
    }
    await key('Escape')
    await key('Control+0')
    await key('t')
    await p.mouse.click(442, 380)
    await p.keyboard.insertText('Test')
    await key('Control+Enter')
    const text = p.locator('.node.text.selected')
    await text.waitFor()
    const size = bar.getByRole('spinbutton', { name: '文字大小' })
    const field = await size.boundingBox()
    const old = await text.boundingBox()
    await size.fill('64')
    await size.press('Enter')
    assert.ok((await text.boundingBox()).width > old.width)
    assert.deepEqual(await size.boundingBox(), field)
    await key('Shift+ArrowRight')
    const before = await bar.boundingBox()
    const current = await text.boundingBox()
    assert.ok(Math.abs(current.x - old.x - 10) < 1)
    assert.ok(Math.abs(before.x + before.width / 2 - current.x - current.width / 2) < 1)
    await p.mouse.move(current.x + 12, current.y + 14)
    await p.mouse.down()
    await p.mouse.move(current.x + 72, current.y + 64, { steps: 5 })
    await p.mouse.up()
    await bar.waitFor()
    const moved = await bar.boundingBox()
    assert.ok(Math.abs(moved.x - before.x - 60) < 1 && Math.abs(moved.y - before.y - 50) < 1)
    const handle = await p.locator('.corner.c3').boundingBox()
    await p.mouse.move(handle.x + 3, handle.y + 3)
    await p.mouse.down()
    await p.mouse.move(handle.x + 73, handle.y + 43, { steps: 5 })
    await p.mouse.up()
    await bar.waitFor()
    assert.ok((await bar.boundingBox()).x > moved.x + 5)
    console.log('PASS', web ? 'tablet' : 'desktop', 'QuickBar pinning, automatic fit, nudge, drag, resize')
  } finally {
    await p.close()
  }
}
async function checkNotePaste(web) {
  const p = await launch(web, false, true)
  const paste = (types, target = '.board') =>
    p.locator(target).first().evaluate((el, types) => {
      const data = new DataTransfer()
      for (const [type, value] of Object.entries(types)) data.setData(type, value)
      return el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }))
    }, types)
  try {
    await p.locator('.empty').waitFor()
    await p.mouse.move(500, 386)
    const note = p.locator('.node.markdown')
    const source = '# 海岸\n\n- [x] **構圖**\n- 光影\n\n[參考](https://youtu.be/abcdefghijk)'
    await paste({
      'text/plain': source.replaceAll('\n', '\r\n'),
      'text/html': '<a href="https://youtu.be/abcdefghijk">參考</a>',
    })
    await note.locator('strong').waitFor()
    assert.equal(await note.locator('h1').innerText(), '海岸')
    await note.locator('.mdLines span').first().waitFor()
    assert.equal((await note.boundingBox()).width, 720)
    assert.equal(await p.locator('.node.text, .node.video, .node.link').count(), 0)
    await p.keyboard.press('Control+z')
    await note.waitFor({ state: 'detached' })
    assert.equal(await p.evaluate(() => CSS.highlights.has('goref-note-ink')), false)
    await p.keyboard.press('Control+y')
    await note.locator('strong').waitFor()
    await note.click()
    await p.getByRole('button', { name: '編輯 Markdown', exact: true }).first().click()
    const input = p.locator('textarea.mdInput')
    assert.equal(await input.inputValue(), source)
    assert.equal(await paste({ 'text/plain': '# 只貼到編輯器' }, 'textarea.mdInput'), true)
    assert.equal(await note.count(), 1)
    await input.fill(source + '\n\n## 修改')
    await p.getByRole('button', { name: '套用', exact: true }).first().click()
    await note.locator('h2').waitFor()
    await paste({ 'text/markdown': '沒有標記的筆記', 'text/plain': 'fallback' })
    await note.filter({ hasText: '沒有標記的筆記' }).waitFor()
    await paste({ 'text/plain': '普通文字\n第二行' })
    await p.locator('.node.text').waitFor()
    const { items } = parse(await download(p, () => p.keyboard.press('Control+s')))
    assert.deepEqual(items.map((a) => a.kind), ['markdown', 'markdown', 'text'])
    assert.equal(items[0].text, source + '\n\n## 修改')
    assert.equal(items[0].noteWidth, 720)
    assert.equal(items[1].text, '沒有標記的筆記')
    assert.equal(items[2].text, '普通文字\n第二行')
    console.log('PASS', web ? 'tablet' : 'desktop', 'Markdown paste, editor, undo, save and plain text')
  } finally {
    await p.close()
  }
}
async function checkNoteSize(web) {
  const p = await launch(web, false, true)
  const save = () => download(p, () => p.keyboard.press('Control+s'))
  try {
    await p.locator('.empty').waitFor()
    const node = p.locator('.node.markdown')
    const scale = () =>
      node.locator('.mdScale').evaluate((el) => el.getBoundingClientRect().width / el.offsetWidth)
    const drag = async (dx, dy, edge) => {
      if (edge) await p.keyboard.down('Alt')
      const handle = edge ? p.locator('.cropEdges [data-edge="' + edge + '"]') : p.locator('.corner.c3')
      const r = await handle.boundingBox()
      const x = r.x + r.width / 2,
        y = r.y + r.height / 2
      await p.mouse.move(x, y)
      await p.mouse.down()
      await p.mouse.move(x + dx, y + dy, { steps: 5 })
      await p.mouse.up()
      if (edge) await p.keyboard.up('Alt')
    }
    await p.locator('input[type=file][multiple]').setInputFiles([
      {
        name: '短文.md',
        mimeType: 'text/markdown',
        buffer: Buffer.from('# 海岸\n\n筆記'),
      },
    ])
    await node.locator('h1').waitFor()
    let r = await node.boundingBox()
    assert.equal(r.width, 720)
    assert.equal(r.height, 144)
    await drag(-160, 0, 'e')
    let now = await node.boundingBox()
    assert.equal(now.width, 560)
    assert.equal(now.height, 144)
    assert.equal(now.x, r.x)
    assert.equal(await scale(), 1)
    await drag(0, 86, 's')
    now = await node.boundingBox()
    assert.equal(now.width, 560)
    assert.equal(now.height, 230)
    const data = await save()
    const [a] = parse(data).items
    assert.equal(a.noteWidth, 560)
    const reopened = await launch(!web, false, true)
    await reopened
      .locator('input[accept=".goref"]')
      .setInputFiles([{ name: 'note.goref', mimeType: 'application/octet-stream', buffer: data }])
    await reopened.locator('.mdPage h1').waitFor()
    assert.equal(await reopened.locator('.mdScale').evaluate((el) => el.offsetWidth), 560)
    await reopened.close()
    await p.keyboard.press('Control+a')
    await p.keyboard.press('Delete')
    await p.locator('.empty').waitFor()
    await p.locator('#menu1').click()
    await p.getByRole('menuitem', { name: '其他工具' }).click()
    await p.getByRole('menuitem', { name: '新增 Markdown' }).click()
    await p.mouse.click(500, 380)
    const table =
      '|線索|篇號|畫面裡的變化|\n|---|---|---|\n' +
      Array.from(
        { length: 140 },
        (_, i) =>
          '|第 ' + (i + 1) + ' 列|002 → 018 → 037 → 062|一個人拿兩個，兩個人拿三個。最後一格用同一個鏡位。|',
      ).join('\n')
    // Mixed blocks exercise native checkbox metrics and line wrapping. Even
    // a tiny change in block height can displace a table far down the note.
    const section = [
      '## New',
      '海岸'.repeat(14) + '1',
      '> 燈塔 **Light**',
      '- [x] 草稿\n- [ ] second pass',
      '---',
    ].join('\n\n')
    await p.locator('textarea.mdInput').fill((section + '\n\n').repeat(60) + table)
    await p.getByRole('button', { name: '套用', exact: true }).first().click()
    await node.locator('h2').nth(30).waitFor({ state: 'attached' })
    await node.click()
    r = await node.boundingBox()
    assert.equal(r.width, 420)
    assert.equal(r.height, 320)
    await drag(-65, -42, 'nw')
    now = await node.boundingBox()
    assert.equal(now.width, 485)
    assert.equal(now.height, 362)
    assert.equal(now.x + now.width, r.x + r.width)
    assert.equal(now.y + now.height, r.y + r.height)
    assert.equal(await scale(), 1)
    const note = node.locator('.mdPage')
    const anchor = () => note.evaluate((el) => el.querySelectorAll('h2')[30].offsetTop - el.scrollTop)
    await note.evaluate((el) => (el.scrollTop = el.querySelectorAll('h2')[30].offsetTop - 4))
    await drag(52, 42)
    assert.ok((await scale()) > 1)
    assert.ok(Math.abs((await anchor()) - 4) < 2)
    assert.equal(await node.locator('.mdScale').evaluate((el) => el.offsetWidth), 485)
    assert.ok(
      Math.abs((await node.locator('.mdPage').boundingBox()).width - (await node.boundingBox()).width) < 1,
    )
    await p.keyboard.press('Control+z')
    await p.waitForFunction(() => document.querySelector('.mdPage').getBoundingClientRect().width === 485)
    assert.equal(await scale(), 1)
    assert.ok(Math.abs((await anchor()) - 4) < 2)
    await p.mouse.move(105, 575)
    await p.mouse.wheel(0, 145)
    await p.waitForFunction(() => document.querySelector('.mdScale').getBoundingClientRect().width < 480)
    const sample = () =>
      note.evaluate((page) => {
        const r = page.querySelectorAll('h2')[30].getBoundingClientRect()
        return { zoom: page.getBoundingClientRect().width / page.offsetWidth, x: r.x, y: r.y, w: r.width }
      })
    const small = await sample()
    assert.ok(small.zoom < 1 && small.zoom > 0.5)
    await p.waitForTimeout(240)
    assert.deepEqual(await sample(), small)
    assert.ok(Math.abs((await anchor()) - 4) < 2)
    // A table is a single reading block. Pinning its top alone cannot prevent
    // small rounding errors accumulating across the rows above the viewport.
    await p.locator('.percent').click()
    await note.evaluate((page) => {
      const row = page.querySelectorAll('tbody tr')[69]
      page.scrollTop += row.getBoundingClientRect().top - page.getBoundingClientRect().top - 6
    })
    const reading = () =>
      note.evaluate((page) => {
        const r = page.getBoundingClientRect()
        const rows = [...page.querySelectorAll('tbody tr')]
        const row = rows[69]
        const visible = rows.filter((el) => {
          const cell = el.getBoundingClientRect()
          return cell.top < r.bottom && cell.bottom > r.top
        })
        // Preserve half-pixel offsets instead of rounding 5.49999 and 5.5
        // to different whole pixels after applying the inverse transform.
        const offset = ((row.getBoundingClientRect().top - r.top) * page.offsetWidth) / r.width
        return {
          first: visible[0].rowIndex,
          last: visible.at(-1).rowIndex,
          offset: Math.round(offset * 100) / 100,
          columns: [...row.cells].map((cell) => cell.offsetWidth),
          height: page.scrollHeight,
          scroll: page.scrollTop,
          density: getComputedStyle(page.parentElement).zoom,
        }
      })
    const initial = await reading()
    assert.ok(Math.abs(initial.offset - 6) < 1)
    const card = await node.boundingBox()
    const clientX = card.x + card.width / 2,
      clientY = card.y + card.height / 2
    for (const [steps, deltaY, expected] of [
      [1, 170, 0.75],
      [2, 140, 0.46],
      [5, -100, 1.09],
      [2, -170, 1.94],
      [2, -170, 3.46],
      [2, -170, 6.17],
      [6, 170, 1.09],
      [5, 100, 0.46],
      [2, -140, 0.75],
    ]) {
      for (let i = 0; i < steps; i++) {
        await p.locator('.board').dispatchEvent('wheel', { clientX, clientY, deltaY })
      }
      await p.waitForTimeout(240)
      assert.ok(Math.abs((await scale()) - expected) < 0.02)
      assert.deepEqual(await reading(), initial)
      if (expected < 1.25) {
        // The final text must be native-sized, anchored to the visible table
        // row, and bounded by the viewport even for hundreds of rows.
        const ink = node.locator('.mdLines')
        await ink.locator('span').first().waitFor()
        const painted = await ink.evaluate((layer) => ({
          zoom: Number(layer.style.zoom),
          count: layer.childElementCount,
          top: layer.getBoundingClientRect().top,
          inert: layer.inert,
        }))
        assert.ok(Math.abs(painted.zoom - (await scale())) < 0.001)
        assert.ok(painted.inert && painted.count < 140)
        assert.ok(Math.abs(painted.top - (await note.boundingBox()).y) < 1)
        const body = (await ink.textContent()).replaceAll(/\s/g, '')
        assert.ok(body.includes('第70列') && !body.includes('第1列'))
      } else {
        assert.equal(await node.locator('.mdLines span').count(), 0)
      }
      if (expected === 0.75 || expected > 3) {
        // Sample inside the table, away from selection handles and the
        // scrollbar. Light grid lines cannot pass the contrast threshold.
        assert.equal(await note.evaluate((page) => getComputedStyle(page).textRendering), 'auto')
        const clip = { x: Math.round(clientX) - 130, y: Math.round(clientY) - 90, width: 260, height: 180 }
        const pixels = await sharp(await p.screenshot({ clip, scale: 'css' })).greyscale().raw().toBuffer()
        let edges = 0
        for (let i = clip.width; i < pixels.length; i++) {
          if (Math.abs(pixels[i] - pixels[i - clip.width]) > 115) edges++
        }
        assert.ok(edges > 50, 'Blurred Markdown glyphs after zoom: ' + edges + ' sharp edges')
      }
    }
    console.log(
      'PASS',
      web ? 'web' : 'desktop',
      'import size, Alt resize, stable table zoom, reading position, undo and cross-build reopen',
    )
  } finally {
    await p.close()
  }
}
// A visible Markdown note triggers the shared zoom transform even on small
// boards. Check intermediate frames, since the settled layout can look fine.
async function checkBoxZoom(p) {
  const result = await p.locator('.inlineBox').evaluate(async (panel) => {
    const board = panel.closest('.board')
    const folder = board.querySelector('.node.box')
    const child = board.querySelector('.node.markdown')
    const start = folder.getBoundingClientRect()
    const area = panel.getBoundingClientRect()
    const content = child.getBoundingClientRect()
    let drift = 0,
      smallest = 1
    function sample() {
      const box = folder.getBoundingClientRect()
      const scale = box.width / start.width
      smallest = Math.min(smallest, scale)
      for (const [element, initial] of [
        [panel, area],
        [child, content],
      ]) {
        const r = element.getBoundingClientRect()
        drift = Math.max(
          drift,
          Math.abs(r.x - box.x - (initial.x - start.x) * scale),
          Math.abs(r.y - box.y - (initial.y - start.y) * scale),
          Math.abs(r.width - initial.width * scale),
          Math.abs(r.height - initial.height * scale),
        )
      }
    }
    for (let i = 0; i < 12; i++) {
      board.dispatchEvent(
        new WheelEvent('wheel', {
          bubbles: true,
          cancelable: true,
          clientX: start.x + start.width / 2,
          clientY: start.y + start.height / 2,
          deltaY: i < 6 ? 100 : -100,
        }),
      )
      await new Promise((resolve) => requestAnimationFrame(resolve))
      sample()
    }
    await new Promise((resolve) => setTimeout(resolve, 220))
    sample()
    return { drift, smallest }
  })
  assert.ok(result.smallest < 0.5 && result.drift < 1, JSON.stringify(result))
}
async function checkBoxDocument(web, kind) {
  const p = await launch(web, false, true)
  const key = (k) => p.keyboard.press(k)
  try {
    await p.locator('.empty').waitFor()
    await key('b')
    await p.mouse.click(252, 164)
    await p.locator('.folderFront input').fill('分鏡與筆記')
    await key('Enter')
    const box = p.locator('.node.box')
    await box.click({ button: 'right' })
    await p.getByRole('menuitem', { name: '進入 Box' }).click()
    const trail = p.locator('.boxTrail button').first()
    await trail.waitFor()
    const md = kind === 'markdown'
    const sample = await b.newPage()
    await sample.setContent('<p>Page 1</p><p style="break-before:page">Page 2</p>')
    const file = md
      ? {
          name: 'note.md',
          mimeType: 'text/markdown',
          buffer: Buffer.from('# Note\n\n' + '海岸\n\n'.repeat(40)),
        }
      : { name: 'note.pdf', mimeType: 'application/pdf', buffer: await sample.pdf({ format: 'A5' }) }
    await sample.close()
    await p.locator('input[type=file][multiple]').setInputFiles([file])
    const node = p.locator('.node.' + kind)
    const content = node.locator(md ? '.mdPage h1' : '.pdfPage canvas')
    await content.waitFor()
    await trail.click()
    await box.dblclick()
    await content.waitFor()
    await p.mouse.click(966, 630)
    if (md) {
      await checkBoxZoom(p)
      const note = node.locator('.mdPage')
      const thumb = () => note.evaluate((el) => getComputedStyle(el).scrollbarColor)
      const idle = await thumb()
      await node.hover()
      const { width } = await node.boundingBox()
      await p.mouse.wheel(0, 100)
      await p.waitForFunction(
        (w) => document.querySelector('.mdPage').getBoundingClientRect().width < w,
        width,
      )
      assert.equal(await note.evaluate((el) => el.scrollTop), 0)
      await node.click()
      assert.notEqual(await thumb(), idle)
      await p.mouse.wheel(0, 112)
      await p.waitForFunction(() => document.querySelector('.mdPage').scrollTop > 0)
      const top = await note.evaluate((el) => el.scrollTop)
      assert.ok(Math.abs(top - 112) < 1, 'Document density must not slow down wheel scrolling')
      await p.mouse.click(966, 630)
      assert.equal(await thumb(), idle)
      assert.equal(await note.evaluate((el) => el.scrollTop), top)
    }
    const start = await node.boundingBox()
    const x = Math.round(start.x + start.width / 2)
    const y = Math.round(start.y + start.height / 3)
    const shifted = async (dx, dy) => {
      const r = await node.boundingBox()
      assert.ok(Math.abs(r.x - start.x - dx) < 1 && Math.abs(r.y - start.y - dy) < 1, JSON.stringify(r))
    }
    const cdp = await p.context().newCDPSession(p)
    const touch = (type, ...touchPoints) =>
      cdp.send('Input.dispatchTouchEvent', { type: 'touch' + type, touchPoints })
    if (web) {
      await p.touchscreen.tap(x, y)
      await p.waitForTimeout(360)
      await touch('Start', { x, y })
    } else {
      await p.mouse.move(x, y)
      await p.mouse.down()
    }
    for (const d of [16, 44, 76]) {
      if (web) await touch('Move', { x: x + d, y: y + d / 2 })
      else await p.mouse.move(x + d, y + d / 2)
      await p.evaluate(() => new Promise((resolve) => requestAnimationFrame(resolve)))
      await shifted(d, d / 2)
    }
    // Exercise release between preview frames with a distinct final coordinate.
    if (web) await touch('End')
    else
      await cdp.send('Input.dispatchMouseEvent', {
        type: 'mouseReleased',
        x: x + 84,
        y: y + 42,
        button: 'left',
      })
    await cdp.detach()
    await p.locator('.board.moveItem').waitFor({ state: 'detached' })
    await shifted(web ? 76 : 84, web ? 38 : 42)
    assert.equal(await node.getAttribute('data-parent'), await box.getAttribute('data-item'))
    await key('Control+z')
    await shifted(0, 0)
    await download(p, () => key('Control+s'))
    await node.click()
    if (md) {
      await node.locator('.mdPage').evaluate((el) => (el.scrollTop = el.querySelectorAll('p')[8].offsetTop))
      await p.waitForFunction(() => document.querySelector('.mdPage').scrollTop > 200)
    } else {
      await p.getByRole('button', { name: '下一頁', exact: true }).click()
      assert.equal(await p.locator('.pageNo').inputValue(), '2')
    }
    assert.equal(await p.locator('[role=tab][aria-selected=true] b').count(), 0)
    const verify = async (page, local) => {
      const n = page.locator('.node.' + kind)
      await n.locator(md ? 'h1' : 'canvas').waitFor()
      assert.equal(await page.locator('.node.box').getAttribute('aria-expanded'), 'true')
      if (md) {
        const position = await n
          .locator('.mdPage')
          .evaluate((el) => [el.scrollTop, el.querySelectorAll('p')[8].offsetTop])
        assert.ok(Math.abs(position[0] - (local ? position[1] : 0)) < 3, JSON.stringify(position))
      } else {
        await n.click()
        assert.equal(await page.locator('.pageNo').inputValue(), local ? '2' : '1')
      }
    }
    await box.dblclick()
    await node.waitFor({ state: 'detached' })
    await box.dblclick()
    await verify(p, true)
    const pending = p.waitForEvent('download')
    await key('Control+s')
    const d = await pending
    const buffer = await readFile(await d.path())
    const saved = parse(buffer).items
    assert.ok(saved.find((a) => a.kind === 'box').expandedBounds)
    assert.equal(saved.find((a) => a.kind === kind).page, md ? undefined : 1)
    assert.doesNotMatch(JSON.stringify(saved), /notePosition|scrollTop|playhead/)
    const project = { name: d.suggestedFilename(), mimeType: 'application/octet-stream', buffer }
    if (web) await p.locator('main[data-document=project][data-draft=saved]').waitFor()
    await p.reload()
    if (!web) await p.locator('input[accept=".goref"]').setInputFiles(project)
    await verify(p, true)
    const other = await launch(!web, false, true)
    await other.locator('input[accept=".goref"]').setInputFiles(project)
    await verify(other, false)
    await other.close()
    console.log(
      'PASS',
      web ? 'tablet' : 'desktop',
      kind,
      'inline Box drag, undo, saved expansion and local-only reading',
    )
  } finally {
    await p.close()
  }
}
async function checkGuideAndExtraction(web) {
  const p = await launch(web, false, true)
  const key = (k) => p.keyboard.press(k)
  const label = (name) => p.getByLabel(name, { exact: true }).first()
  try {
    await p.locator('.empty').waitFor()
    await key('F1')
    const guide = p.locator('.controlsGuide')
    await guide.locator('.keys').waitFor()
    assert.equal(await guide.locator('.gesture svg').count(), 15)
    assert.doesNotMatch(await p.locator('dialog').innerText(), /第三方授權|拖入檔案/)
    await shot(p, 'guide-' + web)
    await p.setViewportSize({ width: 768, height: 1024 })
    assert.equal(await guide.locator('.gestures').isVisible(), web)
    await guide.locator('.guideSwitch button').first().click()
    await guide.locator('.keys').waitFor()
    await guide.locator('.guideSwitch button').last().click()
    await guide.locator('.gestures').waitFor()
    await shot(p, 'guide-narrow-' + web)
    await key('Escape')
    await p.setViewportSize({ width: 1024, height: 768 })
    await key('Control+,')
    await p.getByRole('button', { name: '操作偏好' }).click()
    const size = p.getByRole('spinbutton', { name: /圖片轉色票/ })
    assert.equal(await size.inputValue(), '6')
    await size.fill('9')
    await size.press('Enter')
    assert.equal(await size.inputValue(), '9')
    await shot(p, 'palette-setting-' + web)
    await p.getByRole('button', { name: '關於', exact: true }).click()
    await p.getByRole('button', { name: '第三方授權' }).click()
    await p.waitForFunction(() =>
      document.querySelector('.legalCopy')?.innerText.includes('Third-party notices'),
    )
    await key('Escape')
    await p.locator('input[type=file][multiple]').setInputFiles('tests/media/coat.webp')
    await p.locator('.node.image img').waitFor()
    await label('從圖片擷取色票').click()
    const colors = p.locator('.node.palette.selected [data-swatch]')
    await colors.first().waitFor()
    assert.equal(await colors.count(), 9)
    await label('新增色票').click()
    await p.mouse.click(540, 550)
    assert.equal(await colors.count(), 6)
    await key('Control+,')
    await p.getByRole('button', { name: '操作偏好' }).click()
    await p.locator('.prefsTitle button').click()
    assert.equal(await size.inputValue(), '6')
    assert.equal(await p.locator('.node.palette [data-swatch]').count(), 15)
    console.log(
      'PASS',
      web ? 'tablet' : 'desktop',
      'controls guide, legal notices and image palette preferences',
    )
  } catch (e) {
    await shot(p, 'guide-error-' + web)
    throw e
  } finally {
    await p.close()
  }
}
async function checkTextZoom(web) {
  const p = await launch(web, false, true)
  try {
    await p.locator('.empty').waitFor()
    const wheel = async (n, amount) => {
      for (let i = 0; i < n; i++) await p.mouse.wheel(0, amount)
      await p.waitForTimeout(300)
    }
    await p.mouse.move(435, 355)
    // Exercise tiny canvas-sized text even with screen-sized placement now enabled by default.
    await p.keyboard.press('Control+,')
    await p.getByRole('button', { name: '操作偏好', exact: true }).click()
    await p.getByRole('switch', { name: '依目前縮放調整放置大小' }).click()
    await p.keyboard.press('Escape')
    await wheel(5, 190)
    await p.keyboard.press('t')
    const size = p.getByLabel('文字大小', { exact: true })
    await size.fill('54')
    await size.press('Enter')
    await p.mouse.click(435, 355)
    await p.locator('.draft').waitFor()
    await p.keyboard.insertText('hello')
    await p.keyboard.press('Control+Enter')
    const node = p.locator('.node.text')
    const box = await node.boundingBox()
    assert.ok(box.height < 20)
    await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    await wheel(9, -190)
    const check = async (el) => {
      const zoom = await el.evaluate((e) => Number(getComputedStyle(e).zoom))
      assert.ok(zoom > 3 && zoom < 4)
      assert.equal(await el.evaluate((e) => getComputedStyle(e).transform), 'none')
    }
    await check(node.locator('.words'))
    const glyphs = await node.locator('.words').boundingBox()
    assert.ok(glyphs.width <= (await node.boundingBox()).width + 1)
    assert.equal(await node.evaluate((e) => getComputedStyle(e).transform), 'none')
    await shot(p, 'zoom-text-' + web)
    await node.dblclick()
    await check(p.locator('.draft'))
    console.log('PASS', web ? 'tablet' : 'desktop', 'small text creation to enlarged native text and editor')
  } finally {
    await p.close()
  }
}
async function checkTextAndPalette(web) {
  const p = await launch(web, false, true)
  const label = (name) => p.getByLabel(name, { exact: true }).first()
  const key = (k) => p.keyboard.press(k)
  try {
    await p.locator('.empty').waitFor()
    await label('新增色票').click()
    await p.mouse.move(355, 495)
    await p.locator('.placePreview').waitFor()
    assert.equal(await p.locator('.node.palette').count(), 0)
    if (web) {
      const cdp = await p.context().newCDPSession(p)
      for (const [type, points] of [
        ['Start', [{ x: 360, y: 320 }]],
        [
          'Start',
          [
            { x: 360, y: 320 },
            { x: 525, y: 320 },
          ],
        ],
        [
          'Move',
          [
            { x: 330, y: 320 },
            { x: 555, y: 320 },
          ],
        ],
        ['End', []],
      ])
        await cdp.send('Input.dispatchTouchEvent', { type: 'touch' + type, touchPoints: points })
      await cdp.detach()
      assert.equal(await p.locator('.node.palette').count(), 0)
      await p.touchscreen.tap(355, 495)
    } else await p.mouse.click(355, 495)
    const swatch = await p.locator('.node.palette').boundingBox()
    assert.ok(
      Math.abs(swatch.x + swatch.width / 2 - 355) < 1 && Math.abs(swatch.y + swatch.height / 2 - 495) < 1,
    )
    await p.mouse.click(635, 595, { button: 'right' })
    await p.getByRole('menuitem', { name: '新增色票', exact: true }).click()
    const second = await p.locator('.node.palette.selected').boundingBox()
    assert.ok(
      Math.abs(second.x + second.width / 2 - 635) < 1 && Math.abs(second.y + second.height / 2 - 595) < 1,
    )
    await key('t')
    await p.mouse.click(220, 275)
    await p.keyboard.insertText('海岸線與燈塔')
    await p.locator('.draft').evaluate((el) => {
      const n = el.firstChild
      window.getSelection().setBaseAndExtent(n, 0, n, 3)
    })
    await p.waitForTimeout(80)
    for (const name of ['粗體', '斜體', '底線', '文字陰影']) {
      if (web) await label(name).tap()
      else await label(name).click()
    }
    await key('Control+Enter')
    await p.locator('.node.text').waitFor()
    await shot(p, 'text-styles-' + web)
    if (web) {
      await p.setViewportSize({ width: 768, height: 1024 })
      await p.waitForFunction(() => {
        const bar = document.querySelector('.quickWrap')?.getBoundingClientRect()
        const rail = document.querySelector('.rail')?.getBoundingClientRect()
        return bar && rail && bar.left > rail.right && bar.right <= innerWidth
      })
      await shot(p, 'text-portrait')
      await p.setViewportSize({ width: 1024, height: 768 })
    }
    async function check(page) {
      const styles = await page.locator('.node.text .words span').evaluateAll((nodes) =>
        nodes.map((n) => {
          const s = getComputedStyle(n)
          return [n.textContent, s.fontWeight, s.fontStyle, s.textDecorationLine, s.textShadow !== 'none']
        }),
      )
      assert.deepEqual(styles, [
        ['海岸線', '700', 'italic', 'underline', true],
        ['與燈塔', '500', 'normal', 'none', false],
      ])
    }
    await check(p)
    await key('t')
    assert.equal(await label('文字陰影').getAttribute('aria-pressed'), 'true')
    await key('Escape')
    const data = await download(p, () => key('Control+s'))
    const other = await launch(!web, false, true)
    await other
      .locator('input[accept=".goref"]')
      .setInputFiles({ name: 'styles.goref', mimeType: 'application/octet-stream', buffer: data })
    await other.locator('.node.text').waitFor()
    await check(other)
    await other.close()
    console.log('PASS', web ? 'tablet' : 'desktop', 'palette placement, text styles and cross-build save')
  } catch (e) {
    await shot(p, 'fail-text-' + web)
    throw e
  } finally {
    await p.close()
  }
}
try {
  for (const web of [true, false]) {
    await checkNotePaste(web)
    await checkGuideAndExtraction(web)
    await checkTextZoom(web)
    await checkQuickPosition(web)
    await checkNoteSize(web)
    for (const kind of ['markdown', 'pdf']) await checkBoxDocument(web, kind)
    await checkTextAndPalette(web)
    const data = await run(web)
    const p = await launch(!web)
    await p.locator('.toolSetup').waitFor()
    await p.keyboard.press('Escape')
    await p
      .locator('input[accept=".goref"]')
      .setInputFiles([{ name: 'test.goref', mimeType: 'application/octet-stream', buffer: data }])
    await p.locator('.node.mindmap').waitFor()
    assert.equal(await p.locator('.node.mindmap [data-topic]').count(), 2)
    await p.locator('.node.pdf canvas').first().waitFor()
    await p.locator('.mdPage strong').waitFor()
    await p.close()
    console.log('PASS cross-build reopen')
  }
  assert.deepEqual(errors, [])
} finally {
  await b.close()
}
