# Releasing GoRef for Windows

The [release workflow](.github/workflows/release.yml) builds the x64 installer and portable executable on Windows. Pushing a tag that starts with `v` starts the workflow. A branch push alone does not publish a release.

## First release

1. Use [RyuuMeow/GoRef](https://github.com/RyuuMeow/GoRef) as the public repository. The repository root contains `package.json`, `src-tauri/`, and `.github/`. Push the reviewed branch before its tag.
2. Keep a backup of the existing Ed25519 update key outside the repository. In **Settings → Secrets and variables → Actions**, add the repository secret `GOREF_UPDATE_PRIVATE_KEY` with the complete multiline PEM, including the first and last lines. Do not commit the key, print it in logs, or include it in an archive.
3. Check that `git ls-files .signing` returns nothing. Review the workflow and build scripts before tagging. Limit who can push release tags.
4. Confirm that the repository slug and update public key in `package.json` match the app you intend to update. Changing the public key breaks update verification for existing installations.

## Prepare the release

Use the current version for the first release if it has not been published yet. For later versions, run `npm version patch --no-git-tag-version` from the repository root. Replace `patch` with `minor`, `major`, or an explicit three-part version as needed. The version script keeps the npm and Cargo manifests and lockfiles in sync. Tauri and the updater read the app version from `package.json`.

Add an English section to [CHANGELOG.md](CHANGELOG.md) with a heading such as `## 1.9.4`. Use third-level headings for subsections. Include user-visible changes, migration steps if needed, and the names of the two Windows downloads. Preview exactly what the release will say before tagging.

```powershell
node tools/sync-version.mjs --check
node tools/release-notes.mjs
npm ci
npm test
npm run tauri -- build
cargo test --manifest-path src-tauri/thumbnail/Cargo.toml --locked --release
cargo test --manifest-path src-tauri/Cargo.toml --locked --release
```

Commit the reviewed changes, including all version files and the changelog. Confirm the target commit is on the remote branch. From a clean checkout of that commit, run these commands only when ready to publish.

```powershell
$version = (Get-Content -Raw package.json | ConvertFrom-Json).version
git tag "v$version"
git push origin "v$version"
```

Push just the release tag. Older local tags may point to earlier workflows. The workflow checks the tag against the package version and stops if that changelog section is missing, empty, or duplicated. GitHub CLI reads the release body from that section, even for a release with no merged pull requests.

## Artifacts and verification

| File | Purpose |
| --- | --- |
| `GoRef_<version>_x64-setup.exe` | NSIS installer |
| `GoRef_<version>_x64-portable.exe` | Standalone executable |
| A matching `.exe.sig` for each executable | GoRef update signature covering the published filename and file digest |
| `GoRef-v<version>-source.zip` | Source from the tagged commit, including build instructions |
| `LICENSE`, `NOTICE.txt`, `SHA256SUMS.txt` | [GPL-3.0-only](LICENSE), [third-party notices](public/NOTICE.txt), and checksums |

Keep the published filenames intact. The updater checks for newer stable releases in the configured repository and verifies the matching signature before installing. Windows Authenticode signing is separate.

For an optional local signing check, use the matching key at `.signing/goref-update.pem` or provide it through `GOREF_UPDATE_PRIVATE_KEY`. No private key is needed for development or a normal build. Run the following after the desktop build. These commands do not publish files.

```powershell
node tools/release.mjs --check
if ($LASTEXITCODE) { throw "Signing failed" }
$version = (Get-Content -Raw package.json | ConvertFrom-Json).version
foreach ($type in 'setup', 'portable') {
  $env:GOREF_RELEASE_FIXTURE = (Resolve-Path "release/GoRef_${version}_x64-$type.exe").Path
  cargo test --manifest-path src-tauri/Cargo.toml --release --locked signed_release_fixture
  if ($LASTEXITCODE) { throw "Verification failed for $type" }
}
Remove-Item Env:GOREF_RELEASE_FIXTURE
```

## Upgrade checks

- On a clean Windows account, install the previous version. Check upgrades with the Explorer association both enabled and disabled.
- Test portable updates in a writable directory. The updater replaces the executable in place and tries to restore the previous binary if startup fails. A locked file may leave a `.GoRef-*.previous` backup.
- Keep an unsaved project open. In **Settings → About**, check for updates and exercise skipping, postponing, cancelling the save prompt, installing, and restarting.
- Reopen the project and confirm that file associations and launch-at-login preferences still match the user's choices.
