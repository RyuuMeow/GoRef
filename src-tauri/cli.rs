// Standalone console companion. No WebView or Node runtime is required.
use std::{
    env, fs,
    io::{self, Read, Write},
    net::{Ipv4Addr, Shutdown, SocketAddr, TcpStream},
    path::{Path, PathBuf},
    process::ExitCode,
    time::Duration,
};

const HELP: &str = "GoRef CLI — control an open GoRef desktop workspace
  goref-cli tabs
  goref-cli context
  goref-cli changes [--watch] [--instance PID]
  goref-cli <command> [--input request.json | - | JSON] [--instance PID]
  goref-cli <snapshot|frames|pages|image|model> --out preview.png [--input request.json]
  goref-cli <frames|pages> --out-dir new-folder --input request.json
  goref-cli skill

Read: tabs, context, changes, read, snapshot, frames, pages, image, model, markdown
Edit: new, open, focus, select, apply, import, undo, redo, save
Read-only by default. Change access in GoRef Settings > AI & CLI. Use --input - for UTF-8 stdin.
Use goref-cli skill for request examples. PNG output never replaces an existing file.";

fn connect(data: &str) -> Option<TcpStream> {
    let (port, secret) = data.split_once(' ')?;
    let addr = SocketAddr::from((Ipv4Addr::LOCALHOST, port.parse().ok()?));
    let mut s = TcpStream::connect_timeout(&addr, Duration::from_millis(500)).ok()?;
    s.set_read_timeout(Some(Duration::from_secs(2))).ok()?;
    s.set_write_timeout(Some(Duration::from_secs(5))).ok()?;
    // Check the server's half of the session secret before sending any user data.
    if secret.len() != 72 || !secret.is_ascii() {
        return None;
    }
    let mut hello = [0; 36];
    s.read_exact(&mut hello).ok()?;
    if hello != secret.as_bytes()[..36] {
        return None;
    }
    s.write_all(&secret.as_bytes()[36..]).ok()?;
    Some(s)
}

fn input(src: impl Read) -> io::Result<String> {
    let mut text = String::new();
    src.take(4_194_305).read_to_string(&mut text)?;
    if text.len() > 4_194_304 {
        return Err(io::Error::other("Request exceeds 4 MiB"));
    }
    Ok(text)
}

fn write_new(path: &Path, data: &[u8]) -> io::Result<()> {
    fs::OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(path)?
        .write_all(data)
}

fn write_sequence(dir: &Path, mut data: &[u8]) -> io::Result<usize> {
    let invalid = || io::Error::new(io::ErrorKind::InvalidData, "Incomplete image sequence");
    let mut parts = vec![];
    while !data.is_empty() {
        let mut size = [0; 4];
        data.read_exact(&mut size)?;
        let n = u32::from_le_bytes(size) as usize;
        let part = data.get(..n).ok_or_else(invalid)?;
        if !parts.is_empty() && !part.starts_with(b"\x89PNG\r\n\x1a\n") {
            return Err(invalid());
        }
        parts.push(part);
        data = &data[n..];
    }
    if !(2..=37).contains(&parts.len()) {
        return Err(invalid());
    }
    fs::create_dir(dir)?;
    write_new(&dir.join("index.json"), parts[0])?;
    for (i, file) in parts.iter().enumerate().skip(1) {
        write_new(&dir.join(format!("{i:03}.png")), file)?;
    }
    Ok(parts.len() - 1)
}

fn query(mut s: TcpStream, cmd: &str, json: &str) -> io::Result<Vec<u8>> {
    s.set_read_timeout(Some(Duration::from_secs(100)))?;
    write!(s, "{cmd}\n{json}")?;
    s.shutdown(Shutdown::Write)?;
    let mut data = vec![];
    s.take(32 * 1024 * 1024 + 1).read_to_end(&mut data)?;
    if data.is_empty() || data.len() > 32 * 1024 * 1024 {
        return Err(io::Error::other(
            "Incomplete response. Check GoRef before retrying.",
        ));
    }
    Ok(data)
}

// One request at a time so a watcher never holds the editor's single
// dispatch slot while waiting. Pin the original authenticated session.
fn watch(mut stream: TcpStream, session: &str) -> Result<ExitCode, Box<dyn std::error::Error>> {
    let mut cursor = String::new();
    let mut request = "{}".to_owned();
    loop {
        let data = query(stream, "changes-watch", &request)?;
        let response = std::str::from_utf8(&data)?;
        let Some((next, line)) = response.split_once('\n') else {
            println!("{response}");
            return Ok(ExitCode::from(1));
        };
        if next.len() != 36 || !next.bytes().all(|c| c.is_ascii_hexdigit() || c == b'-') {
            return Err("Invalid activity cursor".into());
        }
        if cursor != next {
            let mut out = io::stdout().lock();
            writeln!(out, "{line}")?;
            out.flush()?;
            cursor = next.to_owned();
            request = format!(r#"{{"since":"{cursor}"}}"#);
        }
        std::thread::sleep(Duration::from_millis(400));
        stream = connect(session).ok_or("GoRef session closed. Reconnect to follow changes.")?;
    }
}

fn run() -> Result<ExitCode, Box<dyn std::error::Error>> {
    let mut args = env::args().skip(1);
    let cmd = args.next().unwrap_or_default();
    match cmd.as_str() {
        "" | "-h" | "--help" | "help" => {
            println!("{HELP}");
            return Ok(ExitCode::SUCCESS);
        }
        "skill" => {
            print!("{}", include_str!("../skills/goref/SKILL.md"));
            return Ok(ExitCode::SUCCESS);
        }
        _ => {}
    }
    let mut pid = None;
    let visual = matches!(
        cmd.as_str(),
        "snapshot" | "frames" | "pages" | "image" | "model"
    );
    let mut separate = false;
    let mut watching = false;
    let mut out = None;
    let mut body = None;
    while let Some(arg) = args.next() {
        match arg.as_str() {
            "--watch" if cmd == "changes" => watching = true,
            "--instance" => pid = Some(args.next().ok_or("Expected PID")?.parse::<u32>()?),
            "--out" if visual && out.is_none() => {
                out = Some(args.next().ok_or("Expected output path")?)
            }
            "--out-dir" if matches!(cmd.as_str(), "frames" | "pages") && out.is_none() => {
                separate = true;
                out = Some(args.next().ok_or("Expected output directory")?);
            }
            "--input" => {
                let path = args.next().ok_or("Expected file or -")?;
                body = Some(if path == "-" {
                    input(io::stdin())?
                } else {
                    input(fs::File::open(path)?)?
                });
            }
            "-" => body = Some(input(io::stdin())?),
            _ if arg.trim_start().starts_with('{') => body = Some(arg),
            _ => return Err(format!("Unknown argument {arg}. See goref-cli help").into()),
        }
    }
    if watching && body.is_some() {
        return Err("Use changes --watch without JSON to follow the active view".into());
    }
    if visual && out.is_none() {
        return Err(format!("{cmd} requires --out PATH").into());
    }
    if !cmd.bytes().all(|b| b.is_ascii_lowercase()) {
        return Err("Invalid command".into());
    }
    let folder = env::var_os("WEBVIEW2_USER_DATA_FOLDER")
        .filter(|v| !v.is_empty())
        .map(PathBuf::from)
        .unwrap_or_else(|| {
            PathBuf::from(env::var_os("LOCALAPPDATA").unwrap_or_default())
                .join("studio.goref.board")
        })
        .join("cli");
    let mut live = vec![];
    for entry in fs::read_dir(folder).into_iter().flatten().flatten() {
        let path = entry.path();
        if path.extension().and_then(|s| s.to_str()) != Some("session") {
            continue;
        }
        let Some(id) = path
            .file_stem()
            .and_then(|s| s.to_str()?.parse::<u32>().ok())
        else {
            continue;
        };
        if pid.is_some_and(|p| p != id) {
            continue;
        }
        let Ok(session) = fs::read_to_string(path) else {
            continue;
        };
        if let Some(s) = connect(&session) {
            live.push((id, s, session));
        }
    }
    if live.len() > 1 {
        return Err(format!(
            "Multiple workspaces. Choose --instance PID from {:?}",
            live.iter().map(|x| x.0).collect::<Vec<_>>()
        )
        .into());
    }
    let (_, s, session) = live
        .pop()
        .ok_or("GoRef is unavailable. Open GoRef and enable local CLI access in Settings.")?;
    if watching {
        return watch(s, &session);
    }
    let json = body
        .as_deref()
        .unwrap_or("{}")
        .trim_start_matches('\u{feff}');
    let suffix = if separate { "-dir" } else { "" };
    let data = query(s, &format!("{cmd}{suffix}"), json)?;
    if let Some(path) = out {
        if separate && data.starts_with(b"GRIM") {
            let count = write_sequence(Path::new(&path), &data[4..])?;
            println!("{{\"ok\":true,\"count\":{count}}}");
            return Ok(ExitCode::SUCCESS);
        }
        if !separate && data.starts_with(b"\x89PNG\r\n\x1a\n") {
            write_new(Path::new(&path), &data)?;
            println!("{{\"ok\":true,\"bytes\":{}}}", data.len());
            return Ok(ExitCode::SUCCESS);
        }
    }
    io::stdout().write_all(&data)?;
    println!();
    Ok(if data.starts_with(b"{\"error\":") {
        ExitCode::from(1)
    } else {
        ExitCode::SUCCESS
    })
}
fn main() -> ExitCode {
    run().unwrap_or_else(|e| {
        eprintln!("goref-cli: {e}");
        ExitCode::from(2)
    })
}
