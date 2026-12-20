//! The owner remains disabled until the actual child HWND is destroyed.
//! Alt+F4 or closing the child without an explicit answer always cancels.
use crate::project::{err, Result};
use std::sync::{mpsc, Mutex};
use tauri::{AppHandle, Manager, WebviewUrl, WebviewWindow, WebviewWindowBuilder};

struct Request {
    owner: String,
    name: String,
    answer: String,
    send: mpsc::Sender<String>,
}
#[derive(Default)]
pub struct Pending(Mutex<Option<Request>>);

pub fn finish(app: &AppHandle) {
    let Some(request) = app.state::<Pending>().0.lock().unwrap().take() else {
        return;
    };
    if let Some(settings) = app.get_webview_window("settings") {
        let _ = settings.set_enabled(true);
    }
    if let Some(main) = app.get_webview_window(&request.owner) {
        let _ = main.set_enabled(true);
        let _ = main.set_focus();
    }
    let _ = request.send.send(request.answer);
}

fn create(owner: &WebviewWindow, light: bool) -> Result<()> {
    let app = owner.app_handle();
    let builder =
        WebviewWindowBuilder::new(app, "save-changes", WebviewUrl::App("index.html".into()))
            .title("GoRef")
            .theme(Some(if light {
                tauri::Theme::Light
            } else {
                tauri::Theme::Dark
            }))
            .decorations(false)
            .inner_size(336., 136.)
            .resizable(false)
            .maximizable(false)
            .minimizable(false)
            .skip_taskbar(true)
            .visible(false)
            .center();
    #[cfg(windows)]
    let builder = builder.owner(owner).map_err(err)?;
    owner.set_enabled(false).map_err(err)?;
    if let Some(settings) = app.get_webview_window("settings") {
        let _ = settings.set_enabled(false);
    }
    let dialog = builder.build().map_err(err)?;
    if let (Ok(pos), Ok(size), Ok(d), Ok(Some(m))) = (
        owner.outer_position(),
        owner.outer_size(),
        dialog.outer_size(),
        owner.current_monitor(),
    ) {
        let area = m.work_area();
        let x = pos.x + (size.width as i32 - d.width as i32) / 2;
        let y = pos.y + (size.height as i32 - d.height as i32) / 2;
        let left = area.position.x;
        let top = area.position.y;
        let x = x.clamp(left, left + area.size.width.saturating_sub(d.width) as i32);
        let y = y.clamp(top, top + area.size.height.saturating_sub(d.height) as i32);
        let _ = dialog.set_position(tauri::PhysicalPosition::new(x, y));
    }
    if let Err(e) = dialog.show() {
        let _ = dialog.destroy();
        return Err(err(e));
    }
    let _ = dialog.set_focus();
    Ok(())
}

#[tauri::command]
pub async fn ask_changes(window: WebviewWindow, name: String, light: bool) -> Result<String> {
    if window.label() != "main" && !window.label().starts_with("sheet-") {
        return Err(crate::i18n::tr("Only the main window can confirm saving").into());
    }
    let (send, receive) = mpsc::channel();
    {
        let state = window.state::<Pending>();
        let mut pending = state.0.lock().unwrap();
        if pending.is_some() {
            return Ok("cancel".into());
        }
        *pending = Some(Request {
            owner: window.label().to_string(),
            name,
            answer: "cancel".into(),
            send,
        });
    }
    if let Err(e) = create(&window, light) {
        finish(window.app_handle());
        return Err(e);
    }
    tauri::async_runtime::spawn_blocking(move || receive.recv())
        .await
        .map_err(err)?
        .map_err(err)
}

#[tauri::command]
pub fn prompt_name(window: WebviewWindow) -> Option<String> {
    window
        .state::<Pending>()
        .0
        .lock()
        .unwrap()
        .as_ref()
        .map(|p| p.name.clone())
}

#[tauri::command]
pub async fn answer_changes(window: WebviewWindow, answer: String) -> Result<()> {
    if window.label() != "save-changes" || !matches!(answer.as_str(), "save" | "discard" | "cancel")
    {
        return Err(crate::i18n::tr("Invalid option").into());
    }
    if let Some(p) = window.state::<Pending>().0.lock().unwrap().as_mut() {
        p.answer = answer;
    }
    window.destroy().map_err(err)
}
