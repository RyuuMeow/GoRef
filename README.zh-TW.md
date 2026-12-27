<p align="center"><a href="README.md">English</a> · <strong>繁體中文</strong> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.ja.md">日本語</a> · <a href="README.ko.md">한국어</a></p>

<h1 align="center">
  <img src="public/logo.svg" width="64" height="64" alt=""><br>
  GoRef
</h1>

<p align="center">Windows 與網頁版共用的參考板。在同一張畫布上排列圖片、逐格查看影片，還能調整 3D 模型的打光。</p>

<p align="center">
  <strong><a href="https://ryuumeow.github.io/GoRef/">開啟 GoRef 網頁版</a></strong> &nbsp;·&nbsp; <a href="#install">安裝 Windows 版</a>
</p>
<p align="center">
  <a href="#web">網頁版指南</a> &nbsp;·&nbsp; <a href="#start">快速上手</a> &nbsp;·&nbsp; <a href="#new">版本新功能</a> &nbsp;·&nbsp; <a href="#shortcuts">快捷鍵</a> &nbsp;·&nbsp; <a href="#build">從原始碼建置</a>
</p>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/goref-3d-dark.jpg">
  <img src="docs/images/goref-3d-light.jpg" width="100%" alt="GoRef 畫布左側是 Inakaya 餐廳模型、手寫註記與色票。右側是同一頭像的三個視角，選取的模型上方顯示 3D QuickBar。">
</picture>

<p align="center">
  <sub><a href="https://sketchfab.com/3d-models/japanese-restaurant-inakaya-97594e92c418491ab7f032ed2abbf596">Japanese Restaurant “Inakaya”</a> ／ <a href="https://sketchfab.com/Jellepostma">Jellepostma</a> &nbsp;·&nbsp; <a href="https://sketchfab.com/3d-models/stylized-anime-female-head-e8d04325a74e46a98a6494abe721a8b2">Stylized Anime Female Head</a> ／ <a href="https://sketchfab.com/rodesqa">Rodesqa</a><br>
  兩個模型皆採用 <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a> 授權。截圖中的視角與打光使用 GoRef 調整。</sub>
</p>

<a name="web"></a>

## 網頁版指南

在電腦或平板上[開啟 GoRef 網頁版](https://ryuumeow.github.io/GoRef/)，不必安裝。第一次開啟會看到 3D 相機。想從照片開始，可選「檔案 → 範例 → Basic」，或新增空白分頁。

1. **開啟或匯入**　從「檔案 → 開啟專案」選擇 `.goref`。要加入圖片、影片、PDF 或 Markdown，選「插入 → 匯入素材」。在「設定 → 常用工具」調整工具列。
2. **下載專案**　按「檔案 → 儲存」或 <kbd>Ctrl</kbd> + <kbd>S</kbd> 下載一份可繼續編輯的 `.goref`。原檔不會被覆寫。分頁上的星號代表還有修改沒下載。
3. **找回進度**　從「檔案 → 本機專案」開啟草稿或專案備份。**草稿只留在目前瀏覽器，不會跨裝置同步。** 清除網站資料、瀏覽器回收空間或結束私密瀏覽都可能讓草稿消失。換裝置前請先下載專案。

**手機與小視窗**　畫面寬度不足 600 或高度不足 520 CSS 像素時會切換為唯讀。點左上角的資料夾開啟專案或草稿。單指平移、雙指縮放，雙擊圖片可聚焦，雙擊空白處顯示全部。雙擊 Box 進入，從資料夾選單返回上一層。點 PDF 可翻頁，也能播放影音。放大視窗後即可繼續編輯。

<details>
<summary><strong>平板手勢、3D 操作與裁切</strong></summary>

| 使用選取工具時 | 動作 |
| --- | --- |
| 單點物件或空白處 | 選取或取消選取 |
| 單指拖曳 | 從已選物件開始可移動它，從空白處或未選物件開始可平移畫布 |
| 連點兩下，第二下按住拖曳 | 框選多個物件 |
| 長按 | 開啟該處的右鍵選單 |
| 雙指移動或捏合 | 平移或縮放畫布 |
| 雙指或三指連點兩下 | 分別為復原、重做 |

- **3D**　選取模型，點 QuickBar 的方塊。單指旋轉、雙指平移或縮放、三指拖曳調整光源。再點方塊或點外面退出。
- **裁切**　長按素材選「裁切」。拖曳邊角改變範圍，拖曳框內移動範圍。點外面套用，按 Esc 取消。
- **操作偏好**　在「設定 → 操作偏好 → 觸控操作」調整長按時間（預設 450 毫秒）、復原手勢與只用觸控筆繪圖。按 F1 可查看手勢圖解。

</details>

<details>
<summary><strong>編輯素材、加入連結與瀏覽器限制</strong></summary>

- **整理素材**　點右上角的素材庫，依名稱、標籤、群組、文字或網址搜尋。拖曳素材可調整圖層順序。多選後可用 QuickBar 群組或排列，也能把素材拖進 Box。
- **加入影音**　從「插入」加入影音直連或 YouTube、Vimeo、bilibili、Spotify、SoundCloud 網址。開啟預覽會連線到來源網站，部分網站會限制嵌入。只想保留網址時可選「書籤」。長按本機音訊，選「裁切音訊」即可調整片段。
- **使用選單**　若快捷鍵被瀏覽器占用，可從主選單執行。「檔案 → 操作說明」提供快捷鍵與手勢圖解。分離分頁成獨立視窗、視窗置頂與引用本機路徑等功能限 Windows 版。
- **大型畫布**　縮小時會使用較小的圖片與模型預覽，儲存時保留原檔。一般最多復原 60 步，1 萬個物件時約 24 步。影音播放取決於瀏覽器支援的解碼器。3D 需要 WebGL 2。

</details>

<details>
<summary><strong>離線使用、跨裝置開檔與匯出分享</strong></summary>

- **離線使用**　在支援的私人裝置上，連網開啟「設定 → 專案與儲存 → 啟用離線使用」。等按鈕變成「關閉離線使用」再斷網。外部網站與嵌入播放器仍需連線。關閉離線使用會保留草稿。
- **本機備份**　第一次編輯後會自動儲存草稿，下載專案後改列為備份。若另一分頁已有較新的版本，請依提示下載以保留自己的修改。重新整理後可還原分頁，復原紀錄只保留到本次編輯結束。
- **從 Windows 移轉**　瀏覽器無法直接讀取專案裡的 Windows 路徑。依「重新連結素材」提示選取缺少的檔案，再儲存即可下載內嵌素材的專案。跨瀏覽器分頁複製物件時，請讓來源分頁保持開啟。
- **圖片或單一素材**　從「檔案 → 匯出與分享」匯出單一素材，或把目前這層畫布或選取範圍下載為 PNG。可選透明背景與長邊 1024、2048、4096 px。先暫停影片，Box 和未載入的素材會顯示名稱。
- **分享副本**　一般儲存會保留裁切前的原檔。匯出分享用 `.goref` 會套用裁切與音訊剪輯。分享前請檢查所有 Box、網址和未裁切的副本，裡面可能還有完整原檔。匯出只會下載檔案。
- **轉檔**　網頁版內建 FFmpeg。裁切影片與 GIF 時，每個來源上限為 256 MiB，請保持分頁開啟。影片輸出為 MP4，GIF 保留動畫，剪輯過的音訊轉為 WAV。

</details>

<a name="install"></a>

## 在 Windows 上安裝

GoRef 適用於 **Windows x64**，需要 **Microsoft Edge WebView2 Runtime**。可至 [GitHub Releases](https://github.com/RyuuMeow/GoRef/releases) 選擇版本，或[從原始碼建置](#build)。

| 版本 | 檔案 | 使用方式 |
| --- | --- | --- |
| 安裝版 | `GoRef_<version>_x64-setup.exe` | 雙擊 `.goref` 即可開啟專案，檔案總管也會顯示畫布縮圖。可在安裝精靈最後一頁取消關聯。 |
| 免安裝版 | `GoRef_<version>_x64-portable.exe` | 直接執行，或把專案拖到執行檔上開啟。免安裝版不會註冊檔案關聯。 |

介面預設跟隨 Windows 顯示語言。可在「**設定 → 外觀主題 → 語言**」選擇英文、繁體中文、簡體中文、日文或韓文。其他語系會使用英文。

<a name="start"></a>

## 快速上手

### 比較模型視角與打光

把 GLB 檔拖到畫布上，選取模型後按兩次 <kbd>Ctrl</kbd> + <kbd>D</kbd>，再將三個模型排開。每份都有獨立的視角與光源，可以像上圖一樣並排比較正面、側面與斜側面。

按住 <kbd>Alt</kbd> 搭配滑鼠左鍵、中鍵或右鍵拖曳，分別旋轉視角、平移模型或調整打光。單選模型後用 <kbd>Alt</kbd> 加滾輪拉近或推遠。停止操作後，GoRef 會顯示靜態快照。

### 用照片和影片製作參考板

1. **收集素材。** 把檔案拖到畫布上，或按 <kbd>Ctrl</kbd> + <kbd>V</kbd> 貼上圖片、文字或網址。
2. **排出構圖。** 從空白處拖曳框選多個物件，在上方的 **QuickBar** 試試等高拼排、網格排版或瀑布流。調整間距時，選取範圍外的物件會留在原位。
3. **擷取影格。** 滑鼠移到影片上會顯示進度條。暫停在想要的畫面，選取影片後按 <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>B</kbd>，旁邊就會多一張靜態圖片。
4. **分析配色。** 選取剛擷取的圖片，點調色盤圖示產生色票。在「設定 → 操作偏好」可設定圖片取色上限，預設 6 色，可選 1 到 64 色。圖片顏色較少時會少取幾色。雙擊色格可修改顏色，按住 <kbd>Shift</kbd> 雙擊則會複製 HEX 色碼。
5. **儲存專案。** 按 <kbd>Ctrl</kbd> + <kbd>S</kbd> 儲存。按住右鍵拖曳可平移畫布，滾輪會以游標為中心縮放。

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/goref-dark.jpg">
  <img src="docs/images/goref-light.jpg" width="100%" alt="GoRef 開啟三個專案分頁。海岸參考板上選取了七個物件，可見 QuickBar、影片進度條和色票。">
</picture>

<a name="new"></a>

## 版本新功能

### [v1.14.1](https://github.com/RyuuMeow/GoRef/releases/tag/v1.14.1) 引用專案與工具設定

- **Windows 引用模式**　貼上的圖片和擷取畫面會直接存入 `.goref`。開啟舊專案後選「儲存」或「另存新檔」，GoRef 會自動打包舊版在 `.goref.media` 中產生且仍可讀取的素材。一般引用、缺失的路徑和舊資料夾都會保留。
- **工具設定**　各工具的設定會跨專案、視窗保留，重開 GoRef 也能沿用。新專案仍從選取工具開始。

### [v1.14.0](https://github.com/RyuuMeow/GoRef/releases/tag/v1.14.0) 設計原稿與引用素材

- **檔案物件**　將 PSD、CLIP、KRA、BLEND 或 AI 拖到畫布上。GoRef 會在本機快取可用的縮圖，沒有預覽時仍會顯示檔名和格式。雙擊檔案物件，Windows 版會開啟檔案，網頁版會下載原檔。
- **外部編輯（Windows）**　右鍵點選素材，選「用系統預設程式開啟」。引用素材會開啟原檔，內嵌素材和 Markdown 筆記則會開啟暫存副本，修改不會回寫專案。編輯引用原檔後，選「重新載入原檔」或「檔案 → 重新載入所有引用素材」。已鎖定的物件會略過。
- **舊版相容**　含檔案物件的專案需要 GoRef 1.14.0 以上版本。分享給舊版使用者時，可用「匯出舊版相容副本」將副本中的檔案物件轉成靜態圖片。

### [v1.13.0](https://github.com/RyuuMeow/GoRef/releases/tag/v1.13.0) 連續操作與手寫修正

- **連續使用工具**　預設開啟，可連續繪製或放置多個物件。按一下右鍵回到上次的選取或平移工具，按住右鍵拖曳則暫時平移。想每次放置後自動選取物件，可到「設定 → 操作偏好」關閉「連續使用工具」。
- **手寫修正**　選畫筆，點 QuickBar 上的 **T**。停筆片刻後，GoRef 會稍微修順線條、對齊字高和行底。每一筆仍可單獨編輯，復原一次就回到原筆跡。筆劃名稱只在素材庫顯示。鍵盤的 <kbd>T</kbd> 則會切換到文字工具。
- **自訂快捷鍵**　在「設定 → 快捷鍵」搜尋、修改或重設按鍵。預設用 <kbd>[</kbd> 縮小工具，<kbd>]</kbd> 放大。
- **取色圖釘**　圖釘和數值標籤可一起選取，標籤會盡量避開其他圖釘。點數值會選取圖釘並複製數值，拖曳數值可重新取色。首次使用預設只顯示 HSV，長按預覽的數字也更大。
- **影片平移**　平移時，暫停的影片會用快照，畫面內正在播放的影片會繼續播。預覽會嘗試跳過片頭的全黑或全白畫面，不影響播放進度。

### [v1.12.0](https://github.com/RyuuMeow/GoRef/releases/tag/v1.12.0) 取色器與畫布操作

- **取色器**　按 <kbd>I</kbd>，單擊放置圖釘，或按住拖曳，用放大鏡查看像素。放開預覽時不留圖釘。灰階預覽下會取到灰階色。在「設定 → 操作偏好」選擇要顯示的 HLS、HSV、RGB、HEX。
- **工具列**　在「設定 → 外觀主題」選擇左右位置、自動隱藏或隱藏右下角控制項。滑鼠靠近邊緣或點觸控把手可叫出工具列。畫布鎖定等狀態仍有圖示提示。
- **Markdown 與 Box**　直接貼上 Markdown 會建立可編輯的筆記。縮放時文字更清楚，換行、表格和閱讀位置更穩定。快速縮放時展開框會跟著內容，拖曳巢狀 Box 也會帶著內容移動。
- **選取與顯示**　在空心矩形內框選不會選到外框。收合心智圖不會重複開啟素材庫。Unlit 模式會保留舊版 glTF 的漫反射貼圖與自發光材質的底色。網頁選單、本機專案和觸控設定會跟隨介面語言。

## 在畫布上工作

- **整理場景。** 相關物件可以組成群組。按 <kbd>B</kbd> 放置 **Box**，把素材拖進去，雙擊預設會向下展開。選取 Box 後按 <kbd>Enter</kbd> 可切換到它的畫布，按 <kbd>Alt</kbd> + <kbd>←</kbd> 回到進入前的位置與倍率。在「設定 → 操作偏好 → 雙擊 Box 時」可選切頁、獨立分頁或向下展開。右鍵或長按 Box 可臨時選用任一種方式。向下展開後，可直接編輯裡面的物件，或把素材拖進、拖出。拖動資料夾會帶著整區移動。點別處會保持展開，再雙擊資料夾即可收合。Box 分頁會開在上方專案分頁旁，共用復原紀錄。從任一分頁儲存，都會存下整份專案。
- **對照不同專案（僅限 Windows）。** 把分頁拖到另一台螢幕，再把標題列拖回主視窗即可合併。在主視窗和分離視窗間複製物件，整組會以游標為中心貼上，保留相對位置、可編輯文字與 3D 視角。
- **標註畫面。** 用畫筆、箭頭和文字記錄想法。吸附輔助線可對齊邊緣、中心和等距間隔。標註會隨畫布一起縮放。
- **查看影音。** 在畫布上直接播放影片。音訊播放時可拖曳波形跳轉，按住 <kbd>Alt</kbd> 拖曳波形兩端可裁切。貼上支援的影音網址即可嵌入播放器。

### 常用工具與文件

首次使用可選「插畫與設計」、「寫作與企劃」或兩者，預覽工具列再套用。兩種用途都預設顯示畫筆、文字、擦除筆跡、Box 和吸附物件。之後可在「設定 → 常用工具」調整，或在工具列按右鍵、長按。選取與手掌固定保留。隱藏工具也會收起空白處右鍵選單中的對應項目。快捷鍵、拖放和物件吸附狀態都會保留。

桌面版和網頁版預設使用淺色主題與湖水藍強調色。「設定 → 操作偏好」中的「鎖定編輯時，用選取工具平移畫布」預設開啟。鎖定白板時，單點仍可選取，拖曳素材或空白處則平移畫布。解鎖後即可拖曳物件。

選好色票、Markdown、心智圖或 Box 後，點畫布決定位置。放置前按 Esc 可取消，按一下右鍵可回到上次使用的選取或平移工具。從右鍵或長按選單新增會直接放在該位置。

- **文字**　預設不加陰影。選取物件或反白部分文字，可在 QuickBar 切換粗體、斜體、底線與陰影。編輯時也能按 Ctrl + B、Ctrl + I、Ctrl + U。
- **Markdown**　從工具列或「插入 → 其他工具」新增筆記，也可拖入 UTF-8 的 `.md` 或 `.markdown` 檔。雙擊編輯，選取文字後在 QuickBar 套用格式。點外面或按 Ctrl + Enter 套用，Esc 取消。可另存為 `.md`。
- **PDF**　拖入檔案，選取後翻頁、輸入頁碼或擷取目前頁面成圖片。複製物件後能各自翻頁，兩份共用原檔。手機點一下 PDF 即可翻頁。加密文件需先以其他工具解除密碼。
- **心智圖**　單點選取節點，按旁邊的「＋」新增子節點，雙擊改名。把節點拖到另一個節點上，整條分支都會移過去。外框貼齊可見的最外側節點，新增、刪除或收合分支時，節點和文字大小不變。點擊放置時，主節點會落在游標處。拖曳主節點可移動整張圖，新增或收合分支時主節點留在原位。Tab 新增子節點，Enter 新增同層，F2 改名。

Box 向下展開的範圍和心智圖分支的收合狀態會跟著專案儲存。PDF 閱讀頁碼、Markdown 捲動位置與影音播放進度只記在目前的裝置或瀏覽器，清除本機資料後會重設。閱讀和播放不會讓專案顯示為未儲存。

按 F1 或選「檔案 → 操作說明」查看快捷鍵與網頁版觸控手勢圖解。版本和第三方授權在「設定 → 關於」。

含上述物件的專案需要支援文件的版本。在 Windows 版分享給 v1.10.2 使用者時，選「檔案 → 匯出舊版相容副本」，把 PDF 目前頁面、筆記和展開的心智圖轉為靜態圖片。請保留原專案以便日後編輯。

## Windows 版的儲存與分享

在「**設定 → 專案與儲存**」選擇本機素材的儲存方式。既有專案也能切換，下次儲存時生效。

| 需求 | 做法 |
| --- | --- |
| 把素材和專案放在一起 | 預設的「**複製**」會將本機素材嵌入 `.goref`，相同內容只存一份。 |
| 沿用磁碟上的大型素材庫 | 「**引用**」會記錄本機原檔的路徑。貼上的圖片、擷取的畫面和已內嵌的素材會保留在專案裡。移動原檔後，可在缺失物件上按右鍵選「**重新連結**」。 |
| 把參考板交給他人 | 「**檔案 → 匯出專案分享**」會把引用的本機素材打包到另一份專案，原專案保持不變。線上素材仍需網路連線。 |

<details>
<summary><strong>支援格式、裁切與相容性</strong></summary>

- GoRef 使用 `.goref`，目前無法開啟 PureRef 的 `.pur`。
- 圖片支援 PNG、JPEG、WebP、GIF、BMP 和 AVIF。影音播放取決於 Windows 與 WebView2 可用的解碼器，嵌入式播放也受來源網站限制。
- 匯入 3D 模型需要 WebGL 2，支援 GLB、自包含的 glTF、OBJ 和 STL，單檔上限 256 MiB。建議將貼圖打包進 GLB。外部資源與 Draco 壓縮目前不支援。
- 儲存工作專案會保留裁切前的資料。複製或匯出分享時，已裁切的物件只保留可見範圍或選定片段，已裁切的模型會轉為 PNG。複製或匯出裁切後的影片與 GIF 需要將 FFmpeg 加入 `PATH`，影片轉檔還需要 `libx264`。

</details>

<a name="shortcuts"></a>

## 快捷鍵

| 按鍵 | 功能 |
| --- | --- |
| <kbd>I</kbd> | 取色器 |
| <kbd>[</kbd> / <kbd>]</kbd> | 縮小／放大工具 |
| <kbd>F</kbd> / <kbd>0</kbd> | 符合選取範圍／顯示全部 |
| <kbd>Ctrl</kbd> + <kbd>L</kbd> | 開關浮動素材庫 |
| <kbd>G</kbd> | 切換選取圖片的黑白預覽 |
| <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>B</kbd> | 將影片影格或 3D 視角烘焙成圖片 |
| <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>M</kbd> | 分離目前分頁或合併回主視窗（僅限 Windows） |
| <kbd>Ctrl</kbd> + <kbd>R</kbd> | 鎖定或解除所有畫布的編輯鎖定 |
| <kbd>Tab</kbd> / <kbd>F11</kbd> | 切換專注模式 |
| <kbd>F1</kbd> | 查看操作說明 |

<a name="build"></a>

## 從原始碼建置

### 建置網頁版

在儲存庫根目錄使用 Node.js 24。執行 `npm ci` 後，用 `npm run web` 啟動開發伺服器。

執行 `npm run build:web` 產生 `web/dist/`，再用 `npx vite preview web --port 4173 --strictPort` 預覽。正式部署請使用 HTTPS。詳見[網頁版測試與部署](docs/web.zh-TW.md#web-tests)。

### Windows 桌面版

GoRef 使用 React、TypeScript、Tauri 2 和 Rust。在 Windows x64 安裝 Node.js 24、Rust 的 MSVC 工具鏈、Visual Studio 2022 C++ 建置工具與 WebView2，於儲存庫根目錄執行以下指令啟動桌面開發版。

```powershell
npm ci
npm run tauri -- dev
```

執行單元測試，並建置 Windows 執行檔與 NSIS 安裝程式。

```powershell
npm test
npm run tauri -- build
```

建置結果位於 `src-tauri/target/release/`。打包與簽章驗證方式請見[發行工作流程](.github/workflows/release.yml)。

## 參與開發

[回報問題](https://github.com/RyuuMeow/GoRef/issues)時請附上 GoRef 版本、Windows 版本、重現步驟及預期結果。修改翻譯時，請編輯對應的[語言檔](locales/)，保留英文鍵名與參數占位符。

[完整操作指南](docs/guide.zh-TW.md) · [更新紀錄（英文）](CHANGELOG.md) · [發行指南（英文）](RELEASING.md) · [素材來源（英文）](SAMPLE.md)

GoRef 採用 [GPL-3.0-only](LICENSE) 授權。隨附元件的授權請見[第三方聲明](public/NOTICE.txt)。
