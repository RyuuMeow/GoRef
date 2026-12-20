//! Windows release checks. Only an app-owned release path and a verified artifact
//! can reach the installer or the portable executable swap.
use crate::{err, Result};
use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine};
use reqwest::blocking::Client;
use ring::signature;
use semver::Version;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::{
    fs,
    io::{Read, Write},
    path::{Path, PathBuf},
    process::Command,
    sync::{Mutex, OnceLock},
    time::Duration,
};
use tauri::{Manager, WebviewUrl, WebviewWindow, WebviewWindowBuilder};
use winreg::{
    enums::{HKEY_CURRENT_USER, KEY_READ, KEY_WOW64_64KEY, KEY_WRITE},
    RegKey,
};

// Each project runs in its own process. Never let an installer close a sibling
// whose unsaved changes have not passed through this window's save prompt.
#[derive(Clone)]
pub struct Sessions(std::sync::Arc<Mutex<Option<fs::File>>>);
impl Sessions {
    pub fn new(window: &WebviewWindow) -> Self {
        let file = crate::recent::profile_dir(window)
            .ok()
            .and_then(|dir| Self::register(&dir).ok());
        Self(std::sync::Arc::new(Mutex::new(file)))
    }
    fn register(dir: &Path) -> std::io::Result<fs::File> {
        fs::create_dir_all(dir)?;
        let file = fs::OpenOptions::new()
            .read(true)
            .write(true)
            .create(true)
            .truncate(false)
            .open(dir.join("windows.lock"))?;
        file.lock_shared()?;
        Ok(file)
    }
    pub(crate) fn alone(&self) -> Result<()> {
        let guard = self.0.lock().map_err(err)?;
        let file = guard.as_ref().ok_or("other-windows")?;
        file.unlock().map_err(err)?;
        let exclusive = file.try_lock().is_ok();
        if exclusive {
            file.unlock().map_err(err)?;
        }
        file.lock_shared().map_err(err)?;
        if exclusive {
            Ok(())
        } else {
            Err("other-windows".into())
        }
    }
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Config {
    repository: String,
    update_public_key: String,
}
fn config() -> &'static Config {
    static VALUE: OnceLock<Config> = OnceLock::new();
    VALUE.get_or_init(|| {
        serde_json::from_str::<serde_json::Value>(include_str!("../../package.json"))
            .and_then(|value| serde_json::from_value(value["goref"].clone()))
            .expect("release configuration")
    })
}
fn current() -> Result<PathBuf> {
    std::env::current_exe().map_err(err)
}
fn registered(key: &str, value: &str) -> Option<String> {
    RegKey::predef(HKEY_CURRENT_USER)
        .open_subkey_with_flags(key, KEY_READ | KEY_WOW64_64KEY)
        .ok()?
        .get_value(value)
        .ok()
}
#[tauri::command]
pub fn installed_build() -> bool {
    let Some(root) = registered(
        r"Software\Microsoft\Windows\CurrentVersion\Uninstall\GoRef",
        "InstallLocation",
    ) else {
        return false;
    };
    current().is_ok_and(|exe| {
        exe.to_string_lossy().eq_ignore_ascii_case(
            &Path::new(root.trim_matches('"'))
                .join("goref.exe")
                .to_string_lossy(),
        )
    })
}
#[tauri::command]
pub fn launch_on_login(window: WebviewWindow, enable: Option<bool>) -> Result<bool> {
    if window.label() != "settings" {
        return Err("settings".into());
    }
    let cmd = format!("\"{}\"", current()?.display());
    let access = KEY_READ | if enable.is_some() { KEY_WRITE } else { 0 };
    let root = RegKey::predef(HKEY_CURRENT_USER);
    let path = r"Software\Microsoft\Windows\CurrentVersion\Run";
    let key = match root.open_subkey_with_flags(path, access | KEY_WOW64_64KEY) {
        Ok(key) => key,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound && enable == Some(true) => {
            root.create_subkey_with_flags(path, access | KEY_WOW64_64KEY)
                .map_err(err)?
                .0
        }
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(false),
        Err(e) => return Err(err(e)),
    };
    let active = key
        .get_value::<String, _>("GoRef")
        .is_ok_and(|v| v.eq_ignore_ascii_case(&cmd));
    if let Some(set) = enable {
        if set {
            key.set_value("GoRef", &cmd).map_err(err)?;
        } else if active {
            key.delete_value("GoRef").map_err(err)?;
        }
        return Ok(set);
    }
    Ok(active)
}

#[derive(Deserialize)]
struct Asset {
    name: String,
}
#[derive(Deserialize)]
struct Release {
    tag_name: String,
    draft: bool,
    prerelease: bool,
    assets: Vec<Asset>,
}
#[derive(Clone, Serialize, Debug, PartialEq)]
pub struct Offer {
    version: String,
    installed: bool,
}
#[derive(Default)]
pub struct Updates(Mutex<Option<Offer>>);
impl Offer {
    fn filename(&self) -> String {
        format!(
            "GoRef_{}_x64-{}.exe",
            self.version,
            if self.installed { "setup" } else { "portable" }
        )
    }
}
fn client() -> Result<Client> {
    Client::builder()
        .user_agent("GoRef-Windows")
        .https_only(true)
        .connect_timeout(Duration::from_secs(8))
        .timeout(Duration::from_secs(180))
        .build()
        .map_err(err)
}
fn resolve(release: Release, current: &Version, installed: bool) -> Result<Option<Offer>> {
    if release.draft || release.prerelease {
        return Ok(None);
    }
    let version = Version::parse(release.tag_name.strip_prefix('v').ok_or("unavailable")?)
        .map_err(|_| "unavailable")?;
    if !version.pre.is_empty() || !version.build.is_empty() || version <= *current {
        return Ok(None);
    }
    let offer = Offer {
        version: version.to_string(),
        installed,
    };
    let file = offer.filename();
    for name in [&file, &format!("{file}.sig")] {
        if !release.assets.iter().any(|a| &a.name == name) {
            return Err("unavailable".into());
        }
    }
    Ok(Some(offer))
}
fn latest(current: Version) -> Result<Option<Offer>> {
    let url = format!(
        "https://api.github.com/repos/{}/releases/latest",
        config().repository
    );
    let res = client()?
        .get(url)
        .timeout(Duration::from_secs(15))
        .send()
        .map_err(err)?;
    if res.status() == reqwest::StatusCode::NOT_FOUND {
        return Err("unpublished".into());
    }
    let res = res.error_for_status().map_err(err)?;
    let release = serde_json::from_reader(res.take(1024 * 1024)).map_err(err)?;
    resolve(release, &current, installed_build())
}
#[tauri::command]
pub async fn check_update(window: WebviewWindow, skip: Option<String>) -> Result<String> {
    if !matches!(window.label(), "settings" | "main") {
        return Err("window".into());
    }
    let version = window.package_info().version.clone();
    let Some(offer) = tauri::async_runtime::spawn_blocking(move || latest(version))
        .await
        .map_err(err)??
    else {
        return Ok("current".into());
    };
    if skip.as_ref() == Some(&offer.version) {
        return Ok("skipped".into());
    }
    let app = window.app_handle();
    app.state::<Sessions>().alone()?;
    if let Some(existing) = app.get_webview_window("update") {
        let _ = existing.set_focus();
        return Ok("offered".into());
    }
    *app.state::<Updates>().0.lock().map_err(err)? = Some(offer);
    let main = app.get_webview_window("main").ok_or("main")?;
    let dialog = WebviewWindowBuilder::new(app, "update", WebviewUrl::App("index.html".into()))
        .title("GoRef")
        .inner_size(404., 206.)
        .decorations(false)
        .resizable(false)
        .minimizable(false)
        .maximizable(false)
        .skip_taskbar(true)
        .owner(&main)
        .map_err(err)?
        .center()
        .build()
        .map_err(err)?;
    let _ = dialog.set_focus();
    Ok("offered".into())
}
#[tauri::command]
pub fn pending_update(window: WebviewWindow, state: tauri::State<'_, Updates>) -> Option<Offer> {
    if window.label() != "update" {
        return None;
    }
    state.0.lock().ok()?.clone()
}

fn verify(key: &[u8], file: &str, hash: &[u8], sig: &[u8]) -> Result<()> {
    let mut signed = format!("GoRef v1\n{file}\n").into_bytes();
    signed.extend_from_slice(hash);
    signature::UnparsedPublicKey::new(&signature::ED25519, key)
        .verify(&signed, sig)
        .map_err(|_| "signature".to_string())
}
fn fetch(offer: &Offer, out: &mut fs::File, mut progress: impl FnMut(u8)) -> Result<()> {
    const LIMIT: u64 = 256 * 1024 * 1024;
    let client = client()?;
    let filename = offer.filename();
    let url = format!(
        "https://github.com/{}/releases/download/v{}/{}",
        config().repository,
        offer.version,
        filename
    );
    let mut sig = Vec::new();
    client
        .get(format!("{url}.sig"))
        .send()
        .and_then(|r| r.error_for_status())
        .map_err(err)?
        .take(65)
        .read_to_end(&mut sig)
        .map_err(err)?;
    if sig.len() != 64 {
        return Err("signature".into());
    }
    let mut res = client
        .get(url)
        .send()
        .and_then(|r| r.error_for_status())
        .map_err(err)?;
    let total = res.content_length().unwrap_or(0);
    if total > LIMIT {
        return Err("size".into());
    }
    let mut received = 0;
    let mut buf = [0u8; 65536];
    let mut digest = Sha256::new();
    let mut previous = 0;
    progress(0);
    loop {
        let count = res.read(&mut buf).map_err(err)?;
        if count == 0 {
            break;
        }
        received += count as u64;
        if received > LIMIT {
            return Err("size".into());
        }
        digest.update(&buf[..count]);
        out.write_all(&buf[..count]).map_err(err)?;
        if total > 0 {
            let pct = ((received * 99 / total).min(99)) as u8;
            if pct > previous {
                previous = pct;
                progress(pct);
            }
        }
    }
    let key = URL_SAFE_NO_PAD
        .decode(&config().update_public_key)
        .map_err(err)?;
    verify(&key, &filename, &digest.finalize(), &sig)?;
    out.sync_all().map_err(err)?;
    progress(100);
    Ok(())
}

fn swap_portable(
    old: &Path,
    stage: tempfile::TempPath,
    launch: impl FnOnce(&Path) -> std::io::Result<()>,
) -> Result<()> {
    let backup = old.with_file_name(format!(".GoRef-{}.previous", uuid::Uuid::new_v4()));
    fs::rename(old, &backup).map_err(err)?;
    if let Err(e) = stage.persist_noclobber(old) {
        fs::rename(backup, old).map_err(err)?;
        return Err(err(e));
    }
    if let Err(e) = launch(old) {
        fs::rename(backup, old).map_err(err)?;
        return Err(err(e));
    }
    // Only the exact previous executable created by this operation can be removed.
    let _ = fs::remove_file(backup);
    Ok(())
}
fn apply(
    offer: Offer,
    cache: PathBuf,
    sessions: Sessions,
    progress: tauri::ipc::Channel<u8>,
) -> Result<()> {
    let exe = current()?;
    let dir = if offer.installed {
        fs::create_dir_all(&cache).map_err(err)?;
        cache
    } else {
        exe.parent().ok_or("folder")?.to_owned()
    };
    let mut file = tempfile::Builder::new()
        .prefix("GoRef-update-")
        .suffix(".exe")
        .tempfile_in(&dir)
        .map_err(err)?;
    fetch(&offer, file.as_file_mut(), |pct| {
        let _ = progress.send(pct);
    })?;
    let stage = file.into_temp_path();
    sessions.alone()?;
    if offer.installed {
        let mut command = Command::new(&stage);
        command.args(["/P", "/UPDATE", "/R"]);
        if registered(r"Software\Classes\.goref", "").as_deref() != Some("GoRef.Project") {
            command.arg("/NOASSOC");
        }
        command.spawn().map_err(err)?;
    } else {
        swap_portable(&exe, stage, |path| Command::new(path).spawn().map(|_| ()))?;
    }
    Ok(())
}
#[tauri::command]
pub async fn install_update(
    window: WebviewWindow,
    version: String,
    progress: tauri::ipc::Channel<u8>,
) -> Result<()> {
    if window.label() != "main" {
        return Err("main".into());
    }
    let app = window.app_handle();
    let offer = app
        .state::<Updates>()
        .0
        .lock()
        .map_err(err)?
        .take()
        .filter(|o| o.version == version)
        .ok_or("version")?;
    let sessions = app.state::<Sessions>().inner().clone();
    sessions.alone()?;
    let cache = app.path().app_cache_dir().map_err(err)?.join("Updates");
    if let Some(w) = app.get_webview_window("settings") {
        let _ = w.close();
    }
    tauri::async_runtime::spawn_blocking(move || apply(offer, cache, sessions, progress))
        .await
        .map_err(err)??;
    app.exit(0);
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn checks_stable_version_and_distribution() {
        let current = Version::new(1, 7, 0);
        let offer = Offer {
            version: "1.10.0".into(),
            installed: false,
        };
        let release = |tag: &str| Release {
            tag_name: tag.into(),
            draft: false,
            prerelease: false,
            assets: vec![
                Asset {
                    name: offer.filename(),
                },
                Asset {
                    name: format!("{}.sig", offer.filename()),
                },
            ],
        };
        assert_eq!(
            resolve(release("v1.10.0"), &current, false).unwrap(),
            Some(offer.clone())
        );
        assert!(resolve(release("v1.10.0"), &current, true).is_err());
        for tag in ["v1.6.9", "v1.7.0", "v2.0.0-beta.1"] {
            assert!(resolve(release(tag), &current, false).unwrap().is_none());
        }
        assert_eq!(config().repository, "RyuuMeow/GoRef");
    }
    #[test]
    fn shared_sessions_defer_updates() {
        let tmp = tempfile::tempdir().unwrap();
        let app = Sessions(std::sync::Arc::new(Mutex::new(Some(
            Sessions::register(tmp.path()).unwrap(),
        ))));
        app.alone().unwrap();
        let other = Sessions::register(tmp.path()).unwrap();
        assert_eq!(app.alone().unwrap_err(), "other-windows");
        drop(other);
        app.alone().unwrap();
    }
    #[test]
    fn portable_rollback() {
        let dir = tempfile::tempdir().unwrap();
        let old = dir.path().join("custom.exe");
        fs::write(&old, b"old").unwrap();
        for ok in [false, true] {
            let mut file = tempfile::NamedTempFile::new_in(dir.path()).unwrap();
            file.write_all(b"new").unwrap();
            let result = swap_portable(&old, file.into_temp_path(), |path| {
                assert_eq!(fs::read(path).unwrap(), b"new");
                if ok {
                    Ok(())
                } else {
                    Err(std::io::ErrorKind::PermissionDenied.into())
                }
            });
            assert_eq!(result.is_ok(), ok);
            assert_eq!(fs::read(&old).unwrap(), if ok { b"new" } else { b"old" });
        }
    }
    #[test]
    fn signed_release_fixture() {
        let Some(path) = std::env::var_os("GOREF_RELEASE_FIXTURE") else {
            return;
        };
        let path = PathBuf::from(path);
        let file = path.file_name().unwrap().to_str().unwrap();
        let digest = Sha256::digest(fs::read(&path).unwrap());
        let sig = fs::read(path.with_extension("exe.sig")).unwrap();
        let key = URL_SAFE_NO_PAD.decode(&config().update_public_key).unwrap();
        verify(&key, file, &digest, &sig).unwrap();
        assert!(verify(&key, "other.exe", &digest, &sig).is_err());
    }
}
