import { execFileSync } from 'node:child_process'
if (process.platform === 'win32') {
  execFileSync(
    'cargo',
    [
      'build',
      '--locked',
      '--release',
      '--manifest-path',
      'src-tauri/thumbnail/Cargo.toml',
      '--target-dir',
      'src-tauri/thumbnail/target',
    ],
    { stdio: 'inherit' },
  )
}
