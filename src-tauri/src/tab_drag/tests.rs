use super::*;
fn badge() -> Badge {
    Badge {
        title: "潮汐計畫.goref".into(),
        dirty: true,
        pinned: false,
        accent: 0x005bba,
        light: true,
        width: 147.,
        grip: [0.63, 0.5],
        animate: true,
    }
}
#[test]
fn reversal_keeps_the_grab_point() {
    let b = badge();
    let pos = POINT { x: -1302, y: 85 };
    let mid = step(0., true, 0.075);
    assert!((mid - 0.5).abs() < 0.001);
    let reverse = step(mid, false, 0.035);
    assert!(reverse > 0. && reverse < mid);
    for t in [0., mid, reverse, 1.] {
        let w = lerp(880, 175, t);
        let p = b.origin(pos, w, 35);
        assert!(((pos.x - p.x) as f64 - w as f64 * 0.63).abs() <= 0.5);
        assert_eq!(pos.y - p.y, 18);
    }
    assert_eq!(step(0.02, false, 0.1), 0.);
    assert_eq!(step(0.98, true, 0.1), 1.);
}
unsafe fn bounds(hwnd: HWND) -> RECT {
    let mut r = RECT::default();
    assert_ne!(GetWindowRect(hwnd, &mut r), 0);
    r
}
unsafe fn exercise(hwnd: HWND) {
    let r = bounds(hwnd);
    let pos = POINT {
        x: r.left + 204,
        y: r.top + 19,
    };
    let style = GetWindowLongW(hwnd, GWL_EXSTYLE);
    assert!(dock_at(hwnd, pos).is_some());
    let outside = POINT {
        x: r.left - 56,
        y: r.bottom - 16,
    };
    assert!(dock_at(hwnd, outside).is_none());
    let mut tab = Preview::new(badge()).unwrap();
    for dpi in [96, 120, 144, 192] {
        tab.frame(None, outside, dpi, true, 0.01).unwrap();
        let a = bounds(tab.tab.0);
        assert!(a.left < r.left && a.top < outside.y && a.bottom > outside.y);
        assert_eq!(a.right - a.left, tab.chip.as_ref().unwrap().0.w);
        let styles = GetWindowLongW(tab.tab.0, GWL_EXSTYLE) as u32;
        let required = WS_EX_TOPMOST | WS_EX_NOACTIVATE | WS_EX_TRANSPARENT;
        assert_eq!(styles & required, required);
        let tile = &mut tab.chip.as_mut().unwrap().0;
        assert!(tile.pixels().contains(&0xff005bba));
        if let Ok(dir) = std::env::var("GOREF_PREVIEW_DIR") {
            let path =
                std::path::Path::new(&dir).join(format!("tab-{dpi}-{}-{}.bgra", tile.w, tile.h));
            let data: Vec<_> = tile.pixels().iter().flat_map(|v| v.to_le_bytes()).collect();
            std::fs::write(path, data).unwrap();
        }
    }
    drop(tab);
    let mut fold = Preview::new(badge()).unwrap();
    fold.frame(Some(hwnd), pos, 96, true, 0.075).unwrap();
    let photo = fold.photo.as_mut().expect("WebView2 snapshot missing");
    assert!(
        photo.pixels().iter().any(|x| x & 0xffffff == 0x005bba),
        "missing test board"
    );
    assert!(fold.mask.is_some(), "could not mask the sheet");
    let half = bounds(fold.sheet.0);
    assert!(half.right - half.left > 147 && half.right - half.left < r.right - r.left);
    fold.frame(Some(hwnd), pos, 96, false, 0.03).unwrap();
    let back = bounds(fold.sheet.0);
    assert!(back.right - back.left > half.right - half.left);
    fold.frame(Some(hwnd), pos, 96, true, 0.16).unwrap();
    assert_eq!(IsWindowVisible(fold.sheet.0), 0);
    assert_ne!(IsWindowVisible(fold.tab.0), 0);
    fold.frame(Some(hwnd), outside, 96, false, 0.2).unwrap();
    assert_eq!(IsWindowVisible(fold.tab.0), 0);
    assert_eq!(GetWindowLongW(hwnd, GWL_EXSTYLE), style);
    let after = bounds(hwnd);
    assert_eq!(
        (r.left, r.top, r.right, r.bottom),
        (after.left, after.top, after.right, after.bottom)
    );
    fold.badge.animate = false;
    fold.frame(Some(hwnd), pos, 96, true, 0.01).unwrap();
    assert_eq!(fold.progress, 1.);
    drop(fold);
    assert_eq!(GetWindowLongW(hwnd, GWL_EXSTYLE), style);
}

// Independent WebView2 fixture. No physical cursor movement or desktop capture.
#[test]
#[ignore = "requires a Windows desktop with WebView2"]
fn windows_tab_preview() {
    use tauri::{WebviewUrl, WebviewWindowBuilder};
    let profile = tempfile::tempdir().unwrap();
    let mut context = tauri::generate_context!();
    context.config_mut().app.windows.clear();
    let app = tauri::Builder::default()
        .any_thread()
        .build(context)
        .unwrap();
    let window = WebviewWindowBuilder::new(
        &app,
        "motion",
        WebviewUrl::External("about:blank".parse().unwrap()),
    )
    .title("GoRef drag test")
    .decorations(false)
    .inner_size(720., 480.)
    .center()
    .data_directory(profile.path().to_owned())
    .build()
    .unwrap();
    let control = app.handle().clone();
    let task = std::thread::spawn(move || {
        std::thread::sleep(Duration::from_millis(550));
        let test = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
            window.eval("document.body.style='margin:0;background:#e4e6e9';document.body.innerHTML='<div style=\"background:white;padding:5px 12px;font:14px Segoe UI\">GoRef</div><div style=\"background:#005bba;margin:40px auto;width:60%;height:60vh;border-radius:12px\"></div>'").unwrap();
            std::thread::sleep(Duration::from_millis(300));
            unsafe { exercise(window.hwnd().unwrap().0) }
        }));
        control.exit(0);
        test
    });
    app.run_return(|_, _| {});
    task.join().unwrap().unwrap();
}
