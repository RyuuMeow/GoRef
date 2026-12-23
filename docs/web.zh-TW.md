# GoRef 網頁版測試與部署

[開啟 GoRef 網頁版](https://ryuumeow.github.io/GoRef/) · [網頁版操作指南](../README.zh-TW.md#web) · [版本新功能](../README.zh-TW.md#new)

手機瀏覽、平板手勢、草稿復原、離線使用與匯出分享已整合到各語言的 README。

[English](../README.md#web) · [繁體中文](../README.zh-TW.md#web) · [简体中文](../README.zh-CN.md#web) · [日本語](../README.ja.md#web) · [한국어](../README.ko.md#web)

<a name="web-tests"></a>

## 技術與相容性

- `web/entry.ts` 直接載入桌面版的 `src/main.tsx`，共用選單、QuickBar、圖層、設定與樣式。`src/web/` 負責觸控、瀏覽器儲存及特有操作。範例使用 [既有測試素材](../SAMPLE.md)。
- 下載會建立內嵌素材的 `.goref` 副本。支援圖片、影片、音訊、模型、文字、形狀、筆畫、色票、取色圖釘、PDF、Markdown、心智圖、群組與 Box。線上來源保持為網址，重新連結的本機來源會內嵌至下載副本。
- 3D 需要 WebGL 2。模型每個檔案上限為 256 MiB，請把貼圖包入模型。瀏覽器編解碼器及裝置可用記憶體會影響大型專案。觸控筆模式不保證裝置硬體級的防誤觸。
- 使用 Node.js 24，在專案根目錄執行 `npm ci` 與 `npm run web` 開發。執行 `npm run build:web` 後用 `npx vite preview web --port 4173 --strictPort` 驗證建置版。正式部署需 HTTPS。
- 驗證時指定 `WEB_URL=http://localhost:4173/` 及需要時的 `CHROMIUM` 瀏覽器路徑。建置完成後可用 `node tests/web-menus.mjs` 和 `node tests/web-saves.mjs` 直接測試選單、控制列、草稿和備份。其餘依序執行 `node tests/web-layout.mjs`、`node tests/web-touch.mjs`、`node tests/web.mjs`、`node tests/web-offline.mjs` 和 `node tests/web-projects.mjs`。另執行 `node tests/web-workflows.mjs` 與 `node tests/web-codecs.mjs`。最後一組用系統的 ffmpeg 與 ffprobe 製作及驗證測試檔，使用網站時不用安裝這些工具。測試包含多尺寸工具列、觸控縮放、轉向、跨分頁衝突、離線載入、播放、模型與專案往返。另用 `npm test` 跑共用模組測試。

安裝 Playwright 的 WebKit 後，可執行 `node tests/web-recovery.mjs` 檢查私密分頁內的草稿復原。私密瀏覽結束前，仍需手動下載要保留的專案。

執行 `npm run build` 和 `npm run build:web` 後，可用 `node tests/performance.mjs` 測試兩個版本的圖片預覽、縮放、播放位置和原檔儲存。可用 `CHROMIUM` 指定瀏覽器路徑。測試輸出的 MiB 以圖片寬 × 高 × 4 位元組估算，只計算預覽像素。

## 後續驗證

實機檢查 iPadOS Safari、Apple Pencil、Android 相簿及軟鍵盤。另以 Windows 原生版與大量素材測試跨平台開檔、裁切、影片時間軸、記憶體與繪圖延遲。Windows 特有的置頂視窗、檔案總管整合與跨視窗停駐功能不在瀏覽器驗證範圍內。

## GitHub Pages 部署

1. 在 GitHub 專案的 **Settings → Pages → Build and deployment** 將 **Source** 選為 **GitHub Actions**。第一次啟用需要專案管理權限。
2. 在 **Actions → Deploy GoRef Web → Run workflow** 選擇 `main`，或等下一次合併到 `main`。流程會執行測試，依網站路徑建置並發布 `web/dist`。未啟用 Pages 時只會建置。桌面版維持原本的版本標籤發行流程。
3. 以 Actions 的部署網址開啟網站。不同網站不共用瀏覽器草稿，搬移前先在舊站下載 `.goref`，再到新站開啟。

在本機模擬專案網址可用 `npm run build:web -- --base=/GoRef/`，再用 `npx vite preview web --base=/GoRef/ --port 4173`，開啟 `http://localhost:4173/GoRef/`。
