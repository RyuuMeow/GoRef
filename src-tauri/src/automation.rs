// One local session per desktop process. No HTTP, no fixed port and no
// command-line credentials. Discovery is scoped to the user's WebView profile.
use crate::{err, id, tabs::profile, Library, Result};
use base64::{engine::general_purpose::STANDARD, Engine};
use serde_json::{json, Value};
use std::{
    fs,
    io::{Read, Write},
    net::{Ipv4Addr, TcpListener, TcpStream},
    path::PathBuf,
    sync::{
        atomic::{AtomicBool, Ordering},
        mpsc, Arc, Mutex,
    },
    time::Duration,
};
use tauri::{ipc::Channel, AppHandle, Manager, State, WebviewWindow};

#[derive(Default)]
pub struct Automation(Mutex<Runtime>);
#[derive(Default)]
struct Runtime {
    channel: Option<Channel<Value>>,
    session: Option<Session>,
}
struct Session {
    file: PathBuf,
    port: u16,
    work: Work,
    stopped: Arc<AtomicBool>,
}
type Work = Arc<Mutex<Option<(String, mpsc::Sender<Value>)>>>;
impl Drop for Session {
    fn drop(&mut self) {
        self.stopped.store(true, Ordering::Release);
        let _ = fs::remove_file(&self.file);
        self.work.lock().unwrap().take();
        // Wake accept() after revoking the channel.
        let _ = TcpStream::connect((Ipv4Addr::LOCALHOST, self.port));
    }
}
fn permission() -> String {
    match fs::read_to_string(profile().join("cli.access")) {
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => "read".into(),
        Ok(v) if v == "read" || v == "edit" => v,
        _ => "off".into(),
    }
}
fn atomic(path: &std::path::Path, data: &str) -> Result<()> {
    let dir = path.parent().unwrap();
    fs::create_dir_all(dir).map_err(err)?;
    let mut file = tempfile::NamedTempFile::new_in(dir).map_err(err)?;
    file.write_all(data.as_bytes()).map_err(err)?;
    file.persist(path).map_err(err)?;
    Ok(())
}

fn files(cmd: &str, arg: &Value) -> Result<Vec<PathBuf>> {
    let paths = match cmd {
        "open" => vec![arg["path"].clone()],
        "import" if arg.get("paths").is_some() => {
            arg["paths"].as_array().ok_or("Expected paths")?.clone()
        }
        _ => vec![],
    };
    if paths.len() > 64 {
        return Err("Import at most 64 files".into());
    }
    paths
        .iter()
        .map(|p| {
            let path = p.as_str().ok_or("Expected a local file path")?;
            let file = PathBuf::from(path);
            let ext = file
                .extension()
                .and_then(|x| x.to_str())
                .unwrap_or("")
                .to_ascii_lowercase();
            if !file.is_absolute()
                || !path.as_bytes()[0].is_ascii_alphabetic()
                || !path[1..].starts_with(':')
                || path[2..].contains(':')
                || path.contains('\0')
                || !(if cmd == "open" {
                    ext == "goref"
                } else {
                    crate::project::EXT.contains(&ext.as_str())
                })
                || !file.is_file()
            {
                return Err("Expected an absolute local path to a supported file".into());
            }
            Ok(file)
        })
        .collect()
}

fn dispatch(
    app: &AppHandle,
    channel: &Channel<Value>,
    work: &Work,
    mode: &str,
    request: &str,
) -> Result<Vec<u8>> {
    // Other instances sharing this profile may have revoked access.
    if permission() != mode {
        return Err("Access changed. Reconnect to GoRef.".into());
    }
    let (cmd, input) = request.split_once('\n').ok_or("Invalid request")?;
    let watch = cmd == "changes-watch";
    let (cmd, separate) = match cmd {
        "changes-watch" => ("changes", false),
        "frames-dir" => ("frames", true),
        "pages-dir" => ("pages", true),
        _ => (cmd, false),
    };
    match cmd {
        "tabs" | "context" | "changes" | "read" | "snapshot" | "frames" | "pages" | "model"
        | "image" | "markdown" => (),
        "new" | "open" | "focus" | "select" | "apply" | "import" | "undo" | "redo" | "save"
            if mode == "edit" =>
        {
            ()
        }
        _ => return Err("Unknown command or read-only access".into()),
    }
    let arg: Value = serde_json::from_str(input).map_err(err)?;
    if !arg.is_object() {
        return Err("Expected a JSON object".into());
    }
    let paths = files(cmd, &arg)?;
    let lib = app.state::<Library>();
    let (send, receive) = mpsc::channel();
    let key = id();
    {
        let runtime = app.state::<Automation>();
        let lock = runtime.0.lock().unwrap();
        if !lock
            .session
            .as_ref()
            .is_some_and(|s| Arc::ptr_eq(work, &s.work))
        {
            return Err("Session closed".into());
        }
        *work.lock().unwrap() = Some((key.clone(), send));
    }
    let grants: Vec<_> = {
        let mut drops = lib.drops.lock().unwrap();
        paths
            .into_iter()
            .filter(|p| drops.insert(p.clone()))
            .collect()
    };
    let response = channel
        .send(json!({"id": key, "cmd": cmd, "separate": separate, "watch": watch, "arg": arg, "access":mode, "pid":std::process::id()}))
        .map_err(err)
        .and_then(|_| {
            receive.recv_timeout(Duration::from_secs(90)).map_err(|_| {
                "Request interrupted. Inspect the project before retrying.".to_string()
            })
        });
    work.lock().unwrap().take();
    let mut drops = lib.drops.lock().unwrap();
    for path in grants {
        drops.remove(&path);
    }
    drop(drops);
    let response = response?;
    if permission() != mode {
        return Err("Access changed. Reconnect to GoRef.".into());
    }
    if let Some(e) = response["error"].as_str() {
        return Err(e.to_string());
    }
    let data = if watch {
        // Keep JSON parsing in the editor. The standalone watcher only needs
        // the next cursor, followed by one unmodified JSON line for stdout.
        let mut bytes = response["cursor"]
            .as_str()
            .ok_or("Missing cursor")?
            .as_bytes()
            .to_vec();
        bytes.push(b'\n');
        serde_json::to_writer(&mut bytes, &response).map_err(err)?;
        bytes
    } else if separate {
        // Only the client knows the output directory. Send a length-prefixed
        // JSON index followed by the PNGs, without any filesystem names.
        let index = serde_json::to_vec(&response["values"]).map_err(err)?;
        let mut bytes = b"GRIM".to_vec();
        bytes.extend_from_slice(&(index.len() as u32).to_le_bytes());
        bytes.extend(index);
        for file in response["files"].as_array().ok_or("Missing images")? {
            let png = STANDARD
                .decode(file.as_str().ok_or("Missing PNG")?)
                .map_err(err)?;
            bytes.extend_from_slice(&(png.len() as u32).to_le_bytes());
            bytes.extend(png);
            if bytes.len() > 32 * 1024 * 1024 {
                return Err("Images exceed 32 MiB. Reduce edge or request fewer images.".into());
            }
        }
        bytes
    } else if matches!(cmd, "snapshot" | "frames" | "pages" | "model" | "image") {
        STANDARD
            .decode(response["png"].as_str().ok_or("Missing snapshot")?)
            .map_err(err)?
    } else {
        serde_json::to_vec(&response).map_err(err)?
    };
    if data.len() > 32 * 1024 * 1024 {
        return Err("Response too large. Narrow the selection.".into());
    }
    Ok(data)
}

impl Runtime {
    fn restart(&mut self, app: AppHandle, mode: &str) -> Result<()> {
        self.session.take();
        let Some(channel) = self.channel.clone() else {
            return Ok(());
        };
        channel.send(json!({"tracking": false})).map_err(err)?;
        if mode == "off" {
            return Ok(());
        }
        let listener = TcpListener::bind((Ipv4Addr::LOCALHOST, 0)).map_err(err)?;
        let port = listener.local_addr().map_err(err)?.port();
        let file = profile()
            .join("cli")
            .join(format!("{}.session", std::process::id()));
        let (greeting, secret) = (id(), id());
        atomic(&file, &format!("{port} {greeting}{secret}"))?;
        let work = Work::default();
        let stopped = Arc::new(AtomicBool::new(false));
        self.session = Some(Session {
            stopped: stopped.clone(),
            file,
            port,
            work: work.clone(),
        });
        if let Err(e) = channel.send(json!({"tracking": true})) {
            self.session.take();
            return Err(err(e));
        }
        let mode = mode.to_owned();
        std::thread::spawn(move || {
            for stream in listener.incoming() {
                if stopped.load(Ordering::Acquire) {
                    break;
                }
                let Ok(mut s) = stream else { break };
                if s.set_read_timeout(Some(Duration::from_secs(4))).is_err()
                    || s.set_write_timeout(Some(Duration::from_secs(8))).is_err()
                    || s.write_all(greeting.as_bytes()).is_err()
                {
                    continue;
                }
                let mut auth = [0u8; 36];
                if s.read_exact(&mut auth).is_err() || auth != secret.as_bytes() {
                    continue;
                }
                let mut request = String::new();
                let result = (&mut s)
                    .take(4_194_369)
                    .read_to_string(&mut request)
                    .map_err(err)
                    .and_then(|size| {
                        if size > 4_194_368 {
                            return Err("Request too large".into());
                        }
                        dispatch(&app, &channel, &work, &mode, &request)
                    });
                let bytes = result.unwrap_or_else(|e| json!({"error":e}).to_string().into_bytes());
                let _ = s.write_all(&bytes);
            }
        });
        Ok(())
    }
}

#[tauri::command]
pub fn cli_connect(
    window: WebviewWindow,
    state: State<Automation>,
    channel: Channel<Value>,
) -> Result<()> {
    if window.label() != "main" {
        return Err("Main window only".into());
    }
    let mut runtime = state.0.lock().unwrap();
    runtime.channel = Some(channel);
    runtime.restart(window.app_handle().clone(), &permission())
}
#[tauri::command]
pub fn cli_access(
    window: WebviewWindow,
    state: State<Automation>,
    mode: Option<String>,
) -> Result<String> {
    if window.label() != "settings" {
        return Err("Settings only".into());
    }
    if let Some(mode) = mode {
        if !matches!(mode.as_str(), "off" | "read" | "edit") {
            return Err("Unknown permission".into());
        }
        let mut runtime = state.0.lock().unwrap();
        atomic(&profile().join("cli.access"), "off")?;
        runtime.restart(window.app_handle().clone(), &mode)?;
        if let Err(e) = atomic(&profile().join("cli.access"), &mode) {
            runtime.restart(window.app_handle().clone(), "off")?;
            return Err(e);
        }
    }
    Ok(permission())
}
#[tauri::command]
pub fn cli_pending(window: WebviewWindow, state: State<Automation>, id: String) -> bool {
    window.label() == "main"
        && permission() == "edit"
        && state
            .0
            .lock()
            .unwrap()
            .session
            .as_ref()
            .is_some_and(|session| {
                session
                    .work
                    .lock()
                    .unwrap()
                    .as_ref()
                    .is_some_and(|pending| pending.0 == id)
            })
}

#[tauri::command]
pub fn cli_reply(
    window: WebviewWindow,
    state: State<Automation>,
    id: String,
    response: Value,
) -> Result<()> {
    if window.label() != "main" {
        return Err("Main window only".into());
    }
    let runtime = state.0.lock().unwrap();
    let mut pending = runtime
        .session
        .as_ref()
        .ok_or("Session closed")?
        .work
        .lock()
        .unwrap();
    if pending.as_ref().is_some_and(|p| p.0 == id) {
        let _ = pending.take().unwrap().1.send(response);
    }
    Ok(())
}
pub fn close(window: &tauri::Window) {
    if window.label() == "main" {
        let state = window.state::<Automation>();
        let mut runtime = state.0.lock().unwrap();
        runtime.channel.take();
        runtime.session.take();
    }
}
