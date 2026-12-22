import assert from 'node:assert/strict'
import path from 'node:path'

export async function verifyInk(page, dir) {
  const key = (s) => page.keyboard.press(s)
  const find = (s) => page.locator(s)
  const drag = async (x, y, dx, dy) => {
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x + dx, y + dy, { steps: 10 })
    await page.mouse.up()
  }
  const resize = async (dx, dy) => {
    assert.equal(await find('.corner').count(), 4)
    const grip = await find('.corner.c3').boundingBox()
    await drag(grip.x + grip.width / 2, grip.y + grip.height / 2, dx, dy)
  }
  const data = () =>
    find('.node.ink polyline').evaluate((el) => ({
      points: el.getAttribute('points'),
      weight: el.getAttribute('stroke-width'),
      transform: el.getAttribute('transform'),
      scale: el.getScreenCTM().a,
      width: el.closest('.node').getBoundingClientRect().width,
    }))
  const changed = (a, b) => {
    assert.equal(a.points, b.points)
    assert.equal(a.weight, b.weight)
    assert.ok(b.scale > a.scale * 1.05)
    assert.ok(Math.abs(b.width / a.width - b.scale / a.scale) < 0.002)
  }
  const draw = async () => {
    await key('p')
    await page.mouse.move(320, 270)
    await page.mouse.down()
    for (let i = 1; i <= 45; i++) await page.mouse.move(320 + i * 4, 270 + i + (i % 2 ? 2 : -2))
    await page.mouse.up()
    await key('v')
  }
  await draw()
  await drag(255, 200, 300, 170)
  await find('.node.ink.selected').waitFor()
  const original = await data()
  await resize(75, 25)
  const single = await data()
  changed(original, single)
  await key('Control+z')
  assert.deepEqual(await data(), original)
  await key('Control+y')
  assert.deepEqual(await data(), single)
  await key('r')
  await drag(650, 320, 100, 65)
  await key('v')
  await drag(670, 340, 60, 25)
  assert.equal(await find('.node.selected').count(), 0, 'marquee inside the hollow rectangle')
  await drag(730, 365, 40, -25)
  assert.equal(await find('.node.shape.selected').count(), 1, 'marquee crossing the right edge')
  await drag(200, 140, 640, 305)
  assert.equal(await find('.node.selected').count(), 2)
  const width = async () => (await find('.node.shape').boundingBox()).width
  const initialWidth = await width()
  await resize(90, 40)
  const mixed = await data()
  changed(single, mixed)
  assert.ok(Math.abs((await width()) / initialWidth - mixed.scale / single.scale) < 0.002)
  await key('p')
  assert.equal(await page.getByLabel('線條粗細', { exact: true }).inputValue(), original.weight)
  await key('v')
  console.log('PASS stroke and mixed marquee resize, pen defaults, undo/redo')
  if (!dir) return
  const pack = page.waitForEvent('download')
  await key('Control+s')
  const archive = path.join(dir, 'ink.goref')
  await (await pack).saveAs(archive)
  await key('Control+n')
  await find('input[type=file]').last().setInputFiles(archive)
  await find('.node.ink').waitFor()
  const reopened = await data()
  for (const name of ['points', 'weight', 'transform']) assert.equal(reopened[name], mixed[name])
  console.log('PASS resized ink save/reopen')
  const configure = async (from, to) => {
    await key('Control+,')
    await find('.settingsPage nav button').nth(4).click()
    const number = page.getByLabel('筆跡穩定化數值', { exact: true })
    assert.equal(await number.inputValue(), String(from))
    await number.fill(String(to))
    await key('Enter')
    await key('Escape')
    await find('.settingsPage').waitFor({ state: 'hidden' })
  }
  await configure(0, 100)
  assert.deepEqual(await data(), reopened)
  await key('Control+n')
  await find('.empty').waitFor()
  await page.reload()
  await find('.empty').waitFor()
  await draw()
  const jitter = ({ points }) => {
    const pts = points.split(' ').map((p) => p.split(',').map(Number))
    return pts.slice(1, -1).reduce((sum, [, y], i) => sum + Math.abs(2 * y - pts[i][1] - pts[i + 2][1]), 0)
  }
  const smoothed = await data()
  assert.ok(jitter(smoothed) < jitter(original) * 0.25)
  await configure(100, 0)
  assert.deepEqual(await data(), smoothed)
  await key('Control+z')
  await find('.empty').waitFor()
  console.log('PASS stabilization persisted after restart, reduces new jitter and preserves existing paths')
}
