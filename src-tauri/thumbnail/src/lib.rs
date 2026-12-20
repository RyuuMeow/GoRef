//! Explorer reads a bounded PNG from the stream, never the project's sources.
use std::{
    ffi::c_void,
    io::Cursor,
    ptr,
    sync::{
        atomic::{AtomicUsize, Ordering},
        OnceLock,
    },
};
use windows::Win32::{
    Foundation::{
        CLASS_E_CLASSNOTAVAILABLE, CLASS_E_NOAGGREGATION, E_FAIL, E_INVALIDARG, E_POINTER, S_FALSE,
        S_OK,
    },
    Graphics::Gdi::{
        CreateDIBSection, BITMAPINFO, BITMAPINFOHEADER, BI_RGB, DIB_RGB_COLORS, HBITMAP,
    },
    System::Com::{IClassFactory, IClassFactory_Impl, IStream, STREAM_SEEK_END, STREAM_SEEK_SET},
    UI::Shell::{
        IThumbnailProvider, IThumbnailProvider_Impl,
        PropertiesSystem::{IInitializeWithStream, IInitializeWithStream_Impl},
        WTSAT_ARGB, WTS_ALPHATYPE,
    },
};
use windows_core::{implement, IUnknown, Interface, Ref, Result, BOOL, GUID, HRESULT};

const CLASS: GUID = GUID::from_u128(0xc7be733b_8e44_474f_9f41_4bfb23da58e1);
static LIVE: AtomicUsize = AtomicUsize::new(0);
struct Lifetime;
impl Lifetime {
    fn new() -> Self {
        LIVE.fetch_add(1, Ordering::SeqCst);
        Self
    }
}
impl Drop for Lifetime {
    fn drop(&mut self) {
        LIVE.fetch_sub(1, Ordering::SeqCst);
    }
}

fn read_at(stream: &IStream, offset: u64, buf: &mut [u8]) -> Result<()> {
    let mut count = 0;
    unsafe {
        stream.Seek(
            offset.try_into().map_err(|_| E_FAIL)?,
            STREAM_SEEK_SET,
            None,
        )?;
        stream
            .Read(buf.as_mut_ptr().cast(), buf.len() as u32, Some(&mut count))
            .ok()?;
    }
    if count as usize != buf.len() {
        return Err(E_FAIL.into());
    }
    Ok(())
}

fn preview(stream: &IStream) -> Result<Vec<u8>> {
    let mut len = 0;
    let mut header = [0; 8];
    read_at(stream, 0, &mut header)?;
    if &header != b"GOREF01\n" {
        return Err(E_FAIL.into());
    }
    unsafe {
        stream.Seek(0, STREAM_SEEK_END, Some(&mut len))?;
    }
    let footer = len.checked_sub(8).ok_or(E_FAIL)?;
    read_at(stream, footer, &mut header)?;
    let manifest = u64::from_le_bytes(header);
    if manifest > 64 * 1024 * 1024 {
        return Err(E_FAIL.into());
    }
    let tag_pos = footer.checked_sub(manifest + 12).ok_or(E_FAIL)?;
    let mut tag = [0; 12];
    read_at(stream, tag_pos, &mut tag)?;
    if &tag[4..] != b"GRTN001\n" {
        return Err(E_FAIL.into());
    }
    let size = u32::from_le_bytes([tag[0], tag[1], tag[2], tag[3]]) as u64;
    if !(33..=1_100_000).contains(&size) || tag_pos < size + 8 {
        return Err(E_FAIL.into());
    }
    let mut data = vec![0; size as usize];
    read_at(stream, tag_pos - size, &mut data)?;
    Ok(data)
}

fn bitmap(data: &[u8], cx: u32) -> Result<HBITMAP> {
    // Limit both compressed data and decoder working memory for untrusted files.
    if cx == 0 {
        return Err(E_INVALIDARG.into());
    }
    let mut decoder = png::Decoder::new(Cursor::new(data));
    decoder.set_limits(png::Limits {
        bytes: 4 * 1024 * 1024,
    });
    decoder.set_ignore_text_chunk(true);
    decoder.set_ignore_iccp_chunk(true);
    let mut reader = decoder.read_info().map_err(|_| E_FAIL)?;
    let info = reader.info();
    if !(1..=512).contains(&info.width)
        || !(1..=512).contains(&info.height)
        || info.bit_depth != png::BitDepth::Eight
        || info.animation_control.is_some()
    {
        return Err(E_FAIL.into());
    }
    let channels = match info.color_type {
        png::ColorType::Rgba => 4,
        png::ColorType::Rgb => 3,
        _ => return Err(E_FAIL.into()),
    };
    let (sw, sh) = (info.width, info.height);
    let mut pixels = vec![0; (sw * sh) as usize * channels];
    reader.next_frame(&mut pixels).map_err(|_| E_FAIL)?;
    let longest = sw.max(sh);
    let scale = |n: u32| ((n * cx.min(longest) + longest / 2) / longest).max(1);
    let (w, h) = (scale(sw), scale(sh));
    let mut bgra = vec![0u8; (w * h * 4) as usize];
    // Average premultiplied components to preserve thin strokes at small icon sizes.
    for y in 0..h {
        for x in 0..w {
            let mut sums = [0u32; 4];
            let mut count = 0;
            for sy in y * sh / h..(y + 1) * sh / h {
                for sx in x * sw / w..(x + 1) * sw / w {
                    let j = ((sy * sw + sx) as usize) * channels;
                    let alpha = if channels == 4 {
                        pixels[j + 3] as u32
                    } else {
                        255
                    };
                    for k in 0..3 {
                        sums[k] += pixels[j + 2 - k] as u32 * alpha / 255
                    }
                    sums[3] += alpha;
                    count += 1;
                }
            }
            let i = ((y * w + x) * 4) as usize;
            for k in 0..4 {
                bgra[i + k] = (sums[k] / count) as u8;
            }
        }
    }
    let bmi = BITMAPINFO {
        bmiHeader: BITMAPINFOHEADER {
            biSize: std::mem::size_of::<BITMAPINFOHEADER>() as u32,
            biWidth: w as i32,
            biHeight: -(h as i32),
            biPlanes: 1,
            biBitCount: 32,
            biCompression: BI_RGB.0,
            ..Default::default()
        },
        ..Default::default()
    };
    let mut bits = ptr::null_mut();
    unsafe {
        let bmp = CreateDIBSection(None, &bmi, DIB_RGB_COLORS, &mut bits, None, 0)?;
        ptr::copy_nonoverlapping(bgra.as_ptr(), bits.cast(), bgra.len());
        Ok(bmp)
    }
}

#[implement(IThumbnailProvider, IInitializeWithStream)]
struct Handler {
    _life: Lifetime,
    png: OnceLock<Vec<u8>>,
}
impl IInitializeWithStream_Impl for Handler_Impl {
    fn Initialize(&self, stream: Ref<IStream>, _: u32) -> Result<()> {
        self.png
            .set(preview(stream.ok()?)?)
            .map_err(|_| E_FAIL.into())
    }
}
impl IThumbnailProvider_Impl for Handler_Impl {
    fn GetThumbnail(&self, cx: u32, out: *mut HBITMAP, alpha: *mut WTS_ALPHATYPE) -> Result<()> {
        if out.is_null() || alpha.is_null() {
            return Err(E_POINTER.into());
        }
        unsafe {
            *out = HBITMAP::default();
            *out = bitmap(self.png.get().ok_or(E_FAIL)?, cx)?;
            *alpha = WTSAT_ARGB;
        }
        Ok(())
    }
}
#[implement(IClassFactory)]
struct Factory {
    _life: Lifetime,
}
impl IClassFactory_Impl for Factory_Impl {
    fn CreateInstance(
        &self,
        outer: Ref<IUnknown>,
        iid: *const GUID,
        out: *mut *mut c_void,
    ) -> Result<()> {
        if iid.is_null() || out.is_null() {
            return Err(E_POINTER.into());
        }
        unsafe {
            *out = ptr::null_mut();
        }
        if !outer.is_null() {
            return Err(CLASS_E_NOAGGREGATION.into());
        }
        let h: IThumbnailProvider = Handler {
            _life: Lifetime::new(),
            png: OnceLock::new(),
        }
        .into();
        unsafe { h.query(iid, out).ok() }
    }
    fn LockServer(&self, lock: BOOL) -> Result<()> {
        if lock.as_bool() {
            LIVE.fetch_add(1, Ordering::SeqCst);
        } else {
            LIVE.fetch_sub(1, Ordering::SeqCst);
        }
        Ok(())
    }
}

#[no_mangle]
pub unsafe extern "system" fn DllGetClassObject(
    class: *const GUID,
    iid: *const GUID,
    out: *mut *mut c_void,
) -> HRESULT {
    if class.is_null() || iid.is_null() || out.is_null() {
        return E_POINTER;
    }
    *out = ptr::null_mut();
    if *class != CLASS {
        return CLASS_E_CLASSNOTAVAILABLE;
    }
    let factory: IClassFactory = Factory {
        _life: Lifetime::new(),
    }
    .into();
    factory.query(iid, out)
}
#[no_mangle]
pub extern "system" fn DllCanUnloadNow() -> HRESULT {
    if LIVE.load(Ordering::SeqCst) == 0 {
        S_OK
    } else {
        S_FALSE
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use windows::Win32::{
        Graphics::Gdi::{DeleteObject, GetObjectW, BITMAP},
        UI::Shell::SHCreateMemStream,
    };
    #[test]
    fn render_through_com() {
        let mut png = vec![];
        {
            let mut enc = png::Encoder::new(&mut png, 16, 8);
            enc.set_color(png::ColorType::Rgba);
            let mut w = enc.write_header().unwrap();
            w.write_image_data(&[255; 16 * 8 * 4]).unwrap();
        }
        let mut data = b"GOREF01\n".to_vec();
        data.extend(&png);
        data.extend((png.len() as u32).to_le_bytes());
        data.extend(b"GRTN001\n{}");
        data.extend(2u64.to_le_bytes());
        if let Some(path) = std::env::var_os("GOREF_FIXTURE") {
            data = std::fs::read(path).unwrap()
        }
        unsafe {
            let mut raw = ptr::null_mut();
            DllGetClassObject(&CLASS, &IClassFactory::IID, &mut raw)
                .ok()
                .unwrap();
            let factory = IClassFactory::from_raw(raw);
            let init: IInitializeWithStream = factory.CreateInstance(None).unwrap();
            let provider: IThumbnailProvider = init.cast().unwrap();
            drop(factory);
            assert_eq!(DllCanUnloadNow(), S_FALSE);
            let stream = SHCreateMemStream(Some(&data)).unwrap();
            init.Initialize(&stream, 0).unwrap();
            assert!(init.Initialize(&stream, 0).is_err());
            for size in [16u32, 64, 256, 512] {
                let mut bitmap = HBITMAP::default();
                let mut alpha = WTS_ALPHATYPE::default();
                provider
                    .GetThumbnail(size, &mut bitmap, &mut alpha)
                    .unwrap();
                let mut desc = BITMAP::default();
                assert_ne!(
                    GetObjectW(
                        bitmap.into(),
                        std::mem::size_of::<BITMAP>() as i32,
                        Some((&mut desc as *mut BITMAP).cast())
                    ),
                    0
                );
                assert!(
                    desc.bmWidth > 0
                        && desc.bmHeight > 0
                        && desc.bmWidth.max(desc.bmHeight) <= size as i32
                );
                assert_eq!(alpha, WTSAT_ARGB);
                println!("{} x {}", desc.bmWidth, desc.bmHeight);
                DeleteObject(bitmap.into()).ok().unwrap();
            }
            drop(provider);
            drop(init);
            assert_eq!(DllCanUnloadNow(), S_OK);
        }
    }
    #[test]
    fn invalid_or_legacy() {
        for data in [
            b"GOREF01\n{}\x02\0\0\0\0\0\0\0".as_slice(),
            b"GOREF01\n\xff\xff\xff\xff\xff\xff\xff\xff",
            b"GOREF01\n\xff\xff\xff\xffGRTN001\n{}\x02\0\0\0\0\0\0\0",
        ] {
            let s = unsafe { SHCreateMemStream(Some(data)).unwrap() };
            assert!(preview(&s).is_err());
        }
        assert!(bitmap(b"not a PNG", 64).is_err());
    }
}
