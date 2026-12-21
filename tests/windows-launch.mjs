// Run the actual release executable without requiring WebView2 remote debugging.
// The editor records open tabs through Tauri only after it has loaded each file.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { testProject } from './board.mjs'

const profile = await mkdtemp(path.join(tmpdir(), 'goref-launch-'))
const first = path.join(profile, '潮汐計畫.goref')
const second = path.join(profile, 'Second board.goref')
const original = await testProject()
await writeFile(first, original)
await writeFile(second, await testProject())
await writeFile(path.join(profile, 'recent-projects.json'), JSON.stringify([first]))

function launch(...args) {
  return spawn(path.resolve('src-tauri/target/release/goref.exe'), args, {
    stdio: 'inherit',
    env: { ...process.env, LOCALAPPDATA: profile, WEBVIEW2_USER_DATA_FOLDER: profile },
  })
}

const app = launch()
async function checkTabs(paths, active) {
  let session
  for (let i = 0; i < 120; i++) {
    assert.equal(app.exitCode, null, 'GoRef closed unexpectedly')
    await delay(250)
    try {
      session = JSON.parse(await readFile(path.join(profile, 'tabs.json'), 'utf8'))
    } catch (error) {
      if (error.code === 'ENOENT') continue
      throw error
    }
    if (session.files.length === paths.length && session.active === active) break
  }
  assert.ok(session, 'The editor did not record its tabs')
  assert.equal(session.active, active)
  assert.deepEqual(
    session.files.map(([file, pinned]) => [path.basename(file), pinned]),
    paths.map((file) => [path.basename(file), false]),
  )
}
async function openInRunningApp(file) {
  const child = launch(file)
  try {
    const [code] = await once(child, 'exit', { signal: AbortSignal.timeout(15000) })
    assert.equal(code, 0)
  } finally {
    if (child.exitCode === null) child.kill()
  }
}
try {
  await checkTabs([first], 0)
  console.log('PASS Windows WebView2 loaded the most recent project on startup')
  await openInRunningApp(second)
  await checkTabs([first, second], 1)
  await openInRunningApp(first)
  await checkTabs([first, second], 0)
  assert.deepEqual(await readFile(first), original)
  console.log('PASS Windows opened a second project and reselected the first without duplication or edits')
} finally {
  if (app.exitCode === null) app.kill()
}
