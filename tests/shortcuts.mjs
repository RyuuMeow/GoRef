import assert from 'node:assert/strict'
import { chromium, webkit } from 'playwright-core'
import sharp from 'sharp'

const colors = await sharp(
  Buffer.from(
    '<svg width="480" height="320" xmlns="http://www.w3.org/2000/svg"><rect width="480" height="320" fill="#ff7269"/><rect x="240" width="240" height="320" fill="#005bba"/></svg>',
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
      localStorage.setItem('goref-preferences', JSON.stringify({ blank: true, language: 'zh-TW', continuousTools: false }))
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: async (text) => (window.copied = text) },
    })
  })
  await p.route('http://localhost/**', (route) => {
    const path = new URL(route.request().url()).pathname
    return route.fulfill({ path: (web ? 'web/dist' : 'dist') + (path === '/' ? '/index.html' : path) })
  })
  const loc = (s) => p.locator(s)
  const key = (k) => p.keyboard.press(k)
  const button = (name) => p.getByRole('button', { name, exact: true })
  const setting = (name) => loc('.shortcutKey[aria-label="' + name + '"]')
  const settings = async () => {
    await key('Control+,')
    await button('快捷鍵').click()
    await setting('畫筆').waitFor()
  }
  const change = async (name, k) => {
    await setting(name).click()
    await key(k)
  }
  const prefs = () => p.evaluate(() => JSON.parse(localStorage.getItem('goref-preferences')).shortcuts ?? {})
  try {
    await p.goto('http://localhost/')
    await loc('.empty').waitFor()
    await settings()
    await shot('shortcuts')
    await change('畫筆', 't')
    assert.match(await loc('.shortcutRow [role=alert]').innerText(), /文字/)
    await shot('conflict')
    await key('Escape')
    assert.equal(await setting('畫筆').innerText(), 'P')
    await change('畫筆', 'Control+c')
    assert.match(await loc('.shortcutRow [role=alert]').innerText(), /保留/)
    await key('q')
    assert.equal(await setting('畫筆').innerText(), 'Q')
    await change('增大工具大小', 'Shift+.')
    await change('Markdown', 'Control+Shift+k')
    assert.deepEqual(await prefs(), { pen: 'Q', larger: 'Shift+.', markdown: 'Ctrl+Shift+K' })
    const search = loc('.shortcutSearch input')
    await search.fill('Markdown')
    assert.equal(await loc('.shortcutRow').count(), 1)
    await search.fill('')
    await setting('畫筆').click()
    await key('Escape')
    await key('Escape')
    await p.reload()
    await loc('.empty').waitFor()
    await key('p')
    assert.ok(await loc('.board.tool-select').count())
    await key('q')
    await loc('.board.tool-pen').waitFor()
    const stroke = p.getByLabel('線條粗細', { exact: true })
    const before = Number(await stroke.inputValue())
    await key('Shift+.')
    assert.equal(Number(await stroke.inputValue()), before + 1)
    await key('[')
    assert.equal(Number(await stroke.inputValue()), before)
    await key('t')
    await p.mouse.click(380, 300)
    const draft = loc('.draft')
    await draft.waitFor()
    await p.keyboard.type('q[]')
    assert.match(await draft.innerText(), /q\[\]/)
    await key('Escape')
    await key('v')
    await key('Control+Shift+k')
    await loc('.board.tool-markdown').waitFor()
    await key('Escape')
    await key('F1')
    assert.match(await loc('.keys').innerText(), /Q \/ T \/ E/)
    await key('Escape')
    await settings()
    await button('清除快捷鍵 · 畫筆').click()
    assert.equal((await prefs()).pen, '')
    await button('還原預設快捷鍵 · 畫筆').click()
    assert.equal((await prefs()).pen, undefined)
    await button('還原此頁預設值').click()
    assert.deepEqual(await prefs(), {})
    await key('Escape')
    await key('p')
    await loc('.board.tool-pen').waitFor()
    await key('v')
    await loc('input[type=file][multiple]').first().setInputFiles({
      name: 'Colors.png',
      mimeType: 'image/png',
      buffer: colors,
    })
    await p.waitForFunction(() => document.querySelector('.node.image img')?.naturalWidth)
    await key('i')
    await p.mouse.move(496, 345)
    await p.mouse.down()
    await loc('.liveSample .compact').waitFor()
    assert.deepEqual(await loc('.liveSample .colorValue span').allTextContents(), ['HSV'])
    for (const part of ['span', 'b']) {
      const value = loc('.liveSample .colorValue ' + part)
      assert.equal(await value.evaluate((el) => getComputedStyle(el).fontSize), '14px')
    }
    await shot('preview')
    await p.mouse.move(900, 330)
    await loc('.liveSample[data-reverse]').waitFor()
    const loupe = await loc('.liveSample').boundingBox()
    assert.ok(loupe.x + loupe.width < 900)
    await p.mouse.up()
    await key('Escape')
    for (let i = 0; i < 4; i++) {
      await key('i')
      await loc('.board.tool-eyedropper').waitFor()
      await p.mouse.click(496 + i * 38, 345 + i * 25)
      await loc('.pinInfo').nth(i).waitFor()
    }
    await key('Escape')
    async function checkCards(count) {
      const cards = await loc('.pinInfo .colorInfo').evaluateAll((els) =>
        els.map((el) => el.getBoundingClientRect().toJSON()),
      )
      assert.equal(cards.length, count)
      assert.equal(await loc('.pinLeader').count(), 0)
      assert.equal(await loc('.capsulePin').count(), count)
      assert.ok(
        await loc('.capsulePin').evaluateAll((els) =>
          els.every((el) => getComputedStyle(el).pointerEvents === 'none'),
        ),
      )
      assert.ok(
        await loc('.pinInfo .colorInfo').evaluateAll((els) =>
          els.every((el) => {
            const svg = el.querySelector('.capsulePin')
            const path = getComputedStyle(svg.querySelector('path'))
            const marker = el.closest('.node').getBoundingClientRect()
            const circle = svg.querySelector('circle').getBoundingClientRect()
            const cx = el.dataset.head === 'left' ? marker.left + 16 : marker.right - 16
            const cy = el.dataset.below ? marker.top + 24 : marker.bottom - 24
            return (
              Math.abs(circle.x + circle.width / 2 - cx) < 1 &&
              Math.abs(circle.y + circle.height / 2 - cy) < 1 &&
              Math.abs(marker.width - el.getBoundingClientRect().width) < 1 &&
              Math.abs(marker.height - el.getBoundingClientRect().height) < 1 &&
              path.fill === 'rgb(255, 255, 255)' &&
              path.stroke !== 'none' &&
              getComputedStyle(svg).filter !== 'none'
            )
          }),
        ),
      )
      for (const [i, a] of cards.entries())
        for (const b of cards.slice(i + 1))
          assert.ok(
            a.right <= b.left || a.bottom <= b.top || b.right <= a.left || b.bottom <= a.top,
            JSON.stringify({ a, b }),
          )
    }
    await checkCards(4)
    assert.equal(await loc('.pinInfo .compact').count(), 4)
    assert.equal(await loc('.pinInfo .colorHeading').count(), 0)
    const row = loc('.compact .colorValue').first()
    assert.equal(await row.locator('span').textContent(), 'HSV')
    assert.ok((await loc('.capsulePin circle').count()) > 0)
    assert.equal(await loc('.colorPin, .capsulePin circle').count(), 4)
    const b = await row.locator('b').boundingBox()
    const title = await row.locator('span').boundingBox()
    assert.ok(b.x - title.x - title.width < 20)
    const bg = () => row.evaluate((el) => getComputedStyle(el).backgroundColor)
    const initial = await bg()
    await row.hover()
    await row.locator('svg').evaluate((el) => el.getAnimations().forEach((a) => a.finish()))
    assert.equal(await row.locator('svg').evaluate((el) => getComputedStyle(el).opacity), '1')
    assert.equal(await bg(), initial)
    assert.deepEqual(await row.locator('b').boundingBox(), b)
    await shot('compact')
    await row.click()
    assert.match(await p.evaluate(() => window.copied), /^\(\d+, \d+, \d+\)$/)
    assert.equal(await loc('.node.selected .pinInfo').count(), 1)
    const head = await loc('.capsulePin circle').first().boundingBox()
    const waitColor = (hex) =>
      p.waitForFunction(
        (expected) => document.querySelector('.capsulePin')?.getAttribute('aria-label') === expected,
        hex,
      )
    await waitColor('#FF7269')
    const originalValue = await row.locator('b').textContent()
    const x = head.x + head.width / 2,
      y = head.y + head.height / 2
    await p.mouse.move(x, y)
    await p.mouse.down()
    await p.mouse.move(x + 108, y - 48, { steps: 4 })
    await waitColor('#005BBA')
    assert.notEqual(await row.locator('b').textContent(), originalValue)
    await p.mouse.up()
    const moved = await loc('.capsulePin circle').first().boundingBox()
    assert.ok(Math.abs(moved.x - head.x - 108) < 2 && Math.abs(moved.y - head.y + 48) < 2)
    await checkCards(4)
    await key('Control+z')
    await waitColor('#FF7269')
    assert.equal(await row.locator('b').textContent(), originalValue)
    await checkCards(4)
    await key('Control+,')
    await button('操作偏好').click()
    for (const name of ['HLS', 'RGB', 'HEX']) {
      await p.getByRole('checkbox', { name }).click()
      await p.getByRole('checkbox', { name: name === 'HLS' ? 'HSV' : name === 'RGB' ? 'HLS' : 'RGB' }).click()
      assert.equal(await row.locator('span').textContent(), name)
      await checkCards(4)
    }
    for (const name of ['HLS', 'HSV', 'RGB']) await p.getByRole('checkbox', { name }).click()
    await key('Escape')
    await checkCards(4)
    assert.equal(await loc('.pinInfo .colorHeading').count(), 4)
    await shot('cards')
    // Select just the top of a label, well outside the old 32 x 40 marker.
    const labels = loc('.pinInfo')
    const card = await labels.first().boundingBox()
    await p.mouse.move(card.x - 20, card.y - 20)
    await p.mouse.down()
    await p.mouse.move(card.x + 42, card.y + 26, { steps: 4 })
    await p.mouse.up()
    assert.equal(await loc('.node.selected').count(), 1)
    assert.deepEqual(await loc('.frame').boundingBox(), card)
    const other = await labels.nth(2).boundingBox()
    await p.keyboard.down('Shift')
    await p.mouse.click(other.x + 65, other.y + 15)
    await p.keyboard.up('Shift')
    assert.equal(await loc('.node.selected').count(), 2)
    const frame = await loc('.frame').boundingBox()
    for (const b of [card, other]) {
      assert.ok(frame.x <= b.x && frame.y <= b.y)
      assert.ok(frame.x + frame.width >= b.x + b.width && frame.y + frame.height >= b.y + b.height)
    }
    assert.deepEqual(errors, [])
    console.log(
      'PASS',
      label,
      'capture, conflict, search, reload, dispatch, tool size, hints, reset, compact + full labels, copy',
    )
  } catch (e) {
    console.log(label, errors, (await loc('body').innerText()).slice(-240))
    await shot('failed')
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
