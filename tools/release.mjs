import { readFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { createPrivateKey, createPublicKey, createHash, sign, verify } from 'node:crypto'
import pkg from '../package.json' with { type: 'json' }
import './sync-version.mjs'
const env = process.env.GOREF_UPDATE_PRIVATE_KEY
if (!env && process.env.CI) throw Error('Missing GOREF_UPDATE_PRIVATE_KEY')
const key = createPrivateKey(env || readFileSync('.signing/goref-update.pem'))
const pub = createPublicKey(key)
if (key.asymmetricKeyType !== 'ed25519' || pub.export({ format: 'jwk' }).x !== pkg.goref.updatePublicKey)
  throw Error('Release signing key does not match package.json')
const root = 'src-tauri/target/release/'
const prefix = 'GoRef_' + pkg.version + '_x64-'
const setup = prefix + 'setup.exe'
const hashes = []
mkdirSync('release', { recursive: true })
function stage(name, data) {
  writeFileSync('release/' + name, data)
  hashes.push(createHash('sha256').update(data).digest('hex') + '  ' + name)
}
for (const [file, path] of [
  [setup, 'bundle/nsis/' + setup],
  [prefix + 'portable.exe', 'goref.exe'],
]) {
  const data = readFileSync(root + path)
  if (data[0] !== 77 || data[1] !== 90) throw Error('Missing Windows executable')
  const digest = createHash('sha256').update(data).digest()
  const message = Buffer.concat([Buffer.from('GoRef v1\n' + file + '\n'), digest])
  const sig = sign(null, message, key)
  if (!verify(null, message, pub, sig)) throw Error('Signature verification failed')
  stage(file, data)
  stage(file + '.sig', sig)
  console.log('Signed ' + file)
}
writeFileSync('release/SHA256SUMS.txt', hashes.join('\n') + '\n')
