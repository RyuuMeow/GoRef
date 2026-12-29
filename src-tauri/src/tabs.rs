//! Per-profile primary instance and detached, single-project WebView2 windows.
use crate::{err, id, startup_file, Library, Result};
use serde::{Deserialize, Serialize};
use std::{
    fs::{self, File},
    io::Write,
    path::{Path, PathBuf},
    sync::Mutex,
};
use tauri::{Manager, State, WebviewUrl, WebviewWindow, WebviewWindowBuilder};

pub struct Workspace {
    dir: PathBuf,
    lock: Mutex<Option<File>>,
    channel: String,
}

pub(crate) fn profile() -> PathBuf {
    std::env::var_os("WEBVIEW2_USER_DATA_FOLDER")
        .filter(|p| !p.is_empty())
        .map(PathBuf::from)
        .unwrap_or_else(|| {
            PathBuf::from(std::env::var_os("LOCALAPPDATA").unwrap_or_default())
                .join("studio.goref.board")
        })
}
fn acquire(dir: &Path) -> std::io::Result<Option<File>> {
    fs::create_dir_all(dir)?;
    let file = File::options()
        .read(true)
        .write(true)
        .create(true)
        .truncate(false)
        .open(dir.join("tabs.lock"))?;
    match file.try_lock() {
        Ok(()) => Ok(Some(file)),
        Err(std::fs::TryLockError::WouldBlock) => Ok(None),
        Err(std::fs::TryLockError::Error(e)) => Err(e),
    }
}
fn atomic(dir: &Path, name: &str, bytes: &[u8]) -> Result<()> {
    fs::create_dir_all(dir).map_err(err)?;
    let mut file = tempfile::NamedTempFile::new_in(dir).map_err(err)?;
    file.write_all(bytes).map_err(err)?;
    file.persist(dir.join(name)).map_err(err)?;
    Ok(())
}
fn arguments() -> Vec<PathBuf> {
    std::env::args_os()
        .skip(1)
        .map(PathBuf::from)
        .filter(|p| {
            p.extension()
                .is_some_and(|x| x.eq_ignore_ascii_case("goref"))
        })
        .filter_map(|p| std::path::absolute(p).ok())
        .collect()
}
// Missing on a fresh profile. Read the explicit opt-out before WebView2
// starts so simultaneous launches can forward files to the first instance.
fn tabs_enabled(dir: &Path) -> bool {
    !matches!(fs::read(dir.join("tabs.enabled")), Ok(mode) if mode == b"0")
}
impl Workspace {
    // Obtain the lock before creating WebView2. A second Explorer launch only
    // enqueues the paths and exits. A crash releases the OS lock automatically.
    pub fn launch() -> Option<Self> {
        let dir = profile();
        let mut lock = None;
        if tabs_enabled(&dir) {
            match acquire(&dir) {
                Ok(Some(file)) => lock = Some(file),
                Ok(None) => {
                    let data = serde_json::to_vec(&arguments()).ok()?;
                    if atomic(&dir.join("tab-inbox"), &format!("{}.json", id()), &data).is_ok() {
                        return None;
                    }
                }
                Err(_) => {}
            }
        }
        Some(Self {
            dir,
            lock: Mutex::new(lock),
            channel: id(),
        })
    }
}

// Cross-document copies get independent media handles. The underlying bytes
// remain shared until a save replaces one project's backing file.
#[tauri::command]
pub fn tab_copy_media(
    lib: State<Library>,
    ids: Vec<String>,
) -> Result<std::collections::HashMap<String, String>> {
    let mut pool = lib.assets.lock().unwrap();
    let mut mapping = std::collections::HashMap::new();
    for key in ids {
        if mapping.contains_key(&key) {
            continue;
        }
        let asset = pool
            .get(&key)
            .ok_or(crate::i18n::tr("Asset is no longer available"))?
            .clone();
        let copy = id();
        pool.insert(copy.clone(), asset);
        mapping.insert(key, copy);
    }
    Ok(mapping)
}

#[tauri::command]
pub fn tab_channel(state: State<Workspace>) -> String {
    state.channel.clone()
}

#[tauri::command]
pub fn tab_mode(window: WebviewWindow, state: State<Workspace>, enabled: bool) -> Result<()> {
    if window.label() != "main" {
        return Err("main".into());
    }
    let mut lock = state.lock.lock().unwrap();
    if enabled {
        if lock.is_none() {
            window.state::<crate::update::Sessions>().alone()?;
            let guard = acquire(&state.dir).map_err(err)?.ok_or("other-windows")?;
            atomic(&state.dir, "tabs.enabled", b"1")?;
            *lock = Some(guard);
        }
    } else if lock.is_some() {
        atomic(&state.dir, "tabs.enabled", b"0")?;
        *lock = None;
        window.state::<Library>().open_tabs.lock().unwrap().clear();
    }
    Ok(())
}

#[derive(Default, Serialize, Deserialize)]
pub struct Session {
    files: Vec<(PathBuf, bool)>,
    active: usize,
}
#[tauri::command]
pub fn tab_record(
    window: WebviewWindow,
    state: State<Workspace>,
    lib: State<Library>,
    entries: Vec<(String, bool)>,
    active: usize,
) -> Result<()> {
    if window.label() != "main" || state.lock.lock().unwrap().is_none() {
        return Ok(());
    }
    let docs = lib.docs.lock().unwrap();
    *lib.open_tabs.lock().unwrap() = entries
        .iter()
        .filter_map(|(doc, _)| docs.get(doc).map(|p| p.to_string_lossy().to_lowercase()))
        .collect();
    let files = entries
        .into_iter()
        .filter_map(|(id, pin)| Some((docs.get(&id)?.clone(), pin)))
        .collect();
    let data = serde_json::to_vec(&Session { files, active }).map_err(err)?;
    atomic(&state.dir, "tabs.json", &data)
}
#[tauri::command]
pub fn tab_start(
    window: WebviewWindow,
    state: State<Workspace>,
    lib: State<Library>,
    restore: bool,
) -> Session {
    if window.label() != "main" {
        return Session::default();
    }
    let mut session: Session = if restore {
        fs::read(state.dir.join("tabs.json"))
            .ok()
            .and_then(|data| serde_json::from_slice(&data).ok())
            .unwrap_or_default()
    } else {
        Session::default()
    };
    session.files.retain(|(path, _)| {
        path.is_absolute() && path.is_file() && startup_file(&lib, path.clone()).is_some()
    });
    for path in arguments() {
        if let Some(p) = startup_file(&lib, path) {
            session.active = session
                .files
                .iter()
                .position(|(f, _)| f == &p)
                .unwrap_or_else(|| {
                    session.files.push((p, false));
                    session.files.len() - 1
                });
        }
    }
    session
}
#[tauri::command]
pub fn tab_inbox(
    window: WebviewWindow,
    state: State<Workspace>,
    lib: State<Library>,
) -> Option<Vec<PathBuf>> {
    if window.label() != "main" || state.lock.lock().unwrap().is_none() {
        return None;
    }
    let mut requests = Vec::new();
    let mut found = false;
    for entry in fs::read_dir(state.dir.join("tab-inbox")).ok()?.flatten() {
        let path = entry.path();
        if path.extension().and_then(|s| s.to_str()) != Some("json")
            || entry.metadata().map_or(true, |m| m.len() > 1_048_576)
        {
            continue;
        }
        let Ok(data) = fs::read(&path) else { continue };
        let Ok(files) = serde_json::from_slice::<Vec<PathBuf>>(&data) else {
            continue;
        };
        if fs::remove_file(&path).is_err() {
            continue;
        }
        found = true;
        requests.extend(
            files
                .into_iter()
                .filter(|p| p.is_absolute())
                .filter_map(|p| startup_file(&lib, p)),
        );
    }
    if found {
        let _ = window.unminimize();
        let _ = window.set_focus();
        Some(requests)
    } else {
        None
    }
}
#[tauri::command]
pub async fn tab_window(
    window: WebviewWindow,
    label: String,
    drop_at: Option<[f64; 4]>,
) -> Result<()> {
    if window.label() != "main"
        || !label
            .strip_prefix("sheet-")
            .is_some_and(|s| uuid::Uuid::parse_str(s).is_ok())
    {
        return Err("window".into());
    }
    let app = window.app_handle();
    let w = WebviewWindowBuilder::new(app, label, WebviewUrl::App("index.html".into()))
        .title("GoRef")
        .decorations(false)
        .inner_size(860., 600.)
        .min_inner_size(480., 400.)
        .disable_drag_drop_handler()
        .center()
        .visible(false)
        .build()
        .map_err(err)?;
    #[cfg(windows)]
    {
        let handle = app.clone();
        w.with_webview(move |wv| crate::file_bridge(wv, handle))
            .map_err(err)?;
    }
    // Anchor the sheet to the actual release point. Building WebView2 may take
    // long enough that the user has already moved away from that position.
    if let Some([cx, cy, gx, gy]) = drop_at {
        let zoom = window.scale_factor().map_err(err)?;
        let origin = window.inner_position().map_err(err)?;
        let px = origin.x as f64 + cx * zoom;
        let py = origin.y as f64 + cy * zoom;
        let area = window.monitor_from_point(px, py).ok().flatten();
        let scale = area.as_ref().map(|m| m.scale_factor()).unwrap_or(zoom);
        let mut x = (px - 860. * gx.clamp(0.31, 0.78) * scale).round() as i32;
        let mut y = (py - 28. * gy.clamp(0., 1.) * scale).round() as i32;
        if let Some(m) = area {
            let a = m.work_area();
            x = x.clamp(
                a.position.x,
                a.position.x + a.size.width.saturating_sub((230. * scale) as u32) as i32,
            );
            y = y.clamp(
                a.position.y,
                a.position.y + a.size.height.saturating_sub((100. * scale) as u32) as i32,
            );
        }
        let _ = w.set_position(tauri::PhysicalPosition::new(x, y));
    } else if let Ok(pos) = window.outer_position() {
        let _ = w.set_position(tauri::PhysicalPosition::new(pos.x + 42, pos.y + 56));
    }
    Ok(())
}
#[tauri::command]
pub async fn tab_focus(window: WebviewWindow, label: String, close: bool) -> Result<()> {
    if label != "main" && !label.starts_with("sheet-") {
        return Err("window".into());
    }
    let w = window.get_webview_window(&label).ok_or("window")?;
    if close {
        if label == "main" || window.label() != "main" {
            return Err("window".into());
        }
        return w.destroy().map_err(err);
    }
    w.show().map_err(err)?;
    w.unminimize().map_err(err)?;
    w.set_focus().map_err(err)
}
#[tauri::command]
pub fn tab_reveal(window: WebviewWindow, lib: State<Library>, doc: String) -> Result<()> {
    if window.label() != "main" && !window.label().starts_with("sheet-") {
        return Err("window".into());
    }
    let path = lib
        .docs
        .lock()
        .unwrap()
        .get(&doc)
        .cloned()
        .ok_or("document")?;
    std::process::Command::new("explorer.exe")
        .arg("/select,")
        .arg(path)
        .spawn()
        .map_err(err)?;
    Ok(())
}
// Work in physical pixels until converting to the destination WebView's CSS pixels.
#[tauri::command]
pub fn tab_hit(window: WebviewWindow) -> Option<(String, f64, f64)> {
    let p = window.cursor_position().ok()?;
    for (name, w) in window.webview_windows() {
        if name == window.label()
            || !(name == "main" || name.starts_with("sheet-"))
            || w.is_minimized().unwrap_or(true)
            || !w.is_visible().unwrap_or(false)
        {
            continue;
        }
        let origin = w.inner_position().ok()?;
        let size = w.inner_size().ok()?;
        let z = w.scale_factor().ok()?;
        let (x, y) = (p.x - origin.x as f64, p.y - origin.y as f64);
        if x >= 0. && x < size.width as f64 && y >= 0. && y < size.height as f64 {
            #[cfg(windows)]
            {
                use windows_sys::Win32::{
                    Foundation::POINT,
                    UI::WindowsAndMessaging::{GetAncestor, WindowFromPoint, GA_ROOT},
                };
                let top = unsafe {
                    GetAncestor(
                        WindowFromPoint(POINT {
                            x: p.x as i32,
                            y: p.y as i32,
                        }),
                        GA_ROOT,
                    )
                };
                if top != w.hwnd().ok()?.0 as _ {
                    continue;
                }
            }
            return Some((name, x / z, y / z));
        }
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn tabs_default_on_and_remember_explicit_opt_out() {
        let dir = tempfile::tempdir().unwrap();
        assert!(tabs_enabled(dir.path()));
        atomic(dir.path(), "tabs.enabled", b"0").unwrap();
        assert!(!tabs_enabled(dir.path()));
        atomic(dir.path(), "tabs.enabled", b"1").unwrap();
        assert!(tabs_enabled(dir.path()));
    }
    #[test]
    fn one_owner_per_profile() {
        let dir = tempfile::tempdir().unwrap();
        let owner = acquire(dir.path()).unwrap().unwrap();
        assert!(acquire(dir.path()).unwrap().is_none());
        drop(owner);
        assert!(acquire(dir.path()).unwrap().is_some());
    }
}
