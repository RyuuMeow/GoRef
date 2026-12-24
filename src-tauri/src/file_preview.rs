// Only design assets already registered with this editor can request a
// thumbnail. No app launches, URL handling or caller-supplied paths.
use crate::{
    clipboard::{stage, staging_dir},
    external::{check_source, registered},
    project::{err, Media, Result},
    Library,
};
use sha2::{Digest, Sha256};
use std::path::Path;
use tauri::{Manager, State, WebviewWindow};

const MIB: u64 = 1024 * 1024;

fn design(media: &Media) -> Result<()> {
    let ext = media.meta.name.rsplit_once('.').ok_or("extension")?.1;
    if media.file.is_none()
        || !matches!(ext.to_ascii_lowercase().as_str(), "psd" | "kra" | "blend" | "clip" | "ai")
    {
        return Err("No preview".into());
    }
    Ok(())
}

fn key(media: &Media) -> Result<String> {
    design(media)?;
    let size = media.meta.size;
    if size <= 16 * MIB {
        return media.digest(&mut |_| {});
    }
    // Avoid reading GB of layers for a cache lookup. Bind a few content
    // samples to this specific source (or project range) and its revision.
    let file = media.file.as_ref().ok_or("file")?;
    let modified = file
        .lock()
        .map_err(err)?
        .metadata()
        .map_err(err)?
        .modified()
        .map_err(err)?;
    let mut hash = Sha256::new();
    hash.update(format!("{:?}:{:?}:{modified:?}:{size}", media.meta.path, media.meta.offset));
    let mut bytes = Vec::new();
    let span = 65536;
    for pos in [0, (size - span) / 2, size - span] {
        bytes.clear();
        media.transfer(pos, span, &mut bytes)?;
        hash.update(&bytes);
    }
    Ok(format!("{:x}", hash.finalize()))
}

#[tauri::command]
pub async fn preview_key(lib: State<'_, Library>, id: String) -> Result<String> {
    let media = registered(&lib, &id)?;
    tauri::async_runtime::spawn_blocking(move || key(&media)).await.map_err(err)?
}

fn with_source<T>(media: &Media, cache: &Path, get: impl FnOnce(&Path) -> Result<T>) -> Result<T> {
    design(media)?;
    if let Some(path) = &media.meta.path {
        check_source(path)?;
        return get(path);
    }
    // Never pass a project container to the shell or extract unbounded data.
    // The isolated temporary file is removed on success and error alike.
    if media.meta.size > 128 * MIB {
        return Err("File too large for temporary preview".into());
    }
    let dir = staging_dir(cache)?;
    let path = stage(dir.path(), &media.meta.name, |f| media.transfer(0, media.meta.size, f))?;
    get(&path)
}

#[tauri::command]
pub async fn system_thumbnail(
    window: WebviewWindow,
    lib: State<'_, Library>,
    id: String,
) -> Result<tauri::ipc::Response> {
    let media = registered(&lib, &id)?;
    let cache = window.path().app_cache_dir().map_err(err)?.join("Previews");
    let bytes = tauri::async_runtime::spawn_blocking(move || with_source(&media, &cache, shell))
        .await.map_err(err)??;
    Ok(tauri::ipc::Response::new(bytes))
}

#[cfg(not(windows))]
fn shell(_: &Path) -> Result<Vec<u8>> {
    Err("No thumbnail service".into())
}

#[cfg(windows)]
fn shell(path: &Path) -> Result<Vec<u8>> {
    use std::{mem::size_of, os::windows::ffi::OsStrExt};
    use windows::{
        core::PCWSTR,
        Win32::{
            Graphics::Gdi::{
                CreateCompatibleDC, DeleteDC, GetDIBits, BITMAPINFO, BITMAPINFOHEADER,
                BI_RGB, DIB_RGB_COLORS,
            },
            System::Com::{
                CoCreateInstance, CoInitializeEx, CoUninitialize, CLSCTX_INPROC_SERVER,
                COINIT_MULTITHREADED,
            },
            UI::Shell::{
                IShellItem, IThumbnailCache, LocalThumbnailCache, SHCreateItemFromParsingName,
                WTSAT_ARGB, WTS_EXTRACTDONOTCACHE, WTS_REQUIRESURROGATE, WTS_SCALETOREQUESTEDSIZE,
            },
        },
    };
    struct Apartment;
    impl Drop for Apartment {
        fn drop(&mut self) {
            unsafe { CoUninitialize() }
        }
    }

    let name: Vec<u16> = path.as_os_str().encode_wide().chain([0]).collect();
    unsafe {
        CoInitializeEx(None, COINIT_MULTITHREADED).ok().map_err(err)?;
        let _apartment = Apartment;
        let item: IShellItem = SHCreateItemFromParsingName(PCWSTR(name.as_ptr()), None).map_err(err)?;
        let cache: IThumbnailCache =
            CoCreateInstance(&LocalThumbnailCache, None, CLSCTX_INPROC_SERVER).map_err(err)?;
        let mut result = None;
        // Ask only for a real thumbnail (never an app icon). Keep third-party
        // providers out of GoRef and avoid caching the temporary path in Explorer.
        cache
            .GetThumbnail(
                &item,
                768,
                WTS_REQUIRESURROGATE | WTS_SCALETOREQUESTEDSIZE | WTS_EXTRACTDONOTCACHE,
                Some(&mut result),
                None,
                None,
            )
            .map_err(err)?;
        let shared = result.ok_or("No thumbnail")?;
        let size = shared.GetSize().map_err(err)?;
        if !(1..=1024).contains(&size.cx) || !(1..=1024).contains(&size.cy) {
            return Err("Invalid thumbnail size".into());
        }
        let (width, height) = (size.cx as u32, size.cy as u32);
        // The shared bitmap belongs to ISharedBitmap until this scope ends.
        let bitmap = shared.GetSharedBitmap().map_err(err)?;
        let alpha = shared.GetFormat().map_err(err)? == WTSAT_ARGB;
        let mut info = BITMAPINFO {
            bmiHeader: BITMAPINFOHEADER {
                biSize: size_of::<BITMAPINFOHEADER>() as u32,
                biWidth: size.cx,
                biHeight: -size.cy,
                biPlanes: 1,
                biBitCount: 32,
                biCompression: BI_RGB.0,
                ..Default::default()
            },
            ..Default::default()
        };
        let mut data = vec![0u8; (width * height * 4) as usize];
        let dc = CreateCompatibleDC(None);
        if dc.0.is_null() {
            return Err("No device context".into());
        }
        let lines = GetDIBits(
            dc, bitmap, 0, height, Some(data.as_mut_ptr().cast()), &mut info, DIB_RGB_COLORS,
        );
        let _ = DeleteDC(dc);
        if lines != size.cy {
            return Err("Incomplete thumbnail".into());
        }
        for pixel in data.chunks_exact_mut(4) {
            pixel.swap(0, 2);
            let a = pixel[3] as u32;
            if !alpha {
                pixel[3] = 255;
            } else if a > 0 && a < 255 {
                for c in &mut pixel[..3] {
                    *c = ((*c as u32 * 255 + a / 2) / a).min(255) as u8;
                }
            }
        }
        let mut output = Vec::new();
        let mut encoder = png::Encoder::new(&mut output, width, height);
        encoder.set_color(png::ColorType::Rgba);
        encoder.set_depth(png::BitDepth::Eight);
        encoder
            .write_header()
            .map_err(err)?
            .write_image_data(&data)
            .map_err(err)?;
        Ok(output)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    #[test]
    fn preview_identity_changes_after_same_size_edit_and_embedded_fallback_is_temporary() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("draft.clip");
        fs::write(&path, b"xxoldyy").unwrap();
        let first = key(&Media::import(path.clone()).unwrap()).unwrap();
        fs::write(&path, b"xxnewyy").unwrap();
        let mut media = Media::import(path.clone()).unwrap();
        assert_ne!(first, key(&media).unwrap());
        let cache = dir.path().join("cache");
        assert_eq!(with_source(&media, &cache, |p| Ok(p.to_owned())).unwrap(), path);
        media.meta.path = None;
        media.meta.offset = Some(2);
        media.meta.size = 3;
        let temporary = with_source(&media, &cache, |p| {
            assert_eq!(fs::read(p).unwrap(), b"new");
            Ok(p.to_owned())
        }).unwrap();
        assert!(!temporary.exists());
        media.meta.size = 129 * MIB;
        assert!(with_source(&media, &cache, |_| Ok(())).is_err());
        media.meta.name = "photo.jpg".into();
        assert!(key(&media).is_err());
    }
}
