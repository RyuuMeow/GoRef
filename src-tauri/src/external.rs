// Only the native registry knows the paths. A menu action supplies an asset ID,
// never a command, a target path or a URL from the document.
use crate::{
    clipboard::{clean_staged, stage, staging_dir},
    i18n::tr,
    project::{err, mime, Media, Result},
    register, Info, Library,
};
use std::{fs, path::Path};
use tauri::{Manager, State, WebviewWindow};

pub(crate) fn check_source(path: &Path) -> Result<()> {
    let invalid = tr("Invalid file range or path");
    let name = path.file_name().and_then(|s| s.to_str()).ok_or(invalid)?;
    let kind = mime(name).ok_or(tr("Unsupported asset type"))?;
    if !path.is_absolute() {
        return Err(invalid.into());
    }
    #[cfg(windows)]
    {
        use std::path::{Component, Prefix};
        // Exclude UNC/device names and alternate data streams.
        let mut parts = path.components();
        if !matches!(parts.next(), Some(Component::Prefix(p)) if matches!(p.kind(), Prefix::Disk(_)))
            || parts.any(|c| c.as_os_str().to_string_lossy().contains(':'))
        {
            return Err(invalid.into());
        }
    }
    if !path.is_file() {
        return Err(crate::i18n::fill("Original file not found: {}", &[name]));
    }
    let resolved = path.canonicalize().map_err(err)?;
    if resolved.file_name().and_then(|s| s.to_str()).and_then(mime) != Some(kind) {
        return Err(invalid.into());
    }
    Ok(())
}

fn open_with(
    media: &Media,
    linked: bool,
    cache: &Path,
    launch: impl FnOnce(&Path) -> Result<()>,
) -> Result<bool> {
    if media.file.is_none() {
        return Err(tr("Asset not found").into());
    }
    if let Some(path) = media.meta.path.as_deref().filter(|_| linked) {
        check_source(path)?;
        launch(path)?;
        return Ok(false);
    }
    // A project may contain many files in one handle. Extract just this range
    // into a dedicated directory and never use it as a new project source.
    let dir = staging_dir(cache)?;
    let path = stage(dir.path(), &media.meta.name, |f| {
        media.transfer(0, media.meta.size, f)
    })?;
    let name = path.file_name().ok_or(tr("Invalid file name"))?;
    fs::write(dir.path().join(".goref-files"), name.to_string_lossy().as_bytes()).map_err(err)?;
    launch(&path)?;
    let _ = dir.keep();
    clean_staged(cache);
    Ok(true)
}

#[cfg(windows)]
fn launch_file(path: &Path) -> Result<()> {
    use std::{
        os::windows::ffi::OsStrExt,
        ptr::{null, null_mut},
    };
    use windows_sys::Win32::UI::{Shell::ShellExecuteW, WindowsAndMessaging::SW_SHOWNORMAL};
    let verb: Vec<u16> = "open".encode_utf16().chain([0]).collect();
    let file: Vec<u16> = path.as_os_str().encode_wide().chain([0]).collect();
    // An explicit open verb and separate file argument keep names out of a command line.
    let status = unsafe {
        ShellExecuteW(
            null_mut(),
            verb.as_ptr(),
            file.as_ptr(),
            null(),
            null(),
            SW_SHOWNORMAL,
        )
    };
    if status as isize <= 32 {
        return Err(tr("Could not open the file. Check the default app for this file type.").into());
    }
    Ok(())
}

#[cfg(not(windows))]
fn launch_file(path: &Path) -> Result<()> {
    open::that(path).map_err(err)
}

pub(crate) fn registered(lib: &Library, id: &str) -> Result<Media> {
    lib.assets
        .lock()
        .unwrap()
        .get(id)
        .cloned()
        .ok_or_else(|| tr("Asset not found").into())
}

#[tauri::command]
pub async fn open_media(
    window: WebviewWindow,
    lib: State<'_, Library>,
    id: String,
    linked: bool,
) -> Result<bool> {
    let media = registered(&lib, &id)?;
    let cache = window.path().app_cache_dir().map_err(err)?.join("External");
    tauri::async_runtime::spawn_blocking(move || open_with(&media, linked, &cache, launch_file))
        .await
        .map_err(err)?
}

fn reopen(media: &Media) -> Result<Media> {
    let path = media.meta.path.as_ref().ok_or(tr("Asset not found"))?;
    check_source(path)?;
    Media::import(path.clone())
}

// A new handle gives the WebView and preview caches a fresh URL even if an
// external editor atomically replaced the file with one of the same size.
#[tauri::command]
pub async fn reload_media(lib: State<'_, Library>, id: String) -> Result<Info> {
    let media = registered(&lib, &id)?;
    let fresh = tauri::async_runtime::spawn_blocking(move || reopen(&media))
        .await
        .map_err(err)??;
    Ok(register(&lib, fresh))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reference_opens_original_and_reloads_same_size_replacement() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("海 & 空.jpg");
        fs::write(&path, b"old").unwrap();
        let media = Media::import(path.clone()).unwrap();
        let cache = dir.path().join("cache");
        assert!(!open_with(&media, true, &cache, |p| {
            assert_eq!(p, path);
            Ok(())
        })
        .unwrap());
        assert!(!cache.exists());
        fs::rename(&path, dir.path().join("old.jpg")).unwrap();
        assert!(reopen(&media).is_err());
        fs::write(&path, b"new").unwrap();
        let mut bytes = Vec::new();
        reopen(&media).unwrap().transfer(0, 3, &mut bytes).unwrap();
        assert_eq!(bytes, b"new");
        fs::write(dir.path().join("bad.exe"), b"").unwrap();
        assert!(check_source(&dir.path().join("bad.exe")).is_err());
    }

    #[test]
    fn design_files_preserve_their_extension_and_bytes() {
        let dir = tempfile::tempdir().unwrap();
        let cache = dir.path().join("cache");
        for ext in ["psd", "clip", "kra", "blend", "ai"] {
            let path = dir.path().join(format!("art.{ext}"));
            fs::write(&path, b"layers").unwrap();
            let media = Media::import(path.clone()).unwrap();
            assert!(!open_with(&media, true, &cache, |p| {
                assert_eq!(p, path);
                Ok(())
            })
            .unwrap());
            assert!(open_with(&media, false, &cache, |p| {
                assert!(p.starts_with(&cache));
                assert_eq!(p.extension(), path.extension());
                assert_eq!(fs::read(p).unwrap(), b"layers");
                Ok(())
            })
            .unwrap());
        }
    }

    #[test]
    fn copy_mode_never_opens_the_source_or_writes_back() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("original.png");
        fs::write(&path, b"original").unwrap();
        let media = Media::import(path.clone()).unwrap();
        let cache = dir.path().join("cache");
        assert!(open_with(&media, false, &cache, |p| {
            assert!(p.starts_with(&cache));
            fs::write(p, b"external edit").map_err(err)
        })
        .unwrap());
        assert_eq!(fs::read(path).unwrap(), b"original");
    }

    #[test]
    fn embedded_copy_contains_only_the_asset_and_failed_launch_cleans_up() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("doc.md");
        fs::write(&path, b"prefix# Bookend").unwrap();
        let mut media = Media::import(path).unwrap();
        media.meta.path = None;
        media.meta.offset = Some(6);
        media.meta.size = 6;
        media.meta.name = "../doc.md".into();
        let cache = dir.path().join("cache");
        assert!(reopen(&media).is_err());
        assert!(open_with(&media, true, &cache, |_| Err("cancelled".into())).is_err());
        assert_eq!(fs::read_dir(&cache).unwrap().count(), 0);
        let mut staged = None;
        assert!(open_with(&media, true, &cache, |p| {
            staged = Some(p.to_owned());
            Ok(())
        })
        .unwrap());
        let staged = staged.unwrap();
        assert_eq!(staged.parent().unwrap().parent().unwrap(), cache);
        assert_eq!(fs::read(staged).unwrap(), b"# Book");
    }
}
