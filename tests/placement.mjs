import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { localBuild } from './webFixture.mjs'

const browser = await chromium.launch(
  process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : { channel: 'msedge' },
)
const p = await browser.newPage({ viewport: { width: 1240, height: 840 } })
const errors = []
p.on('pageerror', (e) => errors.push(e.message))
p.setDefaultTimeout(6000)
const find = (selector) => p.locator(selector)
const button = (name) => p.getByRole('button', { name, exact: true })
const key = (k) => p.keyboard.press(k)
const click = (x, y) => p.mouse.click(x, y)
const toggle = (name) => p.getByRole('switch', { name, exact: true })
const launch = async () => {
  await p.goto('http://localhost/')
  await find('.stage:not([inert]) .empty').waitFor()
}
const checkSize = async (selector, width, height) => {
  const el = find(selector).last()
  await el.waitFor()
  const r = await el.boundingBox()
  assert.ok(Math.abs(r.width - width) <= 1 && Math.abs(r.height - height) <= 1, selector + JSON.stringify(r))
}
const shot = (name) => process.env.SHOTS && p.screenshot({ path: process.env.SHOTS + '/' + name + '.png' })
try {
  await localBuild(p)
  await p.addInitScript(() => {
    if (!localStorage.getItem('goref-preferences'))
      localStorage.setItem(
        'goref-preferences',
        JSON.stringify({
          language: 'zh-TW',
          blank: true,
          shortcuts: { palette: 'U', markdown: 'M', mindmap: 'Q' },
        }),
      )
  })
  await launch()
  await key('t')
  const font = find('.fontChoice .choice')
  const load = button('載入本機字型')
  await font.click()
  if (await p.evaluate(() => typeof window.queryLocalFonts === 'function')) {
    await p.context().grantPermissions([], { origin: 'http://localhost' })
    await load.click()
    await find('.fontMenu [role=status]').waitFor()
    await find('[data-font=Arial]').waitFor()
    await p.context().grantPermissions(['local-fonts'], { origin: 'http://localhost' })
    await load.click()
    await load.waitFor({ state: 'hidden', timeout: 20000 })
    const families = await find('[data-font]').evaluateAll((els) => els.map((el) => el.dataset.font))
    assert.ok(families.length > 7)
    assert.equal(families.length, new Set(families).size)
    await shot('font-list')
    const last = families.at(-1)
    await find('.fontMenu input').fill(last)
    await find('[data-font]').last().click()
    assert.equal(await font.innerText(), last)
    await font.click()
    assert.equal(await load.count(), 0)
    await p.reload()
    await find('.stage:not([inert]) .empty').waitFor()
    await key('t')
    await font.click()
    await find('[data-font]')
      .nth(families.length - 1)
      .waitFor({ state: 'attached', timeout: 20000 })
    assert.equal(await load.count(), 0)
    console.log('Local font access, denial, retry, search, deduplication and selection passed')
  }
  await key('Escape')
  await key('v')
  await find('.percent + button').click()
  await find('.percent + button').click()
  assert.equal(await find('.percent').innerText(), '144%')
  await button('便條紙').click()
  await click(220, 250)
  await checkSize('.draft', 112, 56)
  await p.keyboard.insertText('春天')
  await key('Enter')
  await p.keyboard.insertText('夏天')
  await key('Control+Enter')
  await find('.node.text').waitFor()
  assert.equal(await find('.node .stickyPaper').innerText(), '春天\n夏天')
  await key('v')
  await find('.percent').click()
  const width = (await find('.node.text').boundingBox()).width
  assert.ok(Math.abs(width - 112 / 1.44) < 1)
  for (const k of ['a', 'l', 'r']) {
    await key(k)
    await click(250, 465)
    await p.mouse.move(610, 610)
    await find('.connectionPreview path').first().waitFor()
    await key('Escape')
    await find('.connectionPreview').waitFor({ state: 'hidden' })
    await click(250, 465)
    await p.mouse.move(610, 610)
    await p.mouse.click(610, 610, { button: 'right' })
    await find('.connectionPreview').waitFor({ state: 'hidden' })
    await click(250, 465)
    await click(610, 610)
    assert.equal(await find('.node.shape').count(), 1)
    await key('Control+z')
    assert.equal(await find('.node.shape').count(), 0)
  }
  await key('v')
  await find('.zoom button').first().click()
  assert.equal(await find('.percent').innerText(), '83%')
  for (const [k, kind, w, h] of [
    ['u', 'palette', 300, 48],
    ['m', 'markdown', 420, 320],
    ['q', 'mindmap', 495.6, 67.2],
    ['b', 'box', 200, 132],
  ]) {
    await key(k)
    await p.mouse.move(554, 445)
    await checkSize(k === 'b' ? '.boxPreview' : '.placePreview', w, h)
    await click(554, 445)
    if (k === 'm') await key('Control+Enter')
    if (k === 'q') await key('Escape')
    if (k === 'b') await key('Enter')
    await checkSize('.node.' + kind, w, h)
    await key('v')
    await key('Control+z')
  }
  await key('Control+,')
  await button('操作偏好').click()
  const newline = toggle('Enter 換行'),
    scale = toggle('依目前縮放調整放置大小')
  assert.equal(await newline.isChecked(), true)
  assert.equal(await scale.isChecked(), true)
  await shot('new-settings')
  await newline.click()
  await scale.click()
  await key('Escape')
  await button('便條紙').click()
  await click(720, 340)
  await checkSize('.draft', 112 / 1.2, 56 / 1.2)
  await p.keyboard.insertText('秋天')
  await key('Shift+Enter')
  await p.keyboard.insertText('冬天')
  await key('Enter')
  await find('.draft').waitFor({ state: 'detached' })
  assert.equal(await find('.node .stickyPaper').last().innerText(), '秋天\n冬天')
  await key('v')
  await key('Control+,')
  await button('操作偏好').click()
  assert.equal(await scale.isChecked(), false)
  assert.equal(await newline.isChecked(), false)
  await button('還原此頁預設值').click()
  assert.equal(await scale.isChecked(), true)
  assert.equal(await newline.isChecked(), true)
  assert.deepEqual(errors, [])
  console.log('Click placement, cancellation, zoom, newlines, settings and reset passed')
} catch (e) {
  console.log(errors)
  await shot('placement-failure')
  throw e
} finally {
  await browser.close()
}
