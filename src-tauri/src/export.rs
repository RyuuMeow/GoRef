use crate::{clipboard::safe_name, project::*, register, Info, Library};
use std::{
    env,
    fs::File,
    path::PathBuf,
    process::Command,
    sync::{Arc, Mutex},
};
use tauri::{State, WebviewWindow};

fn get(lib: &Library, key: &str) -> Result<Media> {
    lib.assets
        .lock()
        .unwrap()
        .get(key)
        .filter(|m| m.file.is_some())
        .cloned()
        .ok_or_else(|| crate::i18n::tr("Asset not found").into())
}

#[tauri::command]
pub async fn export_media(
    lib: State<'_, Library>,
    window: WebviewWindow,
    id: String,
) -> Result<bool> {
    let media = get(&lib, &id)?;
    tauri::async_runtime::spawn_blocking(move || {
        let name = safe_name(&media.meta.name)?;
        let ext = name.rsplit_once('.').unwrap().1;
        let Some(path) = rfd::FileDialog::new()
            .set_parent(&window)
            .set_title(crate::i18n::tr("Export asset"))
            .set_file_name(&name)
            .add_filter(ext, &[ext])
            .save_file()
        else {
            return Ok(false);
        };
        if !path
            .extension()
            .is_some_and(|e| e.eq_ignore_ascii_case(ext))
        {
            return Err(crate::i18n::tr("Keep the asset's file extension").into());
        }
        if let Some(original) = media.meta.path.as_ref() {
            if let (Ok(p), Ok(src)) = (path.canonicalize(), original.canonicalize()) {
                if p == src {
                    return Err(
                        crate::i18n::tr("Choose a different location from the source").into(),
                    );
                }
            }
        }
        let mut tmp =
            tempfile::NamedTempFile::new_in(path.parent().ok_or(crate::i18n::tr("Invalid path"))?)
                .map_err(err)?;
        media.transfer(0, media.meta.size, &mut tmp)?;
        tmp.as_file().sync_all().map_err(err)?;
        tmp.persist(path).map_err(err)?;
        Ok(true)
    })
    .await
    .map_err(err)?
}

// One user-picked destination for this operation. Only registered asset IDs
// cross IPC. stage uses create_new and suffixes duplicate or existing names.
#[tauri::command]
pub async fn export_batch(
    lib: State<'_, Library>,
    window: WebviewWindow,
    ids: Vec<String>,
) -> Result<bool> {
    let files = ids
        .iter()
        .map(|id| get(&lib, id))
        .collect::<Result<Vec<_>>>()?;
    if files.is_empty() {
        return Ok(false);
    }
    tauri::async_runtime::spawn_blocking(move || {
        let Some(folder) = rfd::FileDialog::new()
            .set_parent(&window)
            .set_title(crate::i18n::tr("Export separately…"))
            .pick_folder()
        else {
            return Ok(false);
        };
        for media in files {
            crate::clipboard::stage(&folder, &media.meta.name, |file| {
                media.transfer(0, media.meta.size, file)
            })?;
        }
        Ok(true)
    })
    .await
    .map_err(err)?
}

fn ffmpeg() -> Option<PathBuf> {
    let exe = if cfg!(windows) {
        "ffmpeg.exe"
    } else {
        "ffmpeg"
    };
    env::split_paths(&env::var_os("PATH")?)
        .filter(|p| p.is_absolute())
        .map(|p| p.join(exe))
        .find(|p| p.is_file())
}
// Always process the registered byte range, even when it resides in a larger project.
// No shell, no protocol supplied by the caller and no playlist demuxers.
fn encode(media: Media, area: [f64; 4], flip: bool, gray: bool) -> Result<Media> {
    let [x, y, w, h] = area;
    if !area.iter().all(|v| v.is_finite())
        || x < 0.
        || y < 0.
        || w < 0.009999
        || h < 0.009999
        || x + w > 1.000001
        || y + h > 1.000001
    {
        return Err(crate::i18n::tr("Invalid crop range").into());
    }
    let demux = match mime(&media.meta.name) {
        Some("video/mp4" | "video/quicktime") => "mov",
        Some("video/webm") => "matroska",
        Some("video/ogg") => "ogg",
        Some("image/gif") => "gif",
        _ => return Err(crate::i18n::tr("This video format is unsupported").into()),
    };
    let exe = ffmpeg().ok_or(crate::i18n::tr(
        "Cropping video or GIFs requires FFmpeg on PATH. The original asset was skipped.",
    ))?;
    let dir = tempfile::tempdir().map_err(err)?;
    let input = dir.path().join("media");
    media.transfer(0, media.meta.size, File::create(&input).map_err(err)?)?;
    let gif = demux == "gif";
    let ext = if gif { "gif" } else { "mp4" };
    let out = dir.path().join(format!("out.{ext}"));
    let mut cmd = Command::new(exe);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x08000000);
    }
    cmd.current_dir(dir.path())
        .args([
            "-nostdin",
            "-v",
            "error",
            "-protocol_whitelist",
            "file",
            "-f",
            demux,
            "-i",
        ])
        .arg(input)
        .args([
            "-map",
            "0:v:0",
            "-map_metadata",
            "-1",
            "-map_chapters",
            "-1",
        ]);
    let mut filter = String::new();
    if flip {
        filter.push_str("hflip,")
    }
    if gray {
        filter.push_str("hue=s=0,")
    }
    filter.push_str(&format!("crop=iw*{w}:ih*{h}:iw*{x}:ih*{y}:exact=1"));
    if gif {
        filter.push_str(",split[a][b];[a]palettegen=reserve_transparent=1[p];[b][p]paletteuse");
        cmd.args(["-loop", "0"]);
    } else {
        filter.push_str(",pad=ceil(iw/2)*2:ceil(ih/2)*2");
        cmd.args([
            "-map",
            "0:a:0?",
            "-c:v",
            "libx264",
            "-crf",
            "17",
            "-preset",
            "veryfast",
            "-pix_fmt",
            "yuv420p",
            "-c:a",
            "aac",
            "-movflags",
            "+faststart",
        ]);
    }
    let status = cmd.arg("-vf").arg(filter).arg(&out).status().map_err(err)?;
    if !status.success() {
        return Err(crate::i18n::tr(
            "Cropped conversion failed and the original asset was skipped",
        )
        .into());
    }
    let mut file = tempfile::tempfile().map_err(err)?;
    let size = std::io::copy(&mut File::open(&out).map_err(err)?, &mut file).map_err(err)?;
    if size == 0 {
        return Err(crate::i18n::tr("Could not create cropped asset").into());
    }
    let stem = media.meta.name.rsplit_once('.').unwrap().0;
    Ok(Media {
        meta: Entry {
            name: crate::i18n::tr("{stem} Crop.{ext}")
                .replace("{ext}", &ext)
                .replace("{stem}", &stem),
            size,
            offset: None,
            path: None,
        },
        file: Some(Arc::new(Mutex::new(file))),
    })
}
#[tauri::command]
pub async fn crop_movie(
    lib: State<'_, Library>,
    id: String,
    area: [f64; 4],
    flip: bool,
    gray: bool,
) -> Result<Info> {
    let src = get(&lib, &id)?;
    let result = tauri::async_runtime::spawn_blocking(move || encode(src, area, flip, gray))
        .await
        .map_err(err)??;
    Ok(register(&lib, result))
}

#[test]
fn crop_gif_frames() {
    use base64::{engine::general_purpose::STANDARD, Engine};
    use std::io::Write;
    if ffmpeg().is_none() {
        return;
    }
    // Two animation frames on a 4 x 2 logical screen.
    let mut data=STANDARD.decode("R0lGODlhAQABAIAAAAAAAP///yH5BAAKAAAALAAAAAABAAEAAAIBTAAh+QQACgAAACwAAAAAAQABAAACAUIAOw==").unwrap();
    data[6] = 4;
    data[8] = 2;
    let mut file = tempfile::tempfile().unwrap();
    file.write_all(&data).unwrap();
    let media = Media {
        file: Some(Arc::new(Mutex::new(file))),
        meta: Entry {
            name: "animation.gif".into(),
            size: data.len() as u64,
            offset: None,
            path: None,
        },
    };
    let cut = encode(media, [0., 0., 0.5, 1.], false, false).unwrap();
    let mut buf = Vec::new();
    cut.transfer(0, cut.meta.size, &mut buf).unwrap();
    assert_eq!(&buf[6..10], &[2, 0, 2, 0]);
    assert_eq!(buf.windows(3).filter(|w| *w == [0x21, 0xf9, 4]).count(), 2);
}
#[test]
fn crop_sample_movie() {
    if ffmpeg().is_none() {
        return;
    }
    let file = File::open("../tests/media/surf.mp4").unwrap();
    let size = file.metadata().unwrap().len();
    let media = Media {
        meta: Entry {
            name: "surf.mp4".into(),
            size,
            path: None,
            offset: None,
        },
        file: Some(Arc::new(Mutex::new(file))),
    };
    assert!(encode(media.clone(), [0.9, 0., 0.5, 1.], false, false).is_err());
    let cut = encode(media, [0.25, 0., 0.5, 1.], false, false).unwrap();
    let mut buf = Vec::new();
    cut.transfer(0, 12, &mut buf).unwrap();
    assert_eq!(&buf[4..8], b"ftyp");
    assert!(cut.meta.path.is_none());
    assert_ne!(cut.meta.size, size);
}
