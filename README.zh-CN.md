<p align="center"><a href="README.md">English</a> · <a href="README.zh-TW.md">繁體中文</a> · <strong>简体中文</strong> · <a href="README.ja.md">日本語</a> · <a href="README.ko.md">한국어</a></p>

<h1 align="center">
  <img src="public/logo.svg" width="64" height="64" alt=""><br>
  GoRef
</h1>

<p align="center">Windows 桌面参考板。在同一张画布上排列图片、浏览视频片段，还能调整 3D 模型的光照。</p>

<p align="center">
  <a href="#install">安装</a> &nbsp;·&nbsp; <a href="#start">快速上手</a> &nbsp;·&nbsp; <a href="#shortcuts">快捷键</a> &nbsp;·&nbsp; <a href="#build">从源码构建</a>
</p>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/goref-3d-dark.jpg">
  <img src="docs/images/goref-3d-light.jpg" width="100%" alt="GoRef 画布左侧是 Inakaya 餐厅模型、手写批注和调色板。右侧是同一头像的三个视角，所选模型上方显示 3D QuickBar。">
</picture>

<p align="center">
  <sub><a href="https://sketchfab.com/3d-models/japanese-restaurant-inakaya-97594e92c418491ab7f032ed2abbf596">Japanese Restaurant “Inakaya”</a> ／ <a href="https://sketchfab.com/Jellepostma">Jellepostma</a> &nbsp;·&nbsp; <a href="https://sketchfab.com/3d-models/stylized-anime-female-head-e8d04325a74e46a98a6494abe721a8b2">Stylized Anime Female Head</a> ／ <a href="https://sketchfab.com/rodesqa">Rodesqa</a><br>
  两个模型均采用 <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a> 许可。截图中的视角和光照在 GoRef 中调整。</sub>
</p>

<a name="install"></a>

## 安装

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

## 在画布上工作

- **整理场景。** 把相关对象编为一组。按 <kbd>B</kbd> 放置一个 **Box**，将素材拖入，双击即可进入独立画布。按 <kbd>Alt</kbd> + <kbd>←</kbd> 回到之前的位置和缩放比例。
- **对比项目。** 把标签页拖到另一台显示器上，再把标题栏拖回主窗口即可合并。在主窗口和分离窗口之间复制对象时，整组对象会以指针为中心粘贴，保留相对位置、可编辑文字和 3D 视角。
- **标注画面。** 用画笔、箭头和文字记录想法。吸附辅助线可以对齐边缘、中心和等距间隔。标注随画布一起缩放。
- **查看音视频。** 在画布上直接播放视频。播放音频时，拖动波形可跳转，按住 <kbd>Alt</kbd> 拖动波形两端可裁剪音频。粘贴支持的媒体网址即可嵌入播放器。

## 保存与分享

在“**设置 → 项目与保存**”中选择本地素材的保存方式。已有项目也可以切换，下次保存时生效。

| 需求 | 操作 |
| --- | --- |
| 把素材与项目放在一起 | 默认的“**复制**”会把本地素材嵌入 `.goref`，相同内容只保存一份。 |
| 继续使用磁盘上的大型素材库 | “**链接文件**”会记录文件路径。移动原文件后，可右键点击缺失的素材并选择“**重新链接**”。 |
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
| <kbd>F</kbd> / <kbd>0</kbd> | 适应选区／显示全部 |
| <kbd>Ctrl</kbd> + <kbd>L</kbd> | 显示或隐藏浮动素材库 |
| <kbd>G</kbd> | 切换所选图片的黑白预览 |
| <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>B</kbd> | 将视频帧或 3D 视角保存为图片对象 |
| <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>M</kbd> | 分离当前标签页或合并回主窗口 |
| <kbd>Ctrl</kbd> + <kbd>R</kbd> | 锁定或解锁所有画布的编辑功能 |
| <kbd>Tab</kbd> / <kbd>F11</kbd> | 切换专注模式 |
| <kbd>F1</kbd> | 查看操作说明 |

<a name="build"></a>

## 从源码构建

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
