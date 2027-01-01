# GoRef user guide

[GoRef home](../README.md) · **English** · [繁體中文](guide.zh-TW.md)

GoRef is a Windows x64 reference board. It needs the Microsoft Edge WebView2 Runtime. Open an existing `.goref` project or drop a few files onto a blank canvas to start. PureRef `.pur` files are not supported.

[Windows and tabs](#windows-and-tabs) · [Canvas](#canvas) · [Organizing a board](#organizing-a-board) · [Drawing](#drawing-and-text) · [3D](#3d-models) · [Media](#images-video-and-links) · [Sharing](#save-and-share) · [Development](#development)

## Windows and tabs

The installer offers file association and Explorer thumbnails on its last page. Leave the option selected to open projects by double-clicking. For the portable build, drop a project on the executable or on the canvas. The portable build writes previews without registering a thumbnail provider.

Tab mode is on by default. While it is on, opening a project from Explorer sends it to the existing GoRef session. Drop several project files to open them together. Opening the same path again takes you back to its tab or window, including unsaved changes.

| Shortcut | Action |
| --- | --- |
| Ctrl + T or Ctrl + N | Open a new tab |
| Ctrl + Shift + N | Create a blank project in another window |
| Ctrl + O | Open a project |
| Ctrl + Shift + M | Detach the current tab or dock its window |
| Ctrl + Tab or Ctrl + Shift + Tab | Go to the next or previous tab |
| Ctrl + PgUp or Ctrl + PgDn | Go to the previous or next tab |
| Ctrl + 1 through 9 | Switch by tab position |
| Ctrl + W | Close the current tab |
| Ctrl + Shift + T | Reopen a recently closed tab, up to ten |
| Ctrl + S or Ctrl + Shift + S | Save or Save As |
| Ctrl + , | Open Settings |
| Tab or F11 | Toggle focus mode. Esc also returns to the regular view |
| F1 | Show shortcuts |

### Move projects and references

- Drag a tab to reorder it. Drag it out of the strip and release to detach it. The new window has no tab strip. Esc cancels the drag.
- Drag a detached window by its title bar to the top of the main window. When it shrinks to a tab, drop at the insertion line. Moving away restores the window. The title bar and **File** menu also offer a docking command.
- To copy a selection, hold it over another tab for about 0.4 seconds. When the board appears, drop it at the desired location. Dropping directly onto a tab places the copy in the center of the view. You can also drag between windows in the same GoRef session.
- Hover over a tab to see the project name, path, and preview. Middle-click to close. Right-click to pin, save, copy the path, or close tabs on either side. Pinned tabs stay on the left and are excluded from batch close commands.

Each tab keeps its selection, Box location, view, history, and local playback positions. Background media pauses by default. Settings let you change this and hide the strip when only one tab is open.

### Close and restore projects

An asterisk marks unsaved changes. Saving clears it when the write finishes. When prompted, press Enter to save, choose **Don't save** to discard changes, or press Esc to cancel.

Closing multiple projects prompts for each modified project in turn. GoRef waits until all prompts are resolved before closing the group. Cancelling or encountering a save error keeps the windows open. Any files already saved remain saved. Closing the main window includes pinned tabs and detached projects.

**File → Open recent** lists up to ten paths. Clearing the list keeps the files. At startup, GoRef can restore saved tabs from disk, including detached windows as tabs. This does not recover unsaved work. Choose a blank startup project to skip restoration. A project opened explicitly takes precedence.

To disable tab mode, close detached windows and keep one tab in the main window. Before enabling it again, close other independently running instances. With tabs disabled, **Ctrl + N** uses the current window.

### Window controls and menus

Drag an empty part of the title bar to move the window. The pin keeps it above other windows. GoRef remembers its size and maximized state. The minimum is 480 × 400. Settings has its own resizable window and remembers its position.

| Menu | Shortcut | Common actions |
| --- | --- | --- |
| File | Alt + F | Open, save, share, settings |
| Insert | Alt + I | Import media, add a URL, palette, Box, text, or drawing |
| Edit | Alt + E | Undo, redo, copy, paste, group, lock editing |
| Select | Alt + S | Select all, invert, filter by type, act on the selection |
| Arrange | Alt + A | Sort, lay out, distribute, change layer order |
| View | Alt + V | Fit, zoom, library, names, focus mode, grid |

Open a menu and move across the bar to switch menus. Click the same button to close it. Use arrow keys to move between items and submenus, Enter to execute, and Esc to close. Hover over a truncated item to read its full name. **Shift + F10** opens the context menu.

With automatic title-bar hiding enabled, move within 20 pixels of the top or tap Alt to reveal the bar. It stays visible while a menu or project name editor is open. The slide animation respects reduced motion.

## Canvas

| Gesture or key | Action |
| --- | --- |
| Right-drag, middle-drag, or Space + drag | Pan |
| Wheel | Zoom at the pointer |
| Double-click an image or video, or press F | Fit the selection |
| Double-click empty space or press 0 | Fit the board |
| Ctrl + 0 | Return to 100% |
| Drag from empty space | Select items and show the QuickBar |
| Shift-click or Alt-click | Toggle membership or select an individual group member |
| Ctrl + A, Ctrl + D, Delete | Select all, duplicate, delete |
| Ctrl + G | Group or ungroup |
| Ctrl + L | Show or hide the floating asset library |
| Ctrl + Z or Ctrl + Y | Undo or redo, up to 60 steps |
| Ctrl + R | Lock or unlock editing across boards |

Right-click empty space for canvas commands without clearing the selection. Left-click empty space to deselect. Right-click a selected item or handle for selection commands. Right-clicking another item selects it or its group first. Dragging with the right button pans without opening a menu.

### Export objects or an area

Open **File → Export** or right-click the selection and choose **Export**. The web editor also lists the commands in **Export & share**.

- **Export separately** creates one file per selected object. Choose a folder on Windows or download a ZIP on the web. Duplicate names get a number. Uncropped local assets keep their source files, Markdown saves as .md, and drawn objects become PNGs. Existing crop and trim rules still apply.
- **Export as one image** keeps the selected objects in their relative positions and layer order. Unselected objects are excluded even if they overlap the selection.
- **Export area** lets you drag a rectangle in either direction without selecting anything first. The image includes only the part inside the rectangle. Choose **Redraw area** to try again. Press Esc or right-click while drawing to cancel.

For the two image commands, choose PNG, JPG or WebP and a long edge of 1024, 2048 or 4096 pixels. Padding is included in that size. PNG and WebP support transparent backgrounds. Pause videos on the frame you want. Boxes and unavailable media use named tiles.

### Layout, alignment, and snapping

Choose equal-height rows, grid, masonry, a row, or a column on the QuickBar. Its sliders open columns, gaps, sorting, alignment, and distribution. Grid layout uses the actual item widths in each row and preserves dimensions. Set columns to zero for automatic wrapping. A positive value limits items per row.

Sorting the library only changes the list. Sorting and applying a grid also moves items. With no selection, arrangement applies to unlocked items on the current board or inside the current Box. Undo restores the previous layout.

- The magnet at the bottom of the toolbar snaps moving items to edges, centers, adjacent items, and equal gaps within six screen pixels. Matching distances use canvas pixels at 100% zoom.
- Hold Shift before or during a drag to temporarily toggle object snapping. Release Shift to restore it. The magnet shows the current state. Shift-click still toggles selection.
- The grid control at the bottom right snaps the top-left corner to the grid spacing, even if the grid is hidden. Object alignment takes priority on each axis.
- Dragging a resize corner keeps the opposite corner fixed. Edges and shape handles can snap during resizing. Both snap modes start off and remember your choices.

### Locks

The bottom-right lock blocks edits, including layer changes, undo, redo, and project settings. You can still select, navigate, enter Boxes, play media, and save. GoRef remembers this lock across projects.

Lock an individual object from its QuickBar or context menu to protect its position, appearance, and content. Its QuickBar still allows fitting, duplication, and unlocking. Look in the library for its lock indicator.

## Organizing a board

**Asset library.** Drag the header to move it and the edges or corners to resize it. The panel floats above the canvas. Fit commands leave room for it. It remembers its relative position and size. Only types present in the current view appear alongside the all-assets filter.

Click an item or group to select and center it without zooming. Disable single-click centering in Settings for selection alone. Double-click a group or image to fit it. Ctrl-click toggles individual items and Shift-click selects a range.

**Layers and groups.** The top layer appears first. Drag an item or group to an insertion line to change its layer, onto a highlighted group to join it, or out to the root to remove it from a group. Reordering switches the list back to layer order. Click a group name to select the group or its arrow to expand it. Use the context menu to rename, regroup, or ungroup.

**Boxes.** Press B, point to a location, click to place a Box, and type its name. Esc cancels placement. Drag items onto the Box until the drop hint appears, or use **Move to Box**. Double-click to enter. **Alt + Left** goes up one level and restores the previous view. Use **Move out** to take selected items out of a Box.

Boxes sit behind other objects. Choose a color on the QuickBar or drag a corner to resize the folder without resizing its contents. Boxes can nest and cannot be cropped. Deleting one removes its contents too. Use Ctrl + Z to restore it.

**Names.** Press F2, use the context menu, or click the name twice slowly in the library. A single click on a canvas name label selects the text for editing. Enter or clicking away confirms. Esc cancels. Toggle labels under **View**. Text, shapes, and Boxes have no separate name label.

## Drawing and text

Press **T** to choose a font, size, and color, then click the canvas to type. Enter and Shift + Enter add a line by default. Press Ctrl + Enter or click away to finish. Turn off **Settings → Interaction → Enter inserts a new line** to finish with Enter. Esc cancels. Double-click text to edit it again. Select characters to format just that range. Outside editing mode, formatting affects the entire text object.

On supported browsers, choose **Load local fonts** and grant permission to list fonts on this computer. The Windows font menu previews installed Windows fonts and the bundled Caveat handwriting font. Search by name or filter by language. Language coverage is approximate. Projects store font names, so other computers may substitute fonts.

| Key | Tool |
| --- | --- |
| V or H | Select or pan |
| P or E | Draw or erase a complete stroke |
| R, L, A | Rectangle, line, arrow |
| Shift while drawing | Constrain a rectangle to a square or a line to 45° increments |

Click twice or drag to draw a rectangle, line or arrow. A rectangle starts with no fill. Its fill swatch controls color and opacity.

Choose **Sticky note** to type inside a rounded rectangle that grows with the text. Drag a side to change the width or a corner to scale the entire note, including its text. Both keep the chosen width even if you delete all the text. The text wraps and the height adjusts automatically. Double-click a side handle to restore automatic width.

Hover near an edge and click its arrow to preview a linked note. The arrow connects to the opposite edge of the new note, even when placed diagonally. The new note starts at the same size as its parent and keeps that size for short text. Longer text can expand it, respecting any fixed width. Double-click a side handle to fit the note to its own text. Click to place or right-click to cancel. Drag from the arrow to a port on another object to connect it. Double-click a line or arrow to add a label. Choose straight, elbow or curved paths. Each port can hold multiple connections.

Before drawing, use the top controls. Afterward, use the same controls on the QuickBar. Drag a rectangle's edges or corners, or either endpoint of a line or arrow. A mixed selection uses one bounding box. Resizing text preserves its font sizes. Resizing ink scales stroke width and dash spacing without changing the pen preset.

By default, new objects and strokes look the same size at placement regardless of the current zoom. A branch inherits the source note’s scale. After placement, objects scale with the board. Turn off **Settings → Interaction → Size new objects to the current zoom** to use 100% as the reference for new objects. New profiles use 100% stroke stabilization. Lower it for sharper turns or choose zero for the original path. Changes affect future strokes only.

Scroll over a size or palette count to adjust it. Drag a numeric field horizontally, type directly, or use arrow keys. Shift increases the step. GoRef remembers each tool’s settings across projects, tabs, windows, and restarts on this device. The desktop app and each browser profile keep separate preferences. New projects start with Select. Changing a style in the QuickBar, in a text selection, or in web asset properties updates that setting for future objects. Selecting an object or cancelling a color preview leaves the settings unchanged.

## Local agents on Windows

The installer includes `goref-cli.exe` and the [GoRef Skill](../skills/goref/SKILL.md). Open **Settings → AI & CLI** to install the Skill and control access. Other programs running under your Windows account can read open boards and export previews by default. Choose **Off** to disable access or **Edit** to allow changes. The single-file portable download omits the companion files.

## 3D models

Drop a GLB, self-contained glTF, OBJ, or STL file onto the canvas, or use Ctrl + I. Each file can be up to 256 MiB. GoRef needs WebGL 2. For textured models, pack geometry and textures into an uncompressed GLB. External materials, separate binary buffers, Draco compression, and animation playback are unsupported.

| Gesture | Result |
| --- | --- |
| Drag a corner with the selection tool | Resize the object proportionally |
| Alt + left-drag | Orbit |
| Alt + middle-drag | Pan within the frame |
| Alt + right-drag | Enable lighting and move the key light. A solid dot on the light sphere indicates the front, a hollow dot the back |
| Alt + wheel with one model selected | Zoom the model inside its frame |
| QuickBar sun | Toggle lighting. Unlit shows base colors, textures (including legacy glTF diffuse maps), and vertex colors. It also supports models that store their colors only in emission. |
| QuickBar reset arrow | Reset the camera |
| Esc during a drag | Cancel the adjustment |

On release, GoRef updates a still preview and stops continuous rendering. New imports fit the visible silhouette. **Fit model bounds** reframes an existing model while keeping the rotation. It resets pan, zoom, and crop. Undo restores the previous framing.

Each model has its own camera and light direction. Project settings control background, light colors, intensities, shadows, and PNG output size. The default background is transparent. A warm white key light starts at 100% with ambient light at 16% and shadows on. Lower ambient intensity for stronger directional contrast.

### Capture a still

Select a model or a video and press **Ctrl + Shift + B**. GoRef places a PNG beside the original and selects it. Undo removes the still. The original remains editable or playable.

- Model captures use the visible view, lighting, and background. Choose a long edge of 1024, 2048 (default), or 4096 pixels in project settings.
- Pause a video on a specific frame or capture during playback. The image excludes playback controls. The filename includes the time. GoRef scales down frames larger than 24 megapixels or 8192 pixels on one side. Embedded players and sources that block frame access cannot be captured.

## Images, video, and links

Drop files or URLs onto the canvas. Ctrl + I imports files, Ctrl + K adds a URL, and Ctrl + V accepts images, text, and links. For a large import, use the cancel button on the progress bar to stop the batch. Drag or import files if you need to keep their original paths.

**Images.** GoRef accepts PNG, JPEG, GIF, WebP, BMP, and AVIF. Press G for a grayscale preview. Use the QuickBar palette icon to extract up to six colors. The progress indicator appears only if extraction takes longer than 450 ms.

**Palettes.** Double-click a swatch to edit it or Shift-double-click to copy its hex value. A palette holds 1–64 colors. Reducing the count temporarily hides extra colors. Drag in the picker, enter RGB or hex values, or use the eyedropper when available. Click the original color to restore it. Enter or clicking outside keeps the edit. Esc cancels. One color edit takes one undo step.

**Video.** Click a video once to select it. Click the selected picture again to play or pause. You can disable the second action in Settings and use the playback bar instead. Drag to move the object and double-click to fit it. Hover to show the controls. Scrubbing previews the chosen time and preserves the play or pause state on release. Click the speaker to mute. While playing, Left and Right skip five seconds. The selected video takes priority when several are playing.

**Links.** Automatic detection checks images, video, audio, and supported embeds before falling back to a bookmark. Ctrl + K remembers your chosen mode. For public Pinterest Pins and pin.it links, GoRef tries to download the original image, then a preview. If neither works, the link stays on the board. Other online references normally keep their URLs.

**Embedded players.** GoRef recognizes links from YouTube, Vimeo, bilibili, Spotify, and SoundCloud. Click Play to load a player. Drag, resize, or zoom the object as usual. Click the pointer control at the top right to use the site's controls. Click it again or move outside to return to canvas navigation. The close button unloads the player. If a site prevents embedding, open the source from the context menu.

Playback depends on Windows and WebView2 codecs and the source site's restrictions. MP4 with H.264 and WebM are good starting points.

## Audio and waveforms

Import WAV, MP3, M4A, AAC, FLAC, OGG, OGA, Opus, or WebA files. Actual playback depends on the installed codecs.

1. Click Play. While paused, drag the waveform to move the object. During playback, drag the waveform to seek. The lower timeline works in either state. Left and Right skip five seconds within the selected range.
2. Press V and Alt-drag either end of the waveform. The highlighted range is kept. Release to apply the trim without changing the object's size, or press Esc to cancel.
3. At the end, press Play to restart from the beginning of the retained range. Short clips show milliseconds. If playback fails, use the retry control.
4. Undo the last trim or use the context menu to restore the entire audio track. Some remote sources allow playback only.

Volume and mute are shared with video and remembered across projects.

## Save and share

Open **Settings → Project & storage**. Switching storage modes takes effect when you save. Use **Ctrl + Shift + S** to keep both versions.

| Mode | What the file contains |
| --- | --- |
| Copy (default) | Local media embedded in the project. Identical content is stored once |
| Link to files | Absolute paths for local originals. Pasted images, captured stills, previously embedded files and other media without a usable local path stay inside the `.goref` file. Identical embedded content is stored once |
| File → Export project for sharing | A separate copy of the current board, including unsaved changes and local media inside Boxes. The working project's path, mode, and unsaved state remain unchanged |

Save linked projects to a local disk. GoRef embeds media imported from a UNC share because it cannot link to network paths. Missing assets keep their name, size, and position. Choose **Relink** to update all copies using that source, or put the original back and return to GoRef. You can save a linked project with missing paths. Restore them before switching to Copy or exporting a shareable project.

**Older projects with a `.goref.media` folder.** On Windows, GoRef recognizes the files it generated in that folder. If the original path is missing, it also looks for the same file in the folder beside the project. The next **Save** or **Save As** automatically embeds the available files in the saved project. Ordinary links and missing paths stay linked. GoRef leaves the folder intact because other projects may still use it.

Saving needs temporary disk space. Open projects from trusted sources. A board can load local paths and online media. Even a linked project may include a preview of its contents.

### Explorer previews

In Explorer, choose large icons to see the last saved preview. It shows the main board at up to 512 pixels on its longest edge. Boxes appear as folders. Selections, tools, and the contents of nested Boxes are excluded. Unavailable assets may show names. Resave older projects to add a preview.

### Crop and export

With V active, hold Alt and drag an object edge to crop. Audio uses a time range instead. Boxes cannot be cropped.

| Operation | Result |
| --- | --- |
| Save or Save As | Keeps the original media or path and reversible crop information |
| Copy, Duplicate, or Export asset | Produces just the visible area or selected range |
| Export project for sharing | Applies each crop to the exported copy. An uncropped instance elsewhere on the board can still include the entire source |

Trimmed audio becomes 16-bit PCM WAV. Cropped stills, models, palettes, shapes, text, and ink become PNGs. Cropped videos become MP4s and GIFs stay animated. Copying or exporting cropped videos and GIFs needs FFmpeg on `PATH`. Video also needs `libx264`. An unavailable encoder or inaccessible source results in an error. Check nested Boxes before sharing.

### Clipboard

- **Ctrl + C** and **Ctrl + V** copy editable items between boards, Boxes, tabs, and detached windows in one GoRef session. The group is centered at the destination pointer, preserving relative positions, hierarchy, text runs, and the camera and lighting of uncropped models. The context menu also lets you paste at a specific location.
- Paste Markdown onto the canvas with **Ctrl + V** to create an editable note. GoRef recognizes headings, bold text, lists, tables, and fenced code even when the source app only supplies plain text. Ordinary paragraphs create text objects and standalone URLs retain their usual behavior. Inside a text or Markdown editor, pasting inserts content at the cursor.
- **Ctrl + D** duplicates directly without replacing the clipboard.
- Independent GoRef processes exchange standard Windows clipboard formats. In Explorer, uncropped local images, videos, audio, and models paste as original files. Canvas scaling, grayscale previews, and camera changes are not applied to those files.
- Other applications receive plain text, URLs, or a combined PNG for palettes, shapes, and strokes. Applications that only read bitmap data may show a white background. Drop external plain text to create a text object.
- Embedded files are extracted to GoRef's Clipboard cache for Explorer. Large files need temporary space. A later cache write removes old staged files after seven days.

## Preferences and updates

Project settings travel with the board. Save from the main window or Settings with Ctrl + S. Choose a background grid of dots, lines, crosses, or none, then adjust spacing and contrast. Layout defaults affect the next arrangement or batch import.

Application preferences stay on this computer.

- **Appearance** starts in light mode with a blue accent. Choose light, dark, or system theme. The monochrome accent is black on light backgrounds and white on dark backgrounds. The default language follows Windows. GoRef supports English, Traditional Chinese, Simplified Chinese, Japanese, and Korean, with English as the fallback.
- **Interaction** controls startup, tabs, zoom speed, stroke stabilization, QuickBar visibility, and click behavior.
- **Import size** can constrain the long edge, width, or height to 32–8192 px. This applies proportionally to future media imports, leaving original files, existing items, duplicates, and baked images unchanged.
- **Media & GPU** uses automatic hardware acceleration by default. Restart all GoRef windows after changing it. Software rendering can reduce playback performance. Switch back to automatic if WebGL 2 is unavailable.
- **Video looping** starts off. Enabling it starts and loops videos on the current board. Disabling it pauses them. This does not affect audio objects. By default, visible GIFs play continuously. Hover-only playback shows the first frame when the pointer leaves.
- **Playback positions** are local to the computer. Reopening the same project path restores paused media to their saved positions. GoRef keeps up to 2048 recent positions across restarts. Renaming a file in Explorer may break the match. External players may manage their own progress.

| Local 3D preview | During interaction | Idle snapshot |
| --- | ---: | ---: |
| Low | 480 px | 768 px |
| Standard | 640 px | 1024 px |
| High | 1024 px | 1600 px |

These dimensions refer to the longer edge. The project's capture resolution is independent of the preview.

Under **Settings → About**, view the version, licenses, GitHub project, and launch-at-login option. Enable launch at login again if you move a portable executable. Automatic update checks are on by default and wait 24 hours after a successful check. Skipping a version suppresses automatic prompts for that version. A manual check can still find it.

Before updating, close other GoRef instances and resolve any unsaved work. Installed builds run the installer. Portable builds replace the executable in place and restart. A failed signature check stops installation.

## Development

Use Windows x64, Node.js 24, Rust with the MSVC toolchain, Visual Studio C++ Build Tools, and WebView2. From the repository root, run `npm ci` and `npm run tauri -- dev`. For a browser preview, use `npm run dev`. Native windows and linked local files need the desktop app.

| Command | Purpose |
| --- | --- |
| `npm test` | Board behavior, tools, preferences, and locale coverage |
| `npm run build` | Frontend, menu icons, and thumbnail provider |
| `npm run tauri -- build` | Windows executable and installer. Add `--no-bundle` to skip the installer |
| `npm run e2e` | Browser interactions using local Edge after a frontend build |
| `node tests/native.mjs` | Built Windows executable with an isolated WebView2 profile |
| `node tests/updates.mjs` | Simulated update UI |
| `tests/installer.ps1` | Installer finish-page controls and silent update arguments |

Pass one scenario to `node tests/native.mjs` at a time. Use `--tabs` for docking and restoration, `--window-paste` for mixed selections between windows (overwrites the clipboard), `--ink` for scaling, `--tools` for preferences, `--project` for file operations, `--audio` for trimming, and `--replay` for repeated MP3 playback. Use `--studio`, `--materials`, `--bake`, or `--software` for rendering checks. Some tests write fixtures and screenshots in the parent directory.

For the Rust commands and signing process, see the [release guide](../RELEASING.md). Two opt-in tests, `windows_popup` and `windows_tab_preview`, need an interactive Windows desktop. Run a named test with `cargo test --manifest-path src-tauri/Cargo.toml --release windows_popup -- --ignored`. See [test media](../SAMPLE.md) and [third-party notices](../public/NOTICE.txt).

### Project format

The first eight bytes are ASCII `GOREF01\n`. The file then holds local media, an optional main-board PNG preview, a UTF-8 JSON index, and an eight-byte little-endian unsigned index length. The index records `board`, `mode`, and `assets`. Embedded files use offsets and content deduplication. Linked files use paths. Media requests use session-specific identifiers and byte ranges.
