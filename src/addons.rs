use crate::{App, Msg, browser, text};
use anyhow::{Context, Result, ensure};
use base64::{Engine, engine::general_purpose::STANDARD};
use serde_json::{Value, json};
use sha2::{Digest, Sha256};
use std::{
    fs,
    path::{Path, PathBuf},
};
use webview2_com::{
    FocusChangedEventHandler, Microsoft::Web::WebView2::Win32::*,
    ProfileAddBrowserExtensionCompletedHandler,
};
use windows::core::{HSTRING, Interface};
use wry::{
    NewWindowResponse, WebContext, WebView, WebViewBuilder, WebViewBuilderExtWindows,
    WebViewExtWindows,
};

pub struct Temporary {
    pub ctx: WebContext,
    _host: WebView,
    _dir: tempfile::TempDir,
}
fn valid(id: &str) -> bool {
    id.len() == 32 && id.bytes().all(|c| (b'a'..=b'p').contains(&c))
}
fn file(root: &Path, rel: &str) -> Option<PathBuf> {
    let p = root.join(rel.trim_start_matches('/')).canonicalize().ok()?;
    (p.starts_with(root.canonicalize().ok()?) && p.is_file()).then_some(p)
}
fn manifest(root: &Path) -> Option<Value> {
    let p = file(root, "manifest.json")?;
    if p.metadata().ok()?.len() > 1_000_000 {
        return None;
    }
    serde_json::from_slice(&fs::read(p).ok()?).ok()
}
fn directory(base: &Path, id: &str) -> Option<PathBuf> {
    if !valid(id) {
        return None;
    }
    let marker = base.join(format!("installed-{id}"));
    let saved = fs::read_to_string(&marker).ok()?;
    if !saved.is_empty() {
        return Some(PathBuf::from(saved));
    }
    // 0.9.5 created empty markers. Match the public key for signed packages.
    for entry in fs::read_dir(base).ok()?.flatten() {
        let path = entry.path();
        let Some(m) = manifest(&path) else { continue };
        let Ok(key) = STANDARD.decode(text(&m, "key")) else {
            continue;
        };
        if key.is_empty() {
            continue;
        }
        let hash = Sha256::digest(key);
        let derived: String = hash[..16]
            .iter()
            .flat_map(|b| [char::from(b'a' + (b >> 4)), char::from(b'a' + (b & 15))])
            .collect();
        if id == derived {
            let _ = fs::write(&marker, path.to_string_lossy().as_bytes());
            return Some(path);
        }
    }
    None
}
fn permission(base: &Path, id: &str) -> PathBuf {
    base.join(format!("allow-{id}"))
}
fn popup(id: &str, m: &Value) -> Option<String> {
    let rel = m["action"]["default_popup"]
        .as_str()
        .filter(|s| !s.is_empty())?;
    let origin = format!("chrome-extension://{id}/");
    let url = url::Url::parse(&origin).ok()?.join(rel).ok()?;
    url.as_str().starts_with(&origin).then(|| url.to_string())
}
pub fn info(base: &Path, id: &str, name: &str) -> Value {
    let dir = directory(base, id);
    let m = dir.as_ref().and_then(|d| manifest(d)).unwrap_or_default();
    let icons = &m["action"]["default_icon"];
    let icon = [icons, &m["icons"]].into_iter().find_map(|v| {
        let rel = v.as_str().or_else(|| {
            ["32", "24", "38", "48", "16", "64", "128"]
                .iter()
                .find_map(|k| v[*k].as_str())
        })?;
        let path = file(dir.as_ref()?, rel)?;
        if path.metadata().ok()?.len() > 196608 {
            return None;
        }
        let bytes = fs::read(path).ok()?;
        let mime = if bytes.starts_with(b"\x89PNG\r\n\x1a\n") {
            "png"
        } else if bytes.starts_with(&[255, 216, 255]) {
            "jpeg"
        } else {
            return None;
        };
        Some(format!(
            "data:image/{mime};base64,{}",
            STANDARD.encode(bytes)
        ))
    });
    let can = m["manifest_version"] == 3 && m["incognito"] != "not_allowed";
    json!({"id":id,"name":name,"icon":icon,"popup":popup(id,&m).is_some(),"canPrivate":can,"allowed":can&&permission(base,id).is_file()})
}
impl Temporary {
    fn clear(&self) -> Result<()> {
        let (tx, rx) = std::sync::mpsc::channel();
        unsafe {
            let profile = self
                ._host
                .webview()
                .cast::<ICoreWebView2_13>()?
                .Profile()?
                .cast::<ICoreWebView2Profile2>()?;
            profile.ClearBrowsingDataAll(
                &webview2_com::ClearBrowsingDataCompletedHandler::create(Box::new(move |result| {
                    let _ = tx.send(result);
                    Ok(())
                })),
            )?;
        }
        webview2_com::wait_with_pump(rx)??;
        Ok(())
    }
}
impl App {
    pub fn end_temporary(&mut self) {
        if let Some(session) = self.temporary.take() {
            self.popup = None;
            for id in self.temp_ids.drain() {
                self.pages.remove(&id);
            }
            let _ = session.clear();
        }
    }
    pub fn allow_addon(&mut self, v: &Value) -> Result<()> {
        let id = text(v, "extension");
        let base = self.root.join("Extensions");
        ensure!(
            valid(id) && base.join(format!("installed-{id}")).is_file(),
            "Нет расширения"
        );
        ensure!(
            self.temporary.is_none(),
            "Сначала закройте временные вкладки с расширениями"
        );
        let path = permission(&base, id);
        if v["allowed"] == true {
            ensure!(
                info(&base, id, "")["canPrivate"] == true,
                "Расширение не поддерживает этот режим"
            );
            fs::write(path, b"1")?;
        } else if path.exists() {
            fs::remove_file(path)?
        }
        self.emit(json!({"event":"addonChanged"}));
        Ok(())
    }
    pub fn temp_context(&mut self) -> Result<&mut WebContext> {
        ensure!(self.tunnel.is_none() && !self.offline, "Недоступно при VPN");
        if self.temporary.is_none() {
            let base = self.root.join("Extensions");
            let dir = tempfile::Builder::new()
                .prefix("webify-session-")
                .tempdir()?;
            let mut ctx = WebContext::new(Some(dir.path().join("Data")));
            let host = WebViewBuilder::new_with_web_context(&mut ctx)
                .with_visible(false)
                .with_focused(false)
                .with_additional_browser_args(browser::ARGS)
                .with_browser_extensions_enabled(true)
                .build_as_child(&self.window)?;
            browser::password_prompt(&host, false)?;
            let mut count = 0;
            for entry in fs::read_dir(&base)?.flatten() {
                let name = entry.file_name();
                let Some(id) = name
                    .to_str()
                    .and_then(|s| s.strip_prefix("allow-"))
                    .filter(|id| valid(id))
                else {
                    continue;
                };
                let Some(path) = directory(&base, id) else {
                    continue;
                };
                if info(&base, id, "")["allowed"] != true {
                    continue;
                }
                let (tx, rx) = std::sync::mpsc::channel();
                unsafe {
                    let profile = host
                        .webview()
                        .cast::<ICoreWebView2_13>()?
                        .Profile()?
                        .cast::<ICoreWebView2Profile7>()?;
                    profile.AddBrowserExtension(
                        &HSTRING::from(path.as_path()),
                        &ProfileAddBrowserExtensionCompletedHandler::create(Box::new(
                            move |result, ext| {
                                let _ = tx.send(result.is_ok() && ext.is_some());
                                Ok(())
                            },
                        )),
                    )?;
                }
                ensure!(
                    webview2_com::wait_with_pump(rx)?,
                    "Не удалось загрузить расширение"
                );
                count += 1;
            }
            ensure!(count > 0, "Сначала разрешите расширение");
            self.temporary = Some(Temporary {
                ctx,
                _host: host,
                _dir: dir,
            });
        }
        Ok(&mut self.temporary.as_mut().unwrap().ctx)
    }
    pub fn popup_addon(&mut self, v: &Value) -> Result<()> {
        use tao::dpi::{LogicalPosition, LogicalSize};
        let id = text(v, "extension");
        let base = self.root.join("Extensions");
        let temp = v["temporary"] == true;
        ensure!(
            temp || v["private"] != true,
            "InPrivate не поддерживает окна расширений"
        );
        ensure!(
            !self.covered && self.fullscreen.is_none() && self.tunnel.is_none() && !self.offline,
            "Расширения сейчас недоступны"
        );
        ensure!(
            self.active == 0
                || if temp {
                    self.temp_ids.contains(&self.active)
                } else {
                    self.normal_views.contains(&self.active)
                },
            "Расширение недоступно в этой вкладке"
        );
        let dir = directory(&base, id).context("Переустановите расширение")?;
        let target = popup(id, &manifest(&dir).context("Нет manifest.json")?)
            .context("Нет окна расширения")?;
        if temp {
            ensure!(info(&base, id, "")["allowed"] == true, "Нет разрешения");
            self.temp_context()?;
        }
        self.tools.dismiss();
        let size = self
            .window
            .inner_size()
            .to_logical::<f64>(self.window.scale_factor());
        let y = v["y"].as_f64().unwrap_or(54.).clamp(0., 70.);
        let width = 380f64.min(size.width - 16.);
        let x = (v["x"].as_f64().unwrap_or(size.width) - width)
            .clamp(4., (size.width - width - 4.).max(4.));
        let rect = wry::Rect {
            position: LogicalPosition::new(x, y).into(),
            size: LogicalSize::new(width, (size.height - y - 10.).clamp(100., 540.)).into(),
        };
        let origin = format!("chrome-extension://{id}/");
        let ctx = if temp {
            &mut self.temporary.as_mut().unwrap().ctx
        } else {
            &mut self.normal
        };
        let view = WebViewBuilder::new_with_web_context(ctx)
            .with_additional_browser_args(browser::ARGS)
            .with_browser_extensions_enabled(true)
            .with_bounds(rect)
            .with_navigation_handler(move |s| s.starts_with(&origin) || s == "about:blank")
            .with_new_window_req_handler(|_, _| NewWindowResponse::Deny)
            .with_devtools(false)
            .build_as_child(&self.window)?;
        let proxy = self.proxy.clone();
        self.popup_generation += 1;
        let n = self.popup_generation;
        unsafe {
            view.controller().add_LostFocus(
                &FocusChangedEventHandler::create(Box::new(move |_, _| {
                    let _ = proxy.send_event(Msg::HideAddon(n));
                    Ok(())
                })),
                &mut 0,
            )?;
        }
        use windows::Win32::UI::WindowsAndMessaging::{
            HWND_TOP, SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE, SetWindowPos,
        };
        unsafe {
            SetWindowPos(
                view.hwnd(),
                Some(HWND_TOP),
                0,
                0,
                0,
                0,
                SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE,
            )?;
        }
        view.load_url(&target)?;
        view.focus()?;
        self.popup = Some(view);
        Ok(())
    }
}
