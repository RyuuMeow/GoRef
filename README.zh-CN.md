<p align="center"><a href="README.md">English</a> · <a href="README.zh-TW.md">繁體中文</a> · <strong>简体中文</strong> · <a href="README.ja.md">日本語</a> · <a href="README.ko.md">한국어</a></p>

<h1 align="center">
  <img src="public/logo.svg" width="64" height="64" alt=""><br>
  GoRef
</h1>

<p align="center">适用于 Windows 和浏览器的参考板。在同一张画布上排列图片、逐帧查看视频，还能调整 3D 模型的光照。</p>

<p align="center">
  <strong><a href="https://ryuumeow.github.io/GoRef/">打开 GoRef 网页版</a></strong> &nbsp;·&nbsp; <a href="#install">安装 Windows 版</a>
</p>
<p align="center">
  <a href="#web">网页版指南</a> &nbsp;·&nbsp; <a href="#start">快速上手</a> &nbsp;·&nbsp; <a href="#new">版本新功能</a> &nbsp;·&nbsp; <a href="#shortcuts">快捷键</a> &nbsp;·&nbsp; <a href="#build">从源码构建</a>
</p>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/goref-3d-dark.jpg">
  <img src="docs/images/goref-3d-light.jpg" width="100%" alt="GoRef 画布左侧是 Inakaya 餐厅模型、手写批注和调色板。右侧是同一头像的三个视角，所选模型上方显示 3D QuickBar。">
</picture>

<p align="center">
  <sub><a href="https://sketchfab.com/3d-models/japanese-restaurant-inakaya-97594e92c418491ab7f032ed2abbf596">Japanese Restaurant “Inakaya”</a> ／ <a href="https://sketchfab.com/Jellepostma">Jellepostma</a> &nbsp;·&nbsp; <a href="https://sketchfab.com/3d-models/stylized-anime-female-head-e8d04325a74e46a98a6494abe721a8b2">Stylized Anime Female Head</a> ／ <a href="https://sketchfab.com/rodesqa">Rodesqa</a><br>
  两个模型均采用 <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a> 许可。截图中的视角和光照在 GoRef 中调整。</sub>
</p>

<a name="web"></a>

## 网页版指南

在电脑或平板上[打开 GoRef 网页版](https://ryuumeow.github.io/GoRef/)，无需安装。首次打开时会看到 3D 相机模型。想从照片开始，可以选择“文件 → 示例 → Basic”，也可以新建空白标签页。

1. **打开或导入**　从“文件 → 打开项目”选择 `.goref` 文件。要添加图片、视频、PDF 或 Markdown，选择“插入 → 导入素材”。在“设置 → 常用工具”中调整工具栏。
2. **下载项目**　选择“文件 → 保存”或按 <kbd>Ctrl</kbd> + <kbd>S</kbd> 下载一份可继续编辑的 `.goref` 副本。原文件不会被覆盖。标签页上的星号表示还有修改尚未下载。
3. **找回进度**　从“文件 → 本地项目”打开草稿或项目备份。**草稿只保存在当前浏览器中，不会跨设备同步。** 清除网站数据、浏览器回收空间或结束隐私浏览都可能导致草稿丢失。更换设备前请先下载项目。

**手机与小窗口**　窗口宽度不足 600 或高度不足 520 CSS 像素时会切换为只读模式。点击左上角的文件夹打开项目或草稿。单指平移、双指缩放，双击图片聚焦，双击空白处显示全部。双击 Box 进入，从文件夹菜单返回上一级。点击 PDF 可翻页，也能播放音视频。放大窗口后即可继续编辑。

<details>
<summary><strong>平板手势、3D 操作与裁剪</strong></summary>

| 使用选择工具时 | 操作 |
| --- | --- |
| 点击对象或空白处 | 选择或取消选择 |
| 单指拖动 | 从已选对象开始可移动它，从空白处或未选对象开始可平移画布 |
| 连点两次，第二次按住拖动 | 框选多个对象 |
| 长按 | 打开该位置的右键菜单 |
| 双指移动或捏合 | 平移或缩放画布 |
| 双指或三指连点两次 | 分别为撤销、重做 |

- **3D**　选中模型，点击 QuickBar 上的立方体。单指旋转、双指平移或缩放、三指拖动调整光源。再次点击立方体或点击外部退出。
- **裁剪**　长按素材选择“裁剪”。拖动边角调整范围，拖动框内移动范围。点击外部应用，按 Esc 取消。
- **操作偏好**　在“设置 → 操作偏好 → 触控操作”中调整长按时间（默认 450 毫秒）、撤销手势及仅用触控笔绘图。按 F1 可查看手势图解。

</details>

<details>
<summary><strong>编辑素材、添加链接与浏览器限制</strong></summary>

- **整理素材**　点击右上角的素材库，按名称、标签、组、文字或网址搜索。拖动素材可调整图层顺序。多选后可用 QuickBar 编组或排列，也能把素材拖进 Box。
- **添加音视频**　从“插入”添加音视频直链或 YouTube、Vimeo、bilibili、Spotify、SoundCloud 网址。打开预览会连接到来源网站，部分网站会限制嵌入。只想保留网址时可选“书签”。长按本地音频，选择“裁切音频”即可调整片段。
- **使用菜单**　如果快捷键被浏览器占用，可从主菜单执行。“文件 → 操作说明”提供快捷键和手势图解。将标签页分离为独立窗口、窗口置顶和按路径链接本地文件等功能仅限 Windows 版。
- **大型画布**　缩小时会使用较小的图片和模型预览，保存时保留原文件。一般最多撤销 60 步，1 万个对象时约 24 步。音视频播放取决于浏览器支持的解码器。3D 需要 WebGL 2。

</details>

<details>
<summary><strong>离线使用、跨设备打开项目与导出分享</strong></summary>

- **离线使用**　在支持此功能的个人设备上，联网打开“设置 → 项目与保存 → 启用离线使用”。等按钮变成“关闭离线使用”后再断网。外部网站与嵌入式播放器仍需联网。关闭离线使用会保留草稿。
- **本地备份**　第一次编辑后会自动保存草稿，下载项目后改为项目备份。如果另一个标签页已有更新版本，请按提示下载以保留自己的修改。刷新后可以恢复标签页，撤销记录只保留到本次编辑结束。
- **从 Windows 迁移**　浏览器无法直接读取项目里的 Windows 路径。按“重新链接素材”的提示选择缺失的文件，再保存即可下载内嵌素材的项目。跨浏览器标签页复制对象时，请保持源标签页打开。
- **图片或单个素材**　从“文件 → 导出与分享”导出单个素材，或把当前层级的画布或选区下载为 PNG。可选透明背景和长边 1024、2048、4096 px。先暂停视频，Box 和未加载的素材会显示名称。
- **分享副本**　常规保存会保留裁剪前的原文件。导出用于分享的 `.goref` 会应用裁剪和音频剪辑。分享前请检查所有 Box、网址和未裁剪的副本，其中可能还有完整的原文件。导出只会下载文件。
- **转码**　网页版内置 FFmpeg。裁剪视频和 GIF 时，每个源文件上限为 256 MiB，请保持标签页打开。视频输出为 MP4，GIF 保留动画，剪辑后的音频转为 WAV。

</details>

<a name="install"></a>

## 在 Windows 上安装

GoRef 适用于 **Windows x64**，需要 **Microsoft Edge WebView2 Runtime**。可在 [GitHub Releases](https://github.com/RyuuMeow/GoRef/releases) 选择版本，也可以[从源码构建](#build)。

| 版本 | 文件 | 使用方式 |
| --- | --- | --- |
| 安装版 | `GoRef_<version>_x64-setup.exe` | 双击 `.goref` 即可打开项目，文件资源管理器还会显示画布缩略图。可在安装向导最后一页取消关联。 |
| 便携版 | `GoRef_<version>_x64-portable.exe` | 直接运行，或把项目拖到可执行文件上打开。便携版不会注册文件关联。 |

界面默认跟随 Windows 显示语言。在“**设置 → 外观主题 → 语言**”中可选择英语、繁体中文、简体中文、日语或韩语。其他语言环境下使用英语。

<a name="start"></a>

## 快速上手

### 比较模型视角和光照

将 GLB 文件拖到画布上，选中模型后按两次 <kbd>Ctrl</kbd> + <kbd>D</kbd>，再把三个模型排开。每份都有独立的视角和光源，可以像上图一样并排比较正面、侧面和斜侧面。

按住 <kbd>Alt</kbd> 配合鼠标左键、中键或右键拖动，分别旋转视角、平移模型或调整光照。单选模型后，按住 <kbd>Alt</kbd> 滚动滚轮可拉近或推远模型。停止操作后，GoRef 会显示静态快照。

### 用照片和视频制作参考板

1. **收集素材。** 把文件拖到画布上，或按 <kbd>Ctrl</kbd> + <kbd>V</kbd> 粘贴图片、文字或网址。
2. **调整布局。** 从空白处拖动鼠标框选多个对象，在上方的 **QuickBar** 里试试等高排列、网格排版或瀑布流。调整间距时，选区外的对象会留在原位。
3. **截取视频帧。** 将鼠标移到视频上显示进度条。暂停在想要的画面，选中视频后按 <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>B</kbd>，旁边就会多一张静态图片。
4. **分析配色。** 选中刚截取的图片，点击调色板图标提取颜色。双击色块可修改颜色，按住 <kbd>Shift</kbd> 双击可复制 HEX 色值。
5. **保存项目。** 按 <kbd>Ctrl</kbd> + <kbd>S</kbd> 保存。按住右键拖动可平移画布，滚轮会以鼠标指针为中心缩放。

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/goref-dark.jpg">
  <img src="docs/images/goref-light.jpg" width="100%" alt="GoRef 中打开了三个项目标签页。海岸参考板上选中了七个对象，可见 QuickBar、视频进度条和调色板。">
</picture>

<a name="new"></a>

## 版本新功能

### [v1.15.1](https://github.com/RyuuMeow/GoRef/releases/tag/v1.15.1) 便签宽度与分支方向

选中便签后，拖动左边或右边可固定宽度，文字会自动换行。双击侧边手柄可恢复自动宽度。快速添加的便签会沿用手动设置的宽度，并固定连接到对侧。例如从右边添加，就会连接到新便签的左侧。

### [v1.15.0](https://github.com/RyuuMeow/GoRef/releases/tag/v1.15.0) 便签、连线与 Windows CLI

- **串联想法。** 点击便签旁的箭头预览新分支，再次点击即可放置。直接拖到已有对象即可连接。线条和箭头都可选直线、折线或曲线，双击线条即可添加文字。
- **绘制与输入。** 点击两次或拖动即可绘制线条、箭头和矩形。矩形可调整填充颜色和透明度。新笔画的粗细默认随当前缩放比例调整。编辑文字或便签时，按 Enter 换行，Ctrl + Enter 完成。
- **Windows 安装版。** 在 **设置 → AI 与 CLI** 中添加 [GoRef Skill](skills/goref/SKILL.md)。默认只读，本机程序可以查看当前画面与选中内容、跟踪最近的更改、读取 Markdown、提取视频帧和 PDF 页面。允许修改时选择编辑，也可以关闭访问。单文件便携版不附带 CLI 和 Skill 文件。

### [v1.14.1](https://github.com/RyuuMeow/GoRef/releases/tag/v1.14.1) 链接项目与工具设置

- **Windows 链接模式**　粘贴的图片和截取的画面会直接存入 `.goref`。打开旧项目后选择“保存”或“另存为”，即可将 `.goref.media` 中旧版自动生成且能读取的文件打包进项目。普通链接、缺失的路径和原文件夹都会保留。
- **工具设置**　各工具的设置会跨项目和窗口保留，重新启动 GoRef 后也能沿用。新项目仍从选择工具开始。

### [v1.14.0](https://github.com/RyuuMeow/GoRef/releases/tag/v1.14.0) 设计源文件与引用素材

- **文件对象**　将 PSD、CLIP、KRA、BLEND 或 AI 拖到画布上。GoRef 会在本地缓存可用的缩略图，没有预览时仍会显示文件名和格式。双击文件对象，Windows 版会打开文件，网页版会下载原文件。
- **外部编辑（Windows）**　右键单击素材，选择“用系统默认应用打开”。引用素材会打开原文件，内嵌素材和 Markdown 笔记会打开临时副本，对副本的修改不会写回项目。编辑引用的原文件后，选择“重新加载原文件”或“文件 → 重新加载所有引用素材”。已锁定的对象会被跳过。
- **旧版兼容**　包含文件对象的项目需要 GoRef 1.14.0 或更高版本。与旧版用户分享时，可用“导出旧版兼容副本”将副本中的文件对象转为静态图片。

### [v1.13.0](https://github.com/RyuuMeow/GoRef/releases/tag/v1.13.0) 连续操作与手写修正

- **连续使用工具**　默认开启，可连续绘制或放置多个对象。单击右键回到上次的选择或平移工具，按住右键拖动则临时平移。新放置的对象会保持选中，方便直接调整。要在每次放置后切回选择工具，可在“设置 → 操作偏好”中关闭“连续使用工具”。
- **手写修正**　选择画笔，点击 QuickBar 上的 **T**。停笔片刻后，GoRef 会稍微平滑线条、对齐字高和基线。每一笔仍可单独编辑，撤销一次即可恢复原笔迹。笔画名称只在素材库中显示。键盘上的 <kbd>T</kbd> 则会切换到文字工具。
- **自定义快捷键**　在“设置 → 快捷键”中搜索、修改或重置按键。默认用 <kbd>[</kbd> 缩小工具，<kbd>]</kbd> 放大。
- **取色图钉**　图钉和数值标签可一起选中，标签会尽量避开其他图钉。点击数值会选中图钉并复制数值，拖动数值可重新取色。默认只显示 HSV，长按预览的数字也更大。
- **视频平移**　平移时，暂停的视频会使用快照，画面内正在播放的视频会继续播放。预览会尝试跳过片头的全黑或全白画面，不影响播放进度。

### [v1.12.0](https://github.com/RyuuMeow/GoRef/releases/tag/v1.12.0) 取色器与画布操作

- **取色器**　按 <kbd>I</kbd>，单击放置图钉，或按住拖动，用放大镜查看像素。松开预览时不留下图钉。灰度预览下会取到灰度色。在“设置 → 操作偏好”中选择要显示的 HLS、HSV、RGB、HEX。
- **工具栏**　在“设置 → 外观主题”中选择左右位置、自动隐藏或隐藏右下角控件。鼠标靠近边缘或点击触控把手即可唤出工具栏。画布锁定等状态仍有图标提示。
- **Markdown 与 Box**　直接粘贴 Markdown 会创建可编辑的笔记。缩放时文字更清晰，换行、表格和阅读位置更稳定。快速缩放时展开框会跟随内容，拖动嵌套的 Box 也会带着内容移动。
- **选择与显示**　在空心矩形内框选不会选中外框。折叠思维导图不会重复打开素材库。Unlit 模式会保留旧版 glTF 的漫反射贴图和自发光材质的底色。网页菜单、本地项目和触控设置会跟随界面语言。

## 在画布上工作

- **整理场景。** 把相关对象编为一组。按 <kbd>B</kbd> 放置一个 **Box**，将素材拖入，默认双击会向下展开。选中 Box 后按 <kbd>Enter</kbd> 进入内部画布。按 <kbd>Alt</kbd> + <kbd>←</kbd> 回到之前的位置和缩放比例。
- **隐藏图层。** 点击 QuickBar 的眼睛可隐藏选中的对象。要重新显示，在素材库点击图层或组旁的眼睛。显示状态会随项目保存。
- **合并复制为图片。** 框选对象后按 <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>C</kbd>，即可复制为一张 PNG。隐藏的图层会跳过。默认自动决定尺寸，背景透明，两者都能在“设置 → 操作偏好”中调整。
- **对比项目（仅限 Windows）。** 把标签页拖到另一台显示器上，再把标题栏拖回主窗口即可合并。在主窗口和分离窗口之间复制对象时，整组对象会以指针为中心粘贴，保留相对位置、可编辑文字和 3D 视角。
- **标注画面。** 用画笔、箭头和文字记录想法。吸附辅助线可以对齐边缘、中心和等距间隔。标注随画布一起缩放。
- **查看音视频。** 在画布上直接播放视频。播放音频时，拖动波形可跳转，按住 <kbd>Alt</kbd> 拖动波形两端可裁剪音频。粘贴支持的媒体网址即可嵌入播放器。

## Windows 版的保存与分享

在“**设置 → 项目与保存**”中选择本地素材的保存方式。已有项目也可以切换，下次保存时生效。

| 需求 | 操作 |
| --- | --- |
| 把素材与项目放在一起 | 默认的“**复制**”会把本地素材嵌入 `.goref`，相同内容只保存一份。 |
| 继续使用磁盘上的大型素材库 | “**链接文件**”会记录本地原文件的路径。粘贴的图片、截取的画面和已嵌入的素材会保留在项目中。移动原文件后，可右键点击缺失的素材并选择“**重新链接**”。 |
| 把参考板发给他人 | “**文件 → 导出分享项目**”会把链接的本地素材打包到另一个项目中，原项目保持不变。在线素材仍需联网访问。 |

<details>
<summary><strong>支持格式、裁剪与兼容性</strong></summary>

- GoRef 使用 `.goref`，目前无法打开 PureRef 的 `.pur` 文件。
- 图片支持 PNG、JPEG、WebP、GIF、BMP 和 AVIF。音视频播放取决于 Windows 与 WebView2 可用的解码器，嵌入式播放也受来源网站限制。
- 导入 3D 模型需要 WebGL 2，支持 GLB、自包含的 glTF、OBJ 和 STL，单个文件上限为 256 MiB。建议将贴图打包到 GLB 中。目前不支持外部资源和 Draco 压缩。
- 保存工作项目后仍可还原裁剪。复制或导出分享项目时，裁剪过的对象只保留可见区域或所选片段，裁剪过的模型会转为 PNG。复制或导出裁剪后的视频与 GIF 需要将 FFmpeg 加入 `PATH`，视频转码还需要 `libx264`。

</details>

<a name="shortcuts"></a>

## 快捷键

| 按键 | 功能 |
| --- | --- |
| <kbd>I</kbd> | 取色器 |
| <kbd>[</kbd> / <kbd>]</kbd> | 缩小／放大工具 |
| <kbd>F</kbd> / <kbd>0</kbd> | 适应选区／显示全部 |
| <kbd>Ctrl</kbd> + <kbd>L</kbd> | 显示或隐藏浮动素材库 |
| <kbd>G</kbd> | 切换所选图片的黑白预览 |
| <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>B</kbd> | 将视频帧或 3D 视角保存为图片对象 |
| <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>M</kbd> | 分离当前标签页或合并回主窗口（仅限 Windows） |
| <kbd>Ctrl</kbd> + <kbd>R</kbd> | 锁定或解锁所有画布的编辑功能 |
| <kbd>Tab</kbd> / <kbd>F11</kbd> | 切换专注模式 |
| <kbd>F1</kbd> | 查看操作说明 |

<a name="build"></a>

## 从源码构建

### 构建网页版

在仓库根目录使用 Node.js 24。运行 `npm ci` 后，用 `npm run web` 启动开发服务器。

运行 `npm run build:web` 生成 `web/dist/`，再用 `npx vite preview web --port 4173 --strictPort` 预览。正式部署请使用 HTTPS。

### Windows 桌面版

GoRef 使用 React、TypeScript、Tauri 2 和 Rust。在 Windows x64 上安装 Node.js 24、Rust 的 MSVC 工具链、Visual Studio 2022 C++ 生成工具和 WebView2，然后在仓库根目录运行以下命令启动桌面开发版。

```powershell
npm ci
npm run tauri -- dev
```

运行单元测试并构建 Windows 可执行文件与 NSIS 安装程序。

```powershell
npm test
npm run tauri -- build
```

构建结果位于 `src-tauri/target/release/`。打包和签名验证方式见[发布工作流](.github/workflows/release.yml)。

## 参与开发

[反馈问题](https://github.com/RyuuMeow/GoRef/issues)时请提供 GoRef 版本、Windows 版本、复现步骤和预期结果。修改翻译时，请编辑对应的[语言文件](locales/)，保留英文键名与参数占位符。

[操作指南（繁体中文）](docs/guide.zh-TW.md) · [更新日志（英文）](CHANGELOG.md) · [发布指南（英文）](RELEASING.md) · [素材来源（英文）](SAMPLE.md)

GoRef 采用 [GPL-3.0-only](LICENSE) 许可证。随附组件的许可信息见[第三方声明](public/NOTICE.txt)。
