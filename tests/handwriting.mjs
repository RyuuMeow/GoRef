import assert from 'node:assert/strict'
import { chromium, webkit } from 'playwright-core'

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
        }),
      )
  })
  await p.route('http://localhost/**', (route) => {
    const path = new URL(route.request().url()).pathname
    return route.fulfill({ path: (web ? 'web/dist' : 'dist') + (path === '/' ? '/index.html' : path) })
  })
  const loc = (s) => p.locator(s)
  const key = (k) => p.keyboard.press(k)
  const toggle = loc('.quick.format').getByRole('button', { name: '手寫修正' })
  const stroke = async (...path) => {
    await p.mouse.move(...path[0])
    await p.mouse.down()
    for (const point of path.slice(1)) await p.mouse.move(...point)
    await p.mouse.up()
  }
  const state = () =>
    loc('.node.ink').evaluateAll((nodes) =>
      nodes.map((el) => {
        const { x, y, width, height } = el.getBoundingClientRect()
        return [x, y, width, height, el.querySelector('polyline').getAttribute('points')]
      }),
    )
  const pause = () => p.waitForTimeout(850)
  try {
    await p.goto('http://localhost/')
    await loc('.empty').waitFor()
    await key('r')
    assert.equal(await toggle.count(), 0)
    await key('p')
    assert.equal(await toggle.getAttribute('aria-pressed'), 'false')
    await stroke([130, 182], [138, 256])
    const initial = await state()
    await pause()
    assert.deepEqual(await state(), initial)
    await toggle.click()
    assert.equal(await toggle.getAttribute('aria-pressed'), 'true')
    await key('v')
    assert.equal(await toggle.count(), 0)
    await key('p')
    await stroke([275, 235], [277, 270], [272, 311])
    await stroke([323, 244], [325, 285], [319, 317])
    await stroke([275, 272], [296, 271], [324, 274])
    await stroke([349, 265], [351, 290], [348, 313])
    await stroke([350, 246])
    await stroke([435, 257], [430, 302])
    await stroke([434, 257], [498, 259], [495, 302])
    await stroke([430, 297], [495, 299])
    await stroke([468, 237], [465, 324])
    await stroke([580, 235], [588, 248])
    await stroke([545, 261], [622, 256])
    await stroke([606, 257], [585, 294], [563, 313], [543, 321])
    await stroke([562, 263], [575, 287], [603, 309], [622, 316])
    await p.mouse.move(810, 420)
    const raw = await state()
    assert.equal(raw.length, 14)
    assert.equal(await loc('.nameTag').count(), 0)
    await shot('raw-ink')
    await pause()
    const tidy = await state()
    assert.equal(tidy.length, raw.length)
    assert.deepEqual(initial[0], tidy[0])
    assert.notDeepEqual(tidy, raw)
    assert.equal(await loc('.node.text').count(), 0)
    await shot('tidy-ink')
    await key('Control+z')
    assert.deepEqual(await state(), raw)
    await pause()
    assert.deepEqual(await state(), raw)
    await key('Control+y')
    assert.deepEqual(await state(), tidy)
    await stroke([550, 465], [555, 542])
    const cancelled = await state()
    await toggle.click()
    await pause()
    assert.deepEqual(await state(), cancelled)
    await toggle.click()
    await stroke([590, 465], [595, 542])
    await key('Control+z')
    await pause()
    assert.deepEqual(await state(), cancelled)
    await stroke([660, 465], [665, 542])
    const switched = await state()
    await key('v')
    await pause()
    assert.deepEqual(await state(), switched)
    await key('p')
    await toggle.click()
    await stroke([220, 520], [380, 520])
    await key('v')
    assert.equal(await loc('.nameTag').count(), 0)
    await p.mouse.click(260, 520)
    await loc('.node.ink.selected').waitFor()
    await key('F2')
    await loc('.inlineName').fill('Underline')
    await key('Enter')
    await loc('.node.ink[aria-label="Underline"]').waitFor()
    assert.equal(await loc('.nameTag').count(), 0)
    await key('p')
    await toggle.click()
    await p.reload()
    await loc('.stage:not([inert])').waitFor()
    await loc('.rail').getByRole('button', { name: /^畫筆/ }).click()
    assert.equal(await toggle.getAttribute('aria-pressed'), 'true')
    assert.deepEqual(errors, [])
    console.log('PASS', label, 'pen toggle, timing, preserved strokes, undo/redo, cancellation and reload')
  } catch (e) {
    console.log(label, errors, (await loc('body').innerText()).slice(-240))
    await shot('pen-failed')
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
