# 用 Agent 操作 Windows 版 GoRef

先啟動 GoRef，再到「設定 → AI 與 CLI」查看權限。第一次使用預設為「唯讀」，已選過的權限會保留。確認 Agent 能讀到正確的分頁後，再切到「編輯」試畫流程圖。網頁版沒有這個入口。

| 權限 | Agent 能做的事 |
| --- | --- |
| 關閉 | 不接受本機指令 |
| 唯讀（預設） | 查看目前畫面與選取、追蹤最近的變更、列出分頁、讀取畫布與 Markdown，擷取局部預覽、影片畫格、PDF 頁面、原圖或模型視角 |
| 編輯 | 另可開啟專案、新增或切換分頁、匯入素材、編輯、復原、重做及儲存 |

設定會記住，下次開啟 GoRef 就能直接使用。**同一個 Windows 帳號執行的其他程式也可使用這項權限**，用完可以切回「關閉」。GoRef 只接受本機連線。若 Agent 在雲端執行，需要能在這台 Windows 電腦上執行命令的工具才能連上。將預覽圖或文字交給雲端 Agent 前，請確認內容適合分享。

## 第一次試用

1. 請使用 Windows 安裝版，單檔免安裝版不附 CLI 和 Skill 檔案。若用過 CLI Preview，請先關閉預覽版，再安裝正式版，並在第三步更新 Skill 的執行檔路徑。兩版共用分頁工作階段和偏好設定。
2. 從安裝資料夾開啟 PowerShell，執行下面的指令。第一行會列出分頁。第二行將目前畫布存成一張圖，輸出檔名必須尚未使用。

   ```powershell
   .\goref-cli.exe tabs
   .\goref-cli.exe snapshot --out "$env:TEMP\GoRef-preview.png"
   ```

3. 在「設定 → AI 與 CLI」勾選安裝位置，按「加入 Skill」。GoRef 會依本機資料夾預選，安裝後若未出現，請重新啟動 Agent。也可複製 CLI 或 Skill 的路徑，或直接執行 `.\goref-cli.exe skill` 查看用法。
4. 試著對 Agent 說「請讀取目前 GoRef 分頁，告訴我畫布上有哪些想法。只看我選取的物件，先不要修改。」
5. 開啟編輯權限後，可以試「在背景新增名為『構圖流程』的分頁，用便條和箭頭把蒐集、篩選、配色串起來，給我看預覽，保留我目前的分頁。」一批編輯可在對應的分頁復原一次。

## Skill 安裝位置

- Codex、Cursor、GitHub Copilot、Gemini CLI、OpenCode 可共用 `~/.agents/skills/goref/`。
- Claude Code 使用 `~/.claude/skills/goref/`，Antigravity 使用 `~/.gemini/config/skills/goref/`。

按下「加入 Skill」才會寫入選定位置。可以更新 GoRef 安裝的版本，手動修改過的同名檔案會保留。安裝不會變更 CLI 權限、PATH 或 Agent 的其他設定。

## 看目前畫面、選取和最近的變更

例如你選了兩張圖，可以跟 Agent 說「只看我選的兩張，幫我比較配色」。想讓它了解旁邊的便條和箭頭，再請它看目前畫面。兩種操作都會保留你的視角和選取。

在 PowerShell 執行以下指令，輸出檔請使用新檔名。

```powershell
$here = .\goref-cli.exe context | ConvertFrom-Json
$here.selected
'{"scope":"selection"}' | .\goref-cli.exe read --input -
'{"scope":"selection"}' | .\goref-cli.exe snapshot --input - --out selected.png
'{"scope":"viewport"}' | .\goref-cli.exe snapshot --input - --out current.png
@{since=$here.cursor} | ConvertTo-Json -Compress | .\goref-cli.exe changes --input -
.\goref-cli.exe changes --watch
```

- `context` 回報主視窗的使用中分頁、Box、縮放倍率、視野範圍、與視野相交的物件及目前選取。物件被其他內容蓋住時，仍可能列在範圍內。
- `selection` 只讀取或重畫選中的物件，即使它們有一部分在畫面外。沒有選取時，清單會是空的，匯出圖片則會提示尚未選取。
- `viewport` 讀取視野內的物件。擷取圖片時會保留當下畫布上的選取框、浮動工具列和其他覆蓋內容。請先讓主視窗顯示在畫面上。擷取範圍限於 GoRef 畫布。
- `changes` 可查最近 96 筆紀錄。把上次的 `cursor` 傳給 `since`，就只會收到之後的變更。Agent 可得知你切換分頁、平移縮放、改變選取，以及新增、移除或修改了哪些物件。紀錄只在記憶體內，關閉 CLI、切換權限或重啟 GoRef 時清除。
- `changes --watch` 先輸出最近紀錄，之後約每 0.4 秒檢查一次，有變更才輸出下一行。持續追蹤不會自動傳送截圖。按 Ctrl+C 停止。若收到 `reset: true` 或某筆紀錄標示 `truncated: true`，請重新讀取目前狀態。

若希望畫面和選取來自同一個時間點，請在兩個請求都附上 `context` 回傳的 `project` 和 `cursor`。中途切換分頁、改變選取或移動畫布時，GoRef 會要求重新確認目前狀態。修改物件仍須使用最新的 `revision`。

## 看影片、文件和圖片

先用 `read` 找到專案和物件的 ID。把下面的範例存成 UTF-8 的 `request.json`，換上你的 ID。時間單位為秒。

```json
{"project":"PROJECT","id":"VIDEO","start":1,"end":4,"count":4,"cols":2}
```

```powershell
.\goref-cli.exe frames --input request.json --out sheet.png
.\goref-cli.exe frames --input request.json --out-dir frames
```

第一行產生一張帶時間碼的四格圖。第二行把每格存成獨立 PNG，並用 `index.json` 記錄時間。檔名或資料夾名稱必須是新的。也可指定單個時間 `time` 或時間清單 `times`。一次最多 36 格，輸出超過 32 MiB 時可減少格數或縮小 `edge`。擷取時不會跳轉畫布上的影片。

- `pages` 同樣支援單張或分檔輸出。用 `page`、`pages` 或 `start` 和 `end` 指定 PDF 頁碼。
- `markdown` 直接回傳全文。可選填 `start` 和 `end` 限定行數。行號和頁碼都從 1 起算，包含結束行或頁。
- `image` 輸出原圖，可用 `region` 指定原圖上的像素範圍。模型的 `model` 指令可用角度指定 `yaw`、`pitch` 和縮放 `zoom`。
- 要在視野外新增物件，可請 Agent 查看 `read` 的 `visibleRegion`，在範圍外選一塊空位。支援負座標。新增需要編輯權限，完成後可擷取局部預覽，畫面會留在原位。

## 使用範圍

- Agent 可以透過自己的搜尋工具找參考圖，把有權使用的圖片下載到這台電腦，再請 GoRef 匯入並附上來源。GoRef 不會自動搜尋或上傳畫布。
- 除了目前畫面擷取，其他預覽依物件資料重畫，不包含工具列。部分影音、無法讀取或尚未載入的媒體可能顯示替代圖。局部預覽不會改變你的視角。
- 只管理主視窗裡的分頁。若同一個專案有分離的 Box 視窗，請先併回主視窗再編輯。開啟其他專案需要啟用分頁模式。
- 修改時會核對專案和版本。如果你剛改了同一張畫布，Agent 必須先重新讀取。儲存指令只能寫回目前分頁既有的專案檔，新專案及需要升級格式的專案請先在 GoRef 裡另存。
- 遇到逾時，先重新讀取畫布確認結果，避免重複新增。可用 `.\goref-cli.exe help` 查詢指令。
