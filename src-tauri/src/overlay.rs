//! Shared per-pixel alpha surfaces for Win32 menus and drag previews.
use crate::project::Result;
use std::{
    mem::size_of,
    ptr::{null, null_mut},
};
use windows_sys::Win32::{
    Foundation::{HWND, RECT},
    Graphics::Gdi::*,
    Storage::Xps::{PrintWindow, PW_CLIENTONLY},
    UI::WindowsAndMessaging::*,
};
pub(crate) struct Window(pub HWND);
impl Window {
    pub unsafe fn new(owner: HWND) -> Result<Self> {
        Self::popup(owner, 0)
    }
    pub unsafe fn popup(owner: HWND, extra: u32) -> Result<Self> {
        let h = CreateWindowExW(
            WS_EX_NOACTIVATE | WS_EX_TOOLWINDOW | WS_EX_LAYERED | extra,
            windows_sys::w!("STATIC"),
            null(),
            WS_POPUP,
            0,
            0,
            0,
            0,
            owner,
            null_mut(),
            null_mut(),
            null(),
        );
        if h.is_null() {
            Err(crate::i18n::tr("Could not create menu window").into())
        } else {
            Ok(Self(h))
        }
    }
}
impl Drop for Window {
    fn drop(&mut self) {
        unsafe {
            DestroyWindow(self.0);
        }
    }
}
const ICONS: &[u8] = include_bytes!("../icons/lucide.mask");

// Capture only our own client, without reading the desktop or changing window size.
pub(crate) unsafe fn snapshot(hwnd: HWND) -> Option<Surface> {
    let mut r = RECT::default();
    if GetClientRect(hwnd, &mut r) == 0
        || r.right <= 0
        || r.bottom <= 0
        || i64::from(r.right) * i64::from(r.bottom) > 16_777_216
    {
        return None;
    }
    let mut s = Surface::new(r.right, r.bottom).ok()?;
    if PrintWindow(hwnd, s.dc, PW_RENDERFULLCONTENT | PW_CLIENTONLY) == 0 {
        return None;
    }
    GdiFlush();
    let pixels = s.pixels();
    let color = pixels[0] & 0xffffff;
    if pixels.iter().step_by(137).all(|c| c & 0xffffff == color) {
        return None;
    }
    Some(s)
}

// Transfer one top-down BGRA frame in memory per eyedropper gesture.
// Only editor windows can request their own pixels.
#[tauri::command]
pub async fn sample_window(window: tauri::WebviewWindow) -> Result<tauri::ipc::Response> {
    if window.label() != "main" && !window.label().starts_with("sheet-") {
        return Err("window".into());
    }
    let hwnd = window.hwnd().map_err(crate::err)?.0 as HWND;
    let mut frame = unsafe { snapshot(hwnd) }.ok_or("capture")?;
    let mut data = Vec::with_capacity(8 + (frame.w * frame.h) as usize * 4);
    data.extend_from_slice(&frame.w.to_le_bytes());
    data.extend_from_slice(&frame.h.to_le_bytes());
    for pixel in frame.pixels() {
        data.extend_from_slice(&pixel.to_le_bytes());
    }
    Ok(tauri::ipc::Response::new(data))
}

pub(crate) struct Surface {
    pub dc: HDC,
    bitmap: HBITMAP,
    old: HGDIOBJ,
    bits: *mut u32,
    pub w: i32,
    pub h: i32,
}
impl Drop for Surface {
    fn drop(&mut self) {
        unsafe {
            SelectObject(self.dc, self.old);
            DeleteObject(self.bitmap);
            DeleteDC(self.dc);
        }
    }
}
impl Surface {
    pub unsafe fn new(w: i32, h: i32) -> Result<Self> {
        let dc = CreateCompatibleDC(null_mut());
        if dc.is_null() {
            return Err(crate::i18n::tr("Could not draw menu").into());
        }
        let mut info = BITMAPINFO::default();
        info.bmiHeader = BITMAPINFOHEADER {
            biSize: size_of::<BITMAPINFOHEADER>() as _,
            biWidth: w,
            biHeight: -h,
            biPlanes: 1,
            biBitCount: 32,
            ..Default::default()
        };
        let mut bits = null_mut();
        let bitmap = CreateDIBSection(dc, &info, DIB_RGB_COLORS, &mut bits, null_mut(), 0);
        if bitmap.is_null() {
            DeleteDC(dc);
            return Err(crate::i18n::tr("Could not draw menu").into());
        }
        Ok(Self {
            dc,
            bitmap,
            old: SelectObject(dc, bitmap),
            bits: bits.cast(),
            w,
            h,
        })
    }
    pub fn pixels(&mut self) -> &mut [u32] {
        unsafe { std::slice::from_raw_parts_mut(self.bits, (self.w * self.h) as usize) }
    }
    pub fn base(&mut self, m: i32, r: i32, fill: u32, edge: u32) {
        let (w, h) = (self.w, self.h);
        let pixels = self.pixels();
        // A single premultiplied surface includes the rounded frame and shadow.
        for y in 0..h {
            for x in 0..w {
                let u = (m + r - x.min(w - 1 - x)) as f32 - 0.5;
                let v = (m + r - y.min(h - 1 - y)) as f32 - 0.5;
                let dist = u.max(0.).hypot(v.max(0.)) + u.max(v).min(0.) - r as f32;
                let i = (y * w + x) as usize;
                let a = (0.5 - dist).clamp(0., 1.);
                let shadow = 0.28 * (1. - dist.max(0.) / m as f32).clamp(0., 1.).powi(2);
                let rgb = mix(edge, fill, ((-0.5 - dist).clamp(0., 1.) * 255.) as u32);
                pixels[i] = mix(0, rgb, (a * 255.) as u32)
                    | ((((a + shadow * (1. - a)) * 255.) as u32) << 24);
            }
        }
    }
    pub fn rect(&mut self, x: i32, y: i32, w: i32, h: i32, r: i32, color: u32) {
        let stride = self.w;
        let p = self.pixels();
        for j in 0..h {
            for i in 0..w {
                let u = (r - i.min(w - 1 - i)).max(0) as f32;
                let v = (r - j.min(h - 1 - j)).max(0) as f32;
                let a = if r == 0 {
                    255
                } else {
                    ((r as f32 + 0.5 - u.hypot(v)).clamp(0., 1.) * 255.) as u32
                };
                let k = ((y + j) * stride + x + i) as usize;
                p[k] = 0xff000000 | mix(p[k], color, a);
            }
        }
    }
    pub fn icon(&mut self, key: &str, x: i32, y: i32, n: i32, color: u32) {
        let Some(slot) = ICONS
            .chunks_exact(4120)
            .find(|v| v[..24].split(|b| *b == 0).next() == Some(key.as_bytes()))
        else {
            return;
        };
        let stride = self.w;
        let p = self.pixels();
        for j in 0..n {
            for i in 0..n {
                let mut sum = 0u32;
                let mut count = 0;
                for v in j * 64 / n..((j + 1) * 64 / n).max(j * 64 / n + 1) {
                    for u in i * 64 / n..((i + 1) * 64 / n).max(i * 64 / n + 1) {
                        sum += slot[24 + (v * 64 + u) as usize] as u32;
                        count += 1;
                    }
                }
                let k = ((y + j) * stride + x + i) as usize;
                p[k] = 0xff000000 | mix(p[k], color, sum / count);
            }
        }
    }
}
pub(crate) fn mix(a: u32, b: u32, t: u32) -> u32 {
    let chan = |s: u32| ((((a >> s) & 255) * (255 - t) + ((b >> s) & 255) * t + 127) / 255) << s;
    chan(0) | chan(8) | chan(16)
}
pub(crate) unsafe fn text(dc: HDC, value: &[u16], mut r: RECT, c: u32, right: bool) {
    if value.is_empty() {
        return;
    }
    SetTextColor(dc, (c & 255) << 16 | (c & 0xff00) | ((c >> 16) & 255));
    DrawTextW(
        dc,
        value.as_ptr(),
        value.len() as _,
        &mut r,
        DT_NOPREFIX
            | DT_VCENTER
            | DT_SINGLELINE
            | DT_END_ELLIPSIS
            | if right { DT_RIGHT } else { DT_LEFT },
    );
}
