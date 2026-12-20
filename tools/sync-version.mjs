import { readFileSync, writeFileSync } from 'node:fs'
import { version as nodeVersion } from 'node:process'
import pkg from '../package.json' with { type: 'json' }

const { version } = pkg
if (!/^\d+\.\d+\.\d+$/.test(version)) throw Error('Expected a stable x.y.z version in package.json')
if (process.env.GITHUB_REF_TYPE === 'tag' && process.env.GITHUB_REF_NAME !== 'v' + version)
  throw Error('Git tag does not match package.json')
function sync(path, change) {
  const initial = readFileSync(path, 'utf8')
  const result = change(initial)
  if (result !== initial) {
    if (process.argv.includes('--check')) throw Error('Version mismatch in ' + path)
    writeFileSync(path, result)
  }
}
for (const [root, name] of [
  ['src-tauri', 'goref'],
  ['src-tauri/thumbnail', 'goref_thumbnail'],
]) {
  for (const file of ['Cargo.toml', 'Cargo.lock']) {
    sync(root + '/' + file, (content) => {
      const pattern = new RegExp('(name = "' + name + '"\\r?\\nversion = ")[^"]+"')
      if (!pattern.test(content)) throw Error('Missing package ' + name)
      return content.replace(pattern, (_, prefix) => prefix + version + '"')
    })
  }
}
sync('package-lock.json', (content) => {
  const lock = JSON.parse(content)
  if (lock.version === version && lock.packages[''].version === version) return content
  lock.version = lock.packages[''].version = version
  return JSON.stringify(lock, null, 2) + '\n'
})
console.log('GoRef v' + version + ' (Node ' + nodeVersion + ')')
