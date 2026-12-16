use crate::{Proxy, bookmarks::web, send};
use anyhow::Result;
use serde_json::json;
use tao::{
    dpi::{PhysicalPosition, PhysicalSize},
    window::Window,
};
use webview2_com::{
    AcceleratorKeyPressedEventHandler, HistoryChangedEventHandler,
    Microsoft::Web::WebView2::Win32::*, NavigationCompletedEventHandler,
};
use windows::Win32::UI::Input::KeyboardAndMouse::{GetKeyState, VK_CONTROL, VK_SHIFT};
use windows::core::Interface;
use wry::{
    NewWindowResponse, PageLoadEvent, Rect, WebContext, WebView, WebViewBuilder,
    WebViewBuilderExtWindows, WebViewExtWindows,
};

// Consent is a separate Google origin. Check every redirect, including the return URL.
fn store_navigation(raw: &str) -> bool {
    url::Url::parse(raw).is_ok_and(|url| {
        url.scheme() == "https"
            && url.username().is_empty()
            && url.password().is_none()
            && url.port().is_none()
            && matches!(
                url.host_str(),
                Some("chromewebstore.google.com" | "consent.google.com")
            )
    })
}

#[test]
fn store_consent_round_trip() {
    for url in [
        "https://chromewebstore.google.com/category/extensions",
        "https://consent.google.com/m?continue=https%3A%2F%2Fchromewebstore.google.com%2F",
        "https://consent.google.com/save",
        "https://chromewebstore.google.com/search/reader?hl=ru",
    ] {
        assert!(store_navigation(url), "{url}");
    }
    for url in [
        "http://consent.google.com/",
        "https://consent.google.com:444/",
        "https://consent.google.com.example.org/",
        "https://consent.google.com@example.org/",
        "https://example.org@chromewebstore.google.com/",
        "https://www.google.com/",
        "https://example.org/?continue=https://chromewebstore.google.com/",
        "about:blank",
    ] {
        assert!(!store_navigation(url), "{url}");
    }
}

pub const BAR: u32 = 62;
pub fn bounds(win: &Window, top: u32, left: u32) -> Rect {
    let size = win.inner_size();
    let scale = |v: u32| (v as f64 * win.scale_factor()).round() as u32;
    let (x, y) = (scale(left), scale(top));
    let margin = if top > 0 { scale(10) } else { 0 };
    Rect {
        position: PhysicalPosition::new(x as i32, y as i32).into(),
        size: PhysicalSize::new(
            size.width.saturating_sub(x + margin).max(1),
            size.height.saturating_sub(y + margin).max(1),
        )
        .into(),
    }
}

pub fn keys(view: &WebView, proxy: Proxy) -> Result<()> {
    unsafe {
        let cb = AcceleratorKeyPressedEventHandler::create(Box::new(move |_, args| {
            if let Some(args) = args {
                let mut k = 0;
                let mut kind = Default::default();
                args.KeyEventKind(&mut kind)?;
                args.VirtualKey(&mut k)?;
                if kind != COREWEBVIEW2_KEY_EVENT_KIND_KEY_DOWN {
                    return Ok(());
                }
                let ctrl = GetKeyState(VK_CONTROL.0 as i32) < 0;
                let shift = GetKeyState(VK_SHIFT.0 as i32) < 0;
                let cmd = match (ctrl, k) {
                    (true, 84) if shift => "restore",
                    (true, 84) => "new",
                    (true, 87) => "close",
                    (true, 76) => "address",
                    (true, 82) | (_, 116) => "reload",
                    (true, 68) => "bookmark",
                    (true, 72) => "history",
                    (true, 74) => "downloads",
                    (true, 9) if shift => "prev",
                    (true, 9) => "next",
                    (true, 80) if shift => "private",
                    _ => return Ok(()),
                };
                args.SetHandled(true)?;
                send(&proxy, json!({"event":"key","cmd":cmd}));
            }
            Ok(())
        }));
        view.controller().add_AcceleratorKeyPressed(&cb, &mut 0)?;
    }
    Ok(())
}
pub fn password_prompt(view: &WebView, enabled: bool) -> Result<()> {
    unsafe {
        let profile = view
            .webview()
            .cast::<ICoreWebView2_13>()?
            .Profile()?
            .cast::<ICoreWebView2Profile6>()?;
        profile.SetIsPasswordAutosaveEnabled(enabled)?;
    }
    Ok(())
}
pub struct PageOptions<'a> {
    pub window: &'a Window,
    pub proxy: Proxy,
    pub id: u64,
    pub private: bool,
    pub port: Option<u16>,
    pub bypass: &'a str,
    pub otp: bool,
    pub pinterest: bool,
    pub passwords: bool,
    pub url: &'a str,
}
pub const ARGS: &str = "--disable-features=msWebOOUI,msPdfOOUI --disable-background-networking --force-webrtc-ip-handling-policy=disable_non_proxied_udp";
pub fn create(context: &mut WebContext, opts: PageOptions) -> Result<WebView> {
    create_mode(context, opts, false)
}
pub fn create_mode(
    context: &mut WebContext,
    opts: PageOptions,
    temporary: bool,
) -> Result<WebView> {
    let PageOptions {
        window,
        proxy,
        id,
        private,
        port,
        bypass,
        otp,
        pinterest,
        passwords,
        url,
    } = opts;
    let (load, title, popup, history) =
        (proxy.clone(), proxy.clone(), proxy.clone(), proxy.clone());
    let mut args = ARGS.to_string();
    if let Some(p) = port {
        args.push_str(&format!(
            " --disable-quic --proxy-server=socks5://127.0.0.1:{p} --proxy-bypass-list=<-loopback>{bypass}"
        ))
    }
    let status = proxy.clone();
    let mut builder = WebViewBuilder::new_with_web_context(context)
        .with_additional_browser_args(args)
        .with_browser_extensions_enabled(!private||temporary)
        .with_incognito(private&&!temporary)
        .with_visible(false)
        .with_bounds(bounds(window, BAR, 272))
        .with_navigation_handler(move |s| {
            if id == crate::CHROME {
                let allowed = store_navigation(&s);
                if !allowed {send(&status,json!({"event":"refused","id":id,"host":url::Url::parse(&s).ok().and_then(|u|u.host_str().map(str::to_owned))}));}
                allowed
            } else {
                web(&s) || s == "about:blank"
            }
        })
        .with_new_window_req_handler(move |s, _| {
            if web(&s) {
                send(&popup, json!({"event":"popup","id":id,"url":s}))
            }
            NewWindowResponse::Deny
        })
        .with_document_title_changed_handler(move |t| {
            send(&title, json!({"event":"title","id":id,"title":t}))
        })
        .with_on_page_load_handler(move |e, s| {
            send(
                &load,
                json!({"event":"load","id":id,"url":s,"busy":matches!(e,PageLoadEvent::Started)}),
            )
        });
    if pinterest {
        builder = builder.with_initialization_script(include_str!("../ui/pinterest.js"));
    }
    if otp {
        builder = builder.with_initialization_script(include_str!("../ui/otp.js"));
    }
    if id != 0 && id != crate::CHROME {
        builder = builder.with_initialization_script_for_main_only(include_str!("../ui/media-guard.js"), false);
        builder = builder.with_initialization_script(concat!(
            "(() => {\n",
            include_str!("../ui/captions.js"),
            "\n",
            include_str!("../ui/page.js"),
            "\n})();"
        ));
        let p = proxy.clone();
        builder = builder.with_ipc_handler(move |req| {
            if let Some(raw) = req
                .body()
                .strip_prefix("middle:")
                .filter(|s| s.len() <= 8192 && web(s))
            {
                send(&p, json!({"event":"middle","id":id,"url":raw}));
            } else if matches!(
                req.body().as_str(),
                "hasMedia" | "noMedia" | "page-enter" | "pane-enter" | "pane-leave" | "noVideo" | "noCaptions" | "pipFailed"
            ) {
                send(&p, json!({"event":req.body(),"id":id}));
            } else if otp && matches!(req.body().as_str(), "otp" | "hide") {
                send(
                    &p,
                    json!({"event":"field","id":id,"visible":req.body()=="otp"}),
                );
            } else if pinterest
                && req.body().len() < 150000
                && crate::pins::supported(&req.uri().to_string())
                && let Ok(v) = serde_json::from_str::<serde_json::Value>(req.body())
                && matches!(v["pins"].as_str(), Some("save" | "download"))
                && let Ok(items) = crate::pins::validate(&v)
            {
                send(
                    &p,
                    json!({"event":"pins","id":id,"action":v["pins"],"items":items}),
                );
            }
        });
    }
    let view = builder.build_as_child(window)?;
    if !private {
        password_prompt(&view, passwords)?;
    }
    keys(&view, proxy.clone())?;
    unsafe {
        // NavigationCompleted is for the main frame, unlike WebResourceResponseReceived.
        // Never replace a page because a thumbnail, iframe or API request returned 404.
        if id != 0 && id != crate::CHROME {
            let audio = proxy.clone();
            let changed = webview2_com::IsDocumentPlayingAudioChangedEventHandler::create(
                Box::new(move |wv, _| {
                    if let Some(wv) = wv {
                        let mut playing = Default::default();
                        wv.cast::<ICoreWebView2_8>()?
                            .IsDocumentPlayingAudio(&mut playing)?;
                        send(
                            &audio,
                            json!({"event":"audio","id":id,"playing":playing.as_bool()}),
                        );
                    }
                    Ok(())
                }),
            );
            view.webview()
                .cast::<ICoreWebView2_8>()?
                .add_IsDocumentPlayingAudioChanged(&changed, &mut 0)?;
            let favicon = proxy.clone();
            let changed =
                webview2_com::FaviconChangedEventHandler::create(Box::new(move |_, _| {
                    send(&favicon, json!({"event":"iconChanged","id":id}));
                    Ok(())
                }));
            view.webview()
                .cast::<ICoreWebView2_15>()?
                .add_FaviconChanged(&changed, &mut 0)?;
            let fullscreen = proxy.clone();
            let changed = webview2_com::ContainsFullScreenElementChangedEventHandler::create(
                Box::new(move |wv, _| {
                    if let Some(wv) = wv {
                        let mut enabled = Default::default();
                        wv.ContainsFullScreenElement(&mut enabled)?;
                        let _ =
                            fullscreen.send_event(crate::Msg::Fullscreen(id, enabled.as_bool()));
                    }
                    Ok(())
                }),
            );
            view.webview()
                .add_ContainsFullScreenElementChanged(&changed, &mut 0)?;
            let on_complete = NavigationCompletedEventHandler::create(Box::new(move |wv, args| {
                if let (Some(wv), Some(args)) = (wv, args) {
                    let mut code = 0;
                    if let Ok(status) = args.cast::<ICoreWebView2NavigationCompletedEventArgs2>() {
                        status.HttpStatusCode(&mut code)?;
                    }
                    if code == 404 {
                        let mut src = Default::default();
                        wv.Source(&mut src)?;
                        let url = webview2_com::take_pwstr(src);
                        if web(&url) {
                            send(&history, json!({"event":"notFound","id":id,"url":url}));
                        }
                    }
                }
                Ok(())
            }));
            view.webview()
                .add_NavigationCompleted(&on_complete, &mut 0)?;
        }
        let history = proxy.clone();
        let cb = HistoryChangedEventHandler::create(Box::new(move |wv, _| {
            if let Some(wv) = wv {
                let (mut back, mut forward, mut src) =
                    (Default::default(), Default::default(), Default::default());
                wv.CanGoBack(&mut back)?;
                wv.CanGoForward(&mut forward)?;
                wv.Source(&mut src)?;
                let url = webview2_com::take_pwstr(src);
                if web(&url) {
                    send(
                        &history,
                        json!({"event":"nav","id":id,"url":url,"back":back.as_bool(),"forward":forward.as_bool()}),
                    )
                }
            }
            Ok(())
        }));
        view.webview().add_HistoryChanged(&cb, &mut 0)?;
    }
    if !url.is_empty() {
        view.load_url(url)?
    }
    Ok(view)
}
