use super::*;
use windows::core::{w, Result as WinResult};
use windows::Win32::Graphics::{
    Direct2D::{Common::*, *},
    DirectWrite::*,
    Dxgi::Common::DXGI_FORMAT_B8G8R8A8_UNORM,
};
type Label<'a> = (&'a Row, RECT, u32, u32);

// Reuse the factories, fonts and the DC target across hover changes. All
// measurements are in physical pixels, at the DPI of the owning window.
pub(super) struct Typography {
    write: IDWriteFactory,
    name: IDWriteTextFormat,
    key: IDWriteTextFormat,
    target: ID2D1DCRenderTarget,
    white: ID2D1SolidColorBrush,
}
impl Typography {
    pub(super) unsafe fn new(scale: f32) -> WinResult<Self> {
        let d2d: ID2D1Factory = D2D1CreateFactory(D2D1_FACTORY_TYPE_SINGLE_THREADED, None)?;
        let write: IDWriteFactory = DWriteCreateFactory(DWRITE_FACTORY_TYPE_SHARED)?;
        let target = d2d.CreateDCRenderTarget(&D2D1_RENDER_TARGET_PROPERTIES {
            r#type: D2D1_RENDER_TARGET_TYPE_SOFTWARE,
            pixelFormat: D2D1_PIXEL_FORMAT {
                format: DXGI_FORMAT_B8G8R8A8_UNORM,
                alphaMode: D2D1_ALPHA_MODE_IGNORE,
            },
            dpiX: 96.,
            dpiY: 96.,
            ..Default::default()
        })?;
        target.SetTextAntialiasMode(D2D1_TEXT_ANTIALIAS_MODE_GRAYSCALE);
        let white = target.CreateSolidColorBrush(
            &D2D1_COLOR_F {
                r: 1.,
                g: 1.,
                b: 1.,
                a: 1.,
            },
            None,
        )?;
        let format = |font: windows_core::PCWSTR, size: f32| -> WinResult<IDWriteTextFormat> {
            let f = write.CreateTextFormat(
                font,
                None,
                DWRITE_FONT_WEIGHT_NORMAL,
                DWRITE_FONT_STYLE_NORMAL,
                DWRITE_FONT_STRETCH_NORMAL,
                size * scale,
                w!("zh-TW"),
            )?;
            f.SetParagraphAlignment(DWRITE_PARAGRAPH_ALIGNMENT_CENTER)?;
            f.SetWordWrapping(DWRITE_WORD_WRAPPING_NO_WRAP)?;
            let trim = write.CreateEllipsisTrimmingSign(&f)?;
            f.SetTrimming(
                &DWRITE_TRIMMING {
                    granularity: DWRITE_TRIMMING_GRANULARITY_CHARACTER,
                    ..Default::default()
                },
                &trim,
            )?;
            Ok(f)
        };
        let name = format(w!("Microsoft JhengHei UI"), 14.)?;
        let key = format(w!("Segoe UI"), 13.)?;
        key.SetTextAlignment(DWRITE_TEXT_ALIGNMENT_TRAILING)?;
        Ok(Self {
            write,
            name,
            key,
            target,
            white,
        })
    }
    unsafe fn width(&self, text: &[u16]) -> WinResult<i32> {
        let layout = self
            .write
            .CreateTextLayout(text, &self.name, 1_000_000., 1024.)?;
        let mut metrics = DWRITE_TEXT_METRICS::default();
        layout.GetMetrics(&mut metrics)?;
        Ok(metrics.width.ceil() as i32)
    }
    unsafe fn draw(&self, canvas: &mut Surface, s: &Style, labels: &[Label]) -> WinResult<()> {
        // Keep text coverage separate from the layered window. Subpixel color
        // fringes and the DC target's opaque alpha must not reach its shadow.
        let (w, h) = (canvas.w, canvas.h);
        let mut mask = Surface::new(w, h).map_err(|_| windows_core::Error::from_thread())?;
        let mut runs = Vec::with_capacity(labels.len() * 2);
        for &(row, mut rect, fg, sub) in labels {
            if row.branch {
                rect.right -= s.px(20)
            }
            if !row.hint.is_empty() {
                let layout = self.write.CreateTextLayout(
                    &row.hint,
                    &self.key,
                    w as f32,
                    rect.bottom as f32,
                )?;
                let mut metrics = DWRITE_TEXT_METRICS::default();
                layout.GetMetrics(&mut metrics)?;
                let left = (rect.right - metrics.width.ceil() as i32 - s.px(2)).max(rect.left);
                runs.push((&row.hint, &self.key, RECT { left, ..rect }, sub));
                rect.right = left - s.px(6)
            }
            if row.natural_width.get().is_none() {
                let _ = row.natural_width.set(self.width(&row.label)?);
            }
            row.clipped.set(
                row.natural_width
                    .get()
                    .is_some_and(|n| *n > rect.right - rect.left),
            );
            if rect.right > rect.left {
                runs.push((&row.label, &self.name, rect, fg))
            }
        }
        let target = &self.target;
        target.BindDC(
            windows::Win32::Graphics::Gdi::HDC(mask.dc),
            &windows::Win32::Foundation::RECT {
                left: 0,
                top: 0,
                right: w,
                bottom: h,
            },
        )?;
        target.BeginDraw();
        target.Clear(Some(&D2D1_COLOR_F {
            r: 0.,
            g: 0.,
            b: 0.,
            a: 1.,
        }));
        for &(value, format, r, _) in &runs {
            let bounds = D2D_RECT_F {
                left: r.left as f32,
                top: r.top as f32,
                right: r.right as f32,
                bottom: r.bottom as f32,
            };
            target.DrawText(
                value,
                format,
                &bounds,
                &self.white,
                D2D1_DRAW_TEXT_OPTIONS_CLIP,
                DWRITE_MEASURING_MODE_NATURAL,
            );
        }
        target.EndDraw(None, None)?;
        GdiFlush();
        let pixels = canvas.pixels();
        let alpha = mask.pixels();
        for (_, _, r, fg) in runs {
            for y in r.top..r.bottom {
                for k in (y * w + r.left) as usize..(y * w + r.right) as usize {
                    let t = alpha[k] & 255;
                    if t != 0 {
                        pixels[k] = 0xff000000 | mix(pixels[k], fg, t)
                    }
                }
            }
        }
        Ok(())
    }
}
const ICONS: &[u8] = include_bytes!("../../icons/lucide.mask");

struct Surface {
    dc: HDC,
    bitmap: HBITMAP,
    old: HGDIOBJ,
    bits: *mut u32,
    w: i32,
    h: i32,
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
    unsafe fn new(w: i32, h: i32) -> Result<Self> {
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
    fn pixels(&mut self) -> &mut [u32] {
        unsafe { std::slice::from_raw_parts_mut(self.bits, (self.w * self.h) as usize) }
    }
    fn base(&mut self, m: i32, r: i32, fill: u32, edge: u32) {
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
    fn rect(&mut self, x: i32, y: i32, w: i32, h: i32, r: i32, color: u32) {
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
    fn icon(&mut self, key: &str, x: i32, y: i32, n: i32, color: u32) {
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
fn mix(a: u32, b: u32, t: u32) -> u32 {
    let chan = |s: u32| ((((a >> s) & 255) * (255 - t) + ((b >> s) & 255) * t + 127) / 255) << s;
    chan(0) | chan(8) | chan(16)
}
unsafe fn text(dc: HDC, value: &[u16], mut r: RECT, c: u32, right: bool) {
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
pub(super) fn paint(hwnd: HWND, s: &Style, panel: &Panel) -> Result<()> {
    let px = |n| s.px(n);
    let m = px(8);
    let b = panel.bounds;
    let w = b.right - b.left + 2 * m;
    let h = b.bottom - b.top + 2 * m;
    if w < px(96) || h < px(24) {
        return Err(crate::i18n::tr("Not enough room for the menu").into());
    }
    let (base, edge, fg, sub, muted, hover, danger) = if s.light {
        (
            0xfafafa, 0xd5d7dc, 0x24262c, 0x575e68, 0x9a9fa8, 0xe4e9ee, 0xc33731,
        )
    } else {
        (
            0x242529, 0x414348, 0xeceef1, 0xb7bac3, 0x777b84, 0x393c41, 0xff8179,
        )
    };
    let mut canvas = unsafe { Surface::new(w, h)? };
    canvas.base(m, px(7), base, edge);
    let size = px(16);
    let mut labels = vec![];
    for (id, top) in panel.visible(s) {
        let row = &s.rows[id];
        let hot = panel.hot == Some(id);
        let y = top + m;
        let height = s.height(id);
        let mid = y + height / 2;
        if row.separator {
            canvas.rect(m + px(9), mid, w - 2 * (m + px(9)), 1, 0, edge);
            continue;
        }
        if hot {
            canvas.rect(m + px(4), y, w - 2 * (m + px(4)), height, px(4), hover)
        }
        let c = if !row.enabled {
            muted
        } else if row.danger {
            danger
        } else {
            fg
        };
        let secondary = if row.enabled { sub } else { muted };
        let icon = if !row.enabled {
            muted
        } else if row.danger {
            danger
        } else if hot || row.checked {
            s.accent
        } else {
            sub
        };
        canvas.icon(
            if row.checked { "check" } else { &row.glyph },
            m + px(11),
            mid - size / 2,
            size,
            icon,
        );
        if row.branch {
            canvas.icon("chevron", w - m - px(25), mid - size / 2, size, secondary)
        }
        let rect = RECT {
            left: m + px(35),
            top: y,
            right: w - m - px(12),
            bottom: y + height,
        };
        labels.push((row, rect, c, secondary));
    }
    if panel.visible(s).count() < panel.ids.len() {
        let usable = h - 2 * (m + px(6));
        let n = panel.ids.len() as i32;
        let pos = usable * panel.first as i32 / n;
        let len = (usable * panel.visible(s).count() as i32 / n)
            .max(px(6))
            .min(usable - pos);
        canvas.rect(w - m - px(4), m + px(6) + pos, px(2), len, 0, muted)
    }
    present(hwnd, s, b, canvas, labels)
}

pub(super) fn tip(hwnd: HWND, s: &Style, work: RECT, anchor: RECT, id: usize) -> Result<()> {
    let px = |n| s.px(n);
    let pad = px(9);
    let m = px(8);
    let max_width = px(448).min(work.right - work.left - 2 * pad - 2 * m);
    let max_lines = ((work.bottom - work.top - px(10)) / px(20)).max(1) as usize;
    let mut text = String::from_utf16_lossy(&s.rows[id].label);
    if !s.rows[id].hint.is_empty() {
        text.push_str("    ");
        text.push_str(&String::from_utf16_lossy(&s.rows[id].hint));
    }
    let measure = |line: &[u16]| {
        s.typography
            .as_ref()
            .and_then(|font| unsafe { font.width(line).ok() })
            .unwrap_or_else(|| line.len() as i32 * px(15))
    };
    let mut lines = vec![];
    let mut used = 0;
    // Split long filenames by character, never inside a UTF-16 surrogate pair.
    let mut chars = text.chars().peekable();
    while chars.peek().is_some() && lines.len() < max_lines {
        let mut label = Vec::new();
        let mut width = 0;
        while let Some(&c) = chars.peek() {
            let old = label.len();
            label.extend_from_slice(c.encode_utf16(&mut [0; 2]));
            let size = measure(&label);
            if old > 0 && size > max_width {
                label.truncate(old);
                break;
            }
            width = size;
            chars.next();
        }
        used = used.max(width);
        lines.push(Row {
            label,
            ..Default::default()
        });
    }
    let w = (used + 2 * pad + px(2)).min(work.right - work.left);
    let h = (lines.len() as i32 * px(20) + px(10)).min(work.bottom - work.top);
    let left = if anchor.right + px(6) + w <= work.right {
        anchor.right + px(6)
    } else {
        anchor.left - px(6) - w
    }
    .clamp(work.left, work.right - w);
    let top = anchor.top.clamp(work.top, work.bottom - h);
    let b = RECT {
        left,
        top,
        right: left + w,
        bottom: top + h,
    };
    let (bg, edge, fg) = if s.light {
        (0xfafafa, 0xd5d7dc, 0x24262c)
    } else {
        (0x242529, 0x414348, 0xeceef1)
    };
    let mut canvas = unsafe { Surface::new(w + 2 * m, h + 2 * m)? };
    canvas.base(m, px(5), bg, edge);
    let labels = lines
        .iter()
        .enumerate()
        .map(|(i, row)| {
            let top = m + px(5) + i as i32 * px(20);
            (
                row,
                RECT {
                    left: m + pad,
                    right: m + w - pad,
                    top,
                    bottom: top + px(20),
                },
                fg,
                fg,
            )
        })
        .collect();
    present(hwnd, s, b, canvas, labels)
}

fn present(
    hwnd: HWND,
    s: &Style,
    b: RECT,
    mut canvas: Surface,
    labels: Vec<Label<'_>>,
) -> Result<()> {
    let px = |n| s.px(n);
    let m = px(8);
    let (w, h) = (canvas.w, canvas.h);
    unsafe {
        let rendered = s
            .typography
            .as_ref()
            .is_some_and(|fonts| fonts.draw(&mut canvas, s, &labels).is_ok());
        #[cfg(test)]
        assert!(rendered, "expected DirectWrite for native popup");
        if !rendered {
            let dc = canvas.dc;
            SetBkMode(dc, TRANSPARENT as _);
            let font = CreateFontW(
                -px(14),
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
                windows_sys::w!("Microsoft JhengHei UI"),
            );
            let old = SelectObject(dc, font);
            for (row, mut r, c, hint) in labels {
                if !row.hint.is_empty() {
                    let mut ext = SIZE::default();
                    GetTextExtentPoint32W(dc, row.hint.as_ptr(), row.hint.len() as _, &mut ext);
                    text(dc, &row.hint, r, hint, true);
                    r.right -= ext.cx + px(6)
                }
                if row.branch {
                    r.right -= px(20)
                }
                let mut size = SIZE::default();
                GetTextExtentPoint32W(dc, row.label.as_ptr(), row.label.len() as _, &mut size);
                row.clipped.set(size.cx > r.right - r.left);
                text(dc, &row.label, r, c, false);
            }
            SelectObject(dc, old);
            DeleteObject(font);
            GdiFlush();
            // GDI zeroes alpha on text pixels. Restore only the opaque interior.
            let pixels = canvas.pixels();
            for y in m + px(4)..h - m - px(4) {
                for v in
                    &mut pixels[(y * w + m + px(4)) as usize..((y + 1) * w - m - px(4)) as usize]
                {
                    *v |= 0xff000000
                }
            }
        }
        #[cfg(test)]
        tests::record(w, h, canvas.pixels());
        let blend = BLENDFUNCTION {
            BlendOp: AC_SRC_OVER as _,
            BlendFlags: 0,
            SourceConstantAlpha: 255,
            AlphaFormat: AC_SRC_ALPHA as _,
        };
        if UpdateLayeredWindow(
            hwnd,
            null_mut(),
            &POINT {
                x: b.left - m,
                y: b.top - m,
            },
            &SIZE { cx: w, cy: h },
            canvas.dc,
            &POINT::default(),
            0,
            &blend,
            ULW_ALPHA,
        ) == 0
        {
            return Err(crate::i18n::tr("Could not show menu").into());
        }
        ShowWindow(hwnd, SW_SHOWNOACTIVATE);
    }
    Ok(())
}
