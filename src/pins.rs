use anyhow::{Context, Result, ensure};
use reqwest::{Proxy, blocking::Client, redirect::Policy};
use serde_json::{Value, json};
use std::{
    io::{Read, Write},
    path::Path,
    time::Duration,
};

pub fn supported(s: &str) -> bool {
    let Ok(u) = url::Url::parse(s) else {
        return false;
    };
    let host = u.host_str().unwrap_or("");
    u.scheme() == "https"
        && u.port().is_none()
        && [
            "com", "ru", "fr", "de", "es", "it", "ca", "jp", "co.uk", "com.au", "com.mx", "com.br",
        ]
        .iter()
        .any(|suffix| {
            let domain = format!("pinterest.{suffix}");
            host == domain || host.ends_with(&format!(".{domain}"))
        })
}

fn image_url(s: &str) -> bool {
    s.len() < 2048
        && crate::bookmarks::web(s)
        && url::Url::parse(s).is_ok_and(|u| {
            u.scheme() == "https" && u.host_str() == Some("i.pinimg.com") && u.port().is_none()
        })
}
pub fn validate(v: &Value) -> Result<Vec<Value>> {
    let list = v["items"].as_array().context("Нет пинов")?;
    ensure!((1..=50).contains(&list.len()), "Выберите от 1 до 50 пинов");
    list.iter().map(|item|{
 let id=crate::text(item,"id");
 let image=crate::text(item,"image");
 ensure!((1..=24).contains(&id.len())&&id.bytes().all(|b|b.is_ascii_digit())&&image_url(image),"Проверьте ссылку на пин");
 let name=crate::text(item,"name").chars().take(120).collect::<String>();
 Ok(json!({"id":id,"image":image,"name":name,"url":format!("https://www.pinterest.com/pin/{id}/")}))
 }).collect()
}
fn extension(bytes: &[u8]) -> Option<&'static str> {
    if bytes.starts_with(&[255, 216, 255]) {
        Some("jpg")
    } else if bytes.starts_with(b"\x89PNG\r\n\x1a\n") {
        Some("png")
    } else if bytes.starts_with(b"GIF89a") || bytes.starts_with(b"GIF87a") {
        Some("gif")
    } else if bytes.starts_with(b"RIFF") && bytes.get(8..12) == Some(b"WEBP") {
        Some("webp")
    } else if bytes.get(4..12) == Some(b"ftypavif") {
        Some("avif")
    } else {
        None
    }
}
fn download_one(client: &Client, path: &Path, item: &Value) -> Result<()> {
    let mut bytes = Vec::new();
    const MAX: u64 = 24 * 1024 * 1024;
    client
        .get(crate::text(item, "image"))
        .send()?
        .error_for_status()?
        .take(MAX + 1)
        .read_to_end(&mut bytes)?;
    ensure!(bytes.len() as u64 <= MAX, "Слишком большой файл");
    let ext = extension(&bytes).context("Неизвестный формат")?;
    let mut tmp = tempfile::NamedTempFile::new_in(path)?;
    tmp.write_all(&bytes)?;
    let id = crate::text(item, "id");
    tmp.persist_noclobber(path.join(format!("Pin-{id}.{ext}")))?;
    Ok(())
}
pub fn download(v: &Value, port: Option<u16>) -> Result<Value> {
    let items = validate(v)?;
    let Some(path) = rfd::FileDialog::new()
        .set_title("Сохранить изображения Pinterest")
        .pick_folder()
    else {
        return Ok(json!({"event":"cancel"}));
    };
    let mut builder = Client::builder()
        .no_proxy()
        .redirect(Policy::none())
        .timeout(Duration::from_secs(16));
    if let Some(port) = port {
        builder = builder.proxy(Proxy::all(format!("socks5h://127.0.0.1:{port}"))?)
    }
    let client = builder.build()?;
    let count = items
        .iter()
        .filter(|item| download_one(&client, &path, item).is_ok())
        .count();
    Ok(json!({"event":"pinsDone","count":count,"total":items.len()}))
}
#[test]
fn pin_sources() {
    assert!(supported("https://ru.pinterest.com/pin/123/"));
    assert!(!supported("https://examplepinterest.com/"));
    assert!(!supported("https://www.pinterest.com.example.org/"));
    let mut data = json!({"items":[{"id":"123","image":"https://i.pinimg.com/736x/test.jpg"}]});
    assert_eq!(
        validate(&data).unwrap()[0]["url"],
        "https://www.pinterest.com/pin/123/"
    );
    data["items"][0]["id"] = json!("../x");
    assert!(validate(&data).is_err());
    assert!(!image_url("https://i.pinimg.com.example.org/image.jpg"));
    assert!(extension(b"<html>").is_none());
}
