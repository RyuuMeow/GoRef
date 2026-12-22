<p align="center"><strong>English</strong> · <a href="README.zh-TW.md">繁體中文</a> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.ja.md">日本語</a> · <a href="README.ko.md">한국어</a></p>

<h1 align="center">
  <img src="public/logo.svg" width="64" height="64" alt=""><br>
  GoRef
</h1>

<p align="center">A reference board for Windows. Arrange images, scrub through footage, and light 3D models on one canvas.</p>

<p align="center">
  <a href="#install">Install</a> &nbsp;·&nbsp; <a href="#start">Quick start</a> &nbsp;·&nbsp; <a href="#shortcuts">Shortcuts</a> &nbsp;·&nbsp; <a href="#build">Build from source</a>
</p>

[GoRef Web guide (繁體中文)](docs/web.zh-TW.md) · Edit on tablets and desktops or browse projects on phones. With Node.js 24, run `npm ci` and `npm run web` for development. Run `npm run build:web` for a static build in `web/dist/`.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/goref-3d-dark.jpg">
  <img src="docs/images/goref-3d-light.jpg" width="100%" alt="GoRef showing the Inakaya storefront with a handwritten note and color palette beside three views of a head model. The 3D QuickBar is open above the selected view.">
</picture>

<p align="center">
  <sub><a href="https://sketchfab.com/3d-models/japanese-restaurant-inakaya-97594e92c418491ab7f032ed2abbf596">Japanese Restaurant “Inakaya”</a> by <a href="https://sketchfab.com/Jellepostma">Jellepostma</a> &nbsp;·&nbsp; <a href="https://sketchfab.com/3d-models/stylized-anime-female-head-e8d04325a74e46a98a6494abe721a8b2">Stylized Anime Female Head</a> by <a href="https://sketchfab.com/rodesqa">Rodesqa</a><br>
  Both models are licensed under <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>. Views and lighting were adjusted in GoRef.</sub>
</p>

<a name="install"></a>

## Install

GoRef runs on **Windows x64** with the **Microsoft Edge WebView2 Runtime**. Choose a build from [GitHub Releases](https://github.com/RyuuMeow/GoRef/releases) or [build from source](#build).

| Build | File | What you get |
| --- | --- | --- |
| Installer | `GoRef_<version>_x64-setup.exe` | Open `.goref` files by double-clicking and see board thumbnails in Explorer. You can opt out on the last setup page. |
| Portable | `GoRef_<version>_x64-portable.exe` | Run the executable directly. Drop a project onto it to open it without registering a file association. |

The interface follows your Windows display language. Choose English, Traditional Chinese, Simplified Chinese, Japanese, or Korean in **Settings → Appearance → Language**. Other languages fall back to English.

<a name="start"></a>

## Quick start

### Compare angles and lighting

Drop a GLB file onto the canvas. Select the model, press <kbd>Ctrl</kbd> + <kbd>D</kbd> twice, and move the copies side by side. Each copy has its own camera and light, so you can compare a front view, a profile, and a three-quarter view as shown above.

Hold <kbd>Alt</kbd> and drag with the left, middle, or right button to orbit, pan, or move the light. Scroll with <kbd>Alt</kbd> to zoom the selected model. GoRef keeps a static preview while the model is idle.

### Build a board from photos and video

1. **Collect references.** Drop files onto the canvas. Paste an image, a note, or a URL with <kbd>Ctrl</kbd> + <kbd>V</kbd>.
2. **Arrange a selection.** Drag from empty space around several items. Use the **QuickBar** above them to try equal-height rows, a grid, or masonry. Adjust spacing without moving the rest of the board.
3. **Pick a frame.** Hover over the clip to reveal the timeline. Pause on a frame and press <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>B</kbd> with the video selected. A still appears beside the clip.
4. **Study the colors.** Select the still and click the palette icon. Under **Settings → Interaction**, set the image palette limit from 1 to 64 colors. The default is 6. Simple images may yield fewer colors. Double-click a swatch to edit it or hold <kbd>Shift</kbd> while double-clicking to copy its hex code.
5. **Save** with <kbd>Ctrl</kbd> + <kbd>S</kbd>. Right-drag to pan and scroll to zoom around the pointer.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/goref-dark.jpg">
  <img src="docs/images/goref-light.jpg" width="100%" alt="GoRef showing three project tabs and a coastal reference board with seven selected items, a video timeline, a color palette, and the QuickBar.">
</picture>

## Working on a board

- **Organize a scene.** Group items that belong together. Press <kbd>B</kbd> to place a **Box**, drop references into it, then double-click to expand its contents below the folder. Press <kbd>Enter</kbd> on a selected Box to switch to its canvas and <kbd>Alt</kbd> + <kbd>←</kbd> to return. Under **Settings → Interaction**, choose whether double-clicking a Box switches pages, opens a tab or expands the Box below its folder. Right-click or long-press for all three. Expanded Boxes stay open until you double-click the folder again. Edit items in place, drag them in or out, or drag the open folder to move its whole canvas. Box tabs sit beside the project in the top tab bar. All these views share one undo history. Saving from any of them saves the entire project.
- **Compare projects.** Drag a tab out to a second display. Drag its title bar back to dock it. Copy a selection between these windows and paste at the pointer with its layout, editable text, and 3D views intact.
- **Mark up a shot.** Draw with the pen, add arrows and text, or align edges, centers, and equal gaps with snapping guides. Annotations scale with the artwork.
- **Review motion and sound.** Play clips on the canvas. Drag a playing waveform to seek or <kbd>Alt</kbd>-drag either end to trim. Paste a supported video link to embed its player.

GoRef shows smaller previews of large photos and models when zoomed out. Zoom in for detail. Saved projects keep the original files. Undo keeps up to 60 steps and fewer on very large boards (about 24 steps with 10,000 objects).

### Favorite tools and documents

On first launch, choose **Art and design**, **Writing and planning**, or both and preview the toolbar. Both choices show Pen, Text, Erase strokes, Box, and Snap to objects by default. To change it later, open **Settings → Favorite tools**, right-click the toolbar, or press and hold it. Select and Pan stay visible. Hiding a tool also removes its quick-add entry from the canvas menu. Shortcuts, drag and drop, and object snapping keep working.

The desktop and web apps start with the light theme and Lake blue accent. **Pan with Select when editing is locked** is on by default under **Settings → Interaction**. While locked, click to select or drag an object or empty space to pan. Unlock to move objects again.

Choose a palette, Markdown note, mind map or Box, then click or tap to place it. Right-click, long-press the canvas or press Esc before placement to cancel and return to Select. The canvas context menu places it at the click or long-press location.

- **Text** — Shadows are off by default. Use QuickBar to toggle bold, italic, underline or shadow on a text object or a highlighted range. Ctrl + B, Ctrl + I and Ctrl + U work while editing.
- **Markdown** — Create a note or drop a UTF-8 `.md` or `.markdown` file. Double-click to edit, select text and use QuickBar to format it. Click outside or press Ctrl + Enter to apply. Esc cancels. Save a separate `.md` copy from QuickBar.
- **PDF** — Drop a PDF, then select it to turn pages, enter a page number or capture the current page as an image. Copies share the source and keep independent page numbers. Tap a PDF on a phone to browse without changing the project. Password-protected PDFs require an unlocked copy.
- **Mind map** — Select a topic directly, use its + button to add a child or double-click to rename. Drag a topic onto another to move its whole branch. The frame follows the outermost visible nodes as branches change, keeping node and text sizes fixed. Place and move the whole map by its root. Adding or folding branches keeps that root in place. Tab adds a child, Enter adds a sibling and F2 renames the selected topic.

Projects save expanded Box bounds and folded mind map branches. PDF reading pages, Markdown scroll positions and media playback positions stay on the current device or browser. Clearing local data resets them. Reading and playback leave the project’s saved status unchanged.

Press F1 or choose **File → Controls guide** for keyboard shortcuts and illustrated web gestures. Find the version and third-party licenses under **Settings → About**.

To share with GoRef v1.10.2, use **File → Export copy for older versions**. The copy shows the current PDF page, rendered notes and visible mind map branches as static images. Keep the editable project for future changes.

## Save and share

In **Settings → Project & storage**, choose how to store local files. You can switch modes on an existing board. The change takes effect on the next save.

| Goal | Action |
| --- | --- |
| Keep local assets together | **Copy** embeds them in the `.goref` file and stores identical content once. This is the default. |
| Keep a large library on disk | **Link to files** saves paths. If a file moves, right-click its placeholder and choose **Relink**. |
| Send a board to someone | **File → Export project for sharing** embeds linked local assets in a separate project and leaves your working file unchanged. Online references still need a connection. |

<details>
<summary><strong>Formats, cropping, and compatibility</strong></summary>

- GoRef uses `.goref`. It cannot open PureRef `.pur` files.
- Images include PNG, JPEG, WebP, GIF, BMP, and AVIF. Media playback depends on the codecs available to Windows and WebView2. Embedded sites may restrict playback.
- 3D import requires WebGL 2 and supports GLB, self-contained glTF, OBJ, and STL up to 256 MiB per file. Pack textures into a GLB. External resources and Draco compression are unsupported.
- Saving a working project keeps crops reversible. Copying or sharing a cropped item keeps only the visible area or selected time range. Cropped models become PNGs. Copying or exporting cropped video and GIFs requires FFmpeg on `PATH`, with `libx264` for video.

</details>

<a name="shortcuts"></a>

## Shortcuts

| Keys | Action |
| --- | --- |
| <kbd>F</kbd> / <kbd>0</kbd> | Fit the selection / fit the whole board |
| <kbd>Ctrl</kbd> + <kbd>L</kbd> | Toggle the floating asset library |
| <kbd>G</kbd> | Toggle grayscale preview on selected images |
| <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>B</kbd> | Capture a video frame or 3D view as an image |
| <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>M</kbd> | Detach the current tab or dock its window |
| <kbd>Ctrl</kbd> + <kbd>R</kbd> | Lock or unlock editing across all boards |
| <kbd>Tab</kbd> / <kbd>F11</kbd> | Toggle focus mode |
| <kbd>F1</kbd> | Open the shortcut guide |

<a name="build"></a>

## Build from source

GoRef uses React, TypeScript, Tauri 2, and Rust. On Windows x64, install Node.js 24, Rust with the MSVC toolchain, Visual Studio 2022 C++ Build Tools, and WebView2. Run the following commands from the repository root to start the desktop app.

```powershell
npm ci
npm run tauri -- dev
```

Run the unit tests and build the Windows executable and NSIS installer.

```powershell
npm test
npm run tauri -- build
```

Build outputs are under `src-tauri/target/release/`. See the [release workflow](.github/workflows/release.yml) for packaging and signature checks.

## Contributing

[Report a bug](https://github.com/RyuuMeow/GoRef/issues) with your GoRef version, Windows version, steps to reproduce, and the result you expected. For a translation change, edit the matching [language file](locales/) and keep the English keys and placeholders intact.

[User guide](docs/guide.md) · [Changelog](CHANGELOG.md) · [Release guide](RELEASING.md) · [Media credits](SAMPLE.md)

GoRef is licensed under [GPL-3.0-only](LICENSE). See [third-party notices](public/NOTICE.txt) for bundled components.
