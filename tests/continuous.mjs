import assert from 'node:assert/strict'
import { chromium, webkit } from 'playwright-core'
import sharp from 'sharp'

const colors = await sharp(
  Buffer.from(
    '<svg width="480" height="320" xmlns="http://www.w3.org/2000/svg"><rect width="480" height="320" fill="#ededed"/><rect x="240" width="240" height="320" fill="#ff00ff"/></svg>',
  ),
)
  .png()
  .toBuffer()

async function check(engine, web) {
  const browser = await engine.launch(
    engine === webkit
      ? { executablePath: process.env.WEBKIT }
      : process.env.CHROMIUM
        ? { executablePath: process.env.CHROMIUM }
        : { channel: 'msedge' },
  )
  const p = await browser.newPage({ viewport: { width: 1024, height: 768 }, locale: 'zh-TW' })
  p.setDefaultTimeout(5500)
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  const label = engine.name() + (web ? '-web' : '-desktop')
  const shot = async (name) =>
    process.env.SHOTS && p.screenshot({ path: process.env.SHOTS + '/' + label + '-' + name + '.png' })
  await p.addInitScript(() => {
    if (!localStorage.getItem('goref-preferences'))
      localStorage.setItem(
        'goref-preferences',
        JSON.stringify({
          blank: true,
          language: 'zh-TW',
          shortcuts: { palette: 'U', markdown: 'M', mindmap: 'Q' },
        }),
      )
  })
  await p.route('http://localhost/**', (route) => {
    const path = new URL(route.request().url()).pathname
    return route.fulfill({ path: (web ? 'web/dist' : 'dist') + (path === '/' ? '/index.html' : path) })
  })
  const loc = (s) => p.locator(s)
  const key = (k) => p.keyboard.press(k)
  const button = (name) => p.getByRole('button', { name, exact: true })
  const tool = (name) => loc('.board.tool-' + name).waitFor()
  const latest = async (kind) => {
    const nodes = loc('.node.' + kind)
    await nodes.last().and(loc('.selected')).waitFor()
    assert.equal(await loc('.node.selected').count(), 1)
    assert.equal(await loc('[aria-label="QuickBar"]').count(), 1)
  }
  const adjust = async (name, value) => {
    await p.getByRole('spinbutton', { name, exact: true }).fill(String(value))
    await key('Enter')
  }
  const toggle = p.getByRole('switch', { name: '連續使用工具' })
  const settings = async () => {
    await key('Control+,')
    await button('操作偏好').click()
    await toggle.waitFor()
  }
  const right = async () => {
    await p.mouse.click(860, 620, { button: 'right' })
    await tool('pan')
  }
  try {
    await p.goto('http://localhost/')
    await loc('.empty').waitFor()
    await settings()
    assert.equal(await toggle.isChecked(), true)
    await shot('continuous')
    await toggle.click()
    await key('Escape')
    await p.reload()
    await loc('.empty').waitFor()
    await settings()
    assert.equal(await toggle.isChecked(), false)
    await button('還原此頁預設值').click()
    assert.equal(await toggle.isChecked(), true)
    await key('Escape')
    await loc('input[type=file][multiple]').first().setInputFiles({
      name: 'Colors.png',
      mimeType: 'image/png',
      buffer: colors,
    })
    await p.waitForFunction(() => document.querySelector('.node.image img')?.naturalWidth)
    await key('h')
    await key('i')
    for (const x of [420, 620]) {
      await p.mouse.click(x, 325)
      await tool('eyedropper')
      await latest('palette')
    }
    const cards = loc('.pinInfo .compact')
    await cards.nth(1).waitFor()
    assert.deepEqual(await cards.locator('b').allInnerTexts(), ['0° 0% 93%', '300° 100% 100%'])
    for (const [i, card] of (await cards.all()).entries()) {
      const box = await card.boundingBox()
      const dot = await card.locator('circle').boundingBox()
      const title = await card.locator('span').boundingBox()
      const value = await card.locator('b').boundingBox()
      assert.ok(box.width <= (i ? 187 : 154))
      const gap = title.x - (dot.x + dot.width)
      assert.ok(gap >= 4 && gap <= 9, String(gap))
      assert.ok(value.x + value.width <= box.x + box.width - 6)
    }
    await shot('pins')
    await right()
    for (const [k, name] of [
      ['r', 'rectangle'],
      ['l', 'line'],
      ['a', 'arrow'],
    ]) {
      await key(k)
      for (const x of [250, 550]) {
        await p.mouse.move(x, 150)
        await p.mouse.down()
        await p.mouse.move(x + 120, 240, { steps: 4 })
        await p.mouse.up()
        await tool(name)
        await latest('shape')
      }
      const paths = loc('.node.shape .stroke path:nth-child(2)')
      await adjust('線條粗細', 7)
      await button('虛線').click()
      assert.equal(await paths.last().getAttribute('stroke-width'), '7')
      assert.ok(await paths.last().getAttribute('stroke-dasharray'))
      assert.equal(await paths.nth(-2).getAttribute('stroke-width'), '3')
      assert.equal(await paths.nth(-2).getAttribute('stroke-dasharray'), null)
      await tool(name)
      await right()
    }
    assert.equal(await loc('.node.shape').count(), 6)
    await key('l')
    await p.mouse.click(280, 335)
    await p.mouse.move(490, 345)
    await loc('.connectionPreview').waitFor()
    assert.equal(await loc('.node.selected').count(), 0)
    await p.mouse.click(490, 345)
    await latest('shape')
    await tool('line')
    const line = loc('.node.shape.selected .stroke path:nth-child(2)')
    assert.equal(await line.getAttribute('stroke-width'), '7')
    await button('曲線').click()
    assert.match(await line.getAttribute('d'), /C/)
    await shot('line-quickbar')
    await right()
    await key('t')
    for (const x of [220, 520]) {
      await p.mouse.click(x, 400)
      await loc('.draft').waitFor()
      await p.keyboard.type('text ' + x)
      await key('Control+Enter')
      await tool('text')
      await latest('text')
    }
    await adjust('文字大小', 32)
    assert.equal(await loc('.node.text.selected .words').evaluate((el) => el.style.fontSize), '32px')
    assert.equal(await loc('.node.text').count(), 2)
    await right()
    await key('b')
    for (const x of [220, 600]) {
      await p.mouse.move(x, 540)
      await loc('.boxPreview').waitFor()
      await p.mouse.click(x, 540)
      await loc('.inlineName').fill('Box ' + x)
      await key('Enter')
      await tool('box')
      await latest('box')
      assert.equal(await loc('.boxPreview').isVisible(), false)
    }
    assert.equal(await loc('.node.box').count(), 2)
    await right()
    for (const [k, name] of [
      ['u', 'palette'],
      ['m', 'markdown'],
      ['q', 'mindmap'],
    ]) {
      await key(k)
      const nodes = loc('.node.' + name)
      const before = await nodes.count()
      for (const x of [260, 610]) {
        await tool(name)
        await p.mouse.move(x, 360)
        await loc('.placePreview').waitFor()
        await p.mouse.click(x, 360)
        if (name === 'markdown') {
          await loc('.mdInput').fill('# Title ' + x)
          await key('Control+Enter')
        }
        if (name === 'mindmap') {
          await loc('.topicEditor').waitFor()
          await key('Escape')
        }
        await tool(name)
        assert.equal(await loc('.placePreview').isVisible(), false)
        await latest(name)
      }
      assert.equal(await nodes.count(), before + 2)
      await right()
    }
    await settings()
    await toggle.click()
    assert.equal(await toggle.isChecked(), false)
    await key('Escape')
    await key('i')
    await p.mouse.click(810, 310)
    await tool('select')
    await loc('.node.selected .pinInfo').waitFor()
    assert.deepEqual(errors, [])
    console.log(label, 'continuous placement, compact width, editor completion, navigation and reset')
  } catch (e) {
    console.log(label, errors, (await loc('body').innerText()).slice(-240))
    await shot('continuous-failed')
    throw e
  } finally {
    await browser.close()
  }
}
if (!process.env.WEBKIT_ONLY) {
  await check(chromium, true)
  await check(chromium, false)
}
if (process.env.WEBKIT) await check(webkit, true)
