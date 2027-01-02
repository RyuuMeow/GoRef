# GoRef changelog

## 1.18.0

### Working with selections

- Newly placed objects stay selected so you can adjust them in QuickBar and keep drawing. The More menu opens beside its button. Click the button again to close it.
- Hide the selection with the eye in QuickBar. Show or hide individual layers and groups in the asset library. Visibility is saved with the project. Hidden objects remain in the file and may be visible in older versions.
- Press **Ctrl+Shift+C** or right-click and choose **Copy merged image** to copy the selected objects as one PNG. Hidden layers stay out of the image. Use **Settings → Interaction** to change the transparent background or choose automatic sizing, 1024, 1536 or 2048 pixels on the long edge. Ctrl+C still copies editable objects.

### Windows downloads

Choose `GoRef_1.18.0_x64-setup.exe` for the app, CLI, Skill and optional Explorer thumbnails. Choose `GoRef_1.18.0_x64-portable.exe` for the standalone app. Both require the Microsoft Edge WebView2 Runtime.

## 1.17.0

### Export exactly what you need

On Windows and [GoRef Web](https://ryuumeow.github.io/GoRef/), open **File → Export** or right-click a selection and choose **Export**.

- **Export separately** saves each selected object as its own file. Choose a folder on Windows or download a ZIP on the web. Duplicate filenames get a number. Uncropped local assets keep their original files, Markdown saves as .md, and notes and drawings become PNGs.
- **Export as one image** keeps the selected objects in their relative positions and layer order. Other objects stay out of the image, even when they overlap your selection.
- **Export area** lets you draw a rectangle anywhere on the canvas and keep just the parts inside it. Preview the result and redraw the area if needed. Press Esc or right-click while drawing to cancel.

For either image export, choose PNG, JPG or WebP and a long edge of 1024, 2048 or 4096 pixels including padding. PNG and WebP support transparent backgrounds. Pause videos on the frame you want. Boxes and unavailable media appear as named tiles.

### Windows downloads

Choose `GoRef_1.17.0_x64-setup.exe` for the app, CLI, Skill and optional Explorer thumbnails. Choose `GoRef_1.17.0_x64-portable.exe` for the standalone app without the companion files. Both require the Microsoft Edge WebView2 Runtime.

## 1.16.0

### Work with an agent on Windows

- Ask an agent to look at what you selected or what is on screen. `context` reports the active tab, Box, zoom, visible area and selection. The `read` and `snapshot` commands now support `selection` and `viewport` without moving the canvas.
- Use `changes` to catch up on recent edits, selections and view changes, or `changes --watch` to follow along. Watching never takes screenshots automatically. GoRef keeps up to 96 entries in memory and clears them when you change CLI permissions or restart the app.
- The CLI still defaults to read-only access. If you installed the GoRef Skill before, open **Settings → AI & CLI** and choose **Add Skill** again to update the instructions for your agent.

### Arrange your board on Windows and [GoRef Web](https://ryuumeow.github.io/GoRef/)

- A new branch previews and starts at the size of its source sticky note, including on high-DPI displays. The new note can grow to fit more text.
- Resized notes keep their width when you shorten or clear the text. Double-click either side handle to return to automatic width.
- Hold **Shift** while dragging objects to temporarily switch object snapping on or off. Release it to restore your usual setting. Grid snapping stays unchanged.

### Windows downloads

Choose `GoRef_1.16.0_x64-setup.exe` for the app, CLI, Skill and optional Explorer thumbnails. Choose `GoRef_1.16.0_x64-portable.exe` for the standalone app without the companion files. Both require the Microsoft Edge WebView2 Runtime.

## 1.15.1

Sticky notes now give you more control over text wrapping and connections on Windows and [GoRef Web](https://ryuumeow.github.io/GoRef/).

- **Set the width.** Select a note and drag its left or right edge. The text keeps its size, wraps to fit and adjusts the note's height. Double-click either side handle to restore automatic width. Dragging a corner still scales the entire note.
- **Keep your layout.** GoRef saves the width with the project and uses it for new branches. On touchscreens, the branch arrows sit farther away from the width handles.
- **Connect to the opposite edge.** Click the right arrow to connect to the new note's left edge, or the bottom arrow to connect to its top. The endpoint stays on that edge throughout the preview and placement. You can still drag a connection to any port on an existing object.

### Windows downloads

Choose `GoRef_1.15.1_x64-setup.exe` for the app, CLI, Skill and optional Explorer thumbnails. Choose `GoRef_1.15.1_x64-portable.exe` for the standalone app without the companion files. Both require the Microsoft Edge WebView2 Runtime.

## 1.15.0

GoRef 1.15.0 adds connected sticky notes on Windows and [GoRef Web](https://ryuumeow.github.io/GoRef/). The Windows installer also includes a local command-line tool and a Skill for AI agents.

### Map out ideas

- Choose **Sticky note** and type. The note grows with the text. Drag a corner to scale the text and background together.
- Hover by a note’s edge and click the arrow to preview a connected note. Click again to place it, or right-click or press Esc to cancel. Drag the arrow onto an existing object to connect it directly. Multiple branches can share the same anchor.
- Choose straight, elbow or curved paths for lines and arrows. Double-click a connection to label it. Moving either object updates the path. GoRef remembers separate styles for lines, arrows and note branches.

### Draw and type

- Draw lines, arrows and rectangles by dragging or by clicking the two endpoints or corners. Rectangles start with a transparent fill. Choose a fill color and opacity in QuickBar.
- New objects and stroke widths match the current zoom by default. A note created from another note inherits the original scale. Existing objects keep their size on the board. Lines stay sharp when zoomed in.
- Enter now inserts a line break in text and sticky notes. Press Ctrl + Enter or click away to finish. Change either new default in **Settings → Interaction**.
- Supported browsers can list local fonts after you grant permission. Web menus have clearer text, and the **Favorite tools** preview keeps consistent spacing.

### Use a local agent on Windows

- Open **Settings → AI & CLI**. Access defaults to **Read only**. Existing choices are preserved. Programs running under your Windows account can inspect open projects and export previews. Select **Off** to disable access or **Edit** to allow changes.
- Choose **Add Skill** to install the [GoRef Skill](https://github.com/RyuuMeow/GoRef/blob/v1.15.0/skills/goref/SKILL.md) in selected user folders. GoRef keeps locally modified copies. If you tested the preview, close it before installing and update the Skill to use the regular installation path.
- Inspect tabs, selections, board regions and complete Markdown objects. Export timestamped video frames, PDF pages, original image crops or another view of a 3D model. Frames and pages can be combined into one sheet or saved individually.
- With edit permission, an agent can open a project, create a tab, import files or draw an editable flowchart outside your view. A batch of edits can be undone in one step.

### Windows downloads

Choose `GoRef_1.15.0_x64-setup.exe` for the app, CLI, Skill and optional Explorer thumbnails. Choose `GoRef_1.15.0_x64-portable.exe` for the standalone app without the companion files. Both require the Microsoft Edge WebView2 Runtime.

## 1.14.1

GoRef 1.14.1 keeps pasted and generated media inside linked projects on Windows. It also fixes how tool settings carry over between projects and windows on Windows and [GoRef Web](https://ryuumeow.github.io/GoRef/).

### Save linked projects without an extra folder

- **Link to files** keeps local originals at their existing paths. Pasted images, captured frames, previously embedded files and other media without a usable local path are stored inside the `.goref` file. Identical embedded content is stored once.
- To migrate an older project, open it on Windows and choose **Save** or **Save As**. GoRef embeds the available files it generated in the old `.goref.media` folder. If the original path is missing, GoRef also checks for the file in the folder beside the project. Opening the project alone leaves it unchanged.
- Ordinary links and missing paths are preserved. Keep the old folder until you have checked that no other projects or backups still need it. GoRef leaves it in place.
- **Reload from disk** and **Reload all linked assets** only act on linked originals. Embedded assets open as temporary copies.

### Keep tool settings between projects

- GoRef remembers each tool’s settings across projects, windows and restarts in the same desktop or browser profile. A newly opened project still starts with **Select**.
- Formatting selected characters and applying line or Box styles in web asset properties now updates the corresponding tool defaults. Editing one setting keeps changes made to other settings in another window.

### Windows downloads

Choose `GoRef_1.14.1_x64-setup.exe` for installation with optional Explorer thumbnails or `GoRef_1.14.1_x64-portable.exe` to run directly. Both require the Microsoft Edge WebView2 Runtime.

## 1.14.0

GoRef 1.14.0 brings design files to the canvas on Windows and [GoRef Web](https://ryuumeow.github.io/GoRef/). On Windows you can also open assets in their default apps and reload linked originals after editing.

### Keep design files on your board

- Drop PSD, CLIP, KRA, BLEND or AI files onto the canvas. Each file has a frame in your accent color and a badge showing the format. Double-click to open it on Windows or download the original on the web.
- GoRef can build a PSD preview from the merged image when the thumbnail is missing or damaged. It also checks for a merged image in KRA files and an embedded thumbnail in AI files when the PDF page is unavailable. Windows can try its own thumbnail providers.
- GoRef keeps up to 128 thumbnails on this device. A file without a readable preview still appears on the board with its name and format.
- The QuickBar delete button now uses a softer red highlight when you hover over it in either theme.

### Edit originals on Windows

- Right-click a local image, video, audio clip, PDF, 3D model, Markdown note or design file and choose **Open in default app**. Linked assets open the original. Embedded assets and Markdown notes open temporary copies. Changes to those copies stay outside the project.
- After saving a linked original, choose **Reload from disk** on the item or **File → Reload all linked assets** to refresh the board, including closed Boxes. Locked items are skipped. If a file cannot be read, GoRef keeps the existing item.

### Sharing with older versions

Projects with design file objects require GoRef 1.14.0 or later. Use **Export copy for older versions** to turn design file cards and documents into static images. Keep the editable project for future changes.

### Windows downloads

Choose `GoRef_1.14.0_x64-setup.exe` for installation with optional Explorer thumbnails or `GoRef_1.14.0_x64-portable.exe` to run directly. Both require the Microsoft Edge WebView2 Runtime.

## 1.13.0

GoRef 1.13.0 adds customizable shortcuts, continuous tool use and optional handwriting cleanup on Windows and [GoRef Web](https://ryuumeow.github.io/GoRef/).

### Draw and place several items in a row

- Drawing and placement tools now stay active after use by default. To return to selecting each new item, turn off **Keep tools active after use** in **Settings → Interaction**. GoRef remembers an existing opt-out.
- Right-click to return to your last navigation tool, Select or Pan. Drag with the right mouse button to pan without leaving the current tool.
- Select the pen and turn on **T** in the QuickBar to refine handwriting. After a short pause, GoRef smooths recent strokes and gently aligns letters of similar heights. The strokes remain individually editable. Undo once to restore the original writing.
- Stroke names stay in the asset library without covering your drawing on the canvas.

### Shortcuts and color sampling

- Search, change or reset keyboard shortcuts in **Settings → Keyboard shortcuts**. Use `[` and `]` to decrease or increase tool size.
- Color pins now include their values in the selection frame. Labels try to avoid nearby pins. Click a reading to select the pin and copy its value, or drag it to sample a new spot.
- New profiles show HSV by default. A single reading fits in a compact label. Hold the eyedropper to see larger readings beside the magnifier.

### Pan boards with videos

- Paused videos reuse snapshots while you pan. Visible videos that are playing keep playing.
- Video previews look past black or white opening frames without moving your playback position. Paused frames stay visible without hovering, and thin seams along video edges have been reduced.

### Windows downloads

Choose `GoRef_1.13.0_x64-setup.exe` for installation with optional Explorer thumbnails or `GoRef_1.13.0_x64-portable.exe` to run directly. Both require the Microsoft Edge WebView2 Runtime.

## 1.12.0

GoRef 1.12.0 adds an eyedropper and movable color pins to Windows and [GoRef Web](https://ryuumeow.github.io/GoRef/).

### Sample colors on the canvas

- Press **I** to use the eyedropper. Click to place a pin, or hold and drag to inspect pixels with a magnifier. Release the preview without leaving a pin. Grayscale preview also affects the sampled color.
- Drag a pin to sample a new spot. Click a value on its card to copy it. Choose which of HLS, HSV, RGB and HEX to display in **Settings → Interaction**.

### Customize the workspace

- In **Settings → Appearance**, move the toolbar to either side, hide it automatically or turn off the bottom-right controls. Active indicators such as the canvas lock remain visible.
- Move the pointer toward the edge to reveal the hidden toolbar. On a touchscreen, tap the edge handle.
- Web menus, local project controls and touch preferences now follow the selected language.

### Canvas improvements

- Paste Markdown directly onto the canvas to create an editable note. Ordinary text and standalone links keep their usual behavior.
- Zoom through long notes more smoothly while keeping line breaks, tables and reading positions stable. Small text is sharper in Chromium-based browsers and the Windows app.
- Expanded Box frames stay aligned with their contents during rapid zooming. Dragging an open nested Box moves the folder and its contents together.
- Dragging a selection entirely inside a hollow rectangle leaves the outline unselected. Folding mind map branches no longer duplicates the asset library.
- Unlit mode restores diffuse textures in older glTF models and preserves base colors on materials with emission.

### Windows downloads

Choose `GoRef_1.12.0_x64-setup.exe` for installation with optional Explorer thumbnails or `GoRef_1.12.0_x64-portable.exe` to run directly. Both require the Microsoft Edge WebView2 Runtime.

## 1.11.1

GoRef 1.11.1 fixes a Box layout issue when switching tabs on Windows and [GoRef Web](https://ryuumeow.github.io/GoRef/).

- With editing locked, Boxes now stay expanded or collapsed as you left them when you switch between projects or return through a linked Box tab.
- Unlocking restores each project's original layout. Saving from a linked tab keeps temporary changes made while browsing out of the project file.

### Windows downloads

Choose `GoRef_1.11.1_x64-setup.exe` for installation with optional Explorer thumbnails or `GoRef_1.11.1_x64-portable.exe` to run directly. Both require the Microsoft Edge WebView2 Runtime.

## 1.11.0

GoRef 1.11.0 brings PDFs, editable Markdown notes and mind maps to Windows and [GoRef Web](https://ryuumeow.github.io/GoRef/).

### Work with documents on the canvas

- Select a PDF and scroll over it to turn pages. Enter a page number or capture the current page as an image from QuickBar.
- Drop a Markdown file onto the canvas or create a note. Double-click to edit, select text to format it and click outside to return to the rendered note. Hold Alt while dragging an edge to change the note's width or height.
- Add, rename, move and fold mind map branches directly on the canvas. The frame grows with the map, keeping the root in place.

### Organize your board

- Double-click a Box to expand it below its folder. Edit items in place or drag them in and out. Right-click or long-press to switch pages or open a linked tab. Choose the default action in **Settings → Interaction**.
- On Windows, drag a Box tab into a separate window. Saving from a linked view saves the entire project.
- Expanded Boxes and folded mind map branches travel with the project. PDF reading pages, Markdown scroll positions and media playback progress stay on the current device or browser.

### Customize your tools

- Choose a toolbar on first launch or change it later in **Settings → Favorite tools**. Press F1 for shortcuts and illustrated web gestures.
- Set an image palette limit from 1 to 64 colors in **Settings → Interaction**. The default is 6.
- Text and Box covers stay sharper as you zoom. QuickBar stays in place during formatting, and mixed layouts account for expanded Boxes.

### Sharing with older versions

Projects containing PDFs, Markdown notes or mind maps require GoRef 1.11.0 or later. To share with someone using 1.10.2, choose **File → Export copy for older versions**. The copy turns documents into images. Keep the original project for editing.

### Windows downloads

Choose `GoRef_1.11.0_x64-setup.exe` for installation with optional Explorer thumbnails or `GoRef_1.11.0_x64-portable.exe` to run directly. Both require the Microsoft Edge WebView2 Runtime.

## 1.10.2

GoRef 1.10.2 fixes blurry images when you zoom out on Windows and [GoRef Web](https://ryuumeow.github.io/GoRef/).

- Photos stay sharper after you pan or zoom. GoRef aligns the canvas with the pixels on your screen without changing object positions in your project.
- Previews of large images preserve more detail in small text, line art and textures. GoRef uses the original image dimensions to choose a preview size.

### Windows downloads

Choose `GoRef_1.10.2_x64-setup.exe` for installation with optional Explorer thumbnails or `GoRef_1.10.2_x64-portable.exe` to run directly. Both require the Microsoft Edge WebView2 Runtime.

## 1.10.1

GoRef 1.10.1 improves zooming and navigation on Windows and [GoRef Web](https://ryuumeow.github.io/GoRef/).

- Large photos stay visible while GoRef switches between a preview and the original image.
- Panning, wheel zoom and two-finger zoom move the visible objects together on crowded boards. The point under the cursor or between your fingers stays in place as image detail updates.
- Dragging an object on a large board is smoother with snapping enabled. Alignment guides and equal spacing still work across the board.

### Windows downloads

Choose `GoRef_1.10.1_x64-setup.exe` for installation with optional Explorer thumbnails or `GoRef_1.10.1_x64-portable.exe` to run directly. Both require the Microsoft Edge WebView2 Runtime.

## 1.10.0

GoRef now runs in [your browser](https://ryuumeow.github.io/GoRef/). This release also reduces memory use when browsing large boards on Windows and the web.

### Large boards and media

- Zoom out to see smaller previews of large photos and 3D models. Zoom back in for detail. Saving a project preserves the original media.
- Pan across large boards with less work per frame. Paused local videos can release memory off screen and resume at the same position when you return.
- Undo keeps up to 60 steps. Very large boards retain fewer steps to limit memory use, about 24 steps for a board with 10,000 objects.

### GoRef Web

- Edit on a computer or tablet, or open a project on a phone to browse it in read-only mode. Start with the 3D example or choose Basic from the File menu.
- Pan with one finger, pinch to zoom, and long-press for the context menu. In 3D mode, drag with one finger to rotate a model or three fingers to move the light.
- Drafts and recovery copies stay in the current browser. Download a `.goref` file to save your changes or move a project between devices or websites. You can enable offline use in Settings.

### Windows downloads

Choose `GoRef_1.10.0_x64-setup.exe` for installation with optional Explorer thumbnails or `GoRef_1.10.0_x64-portable.exe` to run directly. Both require the Microsoft Edge WebView2 Runtime.

## 1.9.4

GoRef now lets you compare projects in tabs and separate windows. This release includes the changes since 1.8.4.

### Working across projects

- Open several boards in one window. Drag a tab to another display, then drag the title bar back to dock it. Press **Ctrl + Shift + M** to do either from the keyboard.
- Carry a selection to another tab or detached window. When you paste, the group lands at the pointer, even if the two canvases use different zoom levels.
- Switch tabs with **Ctrl + Tab** or **Ctrl + Shift + Tab**. Reopen a closed tab with **Ctrl + Shift + T**.
- Review unsaved projects one at a time when closing multiple tabs. Cancelling keeps the entire group open.

### Editing and preferences

- Press **Ctrl + R** to lock editing across boards. Pan, zoom, and play media while locked. Use **Tab** or **F11** for focus mode.
- New profiles start with tabs enabled, pen stabilization at 100%, and the Windows display language. Existing preferences are preserved.

### Fixes

- Copying a mixed selection between windows in the same GoRef session now preserves relative positions, editable text, ink, shapes, and the camera and lighting of uncropped models.
- Locked objects no longer accept QuickBar edits. Their lock indicators appear in the asset library so the artwork stays clear.

### Windows downloads

Choose `GoRef_1.9.4_x64-setup.exe` for installation with optional Explorer thumbnails or `GoRef_1.9.4_x64-portable.exe` to run directly. Both require the Microsoft Edge WebView2 Runtime.
