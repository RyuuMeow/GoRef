// Exercise the actual console binary and desktop WebView, with disposable
// profiles and copies of sample boards. No debugger or real user files.
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { once } from 'node:events'
import { createInterface } from 'node:readline'
import { mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { testProject } from './board.mjs'

const cli = path.resolve('src-tauri/target/goref-cli.exe')
const editor = path.resolve('src-tauri/target/release/goref.exe')
const flow = JSON.parse(
  spawnSync(cli, ['skill'], { encoding: 'utf8' }).stdout.split('```json')[1].split('```')[0],
)

for (const mode of ['off', 'default', 'read', 'edit']) {
  const profile = await mkdtemp(path.join(tmpdir(), 'goref-cli-'))
  const env = { ...process.env, LOCALAPPDATA: profile, WEBVIEW2_USER_DATA_FOLDER: profile }
  if (mode !== 'default') await writeFile(path.join(profile, 'cli.access'), mode)
  const board = path.join(profile, '測試.goref')
  const extra = path.join(profile, 'Extra.goref')
  await writeFile(board, await testProject())
  await writeFile(extra, await testProject())
  const app = spawn(editor, [board], { env, stdio: 'inherit' })
  const run = (cmd, arg = {}, ...flags) =>
    spawnSync(cli, [cmd, '--input', '-', ...flags], {
      encoding: 'utf8',
      timeout: 100000,
      env,
      input: JSON.stringify(arg),
    })
  const ok = (...args) => {
    const r = run(...args)
    assert.equal(r.status, 0, args[0] + ' failed ' + [r.stdout, r.stderr, r.error].join(' '))
    return JSON.parse(r.stdout)
  }
  function denied(...args) {
    const r = run(...args)
    assert.equal(
      r.status,
      1,
      args[0] + ' should have returned a server error. ' + [r.stdout, r.stderr].join(' '),
    )
    assert.ok(JSON.parse(r.stdout).error)
  }
  try {
    let ready = false
    for (let i = 0; i < 120; i++) {
      await delay(250)
      assert.equal(app.exitCode, null)
      try {
        if (!JSON.parse(await readFile(path.join(profile, 'tabs.json'), 'utf8')).files.length) continue
      } catch {
        continue
      }
      if (mode === 'off' || run('tabs').status === 0) {
        ready = true
        break
      }
    }
    if (mode === 'off') {
      assert.ok(ready)
      assert.equal(run('tabs').status, 2)
      continue
    }
    const tabs = ok('tabs', {}, '--instance', String(app.pid))
    assert.equal(tabs.access, mode === 'default' ? 'read' : mode)
    const initial = ok('read', { project: tabs.active })
    const context = ok('context')
    assert.equal(context.project, tabs.active)
    assert.deepEqual(context.selected, initial.selected)
    assert.deepEqual(context.visibleRegion, initial.visibleRegion)
    assert.deepEqual(
      ok('read', { scope: 'viewport' })
        .items.map((a) => a.id)
        .sort(),
      context.visible.sort(),
    )
    assert.deepEqual(ok('read', { scope: 'selection' }).items, [])
    denied('snapshot', { scope: 'selection' }, '--out', path.join(profile, 'empty.png'))
    denied('read', { scope: 'selection', cursor: 'old' })
    assert.equal(ok('changes', { since: 'old' }).reset, true)
    assert.equal(initial.items.length, 7)
    assert.equal(initial.items.find((a) => a.asset).asset.id, undefined)
    if (mode === 'default' || mode === 'read') {
      const photo = initial.items.find((a) => a.kind === 'image')
      const video = initial.items.find((a) => a.kind === 'video')
      const out = path.join(profile, 'crop.png')
      ok(
        'image',
        { project: initial.project, id: photo.id, region: { x: 5, y: 6, w: 64, h: 32 } },
        '--out',
        out,
      )
      const crop = await readFile(out)
      assert.deepEqual([crop.readUInt32BE(16), crop.readUInt32BE(20)], [64, 32])
      denied('image', { project: initial.project, id: video.id }, '--out', out + '.wrong')
      if (mode === 'default') {
        const viewport = path.join(profile, 'viewport.png')
        ok('snapshot', { project: tabs.active, scope: 'viewport', edge: 800 }, '--out', viewport)
        const pixels = await readFile(viewport)
        const ratio = pixels.readUInt32BE(16) / pixels.readUInt32BE(20)
        assert.ok(Math.abs(ratio - context.viewport.w / context.viewport.h) < 0.02)
        const clip = { project: initial.project, id: video.id, start: 1, end: 4, count: 4, edge: 640 }
        const sheet = path.join(profile, 'sheet.png')
        ok('frames', clip, '--out', sheet)
        assert.equal((await readFile(sheet)).readUInt32BE(16), 640)
        const dir = path.join(profile, 'frames')
        assert.equal(ok('frames', clip, '--out-dir', dir).count, 4)
        assert.deepEqual(JSON.parse(await readFile(path.join(dir, 'index.json'), 'utf8')), [1, 2, 3, 4])
        assert.notDeepEqual(
          await readFile(path.join(dir, '001.png')),
          await readFile(path.join(dir, '004.png')),
        )
        denied('frames', { project: initial.project, id: video.id, time: 10000 }, '--out', out + '.wrong')
        const unchanged = ok('read', { project: initial.project })
        assert.deepEqual(unchanged.view, initial.view)
        assert.equal(unchanged.revision, initial.revision)
      }

      ok(
        'snapshot',
        { project: initial.project, ids: [initial.items[0].id] },
        '--out',
        path.join(profile, 'view.png'),
      )
      denied('new')
      denied('apply', { ...flow, project: initial.project, revision: initial.revision })
      continue
    }
    const watcher = spawn(cli, ['changes', '--watch', '--instance', String(app.pid)], { env })
    const lines = createInterface({ input: watcher.stdout })
    const next = () =>
      once(lines, 'line', { signal: AbortSignal.timeout(15000) }).then(([line]) => JSON.parse(line))
    let project, revision
    try {
      assert.equal((await next()).project, tabs.active)
      const update = next()
      const created = ok('new', { background: true, title: '靈感' })
      project = created.project
      revision = created.revision
      const message = await update
      assert.ok(message.events.some((e) => e.type === 'open' && e.project === project))
      assert.equal(message.project, tabs.active)
    } finally {
      lines.close()
      watcher.kill()
    }
    denied('read', { project, scope: 'viewport' })
    const req = { ...flow, project, revision }
    const batch = ok('apply', req)
    assert.equal(batch.count, 3)
    assert.equal(ok('tabs').active, tabs.active)
    denied('apply', req)
    denied('apply', { project, revision: batch.revision, ops: [flow.ops[0], { op: 'invalid' }] })
    const inspection = ok('read', { project })
    assert.equal(inspection.items.length, 3)
    assert.equal(inspection.items[2].startAnchor.id, batch.aliases.start)
    const png = path.join(profile, '流程.png')
    ok('snapshot', { project, region: { x: 0, y: 0, w: 900, h: 300 }, edge: 1350 }, '--out', png)
    const bytes = await readFile(png)
    assert.equal(bytes.toString('hex', 0, 8), '89504e470d0a1a0a')
    assert.equal(bytes.readUInt32BE(16), 1350)
    assert.equal(bytes.readUInt32BE(20), 450)
    assert.notEqual(run('snapshot', { project }, '--out', png).status, 0)
    const undone = ok('undo', { project, revision: batch.revision })
    assert.equal(undone.count, 0)
    const redo = ok('redo', { project, revision: undone.revision })
    assert.equal(redo.count, 3)
    const image = ok('import', { project, revision: redo.revision, paths: [png], x: 10, y: 200 })
    assert.equal(image.count, 4)
    assert.equal(ok('read', { project, ids: image.added }).items[0].kind, 'image')
    const attribution = ok('apply', {
      project,
      revision: image.revision,
      ops: [{ op: 'update', id: image.added[0], set: { pinUrl: 'https://example.org/test' } }],
    })
    assert.equal(ok('focus', { project }).project, project)
    const ids = [batch.aliases.start]
    assert.deepEqual(ok('select', { project, revision: attribution.revision, ids }).selected, ids)
    const changes = ok('changes', { since: context.cursor })
    assert.equal(changes.reset, false)
    assert.equal(changes.project, project)
    assert.deepEqual(changes.selected, ids)
    assert.ok(changes.events.some((e) => e.type === 'edit' && e.source === 'cli' && e.added.includes(ids[0])))
    assert.ok(changes.events.some((e) => e.type === 'selection' && e.selected.includes(ids[0])))
    assert.deepEqual(ok('changes', { since: changes.cursor }).events, [])
    const scope = { project, scope: 'selection', cursor: changes.cursor }
    assert.deepEqual(
      ok('read', scope).items.map((a) => a.id),
      ids,
    )
    ok('snapshot', scope, '--out', path.join(profile, 'selected.png'))
    const before = ok('read', { project })
    const { x, y } = before.visibleRegion
    const region = { x: x - 1200, y: y - 1200, w: 500, h: 400 }
    const far = ok('apply', {
      project,
      revision: before.revision,
      ops: [{ op: 'add', kind: 'markdown', text: '# 文字\n第二行\n第三行', x: region.x, y: region.y }],
    })
    const md = { project, id: far.added[0] }
    assert.equal(ok('markdown', md).text, '# 文字\n第二行\n第三行')
    assert.equal(ok('markdown', { ...md, start: 2, end: 2 }).text, '第二行')
    ok('snapshot', { project, region, edge: 800 }, '--out', path.join(profile, 'outside.png'))
    const after = ok('read', { project, region })
    assert.deepEqual(after.view, before.view)
    assert.deepEqual(after.selected, before.selected)
    assert.equal(after.items[0].id, md.id)
    const opened = ok('open', { path: extra })
    const update = ok('apply', { project: opened.project, revision: opened.revision, ops: flow.ops })
    assert.equal(update.count, 10)
    ok('save', { project: opened.project, revision: update.revision })
    assert.notDeepEqual(await readFile(extra), await readFile(board))
    assert.equal(ok('read', { project: tabs.active }).items.length, 7)
  } finally {
    const closed = once(app, 'exit')
    if (app.kill()) await closed
    console.log('Checked CLI profile', mode)
  }
}
