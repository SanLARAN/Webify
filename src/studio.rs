use crate::{App, BAR, CHROME, Proxy, bounds, send, text};
use anyhow::{Context, Result, ensure};
use base64::{Engine, engine::general_purpose::STANDARD};
use serde_json::{Value, json};
use std::{cell::Cell, collections::HashSet, rc::Rc};
use tao::{
    dpi::{LogicalPosition, LogicalSize, PhysicalPosition, PhysicalSize},
    window::Window,
};
use webview2_com::{
    CapturePreviewCompletedHandler, GetFaviconCompletedHandler, Microsoft::Web::WebView2::Win32::*,
    WebResourceRequestedEventHandler,
};
use windows::{
    Win32::{
        System::Com::{IStream, STREAM_SEEK_END, STREAM_SEEK_SET},
        UI::{
            Shell::SHCreateMemStream,
            WindowsAndMessaging::{HWND_TOP, SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE, SetWindowPos},
        },
    },
    core::{Interface, w},
};
use wry::{Rect, WebContext, WebView, WebViewBuilder, WebViewExtWindows};

#[derive(Default)]
pub struct Tools {
    pub peer: Option<u64>,
    ratio: f64,
    pub direct: HashSet<u64>,
    pub direct_ctx: Option<WebContext>,
    pub ads: Rc<Cell<bool>>,
    card: Option<WebView>,
}
impl Tools {
    pub fn reset(&mut self) {
        self.peer = None;
        self.direct.clear();
        self.direct_ctx = None;
        self.dismiss();
    }
    pub fn dismiss(&self) {
        if let Some(c) = &self.card {
            let _ = c.set_visible(false);
        }
    }
    pub fn rect(&self, w: &Window, left: u32, id: u64) -> Rect {
        let full = bounds(w, BAR, left);
        let Some(other) = self.peer else { return full };
        let s = w.scale_factor();
        let a = full.position.to_physical::<i32>(s);
        let size = full.size.to_physical::<u32>(s);
        let (x, width) = partition(size.width, (s * 8.) as u32, self.ratio, other == id);
        Rect {
            position: PhysicalPosition::new(a.x + x as i32, a.y).into(),
            size: PhysicalSize::new(width, size.height).into(),
        }
    }
}
fn partition(width: u32, gap: u32, ratio: f64, left: bool) -> (u32, u32) {
    let available = width.saturating_sub(gap);
    let first = (available as f64 * ratio.clamp(0., 1.)).round() as u32;
    if left {
        (0, first.max(1))
    } else {
        (first + gap, available.saturating_sub(first).max(1))
    }
}
const ADS: &[&str] = &[
    "doubleclick.net",
    "googlesyndication.com",
    "googleadservices.com",
    "adservice.google.com",
    "adsystem.com",
    "amazon-adsystem.com",
    "adsrvr.org",
    "adnxs.com",
    "ads.yahoo.com",
    "ads.twitter.com",
    "adfox.ru",
    "an.yandex.ru",
    "ads.vk.com",
    "ad.mail.ru",
    "adform.net",
    "criteo.com",
    "criteo.net",
    "taboola.com",
    "outbrain.com",
    "ads.pubmatic.com",
    "rubiconproject.com",
    "ads.youtube.com",
    "adroll.com",
    "ads.linkedin.com",
];
fn blocked(uri: &str) -> bool {
    let Ok(url) = url::Url::parse(uri) else {
        return false;
    };
    let host = url.host_str().unwrap_or("").trim_end_matches('.');
    ADS.iter()
        .any(|d| host == *d || host.strip_suffix(d).is_some_and(|p| p.ends_with('.')))
}
pub fn blocker(view: &WebView, enabled: Rc<Cell<bool>>) -> Result<()> {
    unsafe {
        let env = view.environment();
        let wv = view.webview();
        // Skip navigation to documents. Check the actual host, never a substring in a URL.
        // Let WebView2 prefilter traffic so ordinary resources don't cross the COM bridge.
        for domain in ADS {
            let rule = windows::core::HSTRING::from(format!("*://*{domain}/*"));
            wv.AddWebResourceRequestedFilter(&rule, COREWEBVIEW2_WEB_RESOURCE_CONTEXT_ALL)?;
        }
        let cb = WebResourceRequestedEventHandler::create(Box::new(move |_, args| {
            if enabled.get()
                && let Some(a) = args
            {
                let mut kind = Default::default();
                a.ResourceContext(&mut kind)?;
                if kind == COREWEBVIEW2_WEB_RESOURCE_CONTEXT_DOCUMENT {
                    return Ok(());
                }
                let mut uri = Default::default();
                a.Request()?.Uri(&mut uri)?;
                if blocked(&webview2_com::take_pwstr(uri)) {
                    let r = env.CreateWebResourceResponse(
                        None,
                        204,
                        w!("No Content"),
                        w!("Cache-Control: no-store"),
                    )?;
                    a.SetResponse(&r)?;
                }
            }
            Ok(())
        }));
        wv.add_WebResourceRequested(&cb, &mut 0)?;
    }
    Ok(())
}
fn image(stream: &IStream, limit: u64) -> windows::core::Result<String> {
    unsafe {
        let mut len = 0;
        stream.Seek(0, STREAM_SEEK_END, Some(&mut len))?;
        if len == 0 || len > limit {
            return Ok(String::new());
        }
        stream.Seek(0, STREAM_SEEK_SET, None)?;
        let mut buf = vec![0u8; len as usize];
        let mut got = 0;
        stream
            .Read(buf.as_mut_ptr().cast(), len as u32, Some(&mut got))
            .ok()?;
        Ok(STANDARD.encode(&buf[..got as usize]))
    }
}
pub(crate) fn capture(page: &WebView, p: Proxy, id: u64, token: u64, icon: bool) -> Result<()> {
    unsafe {
        let wv = page.webview();
        if icon {
            wv.cast::<ICoreWebView2_15>()?.GetFavicon(
                COREWEBVIEW2_FAVICON_IMAGE_FORMAT_PNG,
                &GetFaviconCompletedHandler::create(Box::new(move |status, stream| {
                    if status.is_ok()
                        && let Some(s) = stream
                    {
                        send(
                            &p,
                            json!({"event":"favicon","id":id,"data":image(&s,128*1024)?}),
                        );
                    }
                    Ok(())
                })),
            )?;
        } else {
            let stream = SHCreateMemStream(None).context("Не удалось создать миниатюру")?;
            let s = stream.clone();
            wv.CapturePreview(
                COREWEBVIEW2_CAPTURE_PREVIEW_IMAGE_FORMAT_JPEG,
                &stream,
                &CapturePreviewCompletedHandler::create(Box::new(move |status| {
                    let data = if status.is_ok() {
                        image(&s, 4 * 1024 * 1024).unwrap_or_default()
                    } else {
                        String::new()
                    };
                    #[cfg(test)]
                    eprintln!("CapturePreview returned {status:?}, bytes {}", data.len());
                    send(
                        &p,
                        json!({"event":"thumbnail","id":id,"token":token,"data":data}),
                    );
                    Ok(())
                })),
            )?;
        }
    }
    Ok(())
}
pub(crate) fn make_card(
    window: &Window,
    proxy: Proxy,
    rect: Rect,
    script: &str,
) -> Result<WebView> {
    let js = script.replace('<', "\\u003c");
    let html = std::sync::Mutex::new(
        format!("{}<script>{js}</script>", include_str!("../ui/card.html")).into_bytes(),
    );

    Ok(WebViewBuilder::new()
        .with_bounds(rect)
        .with_transparent(true)
        .with_custom_protocol("webifycard".into(), move |_, _| {
            wry::http::Response::builder()
                .header("Content-Type", "text/html; charset=utf-8")
                .header("Cache-Control", "no-store")
                .body(std::borrow::Cow::Owned(std::mem::take(
                    &mut *html.lock().unwrap(),
                )))
                .unwrap()
        })
        .with_navigation_handler(|s| {
            s == "http://webifycard.localhost/" || s == "webifycard://localhost/"
        })
        .with_ipc_handler(move |req| {
            if req.uri().host() == Some("webifycard.localhost")
                && req.body().len() < 5_000_000
                && let Ok(mut msg) = serde_json::from_str::<Value>(req.body())
                && matches!(
                    text(&msg, "cmd"),
                    "close" | "volume" | "pip" | "tracks" | "file" | "vpn" | "route" | "speech"
                )
            {
                msg["event"] = json!("mix");
                send(&proxy, msg)
            }
        })
        .with_url("webifycard://localhost/")
        .with_focused(false)
        .with_devtools(false)
        .build_as_child(window)?)
}

impl App {
    pub fn studio(&mut self, op: &str, id: u64, v: &Value) -> Result<()> {
        match op {
            "panes" => {
                let old = self.tools.peer;
                self.tools.peer = (id > 0
                    && id != self.active
                    && id != CHROME
                    && self.pages.contains_key(&id)
                    && self.pages.contains_key(&self.active))
                .then_some(id);
                self.tools.ratio = v["ratio"].as_f64().unwrap_or(0.5);
                if old != self.tools.peer || v["refresh"] == true {
                    for (&key, page) in &self.pages {
                        if Some(key) == old || key == self.active || Some(key) == self.tools.peer {
                            let watch = self.tools.peer.is_some()
                                && (Some(key) == self.tools.peer || self.active == key);
                            let _ = page.evaluate_script(&format!("window.__webifyWatch={watch};window.dispatchEvent(new Event('webify-split-reset'))"));
                        }
                    }
                }
                self.layout();
            }
            "card" => {
                if v["hide"] == true {
                    self.tools.dismiss();
                    return Ok(());
                }
                let live = v["live"].is_object();
                let width = if live { 268. } else { 296. };
                let height = if live {
                    180.
                } else if v["update"] == true {
                    126.
                } else {
                    210.
                };
                let h = self
                    .window
                    .inner_size()
                    .to_logical::<f64>(self.window.scale_factor())
                    .height;
                let y = v["y"]
                    .as_f64()
                    .unwrap_or(80.)
                    .clamp(4., (h - height - 6.).max(4.));
                let rect = Rect {
                    position: LogicalPosition::new(self.left as f64 + 5., y).into(),
                    size: LogicalSize::new(width, height).into(),
                };
                let data = json!([
                    text(v, "title"),
                    text(v, "detail"),
                    text(v, "image"),
                    v["update"] == true,
                    v["live"]
                ]);
                let script = format!("window.paint?.({data})");
                if let Some(c) = &self.tools.card {
                    c.set_bounds(rect)?;
                    c.evaluate_script(&script)?;
                    c.set_visible(true)?;
                } else {
                    self.tools.card =
                        Some(make_card(&self.window, self.proxy.clone(), rect, &script)?);
                }
                if let Some(c) = &self.tools.card {
                    if live {
                        let _ = c.focus();
                    }
                    unsafe {
                        let _ = SetWindowPos(
                            c.hwnd(),
                            Some(HWND_TOP),
                            0,
                            0,
                            0,
                            0,
                            SWP_NOSIZE | SWP_NOMOVE | SWP_NOACTIVATE,
                        );
                    }
                }
            }
            "capture" | "favicon" => {
                if (id == self.active || Some(id) == self.tools.peer || op == "favicon")
                    && let Some(page) = self.pages.get(&id)
                {
                    let _ = capture(
                        page,
                        self.proxy.clone(),
                        id,
                        v["token"].as_u64().unwrap_or(0),
                        op == "favicon",
                    );
                }
            }
            "route" => {
                ensure!(
                    self.tunnel.is_some() && !self.offline && id > 0 && id != CHROME,
                    "Сначала подключите VPN"
                );
                let url = text(v, "url");
                ensure!(
                    crate::bookmarks::web(url) && self.pages.contains_key(&id),
                    "Вкладка недоступна"
                );
                let direct = v["direct"] == true;
                let old = self.tools.direct.contains(&id);
                if direct {
                    self.tools.direct.insert(id);
                } else {
                    self.tools.direct.remove(&id);
                }
                if let Err(e) = self.page(id, url, true, v["otp"] == true) {
                    if old {
                        self.tools.direct.insert(id);
                    } else {
                        self.tools.direct.remove(&id);
                    }
                    return Err(e);
                }
                self.layout();
                self.emit(json!({"event":"route","id":id,"direct":direct}));
            }
            "media" => {
                if let Some(page) = self.pages.get(&id) {
                    let cmd = text(v, "cmd");
                    ensure!(
                        matches!(cmd, "volume" | "pip" | "captions" | "tracks"),
                        "Неизвестная команда"
                    );
                    if cmd == "pip" {
                        self.pending_pip = Some(id);
                    }
                    if cmd == "volume" {
                        let mute = v["value"].as_f64() == Some(0.);
                        unsafe {
                            page.webview().cast::<ICoreWebView2_8>()?.SetIsMuted(mute)?;
                        }
                    }
                    page.evaluate_script(&format!(
                        "window.__webifyMedia?.({},{})",
                        json!(cmd),
                        v["value"]
                    ))?;
                }
            }
            _ => {}
        }
        Ok(())
    }
}
#[test]
fn ad_hosts() {
    assert!(blocked("https://a.doubleclick.net/img"));
    assert!(!blocked("https://notdoubleclick.net/"));
    assert!(!blocked("https://site.org/?x=adfox.ru"));
}
#[test]
fn split_bounds() {
    for r in [0.01, 0.2, 0.5, 0.9, 0.99] {
        let (_, left) = partition(927, 8, r, true);
        let (x, right) = partition(927, 8, r, false);
        assert_eq!(left + 8, x);
        assert_eq!(x + right, 927);
    }
}

impl App {
    pub fn restore_mini(&mut self) -> Result<()> {
        use tao::platform::windows::WindowExtWindows;
        if let Some((id, _)) = &self.mini
            && let Some(view) = self.pages.get(id)
        {
            view.reparent(self.window.hwnd())?;
            let _ = view.evaluate_script("window.__webifyMini?.(false)");
        }
        self.mini = None;
        self.layout();
        Ok(())
    }
    pub fn pop_video(
        &mut self,
        id: u64,
        event_loop: &tao::event_loop::EventLoopWindowTarget<crate::Msg>,
    ) -> Result<()> {
        use tao::{platform::windows::WindowExtWindows, window::WindowBuilder};
        ensure!(
            id == self.active && !self.covered && id != 0 && id != CHROME,
            "Откройте вкладку с видео"
        );
        self.restore_mini()?;
        let view = self.pages.get(&id).context("Вкладка закрыта")?;
        let pos = self.window.inner_position().unwrap_or_default();
        let size = self.window.inner_size();
        let scale = self.window.scale_factor();
        let mini = WindowBuilder::new()
            .with_title("Webify  ·  Мини-плеер")
            .with_visible(false)
            .with_always_on_top(true)
            .with_inner_size(LogicalSize::new(464., 261.))
            .with_min_inner_size(LogicalSize::new(256., 144.))
            .with_position(PhysicalPosition::new(
                pos.x + size.width.saturating_sub((500. * scale) as u32) as i32,
                pos.y + size.height.saturating_sub((350. * scale) as u32) as i32,
            ))
            .build(event_loop)?;
        view.reparent(mini.hwnd())?;
        let _ = view.evaluate_script("window.__webifyMini?.(true)");
        mini.set_visible(true);
        self.mini = Some((id, mini));
        self.layout();
        self.emit(json!({"event":"popped","id":id}));
        Ok(())
    }
}
