// Run in a disposable Windows checkout after the release application checks.
// Package a separate copy of the built frontend so no test scripts enter dist.
import { spawn, spawnSync } from 'node:child_process'
import { cp, readFile, writeFile, mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import assert from 'node:assert/strict'
import { setTimeout as wait } from 'node:timers/promises'
import { item, rect } from '../src/model.ts'

if (process.platform !== 'win32' || !process.env.GITHUB_ACTIONS)
  throw Error('Requires an isolated Windows CI runner')
const ui = await mkdtemp(path.resolve('linked-test-'))
await cp('dist', ui, { recursive: true })
const index = path.join(ui, 'index.html')
await writeFile(
  index,
  (await readFile(index, 'utf8')).replace(
    '</body>',
    '<script type="module" src="/windows-box-client.js"></script></body>',
  ),
)
await cp('tests/windows-box-client.js', path.join(ui, 'windows-box-client.js'))
const config = { build: { frontendDist: '../' + path.basename(ui), beforeBuildCommand: 'node --version' } }
const compilation = spawnSync(
  process.execPath,
  [
    path.resolve('node_modules/@tauri-apps/cli/tauri.js'),
    'build',
    '--no-bundle',
    '--config',
    JSON.stringify(config),
  ],
  { stdio: 'inherit' },
)
assert.equal(compilation.status, 0, 'Could not build the isolated Box fixture')

const profile = await mkdtemp(path.join(tmpdir(), 'goref-box-'))
const file = path.join(profile, 'Linked.goref')
const folder = item('box', 'North', rect(0, 0, 200, 132), { id: 'linked-fixture' })
const swatch = (parent) =>
  item('palette', 'Colors', rect(255, 0, 260, 42), { palette: ['#cc8844', '#334455'], parent })
const board = JSON.stringify({ name: 'Linked', items: [folder, swatch(), swatch(folder.id)] })
const data = Buffer.from(JSON.stringify({ board, mode: 'copy', assets: {} }))
const size = Buffer.alloc(8)
size.writeBigUInt64LE(BigInt(data.length))
await writeFile(file, Buffer.concat([Buffer.from('GOREF01\n'), data, size]))
await writeFile(path.join(profile, 'recent-projects.json'), JSON.stringify([file]))
const app = spawn(path.resolve('src-tauri/target/release/goref.exe'), [], {
  stdio: 'inherit',
  env: { ...process.env, LOCALAPPDATA: profile, WEBVIEW2_USER_DATA_FOLDER: profile },
})
try {
  for (const n of [2, 4]) {
    let total = 0
    for (let i = 0; i < 420; i++) {
      assert.equal(app.exitCode, null, 'GoRef exited early')
      await wait(100)
      let contents
      try {
        contents = await readFile(file)
      } catch {
        continue
      }
      const length = Number(contents.readBigUInt64LE(contents.length - 8))
      const { items } = JSON.parse(JSON.parse(contents.subarray(-length - 8, -8)).board)
      total = items.filter((a) => a.parent === folder.id).length
      assert.equal(items.filter((a) => !a.parent).length, 2, 'Root items must survive both saves')
      if (total === n) break
    }
    assert.equal(total, n)
    console.log(
      n === 2
        ? 'PASS native Box window edited and saved its owner'
        : 'PASS native Box reattached and edited inside the original project',
    )
  }
} finally {
  if (app.exitCode === null) app.kill()
}
