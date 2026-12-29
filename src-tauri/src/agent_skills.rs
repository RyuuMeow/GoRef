// Install only GoRef's bundled text, into fixed user-level skill directories.
// Agent executables, configuration files and project folders are never modified.
use crate::{err, Result};
use serde::Serialize;
use sha2::{Digest, Sha256};
use std::{
    fs,
    io::Write,
    path::{Path, PathBuf},
};
use tauri::{Manager, WebviewWindow};

const BUNDLED: &str = include_str!("../../skills/goref/SKILL.md");
const MARK: &str = "\n<!-- GoRef managed copy ";
const LIMIT: u64 = 256 * 1024;

#[derive(Serialize)]
pub struct Setup {
    cli: PathBuf,
    skill: PathBuf,
    targets: Vec<Target>,
}
#[derive(Serialize)]
struct Target {
    key: &'static str,
    path: PathBuf,
    detected: bool,
    status: &'static str,
}

fn content(cli: &Path) -> String {
    let path = serde_json::to_string(&cli.to_string_lossy()).unwrap();
    let heading = format!(
        "# GoRef desktop\n\nUse this installed console executable (a JSON string, passed as a literal file path):\n\n```text\n{path}\n```"
    );
    let body = BUNDLED.replacen("# GoRef desktop", &heading, 1);
    format!("{body}{MARK}{:x} -->\n", Sha256::digest(body.as_bytes()))
}

fn managed(s: &str) -> bool {
    s.rsplit_once(MARK).is_some_and(|(body, footer)| {
        footer == format!("{:x} -->\n", Sha256::digest(body.as_bytes()))
    })
}

fn redirected(meta: &fs::Metadata) -> bool {
    #[cfg(windows)]
    {
        use std::os::windows::fs::MetadataExt;
        if meta.file_attributes() & 0x400 != 0 {
            return true;
        }
    }
    meta.file_type().is_symlink()
}

fn sync_skill(home: &Path, relative: &str, body: &str, install: bool) -> Result<&'static str> {
    let mut dir = home.to_path_buf();
    for component in Path::new(relative)
        .iter()
        .chain([std::ffi::OsStr::new("goref")])
    {
        dir.push(component);
        match fs::symlink_metadata(&dir) {
            Ok(m) if m.is_dir() && !redirected(&m) => (),
            Ok(_) => return Ok("conflict"),
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => {
                if !install {
                    return Ok("missing");
                }
                fs::create_dir(&dir).map_err(err)?;
            }
            Err(e) => return Err(err(e)),
        }
    }
    let file = dir.join("SKILL.md");
    let existing = match fs::symlink_metadata(&file) {
        Ok(m) if m.is_file() && !redirected(&m) && m.len() <= LIMIT => {
            let Ok(old) = fs::read_to_string(&file) else {
                return Ok("conflict");
            };
            if old == body {
                return Ok("installed");
            }
            if !managed(&old) {
                return Ok("conflict");
            }
            Some(old)
        }
        Ok(_) => return Ok("conflict"),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => None,
        Err(e) => return Err(err(e)),
    };
    if !install {
        return Ok(if existing.is_some() {
            "update"
        } else {
            "missing"
        });
    }
    let mut tmp = tempfile::NamedTempFile::new_in(dir).map_err(err)?;
    tmp.write_all(body.as_bytes()).map_err(err)?;
    if let Some(old) = existing {
        if fs::read_to_string(&file).map_err(err)? != old {
            return Ok("conflict");
        }
        tmp.persist(file).map_err(err)?;
    } else {
        tmp.persist_noclobber(file).map_err(err)?;
    }
    Ok("installed")
}

fn setup(home: &Path, dir: &Path, install: &[String]) -> Result<Setup> {
    let cli = dir.join("goref-cli.exe");
    let skill = dir.join("skills").join("goref").join("SKILL.md");
    let body = content(&cli);
    let destinations = [
        (
            "shared",
            ".agents/skills",
            &[
                ".codex",
                ".cursor",
                ".copilot",
                ".gemini/skills",
                ".config/opencode",
                ".agents/skills",
            ][..],
        ),
        ("claude", ".claude/skills", &[".claude"][..]),
        (
            "antigravity",
            ".gemini/config/skills",
            &[
                ".gemini/config",
                ".gemini/antigravity",
                ".gemini/antigravity-cli",
            ][..],
        ),
    ];
    if install
        .iter()
        .any(|k| !destinations.iter().any(|(key, _, _)| *key == k.as_str()))
    {
        return Err("Unknown skill destination".into());
    }
    if !install.is_empty() && !cli.is_file() {
        return Err("Missing goref-cli.exe".into());
    }
    let targets = destinations
        .into_iter()
        .map(|(key, relative, markers)| {
            let detected = markers.iter().any(|p| home.join(p).is_dir());
            let status = sync_skill(home, relative, &body, install.iter().any(|k| k == key))
                .unwrap_or("failed");
            Target {
                key,
                path: home.join(relative).join("goref").join("SKILL.md"),
                detected,
                status,
            }
        })
        .collect();
    Ok(Setup {
        cli,
        skill,
        targets,
    })
}

#[tauri::command]
pub fn cli_skills(window: WebviewWindow, install: Vec<String>) -> Result<Setup> {
    if window.label() != "settings" {
        return Err("Settings only".into());
    }
    let home = window.path().home_dir().map_err(err)?;
    let exe = std::env::current_exe().map_err(err)?;
    setup(
        &home,
        exe.parent().ok_or("Missing install folder")?,
        &install,
    )
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn skill_setup_is_explicit_scoped_and_preserves_edits() {
        let root = tempfile::tempdir().unwrap();
        let home = root.path();
        fs::create_dir(home.join(".claude")).unwrap();
        fs::write(home.join("goref-cli.exe"), b"test").unwrap();
        let scan = setup(home, home, &[]).unwrap();
        assert!(scan.targets[1].detected);
        assert!(!home.join(".agents").exists());
        assert!(setup(home, home, &["../no".into()]).is_err());
        let choices = ["shared".into(), "antigravity".into()];
        let installed = setup(home, home, &choices).unwrap();
        assert_eq!(installed.targets[1].status, "missing");
        assert!(!home.join(".claude/skills").exists());
        assert_eq!(installed.targets[2].status, "installed");
        let file = &installed.targets[0].path;
        let original = fs::read_to_string(file).unwrap();
        assert!(original.starts_with("---") && original.contains("goref-cli.exe"));
        assert_eq!(
            setup(home, home, &choices).unwrap().targets[0].status,
            "installed"
        );
        fs::write(file, content(Path::new("old"))).unwrap();
        assert_eq!(setup(home, home, &[]).unwrap().targets[0].status, "update");
        assert_eq!(
            setup(home, home, &choices).unwrap().targets[0].status,
            "installed"
        );
        let edited = format!("{original}User additions");
        fs::write(file, &edited).unwrap();
        assert_eq!(
            setup(home, home, &choices).unwrap().targets[0].status,
            "conflict"
        );
        assert_eq!(fs::read_to_string(file).unwrap(), edited);
        assert!(!home.join("cli.access").exists());
    }
}
