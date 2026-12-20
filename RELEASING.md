# GoRef Windows 發行指南

原始碼以 GPL-3.0-only 發行。完整授權見 [LICENSE](LICENSE)，第三方授權見 [NOTICE.txt](public/NOTICE.txt)。公開發行時保留同一標籤的完整原始碼、建置指令與授權檔。

## 首次發行

1. 建立公開儲存庫 [RyuuMeow/GoRef](https://github.com/RyuuMeow/GoRef)，以包含 `package.json`、`src-tauri`、`.github` 的資料夾為根目錄。
2. 備份本機更新私鑰 `.signing/goref-update.pem`。在儲存庫 Settings → Secrets and variables → Actions 建立名為 `GOREF_UPDATE_PRIVATE_KEY` 的 repository secret。內容使用完整多行 PEM，保留首尾兩行。請勿將私鑰加入 Git、原始碼封存檔或 Actions 日誌。
3. 提交前確認 `git ls-files .signing` 沒有輸出。建議限制誰可以建立發行標籤，發行前檢查工作流程及建置腳本。
4. 將對應版本的提交與 `v` 開頭的標籤推送到上述儲存庫。第一次使用原始版本即可。之後每次都要遞增版本號。

## 單一版本來源

版本號來自 `package.json` 的 `version`。設定頁、Tauri、Windows 資源及更新檢查都使用這個版本。更版可執行以下指令。

```powershell
npm version patch --no-git-tag-version
node tools/sync-version.mjs --check
npm test
```

也可把 `patch` 改為 `minor`、`major` 或明確的三段版本。將套件檔、兩組 Cargo 設定及各自的鎖檔一起提交。決定公開發行時，先推送該提交，再從同一提交執行以下指令。

```powershell
$version = (Get-Content -Raw package.json | ConvertFrom-Json).version
git tag "v$version"
git push origin "v$version"
```

## 產物與驗證

[release.yml](.github/workflows/release.yml) 在 Windows x64 建置 NSIS 安裝程式和單檔免安裝版。它會測試、簽署兩份檔案、用 GoRef 內建的驗證器再次檢查，並附上完整原始碼、授權、第三方聲明及 SHA-256 清單。每份 .exe 旁都要有同名 .exe.sig，發布後保留原檔名。

- 安裝包使用 `GoRef_<版本>_x64-setup.exe`。
- 免安裝版使用 `GoRef_<版本>_x64-portable.exe`。使用者下載後可以改名。
- 簽章涵蓋發行檔名與檔案雜湊，公鑰保存在 `package.json` 的 `goref.updatePublicKey`。這是 GoRef 更新驗證。Windows Authenticode 程式碼簽章需另備憑證。
- 自動更新只接受指定儲存庫的較新正式版本。更換公鑰會影響已發行程式的信任關係，請妥善備份原金鑰。
- 免安裝版需要所在目錄的寫入權限。下載與驗證完成後，GoRef 才會替換原執行檔。若啟動新程式失敗，會嘗試還原。若 Windows 仍鎖住執行中的舊檔，資料夾內可能留下 `.GoRef-*.previous` 備份。

在本機執行下列命令可產生 `release` 目錄的兩份二進位檔與簽章。這些命令不會發布版本。一般開發、測試和自行編譯都不需要私鑰。

```powershell
npm ci
npm run tauri -- build
node tools/release.mjs --check
foreach ($file in (Get-ChildItem release -Filter *.exe)) {
  $env:GOREF_RELEASE_FIXTURE = $file.FullName
  cargo test --manifest-path src-tauri/Cargo.toml --release --locked signed_release_fixture
}
```

## 發行前檢查

在乾淨的測試帳戶安裝上一版，分別驗證檔案關聯啟用和停用的升級情境。免安裝版另放在可寫入目錄內。保留一份已修改但未儲存的測試專案，從「設定 → 關於」檢查更新，確認略過、稍後、取消存檔、安裝與重啟。完成後再確認專案能重開，以及檔案關聯和開機啟動符合原本選擇。
