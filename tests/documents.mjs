import { chromium } from 'playwright-core'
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
async function launch(web, isPhone = false) {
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
    await el('.roleChoices button').nth(2).click()
    await el('.roleChoices button').nth(3).click()
    await el('.toolSetup .primary').click()
    assert.equal(await el('.pinGroup button').count(), 13)
    await shot(p, 'config-' + web)
    await el('.toolSetup .primary').click()
    assert.equal(await el('.rail button').count(), 10)
    if (web) await el('.plusTab').click()
    await el('.rail').click({ button: 'right' })
    await use('只留選取與手掌')
    await key('Escape')
    assert.equal(await el('.rail button').count(), 2)
    await el('.board').click({ position: { x: 120, y: 140 }, button: 'right' })
    assert.equal(await p.getByRole('menuitem', { name: '新增 Markdown' }).count(), 0)
    await key('Escape')
    await el('#menu1').click()
    await p.getByRole('menuitem', { name: '其他工具' }).click()
    await p.getByRole('menuitem', { name: '新增 Markdown' }).click()
    await el('textarea.mdInput').waitFor()
    await key('Escape')
    await key('Control+z')
    await el('.rail').click({ button: 'right' })
    await use('恢復預設')
    await el('.pinGroup [aria-label="Markdown"]').click()
    await el('.pinGroup [aria-label="心智圖"]').click()
    await key('Escape')
    await use('新增 Markdown')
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
    await use('新增子節點')
    await el('.docEditor input').fill('海岸研究')
    await key('Enter')
    await key('Tab')
    await el('.docEditor input').fill('細節')
    await key('Enter')
    await shot(p, 'map-' + web)
    assert.equal(await el('.docEditor [data-topic]').count(), 4)
    await el('.docEditor [data-fold="2"]').click()
    assert.equal(await el('.docEditor [data-topic]').count(), 3)
    await key('Control+z')
    assert.equal(await el('.docEditor [data-topic]').count(), 4)
    await use('完成')
    console.log('PASS', web ? 'web' : 'desktop', 'tool setup, Markdown, mind map')
    const doc = await b.newPage()
    await doc.setContent('<h1>Page One</h1><h1 style="break-before:page">Page Two</h1>')
    const buffer = await doc.pdf({ format: 'A5' })
    await doc.close()
    await addFiles([{ name: 'sample.pdf', mimeType: 'application/pdf', buffer }])
    await el('.pdfPage canvas').waitFor()
    assert.equal(await el('.pageCount').innerText(), '/ 2')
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
      assert.equal(await phone.locator('.pageNo').inputValue(), '1')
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
      [1, 2],
    )
    assert.equal(Object.values(assets).filter((i) => i.name.endsWith('.pdf')).length, 1)
    assert.equal(items.find((i) => i.kind === 'mindmap').topics[3].label, '細節')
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
try {
  for (const web of [true, false]) {
    const data = await run(web)
    const p = await launch(!web)
    await p.locator('.toolSetup').waitFor()
    await p.keyboard.press('Escape')
    await p
      .locator('input[accept=".goref"]')
      .setInputFiles([{ name: 'test.goref', mimeType: 'application/octet-stream', buffer: data }])
    await p.locator('.node.mindmap').waitFor()
    await p.locator('.node.pdf canvas').first().waitFor()
    await p.locator('.mdPage strong').waitFor()
    await p.close()
    console.log('PASS cross-build reopen')
  }
  assert.deepEqual(errors, [])
} finally {
  await b.close()
}
