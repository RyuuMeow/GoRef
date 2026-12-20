use crate::{register, Entry, Info, Library, Media};
use reqwest::{blocking::Client, redirect::Policy, Url};
use serde::Serialize;
use std::{
    io::{self, Read},
    sync::{Arc, Mutex},
    time::Duration,
};
use tauri::State;

const PAGE_LIMIT: u64 = 4 * 1024 * 1024;
const IMAGE_LIMIT: u64 = 32 * 1024 * 1024;

// Keep the native fetch restricted to public Pin pages and their image CDN.
// Never send browser cookies or follow a Pin's outbound destination.
fn allowed(url: &Url, image: bool, redirect: bool) -> bool {
    if url.scheme() != "https"
        || url.port().is_some()
        || !url.username().is_empty()
        || url.password().is_some()
    {
        return false;
    }
    let path = url.path();
    match url.host_str().unwrap_or("") {
        "i.pinimg.com" => image && path.len() > 1,
        "pin.it" => !image && path.len() > 1,
        "api.pinterest.com" => !image && redirect && path.starts_with("/url_shortener/"),
        "www.pinterest.com" | "pinterest.com" | "m.pinterest.com" => {
            !image && path.starts_with("/pin/")
        }
        _ => false,
    }
}

#[derive(Serialize)]
#[serde(untagged)]
pub enum PinData {
    Page(String),
    Image(Info),
}

fn download(lib: &Library, url: Url) -> Option<PinData> {
    let image = url.host_str() == Some("i.pinimg.com");
    if !allowed(&url, image, false) {
        return None;
    }
    let client = Client::builder()
        .https_only(true)
        .user_agent("GoRef-Windows")
        .connect_timeout(Duration::from_secs(5))
        .timeout(Duration::from_secs(16))
        .redirect(Policy::custom(move |attempt| {
            if attempt.previous().len() < 6 && allowed(attempt.url(), image, true) {
                attempt.follow()
            } else {
                attempt.stop()
            }
        }))
        .build()
        .ok()?;
    let response = client.get(url).send().ok()?;
    if !response.status().is_success() {
        return None;
    }
    let mime = response
        .headers()
        .get("content-type")?
        .to_str()
        .ok()?
        .split(';')
        .next()?
        .trim();
    if !image {
        if mime != "text/html" {
            return None;
        }
        let mut html = Vec::new();
        response.take(PAGE_LIMIT).read_to_end(&mut html).ok()?;
        return Some(PinData::Page(String::from_utf8_lossy(&html).into_owned()));
    }
    let ext = match mime {
        "image/jpeg" => "jpg",
        "image/png" => "png",
        "image/gif" => "gif",
        "image/avif" => "avif",
        "image/webp" => "webp",
        _ => return None,
    };
    if response.content_length().is_some_and(|n| n > IMAGE_LIMIT) {
        return None;
    }
    let mut file = tempfile::tempfile().ok()?;
    let size = io::copy(&mut response.take(IMAGE_LIMIT + 1), &mut file).ok()?;
    if size == 0 || size > IMAGE_LIMIT {
        return None;
    }
    let asset = Media {
        meta: Entry {
            name: format!("Pinterest {}.{ext}", &crate::id()[..8]),
            size,
            path: None,
            offset: None,
        },
        file: Some(Arc::new(Mutex::new(file))),
    };
    Some(PinData::Image(register(lib, asset)))
}

#[tauri::command]
pub async fn pinterest_read(app: tauri::AppHandle, url: String) -> Option<PinData> {
    use tauri::Manager;
    let url = Url::parse(&url).ok()?;
    tauri::async_runtime::spawn_blocking(move || {
        let lib: State<'_, Library> = app.state();
        download(&lib, url)
    })
    .await
    .ok()
    .flatten()
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn pins_are_limited_to_public_pages_and_cdn() {
        let check = |raw: &str, image| allowed(&Url::parse(raw).unwrap(), image, false);
        assert!(check("https://www.pinterest.com/pin/1234/", false));
        assert!(check("https://pin.it/sample", false));
        assert!(check("https://i.pinimg.com/originals/photo.jpg", true));
        for url in [
            "http://i.pinimg.com/file.jpg",
            "https://i.pinimg.com.evil.test/a.jpg",
            "https://user@i.pinimg.com/a.jpg",
            "https://localhost/pin/1/",
            "https://www.pinterest.com/settings/",
            "https://pin.it:8443/x",
        ] {
            assert!(!check(url, false) && !check(url, true));
        }
        assert!(!check("https://www.pinterest.com/pin/1", true));
    }
}
