//! English message keys are shared with the React windows.
use std::{
    collections::HashMap,
    sync::{
        atomic::{AtomicUsize, Ordering},
        OnceLock,
    },
};
use tauri::{Manager, WebviewWindow};

const CODES: [&str; 5] = ["en", "zh-TW", "zh-CN", "ja", "ko"];
static LANGUAGE: AtomicUsize = AtomicUsize::new(1);
type Catalog = HashMap<String, String>;
static MESSAGES: [OnceLock<Catalog>; 5] = [const { OnceLock::new() }; 5];
const FILES: [&str; 5] = [
    include_str!("../../locales/en.json"),
    include_str!("../../locales/zh-TW.json"),
    include_str!("../../locales/zh-CN.json"),
    include_str!("../../locales/ja.json"),
    include_str!("../../locales/ko.json"),
];
pub fn tr(key: &'static str) -> &'static str {
    let index = LANGUAGE.load(Ordering::Relaxed);
    MESSAGES[index]
        .get_or_init(|| serde_json::from_str(FILES[index]).unwrap_or_default())
        .get(key)
        .map(String::as_str)
        .unwrap_or(key)
}
pub fn fill(key: &'static str, values: &[&str]) -> String {
    let mut parts = tr(key).split("{}");
    let mut out = parts.next().unwrap_or_default().to_owned();
    for (part, value) in parts.zip(values) {
        out.push_str(value);
        out.push_str(part);
    }
    out
}
pub fn current() -> &'static str {
    CODES[LANGUAGE.load(Ordering::Relaxed)]
}
// Use the Windows display language, independent of regional formatting and WebView2.
#[tauri::command]
pub fn system_locale() -> String {
    #[cfg(windows)]
    {
        use windows_sys::Win32::Globalization::{GetUserDefaultUILanguage, LCIDToLocaleName};
        let mut name = [0u16; 85];
        let n = unsafe {
            LCIDToLocaleName(
                GetUserDefaultUILanguage().into(),
                name.as_mut_ptr(),
                name.len() as i32,
                0,
            )
        };
        if n > 1 {
            return String::from_utf16_lossy(&name[..n as usize - 1]);
        }
    }
    String::new()
}

#[tauri::command]
pub fn set_language(window: WebviewWindow, language: String) {
    if window.label() != "main" {
        return;
    }
    if let Some(i) = CODES.iter().position(|s| *s == language) {
        LANGUAGE.store(i, Ordering::Relaxed);
        if let Some(w) = window.get_webview_window("settings") {
            let _ = w.set_title(tr("GoRef settings"));
        }
    }
}
