use anyhow::{Context, Result, ensure};
use regex::Regex;
use serde_json::{Value, json};
use std::path::Path;

pub fn web(s: &str) -> bool {
    url::Url::parse(s).is_ok_and(|u| {
        matches!(u.scheme(), "http" | "https")
            && u.host().is_some()
            && u.username().is_empty()
            && u.password().is_none()
    })
}
fn walk(v: &Value, out: &mut Vec<Value>) {
    if let Some(s) = v["url"].as_str().filter(|u| web(u)) {
        out.push(json!({"url":s,"name":v["name"].as_str().unwrap_or(s)}));
    }
    if let Some(list) = v["children"].as_array() {
        for child in list {
            walk(child, out)
        }
    }
}
fn decode(s: &str) -> String {
    s.replace("&quot;", "\"")
        .replace("&#39;", "'")
        .replace("&lt;", "<")
        .replace("&gt;", ">")
        .replace("&amp;", "&")
}
pub fn read(path: &Path) -> Result<Vec<Value>> {
    ensure!(path.metadata()?.len() < 32_000_000, "Файл больше 32 МБ");
    let raw = std::fs::read_to_string(path)?;
    let mut list = vec![];
    if raw.trim_start().starts_with('{') {
        let v: Value = serde_json::from_str(&raw)?;
        for root in v["roots"]
            .as_object()
            .context("Нужен файл Bookmarks из Chromium")?
            .values()
        {
            walk(root, &mut list)
        }
    } else {
        let re = Regex::new(r#"(?is)<a\s+[^>]*?\bhref\s*=\s*["']([^"']+)["'][^>]*>(.*?)</a>"#)?;
        for m in re.captures_iter(&raw) {
            let url = decode(&m[1]);
            if web(&url) {
                list.push(json!({"url":url,"name":decode(&m[2])}))
            }
        }
    }
    ensure!(!list.is_empty(), "Закладки HTTP/HTTPS не найдены");
    Ok(list)
}
pub fn choose(source: &str) -> Result<Vec<Value>> {
    let mut dialog =
        rfd::FileDialog::new().set_title("Выберите Bookmarks в профиле или экспорт HTML");
    let root = dirs::data_local_dir().context("Нет папки профиля")?;
    let folder = match source {
        "Chrome" => "Google/Chrome/User Data",
        "Edge" => "Microsoft/Edge/User Data",
        "Brave" => "BraveSoftware/Brave-Browser/User Data",
        "Яндекс" => "Yandex/YandexBrowser/User Data",
        _ => "",
    };
    if !folder.is_empty() {
        let dir = root.join(folder);
        let file = dir.join("Default/Bookmarks");
        if file.is_file() {
            return read(&file);
        }
        if dir.exists() {
            dialog = dialog.set_directory(dir)
        }
    }
    match dialog.pick_file() {
        Some(p) => read(&p),
        None => Ok(vec![]),
    }
}
#[test]
fn import() {
    let f = tempfile::NamedTempFile::new().unwrap();
    std::fs::write(
        f.path(),
        r#"<A HREF="https://example.org">A &amp; B</A><a href='javascript:alert()'>bad</a>"#,
    )
    .unwrap();
    let items = read(f.path()).unwrap();
    assert_eq!(items.len(), 1);
    assert_eq!(items[0]["name"], "A & B");
}
