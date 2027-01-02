// Exercise the real editor and native menu payload without launching a user's default app.
import assert from 'node:assert/strict'
import { psd, compositePsd } from './fileFixtures.mjs'
import sharp from 'sharp'
import { chromium } from 'playwright-core'

const browser = await chromium.launch(
  process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : { channel: 'msedge' },
)
const errors = []
const original = psd(await sharp('tests/media/coat.webp').resize(128).jpeg().toBuffer())
// A linked edit can remove the embedded JPEG while leaving the image intact.
const updated = compositePsd([20, 40, 60], { w: 1, h: 1 })
async function check(mode) {
  const source = mode === 'copy' ? psd() : original
  const page = await browser.newPage({ viewport: { width: 1120, height: 810 } })
  page.setDefaultTimeout(6000)
  page.on('pageerror', (error) => errors.push(error.message))
  await page.context().route('http://localhost/**', (route) => {
    const path = new URL(route.request().url()).pathname
    if (path.startsWith('/media/design')) {
      const body = path.includes('-new') ? updated : source
      assert.equal(route.request().headers().range, 'bytes=0-' + (body.length - 1))
      return route.fulfill({ status: 206, body })
    }
    if (path.startsWith('/media/bad-new')) return route.fulfill({ body: 'not an image' })
    if (path.startsWith('/media/')) return route.fulfill({ path: 'tests/media/coat.webp' })
    return route.fulfill({ path: 'dist' + (path === '/' ? '/index.html' : path) })
  })
  const sizes = { design: source.length, 'design-new': updated.length }
  await page.addInitScript(({ mode, sizes }) => {
    localStorage.setItem(
      'goref-preferences',
      JSON.stringify({ language: 'zh-TW', blank: true, autoUpdate: false }),
    )
    const linked = mode === 'reference'
    const image = (id) => ({ id, name: id + '.webp', size: 200, missing: false, linked })
    const design = (id) => ({ ...image(id), name: 'design.psd', size: sizes[id] })
    const tile = (id, x, more = {}) => ({ id, name: id, x, y: 0, w: 160, h: 120, added: 1, ...more })
    const items = [
      tile('photo', 0, { kind: 'image', asset: image('original') }),
      tile('note', 200, { kind: 'markdown', text: '# 海岸' }),
      tile('box', 400, { kind: 'box' }),
      tile('design', 600, { kind: 'file', asset: design('design') }),
      tile('paste', 0, { y: 180, kind: 'image', asset: { ...image('paste'), linked: false } }),
      ...['original', 'hidden', 'bad', 'locked'].map((id, i) =>
        tile('child' + i, i * 200, {
          kind: 'image',
          parent: 'box',
          asset: image(id),
          locked: id === 'locked',
        }),
      ),
    ]
    const assets = Object.fromEntries(items.filter((a) => a.asset).map((a) => [a.asset.id, a.asset]))
    window.isTauri = true
    window.calls = { open: [], reload: [], discard: [], thumbnails: [] }
    let callback = 0
    window.__TAURI_EVENT_PLUGIN_INTERNALS__ = { unregisterListener: () => {} }
    window.__TAURI_INTERNALS__ = {
      metadata: {
        currentWindow: { label: 'main' },
        currentWebview: { label: 'main', windowLabel: 'main' },
      },
      transformCallback: () => ++callback,
      unregisterCallback: () => {},
      convertFileSrc: (id) => 'http://localhost/media/' + id + '.webp',
      invoke: async (cmd, args, opts) => {
        if (cmd === 'preview_key') return mode + args.id
        if (cmd === 'system_thumbnail') {
          window.calls.thumbnails.push(args.id)
          const data = await fetch('http://localhost/media/example.webp')
          return data.arrayBuffer()
        }
        if (cmd === 'system_locale') return 'zh-TW'
        if (cmd === 'tab_channel') return 'external-test'
        if (cmd === 'tab_start') return { files: [], active: 0 }
        if (cmd === 'startup_project') return { file: null, blank: true }
        if (cmd === 'recent_projects') return []
        if (cmd === 'load_board')
          return {
            board: JSON.stringify({ name: 'Project', items }),
            doc: 'project',
            path: 'C:/Project.goref',
            mode,
            assets,
          }
        if (cmd === 'refresh_links')
          return Object.fromEntries(args.ids.filter((id) => id !== 'paste').map((id) => [id, false]))
        if (cmd === 'desktop_menu') {
          const range = args.tabs[args.active]
          const start = range?.[4] ?? 0
          const rows = args.rows.slice(start, range?.[5])
          window.labels = rows.map((r) => r[1].split('\t')[0])
          const row = window.labels.indexOf(window.action)
          return row >= 0 && rows[row][2] ? row + start : null
        }
        if (cmd === 'copy_objects') {
          window.calls.copy = args
          return
        }
        if (cmd === 'export_batch') {
          window.calls.batch = args.ids
          return true
        }
        if (cmd === 'export_media') {
          window.calls.exported = args.id
          return true
        }
        if (cmd === 'paste_media') {
          const name = decodeURIComponent(opts.headers['x-name'])
          if (name.endsWith('.png')) {
            const bytes = new DataView(args.buffer, args.byteOffset)
            window.calls.png = [name, bytes.getUint32(16), bytes.getUint32(20)]
            return { id: 'rendered', name, size: args.length, missing: false }
          }
          window.calls.text = new TextDecoder().decode(args)
          return {
            id: 'md',
            name: decodeURIComponent(opts.headers['x-name']),
            missing: false,
            size: args.length,
          }
        }
        if (cmd === 'discard_assets') window.calls.discard.push(...args.ids)
        if (cmd === 'open_media') {
          window.calls.open.push(args)
          return !args.linked
        }
        if (cmd === 'reload_media') {
          window.calls.reload.push(args.id)
          if (args.id === 'design') return design('design-new')
          return image(args.id + '-new')
        }
        if (cmd === 'save_board') {
          window.calls.saved = JSON.parse(args.board).items
          return { doc: 'project', path: 'C:/Project.goref' }
        }
      },
    }
  }, { mode, sizes })
  await page.goto('http://localhost/')
  await page.locator('.empty').waitFor()
  await page.keyboard.press('Control+o')
  const menu = async (id, action = '') => {
    await page.evaluate((action) => {
      window.labels = null
      window.action = action
    }, action)
    if (!id) await page.locator('.menuTrigger').first().click()
    else {
      const el = page.locator('.node[data-item="' + id + '"]')
      await el.waitFor()
      const { x, y, width, height } = await el.boundingBox()
      await page.mouse.click(x + width / 2, y + height / 2, { button: 'right' })
    }
    await page.waitForFunction(() => window.labels)
    return page.evaluate(() => window.labels)
  }
  const open = '用系統預設程式開啟'
  const reload = '重新載入原檔'
  const all = '重新載入所有引用素材'
  const linked = mode === 'reference'
  assert.equal((await menu('photo', open)).includes(reload), linked)
  assert.deepEqual(await page.evaluate(() => window.calls.open), [{ id: 'original', linked }])
  assert.equal((await menu('note', open)).includes(reload), false)
  await page.waitForFunction(() => window.calls.discard.includes('md'))
  assert.equal(await page.evaluate(() => window.calls.text), '# 海岸')
  assert.deepEqual(await page.evaluate(() => window.calls.open[1]), { id: 'md', linked: false })
  assert.equal((await menu('box')).includes(open), false)
  const design = page.locator('.node.file')
  await design.locator('img').waitFor()
  assert.deepEqual(await page.evaluate(() => window.calls.thumbnails), linked ? [] : ['design'])
  const before = await design.locator('img').getAttribute('src')
  await design.dblclick()
  await page.waitForFunction(() => window.calls.open.length === 3)
  assert.equal((await menu('design', open)).includes(reload), linked)
  await page.waitForFunction(() => window.calls.open.length === 4)
  assert.deepEqual(await page.evaluate(() => window.calls.open.slice(2)), [
    { id: 'design', linked },
    { id: 'design', linked },
  ])
  assert.equal((await menu('paste', open)).includes(reload), false)
  assert.deepEqual(await page.evaluate(() => window.calls.open.at(-1)), { id: 'paste', linked: false })
  assert.equal((await menu(null, all)).includes(all), linked)
  if (linked) {
    await page.waitForFunction(() => window.calls.discard.includes('bad-new'))
    await page.waitForFunction((src) => {
      const image = document.querySelector('.node.file img')
      return image && image.src !== src
    }, before)
    assert.deepEqual(await page.evaluate(() => window.calls.reload.sort()), [
      'bad',
      'design',
      'hidden',
      'original',
    ])
    await page.keyboard.press('Control+s')
    await page.waitForFunction(() => window.calls.saved)
    const saved = await page.evaluate(() => window.calls.saved)
    assert.deepEqual(
      saved.filter((a) => a.asset).map((a) => a.asset.id),
      ['original-new', 'design-new', 'paste', 'original-new', 'hidden-new', 'bad', 'locked'],
    )
    assert.equal((await menu('paste')).includes(reload), false)
    await menu('photo', reload)
    await page.waitForFunction(() => window.calls.reload.includes('original-new'))
  } else assert.deepEqual(await page.evaluate(() => window.calls.reload), [])
  if (!linked) {
    await page.locator('.node[data-item="photo"]').click()
    await page.locator('.node[data-item="note"]').click({ modifiers: ['Shift'] })
    await menu('photo', '合併複製成圖片')
    await page.waitForFunction(() => window.calls.copy)
    const copied = await page.evaluate(() => window.calls.copy)
    assert.deepEqual(copied.ids, ['rendered'])
    assert.deepEqual(JSON.parse(copied.tree).map((a) => a.kind), ['image'])
    assert.deepEqual(await page.evaluate(() => window.calls.png), ['Project.png', 1024, 342])
    await menu('photo', '個別匯出…')
    await page.waitForFunction(() => window.calls.batch)
    assert.deepEqual(await page.evaluate(() => window.calls.batch), ['original', 'md'])
    await menu('photo', '合併匯出…')
    await page.locator('.exportSheet canvas').waitFor()
    await page.getByRole('button', { name: '匯出', exact: true }).click()
    await page.waitForFunction(() => window.calls.discard.includes('rendered'))
    const output = await page.evaluate(() => window.calls)
    assert.equal(output.exported, 'rendered')
    assert.deepEqual(output.png, ['Project.png', 2048, 694])
    await menu(null, '自由框選匯出…')
    await page.locator('.regionPicker').waitFor()
    await page.mouse.move(100, 120)
    await page.mouse.down()
    await page.mouse.move(840, 490)
    await page.mouse.up()
    await page.locator('.exportSheet canvas').waitFor()
    await page.getByRole('button', { name: '匯出', exact: true }).click()
    await page.waitForFunction(() => window.calls.discard.filter((id) => id === 'rendered').length === 2)
    assert.deepEqual(await page.evaluate(() => window.calls.png), ['Project.png', 2048, 1024])
  }
  await page.close()
}
try {
  await check('copy')
  await check('reference')
  assert.deepEqual(errors, [])
  console.log('Desktop external file and linked asset menu checks passed')
} finally {
  await browser.close()
}
