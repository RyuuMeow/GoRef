import { returningVisit, localBuild, openExample } from './webFixture.mjs'
// Check the production editor directly from the local build, like tests/ui.mjs.
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'

const browser = await chromium.launch(
  process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : { channel: 'msedge' },
)
const errors = []
try {
  for (const [width, height, touch] of [
    [1024, 768, true],
    [820, 1180, true],
    [600, 520, true],
    [1320, 850, false],
  ]) {
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: touch, isMobile: touch })
    page.on('pageerror', (e) => errors.push(e.stack))
    page.setDefaultTimeout(4000)
    const role = (type, name) => page.getByRole(type, { name, exact: true })
    const choose = (name) => role('combobox', name)
    const press = (el) => (touch ? el.tap() : el.click())
    const shot = async (name) => {
      if (process.env.SHOTS)
        await page.screenshot({ path: process.env.SHOTS + '/goref-' + name + '-' + width + '.png' })
    }
    const style = (el) =>
      el.evaluate((node) => {
        const s = getComputedStyle(node)
        return [s.backgroundColor, s.border, s.borderRadius, s.boxShadow, s.padding, s.fontSize]
      })
    await localBuild(page)
    await returningVisit(page, 'http://localhost/')
    await openExample(page)
    await page.locator('.node.image').first().waitFor()
    assert.equal(await page.locator('.projectTab').getAttribute('aria-label'), 'Basic')
    const bottom = page.locator('.bottom')
    const sizes = await bottom.evaluate((el) =>
      [...el.children].map((node) => {
        const b = node.getBoundingClientRect()
        return [b.y, b.height, getComputedStyle(node).padding]
      }),
    )
    assert.deepEqual(sizes[0].slice(0, 2), sizes[1].slice(0, 2))
    if (touch) {
      assert.deepEqual(sizes[0], [height - 52, 44, '3px'])
      assert.deepEqual(sizes[0], sizes[1])
      assert.equal((await bottom.boundingBox()).x + (await bottom.boundingBox()).width, width - 8)
      assert.equal((await bottom.locator('>.panel.icon').boundingBox()).width, 44)
      for (const icon of await bottom.locator('.zoom .icon').all()) {
        const { width: w, height: h } = await icon.boundingBox()
        assert.deepEqual([w, h], [36, 36])
      }
      for (const icon of await bottom.locator('svg').all()) {
        const { width: w, height: h, y } = await icon.boundingBox()
        assert.deepEqual([w, h, y], [18, 18, height - 39])
      }
    }
    await shot('controls')
    await press(page.locator('#menu1'))
    await page.getByRole('menu').waitFor()
    await press(page.locator('#menu1'))
    await page.getByRole('menu').waitFor({ state: 'hidden' })
    await press(page.locator('#menu1'))
    const menuStyle = await style(page.getByRole('menu'))
    const rowHeight = (await page.getByRole('menuitem').first().boundingBox()).height
    const list = page.getByRole('listbox')
    async function open(name) {
      const field = choose(name)
      await press(field)
      await list.waitFor()
      await press(field)
      await list.waitFor({ state: 'hidden' })
      assert.equal(await field.getAttribute('aria-expanded'), 'false')
      await press(field)
      await list.waitFor()
      assert.deepEqual(await style(list), menuStyle)
      assert.equal(await list.locator('[aria-selected=true] svg').count(), 1)
      assert.equal((await page.getByRole('option').first().boundingBox()).height, rowHeight)
      const r = await list.boundingBox()
      const trigger = await field.boundingBox()
      assert.ok(
        r.width >= trigger.width - 1 && r.width <= Math.max(trigger.width + 1, 232),
        name + ' ' + r.width,
      )
      assert.ok(r.x >= 0 && r.y >= 0 && r.x + r.width <= width && r.y + r.height <= height)
      assert.equal(await list.evaluate((el) => el.scrollWidth <= el.clientWidth), true)
      assert.equal((await field.boundingBox()).height, touch ? 36 : 28)
    }
    await press(page.getByRole('menuitem', { name: '新增連結' }))
    await open('連結類型')
    await press(role('option', '書籤'))
    assert.equal(await choose('連結類型').innerText(), '書籤')
    await page.keyboard.press('Escape')
    await press(page.locator('#menu0'))
    await press(page.getByRole('menuitem', { name: '匯出與分享' }))
    await open('PNG 長邊')
    await press(role('option', '1024 px'))
    assert.equal(await choose('PNG 長邊').innerText(), '1024 px')
    await page.keyboard.press('Escape')
    await press(bottom.locator('>.panel.icon'))
    await press(role('button', '操作偏好'))
    if (touch) {
      await open('長按時間')
      await shot('dropdown')
      await press(role('option', '600 ms'))
      assert.equal(await choose('長按時間').innerText(), '600 ms')
    }
    await press(role('button', '外觀主題'))
    await open('語言')
    assert.equal((await list.boundingBox()).x, (await choose('語言').boundingBox()).x)
    assert.equal((await list.boundingBox()).width, (await choose('語言').boundingBox()).width)
    await shot('language')
    await page.keyboard.press('Escape')
    await list.waitFor({ state: 'hidden' })
    assert.equal(await page.locator('dialog[open]').count(), 1)
    await choose('語言').press('ArrowDown')
    await page.keyboard.press('End')
    await page.keyboard.press('Enter')
    await list.waitFor({ state: 'hidden' })
    assert.equal(await page.locator('.language .choice').getAttribute('value'), 'ko')
    await press(page.locator('.language .choice'))
    await press(list.locator('[value="zh-TW"]'))
    await press(role('button', '淺色'))
    await press(choose('語言'))
    assert.notEqual((await style(list))[0], menuStyle[0])
    await shot('light')
    await press(role('button', '深色'))
    await list.waitFor({ state: 'hidden' })
    await page.keyboard.press('Escape')
    await page.keyboard.press('Control+l')
    await open('排序依據')
    await shot('sort')
    await press(role('option', '畫面面積'))
    assert.equal(await choose('排序依據').innerText(), '畫面面積')
    await page.keyboard.press('Control+l')
    await page.keyboard.press('Control+a')
    await press(page.getByLabel('排序、間距與對齊'))
    await open('排序依據')
    await press(role('option', '名稱'))
    assert.equal(await choose('排序依據').innerText(), '名稱')
    await page.keyboard.press('Escape')
    await page.keyboard.press('t')
    await press(page.locator('.board'))
    const font = page.locator('.quick .fontChoice .choice').first()
    await press(font)
    await page.locator('.fontMenu').waitFor()
    await press(font)
    await page.locator('.fontMenu').waitFor({ state: 'hidden' })
    await page.keyboard.press('Escape')
    await press(page.locator('#menu0'))
    const examples = role('menuitem', '範例')
    await press(examples)
    const submenu = page.locator('[role=menu] [role=menu]')
    await submenu.waitFor()
    assert.deepEqual(await submenu.locator('.commandLabel').allTextContents(), ['Basic', '3D'])
    await press(examples)
    await submenu.waitFor({ state: 'hidden' })
    assert.equal(await page.getByRole('menu').count(), 1)
    await press(page.locator('#menu0'))
    await page.getByRole('menu').waitFor({ state: 'hidden' })
    await page.close()
    console.log('Menus, dialogs and controls passed at', width, height)
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
