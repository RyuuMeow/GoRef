// Two real editor instances use the same BroadcastChannel as on desktop.
// Simulate only the host commands for creating windows and writing a file.
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
const browser = await chromium.launch(
  process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : { channel: 'msedge' },
)
const context = await browser.newContext({ viewport: { width: 1120, height: 810 }, locale: 'zh-TW' })
const errors = []
const windows = new Map()
const writes = []
const opened = []
const prompts = []
await context.route('http://localhost/**', (route) => {
  const path = new URL(route.request().url()).pathname
  return route.fulfill({ path: 'dist' + (path === '/' ? '/index.html' : path) })
})
async function open(label) {
  const p = await context.newPage()
  p.setDefaultTimeout(6000)
  windows.set(label, p)
  p.on('pageerror', (err) => {
    errors.push(err.message)
    console.error(err.message.slice(0, 150))
  })
  await p.exposeFunction('host', async (cmd, args) => {
    if (cmd === 'ask_changes') {
      prompts.push(label)
      return 'cancel'
    }
    if (cmd === 'tab_window') {
      opened.push(args)
      await open(args.label)
    }
    if (cmd === 'tab_focus' && args.close) {
      const child = windows.get(args.label)
      if (child) await child.close()
      windows.delete(args.label)
    }
    if (cmd === 'save_board') {
      writes.push({ label, board: JSON.parse(args.board), doc: args.doc })
      return { doc: 'shared', path: 'C:\\Notes.goref' }
    }
  })
  await p.addInitScript((label) => {
    localStorage.setItem(
      'goref-preferences',
      JSON.stringify({
        theme: 'light',
        language: 'zh-TW',
        tabs: true,
        blank: true,
        continuousTools: false,
        autoUpdate: false,
        boxOpen: 'tab',
      }),
    )
    window.isTauri = true
    let callback = 0
    window.__TAURI_EVENT_PLUGIN_INTERNALS__ = { unregisterListener: () => {} }
    window.__TAURI_INTERNALS__ = {
      metadata: { currentWindow: { label }, currentWebview: { label, windowLabel: label } },
      transformCallback: () => ++callback,
      unregisterCallback: () => {},
      invoke: async (cmd, args) => {
        if (cmd === 'system_locale') return 'zh-TW'
        if (cmd === 'tab_channel') return 'test-linked-windows'
        if (cmd === 'tab_start') return { files: [], active: 0 }
        if (cmd === 'startup_project') return { file: null, blank: true }
        if (cmd === 'recent_projects') return []
        if (['ask_changes', 'tab_window', 'tab_focus', 'save_board'].includes(cmd))
          return window.host(cmd, args)
      },
    }
  }, label)
  await p.goto('http://localhost/')
  return p
}
const make = async (p, name, x = 352, y = 310) => {
  await p.keyboard.press('b')
  await p.mouse.click(x, y)
  await p.locator('.folderFront input').fill(name)
  await p.keyboard.press('Enter')
  await p.locator('.node.box[aria-label="' + name + '"]').waitFor()
}
// The host can finish closing a child before Playwright sends keyup.
async function closeWith(p, key) {
  assert.equal(p.isClosed(), false)
  const closed = p.waitForEvent('close')
  await p.keyboard.press(key).catch((e) => {
    if (!p.isClosed()) throw e
  })
  await closed
}
const waitForWindow = async () => {
  for (let i = 0; i < 80; i++) {
    const p = windows.get(opened.at(-1)?.label)
    if (p) {
      await p.locator('.stage:not([inert]) .empty').waitFor()
      return p
    }
    await new Promise((r) => setTimeout(r, 80))
  }
  throw Error('No detached Box window')
}
try {
  const p = await open('main')
  await p.locator('.empty').waitFor()
  await make(p, 'North')
  const folder = p.locator('.node.box[aria-label="North"]')
  const view = p.locator('[data-box-tab]')
  await folder.dblclick()
  await view.waitFor()
  const r = await view.boundingBox()
  await p.mouse.move(r.x + 20, r.y + 9)
  await p.mouse.down()
  await p.mouse.move(270, 220, { steps: 6 })
  await p.mouse.up()
  const child = await waitForWindow()
  await view.waitFor({ state: 'detached' })
  await folder.waitFor()
  assert.equal(opened.length, 1)
  assert.equal(opened[0].dropAt[0], 270)
  assert.equal(await p.locator('.projectTab').count(), 1)
  assert.match(await child.locator('.caption').innerText(), /North/)
  await make(child, 'Tide')
  await folder.getByText('1 項').waitFor()
  await p.keyboard.press('Control+z')
  await child.locator('.node.box[aria-label="Box 1"]').waitFor()
  await child.keyboard.press('Control+y')
  await child.locator('.node.box[aria-label="Tide"]').waitFor()
  await folder.getByText('1 項').waitFor()
  await make(p, 'South', 720, 380)
  await child.keyboard.press('Control+s')
  await p.locator('.projectTab').filter({ hasText: 'Notes.goref' }).waitFor()
  await child.locator('.caption').filter({ hasText: 'Notes.goref' }).waitFor()
  assert.equal(writes.length, 1)
  assert.equal(writes[0].label, 'main')
  assert.equal(writes[0].board.items.length, 3)
  const item = (name) => writes[0].board.items.find((a) => a.name === name)
  assert.equal(item('Tide').parent, item('North').id)
  assert.equal(await p.locator('.projectTab b').count(), 0)
  assert.equal(await child.locator('.caption b').count(), 0)
  await closeWith(child, 'Control+Shift+m')
  await view.waitFor()
  await p.locator('.node.box[aria-label="Tide"]').waitFor()
  assert.equal(await p.locator('.projectTab').count(), 2)
  await p.keyboard.press('Control+Shift+m')
  await view.waitFor({ state: 'detached' })
  const second = windows.get(opened.at(-1).label)
  await second.locator('.stage:not([inert]) .node.box[aria-label="Tide"]').waitFor()
  await make(second, 'Swell', 670, 410)
  await folder.getByText('2 項').waitFor()
  await p.keyboard.press('Control+w')
  await second.locator('.stage:not([inert])').waitFor()
  await second.locator('.node.box[aria-label="Swell"]').click()
  assert.deepEqual(prompts, ['main'])
  await closeWith(second, 'Control+w')
  await folder.getByText('2 項').waitFor()
  await p.keyboard.press('Control+s')
  await p.locator('.projectTab b').waitFor({ state: 'detached' })
  assert.equal(writes.at(-1).board.items.length, 4)
  assert.equal(writes.at(-1).doc, 'shared')
  assert.equal(await p.locator('.projectTab').count(), 1)
  assert.deepEqual(errors, [])
  console.log('PASS linked desktop Box tear-off, edits both ways, shared undo, save, dock and close')
} catch (e) {
  for (const [name, p] of windows)
    if (!p.isClosed())
      console.log(
        name,
        (
          await p
            .locator('body')
            .innerText()
            .catch(() => '')
        ).slice(-260),
      )
  throw e
} finally {
  await browser.close()
}
