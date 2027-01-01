#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
mod agent_skills;
mod audio;
mod automation;
mod clipboard;
mod export;
mod external;
mod file_preview;
mod i18n;
#[cfg(windows)]
mod menus;
#[cfg(windows)]
mod overlay;
mod pinterest;
mod project;
mod prompt;
mod recent;
#[cfg(windows)]
mod tab_drag;
mod tabs;
mod update;
use project::*;
use prompt::{answer_changes, ask_changes, prompt_name};
use serde::Serialize;
use std::{
    collections::{HashMap, HashSet},
    io::Write,
    path::PathBuf,
    sync::{Arc, Mutex},
};
use tauri::{
    http::{Request, Response},
    Manager, State, WebviewUrl, WebviewWindow, WebviewWindowBuilder,
};

#[derive(Default)]
struct Library {
    assets: Mutex<Assets>,
    copied: Mutex<Option<clipboard::Snapshot>>,
    drops: Mutex<HashSet<PathBuf>>,
    recent: Mutex<()>,
    docs: Mutex<HashMap<String, PathBuf>>,
    open_tabs: Mutex<HashSet<String>>,
}
#[derive(Serialize)]
struct Info {
    id: String,
    name: String,
    size: u64,
    missing: bool,
    linked: bool,
}
fn register(lib: &Library, asset: Media) -> Info {
    let key = id();
    let info = Info {
        id: key.clone(),
        name: asset.meta.name.clone(),
        size: asset.meta.size,
        missing: asset.file.is_none(),
        linked: asset.can_link(),
    };
    lib.assets.lock().unwrap().insert(key, asset);
    info
}
#[tauri::command]
async fn pick(
    lib: State<'_, Library>,
    window: WebviewWindow,
    paths: Option<Vec<PathBuf>>,
    single: bool,
) -> Result<Vec<Info>> {
    let files = if let Some(paths) = paths {
        let mut dropped = lib.drops.lock().unwrap();
        paths.into_iter().filter(|p| dropped.remove(p)).collect()
    } else {
        let picker = rfd::FileDialog::new()
            .set_parent(&window)
            .add_filter(crate::i18n::tr("All media"), EXT)
            .add_filter(
                crate::i18n::tr("Image"),
                &["jpg", "jpeg", "png", "webp", "gif", "bmp", "avif"],
            )
            .add_filter(
                crate::i18n::tr("Video"),
                &["mp4", "m4v", "webm", "mov", "ogv"],
            )
            .add_filter(
                crate::i18n::tr("Audio"),
                &[
                    "mp3", "wav", "m4a", "flac", "ogg", "oga", "opus", "aac", "weba",
                ],
            )
            .add_filter(
                crate::i18n::tr("Design files"),
                &["psd", "clip", "kra", "blend", "ai"],
            )
            .add_filter("PDF", &["pdf"])
            .add_filter("Markdown", &["md", "markdown"])
            .add_filter(crate::i18n::tr("3D model"), &["glb", "gltf", "obj", "stl"]);
        if single {
            picker.pick_file().into_iter().collect()
        } else {
            picker.pick_files().unwrap_or_default()
        }
    };
    let mut list = vec![];
    for p in files {
        if let Ok(a) = Media::import(p) {
            list.push(register(&lib, a));
        }
    }
    if list.is_empty() && single {
        return Ok(vec![]);
    }
    Ok(list)
}
#[tauri::command]
fn paste_media(lib: State<Library>, request: tauri::ipc::Request<'_>) -> Result<Info> {
    let encoded = request
        .headers()
        .get("x-name")
        .and_then(|s| s.to_str().ok())
        .ok_or(crate::i18n::tr("Untitled"))?;
    let name = percent_encoding::percent_decode_str(encoded)
        .decode_utf8()
        .map_err(err)?
        .into_owned();
    if name.contains(['/', '\\', ':']) || name.chars().any(char::is_control) {
        return Err(crate::i18n::tr("Invalid file name").into());
    }
    mime(&name).ok_or(crate::i18n::tr("Unsupported format"))?;
    let tauri::ipc::InvokeBody::Raw(data) = request.body() else {
        return Err(crate::i18n::tr("Could not read clipboard").into());
    };
    let mut f = tempfile::tempfile().map_err(err)?;
    f.write_all(data).map_err(err)?;
    Ok(register(
        &lib,
        Media {
            meta: Entry {
                name,
                size: data.len() as u64,
                offset: None,
                path: None,
            },
            file: Some(Arc::new(Mutex::new(f))),
        },
    ))
}
#[tauri::command]
fn discard_assets(lib: State<Library>, ids: Vec<String>) {
    let mut assets = lib.assets.lock().unwrap();
    for key in ids {
        assets.remove(&key);
    }
}

// Recheck only handles already registered for a saved project. File metadata
// can change while Explorer has focus. Do not hold the asset pool during I/O.
#[tauri::command]
async fn refresh_links(lib: State<'_, Library>, ids: Vec<String>) -> Result<HashMap<String, bool>> {
    let links: Vec<_> = {
        let pool = lib.assets.lock().unwrap();
        ids.into_iter()
            .filter_map(|id| {
                let media = pool.get(&id)?;
                Some((id, media.meta.path.clone()?, media.file.is_none()))
            })
            .collect()
    };
    let mut status = HashMap::new();
    for (id, path, was_missing) in links {
        let absent = !path.is_file();
        if absent != was_missing {
            let replacement = if absent {
                None
            } else {
                Media::import(path.clone()).ok()
            };
            let mut pool = lib.assets.lock().unwrap();
            let Some(media) = pool.get_mut(&id) else {
                continue;
            };
            if media.meta.path.as_ref() != Some(&path) {
                continue;
            }
            if let Some(recovered) = replacement {
                *media = recovered;
            } else {
                media.file = None;
            }
            status.insert(id, media.file.is_none());
        } else {
            status.insert(id, absent);
        }
    }
    Ok(status)
}

#[tauri::command]
fn release(window: WebviewWindow, lib: State<Library>, keep: Vec<String>) {
    // Sibling windows share media handles, including assets in undo history.
    if window.label() != "main"
        || window
            .webview_windows()
            .keys()
            .any(|key| key.starts_with("sheet-"))
    {
        return;
    }
    let used: HashSet<_> = keep.into_iter().collect();
    lib.assets.lock().unwrap().retain(|k, _| used.contains(k))
}
#[tauri::command]
async fn launch_url(url: String) -> Result<()> {
    let u = url::Url::parse(&url).map_err(err)?;
    if !matches!(u.scheme(), "http" | "https") {
        return Err(crate::i18n::tr("Only web URLs are supported").into());
    }
    open::that(u.as_str()).map_err(err)
}
#[derive(Serialize)]
struct Loaded {
    board: String,
    mode: String,
    doc: String,
    assets: HashMap<String, Info>,
    path: PathBuf,
}
#[tauri::command]
async fn load_board(
    lib: State<'_, Library>,
    window: WebviewWindow,
    path: Option<PathBuf>,
    recent: Option<bool>,
) -> Result<Option<Loaded>> {
    let file = if let Some(p) = path {
        if recent.unwrap_or(false) {
            recent::authorize(&window, &p)?;
        } else if !lib.drops.lock().unwrap().remove(&p) {
            return Err(crate::i18n::tr("Drag again").into());
        }
        p
    } else if let Some(p) = rfd::FileDialog::new()
        .set_parent(&window)
        .add_filter("GoRef", &["goref"])
        .pick_file()
    {
        p
    } else {
        return Ok(None);
    };
    if !file.to_string_lossy().to_lowercase().ends_with(".goref") {
        return Err(crate::i18n::tr("Select a .goref file").into());
    }
    let (m, files) = read(&file)?;
    let doc = id();
    lib.docs.lock().unwrap().insert(doc.clone(), file.clone());
    let assets = files
        .into_iter()
        .map(|(k, v)| (k, register(&lib, v)))
        .collect();
    Ok(Some(Loaded {
        board: m.board,
        mode: m.mode,
        doc,
        assets,
        path: file,
    }))
}
#[derive(Serialize)]
struct Saved {
    doc: String,
    path: PathBuf,
    size: u64,
}
#[tauri::command]
async fn save_board(
    window: WebviewWindow,
    doc: Option<String>,
    name: String,
    board: String,
    mode: String,
    ids: Vec<String>,
    share: bool,
    preview: Option<String>,
    progress: tauri::ipc::Channel<u8>,
) -> Result<Option<Saved>> {
    let app = window.app_handle().clone();
    tauri::async_runtime::spawn_blocking(move || {
        let lib = app.state::<Library>();
        use base64::{engine::general_purpose::STANDARD, Engine};
        let preview = preview
            .filter(|s| s.len() <= 1_500_000)
            .and_then(|s| STANDARD.decode(s).ok())
            .unwrap_or_default();
        save_with_picker(
            &lib,
            doc,
            board,
            mode,
            ids,
            share,
            &preview,
            |percent| {
                let _ = progress.send(percent);
            },
            || {
                let safe: String = name
                    .chars()
                    .filter(|c| c.is_alphanumeric() || " -_".contains(*c))
                    .take(100)
                    .collect();
                let suffix = if share {
                    crate::i18n::tr(" - Share")
                } else {
                    ""
                };
                rfd::FileDialog::new()
                    .set_title(if share {
                        crate::i18n::tr("Export project for sharing")
                    } else {
                        crate::i18n::tr("Save project")
                    })
                    .set_parent(&window)
                    .set_file_name(format!("{safe}{suffix}.goref"))
                    .add_filter("GoRef", &["goref"])
                    .save_file()
            },
        )
    })
    .await
    .map_err(err)?
}

fn save_with_picker(
    lib: &Library,
    doc: Option<String>,
    board: String,
    mode: String,
    ids: Vec<String>,
    share: bool,
    preview: &[u8],
    progress: impl FnMut(u8),
    picker: impl FnOnce() -> Option<PathBuf>,
) -> Result<Option<Saved>> {
    let doc = doc.filter(|s| !s.is_empty()).unwrap_or_else(id);
    let known = lib.docs.lock().unwrap().get(&doc).cloned();
    let path = if let Some(p) = known.as_ref().filter(|_| !share) {
        p.clone()
    } else {
        let Some(p) = picker() else {
            return Ok(None);
        };
        if !p.to_string_lossy().to_lowercase().ends_with(".goref") {
            return Err(crate::i18n::tr("Use the .goref extension").into());
        }
        p
    };
    if (known.is_none() || share)
        && lib
            .open_tabs
            .lock()
            .unwrap()
            .contains(&path.to_string_lossy().to_lowercase())
    {
        return Err(crate::i18n::tr("This project is already open.").into());
    }
    let mut assets = Assets::new();
    {
        let pool = lib.assets.lock().unwrap();
        for k in ids {
            assets.insert(
                k.clone(),
                pool.get(&k)
                    .ok_or(crate::i18n::tr("Asset is no longer available"))?
                    .clone(),
            );
        }
    }
    if share {
        if let Some(current) = known {
            let absolute = |p: &PathBuf| {
                std::fs::canonicalize(p)
                    .unwrap_or_else(|_| p.clone())
                    .to_string_lossy()
                    .to_lowercase()
            };
            if absolute(&current) == absolute(&path) {
                return Err(crate::i18n::tr(
                    "Choose another file name to keep the original project",
                )
                .into());
            }
        }
        if let Some(missing) = assets
            .values()
            .find(|a| a.file.is_none() || a.meta.path.as_ref().is_some_and(|p| !p.is_file()))
        {
            return Err(i18n::fill(
                "Relink “{}” before exporting the share file",
                &[&missing.meta.name],
            ));
        }
        // An export is an independent snapshot. Never swap the working document's
        // handles, storage mode, reference paths or undo assets for the exported ones.
        let (size, _) = write_progress(&path, board, "copy".into(), assets, preview, progress)?;
        return Ok(Some(Saved {
            doc: String::new(),
            path,
            size,
        }));
    }
    let (size, files) = write_progress(&path, board, mode, assets, preview, progress)?;
    let mut pool = lib.assets.lock().unwrap();
    for (k, v) in files {
        pool.insert(k, v);
    }
    lib.docs.lock().unwrap().insert(doc.clone(), path.clone());
    Ok(Some(Saved { doc, path, size }))
}
fn range(header: &str, total: u64) -> Option<(u64, u64)> {
    let (a, b) = header.strip_prefix("bytes=")?.split_once('-')?;
    let last = total.checked_sub(1)?;
    let start = if a.is_empty() {
        total.saturating_sub(b.parse().ok()?)
    } else {
        a.parse().ok()?
    };
    let end = if a.is_empty() || b.is_empty() {
        last
    } else {
        last.min(b.parse().ok()?)
    };
    if start > end {
        return None;
    }
    Some((start, end.min(start.saturating_add(4 * 1024 * 1024 - 1))))
}
fn serve(asset: Option<Media>, req: Request<Vec<u8>>) -> Response<Vec<u8>> {
    let error = |code| Response::builder().status(code).body(vec![]).unwrap();
    let Some(a) = asset else { return error(404) };
    let total = a.meta.size;
    let mut response = Response::builder()
        .header("Content-Type", mime(&a.meta.name).unwrap())
        .header("X-Content-Type-Options", "nosniff")
        .header("Accept-Ranges", "bytes")
        .header("Access-Control-Allow-Origin", "*");
    let (start, len) = if let Some(h) = req.headers().get("Range") {
        let Some((s, e)) = range(h.to_str().unwrap_or(""), total) else {
            return error(416);
        };
        response = response
            .status(206)
            .header("Content-Range", format!("bytes {s}-{e}/{total}"));
        (s, e - s + 1)
    } else {
        (0, total)
    };
    let mut bytes = Vec::new();
    if req.method() != "HEAD" {
        if len > 256 * 1024 * 1024 {
            return error(413);
        }
        if a.transfer(start, len, &mut bytes).is_err() {
            return error(404);
        }
    }
    response.header("Content-Length", len).body(bytes).unwrap()
}
const NEW_WINDOW: &str = "--new-window";

#[tauri::command]
fn new_project_window(window: WebviewWindow) -> Result<()> {
    if window.label() != "main" {
        return Err("main".into());
    }
    std::process::Command::new(std::env::current_exe().map_err(err)?)
        .arg(NEW_WINDOW)
        .spawn()
        .map_err(err)?;
    Ok(())
}

#[derive(Serialize)]
struct Startup {
    file: Option<PathBuf>,
    blank: bool,
}

#[tauri::command]
fn startup_project(lib: State<Library>) -> Startup {
    let arg = std::env::args_os().nth(1);
    Startup {
        blank: arg.as_deref() == Some(std::ffi::OsStr::new(NEW_WINDOW)),
        file: arg.and_then(|arg| startup_file(&lib, PathBuf::from(arg))),
    }
}

// Explorer passes an explicit project on the command line. Only register this
// one path, using the same access check as drag and drop.
fn startup_file(lib: &Library, file: PathBuf) -> Option<PathBuf> {
    if !file.extension()?.to_str()?.eq_ignore_ascii_case("goref") {
        return None;
    }
    let file = std::path::absolute(file).ok()?;
    lib.drops.lock().ok()?.insert(file.clone());
    Some(file)
}

#[tauri::command]
async fn open_settings(window: WebviewWindow) -> Result<()> {
    let app = window.app_handle();
    if let Some(existing) = app.get_webview_window("settings") {
        existing.unminimize().map_err(err)?;
        return existing.set_focus().map_err(err);
    }
    let builder = WebviewWindowBuilder::new(app, "settings", WebviewUrl::App("index.html".into()))
        .title(crate::i18n::tr("GoRef settings"))
        .inner_size(612., 396.)
        .min_inner_size(498., 328.)
        .decorations(false)
        .resizable(true)
        .maximizable(true)
        .minimizable(true)
        .skip_taskbar(true)
        .center();
    #[cfg(windows)]
    let builder = builder.owner(&window).map_err(err)?;
    let prefs = builder.visible(false).build().map_err(err)?;
    if let Ok(dir) = recent::profile_dir(&window) {
        let path = dir.join("settings-position.json");
        let last = std::fs::read(&path)
            .ok()
            .and_then(|data| serde_json::from_slice::<[i32; 2]>(&data).ok());
        if let (Some([x, y]), Ok(monitors)) = (last, prefs.available_monitors()) {
            if let Some(screen) = monitors.iter().find(|m| {
                let r = m.work_area();
                ((x as i64 - r.position.x as i64) as u64) < r.size.width as u64
                    && ((y as i64 - r.position.y as i64) as u64) < r.size.height as u64
            }) {
                let r = screen.work_area();
                let fit = |p: i32, origin: i32, size: u32, logical: f64| {
                    let length = (logical * screen.scale_factor()).round() as u32;
                    p.min(origin.saturating_add_unsigned(size.saturating_sub(length)))
                };
                let _ = prefs.set_position(tauri::PhysicalPosition::new(
                    fit(x, r.position.x, r.size.width, 612.),
                    fit(y, r.position.y, r.size.height, 396.),
                ));
            }
        }
        let location = Mutex::new(None);
        let handle = prefs.clone();
        prefs.on_window_event(move |event| match event {
            tauri::WindowEvent::Moved(p)
                if !handle.is_minimized().unwrap_or(true)
                    && !handle.is_maximized().unwrap_or(true) =>
            {
                if let Ok(mut last) = location.lock() {
                    *last = Some([p.x, p.y]);
                }
            }
            tauri::WindowEvent::Destroyed => {
                if let Some(pos) = location.lock().ok().and_then(|p| *p) {
                    let _ = std::fs::create_dir_all(&dir);
                    let _ = std::fs::write(&path, format!("[{},{}]", pos[0], pos[1]));
                }
            }
            _ => {}
        });
    }
    prefs.show().map_err(err)?;
    prefs.set_focus().map_err(err)
}

#[derive(Serialize)]
struct FontInfo {
    family: String,
    name: String,
    scripts: Vec<&'static str>,
}
#[tauri::command]
fn font_families() -> Result<Vec<FontInfo>> {
    #[cfg(windows)]
    unsafe {
        use windows::{core::w, Win32::Graphics::DirectWrite::*};
        let factory: IDWriteFactory =
            DWriteCreateFactory(DWRITE_FACTORY_TYPE_SHARED).map_err(err)?;
        let mut collection = None;
        factory
            .GetSystemFontCollection(&mut collection, false)
            .map_err(err)?;
        let collection = collection.ok_or(crate::i18n::tr("Could not load fonts"))?;
        let mut names = std::collections::BTreeMap::new();
        for i in 0..collection.GetFontFamilyCount() {
            let Ok(group) = collection.GetFontFamily(i) else {
                continue;
            };
            let Ok(strings) = group.GetFamilyNames() else {
                continue;
            };
            let lookup = |locale| {
                let mut present = windows_core::BOOL::default();
                let mut index = 0;
                strings
                    .FindLocaleName(locale, &mut index, &mut present)
                    .ok()?;
                present.as_bool().then_some(index)
            };
            let read = |index| {
                let len = strings.GetStringLength(index).ok()?;
                if len == 0 || len > 256 {
                    return None;
                }
                let mut text = vec![0; len as usize + 1];
                strings.GetString(index, &mut text).ok()?;
                Some(String::from_utf16_lossy(&text[..len as usize]))
            };
            let Some(family) = read(lookup(w!("en-us")).unwrap_or(0)) else {
                continue;
            };
            let name = match i18n::current() {
                "zh-TW" => lookup(w!("zh-tw")).or_else(|| lookup(w!("zh-hant"))),
                "zh-CN" => lookup(w!("zh-cn")).or_else(|| lookup(w!("zh-hans"))),
                "ja" => lookup(w!("ja-jp")),
                "ko" => lookup(w!("ko-kr")),
                _ => None,
            }
            .and_then(read)
            .unwrap_or_else(|| family.clone());
            let mut scripts = Vec::new();
            if let Ok(font) = group.GetFirstMatchingFont(
                DWRITE_FONT_WEIGHT_NORMAL,
                DWRITE_FONT_STRETCH_NORMAL,
                DWRITE_FONT_STYLE_NORMAL,
            ) {
                for (title, sample) in [
                    (crate::i18n::tr("Traditional Chinese"), "體灣藝"),
                    (crate::i18n::tr("Simplified Chinese"), "汉语龙"),
                    (crate::i18n::tr("Japanese"), "あア"),
                    (crate::i18n::tr("Korean"), "한글"),
                    (crate::i18n::tr("English"), "Aa"),
                    (crate::i18n::tr("Cyrillic"), "Жя"),
                    (crate::i18n::tr("Arabic"), "عر"),
                    (crate::i18n::tr("Thai"), "กข"),
                    (crate::i18n::tr("Greek"), "Ωβ"),
                    (crate::i18n::tr("Hebrew"), "אב"),
                    (crate::i18n::tr("Devanagari"), "अक"),
                ] {
                    if sample
                        .chars()
                        .all(|c| font.HasCharacter(c as u32).is_ok_and(|v| v.as_bool()))
                    {
                        scripts.push(title)
                    }
                }
            }
            names.insert(
                family.clone(),
                FontInfo {
                    family,
                    name,
                    scripts,
                },
            );
        }
        Ok(names.into_values().collect())
    }
    #[cfg(not(windows))]
    Ok(vec![])
}

#[cfg(all(test, windows))]
#[test]
fn installed_fonts_are_available() {
    let names = font_families().unwrap();
    assert!(names
        .iter()
        .any(|n| n.family == "Segoe UI" && n.scripts.contains(&crate::i18n::tr("English"))));
}

#[tauri::command]
async fn desktop_menu(
    window: WebviewWindow,
    rows: Vec<(String, String, bool, Option<usize>, String)>,
    light: bool,
    accent: u32,
    x: f64,
    y: f64,
    width: Option<i32>,
    tabs: Option<Vec<[f64; 6]>>,
    active: Option<usize>,
    keyboard: Option<bool>,
) -> Result<Option<usize>> {
    #[cfg(windows)]
    {
        let hwnd = window.hwnd().map_err(err)?.0 as isize;
        let app = window.app_handle().clone();
        let (tx, rx) = std::sync::mpsc::channel();
        window
            .run_on_main_thread(move || {
                let _ = tx.send(menus::popup(
                    hwnd,
                    rows,
                    x,
                    y,
                    width,
                    light,
                    accent,
                    tabs.unwrap_or_default(),
                    active,
                    keyboard.unwrap_or(false),
                    move |i| {
                        use tauri::Emitter;
                        let _ = app.emit("menu-active", i);
                    },
                ));
            })
            .map_err(err)?;
        tauri::async_runtime::spawn_blocking(move || rx.recv())
            .await
            .map_err(err)?
            .map_err(err)?
    }
    #[cfg(not(windows))]
    Err(crate::i18n::tr("Use the app menu").into())
}
// WebView2 sends both URL and file drops to the canvas. Only OS-backed
// File objects can authorize paths for pick/load_board. Never trust JS path strings.
#[cfg(windows)]
fn file_bridge(webview: tauri::webview::PlatformWebview, app: tauri::AppHandle) {
    use webview2_com::{
        take_pwstr,
        Microsoft::Web::WebView2::Win32::{
            ICoreWebView2File, ICoreWebView2WebMessageReceivedEventArgs2,
        },
        WebMessageReceivedEventHandler,
    };
    use windows_core::{Interface, HSTRING, PWSTR};
    unsafe {
        let Ok(core) = webview.controller().CoreWebView2() else {
            return;
        };
        let mut token = 0;
        let _ = core.add_WebMessageReceived(
            &WebMessageReceivedEventHandler::create(Box::new(move |view, event| {
                let (Some(view), Some(event)) = (view, event) else {
                    return Ok(());
                };
                let Ok(objects) = event
                    .cast::<ICoreWebView2WebMessageReceivedEventArgs2>()
                    .and_then(|args| args.AdditionalObjects())
                else {
                    return Ok(());
                };
                let mut count = 0;
                objects.Count(&mut count)?;
                if count == 0 {
                    return Ok(());
                }
                let mut data = PWSTR::null();
                if event.TryGetWebMessageAsString(&mut data).is_err() {
                    return Ok(());
                }
                let msg = take_pwstr(data);
                let Some(key) = msg.strip_prefix("goref-files:") else {
                    return Ok(());
                };
                if uuid::Uuid::parse_str(key).is_err() {
                    return Ok(());
                }
                let mut source = PWSTR::null();
                event.Source(&mut source)?;
                let Ok(url) = url::Url::parse(&take_pwstr(source)) else {
                    return Ok(());
                };
                let allowed = matches!(
                    url.origin().ascii_serialization().as_str(),
                    "http://tauri.localhost" | "https://tauri.localhost"
                ) || (cfg!(debug_assertions)
                    && url.origin().ascii_serialization() == "http://localhost:1420");
                if !allowed {
                    return Ok(());
                }
                let mut paths = Vec::new();
                {
                    for i in 0..count {
                        if let Ok(file) = objects
                            .GetValueAtIndex(i)
                            .and_then(|o| o.cast::<ICoreWebView2File>())
                        {
                            let mut raw = PWSTR::null();
                            if file.Path(&mut raw).is_ok() {
                                let path = PathBuf::from(take_pwstr(raw));
                                if path.is_absolute() {
                                    paths.push(path);
                                }
                            }
                        }
                    }
                }
                if !paths.is_empty() {
                    app.state::<Library>()
                        .drops
                        .lock()
                        .unwrap()
                        .extend(paths.iter().cloned());
                }
                let reply = serde_json::json!({"gorefFiles":key,"paths":paths}).to_string();
                view.PostWebMessageAsJson(&HSTRING::from(reply))?;
                Ok(())
            })),
            &mut token,
        );
    }
}

#[cfg(windows)]
fn configure_desktop(webview: tauri::webview::PlatformWebview) {
    use webview2_com::Microsoft::Web::WebView2::Win32::{
        ICoreWebView2Settings3, ICoreWebView2Settings4, ICoreWebView2Settings5,
        ICoreWebView2Settings6,
    };
    use windows_core::Interface;
    // Keep editing shortcuts and canvas input in the application. Older WebView2
    // runtimes may lack individual interfaces, so query them independently.
    unsafe {
        let Ok(core) = webview.controller().CoreWebView2() else {
            return;
        };
        let Ok(s) = core.Settings() else { return };
        let _ = s.SetIsZoomControlEnabled(false);
        let _ = s.SetIsStatusBarEnabled(false);
        let _ = s.SetAreDefaultContextMenusEnabled(false);
        if let Ok(v) = s.cast::<ICoreWebView2Settings3>() {
            let _ = v.SetAreBrowserAcceleratorKeysEnabled(false);
        }
        if let Ok(v) = s.cast::<ICoreWebView2Settings4>() {
            let _ = v.SetIsPasswordAutosaveEnabled(false);
            let _ = v.SetIsGeneralAutofillEnabled(false);
        }
        if let Ok(v) = s.cast::<ICoreWebView2Settings5>() {
            let _ = v.SetIsPinchZoomEnabled(false);
        }
        if let Ok(v) = s.cast::<ICoreWebView2Settings6>() {
            let _ = v.SetIsSwipeNavigationEnabled(false);
        }
    }
}

// WebView2 creates the GPU process before the first window is ready. Apply
// this preference only to GoRef and keep any caller-supplied flags intact.
struct Graphics {
    file: Option<PathBuf>,
    startup: bool,
}
impl Graphics {
    fn enabled(&self) -> bool {
        self.file
            .as_ref()
            .and_then(|p| std::fs::read_to_string(p).ok())
            .as_deref()
            != Some("software")
    }
    fn init() -> Self {
        let file = std::env::var_os("LOCALAPPDATA").map(|base| {
            PathBuf::from(base)
                .join("studio.goref.board")
                .join("graphics.txt")
        });
        let mut config = Self {
            file,
            startup: true,
        };
        config.startup = config.enabled();
        if !config.startup {
            let name = "WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS";
            let mut flags = std::env::var_os(name).unwrap_or_default();
            flags.push(" --disable-gpu");
            std::env::set_var(name, flags);
        }
        config
    }
}
#[tauri::command]
fn gpu_preference(
    window: WebviewWindow,
    config: State<Graphics>,
    enable: Option<bool>,
) -> Result<(bool, bool)> {
    if window.label() != "settings" {
        return Err(crate::i18n::tr("Can only be changed in settings").into());
    }
    if let Some(enable) = enable {
        let path = config
            .file
            .as_ref()
            .ok_or(crate::i18n::tr("Could not access display settings"))?;
        std::fs::create_dir_all(path.parent().unwrap()).map_err(|e| e.to_string())?;
        std::fs::write(path, if enable { "auto" } else { "software" })
            .map_err(|e| e.to_string())?;
    }
    Ok((config.enabled(), config.startup))
}

fn main() {
    let Some(tabs) = tabs::Workspace::launch() else {
        return;
    };
    let graphics = Graphics::init();
    tauri::Builder::default()
        .manage(graphics)
        .manage(automation::Automation::default())
        .manage(tabs)
        .manage(update::Updates::default())
        .manage(Library::default())
        .manage(prompt::Pending::default())
        .setup(|app| {
            #[cfg(windows)]
            if let Some(main) = app.get_webview_window("main") {
                app.manage(update::Sessions::new(&main));
                let handle = app.handle().clone();
                main.with_webview(move |wv| file_bridge(wv, handle))?;
            }
            Ok(())
        })
        .on_page_load(|view, _| {
            #[cfg(windows)]
            let _ = view.with_webview(configure_desktop);
        })
        .on_window_event(|window, event| {
            if matches!(event, tauri::WindowEvent::Destroyed) {
                automation::close(window);
            }
            if window.label().starts_with("sheet-")
                && matches!(event, tauri::WindowEvent::Destroyed)
            {
                use tauri::Emitter;
                let _ =
                    window
                        .app_handle()
                        .emit_to("main", "sheet-closed", window.label().to_owned());
            }
            if window.label() == "save-changes" && matches!(event, tauri::WindowEvent::Destroyed) {
                prompt::finish(window.app_handle());
            }
        })
        .register_asynchronous_uri_scheme_protocol("gorefmedia", |ctx, req, responder| {
            let key = req.uri().path().trim_start_matches('/');
            let a = ctx
                .app_handle()
                .state::<Library>()
                .assets
                .lock()
                .unwrap()
                .get(key)
                .cloned();
            tauri::async_runtime::spawn_blocking(move || responder.respond(serve(a, req)));
        })
        .invoke_handler(tauri::generate_handler![
            automation::cli_connect,
            automation::cli_access,
            agent_skills::cli_skills,
            automation::cli_pending,
            automation::cli_reply,
            export::crop_movie,
            export::export_media,
            export::export_batch,
            external::open_media,
            external::reload_media,
            file_preview::preview_key,
            file_preview::system_thumbnail,
            audio::trim_audio,
            audio::waveform,
            clipboard::copy_objects,
            clipboard::owns_clipboard,
            clipboard::paste_objects,
            update::launch_on_login,
            update::check_update,
            update::pending_update,
            update::installed_build,
            update::install_update,
            i18n::system_locale,
            i18n::set_language,
            gpu_preference,
            tabs::tab_channel,
            tabs::tab_copy_media,
            tabs::tab_mode,
            tabs::tab_inbox,
            tabs::tab_start,
            tabs::tab_record,
            tabs::tab_window,
            tabs::tab_hit,
            overlay::sample_window,
            tab_drag::tab_drag,
            tab_drag::end_tab_drag,
            tabs::tab_focus,
            tabs::tab_reveal,
            startup_project,
            new_project_window,
            recent::recent_projects,
            open_settings,
            desktop_menu,
            font_families,
            ask_changes,
            prompt_name,
            answer_changes,
            pick,
            paste_media,
            pinterest::pinterest_read,
            discard_assets,
            release,
            refresh_links,
            launch_url,
            load_board,
            save_board
        ])
        .run(tauri::generate_context!())
        .expect(crate::i18n::tr("GoRef failed to start"));
}
#[test]
fn share_embeds_links_without_changing_working_document() {
    let part = tempfile::tempdir().unwrap();
    let doc = part.path().join("工作.goref");
    let copy = part.path().join("分享.goref");
    let path = part.path().join("影片.mp4");
    let clip = include_bytes!("../../tests/media/surf.mp4");
    std::fs::write(&path, clip).unwrap();
    let lib = Library::default();
    let media = register(&lib, Media::import(path.clone()).unwrap());
    let ids = vec![media.id.clone()];
    let original = save_with_picker(
        &lib,
        None,
        "saved".into(),
        "reference".into(),
        ids.clone(),
        false,
        &[],
        |_| {},
        || Some(doc.clone()),
    )
    .unwrap()
    .unwrap();
    let saved_bytes = std::fs::read(&doc).unwrap();
    let mut ticks = vec![];
    let share = save_with_picker(
        &lib,
        Some(original.doc.clone()),
        "unsaved snapshot".into(),
        "reference".into(),
        ids.clone(),
        true,
        &[],
        |p| ticks.push(p),
        || Some(copy.clone()),
    )
    .unwrap()
    .unwrap();
    assert!(share.doc.is_empty());
    assert_eq!(ticks.first(), Some(&0));
    assert_eq!(ticks.last(), Some(&100));
    assert!(ticks.len() > 3 && ticks.windows(2).all(|w| w[0] < w[1]));
    assert!(save_with_picker(
        &lib,
        Some(original.doc.clone()),
        "x".into(),
        "reference".into(),
        ids.clone(),
        true,
        &[],
        |_| {},
        || Some(doc.clone())
    )
    .is_err());
    assert_eq!(std::fs::read(&doc).unwrap(), saved_bytes);
    assert_eq!(lib.docs.lock().unwrap().len(), 1);
    assert_eq!(
        lib.assets.lock().unwrap()[&media.id].meta.path,
        Some(path.clone())
    );
    std::fs::remove_file(path).unwrap();
    assert!(save_with_picker(
        &lib,
        Some(original.doc),
        "x".into(),
        "copy".into(),
        ids,
        true,
        &[],
        |_| {},
        || Some(copy.clone())
    )
    .is_err());
    let (manifest, files) = read(&copy).unwrap();
    assert_eq!(manifest.mode, "copy");
    assert_eq!(manifest.board, "unsaved snapshot");
    assert!(manifest.assets[&media.id].path.is_none());
    let mut data = vec![];
    files[&media.id]
        .transfer(0, clip.len() as u64, &mut data)
        .unwrap();
    assert_eq!(data, clip);
}

#[test]
fn save_as_separates_projects_and_keeps_source_intact() {
    let dir = tempfile::tempdir().unwrap();
    let source = dir.path().join("片段 01.mp4");
    let a = dir.path().join("甲.goref");
    let b = dir.path().join("乙.goref");
    std::fs::write(&source, include_bytes!("../../tests/media/surf.mp4")).unwrap();
    let lib = Library::default();
    let media = register(&lib, Media::import(source.clone()).unwrap());
    let assets = vec![media.id.clone()];
    let first = save_with_picker(
        &lib,
        None,
        "one".into(),
        "copy".into(),
        assets.clone(),
        false,
        &[],
        |_| {},
        || Some(a.clone()),
    )
    .unwrap()
    .unwrap();
    let second = save_with_picker(
        &lib,
        Some(String::new()),
        "two".into(),
        "reference".into(),
        assets.clone(),
        false,
        &[],
        |_| {},
        || Some(b.clone()),
    )
    .unwrap()
    .unwrap();
    assert_ne!(first.doc, second.doc);
    // Saving the copy as a reference project must keep its embedded clip.
    let (manifest, reopened) = read(&b).unwrap();
    assert_eq!(manifest.mode, "reference");
    assert_eq!(manifest.assets[&media.id].offset, Some(8));
    assert!(manifest.assets[&media.id].path.is_none());
    assert!(!dir.path().join("乙.goref.media").exists());
    let mut bytes = Vec::new();
    reopened[&media.id]
        .transfer(0, media.size, &mut bytes)
        .unwrap();
    assert_eq!(bytes, std::fs::read(&source).unwrap());
    assert!(save_with_picker(
        &lib,
        None,
        "cancel".into(),
        "copy".into(),
        assets.clone(),
        false,
        &[],
        |_| {},
        || None
    )
    .unwrap()
    .is_none());
    assert_eq!(read(&a).unwrap().0.board, "one");
    assert_eq!(read(&b).unwrap().0.board, "two");
    save_with_picker(
        &lib,
        Some(second.doc),
        "updated".into(),
        "copy".into(),
        assets,
        false,
        &[],
        |_| {},
        || panic!("unexpected picker"),
    )
    .unwrap();
    assert_eq!(read(&a).unwrap().0.board, "one");
    let (m, loaded) = read(&b).unwrap();
    assert_eq!(m.board, "updated");
    assert!(m.assets.values().all(|e| e.path.is_none()));
    let request = Request::builder()
        .header("Range", "bytes=325-773")
        .body(vec![])
        .unwrap();
    let response = serve(Some(loaded[&media.id].clone()), request);
    assert_eq!(response.status(), 206);
    assert_eq!(response.body(), &std::fs::read(source).unwrap()[325..774]);
}
#[test]
fn media_ranges() {
    assert_eq!(range("bytes=0-", 9999999), Some((0, 4194303)));
    assert_eq!(range("bytes=-5", 20), Some((15, 19)));
    assert_eq!(range("bytes=3-7", 30), Some((3, 7)));
    assert_eq!(range("bytes=10-2", 30), None);
    assert_eq!(range("bytes=45-", 30), None);
}
