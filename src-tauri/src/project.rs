use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::{
    collections::HashMap,
    fs::File,
    io::{self, Read, Seek, SeekFrom, Write},
    path::{Path, PathBuf},
    sync::{Arc, Mutex},
};
use tempfile::NamedTempFile;
use uuid::Uuid;

pub type Result<T> = std::result::Result<T, String>;
pub fn err(e: impl std::fmt::Display) -> String {
    e.to_string()
}
pub fn id() -> String {
    Uuid::new_v4().to_string()
}
pub const EXT: &[&str] = &[
    "jpg", "jpeg", "png", "gif", "webp", "avif", "bmp", "mp4", "m4v", "webm", "mov", "ogv", "glb",
    "gltf", "obj", "stl", "wav", "mp3", "m4a", "aac", "flac", "ogg", "oga", "opus", "weba",
    "pdf", "md", "markdown", "psd", "clip", "kra", "blend", "ai",
];
pub fn mime(name: &str) -> Option<&'static str> {
    Some(match name.rsplit_once('.')?.1.to_lowercase().as_str() {
        "jpg" | "jpeg" => "image/jpeg",
        "png" => "image/png",
        "gif" => "image/gif",
        "webp" => "image/webp",
        "avif" => "image/avif",
        "bmp" => "image/bmp",
        "mp3" => "audio/mpeg",
        "wav" => "audio/wav",
        "m4a" => "audio/mp4",
        "aac" => "audio/aac",
        "flac" => "audio/flac",
        "ogg" | "oga" | "opus" => "audio/ogg",
        "weba" => "audio/webm",
        "mp4" | "m4v" => "video/mp4",
        "webm" => "video/webm",
        "mov" => "video/quicktime",
        "ogv" => "video/ogg",
        "glb" => "model/gltf-binary",
        "gltf" => "model/gltf+json",
        "obj" => "model/obj",
        "pdf" => "application/pdf",
        "psd" => "image/vnd.adobe.photoshop",
        "clip" => "application/x-clip-studio",
        "kra" => "application/x-krita",
        "blend" => "application/x-blender",
        "ai" => "application/illustrator",
        "md" | "markdown" => "text/markdown",
        "stl" => "model/stl",
        _ => return None,
    })
}
const MAGIC: &[u8] = b"GOREF01\n";
const LIMIT: u64 = 64 * 1024 * 1024;
#[derive(Clone, Serialize, Deserialize)]
pub struct Entry {
    pub name: String,
    pub size: u64,
    pub offset: Option<u64>,
    pub path: Option<PathBuf>,
}
#[derive(Serialize, Deserialize)]
pub struct Manifest {
    pub board: String,
    pub assets: HashMap<String, Entry>,
    pub mode: String,
}
#[derive(Clone)]
pub struct Media {
    pub meta: Entry,
    // Separate handles let old undo snapshots survive an atomic project replacement.
    pub file: Option<Arc<Mutex<File>>>,
}
impl Media {
    pub fn import(path: PathBuf) -> Result<Self> {
        let name = path
            .file_name()
            .ok_or(crate::i18n::tr("File name not found"))?
            .to_string_lossy()
            .to_string();
        mime(&name).ok_or(crate::i18n::tr("This format is unsupported"))?;
        let f = File::open(&path).map_err(err)?;
        let info = f.metadata().map_err(err)?;
        if !info.is_file() {
            return Err(crate::i18n::tr("Select a file").into());
        }
        Ok(Self {
            meta: Entry {
                name,
                size: info.len(),
                path: Some(path),
                offset: None,
            },
            file: Some(Arc::new(Mutex::new(f))),
        })
    }
    // A missing local original is still a link that can be repaired later.
    pub fn can_link(&self) -> bool {
        // Also handle a legacy link restored after the project was opened.
        self.meta.path.as_deref().is_some_and(|p| {
            local(p) && (self.file.is_none() || !legacy_sidecar(p))
        })
    }
    pub fn transfer(&self, start: u64, len: u64, mut target: impl Write) -> Result<()> {
        let mut f = self
            .file
            .as_ref()
            .ok_or_else(|| crate::i18n::fill("Relink {}", &[&self.meta.name]))?
            .lock()
            .map_err(err)?;
        f.seek(SeekFrom::Start(self.meta.offset.unwrap_or(0) + start))
            .map_err(err)?;
        let bytes = io::copy(&mut (&mut *f).take(len), &mut target).map_err(err)?;
        if bytes != len {
            return Err(crate::i18n::fill(
                "The file size changed. Reimport {}.",
                &[&self.meta.name],
            ));
        }
        Ok(())
    }
    pub(crate) fn digest(&self, progress: &mut impl FnMut(u64)) -> Result<String> {
        let mut h = Sha256::new();
        self.transfer(0, self.meta.size, Meter(&mut h, progress))?;
        Ok(format!("{:x}", h.finalize()))
    }
}
pub type Assets = HashMap<String, Media>;
fn local(p: &Path) -> bool {
    let s = p.to_string_lossy();
    p.is_absolute() && !s.starts_with(['\\', '/'])
        || (cfg!(unix) && p.is_absolute() && !s.starts_with("//"))
}

// Old writers used <project>.goref.media/<sha256>[-<uuid>].<ext>.
// Do not absorb ordinary originals that happen to share the directory.
fn legacy_sidecar(path: &Path) -> bool {
    let Some(folder) = path.parent().and_then(Path::file_name).and_then(|s| s.to_str()) else {
        return false;
    };
    if !folder.to_ascii_lowercase().ends_with(".goref.media") {
        return false;
    }
    let Some(stem) = path.file_stem().and_then(|s| s.to_str()) else {
        return false;
    };
    let hash = match stem.split_once('-') {
        Some((hash, suffix)) if suffix.len() == 36 && Uuid::try_parse(suffix).is_ok() => hash,
        Some(_) => return false,
        None => stem,
    };
    hash.len() == 64 && hash.bytes().all(|c| c.is_ascii_hexdigit())
}

fn read_link(project: &Path, entry: &Entry, path: &Path) -> Media {
    let legacy = legacy_sidecar(path);
    let mut source = Media::import(path.to_owned()).ok();
    if legacy && source.is_none() && local(project) {
        // The project and its folder may have moved together. Only try the
        // indexed filename beside this project, never scan for other files.
        let mut sibling = project.as_os_str().to_owned();
        sibling.push(".media");
        if let Some(name) = path.file_name() {
            let nearby = PathBuf::from(sibling).join(name);
            if nearby != path {
                source = Media::import(nearby).ok();
            }
        }
    }
    let Some(mut media) = source else {
        return Media {
            meta: entry.clone(),
            file: None,
        };
    };
    if legacy {
        // Keep an open handle like a pasted image. Loading is read-only and
        // the next atomic Save or Save As embeds the bytes with normal dedup.
        media.meta.path = None;
        if mime(&entry.name) == mime(&media.meta.name) {
            media.meta.name.clone_from(&entry.name);
        }
    }
    media
}

pub fn read(path: &Path) -> Result<(Manifest, Assets)> {
    let mut f = File::open(path).map_err(err)?;
    let len = f.metadata().map_err(err)?.len();
    let mut buf = [0; 8];
    f.read_exact(&mut buf).map_err(err)?;
    if buf != MAGIC || len < 16 {
        return Err(crate::i18n::tr("Could not recognize this GoRef file").into());
    }
    f.seek(SeekFrom::End(-8)).map_err(err)?;
    f.read_exact(&mut buf).map_err(err)?;
    let n = u64::from_le_bytes(buf);
    if n > LIMIT || n > len - 16 {
        return Err(crate::i18n::tr("Project index error").into());
    }
    let end = len - 8 - n;
    f.seek(SeekFrom::Start(end)).map_err(err)?;
    let mut json = vec![0; n as usize];
    f.read_exact(&mut json).map_err(err)?;
    let m: Manifest = serde_json::from_slice(&json).map_err(err)?;
    let shared = Arc::new(Mutex::new(f));
    let mut assets = Assets::new();
    for (key, e) in &m.assets {
        if mime(&e.name).is_none() {
            return Err(crate::i18n::tr("Unsupported media format").into());
        }
        let source = match (&e.path, e.offset) {
            (None, Some(offset)) if offset >= 8 && offset <= end && e.size <= end - offset => {
                Media {
                    meta: e.clone(),
                    file: Some(shared.clone()),
                }
            }
            (Some(p), None) if local(p) && mime(&p.to_string_lossy()).is_some() => {
                read_link(path, e, p)
            }
            _ => return Err(crate::i18n::tr("Invalid file range or path").into()),
        };
        assets.insert(key.clone(), source);
    }
    Ok((m, assets))
}

// Meter the hash and write passes even for a single large video.
struct Meter<'a, W, F>(W, &'a mut F);
impl<W: Write, F: FnMut(u64)> Write for Meter<'_, W, F> {
    fn write(&mut self, buf: &[u8]) -> io::Result<usize> {
        let n = self.0.write(buf)?;
        (self.1)(n as u64);
        Ok(n)
    }
    fn flush(&mut self) -> io::Result<()> {
        self.0.flush()
    }
}

#[cfg(test)]
fn write(path: &Path, board: String, mode: String, assets: Assets) -> Result<(u64, Assets)> {
    write_progress(path, board, mode, assets, &[], |_| {})
}

// Media bytes precede a JSON index and its little-endian byte length.
// In reference mode original files are never moved or removed.
pub fn write_progress(
    path: &Path,
    board: String,
    mode: String,
    assets: Assets,
    preview: &[u8],
    mut emit: impl FnMut(u8),
) -> Result<(u64, Assets)> {
    let link_files = mode == "reference";
    if link_files && !local(path) {
        return Err(crate::i18n::tr(
            "Link mode supports local drives only. Use copy mode instead.",
        )
        .into());
    }
    let embed = |a: &Media| !link_files || !a.can_link();
    let total: u128 = assets
        .values()
        .filter(|a| embed(a))
        .map(|a| a.meta.size as u128 * 2)
        .sum();
    let mut done = 0_u128;
    let mut last = 0_u8;
    emit(0);
    let mut advance = |n: u64| {
        done += n as u128;
        let current = (done * 99 / total.max(1)).min(99) as u8;
        if current > last {
            last = current;
            emit(current);
        }
    };
    let parent = path
        .parent()
        .ok_or(crate::i18n::tr("Missing save location"))?;
    let mut out = NamedTempFile::new_in(parent).map_err(err)?;
    out.write_all(MAGIC).map_err(err)?;
    let mut manifest = Manifest {
        board,
        mode,
        assets: HashMap::new(),
    };
    let mut offsets = HashMap::new();
    for (key, a) in assets {
        let mut meta = a.meta.clone();
        // The index already supports both paths and byte ranges in one project.
        // Keep pasted, generated and previously embedded media inside the file.
        if embed(&a) {
            let hash = a.digest(&mut advance)?;
            let offset = if let Some(&offset) = offsets.get(&hash) {
                advance(meta.size);
                offset
            } else {
                let offset = out.stream_position().map_err(err)?;
                a.transfer(0, meta.size, Meter(&mut out, &mut advance))?;
                offsets.insert(hash, offset);
                offset
            };
            meta.offset = Some(offset);
            meta.path = None;
        }
        manifest.assets.insert(key, meta);
    }
    // Keep GOREF01 asset offsets and the manifest footer compatible with older readers.
    if preview.len() <= 1_100_000 && preview.starts_with(b"\x89PNG\r\n\x1a\n") {
        out.write_all(preview).map_err(err)?;
        out.write_all(&(preview.len() as u32).to_le_bytes())
            .map_err(err)?;
        out.write_all(b"GRTN001\n").map_err(err)?;
    }
    let json = serde_json::to_vec(&manifest).map_err(err)?;
    let n = json.len() as u64;
    if n > LIMIT {
        return Err(crate::i18n::tr("Project descriptor exceeds 64 MB").into());
    }
    out.write_all(&json).map_err(err)?;
    out.write_all(&n.to_le_bytes()).map_err(err)?;
    out.as_file().sync_all().map_err(err)?;
    let len = out.stream_position().map_err(err)?;
    if let Err(failed) = out.persist(path) {
        #[cfg(windows)]
        if failed.error.kind() == io::ErrorKind::PermissionDenied && path.is_file() {
            replace_open_project(failed.file, path)
                .map_err(|e| crate::i18n::tr("Could not update the project. Check file permissions or save as a new file. {e}").replace("{e}",&e.to_string()))?;
        } else {
            return Err(err(failed.error));
        }
        #[cfg(not(windows))]
        return Err(err(failed.error));
    }
    let (_, assets) = read(path)?;
    emit(100);
    Ok((len, assets))
}

// MoveFileExW can reject an open destination even with FILE_SHARE_DELETE.
// FileRenameInfoEx keeps any old media handles valid for undo and atomically
// publishes the new file. Never truncate or remove the previous project.
#[cfg(windows)]
fn replace_open_project(temp: NamedTempFile, dest: &Path) -> io::Result<()> {
    use std::{
        mem::{offset_of, size_of},
        os::windows::{ffi::OsStrExt, fs::OpenOptionsExt, io::AsRawHandle},
    };
    use windows_sys::Win32::Storage::FileSystem::{
        FileRenameInfoEx, SetFileAttributesW, SetFileInformationByHandle, DELETE,
        FILE_ATTRIBUTE_NORMAL, FILE_RENAME_INFO,
    };
    const REPLACE_IF_EXISTS: u32 = 1;
    const POSIX_SEMANTICS: u32 = 2;
    let path = std::path::absolute(dest)?;
    let target: Vec<u16> = path.as_os_str().encode_wide().collect();
    let src: Vec<u16> = temp.path().as_os_str().encode_wide().chain([0]).collect();
    let handle = File::options().access_mode(DELETE).open(temp.path())?;
    let bytes = size_of::<FILE_RENAME_INFO>() + target.len() * 2;
    let mut buffer = vec![0usize; bytes.div_ceil(size_of::<usize>())];
    let ptr = buffer.as_mut_ptr().cast::<FILE_RENAME_INFO>();
    // SAFETY: the zeroed buffer has pointer alignment and enough bytes for the
    // trailing UTF-16 array. All buffers and handles live through the synchronous call.
    unsafe {
        (*ptr).Anonymous.Flags = REPLACE_IF_EXISTS | POSIX_SEMANTICS;
        (*ptr).FileNameLength = (target.len() * 2) as u32;
        let name = ptr
            .cast::<u8>()
            .add(offset_of!(FILE_RENAME_INFO, FileName))
            .cast::<u16>();
        std::ptr::copy_nonoverlapping(target.as_ptr(), name, target.len());
        if SetFileAttributesW(src.as_ptr(), FILE_ATTRIBUTE_NORMAL) == 0
            || SetFileInformationByHandle(
                handle.as_raw_handle(),
                FileRenameInfoEx,
                ptr.cast(),
                bytes as u32,
            ) == 0
        {
            return Err(io::Error::last_os_error());
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn open_snapshot_survives_resave() {
        let dir = tempfile::tempdir().unwrap();
        let img = dir.path().join("保留 1.png");
        let doc = dir.path().join("實測 01.goref");
        std::fs::write(&img, b"old pixels").unwrap();
        let (_, old) = write(
            &doc,
            "first".into(),
            "copy".into(),
            HashMap::from([("k".into(), Media::import(img).unwrap())]),
        )
        .unwrap();
        let (_, current) = write(&doc, "second".into(), "copy".into(), old.clone()).unwrap();
        let (_, linked) = write(&doc, "third".into(), "reference".into(), current.clone()).unwrap();
        let mut bytes = vec![];
        old["k"].transfer(0, 10, &mut bytes).unwrap();
        assert_eq!(bytes, b"old pixels");
        let mut embedded = vec![];
        linked["k"].transfer(0, 10, &mut embedded).unwrap();
        assert_eq!(embedded, bytes);
        assert!(!linked["k"].can_link());
        assert!(!dir.path().join("實測 01.goref.media").exists());
        assert_eq!(read(&doc).unwrap().0.board, "third");
    }
    #[test]
    fn roundtrip() {
        let dir = tempfile::tempdir().unwrap();
        let img = dir.path().join("圖 01.png");
        let doc = dir.path().join("場景.goref");
        std::fs::write(&img, b"0123456789").unwrap();
        let a = Media::import(img.clone()).unwrap();
        let assets = HashMap::from([("a".into(), a.clone()), ("b".into(), a)]);
        let (_, assets) = write(&doc, "[]".into(), "reference".into(), assets).unwrap();
        assert_eq!(assets["a"].meta.path, Some(img.clone()));
        let (linked, reopened) = read(&doc).unwrap();
        assert_eq!(linked.mode, "reference");
        assert!(reopened.values().all(|media| media.file.is_some()));
        assert_eq!(reopened["a"].meta.path.as_deref(), Some(img.as_path()));
        let (_, assets) = write(&doc, "[]".into(), "copy".into(), assets).unwrap();
        assert_eq!(assets["a"].meta.offset, Some(8));
        assert_eq!(assets["b"].meta.offset, Some(8));
        std::fs::remove_file(img).unwrap();
        let mut part = Vec::new();
        assets["a"].transfer(2, 5, &mut part).unwrap();
        assert_eq!(part, b"23456");
        let (_, assets) = write(&doc, "[]".into(), "reference".into(), assets).unwrap();
        assert!(assets.values().all(|a| a.meta.path.is_none() && a.meta.offset == Some(8)));
        assert!(!dir.path().join("場景.goref.media").exists());
    }
    #[test]
    fn reference_mixes_originals_and_embedded_bytes() {
        let dir = tempfile::tempdir().unwrap();
        let doc = dir.path().join("board.goref");
        let link = dir.path().join("source.png");
        std::fs::write(&link, b"same bytes").unwrap();
        let original = Media::import(link.clone()).unwrap();
        let mut pasted = original.clone();
        pasted.meta.path = None;
        let mut unlinked = original.clone();
        unlinked.meta.path = Some(PathBuf::from(r"\\server\share\source.png"));
        let assets = HashMap::from([
            ("a".into(), original),
            ("paste".into(), pasted),
            ("other".into(), unlinked),
        ]);
        let mut ticks = vec![];
        let (_, saved) = write_progress(
            &doc,
            "mixed".into(),
            "reference".into(),
            assets,
            &[],
            |p| ticks.push(p),
        )
        .unwrap();
        assert_eq!(ticks.first(), Some(&0));
        assert_eq!(ticks.last(), Some(&100));
        assert!(ticks.len() > 3 && ticks.windows(2).all(|w| w[0] < w[1]));
        assert_eq!(saved["a"].meta.path.as_ref(), Some(&link));
        assert_eq!(saved["a"].meta.offset, None);
        for key in ["paste", "other"] {
            assert_eq!(saved[key].meta.path, None);
            assert_eq!(saved[key].meta.offset, Some(8));
        }
        assert!(!dir.path().join("board.goref.media").exists());
        drop(saved);
        std::fs::remove_file(&link).unwrap();
        let (_, broken) = read(&doc).unwrap();
        assert!(broken["a"].file.is_none());
        let (_, broken) = write(&doc, "edited".into(), "reference".into(), broken).unwrap();
        assert_eq!(broken["a"].meta.path.as_ref(), Some(&link));
        assert!(broken["a"].file.is_none());
        let mut bytes = Vec::new();
        broken["paste"].transfer(0, 10, &mut bytes).unwrap();
        assert_eq!(bytes, b"same bytes");
        assert!(!dir.path().join("board.goref.media").exists());
        let old = std::fs::read(&doc).unwrap();
        assert!(write(&doc, "[]".into(), "copy".into(), broken).is_err());
        assert_eq!(std::fs::read(&doc).unwrap(), old);
    }
    // Build the old on-disk format directly, bypassing the new writer.
    fn legacy_project(doc: &Path, paths: &[&Path]) -> Vec<u8> {
        let manifest = Manifest {
            mode: "reference".into(),
            board: "old".into(),
            assets: paths
                .iter()
                .enumerate()
                .map(|(i, p)| {
                    let entry = Entry {
                        name: format!("圖 {i}.png"),
                        size: 6,
                        offset: None,
                        path: Some(p.to_path_buf()),
                    };
                    (i.to_string(), entry)
                })
                .collect(),
        };
        let json = serde_json::to_vec(&manifest).unwrap();
        let mut bytes = MAGIC.to_vec();
        bytes.extend(&json);
        bytes.extend((json.len() as u64).to_le_bytes());
        std::fs::write(doc, &bytes).unwrap();
        bytes
    }

    #[test]
    fn legacy_sidecars_migrate_on_save_without_modifying_originals() {
        let dir = tempfile::tempdir().unwrap();
        let doc = dir.path().join("畫板.goref");
        let folder = dir.path().join("畫板.goref.media");
        std::fs::create_dir(&folder).unwrap();
        let hash = format!("{:x}", Sha256::digest(b"legacy"));
        let generated = folder.join(format!("{hash}.png"));
        let collision = folder.join(format!("{hash}-{}.png", id()));
        let unrelated = dir.path().join(format!("{hash}.png"));
        let unused = folder.join(format!("{}.png", "f".repeat(64)));
        for path in [&generated, &collision, &unrelated, &unused] {
            std::fs::write(path, b"legacy").unwrap();
        }
        let original = legacy_project(&doc, &[&generated, &collision, &unrelated]);
        let (manifest, assets) = read(&doc).unwrap();
        assert_eq!(std::fs::read(&doc).unwrap(), original);
        assert!(!assets["0"].can_link());
        assert!(!assets["1"].can_link());
        assert!(assets["2"].can_link());
        write(&doc, manifest.board, manifest.mode, assets).unwrap();
        let (saved, _) = read(&doc).unwrap();
        assert_eq!(saved.mode, "reference");
        assert_eq!(saved.assets.len(), 3);
        for key in ["0", "1"] {
            let e = &saved.assets[key];
            assert_eq!(e.path, None);
            assert_eq!(e.offset, Some(8));
            assert_eq!(e.name, format!("圖 {key}.png"));
        }
        assert_eq!(saved.assets["2"].path.as_ref(), Some(&unrelated));
        assert_eq!(std::fs::read_dir(&folder).unwrap().count(), 3);
        std::fs::rename(&folder, dir.path().join("backup")).unwrap();
        let (_, reopened) = read(&doc).unwrap();
        let mut data = Vec::new();
        reopened["0"].transfer(0, 6, &mut data).unwrap();
        assert_eq!(data, b"legacy");
    }

    #[test]
    fn moved_sidecar_and_missing_links_survive_save_as() {
        let dir = tempfile::tempdir().unwrap();
        let doc = dir.path().join("board.goref");
        let copy = dir.path().join("copy.goref");
        let folder = dir.path().join("board.goref.media");
        let previous = dir.path().join("before").join("board.goref.media");
        std::fs::create_dir(&folder).unwrap();
        let name = format!("{:x}.png", Sha256::digest(b"legacy"));
        std::fs::write(folder.join(&name), b"legacy").unwrap();
        let missing = previous.join(format!("{}.png", "b".repeat(64)));
        let original = legacy_project(&doc, &[&previous.join(name), &missing]);
        let (manifest, assets) = read(&doc).unwrap();
        assert!(assets["0"].file.is_some());
        assert!(assets["1"].file.is_none());
        write(&copy, manifest.board, manifest.mode, assets).unwrap();
        assert_eq!(std::fs::read(&doc).unwrap(), original);
        let (saved, _) = read(&copy).unwrap();
        assert_eq!(saved.assets["0"].offset, Some(8));
        assert_eq!(saved.assets["1"].path.as_ref(), Some(&missing));
        assert!(!dir.path().join("copy.goref.media").exists());
        std::fs::create_dir_all(previous).unwrap();
        std::fs::write(&missing, b"found!").unwrap();
        let (m, files) = read(&copy).unwrap();
        write(&copy, m.board, m.mode, files).unwrap();
        let (saved, files) = read(&copy).unwrap();
        assert!(saved.assets.values().all(|a| a.path.is_none()));
        let mut data = Vec::new();
        files["1"].transfer(0, 6, &mut data).unwrap();
        assert_eq!(data, b"found!");
    }

    #[test]
    fn incomplete_sidecar_read_leaves_the_old_project_intact() {
        let dir = tempfile::tempdir().unwrap();
        let doc = dir.path().join("old.goref");
        let folder = dir.path().join("old.goref.media");
        std::fs::create_dir(&folder).unwrap();
        let path = folder.join(format!("{:x}.png", Sha256::digest(b"legacy")));
        std::fs::write(&path, b"legacy").unwrap();
        let original = legacy_project(&doc, &[&path]);
        let (m, files) = read(&doc).unwrap();
        std::fs::write(&path, b"cut").unwrap();
        assert!(write(&doc, m.board, m.mode, files).is_err());
        assert_eq!(std::fs::read(&doc).unwrap(), original);
        assert_eq!(std::fs::read(path).unwrap(), b"cut");
    }

    #[test]
    fn manually_linked_files_in_a_sidecar_stay_linked() {
        let dir = tempfile::tempdir().unwrap();
        let folder = dir.path().join("old.goref.media");
        std::fs::create_dir(&folder).unwrap();
        let source = folder.join("legacy.png");
        std::fs::write(&source, b"legacy").unwrap();
        let assets = HashMap::from([("k".into(), Media::import(source.clone()).unwrap())]);
        let doc = dir.path().join("old.goref");
        let (_, reopened) = write(&doc, "old".into(), "reference".into(), assets).unwrap();
        let (_, saved) = write(&doc, "edit".into(), "reference".into(), reopened).unwrap();
        assert_eq!(saved["k"].meta.path.as_ref(), Some(&source));
        assert_eq!(std::fs::read(source).unwrap(), b"legacy");
    }
    #[test]
    fn linked_files_require_local_media_paths() {
        let d = tempfile::tempdir().unwrap();
        let file = d.path().join("links.goref");
        for path in [
            "relative.png",
            r"\\server\share\picture.png",
            "https://example.org/picture.jpg",
            "file.txt",
        ] {
            let path = if path == "file.txt" {
                d.path().join(path)
            } else {
                PathBuf::from(path)
            };
            let manifest = serde_json::json!({
                "mode":"reference", "board":"{}", "assets":{
                    "x": {"name":"picture.png", "size":1, "offset":null, "path":path}
                }
            })
            .to_string();
            let mut data = MAGIC.to_vec();
            data.extend(manifest.as_bytes());
            data.extend((manifest.len() as u64).to_le_bytes());
            std::fs::write(&file, data).unwrap();
            assert!(read(&file).is_err());
        }
    }
    #[test]
    fn invalid_range() {
        let d = tempfile::tempdir().unwrap();
        let file = d.path().join("bad.goref");
        let mut data = MAGIC.to_vec();
        let m=br#"{"mode":"copy","board":"{}","assets":{"x":{"offset":8,"size":128,"name":"a.jpg","path":null}}}"#;
        data.extend(m);
        data.extend((m.len() as u64).to_le_bytes());
        std::fs::write(&file, data).unwrap();
        assert!(read(&file).is_err());
    }
}
