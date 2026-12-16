use crate::{Proxy, send};
use anyhow::{Context, Result, bail, ensure};
use base64::{Engine, engine::general_purpose::STANDARD};
use serde_json::{Value, json};
use sha2::{Digest, Sha256};
use std::{
    fs,
    io::{Cursor, Read},
    path::{Path, PathBuf},
};
use webview2_com::{Microsoft::Web::WebView2::Win32::*, *};
use windows::core::{HSTRING, Interface};
use wry::{WebView, WebViewExtWindows};

pub struct Package {
    path: PathBuf,
    staged: Option<tempfile::TempDir>,
    pub info: Value,
}
impl Package {
    // Cancelled downloads are removed on drop. WebView2 needs the directory after installation.
    pub fn persist(self) -> PathBuf {
        if let Some(dir) = self.staged {
            dir.keep()
        } else {
            self.path
        }
    }
}
pub fn inspect(path: PathBuf) -> Result<Package> {
    let file = path.join("manifest.json");
    ensure!(
        file.metadata()
            .context("manifest.json должен лежать в корне")?
            .len()
            < 1_000_000,
        "Манифест слишком большой"
    );
    let m: Value = serde_json::from_slice(&fs::read(file)?)?;
    ensure!(m["manifest_version"] == 3, "Требуется Chrome Manifest V3");
    let name = m["name"].as_str().context("Нет имени расширения")?;
    let version = m["version"].as_str().context("Нет версии")?;
    let mut access = vec![];
    for key in [
        "permissions",
        "host_permissions",
        "optional_permissions",
        "optional_host_permissions",
    ] {
        if let Some(items) = m[key].as_array() {
            access.extend(items.iter().filter_map(Value::as_str))
        }
    }
    if let Some(scripts) = m["content_scripts"].as_array() {
        for s in scripts {
            if let Some(items) = s["matches"].as_array() {
                access.extend(items.iter().filter_map(Value::as_str))
            }
        }
    }
    access.sort_unstable();
    access.dedup();
    Ok(Package {
        staged: None,
        path,
        info: json!({"name":name,"version":version,"description":m["description"].as_str().unwrap_or(""),"access":access}),
    })
}
pub fn unpack(data: &[u8], base: &Path) -> Result<Package> {
    extract(data, base, None)
}
pub fn extract(data: &[u8], base: &Path, chrome_key: Option<&str>) -> Result<Package> {
    ensure!(data.len() <= 16_000_000, "Максимум 16 МБ");
    let mut zip = zip::ZipArchive::new(Cursor::new(data))?;
    ensure!(zip.len() <= 2500, "Слишком много файлов");
    let temp = tempfile::Builder::new().prefix("mv3-").tempdir_in(base)?;
    let mut left = 64_000_000u64;
    for i in 0..zip.len() {
        let f = zip.by_index(i)?;
        let relative = f.enclosed_name().context("Недопустимый путь ZIP")?;
        ensure!(
            !f.is_symlink()
                && relative
                    .components()
                    .all(|c| matches!(c, std::path::Component::Normal(_)))
                && !f.name().contains([':', '\\']),
            "Небезопасный путь ZIP"
        );
        if f.is_dir() || (chrome_key.is_some() && relative.starts_with("_metadata")) {
            continue;
        }
        let path = temp.path().join(relative);
        fs::create_dir_all(path.parent().unwrap())?;
        let mut out = fs::File::create_new(path)?;
        let n = std::io::copy(&mut f.take(left + 1), &mut out)?;
        left = left
            .checked_sub(n)
            .context("После распаковки больше 64 МБ")?;
    }
    if let Some(key) = chrome_key {
        let file = temp.path().join("manifest.json");
        ensure!(
            file.metadata()?.len() < 1_000_000,
            "Манифест слишком большой"
        );
        let mut manifest: Value = serde_json::from_slice(&fs::read(&file)?)?;
        ensure!(
            manifest.is_object() && (manifest["key"].is_null() || manifest["key"] == key),
            "Ключ расширения не совпадает"
        );
        manifest["key"] = json!(key);
        fs::write(file, serde_json::to_vec(&manifest)?)?;
    }
    let mut pkg = inspect(temp.path().to_owned())?;
    pkg.staged = Some(temp);
    Ok(pkg)
}
pub fn catalog_query(term: &str, offset: u64) -> String {
    let mut params = url::form_urlencoded::Serializer::new(String::new());
    params
        .append_pair(
            "select",
            "id,name,description,version,digest,author,created_at",
        )
        .append_pair("approved", "is.true")
        .append_pair("order", "created_at.desc,id")
        .append_pair("limit", "20")
        .append_pair("offset", &offset.min(100000).to_string());
    let clean: String = term
        .chars()
        .take(80)
        .filter(|c| c.is_alphanumeric() || " -".contains(*c))
        .collect();
    if !clean.trim().is_empty() {
        let pattern = clean.split_whitespace().collect::<Vec<_>>().join("*");
        params.append_pair(
            "or",
            &format!("(name.ilike.*{pattern}*,description.ilike.*{pattern}*)"),
        );
    }
    format!("?{}", params.finish())
}
#[test]
fn catalog_filter() {
    let q = catalog_query("Тихое чтение&approved=false", 20);
    assert_eq!(q.matches("approved=").count(), 1);
    assert!(q.contains("offset=20") && q.contains("ilike"));
}
pub fn builtin(base: &Path, kind: &str) -> Result<Package> {
    let (name, css) = match kind {
        "focus" => (
            "Тихое чтение",
            "article p {line-height:1.85!important;letter-spacing:.015em!important} article {max-width:76ch!important;margin-inline:auto!important}",
        ),
        "motion" => (
            "Без движения",
            "*,*::before,*::after {animation-duration:.01ms!important;transition-duration:.01ms!important;scroll-behavior:auto!important}",
        ),
        "contrast" => (
            "Чёткий текст",
            "article,article p,main p{font-weight:500!important;text-rendering:optimizeLegibility!important}",
        ),
        "focusring" => (
            "Фокус клавиатуры",
            ":focus-visible{outline:3px solid #769fff!important;outline-offset:3px!important}",
        ),
        "code" => (
            "Блоки кода",
            "pre{padding:16px!important;overflow:auto!important;border-radius:12px!important}pre code{font:15px/1.6 Consolas,monospace!important}",
        ),
        "print" => (
            "Чистая печать",
            "@media print{nav,aside,footer,[role=navigation],video{display:none!important}article{width:100%!important}}",
        ),
        _ => bail!("Нет такого расширения"),
    };
    let path = base.join(kind);
    fs::create_dir_all(&path)?;
    fs::write(path.join("manifest.json"),json!({"name":name,"version":"1.0","manifest_version":3,"content_scripts":[{"matches":["https://*/*"],"css":["style.css"]}]}).to_string())?;
    fs::write(path.join("style.css"), css)?;
    inspect(path)
}
pub fn archive(p: &Path, limit: u64) -> Result<Vec<u8>> {
    ensure!(p.metadata()?.len() <= limit, "ZIP слишком большой");
    Ok(fs::read(p)?)
}
pub fn submission(p: &Path) -> Result<Value> {
    let bytes = archive(p, 2_097_152)?;
    let temp = tempfile::tempdir()?;
    let mut info = unpack(&bytes, temp.path())?.info;
    info.as_object_mut().unwrap().remove("access");
    info["digest"] = json!(format!("{:x}", Sha256::digest(&bytes)));
    info["package"] = json!(STANDARD.encode(bytes));
    Ok(info)
}
pub fn download(
    client: &mut logify::AuthClient,
    id: &str,
    digest: &str,
    base: &Path,
) -> Result<Package> {
    let id = uuid::Uuid::parse_str(id)?;
    let r = client.store(
        &format!("?select=package&id=eq.{id}&approved=is.true&limit=1"),
        None,
    )?;
    let bytes = STANDARD.decode(r[0]["package"].as_str().context("Пакет недоступен")?)?;
    ensure!(
        format!("{:x}", Sha256::digest(&bytes)) == digest,
        "Контрольная сумма изменилась"
    );
    unpack(&bytes, base)
}
fn result(proxy: &Proxy, ok: bool) {
    send(
        proxy,
        if ok {
            json!({"event":"extensionsChanged"})
        } else {
            json!({"error":"WebView2 отклонил расширение или операцию"})
        },
    )
}
pub fn manage(
    view: &WebView,
    proxy: Proxy,
    base: PathBuf,
    path: Option<PathBuf>,
    remove: Option<String>,
) -> Result<()> {
    // COM objects and their callbacks stay on the WebView2 UI thread.
    unsafe {
        let profile = view
            .webview()
            .cast::<ICoreWebView2_13>()?
            .Profile()?
            .cast::<ICoreWebView2Profile7>()?;
        if let Some(path) = path {
            let saved = path.to_string_lossy().into_owned();
            let cb = ProfileAddBrowserExtensionCompletedHandler::create(Box::new(
                move |r, extension| {
                    let mut ok = false;
                    if r.is_ok()
                        && let Some(extension) = extension
                    {
                        let mut ptr = Default::default();
                        extension.Id(&mut ptr)?;
                        let id = take_pwstr(ptr);
                        let _ = fs::remove_file(base.join(format!("allow-{id}")));
                        ok = fs::write(base.join(format!("installed-{id}")), saved.as_bytes())
                            .is_ok();
                    }
                    result(&proxy, ok);
                    Ok(())
                },
            ));
            profile.AddBrowserExtension(&HSTRING::from(path.as_path()), &cb)?;
        } else {
            let cb =
                ProfileGetBrowserExtensionsCompletedHandler::create(Box::new(move |_, items| {
                    let Some(items) = items else {
                        result(&proxy, false);
                        return Ok(());
                    };
                    let mut count = 0;
                    items.Count(&mut count)?;
                    let mut all = vec![];
                    for i in 0..count {
                        let item = items.GetValueAtIndex(i)?;
                        let mut ptr = Default::default();
                        item.Id(&mut ptr)?;
                        let id = take_pwstr(ptr);
                        let marker = base.join(format!("installed-{id}"));
                        if !marker.is_file() {
                            continue;
                        }
                        if Some(&id) == remove.as_ref() {
                            let p = proxy.clone();
                            let grant = base.join(format!("allow-{id}"));
                            item.Remove(&BrowserExtensionRemoveCompletedHandler::create(
                                Box::new(move |r| {
                                    if r.is_ok() {
                                        let _ = fs::remove_file(&marker);
                                        let _ = fs::remove_file(&grant);
                                    }
                                    result(&p, r.is_ok());
                                    Ok(())
                                }),
                            ))?;
                            return Ok(());
                        }
                        item.Name(&mut ptr)?;
                        let name = take_pwstr(ptr);
                        all.push(crate::addons::info(&base, &id, &name));
                    }
                    send(&proxy, json!({"event":"installed","list":all}));
                    Ok(())
                }));
            profile.GetBrowserExtensions(&cb)?;
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;
    #[test]
    fn zip_safety() {
        for name in ["manifest.json", "../manifest.json", "a:b"] {
            let mut w = zip::ZipWriter::new(Cursor::new(Vec::new()));
            w.start_file(name, zip::write::SimpleFileOptions::default())
                .unwrap();
            w.write_all(br#"{"name":"test","version":"1","manifest_version":3}"#)
                .unwrap();
            let bytes = w.finish().unwrap().into_inner();
            let dir = tempfile::tempdir().unwrap();
            assert_eq!(unpack(&bytes, dir.path()).is_ok(), name == "manifest.json");
        }
    }
}
