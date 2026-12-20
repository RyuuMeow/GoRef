import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import path from 'node:path'

// A short MP3 produces a much less forgiving end-of-stream than a PCM test clip.
// An optional local sound can be used as-is. No user file paths go in the project.
export async function replayBoard(file) {
  const bytes = file
    ? await readFile(file)
    : execFileSync(
        'ffmpeg',
        [
          '-v',
          'error',
          '-f',
          'lavfi',
          '-i',
          'sine=frequency=330:sample_rate=44100:duration=1.16',
          '-ac',
          '2',
          '-codec:a',
          'libmp3lame',
          '-b:a',
          '160k',
          '-f',
          'mp3',
          'pipe:1',
        ],
        { windowsHide: true },
      )
  const asset = {
    id: 'snd',
    name: 'test' + (file ? path.extname(file) : '.mp3'),
    size: bytes.length,
    missing: false,
  }
  const item = { asset, kind: 'audio', name: 'test', id: 'clip', added: 1, x: 0, y: 0, w: 384, h: 104 }
  const board = JSON.stringify({ name: 'Replay', items: [item] })
  const index = Buffer.from(
    JSON.stringify({
      mode: 'copy',
      board,
      assets: { snd: { name: asset.name, size: asset.size, offset: 8, path: null } },
    }),
  )
  const footer = Buffer.alloc(8)
  footer.writeBigUInt64LE(BigInt(index.length))
  return Buffer.concat([Buffer.from('GOREF01\n'), bytes, index, footer])
}
async function embedded(doc) {
  const b = await readFile(doc)
  const index = JSON.parse(b.subarray(-8 - Number(b.readBigUInt64LE(b.length - 8)), -8))
  assert.equal(index.mode, 'copy')
  const [entry] = Object.values(index.assets)
  assert.equal(entry.path, null)
  return b.subarray(entry.offset, entry.offset + entry.size)
}

export async function checkReplay(page, doc) {
  const original = await embedded(doc)
  const audio = page.locator('.trackTile audio'),
    play = page.locator('.trackTile .play')
  const timeline = page.locator('.audioControls input').first()
  const ready = async () => {
    await page.locator('.audioPeaks').waitFor()
    await page.waitForFunction(() => document.querySelector('.trackTile audio')?.muted)
    await page.evaluate(() => {
      window.audioErrors = []
      const el = document.querySelector('.trackTile audio')
      el.addEventListener('error', () => window.audioErrors.push(el.error?.message))
      el.addEventListener('seeking', () => {
        if (el.currentTime >= el.duration) window.audioErrors.push('seek to end of stream')
      })
    })
  }
  const healthy = async () => {
    assert.deepEqual(await page.evaluate(() => window.audioErrors), [])
    assert.equal(await audio.count(), 1)
    assert.equal(await page.locator('.missingMedia').count(), 0)
    assert.equal(await page.locator('.caption b').count(), 0)
  }
  const start = async () => {
    await play.click()
    await page.waitForFunction(() => {
      const el = document.querySelector('.trackTile audio')
      return window.audioErrors.length || (el && !el.paused && el.currentTime > 0 && el.currentTime < 0.7)
    })
    await healthy()
  }
  const naturalEnd = async () => {
    await page.waitForFunction(() => {
      const el = document.querySelector('.trackTile audio')
      return window.audioErrors.length || el?.ended
    })
    await healthy()
  }

  await page.locator('.audioControls button').last().click()
  await ready()
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < 6; i++) {
      await start()
      await naturalEnd()
    }
    if (!pass) {
      await page.keyboard.press('Control+s')
      await page.waitForTimeout(300)
      assert.ok(original.equals(await embedded(doc)))
      await page.reload()
      await ready()
    }
  }
  console.log('PASS 12 full MP3 plays across save/reopen, embedded bytes unchanged')
  await start()
  await page.keyboard.press('ArrowRight')
  await page.waitForFunction(() => document.querySelector('.trackTile audio').paused)
  await healthy()
  await start()
  await play.click()
  await timeline.press('End')
  await healthy()
  await start()
  await timeline.evaluate((el) => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, Number(el.max) * 0.99)
    el.dispatchEvent(new Event('input', { bubbles: true }))
  })
  await naturalEnd()
  console.log('PASS jump past end, pause, seek to 100%, 99% and replay')

  // Force an unexpected media error after a successful load. The user should
  // still have a waveform and be able to retry without relinking the project.
  await audio.evaluate((el) => el.dispatchEvent(new Event('error')))
  await page.locator('.audioPeaks').waitFor()
  await page.getByRole('button', { name: '重新播放音訊' }).waitFor()
  await page.evaluate(() => {
    window.audioErrors = []
  })
  await start()
  await naturalEnd()
  console.log('PASS retry in place after a simulated playback error')
}
