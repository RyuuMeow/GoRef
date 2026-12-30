import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import { localBuild } from './webFixture.mjs'

const browser = await chromium.launch(
  process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : { channel: 'msedge' },
)
const page = await browser.newPage({ viewport: { width: 1350, height: 900 } })
const errors = []
page.on('pageerror', (err) => errors.push(err.message))
page.setDefaultTimeout(6500)
const find = (selector) => page.locator(selector)
const button = (name) => page.getByRole('button', { name, exact: true })
const notes = find('.node .stickyPaper')
const lines = find('.node.shape')
const drag = async (x, y, u, v) => {
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(u, v, { steps: 9 })
  await page.mouse.up()
}
const type = async (s) => {
  await find('.draft.stickyPaper').waitFor()
  await page.keyboard.insertText(s)
  await page.keyboard.press('Control+Enter')
  await find('.draft').waitFor({ state: 'detached' })
}
const shot = async (name) => {
  if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + '/' + name + '.png' })
}
const edgePoint = async (element, side) => {
  const r = await element.boundingBox()
  return [
    r.x + r.width * (side === 'right' ? 1 : side === 'left' ? 0 : 0.5),
    r.y + r.height * (side === 'bottom' ? 1 : side === 'top' ? 0 : 0.5),
  ]
}
const side = (index, side) => edgePoint(notes.nth(index), side)
async function save() {
  const [download] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('Control+s')])
  const data = await readFile(await download.path())
  const n = Number(data.readBigUInt64LE(data.length - 8))
  const { board } = JSON.parse(data.subarray(-8 - n, -8))
  return { data, items: JSON.parse(board).items }
}
try {
  await localBuild(page)
  await page.addInitScript(() => {
    if (location.origin === 'http://localhost' && !localStorage.getItem('goref-preferences'))
      localStorage.setItem(
        'goref-preferences',
        JSON.stringify({ language: 'zh-TW', blank: true, continuousTools: true }),
      )
  })
  await page.goto('http://localhost/')
  await find('.stage:not([inert]) .empty').waitFor()
  await button('便條紙').click()
  await page.mouse.click(235, 290)
  await type('海邊的午後')
  await drag(795, 178, 907, 234)
  await type('參考夕陽的光線，試試看讓輪廓亮一點。')
  const auto = await notes.nth(1).boundingBox()
  assert.ok(Math.abs(auto.width - 320) < 1 && auto.height > 56)
  await page.keyboard.press('v')
  assert.equal(await notes.count(), 2)
  const start = await side(0, 'right')
  const dest = await side(1, 'left')
  // Shift reverses the magnet for this drag, even with a stationary pointer.
  const magnet = find('.rail .snapToggle')
  const guide = find('.snapGuide.x').first()
  const target = start[0] + 4
  const startDrag = async () => {
    await page.mouse.move(dest[0] + 30, dest[1])
    await page.mouse.down()
    await page.mouse.move(target + 30, start[1], { steps: 6 })
  }
  const checkDrag = async (snapped) => {
    await guide.waitFor({ state: snapped ? 'visible' : 'detached' })
    assert.equal(await magnet.getAttribute('aria-pressed'), String(snapped))
    assert.ok(Math.abs((await side(1, 'left'))[0] - (snapped ? start[0] : target)) < 1)
  }
  await startDrag()
  await page.keyboard.down('Shift')
  await checkDrag(true)
  await page.keyboard.up('Shift')
  await checkDrag(false)
  await page.keyboard.down('Shift')
  await page.mouse.up()
  await page.keyboard.up('Shift')
  assert.ok(Math.abs((await side(1, 'left'))[0] - start[0]) < 1)
  assert.equal(await magnet.getAttribute('aria-pressed'), 'false')
  await page.keyboard.press('Control+z')
  await magnet.click()
  await page.keyboard.down('Shift')
  await startDrag()
  await find('.board.moving').waitFor()
  await checkDrag(false)
  await page.keyboard.up('Shift')
  await checkDrag(true)
  await page.keyboard.down('Shift')
  await page.mouse.up()
  await page.keyboard.up('Shift')
  assert.ok(Math.abs((await side(1, 'left'))[0] - target) < 1)
  assert.equal(await magnet.getAttribute('aria-pressed'), 'true')
  await page.keyboard.press('Control+z')
  await magnet.click()
  await notes.first().click()
  await notes.nth(1).click({ modifiers: ['Shift'] })
  assert.equal(await find('.node.text.selected').count(), 2)
  await page.keyboard.down('Shift')
  await page.mouse.move(dest[0] + 30, dest[1])
  await page.mouse.down()
  await page.mouse.move(dest[0] + 55, dest[1], { steps: 4 })
  await find('.rail .snapToggle[aria-pressed=true]').waitFor()
  assert.ok(Math.abs((await side(0, 'right'))[0] - start[0] - 25) < 1)
  await page.keyboard.press('Escape')
  await page.mouse.up()
  await page.keyboard.up('Shift')
  assert.equal(await magnet.getAttribute('aria-pressed'), 'false')
  assert.deepEqual(await side(0, 'right'), start)
  assert.deepEqual(await side(1, 'left'), dest)
  await notes.nth(1).click({ modifiers: ['Shift'] })
  assert.equal(await find('.node.text.selected').count(), 1)
  await page.mouse.click(1150, 765)
  await page.mouse.move(...start)
  await find('.branchButton').waitFor()
  assert.equal(await find('.ideaPort').count(), 0)
  await page.keyboard.press('a')
  await button('曲線').click()
  await page.mouse.move(...start)
  await find('.ideaPort.snapped').waitFor()
  assert.equal(await find('.ideaPort').count(), 4)
  await drag(...start, ...dest)
  assert.equal(await lines.count(), 1)
  const path = lines.first().locator('path').first()
  const before = await path.getAttribute('d')
  assert.match(before, /C/)
  await page.keyboard.press('v')
  const midpoint = await path.evaluate((e) => {
    const p = e.getPointAtLength(e.getTotalLength() * 0.45).matrixTransform(e.getScreenCTM())
    return [p.x, p.y]
  })
  await page.mouse.dblclick(...midpoint)
  await find('.lineEditor input').fill('光線')
  await page.keyboard.press('Enter')
  await find('.lineCaption').waitFor()
  await page.mouse.move(...start)
  const branch = find('.branchButton')
  await branch.waitFor()
  await shot('branch')
  // A slight slip while clicking the button must not leave a loose arrow.
  const branchCenter = async () => {
    const r = await branch.boundingBox()
    return [r.x + r.width / 2, r.y + r.height / 2]
  }
  const [bx, by] = await branchCenter()
  await drag(bx, by, bx + 5, by - 3)
  assert.equal(await lines.count(), 1)
  const ghost = find('.connectionPreview .stickyOutline')
  await ghost.waitFor()
  await page.mouse.move(656, 502)
  await page.mouse.wheel(0, -160)
  await page.waitForFunction(() => document.querySelector('.percent').innerText !== '100%')
  const zoomedSource = await notes.first().boundingBox()
  const zoomedPreview = await ghost.boundingBox()
  assert.ok(Math.abs(zoomedPreview.width - zoomedSource.width) < 1)
  assert.ok(Math.abs(zoomedPreview.height - zoomedSource.height) < 1)
  await find('.percent').click()
  await page.mouse.move(656, 502)
  const ghostBox = await ghost.boundingBox()
  assert.ok(Math.abs(ghostBox.x + ghostBox.width / 2 - 656) < 1)
  assert.equal(await notes.count(), 2)
  assert.equal(await lines.count(), 1)
  await page.mouse.click(656, 502, { button: 'right' })
  await ghost.waitFor({ state: 'detached' })
  assert.equal(await find('.draft').count(), 0)
  assert.equal(await lines.count(), 1)
  // Releasing a longer drag over empty space still previews a new note.
  await page.mouse.move(...start)
  await branch.waitFor()
  await drag(...(await branchCenter()), 530, 566)
  await ghost.waitFor()
  await page.keyboard.press('Escape')
  await ghost.waitFor({ state: 'detached' })
  assert.equal(await notes.count(), 2)
  assert.equal(await lines.count(), 1)
  await page.mouse.move(...start)
  await branch.click()
  await page.mouse.click(564, 389)
  await find('.draft.stickyPaper').waitFor()
  await page.keyboard.press('Control+Enter')
  await find('.draft').waitFor({ state: 'detached' })
  assert.equal(await notes.count(), 3)
  assert.equal(await lines.count(), 2)
  await page.keyboard.press('Control+z')
  assert.equal(await notes.count(), 2)
  assert.equal(await lines.count(), 1)
  await page.mouse.move(...start)
  await branch.click()
  await page.mouse.move(564, 389)
  await shot('preflight')
  await page.mouse.click(564, 389)
  await type('配色方向')
  assert.equal(await notes.count(), 3)
  assert.equal(await lines.count(), 2)
  await page.keyboard.press('v')
  const q = await side(2, 'right')
  await drag(q[0] - 45, q[1], q[0] + 40, q[1] + 132)
  await page.keyboard.press('l')
  await button('折線').click()
  await page.mouse.click(...(await side(1, 'bottom')))
  const end = await side(2, 'top')
  await page.mouse.move(...end)
  await find('.ideaPort.snapped').waitFor()
  await find('.connectionPreview path').first().waitFor()
  await page.mouse.click(...end)
  await find('.connectionPreview').waitFor({ state: 'detached' })
  await page.keyboard.press('v')
  await page.mouse.click(1150, 765)
  await shot('connections')
  // Scale the note and its text as one object. Keep wrapping and anchors stable.
  const sampleSize = () =>
    notes.nth(1).evaluate((el) => {
      const r = document.createRange()
      r.selectNodeContents(el)
      const lines = Array.from(r.getClientRects(), (rect) => rect.width)
      const { width, height } = el.getBoundingClientRect()
      return { width, height, lines }
    })
  const beforeScale = await sampleSize()
  const second = await notes.nth(1).boundingBox()
  await page.mouse.click(second.x + 40, second.y + 35)
  // Resize from either side without scaling text or detaching the arrow.
  const edge = (side) => find('[data-paper-edge="' + side + '"]')
  const [rx, ry] = await side(1, 'right')
  await drag(rx, ry, rx - 150, ry + 12)
  const narrow = await notes.nth(1).boundingBox()
  assert.ok(Math.abs(narrow.width - (second.width - 150)) < 1 && narrow.height > second.height)
  assert.ok(Math.abs(narrow.x - second.x) < 1)
  const [lx, ly] = await side(1, 'left')
  await drag(lx, ly, lx - 250, ly)
  const wide = await notes.nth(1).boundingBox()
  assert.ok(Math.abs(wide.x + wide.width - narrow.x - narrow.width) < 1)
  assert.ok(Math.abs(wide.width - (narrow.width + 250)) < 1)
  const { data: widthData, items: resized } = await save()
  const manual = resized.find((a) => a.fixedPaperWidth)
  assert.equal(manual.textScale, 1)
  const connection = resized.find((a) => a.endAnchor?.id === manual.id)
  assert.ok(Math.abs(connection.x + connection.w - manual.x) < 1)
  await shot('manual-width')
  await page.keyboard.press('Control+z')
  assert.ok(Math.abs((await sampleSize()).width - narrow.width) < 1)
  await notes.nth(1).click()
  await edge('e').dblclick()
  assert.deepEqual(await sampleSize(), beforeScale)
  await notes.nth(1).click()
  const corner = await find('.corner.c3').boundingBox()
  const x = corner.x + corner.width / 2,
    y = corner.y + corner.height / 2
  await drag(x, y, x - second.width * 0.4, y - second.height * 0.4)
  const afterScale = await sampleSize()
  const ratio = afterScale.width / beforeScale.width
  assert.ok(Math.abs(ratio - 0.6) < 0.02)
  assert.ok(Math.abs(afterScale.height / beforeScale.height - ratio) < 0.01)
  assert.equal(beforeScale.lines.length, afterScale.lines.length)
  assert.ok(beforeScale.lines.every((n, i) => Math.abs(n * ratio - afterScale.lines[i]) < 1))
  await page.mouse.click(1150, 765)
  await shot('scaled')
  const { data, items } = await save()
  const edges = items.filter((i) => i.kind === 'shape')
  assert.equal(edges.length, 3)
  assert.deepEqual(
    edges.map((a) => a.routing),
    ['curve', 'curve', 'elbow'],
  )
  assert.ok(edges.every((a) => a.startAnchor && a.endAnchor))
  const scaled = items.find((a) => a.id === edges[0].endAnchor.id)
  assert.ok(Math.abs(scaled.textScale - ratio) < 0.01)
  assert.equal(scaled.fixedPaperWidth, true)
  assert.ok(Math.abs(edges[0].y - (scaled.y + scaled.h / 2)) < 0.1)
  assert.equal(edges[0].lineLabel, '光線')
  assert.deepEqual(edges[0].startAnchor, edges[1].startAnchor)
  assert.notEqual(edges[0].endAnchor.id, edges[1].endAnchor.id)
  await page.keyboard.press('Control+t')
  await find('.empty').waitFor()
  await page.keyboard.press('l')
  assert.equal(await button('折線').getAttribute('aria-pressed'), 'true')
  await page.keyboard.press('a')
  assert.equal(await button('曲線').getAttribute('aria-pressed'), 'true')
  await page.keyboard.press('v')
  await find('input[accept=".goref"]').setInputFiles({
    name: '靈感.goref',
    mimeType: 'application/octet-stream',
    buffer: data,
  })
  await find('.lineCaption').waitFor()
  assert.equal(await notes.count(), 3)
  assert.equal(await lines.count(), 3)
  await find('.lineCaption').dblclick()
  await find('.lineEditor input').fill('')
  await page.keyboard.press('Enter')
  assert.equal(await find('.lineCaption').count(), 0)
  await page.keyboard.press('Control+z')
  await find('.lineCaption').waitFor()
  // The corner-resized note keeps its chosen width during and after editing,
  // even when its content is completely removed after reopening the project.
  const afterReopen = await notes.nth(1).boundingBox()
  const draft = find('.draft.stickyPaper')
  const sameWidth = async (el, expected) => assert.ok(Math.abs((await el.boundingBox()).width - expected) < 1)
  await notes.nth(1).dblclick()
  await draft.waitFor()
  await page.keyboard.press('Control+a')
  await page.keyboard.press('Backspace')
  await sameWidth(draft, afterReopen.width)
  await page.keyboard.press('Control+Enter')
  await draft.waitFor({ state: 'detached' })
  await sameWidth(notes.nth(1), afterReopen.width)
  assert.ok((await notes.nth(1).boundingBox()).height < afterReopen.height)
  await notes.nth(1).dblclick()
  await type('字')
  await sameWidth(notes.nth(1), afterReopen.width)
  await edge('e').dblclick()
  assert.ok((await notes.nth(1).boundingBox()).width < afterReopen.width)
  // Reopen a manually sized note and replace the content with a short line.
  await page.keyboard.press('Control+t')
  await find('.empty').waitFor()
  await find('input[accept=".goref"]').setInputFiles({
    name: '便條寬度.goref',
    mimeType: 'application/octet-stream',
    buffer: widthData,
  })
  await find('.lineCaption').waitFor()
  const restored = await notes.nth(1).boundingBox()
  await notes.nth(1).dblclick()
  await find('.draft.stickyPaper').waitFor()
  await page.keyboard.press('Control+a')
  await page.keyboard.press('Delete')
  await sameWidth(draft, restored.width)
  await type('短句')
  await sameWidth(notes.nth(1), restored.width)
  assert.deepEqual(errors, [])
  console.log(
    'Notes, shared anchors, curves, elbows, labels, preferences, undo and project round-trip passed',
  )
  await page.keyboard.press('Control+t')
  await find('.empty').waitFor()
  await find('input[accept*=".psd"]').setInputFiles('tests/media/coat.webp')
  const photo = find('.node.image')
  await photo.waitFor()
  await page.keyboard.press('0')
  await button('便條紙').click()
  await find('.paperColor').click()
  await find('.pickerHex input').fill('B7E8D7')
  await page.keyboard.press('Enter')
  await find('.pickerHex').waitFor({ state: 'hidden' })
  await page.mouse.click(125, 250)
  const noteEditor = find('.draft.stickyPaper')
  await noteEditor.waitFor()
  const empty = await noteEditor.boundingBox()
  await page.keyboard.insertText('先放一段長一點的文字，便條會隨內容長大，也會換行。')
  const expanded = await noteEditor.boundingBox()
  assert.ok(expanded.width > empty.width && expanded.height > empty.height)
  await page.keyboard.press('Control+a')
  await type('外套')
  const compact = await notes.first().boundingBox()
  assert.ok(Math.abs(compact.width - empty.width) < 1 && Math.abs(compact.height - empty.height) < 1)
  await page.keyboard.press('v')
  const imageRect = await photo.boundingBox()
  const attach = [imageRect.x, imageRect.y + imageRect.height / 2]
  await page.mouse.move(...(await side(0, 'right')))
  const handle = await branch.boundingBox()
  await drag(handle.x + handle.width / 2, handle.y + handle.height / 2, ...attach)
  const id = await photo.getAttribute('data-item')
  const arrow = async () => (await save()).items.find((a) => a.shape === 'arrow')
  const first = await arrow()
  assert.equal(first.noteBranch, true)
  assert.equal(first.routing, 'curve')
  assert.equal(first.endAnchor?.id, id)
  assert.equal(first.endAnchor.side, 'left')
  assert.equal(await notes.first().evaluate((e) => e.style.backgroundColor), 'rgb(183, 232, 215)')
  await shot('to-image')
  const endpoint = await find('[data-handle="1"]').boundingBox()
  await drag(
    endpoint.x + endpoint.width / 2,
    endpoint.y + endpoint.height / 2,
    imageRect.x + imageRect.width / 2,
    imageRect.y + imageRect.height,
  )
  const rerouted = await arrow()
  assert.equal(rerouted.endAnchor?.side, 'bottom')
  await button('折線').click()
  const tip = await find('[data-handle="1"]').boundingBox()
  await drag(tip.x + tip.width / 2, tip.y + tip.height / 2, 315, 690)
  const free = await arrow()
  assert.equal(free.endAnchor, undefined)
  assert.equal(free.startAnchor.id, first.startAnchor.id)
  assert.equal(free.routing, 'elbow')
  await page.keyboard.press('a')
  assert.equal(await button('曲線').getAttribute('aria-pressed'), 'true')
  await button('直線').click()
  await page.keyboard.press('v')
  await page.mouse.move(...(await side(0, 'right')))
  await branch.click()
  await page.mouse.move(340, 540)
  const nextPath = await find('.connectionPreview path').first().getAttribute('d')
  assert.ok(!nextPath.includes('C') && nextPath.split(' L').length >= 4, nextPath)
  const pending = await save()
  assert.equal(pending.items.length, 3)
  await page.keyboard.press('Control+t')
  assert.equal(await find('.connectionPreview').count(), 0)
  await find('.empty').waitFor()
  await button('便條紙').click()
  assert.equal(await find('.paperColor>span').evaluate((e) => e.style.backgroundColor), 'rgb(183, 232, 215)')
  console.log('Quick drag to an image, reattaching, detaching and paper color across tabs passed')
  // Place each branch far enough off-axis that the nearest side would be different.
  await page.mouse.click(605, 416)
  await type('起點')
  await page.keyboard.press('v')
  const branches = [
    ['top', 'bottom', 1060, 298],
    ['right', 'left', 945, 720],
    ['bottom', 'top', 270, 600],
    ['left', 'right', 395, 170],
  ]
  for (const [from, to, x, y] of branches) {
    await page.mouse.move(...(await side(0, from)))
    await find('[data-branch=' + from + ']').click()
    await page.mouse.move(x, y)
    const [u, v] = await edgePoint(ghost, to)
    const tip = await find('.connectionPreview path').nth(1).evaluate((path) => {
      const p = path.getPointAtLength(path.getTotalLength()).matrixTransform(path.getScreenCTM())
      return [p.x, p.y]
    })
    assert.ok(Math.hypot(tip[0] - u, tip[1] - v) < 1, from + ' preview connects to ' + to)
    await page.mouse.click(x, y)
    await type('下一步')
    await page.keyboard.press('v')
  }
  const linkedNotes = (await save()).items.filter((a) => a.noteBranch)
  assert.deepEqual(
    linkedNotes.map((a) => [a.startAnchor.side, a.endAnchor.side]),
    branches.map(([from, to]) => [from, to]),
  )
  console.log('All four quick-add directions match in preview and saved notes')
  const tablet = await browser.newPage({
    viewport: { width: 1080, height: 800 },
    hasTouch: true,
    isMobile: true,
  })
  tablet.on('pageerror', (err) => errors.push(err.message))
  tablet.setDefaultTimeout(6500)
  await localBuild(tablet)
  await tablet.addInitScript(() =>
    localStorage.setItem(
      'goref-preferences',
      JSON.stringify({ language: 'zh-TW', theme: 'dark', blank: true, continuousTools: false }),
    ),
  )
  await tablet.goto('http://localhost/')
  await tablet.locator('.stage:not([inert]) .empty').waitFor()
  await tablet.getByRole('button', { name: '便條紙', exact: true }).tap()
  await tablet.touchscreen.tap(230, 220)
  await tablet.locator('.draft.stickyPaper').waitFor()
  await tablet.keyboard.insertText('水邊')
  await tablet.keyboard.press('Control+Enter')
  await tablet.locator('[data-branch=right]').waitFor()
  assert.equal(await tablet.locator('.branchButton').count(), 4)
  const tabletNote = tablet.locator('.node.text .stickyPaper').first()
  const original = await tabletNote.boundingBox()
  const session = await tablet.context().newCDPSession(tablet)
  const touch = (type, dx) =>
    session.send('Input.dispatchTouchEvent', {
      type,
      touchPoints:
        dx === undefined
          ? []
          : [{ x: original.x + original.width + dx, y: original.y + original.height / 2 }],
    })
  await touch('touchStart', 0)
  await touch('touchMove', 84)
  await touch('touchEnd')
  await session.detach()
  const stretched = await tabletNote.boundingBox()
  assert.ok(Math.abs(stretched.width - original.width - 84) < 1)
  await tablet.locator('[data-branch=right]').tap()
  await tablet.locator('.connectionPreview').waitFor()
  const linked = await tablet.locator('.connectionPreview .stickyOutline').boundingBox()
  assert.ok(Math.abs(linked.width - stretched.width) < 1)
  await tablet.touchscreen.tap(660, 248)
  await tablet.locator('.draft.stickyPaper').waitFor()
  await tablet.keyboard.insertText('晚風')
  await tablet.keyboard.press('Control+Enter')
  await tablet.locator('.node.shape').waitFor()
  const hittable = await tablet
    .locator('.node.shape path')
    .first()
    .evaluate((path) => {
      const p = path.getPointAtLength(path.getTotalLength() / 2).matrixTransform(path.getScreenCTM())
      return !!document.elementFromPoint(p.x, p.y)?.closest('.node.shape')
    })
  assert.equal(hittable, true, 'horizontal line remains visible and selectable')
  if (process.env.SHOTS) await tablet.screenshot({ path: process.env.SHOTS + '/tablet.png' })
  await tablet.locator('[data-branch=top]').tap({ trial: true })
  assert.equal(await tablet.locator('.node .stickyPaper').count(), 2)
  await tablet.close()
  assert.deepEqual(errors, [])
  console.log('Tablet branch and dark mode passed')
} catch (e) {
  console.log('Page errors', errors.slice(-3))
  await shot('failure')
  throw e
} finally {
  await browser.close()
}
