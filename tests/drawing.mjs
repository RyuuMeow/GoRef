import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import { localBuild } from './webFixture.mjs'

const browser = await chromium.launch(
  process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : { channel: 'msedge' },
)
const page = await browser.newPage({ viewport: { width: 1250, height: 840 }, deviceScaleFactor: 2.25 })
page.setDefaultTimeout(8000)
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
const find = (query) => page.locator(query)
const button = (name) => page.getByRole('button', { name, exact: true })
const key = (k) => page.keyboard.press(k)
const click = (x, y) => page.mouse.click(x, y)
const move = (x, y) => page.mouse.move(x, y)
const drag = async (x, y, u, v) => {
  await move(x, y)
  await page.mouse.down()
  await page.mouse.move(u, v, { steps: 6 })
  await page.mouse.up()
}
const shot = (name) => process.env.SHOTS && page.screenshot({ path: process.env.SHOTS + '/' + name + '.png' })
const near = (a, b, tol = 0.03) => assert.ok(Math.abs(a - b) < tol, a + ' differs from ' + b)
const width = async (el, expected) => {
  await el.waitFor({ state: 'attached' })
  near(await el.evaluate((p) => p.getScreenCTM().a * Number(p.getAttribute('stroke-width'))), expected)
  // The SVG itself must be drawn at display size, even for nearly flat paths.
  const [viewport, rendered] = await el.evaluate((p) => {
    const svg = p.ownerSVGElement
    return [svg.clientWidth, svg.getBoundingClientRect().width]
  })
  near(viewport, rendered, 0.51)
}
const paths = find('.node.shape .stroke path:nth-child(2)')
const swatch = button('矩形底色')
const preview = find('.connectionPreview path:nth-child(2)')
const save = async () => {
  const [download] = await Promise.all([page.waitForEvent('download'), key('Control+s')])
  const data = await readFile(await download.path())
  const n = Number(data.readBigUInt64LE(data.length - 8))
  return { data, items: JSON.parse(JSON.parse(data.subarray(-8 - n, -8)).board).items }
}
try {
  await localBuild(page)
  await page.addInitScript(() => {
    if (!localStorage.getItem('goref-preferences')) {
      localStorage.setItem(
        'goref-preferences',
        JSON.stringify({
          blank: true,
          language: 'zh-TW',
          toolbar: ['rectangle', 'arrow', 'pen', 'line', 'markdown'],
        }),
      )
    }
  })
  await page.goto('http://localhost/')
  await find('.stage:not([inert]) .empty').waitFor()
  await button('便條紙').waitFor()
  await find('.percent + button').click()
  await find('.percent + button').click()
  assert.equal(await find('.percent').innerText(), '144%')
  await key('r')
  await swatch.locator('.emptyFill').waitFor()
  await swatch.click()
  await find('.pickerHex input').fill('3A84DE')
  const slider = find('.opacityBar')
  await slider.press('Home')
  await slider.press('ArrowRight')
  await slider.press('PageUp')
  await slider.press('PageUp')
  await slider.press('PageUp')
  await slider.press('PageUp')
  assert.equal(await slider.inputValue(), '41')
  await shot('fill-picker')
  await key('Enter')
  await click(320, 320)
  await page.keyboard.down('Shift')
  await move(540, 410)
  await width(preview, 3)
  assert.equal(await preview.getAttribute('fill'), '#3a84de69')
  await click(540, 410)
  await page.keyboard.up('Shift')
  await width(paths.first(), 3)
  const r = await find('.node.shape').first().boundingBox()
  near(r.width, 220, 1)
  near(r.height, 220, 1)
  await key('v')
  await click(398, 401)
  await find('.node.shape.selected').waitFor()
  await swatch.click()
  await button('無填色').click()
  assert.equal(await paths.first().getAttribute('fill'), 'none')
  await key('Escape')
  assert.equal(await paths.first().getAttribute('fill'), '#3a84de69')
  await swatch.click()
  await button('無填色').click()
  await click(1050, 700)
  await swatch.locator('.emptyFill').waitFor()
  await click(1050, 660)
  await click(415, 420)
  assert.equal(await find('.node.shape.selected').count(), 0)
  await key('Control+z')
  assert.equal(await paths.first().getAttribute('fill'), '#3a84de69')
  await key('r')
  await drag(660, 330, 855, 500)
  assert.equal(await paths.last().getAttribute('fill'), 'none')
  await width(paths.last(), 3)
  await key('p')
  await drag(720, 575, 880, 615)
  await width(find('.node.ink polyline'), 3)
  for (const [tool, y] of [
    ['a', 200],
    ['l', 250],
  ]) {
    await key(tool)
    assert.equal(await swatch.count(), 0)
    await click(380, y)
    await move(805, y)
    await width(preview, 3)
    await click(805, y)
    await width(paths.last(), 3)
  }
  await key('v')
  await click(600, 200)
  assert.equal(await find('.quick input[aria-label="線條粗細"]').inputValue(), '3')
  await click(1025, 685)
  await button('便條紙').click()
  await click(325, 645)
  // A multiline auto-sized parent is larger than an empty note in both axes.
  await page.keyboard.insertText('先從簡單的介紹開始，\n接著整理細節。')
  await key('Control+Enter')
  await key('v')
  await find('.percent').click()
  await find('.zoom button').first().click()
  await width(paths.first(), 3 / 1.44 / 1.2)
  const notes = find('.node.text .stickyPaper')
  const original = await notes.first().boundingBox()
  const sameSize = async (element) => {
    const source = await notes.first().boundingBox()
    const box = await element.boundingBox()
    near(box.width, source.width, 0.5)
    near(box.height, source.height, 0.5)
  }
  await move(original.x + original.width, original.y + original.height / 2)
  await find('.branchButton').click()
  await move(816, 636)
  await width(preview, 3 / 1.44 / 1.2)
  await sameSize(find('.connectionPreview .stickyOutline'))
  await click(816, 636)
  const draft = find('.draft.stickyPaper')
  await sameSize(draft)
  await page.keyboard.insertText('乙')
  await sameSize(draft)
  await key('Control+Enter')
  await sameSize(notes.last())
  await key('l')
  await drag(205, 670, 420, 710)
  await width(paths.last(), 3)
  await key('v')
  await key('Control+,')
  await button('操作偏好').click()
  await page.getByRole('switch', { name: '依目前縮放調整放置大小' }).click()
  await key('Escape')
  await key('l')
  await drag(205, 735, 420, 775)
  await width(paths.last(), 3 / 1.2)
  await key('v')
  const { data, items } = await save()
  const shapes = items.filter((a) => a.kind === 'shape')
  const [source, child] = items.filter((a) => a.paper)
  near(child.w, source.w)
  near(child.h, source.h)
  near(child.textScale, source.textScale)
  assert.equal(shapes[0].fill, '#3a84de69')
  assert.equal(shapes.at(-1).strokeScale, undefined)
  assert.equal(shapes.find((a) => a.noteBranch).strokeScale, items.find((a) => a.paper).textScale)
  assert.ok(shapes.every((a) => a.weight === 3))
  await shot('drawing')
  await key('Control+t')
  await find('.empty').waitFor()
  await find('input[accept=".goref"]').setInputFiles({
    name: '繪圖.goref',
    mimeType: 'application/octet-stream',
    buffer: data,
  })
  await find('.node.shape .stroke .filled').waitFor()
  assert.equal(await paths.first().getAttribute('fill'), '#3a84de69')
  // Reopening fits the board to the window, so compare in the new view.
  const reopened = await notes.first().boundingBox()
  await sameSize(notes.last())
  await notes.last().dblclick()
  await draft.waitFor()
  await key('Control+a')
  await page.keyboard.insertText('新的內容需要更多空間。'.repeat(6))
  assert.ok((await draft.boundingBox()).height > reopened.height)
  await key('Control+a')
  await page.keyboard.insertText('短句')
  await key('Control+Enter')
  await sameSize(notes.last())
  await find('[data-paper-edge=e]').dblclick()
  assert.ok((await notes.last().boundingBox()).width < reopened.width)
  assert.deepEqual(errors, [])
  console.log(
    'Zoomed stroke sizes, note inheritance, two-click square, fill, undo, selection and reopen passed',
  )
} catch (e) {
  await shot('drawing-failure')
  console.log(errors)
  throw e
} finally {
  await browser.close()
}
