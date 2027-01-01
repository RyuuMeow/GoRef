//! Publish Explorer-compatible file drops. Rich canvas state stays in the
//! originating process, keyed to a nonce in a private clipboard format.
use crate::{
    project::{err, id, mime, Assets, Media, Result},
    Library,
};
use std::{
    collections::HashSet,
    fs,
    io::Write,
    path::{Path, PathBuf},
};
use tauri::{Manager, State, WebviewWindow};

pub(crate) fn safe_name(name: &str) -> Result<String> {
    let (stem, ext) = name
        .rsplit_once('.')
        .ok_or(crate::i18n::tr("Missing file extension"))?;
    mime(name).ok_or(crate::i18n::tr("Unsupported asset type"))?;
    let mut stem: String = stem
        .chars()
        .take(75)
        .map(|c| {
            if c.is_control() || r#"<>:"/\|?*"#.contains(c) {
                '_'
            } else {
                c
            }
        })
        .collect();
    stem = stem.trim_matches([' ', '.']).to_owned();
    let device = stem.split('.').next().unwrap_or("").trim().to_uppercase();
    if stem.is_empty()
        || matches!(device.as_str(), "CON" | "AUX" | "PRN" | "NUL")
        || device.starts_with("COM")
        || device.starts_with("LPT")
    {
        stem.insert(0, '_')
    }
    Ok(format!("{stem}.{ext}"))
}
pub(crate) fn stage(
    folder: &Path,
    name: &str,
    write: impl FnOnce(&mut fs::File) -> Result<()>,
) -> Result<PathBuf> {
    let safe = safe_name(name)?;
    let (stem, ext) = safe.rsplit_once('.').unwrap();
    let mut index = 1;
    loop {
        let path = folder.join(if index == 1 {
            safe.clone()
        } else {
            format!("{stem} ({index}).{ext}")
        });
        match fs::File::create_new(&path) {
            Ok(mut f) => {
                if let Err(error) = write(&mut f).and_then(|_| f.flush().map_err(err)) {
                    drop(f);
                    let _ = fs::remove_file(&path);
                    return Err(error);
                }
                return Ok(path);
            }
            Err(e) if e.kind() == std::io::ErrorKind::AlreadyExists => index += 1,
            Err(e) => return Err(err(e)),
        }
    }
}
pub(crate) fn staging_dir(cache: &Path) -> Result<tempfile::TempDir> {
    fs::create_dir_all(cache).map_err(err)?;
    tempfile::Builder::new()
        .prefix("GoRef-")
        .tempdir_in(cache)
        .map_err(err)
}

fn media_path(folder: &Path, a: &Media) -> Result<PathBuf> {
    if let Some(p) = &a.meta.path {
        if p.is_file() && p.is_absolute() && mime(&p.to_string_lossy()).is_some() {
            return Ok(p.clone());
        }
        return Err(crate::i18n::fill(
            "Original file not found: {}",
            &[&a.meta.name],
        ));
    }
    stage(folder, &a.meta.name, |f| a.transfer(0, a.meta.size, f))
}

// Remove only files staged by this app, after a week. Never recurse into
// user-created subdirectories or follow junctions in the cache.
pub(crate) fn clean_staged(cache: &Path) {
    use std::time::Duration;
    let Ok(entries) = fs::read_dir(cache) else {
        return;
    };
    for entry in entries.flatten() {
        let p = entry.path();
        if !entry.file_name().to_string_lossy().starts_with("GoRef-")
            || !entry
                .file_type()
                .is_ok_and(|v| v.is_dir() && !v.is_symlink())
        {
            continue;
        }
        let mark = p.join(".goref-files");
        let Some(age) = fs::symlink_metadata(&mark)
            .ok()
            .filter(|m| m.is_file() && m.len() <= 1024 * 1024)
            .and_then(|m| m.modified().ok())
            .and_then(|m| m.elapsed().ok())
        else {
            continue;
        };
        if age < Duration::from_secs(7 * 24 * 3600) {
            continue;
        }
        let Ok(names) = fs::read_to_string(&mark) else {
            continue;
        };
        for name in names.lines() {
            if !name.is_empty() && !name.contains(['/', '\\', ':']) && mime(name).is_some() {
                let _ = fs::remove_file(p.join(name));
            }
        }
        let _ = fs::remove_file(mark);
        let _ = fs::remove_dir(p);
    }
}

struct Bitmap {
    png: Vec<u8>,
    dib: Vec<u8>,
}
// The PNG keeps alpha. Use a white matte for Windows consumers of 24-bit DIB.
fn bitmap(input: &str) -> Result<Bitmap> {
    use base64::{engine::general_purpose::STANDARD, Engine};
    if input.len() > 24 * 1024 * 1024 {
        return Err(crate::i18n::tr("Clipboard image is too large").into());
    }
    bitmap_png(STANDARD.decode(input).map_err(err)?)
}
// Also advertise a single PNG as a bitmap so paint programs can paste a
// cropped swatch or drawing while Explorer still sees only one file.
fn file_bitmap(assets: &[Media]) -> Option<Bitmap> {
    let [a] = assets else { return None };
    if mime(&a.meta.name) != Some("image/png") || a.meta.size > 18 * 1024 * 1024 {
        return None;
    }
    let mut bytes = Vec::new();
    a.transfer(0, a.meta.size, &mut bytes).ok()?;
    bitmap_png(bytes).ok()
}
fn bitmap_png(png: Vec<u8>) -> Result<Bitmap> {
    let mut decoder = png::Decoder::new(std::io::Cursor::new(&png));
    decoder.set_transformations(png::Transformations::EXPAND);
    let mut reader = decoder.read_info().map_err(err)?;
    let (w, h) = (reader.info().width as usize, reader.info().height as usize);
    if w > 2048 || h > 2048 || w == 0 || h == 0 {
        return Err(crate::i18n::tr("Invalid image dimensions").into());
    }
    let mut pixels = vec![
        0;
        reader
            .output_buffer_size()
            .filter(|n| *n <= 2048 * 2048 * 4)
            .ok_or(crate::i18n::tr("Image is too large"))?
    ];
    let info = reader.next_frame(&mut pixels).map_err(err)?;
    if info.width as usize != w
        || info.height as usize != h
        || info.bit_depth != png::BitDepth::Eight
    {
        return Err(crate::i18n::tr("Invalid image format").into());
    }
    let channels = match info.color_type {
        png::ColorType::Rgb => 3,
        png::ColorType::Rgba => 4,
        _ => return Err(crate::i18n::tr("Unsupported image format").into()),
    };
    let stride = (w * 3 + 3) & !3;
    let mut dib = vec![0; 40 + stride * h];
    dib[0] = 40;
    dib[4..8].copy_from_slice(&(w as u32).to_le_bytes());
    dib[8..12].copy_from_slice(&(h as u32).to_le_bytes());
    dib[12] = 1;
    dib[14] = 24;
    dib[20..24].copy_from_slice(&((stride * h) as u32).to_le_bytes());
    for (row, target) in pixels
        .chunks_exact(w * channels)
        .zip(dib[40..].rchunks_exact_mut(stride))
    {
        for (rgb, bgr) in row.chunks_exact(channels).zip(target.chunks_exact_mut(3)) {
            let alpha = rgb.get(3).copied().unwrap_or(255) as u16;
            for c in 0..3 {
                bgr[c] = 255 - (((255 - rgb[2 - c] as u16) * alpha + 127) / 255) as u8;
            }
        }
    }
    Ok(Bitmap { png, dib })
}
#[test]
fn clipboard_bitmap_preserves_alpha_and_windows_row_order() {
    use base64::{engine::general_purpose::STANDARD, Engine};
    let mut png = vec![];
    {
        let mut encoder = png::Encoder::new(&mut png, 1, 2);
        encoder.set_color(png::ColorType::Rgba);
        let mut writer = encoder.write_header().unwrap();
        writer
            .write_image_data(&[255, 0, 0, 255, 0, 0, 255, 128])
            .unwrap();
    }
    let image = bitmap(&STANDARD.encode(&png)).unwrap();
    assert_eq!(image.png, png);
    assert_eq!(&image.dib[40..], &[255, 127, 127, 0, 0, 0, 255, 0]);
    assert!(bitmap("bad").is_err());
}

#[cfg(windows)]
mod platform {
    use super::*;
    use std::{os::windows::ffi::OsStrExt, ptr::null_mut};
    use windows_sys::Win32::{
        Foundation::{GlobalFree, HGLOBAL},
        System::{DataExchange::*, Memory::*},
    };
    const CF_HDROP: u32 = 15;
    const CF_UNICODETEXT: u32 = 13;
    struct Open;
    impl Open {
        fn new(owner: isize) -> Result<Self> {
            for _ in 0..12 {
                if unsafe { OpenClipboard(owner as _) } != 0 {
                    return Ok(Self);
                }
                std::thread::sleep(std::time::Duration::from_millis(8))
            }
            Err(crate::i18n::tr("Clipboard is busy. Try again.").into())
        }
    }
    impl Drop for Open {
        fn drop(&mut self) {
            unsafe {
                CloseClipboard();
            }
        }
    }
    struct Block(HGLOBAL);
    impl Block {
        fn new(bytes: &[u8]) -> Result<Self> {
            unsafe {
                let b = Block(GlobalAlloc(GMEM_MOVEABLE, bytes.len()));
                if b.0.is_null() {
                    return Err(crate::i18n::tr("Insufficient clipboard memory").into());
                }
                let dest = GlobalLock(b.0);
                if dest.is_null() {
                    return Err(crate::i18n::tr("Could not write clipboard data").into());
                }
                std::ptr::copy_nonoverlapping(bytes.as_ptr(), dest.cast::<u8>(), bytes.len());
                GlobalUnlock(b.0);
                Ok(b)
            }
        }
        fn publish(mut self, format: u32) -> Result<()> {
            if unsafe { SetClipboardData(format, self.0) }.is_null() {
                return Err(crate::i18n::tr("Could not write clipboard data").into());
            }
            self.0 = null_mut(); // ownership belongs to Windows
            Ok(())
        }
    }
    impl Drop for Block {
        fn drop(&mut self) {
            if !self.0.is_null() {
                unsafe {
                    GlobalFree(self.0);
                }
            }
        }
    }
    fn format_id(key: &str) -> u32 {
        let name: Vec<_> = key.encode_utf16().chain([0]).collect();
        unsafe { RegisterClipboardFormatW(name.as_ptr()) }
    }
    fn marker() -> u32 {
        format_id("GoRef.Objects.v1")
    }
    fn unicode(data: impl Iterator<Item = u16>) -> Vec<u8> {
        data.chain([0]).flat_map(u16::to_le_bytes).collect()
    }
    fn drop_files(paths: &[PathBuf]) -> Vec<u8> {
        // DROPFILES, fWide = TRUE, followed by a doubly terminated UTF-16 list.
        let mut bytes = vec![0u8; 20];
        bytes[0] = 20;
        bytes[16] = 1;
        bytes.extend(unicode(
            paths
                .iter()
                .flat_map(|path| path.as_os_str().encode_wide().chain([0])),
        ));
        bytes
    }
    pub fn sequence() -> u32 {
        unsafe { GetClipboardSequenceNumber() }
    }
    pub fn put(
        hwnd: isize,
        token: uuid::Uuid,
        paths: &[PathBuf],
        text: &str,
        image: Option<&Bitmap>,
        sequence_before: u32,
    ) -> Result<()> {
        let format = marker();
        if format == 0 {
            return Err(crate::i18n::tr("Could not create clipboard format").into());
        }
        let rich = Block::new(token.as_bytes())?;
        let mut formats = Vec::new();
        if let Some(image) = image {
            let png = format_id("PNG");
            if png != 0 {
                formats.push((png, Block::new(&image.png)?))
            }
            formats.push((8, Block::new(&image.dib)?));
        }
        if !paths.is_empty() {
            formats.push((CF_HDROP, Block::new(&drop_files(paths))?))
        }
        if !text.is_empty() || formats.is_empty() {
            formats.push((CF_UNICODETEXT, Block::new(&unicode(text.encode_utf16()))?))
        }
        let _open = Open::new(hwnd)?;
        if sequence_before != sequence() {
            return Err(crate::i18n::tr("The clipboard changed. Copy canceled.").into());
        }
        if unsafe { EmptyClipboard() } == 0 {
            return Err(crate::i18n::tr("Could not write to clipboard").into());
        }
        for (flavor, data) in formats {
            data.publish(flavor)?;
        }
        rich.publish(format)?;
        if !paths.is_empty() {
            let effect = format_id("Preferred DropEffect");
            if effect != 0 {
                let _ = Block::new(&1u32.to_le_bytes()).and_then(|v| v.publish(effect));
            }
        }
        Ok(())
    }
    pub fn owns(hwnd: isize, token: uuid::Uuid) -> Result<bool> {
        let format = marker();
        if format == 0 || unsafe { IsClipboardFormatAvailable(format) } == 0 {
            return Ok(false);
        }
        let _open = Open::new(hwnd)?;
        unsafe {
            let data = GetClipboardData(format);
            if data.is_null() || GlobalSize(data) < 16 {
                return Ok(false);
            }
            let p = GlobalLock(data);
            if p.is_null() {
                return Ok(false);
            }
            let same = std::slice::from_raw_parts(p.cast::<u8>(), 16) == token.as_bytes();
            GlobalUnlock(data);
            Ok(same)
        }
    }
    #[test]
    fn shell_reads_original_and_embedded_bytes() {
        use std::sync::{Arc, Mutex};
        use windows_sys::Win32::UI::Shell::DragQueryFileW;
        let stage_dir = tempfile::tempdir().unwrap();
        let file = tempfile::tempdir().unwrap();
        let original = file.path().join("測試 1.webp");
        let pixels = include_bytes!("../../tests/media/coat.webp");
        let movie = include_bytes!("../../tests/media/surf.mp4");
        fs::write(&original, pixels).unwrap();
        let image = Media::import(original.clone()).unwrap();
        let mut f = tempfile::tempfile().unwrap();
        f.write_all(b"GOREF01\n").unwrap();
        f.write_all(movie).unwrap();
        f.write_all(b"trailer").unwrap();
        let video = Media {
            meta: crate::project::Entry {
                offset: Some(8),
                path: None,
                name: "影片.mp4".to_owned(),
                size: movie.len() as u64,
            },
            file: Some(Arc::new(Mutex::new(f))),
        };
        let paths = [
            media_path(stage_dir.path(), &image).unwrap(),
            media_path(stage_dir.path(), &video).unwrap(),
        ];
        assert_eq!(paths[0], original);
        let packet = Block::new(&drop_files(&paths)).unwrap();
        for (i, data) in [pixels.as_slice(), movie.as_slice()].iter().enumerate() {
            let mut buf = [0; 1024];
            let n = unsafe { DragQueryFileW(packet.0, i as u32, buf.as_mut_ptr(), 1024) };
            assert_eq!(
                fs::read(String::from_utf16(&buf[..n as usize]).unwrap()).unwrap(),
                *data
            )
        }
    }
    #[test]
    fn shell_decodes_unicode_files() {
        use windows_sys::Win32::UI::Shell::DragQueryFileW;
        let paths = vec![
            PathBuf::from(r"C:\圖 庫\場景.glb"),
            PathBuf::from(r"D:\參考\浪潮.mp4"),
        ];
        let packet = Block::new(&drop_files(&paths)).unwrap();
        unsafe {
            assert_eq!(DragQueryFileW(packet.0, u32::MAX, null_mut(), 0), 2);
            for (i, path) in paths.iter().enumerate() {
                let mut buf = [0; 300];
                let len = DragQueryFileW(packet.0, i as u32, buf.as_mut_ptr(), 300);
                assert_eq!(
                    String::from_utf16(&buf[..len as usize]).unwrap(),
                    path.to_string_lossy()
                )
            }
        }
    }
}
// Keep exactly one private object tree per GoRef process. Only its random
// token goes onto the public clipboard. The media are cheap handle clones
// that outlive a detached source window, its project and its undo history.
pub(crate) struct Snapshot {
    token: uuid::Uuid,
    tree: String,
    media: Assets,
}

impl Snapshot {
    fn current(&self, window: &WebviewWindow) -> Result<bool> {
        #[cfg(windows)]
        return platform::owns(window.hwnd().map_err(err)?.0 as isize, self.token);
        #[cfg(not(windows))]
        Ok(false)
    }
}

#[tauri::command]
pub fn owns_clipboard(window: WebviewWindow, lib: State<Library>) -> Result<bool> {
    let copied = lib.copied.lock().unwrap();
    match copied.as_ref() {
        Some(snapshot) => snapshot.current(&window),
        None => Ok(false),
    }
}

#[derive(serde::Serialize)]
pub struct ObjectPaste {
    tree: Option<String>,
    keys: std::collections::HashMap<String, String>,
}

#[tauri::command]
pub fn paste_objects(
    window: WebviewWindow,
    lib: State<Library>,
    local_token: Option<String>,
) -> Result<Option<ObjectPaste>> {
    let copied = lib.copied.lock().unwrap();
    let Some(snapshot) = copied.as_ref() else {
        return Ok(None);
    };
    if !snapshot.current(&window)? {
        return Ok(None);
    }
    // The same board can use its in-memory copy. Other boards must get their
    // own handles because saving a project replaces its backing files.
    let local = local_token
        .as_deref()
        .and_then(|s| uuid::Uuid::parse_str(s).ok())
        == Some(snapshot.token);
    let mut keys = std::collections::HashMap::new();
    if !local {
        let mut pool = lib.assets.lock().unwrap();
        for (source, media) in &snapshot.media {
            let key = id();
            pool.insert(key.clone(), media.clone());
            keys.insert(source.clone(), key);
        }
    }
    Ok(Some(ObjectPaste {
        tree: (!local).then(|| snapshot.tree.clone()),
        keys,
    }))
}

#[tauri::command]
pub async fn copy_objects(
    window: WebviewWindow,
    lib: State<'_, Library>,
    token: String,
    tree: String,
    ids: Vec<String>,
    image: Option<String>,
    text: String,
) -> Result<()> {
    #[cfg(not(windows))]
    return Err(crate::i18n::tr("Requires the Windows clipboard").into());
    #[cfg(windows)]
    {
        let hwnd = window.hwnd().map_err(err)?.0 as isize;
        let token = uuid::Uuid::parse_str(&token).map_err(err)?;
        let sequence = platform::sequence();
        let assets = {
            let pool = lib.assets.lock().unwrap();
            ids.iter()
                .map(|id| {
                    pool.get(id)
                        .cloned()
                        .ok_or_else(|| crate::i18n::tr("Asset not found").to_string())
                })
                .collect::<Result<Vec<_>>>()?
        };
        let cache = window
            .path()
            .app_cache_dir()
            .map_err(err)?
            .join("Clipboard");
        tauri::async_runtime::spawn_blocking(move || {
            let mut paths = Vec::new();
            let mut seen = HashSet::new();
            let image = image.as_deref().map(bitmap).transpose()?;
            let preview = if image.is_none() {
                file_bitmap(&assets)
            } else {
                None
            };
            let needs_cache = image.is_some() || assets.iter().any(|a| a.meta.path.is_none());
            let temp = if needs_cache {
                Some(staging_dir(&cache)?)
            } else {
                None
            };
            let dir = temp.as_ref().map(|v| v.path()).unwrap_or(&cache);
            for a in &assets {
                let p = media_path(dir, a)?;
                if seen.insert(p.clone()) {
                    paths.push(p)
                }
            }
            if let Some(ref bitmap) = image {
                paths.push(stage(dir, "GoRef.png", |f| {
                    f.write_all(&bitmap.png).map_err(err)
                })?);
            }
            if temp.is_some() {
                let staged: Vec<_> = paths
                    .iter()
                    .filter(|p| p.parent() == Some(dir))
                    .filter_map(|p| p.file_name()?.to_str())
                    .collect();
                fs::write(dir.join(".goref-files"), staged.join("\n")).map_err(err)?;
            }
            let state = window.state::<Library>();
            let mut copied = state.copied.lock().unwrap();
            platform::put(
                hwnd,
                token,
                &paths,
                &text,
                image.as_ref().or(preview.as_ref()),
                sequence,
            )?;
            *copied = Some(Snapshot {
                token,
                tree,
                media: ids.into_iter().zip(assets).collect(),
            });
            drop(copied);
            // Explorer may paste after GoRef has closed. Keep staged copies in the app cache.
            if let Some(dir) = temp {
                let _ = dir.keep();
                clean_staged(&cache);
            }
            Ok(())
        })
        .await
        .map_err(err)?
    }
}
#[test]
fn embedded_copy_stays_in_staging_folder() {
    let folder = tempfile::tempdir().unwrap();
    let p = stage(folder.path(), "../海.png", |f| {
        f.write_all(b"a").map_err(err)
    })
    .unwrap();
    let q = stage(folder.path(), "../海.png", |f| {
        f.write_all(b"b").map_err(err)
    })
    .unwrap();
    assert_eq!(p.parent(), Some(folder.path()));
    assert_ne!(p, q);
    assert_eq!(fs::read(p).unwrap(), b"a");
    assert_eq!(fs::read(q).unwrap(), b"b");
    assert!(safe_name("bad.cmd").is_err());
}

#[test]
fn failed_batch_write_only_removes_the_new_partial_copy() {
    let folder = tempfile::tempdir().unwrap();
    let original = folder.path().join("source.png");
    fs::write(&original, b"keep").unwrap();
    let result = stage(folder.path(), "source.png", |file| {
        file.write_all(b"partial").map_err(err)?;
        Err("source unavailable".into())
    });
    assert!(result.is_err());
    assert_eq!(fs::read(original).unwrap(), b"keep");
    assert_eq!(fs::read_dir(folder.path()).unwrap().count(), 1);
}
