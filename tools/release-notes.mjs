import { readFileSync, writeFileSync } from 'node:fs'
import pkg from '../package.json' with { type: 'json' }

const { version } = pkg

const sections = readFileSync(new URL('../CHANGELOG.md', import.meta.url), 'utf8')
  .replace(/\r\n/g, '\n')
  .split(/^## /m)
  .slice(1)
  .filter((section) => section.split('\n', 1)[0].trim() === version)

if (sections.length !== 1) throw new Error('Expected one changelog section for ' + version)
const notes = sections[0].split('\n').slice(1).join('\n').trim()
if (!notes) throw new Error('Empty changelog section for ' + version)

const output = process.argv[2]
if (output) writeFileSync(output, notes + '\n')
else console.log(notes)
