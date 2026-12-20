use crate::{project::*, register, Info, Library};
use std::fs::File;
use std::io::{self, Read, Seek, SeekFrom, Write};
use symphonia::core::{
    audio::SampleBuffer,
    errors::Error as DecodeError,
    io::{MediaSource, MediaSourceStream},
    probe::Hint,
};
use tauri::State;

// Confine the decoder to one source, including audio nested in an archive.
// Keep independent cursors so a background scan cannot disturb playback.
struct Track {
    asset: Media,
    at: u64,
}
impl MediaSource for Track {
    fn is_seekable(&self) -> bool {
        true
    }
    fn byte_len(&self) -> Option<u64> {
        Some(self.asset.meta.size)
    }
}
impl Read for Track {
    fn read(&mut self, mut dst: &mut [u8]) -> io::Result<usize> {
        let len = (dst.len() as u64).min(self.asset.meta.size.saturating_sub(self.at));
        if len == 0 {
            return Ok(0);
        }
        self.asset
            .transfer(self.at, len, &mut dst)
            .map_err(io::Error::other)?;
        self.at += len;
        Ok(len as usize)
    }
}
impl Seek for Track {
    fn seek(&mut self, from: SeekFrom) -> io::Result<u64> {
        let pos = match from {
            SeekFrom::Start(n) => n as i128,
            SeekFrom::End(n) => self.asset.meta.size as i128 + n as i128,
            SeekFrom::Current(n) => self.at as i128 + n as i128,
        };
        if !(0..=self.asset.meta.size as i128).contains(&pos) {
            return Err(io::Error::from(io::ErrorKind::InvalidInput));
        }
        self.at = pos as u64;
        Ok(self.at)
    }
}
fn header(mut f: &File, rate: u32, channels: u16, size: u32) -> Result<()> {
    f.seek(SeekFrom::Start(0)).map_err(err)?;
    let mut data = Vec::with_capacity(44);
    data.extend(b"RIFF");
    data.extend((size + 36).to_le_bytes());
    data.extend(b"WAVEfmt ");
    data.extend(16u32.to_le_bytes());
    data.extend(1u16.to_le_bytes());
    data.extend(channels.to_le_bytes());
    data.extend(rate.to_le_bytes());
    data.extend((rate * channels as u32 * 2).to_le_bytes());
    data.extend((channels * 2).to_le_bytes());
    data.extend(16u16.to_le_bytes());
    data.extend(b"data");
    data.extend(size.to_le_bytes());
    f.write_all(&data).map_err(err)
}
const N: usize = 1024;
fn decode(
    asset: Media,
    duration: f64,
    mut output: Option<(&mut File, f64, f64)>,
) -> Result<Vec<f32>> {
    let mut hint = Hint::new();
    hint.with_extension(asset.meta.name.rsplit('.').next().unwrap_or("wav"));
    let stream = MediaSourceStream::new(Box::new(Track { asset, at: 0 }), Default::default());
    let mut format = symphonia::default::get_probe()
        .format(&hint, stream, &Default::default(), &Default::default())
        .map_err(err)?
        .format;
    let track = format
        .default_track()
        .ok_or(crate::i18n::tr("Audio track not found"))?;
    let id = track.id;
    let mut decoder = symphonia::default::get_codecs()
        .make(&track.codec_params, &Default::default())
        .map_err(err)?;
    let mut peaks = vec![0f32; N];
    let (mut rate, mut channels, mut written, mut cursor) = (0, 0, 0u64, 0u64);
    let mut pcm = vec![];
    if let Some((file, _, _)) = &mut output {
        file.write_all(&[0; 44]).map_err(err)?;
    }
    loop {
        let packet = match format.next_packet() {
            Ok(p) => p,
            Err(DecodeError::IoError(e)) if e.kind() == io::ErrorKind::UnexpectedEof => break,
            Err(e) => return Err(err(e)),
        };
        if packet.track_id() != id {
            continue;
        }
        let buf = decoder.decode(&packet).map_err(err)?;
        let spec = *buf.spec();
        if rate == 0 {
            rate = spec.rate;
            channels = spec.channels.count();
        }
        if channels == 0
            || channels > 32
            || rate == 0
            || rate > 768000
            || spec.rate != rate
            || spec.channels.count() != channels
        {
            return Err(crate::i18n::tr("Unsupported audio format").into());
        }
        let mut samples = SampleBuffer::<f32>::new(buf.capacity() as u64, spec);
        samples.copy_interleaved_ref(buf);
        let frames = samples.len() / channels;
        let len = (duration * rate as f64).max(1.) as u64;
        let next = cursor + frames as u64;
        if let Some((file, start, end)) = &mut output {
            let first = (*start * rate as f64).round() as u64;
            let last = (*end * rate as f64).round() as u64;
            let from = cursor.max(first);
            let to = next.min(last);
            if to > from {
                pcm.clear();
                for &v in &samples.samples()
                    [(from - cursor) as usize * channels..(to - cursor) as usize * channels]
                {
                    pcm.extend(((v * 32768.).round() as i16).to_le_bytes());
                }
                written += pcm.len() as u64;
                if written > u32::MAX as u64 - 36 {
                    return Err(crate::i18n::tr("Audio clip exceeds the WAV size limit").into());
                }
                file.write_all(&pcm).map_err(err)?;
            }
            if next >= last {
                cursor = next;
                break;
            }
        } else {
            for (i, chunk) in samples.samples().chunks_exact(channels).enumerate() {
                let bin = (((cursor + i as u64) * N as u64) / len).min(N as u64 - 1) as usize;
                peaks[bin] = chunk.iter().fold(peaks[bin], |peak, x| peak.max(x.abs()));
            }
        }
        cursor = next;
    }
    if cursor == 0 {
        return Err(crate::i18n::tr("Could not load audio").into());
    }
    if let Some((file, _, _)) = output {
        if written == 0 {
            return Err(crate::i18n::tr("Invalid audio range").into());
        }
        header(file, rate, channels as u16, written as u32)?;
    }
    Ok(peaks)
}
fn media(lib: &Library, id: &str) -> Result<Media> {
    lib.assets
        .lock()
        .unwrap()
        .get(id)
        .filter(|m| mime(&m.meta.name).is_some_and(|s| s.starts_with("audio/")) && m.file.is_some())
        .cloned()
        .ok_or_else(|| crate::i18n::tr("Audio not found").into())
}
#[tauri::command]
pub async fn waveform(lib: State<'_, Library>, id: String, duration: f64) -> Result<Vec<f32>> {
    if !duration.is_finite() || duration <= 0. {
        return Err(crate::i18n::tr("Invalid audio duration").into());
    }
    let a = media(&lib, &id)?;
    tauri::async_runtime::spawn_blocking(move || decode(a, duration, None))
        .await
        .map_err(err)?
}
#[tauri::command]
pub async fn trim_audio(lib: State<'_, Library>, id: String, start: f64, end: f64) -> Result<Info> {
    if !start.is_finite() || !end.is_finite() || start < 0. || end <= start {
        return Err(crate::i18n::tr("Invalid audio range").into());
    }
    let a = media(&lib, &id)?;
    let result = tauri::async_runtime::spawn_blocking(move || -> Result<Media> {
        let name = crate::i18n::fill("{} Clip.wav", &[a.meta.name.rsplit_once('.').unwrap().0]);
        let mut out = tempfile::tempfile().map_err(err)?;
        decode(a, end, Some((&mut out, start, end)))?;
        Ok(Media {
            meta: Entry {
                name,
                size: out.metadata().map_err(err)?.len(),
                offset: None,
                path: None,
            },
            file: Some(std::sync::Arc::new(std::sync::Mutex::new(out))),
        })
    })
    .await
    .map_err(err)??;
    Ok(register(&lib, result))
}

#[test]
fn clip_embedded_pcm_only() {
    let mut f = tempfile::tempfile().unwrap();
    f.write_all(b"prefix").unwrap();
    let mut wav = tempfile::tempfile().unwrap();
    header(&wav, 8000, 1, 16000).unwrap();
    for i in 0..8000 {
        wav.write_all(
            &(if (2000..6000).contains(&i) {
                12345i16
            } else {
                0
            })
            .to_le_bytes(),
        )
        .unwrap();
    }
    wav.rewind().unwrap();
    io::copy(&mut wav, &mut f).unwrap();
    f.write_all(b"suffix").unwrap();
    let a = Media {
        meta: Entry {
            name: "test.wav".into(),
            offset: Some(6),
            path: None,
            size: 16044,
        },
        file: Some(std::sync::Arc::new(std::sync::Mutex::new(f))),
    };
    let peaks = decode(a.clone(), 1., None).unwrap();
    assert_eq!(peaks[0], 0.);
    assert!(peaks[500] > 0.3);
    assert_eq!(peaks[1023], 0.);
    let mut clip = tempfile::tempfile().unwrap();
    decode(a, 1., Some((&mut clip, 0.25, 0.75))).unwrap();
    clip.rewind().unwrap();
    let mut data = vec![];
    clip.read_to_end(&mut data).unwrap();
    assert_eq!(data.len(), 8044);
    assert!(data[44..]
        .chunks_exact(2)
        .all(|c| c == 12345i16.to_le_bytes()));
}
