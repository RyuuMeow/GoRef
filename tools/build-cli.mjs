import { execFileSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'

if (process.platform === 'win32') {
  mkdirSync('src-tauri/target', { recursive: true })
  execFileSync('rustc', ['--edition', '2021', '-O', 'src-tauri/cli.rs', '-o', 'src-tauri/target/goref-cli.exe'], {
    stdio: 'inherit',
  })
}
