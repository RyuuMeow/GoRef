import assert from 'node:assert/strict'

export async function verifyTools(page) {
  const key = (k) => page.keyboard.press(k)
  const label = (s) => page.getByLabel(s, { exact: true })
  const input = async (name, value) => {
    await label(name).fill(String(value))
    await key('Enter')
  }
  const pressed = async (name) => assert.equal(await label(name).getAttribute('aria-pressed'), 'true', name)
  const paint = async (tool, width, color, pattern) => {
    await key(tool)
    await input('線條粗細', width)
    await label('線條顏色 ' + color).click()
    await label(pattern).click()
  }
  await key('t')
  await input('文字大小', 47)
  await label('字體').click()
  await page.locator('[data-font="Georgia"]').click()
  await label('文字顏色 琥珀橘').click()
  await label('文字顏色').click()
  await input('HEX 色碼', '0ABC99')
  await paint('p', 4, '黑色', '點線')
  await paint('l', 9, '薄荷綠', '虛線')
  await paint('r', 10, '珊瑚紅', '實線')
  await paint('a', 6, '白色', '點線')
  assert.equal(await page.locator('.caption b').count(), 0)
  await page.mouse.move(450, 360)
  await page.mouse.down()
  await page.mouse.move(650, 495, { steps: 8 })
  await page.mouse.up()
  await page.locator('.shapeHandle').first().waitFor()
  await input('線條粗細', 12)
  await label('線條顏色').click()
  await label('HEX 色碼').fill('00FF33')
  await key('Escape')
  await pressed('線條顏色 白色')
  await key('b')
  await page.mouse.click(480, 345)
  await page.locator('.folderFront input').waitFor()
  await key('Enter')
  await label('Box 薄荷').click()
  await label('新增色票').click()
  await page.mouse.click(480, 350)
  await input('顏色數量', 8)
  await page.locator('.node.selected [data-swatch]').nth(3).dblclick()
  await label('HEX 色碼').fill('884477')
  await page.mouse.click(62, 140)
  await page.reload()
  await page.locator('.node.image').first().waitFor()
  await key('Control+n')
  await page.locator('.empty').waitFor()
  for (const [k, w, c, p] of [
    ['r', 10, '珊瑚紅', '實線'],
    ['l', 9, '薄荷綠', '虛線'],
    ['p', 4, '黑色', '點線'],
    ['a', 12, '白色', '點線'],
  ]) {
    await key(k)
    assert.equal(await label('線條粗細').inputValue(), String(w))
    await pressed(p)
    await pressed('線條顏色 ' + c)
  }
  await key('t')
  assert.equal(await label('文字大小').inputValue(), '47')
  assert.equal(await label('字體').innerText(), 'Georgia')
  await page.mouse.click(370, 315)
  await page.keyboard.type('My new label')
  await page.mouse.click(80, 120)
  const text = await page
    .locator('.node.text .words')
    .evaluate((el) => [el.style.fontSize, el.style.color, el.style.fontFamily])
  assert.deepEqual(text.slice(0, 2), ['47px', 'rgb(10, 188, 153)'])
  assert.match(text[2], /Georgia/)
  await key('b')
  await page.mouse.click(730, 480)
  await page.locator('.folderFront input').waitFor()
  await key('Enter')
  await pressed('Box 薄荷')
  await label('新增色票').click()
  await page.mouse.click(480, 350)
  assert.equal(await label('顏色數量').inputValue(), '8')
  assert.equal(
    await page
      .locator('.node.selected [data-swatch]')
      .nth(3)
      .evaluate((el) => el.style.backgroundColor),
    'rgb(136, 68, 119)',
  )
  console.log(
    'PASS Windows tool defaults survive restart and new boards, independent styles, QuickBar, cancelled picker, custom box/palette and text',
  )
}
