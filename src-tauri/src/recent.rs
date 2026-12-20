use crate::{err, Library, Result};
use std::{
    fs,
    io::Write,
    path::{Path, PathBuf},
};
use tauri::{Manager, State, WebviewWindow};

const LIMIT: usize = 10;

pub(crate) fn profile_dir(window: &WebviewWindow) -> Result<PathBuf> {
    // Use the same profile as preferences, also for isolated desktop test runs.
    let dir = match std::env::var_os("WEBVIEW2_USER_DATA_FOLDER").filter(|v| !v.is_empty()) {
        Some(dir) => PathBuf::from(dir),
        None => window.path().app_local_data_dir().map_err(err)?,
    };
    Ok(dir)
}
fn history_path(window: &WebviewWindow) -> Result<PathBuf> {
    Ok(profile_dir(window)?.join("recent-projects.json"))
}

fn load(path: &Path) -> Vec<PathBuf> {
    let mut projects: Vec<PathBuf> = fs::read(path)
        .ok()
        .and_then(|data| serde_json::from_slice(&data).ok())
        .unwrap_or_default();
    projects.retain(|p| {
        p.is_absolute()
            && p.extension()
                .is_some_and(|ext| ext.eq_ignore_ascii_case("goref"))
    });
    projects.truncate(LIMIT);
    projects
}

fn update(path: &Path, doc: Option<PathBuf>, clear: bool) -> Result<Vec<PathBuf>> {
    // Protect the read/modify/write sequence across independent project windows.
    let _writer = if clear || doc.is_some() {
        let parent = path
            .parent()
            .ok_or(crate::i18n::tr("Settings directory not found"))?;
        fs::create_dir_all(parent).map_err(err)?;
        let file = fs::OpenOptions::new()
            .write(true)
            .create(true)
            .truncate(false)
            .open(parent.join("recent.lock"))
            .map_err(err)?;
        file.lock().map_err(err)?;
        Some(file)
    } else {
        None
    };
    let mut entries = load(path);
    if clear {
        entries.clear()
    } else if let Some(p) = doc {
        let name = p.to_string_lossy().to_lowercase();
        entries.retain(|entry| entry.to_string_lossy().to_lowercase() != name);
        entries.insert(0, p);
        entries.truncate(LIMIT);
    } else {
        return Ok(entries);
    }
    let dir = path
        .parent()
        .ok_or(crate::i18n::tr("Settings directory not found"))?;
    fs::create_dir_all(dir).map_err(err)?;
    let mut out = tempfile::NamedTempFile::new_in(dir).map_err(err)?;
    out.write_all(&serde_json::to_vec(&entries).map_err(err)?)
        .map_err(err)?;
    out.persist(path).map_err(err)?;
    Ok(entries)
}

#[tauri::command]
pub fn recent_projects(
    lib: State<'_, Library>,
    window: WebviewWindow,
    doc: Option<String>,
    clear: Option<bool>,
) -> Result<Vec<PathBuf>> {
    let _guard = lib.recent.lock().unwrap();
    // Accept only handles from a successful native open/save, never a path supplied by JS.
    let file = match doc {
        Some(id) => Some(
            lib.docs
                .lock()
                .unwrap()
                .get(&id)
                .cloned()
                .ok_or(crate::i18n::tr("Project closed"))?,
        ),
        None => None,
    };
    update(&history_path(&window)?, file, clear.unwrap_or(false))
}

pub fn authorize(window: &WebviewWindow, path: &Path) -> Result<()> {
    if !load(&history_path(window)?).iter().any(|p| p == path) {
        return Err(crate::i18n::tr("This project is no longer in the recent list").into());
    }
    if !path.is_file() {
        return Err(
            crate::i18n::tr("Project not found. Select it again using Open Project.").into(),
        );
    }
    Ok(())
}

#[test]
fn remembers_unique_projects_newest_first_and_clears_only_history() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("recent.json");
    let project = |i: usize| dir.path().join(format!("草稿 {i}.goref"));
    fs::write(project(7), b"project").unwrap();
    for i in 0..13 {
        update(&path, Some(project(i)), false).unwrap();
    }
    assert_eq!(load(&path), (3..13).rev().map(project).collect::<Vec<_>>());
    update(&path, Some(project(7)), false).unwrap();
    let list = load(&path);
    assert_eq!(list[0], project(7));
    assert_eq!(list.len(), 10);
    assert_eq!(list.iter().filter(|p| **p == project(7)).count(), 1);
    update(&path, None, true).unwrap();
    assert!(load(&path).is_empty());
    assert_eq!(fs::read(project(7)).unwrap(), b"project");
}
