<p align="center"><strong>English</strong> · <a href="README.zh-TW.md">繁體中文</a> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.ja.md">日本語</a> · <a href="README.ko.md">한국어</a></p>

<h1 align="center">
  <img src="public/logo.svg" width="64" height="64" alt=""><br>
  GoRef
</h1>

<p align="center">A reference board for Windows and the web. Arrange images, scrub through footage, and light 3D models on one canvas.</p>

<p align="center">
  <strong><a href="https://ryuumeow.github.io/GoRef/">Open GoRef Web</a></strong> &nbsp;·&nbsp; <a href="#install">Install for Windows</a>
</p>
<p align="center">
  <a href="#web">Web guide</a> &nbsp;·&nbsp; <a href="#start">Quick start</a> &nbsp;·&nbsp; <a href="#new">What's new</a> &nbsp;·&nbsp; <a href="#shortcuts">Shortcuts</a> &nbsp;·&nbsp; <a href="#build">Build from source</a>
</p>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/goref-3d-dark.jpg">
  <img src="docs/images/goref-3d-light.jpg" width="100%" alt="GoRef showing the Inakaya storefront with a handwritten note and color palette beside three views of a head model. The 3D QuickBar is open above the selected view.">
</picture>

<p align="center">
  <sub><a href="https://sketchfab.com/3d-models/japanese-restaurant-inakaya-97594e92c418491ab7f032ed2abbf596">Japanese Restaurant “Inakaya”</a> by <a href="https://sketchfab.com/Jellepostma">Jellepostma</a> &nbsp;·&nbsp; <a href="https://sketchfab.com/3d-models/stylized-anime-female-head-e8d04325a74e46a98a6494abe721a8b2">Stylized Anime Female Head</a> by <a href="https://sketchfab.com/rodesqa">Rodesqa</a><br>
  Both models are licensed under <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>. Views and lighting were adjusted in GoRef.</sub>
</p>

<a name="web"></a>

## Web guide

[Open GoRef Web](https://ryuumeow.github.io/GoRef/) on a computer or tablet. The first visit opens a 3D camera model. Try **File → Examples → Basic** for a photo board or open a new tab for a blank canvas.

1. **Open or import.** Choose **File → Open project** for a `.goref` file. Use **Insert → Import assets** to add images, videos, PDFs or Markdown. Customize the toolbar under **Settings → Favorite tools**.
2. **Download your work.** Choose **File → Save** or press <kbd>Ctrl</kbd> + <kbd>S</kbd> to download an editable `.goref` copy. The original file stays unchanged. An asterisk on the tab means you still have changes to download.
3. **Resume editing.** Open **File → Local projects** for drafts and project backups. **Drafts stay in this browser.** They can disappear when you clear site data, the browser frees up space or a private session ends. Download your project before switching devices.

**Phones and small windows.** The board becomes read-only below 600 CSS pixels wide or 520 high. Tap the folder at the top left to open a project or draft. Drag with one finger to pan and pinch to zoom. Double-tap an image to focus, empty space to fit the board or a Box to enter it. Return through the folder menu. You can play media and tap a PDF to turn pages. Enlarge the window to resume editing.

<details>
<summary><strong>Tablet gestures, 3D controls and cropping</strong></summary>

| With Select active | Action |
| --- | --- |
| Tap an item or empty space | Select or clear the selection |
| Drag with one finger | Move a selected item, or pan from empty space or an unselected item |
| Double-tap and drag on the second tap | Draw a selection rectangle |
| Press and hold | Open the context menu |
| Drag or pinch with two fingers | Pan or zoom |
| Double-tap with two or three fingers | Undo or redo, respectively |

- **3D.** Select a model and tap the cube in QuickBar. Rotate with one finger, pan or zoom with two, and drag with three to move the light. Tap the cube again or tap outside to exit.
- **Crop.** Press and hold an asset and choose **Crop**. Drag the edges or corners to resize, or drag inside to move the crop. Tap outside to apply or press Esc to cancel.
- **Touch preferences.** Open **Settings → Interaction → Touch controls** to adjust the long press (450 ms by default), undo gestures and stylus-only drawing. Press F1 for illustrated gestures.

</details>

<details>
<summary><strong>Editing, links and browser limits</strong></summary>

- **Organize assets.** Open the asset library at the top right to search by name, tag, group, text or URL. Drag items to reorder layers. Select several items to group or arrange them in QuickBar, or drag them into a Box.
- **Add media.** Under **Insert**, add a direct media URL or a link to YouTube, Vimeo, bilibili, Spotify or SoundCloud. Opening a preview contacts the source, which may restrict embedding. Choose **Bookmark** to keep a link without loading the media. To trim local audio, press and hold it and choose **Trim audio**.
- **Use the menus.** If the browser intercepts a shortcut, use the menu instead. **File → Controls guide** shows shortcuts and gestures. Detaching tabs into native windows, keeping a window on top and linking to files by path require the Windows app.
- **Large boards.** Zooming out uses smaller image and model previews. Saves keep the originals. Undo retains up to 60 steps, or about 24 with 10,000 objects. Playback depends on browser codecs. 3D needs WebGL 2.

</details>

<details>
<summary><strong>Offline access, moving projects and sharing</strong></summary>

- **Go offline.** On a supported personal device, connect to the internet and choose **Settings → Project & storage → Enable offline access**. Wait for **Disable offline access** to appear before disconnecting. External sites and embedded players still need a connection. Disabling offline access keeps your drafts.
- **Recover changes.** GoRef saves a local draft from the first edit and lists it as a backup after you download the project. If another tab has newer edits, follow the prompt to download your changes. Tabs can reopen after a reload. Undo history lasts only for the current session.
- **Move from Windows.** Browsers cannot open Windows paths from a project. Use **Relink assets** to locate missing files, then save to download a self-contained project. When copying objects between browser tabs, keep the source tab open.
- **Export an image or asset.** Under **File → Export & share**, export a single asset or download the current canvas level or selection as PNG. Choose a transparent background and a long edge of 1024, 2048 or 4096 px. Pause videos on the frame you want. Boxes and unloaded assets appear by name.
- **Share a copy.** Regular saves keep full originals. Exporting a `.goref` for sharing applies crops and audio trims. Check all Boxes, links and uncropped copies before sending it. They may still contain the original files. Exporting only downloads the file.
- **Convert media.** GoRef Web includes FFmpeg. Keep the tab open while it converts cropped video and GIF files, up to 256 MiB per source. Video exports as MP4, GIFs stay animated and trimmed audio exports as WAV.

</details>

<a name="install"></a>

## Install on Windows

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

<a name="new"></a>

## What's new

### [v1.15.1](https://github.com/RyuuMeow/GoRef/releases/tag/v1.15.1) Sticky note width and branch direction

Drag either side of a selected note to wrap text at a fixed width. Double-click a side handle to restore automatic width. New branches inherit the width and connect to the opposite edge, even when you place them diagonally.

### [v1.15.0](https://github.com/RyuuMeow/GoRef/releases/tag/v1.15.0) Sticky notes, connections and the Windows CLI

- **Link your ideas.** Click the arrow beside a sticky note to preview a new branch, then click to place it. Drag to an existing object to connect it. Double-click the line to add a label. Choose a straight, elbow or curved path.
- **Draw at any zoom.** Click twice or drag to draw lines, arrows and rectangles. Set rectangle fill and opacity in QuickBar. New strokes match the current zoom. Enter adds a line in text and notes. Ctrl + Enter finishes editing.
- **Windows installer.** Open **Settings → AI & CLI** to add the [GoRef Skill](skills/goref/SKILL.md). Read-only access lets local programs inspect open boards, capture the current canvas, follow selections and recent changes, read Markdown and export video frames or PDF pages. Choose **Edit** to allow changes or **Off** to disable access. The portable app omits the CLI and Skill files.

### [v1.14.1](https://github.com/RyuuMeow/GoRef/releases/tag/v1.14.1) Linked projects and tool settings

- **Linked projects on Windows.** Pasted images and captured frames now stay in the `.goref` file. Open an older project and choose **Save** or **Save As** to embed available files generated in its `.goref.media` folder. GoRef keeps ordinary links, missing paths and the original folder.
- **Tool settings.** Each tool remembers its settings across projects, windows and restarts in the same profile. New projects start with **Select**.

### [v1.14.0](https://github.com/RyuuMeow/GoRef/releases/tag/v1.14.0) Design files and linked originals

- **Design files.** Drop PSD, CLIP, KRA, BLEND or AI files onto the board. GoRef caches available thumbnails on this device. Double-click a file to open it on Windows or download the original on the web. Files without a preview still show their name and format.
- **External editing on Windows.** Right-click an asset and choose **Open in default app**. Linked files open the original. Embedded assets and Markdown notes open temporary copies whose edits stay outside the project. After editing a linked file, choose **Reload from disk** or **File → Reload all linked assets**. Locked items are skipped.
- **Older versions.** Projects containing design file objects require GoRef 1.14.0 or later. **Export copy for older versions** turns the file cards into static images in a separate copy.

### [v1.13.0](https://github.com/RyuuMeow/GoRef/releases/tag/v1.13.0) Continuous tools and handwriting

- **Keep drawing.** Drawing and placement tools stay active by default. Right-click to return to Select or Pan, whichever you used last. Right-drag to pan temporarily. The newest item stays selected for quick adjustments. To switch back to Select after placement, turn off **Keep tools active after use** under **Settings → Interaction**.
- **Refine handwriting.** Select the pen and click **T** in QuickBar. After a short pause, GoRef smooths the strokes and gently aligns letter heights and baselines. Each stroke stays editable. Undo once to restore your writing. Stroke names appear only in the asset library. Pressing <kbd>T</kbd> on the keyboard selects the text tool.
- **Customize shortcuts.** Search, change or reset bindings under **Settings → Keyboard shortcuts**. By default, <kbd>[</kbd> decreases tool size and <kbd>]</kbd> increases it.
- **Move color pins.** The pin and label share a selection frame. Labels try to avoid nearby pins. Click a reading to select the pin and copy the value, or drag it to resample. New profiles show only HSV by default. The live magnifier now shows larger readings.
- **Pan through videos.** GoRef shows snapshots for paused videos and keeps playing videos that are visible as you pan. Previews look past black or white opening frames without moving your playback position.

### [v1.12.0](https://github.com/RyuuMeow/GoRef/releases/tag/v1.12.0) Eyedropper and canvas controls

- **Sample a pixel.** Press <kbd>I</kbd> and click to place a pin. Hold and drag to inspect pixels with the magnifier, then release without placing a pin. In grayscale preview, the eyedropper samples the gray you see. Choose HLS, HSV, RGB or HEX under **Settings → Interaction**.
- **Arrange the toolbar.** Under **Settings → Appearance**, move the toolbar to either side, enable auto-hide or hide the bottom-right controls. Move the pointer toward the edge or tap the touch handle to reveal the toolbar. Active indicators such as the canvas lock stay visible.
- **Work with Markdown and Boxes.** Paste Markdown to create an editable note. Zooming keeps small text sharper and stabilizes line breaks, tables and reading position. Expanded Box frames track their contents during fast zooms. Dragging an open nested Box moves its contents too.
- **Select and view.** Drag a selection entirely inside a hollow rectangle to select just the items inside. Folding mind map branches no longer opens duplicate asset libraries. Unlit preserves older glTF diffuse textures and the base colors of emissive materials. Web menus, local projects and touch settings follow your language.

## Working on a board

- **Organize a scene.** Group items that belong together. Press <kbd>B</kbd> to place a **Box**, drop references into it, then double-click to expand its contents below the folder. Press <kbd>Enter</kbd> on a selected Box to switch to its canvas and <kbd>Alt</kbd> + <kbd>←</kbd> to return. Under **Settings → Interaction**, choose whether double-clicking a Box switches pages, opens a tab or expands the Box below its folder. Right-click or long-press for all three. Expanded Boxes stay open until you double-click the folder again. Edit items in place, drag them in or out, or drag the open folder to move its whole canvas. Box tabs sit beside the project in the top tab bar. All these views share one undo history. Saving from any of them saves the entire project.
- **Hide layers.** Click the eye in QuickBar to hide the selection. Use the eye beside a layer or group in the asset library to show it again. GoRef saves visibility with the project.
- **Copy merged image.** Select items and press <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>C</kbd> to copy them as one PNG. Hidden layers are skipped. The default uses automatic sizing and a transparent background. Change both under **Settings → Interaction**.
- **Compare projects (Windows only).** Drag a tab out to a second display. Drag its title bar back to dock it. Copy a selection between these windows and paste at the pointer with its layout, editable text, and 3D views intact.
- **Mark up a shot.** Draw with the pen, add arrows and text, or align edges, centers, and equal gaps with snapping guides. Annotations scale with the artwork.
- **Review motion and sound.** Play clips on the canvas. Drag a playing waveform to seek or <kbd>Alt</kbd>-drag either end to trim. Paste a supported video link to embed its player.

### Favorite tools and documents

On first launch, choose **Art and design**, **Writing and planning**, or both and preview the toolbar. Both choices show Pen, Text, Erase strokes, Box, and Snap to objects by default. To change it later, open **Settings → Favorite tools**, right-click the toolbar, or press and hold it. Select and Pan stay visible. Hiding a tool also removes its quick-add entry from the canvas menu. Shortcuts, drag and drop, and object snapping keep working.

The desktop and web apps start with the light theme and Lake blue accent. **Pan with Select when editing is locked** is on by default under **Settings → Interaction**. While locked, click to select or drag an object or empty space to pan. Unlock to move objects again.

Choose a palette, Markdown note, mind map or Box, then click or tap to place it. Press Esc to cancel before placement or right-click to return to your last navigation tool. The canvas context menu places it at the click or long-press location.

- **Text** — Shadows are off by default. Use QuickBar to toggle bold, italic, underline or shadow on a text object or a highlighted range. Ctrl + B, Ctrl + I and Ctrl + U work while editing.
- **Markdown** — Create a note or drop a UTF-8 `.md` or `.markdown` file. Double-click to edit, select text and use QuickBar to format it. Click outside or press Ctrl + Enter to apply. Esc cancels. Save a separate `.md` copy from QuickBar.
- **PDF** — Drop a PDF, then select it to turn pages, enter a page number or capture the current page as an image. Copies share the source and keep independent page numbers. Tap a PDF on a phone to browse without changing the project. Password-protected PDFs require an unlocked copy.
- **Mind map** — Select a topic directly, use its + button to add a child or double-click to rename. Drag a topic onto another to move its whole branch. The frame follows the outermost visible nodes as branches change, keeping node and text sizes fixed. Place and move the whole map by its root. Adding or folding branches keeps that root in place. Tab adds a child, Enter adds a sibling and F2 renames the selected topic.

Projects save expanded Box bounds and folded mind map branches. PDF reading pages, Markdown scroll positions and media playback positions stay on the current device or browser. Clearing local data resets them. Reading and playback leave the project’s saved status unchanged.

Press F1 or choose **File → Controls guide** for keyboard shortcuts and illustrated web gestures. Find the version and third-party licenses under **Settings → About**.

To share with GoRef v1.10.2 from Windows, use **File → Export copy for older versions**. The copy shows the current PDF page, rendered notes and visible mind map branches as static images. Keep the editable project for future changes.

## Save and share on Windows

In **Settings → Project & storage**, choose how to store local files. You can switch modes on an existing board. The change takes effect on the next save.

| Goal | Action |
| --- | --- |
| Keep local assets together | **Copy** embeds them in the `.goref` file and stores identical content once. This is the default. |
| Keep a large library on disk | **Link to files** saves paths to local originals. Pasted images, captured frames and previously embedded media stay in the project. If a file moves, right-click its placeholder and choose **Relink**. |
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
| <kbd>I</kbd> | Eyedropper |
| <kbd>[</kbd> / <kbd>]</kbd> | Decrease / increase tool size |
| <kbd>F</kbd> / <kbd>0</kbd> | Fit the selection / fit the whole board |
| <kbd>Ctrl</kbd> + <kbd>L</kbd> | Toggle the floating asset library |
| <kbd>G</kbd> | Toggle grayscale preview on selected images |
| <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>B</kbd> | Capture a video frame or 3D view as an image |
| <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>M</kbd> | Detach the current tab or dock its window (Windows only) |
| <kbd>Ctrl</kbd> + <kbd>R</kbd> | Lock or unlock editing across all boards |
| <kbd>Tab</kbd> / <kbd>F11</kbd> | Toggle focus mode |
| <kbd>F1</kbd> | Open the shortcut guide |

<a name="build"></a>

## Build from source

### Web build

Use Node.js 24 in the repository root. Run `npm ci` and then `npm run web` to start the development server.

Run `npm run build:web` to generate `web/dist/`. Preview it with `npx vite preview web --port 4173 --strictPort`. Use HTTPS in production.

### Windows desktop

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
