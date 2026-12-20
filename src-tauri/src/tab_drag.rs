//! Non-activating drag visuals. Windows keeps moving the real sheet; neither the
//! mouse capture nor its coordinates change when we substitute the small tab.
use crate::{
    err,
    overlay::{text, Surface, Window},
    Result,
};
use serde::Deserialize;
use std::{
    ptr::null_mut,
    sync::Mutex,
    time::{Duration, Instant},
};
use tauri::{ipc::Channel, Manager, WebviewWindow};
use windows_sys::Win32::{
    Foundation::{HWND, POINT, RECT, SIZE},
    Graphics::Gdi::*,
    Storage::Xps::{PrintWindow, PW_CLIENTONLY},
    UI::{
        HiDpi::{GetDpiForMonitor, GetDpiForWindow, MDT_EFFECTIVE_DPI},
        Input::KeyboardAndMouse::{GetAsyncKeyState, VK_ESCAPE, VK_LBUTTON, VK_RBUTTON},
        WindowsAndMessaging::*,
    },
};

#[cfg(test)]
mod tests;

#[derive(Deserialize)]
pub struct Badge {
    title: String,
    dirty: bool,
    pinned: bool,
    accent: u32,
    light: bool,
    width: f64,
    grip: [f64; 2],
    animate: bool,
}
impl Badge {
    fn origin(&self, p: POINT, w: i32, title_height: i32) -> POINT {
        POINT {
            x: p.x - (self.grip[0] * w as f64).round() as i32,
            y: p.y - (self.grip[1] * title_height as f64).round() as i32,
        }
    }
    unsafe fn paint(&self, dpi: u32) -> Result<(Surface, i32)> {
        let px = |v: i32| (v as f64 * dpi as f64 / 96.).round() as i32;
        let (w, h, m) = (px(self.width.round() as i32), px(28), px(8));
        let mut canvas = Surface::new(w + 2 * m, h + 2 * m)?;
        let (fill, edge, fg, sub) = if self.light {
            (0xfafafa, 0xcdd2d7, 0x24262c, 0x565e69)
        } else {
            (0x242529, 0x414348, 0xeceef1, 0xb7bac3)
        };
        canvas.base(m, px(5), fill, edge);
        let accent = self.accent & 0xffffff;
        canvas.rect(m + px(5), m + h - px(2), w - px(10), px(2), 0, accent);
        let mut left = m + px(10);
        if self.pinned {
            canvas.icon("pin", left, m + px(8), px(12), accent);
            left += px(17);
        }
        canvas.icon("close", m + w - px(20), m + px(7), px(14), sub);
        let dc = canvas.dc;
        SetBkMode(dc, TRANSPARENT as _);
        let font = CreateFontW(
            -px(12),
            0,
            0,
            0,
            400,
            0,
            0,
            0,
            DEFAULT_CHARSET as _,
            0,
            0,
            ANTIALIASED_QUALITY as _,
            0,
            windows_sys::w!("Segoe UI"),
        );
        let old = SelectObject(dc, font);
        let label: Vec<_> = self.title.encode_utf16().take(256).collect();
        let mut bounds = RECT {
            left,
            top: m + px(2),
            right: m + w - px(if self.dirty { 37 } else { 26 }),
            bottom: m + h - px(2),
        };
        text(dc, &label, bounds, fg, false);
        if self.dirty {
            let mut extent = SIZE::default();
            GetTextExtentPoint32W(dc, label.as_ptr(), label.len() as _, &mut extent);
            bounds.left = (left + extent.cx).min(bounds.right) + px(4);
            bounds.right = m + w - px(21);
            text(dc, &[42], bounds, accent, false);
        }
        SelectObject(dc, old);
        DeleteObject(font);
        GdiFlush();
        let stride = canvas.w;
        let pixels = canvas.pixels();
        for y in m + px(2)..m + h - px(2) {
            for x in left..m + w - px(20) {
                pixels[(y * stride + x) as usize] |= 0xff000000
            }
        }
        Ok((canvas, m))
    }
}
unsafe fn popup() -> Result<Window> {
    Window::popup(null_mut(), WS_EX_TRANSPARENT | WS_EX_TOPMOST)
}
unsafe fn present(
    window: &Window,
    canvas: &Surface,
    origin: POINT,
    opacity: u8,
    per_pixel: bool,
) -> Result<()> {
    let blend = BLENDFUNCTION {
        BlendOp: AC_SRC_OVER as _,
        BlendFlags: 0,
        SourceConstantAlpha: opacity,
        AlphaFormat: if per_pixel { AC_SRC_ALPHA as _ } else { 0 },
    };
    if UpdateLayeredWindow(
        window.0,
        null_mut(),
        &origin,
        &SIZE {
            cx: canvas.w,
            cy: canvas.h,
        },
        canvas.dc,
        &POINT::default(),
        0,
        &blend,
        ULW_ALPHA,
    ) == 0
    {
        return Err(err(std::io::Error::last_os_error()));
    }
    if IsWindowVisible(window.0) == 0 {
        ShowWindow(window.0, SW_SHOWNOACTIVATE);
    }
    Ok(())
}

// Keep the OS move loop, normal size, maximize state and drag offset intact.
// Restore even on Escape, a failed transfer, or a lost WebView.
struct Mask(HWND);
impl Mask {
    unsafe fn begin(hwnd: HWND) -> Option<Self> {
        let style = GetWindowLongW(hwnd, GWL_EXSTYLE);
        if style & WS_EX_LAYERED as i32 != 0 {
            return None;
        }
        SetWindowLongW(hwnd, GWL_EXSTYLE, style | WS_EX_LAYERED as i32);
        let mask = Self(hwnd);
        (SetLayeredWindowAttributes(hwnd, 0, 1, LWA_ALPHA) != 0).then_some(mask)
    }
}
impl Drop for Mask {
    fn drop(&mut self) {
        unsafe {
            if IsWindow(self.0) != 0 {
                SetLayeredWindowAttributes(self.0, 0, 255, LWA_ALPHA);
                let style = GetWindowLongW(self.0, GWL_EXSTYLE);
                SetWindowLongW(self.0, GWL_EXSTYLE, style & !(WS_EX_LAYERED as i32));
                RedrawWindow(
                    self.0,
                    std::ptr::null(),
                    null_mut(),
                    RDW_INVALIDATE | RDW_FRAME | RDW_ALLCHILDREN,
                );
            }
        }
    }
}

// Capture only our own client, once per approach. No desktop pixels, no disk,
// and no WebView resize/reflow while shrinking or reversing the animation.
unsafe fn snapshot(hwnd: HWND) -> Option<Surface> {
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

struct Preview {
    sheet: Window,
    tab: Window,
    badge: Badge,
    chip: Option<(Surface, i32)>,
    dpi: u32,
    photo: Option<Surface>,
    mask: Option<Mask>,
    progress: f64,
}
impl Preview {
    unsafe fn new(badge: Badge) -> Result<Self> {
        Ok(Self {
            sheet: popup()?,
            tab: popup()?,
            badge,
            chip: None,
            dpi: 0,
            photo: None,
            mask: None,
            progress: 0.,
        })
    }
    unsafe fn frame(
        &mut self,
        source: Option<HWND>,
        pos: POINT,
        dpi: u32,
        inside: bool,
        elapsed: f64,
    ) -> Result<()> {
        let dpi = dpi.clamp(96, 480);
        let unchanged_dpi = self.dpi == dpi;
        if inside && self.progress == 0. {
            if let Some(hwnd) = source {
                if self.badge.animate && elapsed < 0.15 {
                    self.photo = snapshot(hwnd)
                }
                self.mask = Mask::begin(hwnd);
            }
        }
        let animate = source.is_some() && self.photo.is_some() && self.badge.animate;
        let previous = self.progress;
        self.progress = step(previous, inside, if animate { elapsed } else { 1. });
        if self.progress == 0. {
            if previous > 0. {
                self.mask = None;
                ShowWindow(self.tab.0, SW_HIDE);
                ShowWindow(self.sheet.0, SW_HIDE);
                self.photo = None;
            }
            return Ok(());
        }
        if self.dpi != dpi {
            self.chip = Some(self.badge.paint(dpi)?);
            self.dpi = dpi;
        }
        let (chip, m) = self.chip.as_ref().unwrap();
        let (tw, th) = (chip.w - 2 * m, chip.h - 2 * m);
        let t = self.progress;
        let f = t * t * (3. - 2. * t);
        // Scale the window around its title-bar grip, then resolve the text
        // at the destination monitor's full DPI over the last part of the fold.
        let mix = ((f - 0.54) / 0.46).clamp(0., 1.);
        if let Some(s) = self.photo.as_ref().filter(|_| t < 1.) {
            let w = lerp(s.w, tw, f);
            let h = lerp(s.h, th, f);
            let scaled = Surface::new(w, h)?;
            SetStretchBltMode(scaled.dc, COLORONCOLOR);
            StretchBlt(scaled.dc, 0, 0, w, h, s.dc, 0, 0, s.w, s.h, SRCCOPY);
            present(
                &self.sheet,
                &scaled,
                self.badge.origin(pos, w, th),
                ((1. - mix) * 255.) as u8,
                false,
            )?;
        } else if previous < 1. {
            ShowWindow(self.sheet.0, SW_HIDE);
        }
        let p = self.badge.origin(pos, tw, th);
        let origin = POINT {
            x: p.x - m,
            y: p.y - m,
        };
        if t == 1. && previous == 1. && unchanged_dpi {
            // Move the compositor surface without copying its pixels again.
            SetWindowPos(
                self.tab.0,
                null_mut(),
                origin.x,
                origin.y,
                0,
                0,
                SWP_NOACTIVATE | SWP_NOSIZE | SWP_NOZORDER,
            );
            return Ok(());
        }
        present(&self.tab, chip, origin, (mix * 255.) as u8, true)
    }
}
fn step(t: f64, inside: bool, elapsed: f64) -> f64 {
    (t + if inside {
        elapsed / 0.15
    } else {
        -elapsed / 0.13
    })
    .clamp(0., 1.)
}
fn lerp(a: i32, b: i32, t: f64) -> i32 {
    (a as f64 + (b - a) as f64 * t).round() as i32
}

unsafe fn dock_at(main: HWND, mut p: POINT) -> Option<f64> {
    if IsWindowVisible(main) == 0 || IsIconic(main) != 0 {
        return None;
    }
    let mut rect = RECT::default();
    if GetClientRect(main, &mut rect) == 0 || ScreenToClient(main, &mut p) == 0 {
        return None;
    }
    let scale = GetDpiForWindow(main).max(96) as f64 / 96.;
    (p.x >= 0 && p.x < rect.right && p.y >= 0 && (p.y as f64) < 60. * scale)
        .then_some(p.x as f64 / scale)
}
static ACTIVE: Mutex<Option<String>> = Mutex::new(None);
type Updates = Channel<(bool, Option<f64>)>;
unsafe fn track(id: &str, source: HWND, main: HWND, badge: Badge, updates: &Updates) -> Result<()> {
    let moving = source != main;
    let mut preview = Preview::new(badge)?;
    let mut last_x = None;
    let mut previous = Instant::now();
    let mut monitor = null_mut();
    let mut dpi = 96;
    let mut last_pos = None;
    let mut msg = MSG::default();
    loop {
        while PeekMessageW(&mut msg, null_mut(), 0, 0, PM_REMOVE) != 0 {
            TranslateMessage(&msg);
            DispatchMessageW(&msg);
        }
        if IsWindow(source) == 0
            || IsWindow(main) == 0
            || (moving && GetForegroundWindow() != source)
            || GetAsyncKeyState(VK_ESCAPE as i32) < 0
            || ACTIVE.lock().unwrap().as_deref() != Some(id)
        {
            break;
        }
        let mut p = POINT::default();
        if GetCursorPos(&mut p) == 0 {
            break;
        }
        let x = if moving { dock_at(main, p) } else { None };
        let inside = !moving || x.is_some();
        let primary_button = if GetSystemMetrics(SM_SWAPBUTTON) != 0 {
            VK_RBUTTON
        } else {
            VK_LBUTTON
        };
        let down = GetAsyncKeyState(primary_button as i32) < 0;
        if !down && (!moving || !inside) {
            break;
        }
        let m = MonitorFromPoint(p, MONITOR_DEFAULTTONEAREST);
        if monitor != m {
            monitor = m;
            let mut y = 0;
            if GetDpiForMonitor(m, MDT_EFFECTIVE_DPI, &mut dpi, &mut y) < 0 {
                dpi = GetDpiForWindow(source)
            }
        }
        if last_x != x {
            updates.send((false, x)).map_err(err)?;
            last_x = x;
        }
        let now = Instant::now();
        let dt = (now - previous).as_secs_f64().clamp(0.001, 0.032);
        previous = now;
        if last_pos != Some((p.x, p.y)) || preview.progress != if inside { 1. } else { 0. } || !down
        {
            preview.frame(
                moving.then_some(source),
                p,
                dpi,
                inside,
                if down { dt } else { 1. },
            )?;
            last_pos = Some((p.x, p.y));
        }
        if !down {
            updates.send((true, x)).map_err(err)?;
            // Hold the chip during the hand-off; never flash the full window
            // between button-up and the main window accepting the project.
            let limit = Instant::now() + Duration::from_millis(900);
            while IsWindow(source) != 0
                && Instant::now() < limit
                && ACTIVE.lock().unwrap().as_deref() == Some(id)
            {
                std::thread::sleep(Duration::from_millis(8));
            }
            return Ok(());
        }
        MsgWaitForMultipleObjects(0, std::ptr::null(), 0, 8, QS_ALLINPUT);
    }
    Ok(())
}

#[tauri::command]
pub fn end_tab_drag(id: String) {
    let mut active = ACTIVE.lock().unwrap();
    if active.as_ref() == Some(&id) {
        *active = None
    }
}
#[tauri::command]
pub fn tab_drag(
    window: WebviewWindow,
    id: String,
    mut badge: Badge,
    updates: Updates,
) -> Result<()> {
    let main = window.get_webview_window("main").ok_or("window")?;
    if window.label() != "main" && !window.label().starts_with("sheet-") {
        return Err("window".into());
    }
    let hwnd = window.hwnd().map_err(err)?.0 as usize;
    let primary = main.hwnd().map_err(err)?.0 as usize;
    badge.width = badge.width.clamp(108., 212.);
    badge.grip = badge.grip.map(|x| x.clamp(0., 1.));
    *ACTIVE.lock().unwrap() = Some(id.clone());
    std::thread::Builder::new()
        .name("tab-drag".into())
        .spawn(move || unsafe {
            if let Err(error) = track(&id, hwnd as HWND, primary as HWND, badge, &updates) {
                eprintln!("Tab preview: {error}");
            }
            let _ = updates.send((true, None));
            end_tab_drag(id);
        })
        .map_err(err)?;
    Ok(())
}
