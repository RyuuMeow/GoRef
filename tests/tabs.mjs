import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { copyFile, readFile } from 'node:fs/promises'
import { setTimeout as wait } from 'node:timers/promises'
import path from 'node:path'
export async function checkTabs(page, dir, browser) {
  const key = (k) => page.keyboard.press(k)
  const rows = page.locator('.projectTab')
  const active = page.locator('.projectTab[aria-selected=true]')
  const count = (n) => page.waitForFunction((n) => document.querySelectorAll('.projectTab').length === n, n)
  const child = async (selector) => {
    for (let i = 0; i < 80; i++) {
      for (const p of browser.contexts().flatMap((c) => c.pages())) {
        if (p === page || p.isClosed() || !p.url().includes('tauri.localhost')) continue
        if (
          await p
            .locator(selector)
            .count()
            .catch(() => 0)
        ) {
          p.setDefaultTimeout(4800)
          return p
        }
      }
      await wait(110)
    }
    throw Error('Missing child ' + selector)
  }
  async function command(p, el, text) {
    await el.click({ button: 'right' })
    if (!browser) await p.getByText(text, { exact: true }).click()
  }
  const menu = async (i, text) => command(page, rows.nth(i), text)
  const first = path.join(dir, '潮汐計畫.goref')
  const second = path.join(dir, '海岸研究.goref')
  if (browser) {
    await copyFile(first, second)
  } else {
    const { testProject } = await import('./board.mjs')
    await page
      .locator('input[type=file]')
      .last()
      .setInputFiles([
        { name: '潮汐計畫.goref', mimeType: 'application/octet-stream', buffer: await testProject() },
      ])
    await page.locator('.node.image').first().waitFor()
  }
  await key('Control+,')
  const prefs = browser ? await child('.settingsPage') : page
  await prefs.getByText('操作偏好', { exact: true }).click()
  const toggle = prefs.getByRole('switch', { name: '分頁模式', exact: true })
  assert.equal(await toggle.getAttribute('aria-checked'), 'false')
  await toggle.click()
  await count(1)
  await prefs.getByRole('switch', { name: '暫停背景分頁的影音' }).waitFor()
  if (browser) await prefs.screenshot({ path: '../tabSettings.png' })
  await prefs.keyboard.press('Escape')
  if (browser) await wait(350)
  assert.equal(await page.locator('.tabStrip').count(), 1)
  assert.match(await active.innerText(), /潮汐/)
  const firstID = await active.getAttribute('data-project')
  const image = page.locator('.node.image').first()
  await image.click()
  await key('Control+d')
  const total = await page.locator('.node').count()
  assert.equal(total, 8)
  await key('Control+t')
  await count(2)
  await page.locator('.empty').waitFor()
  await page.getByLabel('新增色票', { exact: true }).first().click()
  await page.locator('.node.palette').waitFor()
  const secondID = await active.getAttribute('data-project')
  await key('Control+1')
  assert.equal(await page.locator('.node').count(), 8)
  assert.equal(await page.locator('.node.selected').count(), 1)
  await key('Control+z')
  assert.equal(await page.locator('.node').count(), 7)
  await key('Control+y')
  await key('Control+Tab')
  assert.equal(await active.getAttribute('data-project'), secondID)
  assert.equal(await page.locator('.node').count(), 1)
  await key('Control+Shift+Tab')
  assert.equal(await active.getAttribute('data-project'), firstID)
  console.log('PASS independent view, selection, keyboard switching and undo')
  await key('Control+r')
  assert.equal(await page.locator('.editLock').getAttribute('aria-pressed'), 'true')
  await key('Delete')
  assert.equal(await page.locator('.node').count(), 8)
  await key('Control+r')
  assert.equal(await page.locator('.editLock').getAttribute('aria-pressed'), 'false')
  await key('Control+PageUp')
  assert.equal(await active.getAttribute('data-project'), secondID)
  await key('F11')
  await page.locator('main.hide').waitFor()
  await key('Control+PageDown')
  assert.equal(await active.getAttribute('data-project'), firstID)
  await key('F11')
  await page.locator('main.hide').waitFor({ state: 'detached' })
  await key('Tab')
  await page.locator('main.hide').waitFor()
  await key('Escape')
  await page.locator('main.hide').waitFor({ state: 'detached' })
  await key('F1')
  await page.locator('.keys').waitFor()
  assert.match(await page.locator('.keys').innerText(), /Ctrl PgDn/)
  if (browser) await page.locator('.dialog').screenshot({ path: '../tabKeys.png' })
  await key('Escape')
  console.log('PASS Ctrl+R protects entire board, PageUp/Down switch, F11, Tab, Esc and F1')
  const tabRect = await rows.first().boundingBox()
  await page.mouse.move(tabRect.x + 38, tabRect.y + 15)
  await page.mouse.down()
  await page.mouse.move(247, tabRect.y + 10, { steps: 10 })
  await page.locator('.projectTab.before,.projectTab.after').first().waitFor()
  await key('Escape')
  await page.mouse.up()
  assert.equal(await page.locator('.projectTab.before,.projectTab.after').count(), 0)
  assert.equal(await rows.first().getAttribute('data-project'), firstID)
  console.log('PASS Escape cancels drag without changing the tab order')
  const drag = async (el, to, hold = false) => {
    const r = await el.boundingBox()
    await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2)
    await page.mouse.down()
    await page.mouse.move(to.x, to.y, { steps: 14 })
    if (hold) {
      await wait(550)
      await page.mouse.move(515, 377, { steps: 8 })
    }
    await page.mouse.up()
  }
  await page.locator('.node.image').last().click()
  const b = await rows.nth(1).boundingBox()
  await drag(page.locator('.node.selected'), { x: b.x + 18, y: b.y + 12 }, true)
  assert.equal(await active.getAttribute('data-project'), secondID)
  await page.locator('.node.image').first().waitFor()
  assert.equal(await page.locator('.node').count(), 2)
  await key('Control+z')
  assert.equal(await page.locator('.node').count(), 1)
  await key('Control+y')
  console.log('PASS copied an image through hover into another tab, undo and redo')
  await drag(rows.first(), { x: b.x + b.width - 12, y: b.y + 12 })
  assert.equal(await rows.first().getAttribute('data-project'), secondID)
  if (browser) await drag(rows.first(), { x: b.x + b.width - 12, y: b.y + 12 })
  else {
    await menu(1, '固定分頁')
    await rows.first().locator('.tabPin').waitFor()
  }
  assert.equal(await rows.first().getAttribute('data-project'), firstID)
  console.log('PASS reorder and pin')
  await key('Control+t')
  await count(3)
  await key('Control+w')
  await count(2)
  await key('Control+Shift+t')
  await count(3)
  await key('Control+w')
  await count(2)
  const respond = async (choice) => {
    const p = browser ? await child('.saveChanges') : page
    await p
      .getByText(choice, { exact: true })
      .click()
      .catch((err) => {
        if (!p.isClosed()) throw err
      })
    if (browser) await wait(230)
  }
  if (browser) await page.locator('header .window .closeButton').click()
  else {
    await menu(0, '取消固定分頁')
    await rows.first().click({ button: 'right' })
    const glyphs = await page
      .locator('.commands .row')
      .evaluateAll((es) => es.slice(-6).map((e) => e.querySelector('svg')?.outerHTML))
    assert.equal(new Set(glyphs).size, 6)
    assert.ok(
      await page
        .locator('.commands .commandLabel')
        .evaluateAll((es) => es.every((e) => e.scrollWidth <= e.clientWidth)),
    )
    await page.locator('.commands').screenshot({ path: '../tabCommands.png' })
    await page.getByText('關閉所有分頁', { exact: true }).click()
  }
  await respond(browser ? '不儲存' : '捨棄變更')
  assert.equal(await rows.count(), 2)
  await respond('取消')
  assert.equal(await rows.count(), 2)
  assert.equal(await rows.locator('b').count(), 2)
  console.log('PASS sequential close prompts, cancellation preserves both dirty documents')
  await rows.first().click()
  assert.equal(await active.getAttribute('data-project'), firstID)
  if (!browser) {
    const movie = page.locator('.node.video video')
    await movie.evaluate(async (v) => {
      v.muted = true
      v.currentTime = 2
      await v.play()
    })
    await page.waitForFunction(() => document.querySelector('.node.video video').currentTime > 2.1)
    await key('Control+2')
    assert.equal(await page.locator('video').count(), 0)
    await key('Control+1')
    await page.waitForFunction(() => document.querySelector('.node.video video')?.currentTime > 2)
    assert.ok(await movie.evaluate((v) => v.paused))
    await key('Control+,')
    await page.getByText('操作偏好', { exact: true }).click()
    await page.getByRole('switch', { name: '暫停背景分頁的影音' }).click()
    await key('Escape')
    await movie.evaluate(async (v) => {
      v.muted = true
      await v.play()
    })
    await key('Control+2')
    const bg = page.locator('.backgroundMedia video')
    const position = await bg.evaluate((v) => v.currentTime)
    await page.waitForFunction(
      (t) => document.querySelector('.backgroundMedia video')?.currentTime > t + 0.2,
      position,
    )
    console.log('PASS default media suspension and opt-in background playback')
    await menu(1, '關閉左側分頁')
    await respond('捨棄變更')
    await count(1)
    assert.equal(await active.getAttribute('data-project'), secondID)
    await key('Control+t')
    await count(2)
    await rows.last().click({ button: 'middle' })
    await count(1)
    await key('Control+,')
    await page.getByText('操作偏好', { exact: true }).click()
    await page.getByRole('switch', { name: '僅有一個分頁時隱藏分頁列' }).click()
    await count(0)
    await toggle.click()
    await key('Escape')
    await page.locator('.caption').waitFor()
    assert.equal(await page.locator('.node').count(), 2)
    console.log('PASS close-left, middle click, hide single tab and turning off without losing edits')
    return
  }
  async function external(f) {
    const app = spawn(path.resolve('src-tauri/target/release/goref.exe'), [f], {
      windowsHide: true,
      env: { ...process.env, LOCALAPPDATA: dir, WEBVIEW2_USER_DATA_FOLDER: dir },
    })
    const timeout = setTimeout(() => app.kill(), 4000)
    const result = await new Promise((resolve) => app.on('exit', resolve))
    clearTimeout(timeout)
    assert.equal(result, 0)
  }
  await external(second)
  await count(3)
  await external(first)
  await page.waitForFunction(
    (id) => document.querySelector('[aria-selected=true].projectTab')?.dataset.project === id,
    firstID,
  )
  assert.equal(await rows.count(), 3)
  assert.equal(await page.locator('.node').count(), 8)
  console.log('PASS second launch forwarded, existing dirty project focused without replacement')
  await key('Control+3')
  await page.mouse.move(55, 120)
  await page.waitForFunction(() => document.querySelector('.node.image img')?.naturalWidth > 0)
  await page.screenshot({ path: '../tabsWindows.png' })
  await key('Control+1')
  await drag(rows.first(), { x: -64, y: 205 })
  await count(2)
  const sheet = await child('.board')
  await sheet.locator('.node.selected').waitFor()
  assert.equal(await sheet.locator('.projectTab').count(), 0)
  assert.equal(await sheet.locator('.node').count(), 8)
  await sheet.keyboard.press('Control+z')
  assert.equal(await sheet.locator('.node').count(), 7)
  await sheet.mouse.move(45, 70)
  await sheet.screenshot({ path: '../detached.png' })
  await sheet.keyboard.press('Control+y')
  await external(first)
  await wait(690)
  assert.equal(await rows.count(), 2)
  await sheet.keyboard.press('Control+Shift+m')
  await count(3)
  assert.equal(await active.getAttribute('data-project'), firstID)
  await page.waitForFunction(() => document.querySelector('.node.image img')?.naturalWidth > 0)
  await key('Control+z')
  assert.equal(await page.locator('.node').count(), 7)
  assert.equal(await active.locator('b').count(), 0)
  await key('Control+y')
  await key('Control+s')
  await page.waitForFunction(() => !document.querySelector('.projectTab[aria-selected=true] b'))
  await wait(220)
  const session = JSON.parse(await readFile(path.join(dir, 'tabs.json'), 'utf8'))
  assert.equal(session.files.length, 2)
  assert.equal(session.files[session.active][0], first)
  console.log(
    'PASS detached native window, remerge, media handles, original save point, native save and recorded session',
  )
  await page.reload()
  await count(2)
  await page.waitForFunction(() => document.querySelectorAll('.node').length === 8)
  assert.match(await active.innerText(), /潮汐/)
  await key('Control+Shift+n')
  const blank = await child('.board')
  await blank.locator('.empty').waitFor()
  await blank.getByLabel('新增色票', { exact: true }).first().click()
  await blank.locator('.window .closeButton').click()
  await respond('取消')
  assert.equal(await blank.locator('.node.palette').count(), 1)
  await blank.getByTitle(/合併至主視窗/).click()
  await count(3)
  await page.locator('.node.palette').waitFor()
  assert.equal(await page.locator('.node').count(), 1)
  console.log('PASS restored tabs, independent New Window, cancellation and titlebar merge')
  await key('Control+1')
  const pic = page.locator('.node.image').last()
  await pic.click()
  await key('Control+d')
  await page.locator('header .window .closeButton').click()
  await respond('儲存')
  await respond('取消')
  assert.equal(await rows.count(), 3)
  assert.equal(await rows.first().locator('b').count(), 0)
  assert.equal(await rows.last().locator('b').count(), 1)
  console.log('PASS Save then Cancel keeps all tabs and only clears the saved dirty flag')
}
