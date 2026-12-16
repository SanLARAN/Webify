use super::*;
use std::io::{BufRead, BufReader, Write};
use tao::platform::{run_return::EventLoopExtRunReturn, windows::EventLoopBuilderExtWindows};

#[test]
fn mute_only_target_tab() -> Result<()> {
    use webview2_com::Microsoft::Web::WebView2::Win32::ICoreWebView2_8;
    use windows::core::Interface;
    use wry::WebViewExtWindows;

    let dir = tempfile::tempdir()?;
    let events = EventLoopBuilder::<Msg>::with_user_event()
        .with_any_thread(true)
        .build();
    let window = WindowBuilder::new().with_visible(false).build(&events)?;
    let mut ctx = WebContext::new(Some(dir.path().join("test")));
    let mut blank = || {
        WebViewBuilder::new_with_web_context(&mut ctx)
            .with_html("<html></html>")
            .build_as_child(&window)
    };
    let (shell, a, b) = (blank()?, blank()?, blank()?);
    let mut app = App::new(window, shell, events.create_proxy(), dir.path().to_owned());
    app.pages.insert(1, a);
    app.pages.insert(2, b);
    for muted in [true, false] {
        app.studio("media", 2, &json!({"cmd":"mute", "value":muted}))?;
        for id in [1, 2] {
            let mut value = windows::core::BOOL::default();
            unsafe {
                app.pages[&id]
                    .webview()
                    .cast::<ICoreWebView2_8>()?
                    .IsMuted(&mut value)?;
            }
            assert_eq!(value.as_bool(), id == 2 && muted);
        }
    }
    Ok(())
}

#[test]
fn webview_http_status() -> Result<()> {
    let server = std::net::TcpListener::bind("127.0.0.1:0")?;
    let base = format!("http://{}", server.local_addr()?);
    std::thread::spawn(move || {
        for mut c in server.incoming().flatten() {
            std::thread::spawn(move || {
                let mut r = BufReader::new(&c);
                let mut request = String::new();
                if r.read_line(&mut request).is_err() {
                    return;
                }
                for line in r.lines().map_while(Result::ok) {
                    if line.is_empty() {
                        break;
                    }
                }
                let (status, html) = if request.starts_with("GET /ok ") {
                    (
                        "200 OK",
                        "<html><video muted></video><img src='/bad.png'><iframe src='/badframe'></iframe></html>",
                    )
                } else {
                    ("404 Not Found", "<html><title>missing</title>oops</html>")
                };
                let _ = write!(
                    c,
                    "HTTP/1.1 {status}\r\nContent-Type: text/html\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{html}",
                    html.len()
                );
            });
        }
    });
    let dir = tempfile::tempdir()?;
    let mut events = EventLoopBuilder::<Msg>::with_user_event()
        .with_any_thread(true)
        .build();
    let window = WindowBuilder::new().with_visible(false).build(&events)?;
    let mut ctx = WebContext::new(Some(dir.path().join("test")));
    let view = browser::create(
        &mut ctx,
        PageOptions {
            proxy: events.create_proxy(),
            window: &window,
            id: 1,
            url: &format!("{base}/ok"),
            private: true,
            otp: false,
            pinterest: true,
            passwords: false,
            port: None,
            bypass: "",
        },
    )?;
    view.set_visible(true)?;
    studio::blocker(&view, std::rc::Rc::new(std::cell::Cell::new(true)))?;
    let proxy = events.create_proxy();
    // Generate sound only inside a muted, isolated test WebView.
    use windows::core::Interface;
    use wry::WebViewExtWindows;
    unsafe {
        view.webview()
            .cast::<webview2_com::Microsoft::Web::WebView2::Win32::ICoreWebView2_8>()?
            .SetIsMuted(true)?;
    }
    let mut audio_played = false;
    let mut audio_stopped = false;
    let mut captured = false;
    let mut pip = false;
    let mut full = Vec::new();
    let mut ipc_ok = false;
    let _card = studio::make_card(
        &window,
        proxy.clone(),
        bounds(&window, BAR, 20),
        r#"window.paint(["example","direct","",false,{"seq":5,"id":1,"volume":40}]);document.getElementById('mute').click()"#,
    )?;

    let deadline = Instant::now() + Duration::from_secs(16);
    let mut missing = Vec::new();
    let mut loaded = Vec::new();
    events.run_return(|event, _, flow| {
        if Instant::now() >= deadline {
            *flow = ControlFlow::Exit;
            return;
        }
        *flow = ControlFlow::WaitUntil(deadline);
        if let Event::UserEvent(Msg::Fullscreen(1, on)) = event {
            full.push(on);
            if on {
                window.set_fullscreen(Some(tao::window::Fullscreen::Borderless(window.current_monitor())));
                view.set_bounds(bounds(&window,0,0)).unwrap();
                view.evaluate_script("document.exitFullscreen()").unwrap();
            } else {
                window.set_fullscreen(None);
                studio::capture(&view, proxy.clone(), 1, 1, false).unwrap();
            }
        }
        if let Event::UserEvent(Msg::Ui(v)) = event {
            if v["event"] == "mix" && v["value"] == 0 && v["id"] == 1 {
                ipc_ok = true
            }
            if v["event"] == "title" && text(&v, "title").starts_with("media:") {
                pip = text(&v, "title") == "media:ok";
                eprintln!("WebView2 {}", text(&v, "title"));
                view.evaluate_script("document.querySelector('video').requestFullscreen()").unwrap();
            }
            let url = text(&v, "url");
            if v["event"] == "load" && v["busy"] == false {
                loaded.push(url.to_owned());
                if url.ends_with("/ok") {
                    view.evaluate_script(r#"
                        (async()=>{
                          const video=document.querySelector('video'),canvas=document.createElement('canvas');
                          canvas.getContext('2d').fillRect(0,0,10,10);
                          video.srcObject=canvas.captureStream(10);
                          try {
                            await video.play();
                            await window.__webifyMedia('captions',[[0,4,'Webify']]);
                            await window.__webifyMedia('pip');
                            if(document.pictureInPictureElement!==video) throw Error('PiP unavailable');
                            if(video.textTracks[0].mode!=='showing') throw Error('Missing captions');
                            await window.__webifyMedia('pip');
                            if(document.pictureInPictureElement || video.paused || !video.isConnected) throw Error('Video lost');
                            document.title='media:ok';
                          }catch(err){document.title='media:'+err.message}
                        })()
                    "#).unwrap();
                }
            }
            if v["event"] == "thumbnail" {
                captured = text(&v, "data").starts_with("/9j/");
                view.evaluate_script(r#"
                    window.audio = new AudioContext();
                    const tone=audio.createOscillator();
                    tone.connect(audio.destination);
                    audio.resume();
                    tone.start();
                    tone.stop(audio.currentTime+.65);
                "#).unwrap();
            }
            if v["event"]=="audio" && v["id"]==1 {
                if v["playing"]==true {audio_played=true}
                else if audio_played && !audio_stopped {
                    audio_stopped=true;
                    view.load_url(&format!("{base}/missing")).unwrap();
                }
            }
            if v["event"] == "notFound" {
                missing.push(url.to_owned());
            }
            if !missing.is_empty() && ipc_ok {
                *flow = ControlFlow::Exit;
            }
        }
    });
    assert!(ipc_ok, "Mixer IPC missing");
    assert!(pip, "Video Picture-in-Picture missing");
    assert_eq!(full, [true, false]);
    assert!(
        audio_played && audio_stopped,
        "WebView2 did not report playback changes"
    );
    assert!(captured, "WebView2 preview missing");
    assert!(loaded.iter().any(|u| u.ends_with("/ok")), "{loaded:?}");
    assert_eq!(missing, [format!("{base}/missing")]);
    Ok(())
}

// Opt in separately. Load only the public catalog, never submit Google's consent form.
#[test]
#[ignore = "requires a network connection to Google and its own event loop"]
fn chrome_store_landing() -> Result<()> {
    let dir = tempfile::tempdir()?;
    let mut events = EventLoopBuilder::<Msg>::with_user_event()
        .with_any_thread(true)
        .build();
    let window = WindowBuilder::new().with_visible(false).build(&events)?;
    let mut ctx = WebContext::new(Some(dir.path().join("store")));
    let view = browser::create(
        &mut ctx,
        PageOptions {
            proxy: events.create_proxy(),
            window: &window,
            id: CHROME,
            url: "https://chromewebstore.google.com/category/extensions",
            private: true,
            otp: false,
            pinterest: false,
            passwords: false,
            port: None,
            bypass: "",
        },
    )?;
    view.set_visible(true)?;
    let deadline = Instant::now() + Duration::from_secs(40);
    let mut ready = false;
    events.run_return(|event,_,flow| {
        if Instant::now() >= deadline {
            *flow=ControlFlow::Exit;
            return;
        }
        *flow=ControlFlow::WaitUntil(deadline);
        if let Event::UserEvent(Msg::Ui(v))=event {
            if v["event"]=="refused" {
                eprintln!("Refused host {}",text(&v,"host"));
                *flow=ControlFlow::Exit;
            } else if v["event"]=="load" && v["busy"]==false {
                view.evaluate_script(r#"
                    if (document.body?.innerText.trim().length > 20 && !document.querySelector('#main-frame-error')) {
                      document.title='Webify landing '+location.origin;
                    }
                "#).unwrap();
            } else if v["event"]=="title" && text(&v,"title").starts_with("Webify landing ") {
                let origin=text(&v,"title").trim_start_matches("Webify landing ");
                eprintln!("Store landing: {origin}");
                ready=matches!(origin,"https://consent.google.com"|"https://chromewebstore.google.com");
                *flow=ControlFlow::Exit;
            }
        }
    });
    assert!(ready, "Google didn't display a consent or store page");
    Ok(())
}

// Public video, isolated profile. No sign-in, no interactions with consent dialogs.
#[test]
#[ignore = "requires network access to YouTube and its own event loop"]
fn youtube_fullscreen() -> Result<()> {
    let dir = tempfile::tempdir()?;
    let mut events = EventLoopBuilder::<Msg>::with_user_event()
        .with_any_thread(true)
        .build();
    let window = WindowBuilder::new()
        .with_visible(false)
        .with_decorations(false)
        .with_inner_size(LogicalSize::new(1100., 760.))
        .build(&events)?;
    let mut ctx = WebContext::new(Some(dir.path().join("shell")));
    let shell = WebViewBuilder::new_with_web_context(&mut ctx)
        .with_html("<html></html>")
        .build_as_child(&window)?;
    let mut app = App::new(window, shell, events.create_proxy(), dir.path().to_owned());
    app.page(
        1,
        "https://www.youtube.com/watch?v=aqz-KE-bpKQ",
        true,
        false,
    )?;
    app.studio("media", 1, &json!({"cmd":"volume","value":0}))?;
    app.active = 1;
    app.layout();
    let deadline = Instant::now() + Duration::from_secs(40);
    let mut full = vec![];
    events.run_return(|event, _, flow| {
        if Instant::now() >= deadline {
            *flow = ControlFlow::Exit;
            return;
        }
        *flow = ControlFlow::WaitUntil(deadline);
        match event {
            Event::UserEvent(Msg::Ui(v)) if v["event"] == "load" && v["busy"] == false => {
                let host = url::Url::parse(text(&v, "url"))
                    .ok()
                    .and_then(|u| u.host_str().map(str::to_owned));
                eprintln!("Loaded host {host:?}");
                if host.as_deref() != Some("www.youtube.com") {
                    *flow = ControlFlow::Exit;
                    return;
                }
                app.pages[&1]
                    .evaluate_script(
                        r#"
                    const timer=setInterval(()=>{
                      const button=document.querySelector('#movie_player .ytp-fullscreen-button');
                      if(button && !button.disabled){
                         clearInterval(timer);
                         button.click();
                      }
                    },300);
                "#,
                    )
                    .unwrap();
            }
            Event::UserEvent(Msg::Fullscreen(1, on)) => {
                app.fullscreen(on.then_some(1));
                full.push(on);
                if on {
                    assert!(app.window.fullscreen().is_some());
                    let rect = app.pages[&1].bounds().unwrap();
                    assert_eq!(
                        rect.position.to_physical::<i32>(app.window.scale_factor()),
                        tao::dpi::PhysicalPosition::new(0, 0)
                    );
                    assert_eq!(
                        rect.size.to_physical::<u32>(app.window.scale_factor()),
                        app.window.inner_size()
                    );
                    app.pages[&1]
                        .evaluate_script("setTimeout(()=>document.exitFullscreen(),350)")
                        .unwrap();
                } else {
                    assert!(app.window.fullscreen().is_none());
                    *flow = ControlFlow::Exit;
                }
            }
            _ => {}
        }
    });
    assert_eq!(full, [true, false]);
    Ok(())
}

// Explicit opt-in. The test only installs into a fresh WebView2 profile.
#[test]
#[ignore = "requires Chrome Web Store and its own temporary WebView2 profile"]
fn webstore_install() -> Result<()> {
    let dir = tempfile::tempdir()?;
    let base = dir.path().join("Extensions");
    fs::create_dir_all(&base)?;
    let id = "eimadpbcbfnmbkopoojfekhnkhdbieeh";
    let package = chrome::download(id, &base, None)?;
    let mut events = EventLoopBuilder::<Msg>::with_user_event()
        .with_any_thread(true)
        .build();
    let window = WindowBuilder::new().with_visible(false).build(&events)?;
    let mut ctx = WebContext::new(Some(dir.path().join("test")));
    let view = browser::create(
        &mut ctx,
        PageOptions {
            proxy: events.create_proxy(),
            window: &window,
            id: 0,
            url: "",
            private: false,
            otp: false,
            pinterest: false,
            passwords: false,
            port: None,
            bypass: "",
        },
    )?;
    let proxy = events.create_proxy();
    extensions::manage(
        &view,
        proxy.clone(),
        base.clone(),
        Some(package.persist()),
        None,
    )?;
    let deadline = Instant::now() + Duration::from_secs(30);
    let mut installed = false;
    let mut removed = false;
    events.run_return(|event, _, flow| {
        *flow = ControlFlow::WaitUntil(deadline);
        if Instant::now() >= deadline {
            *flow = ControlFlow::Exit;
            return;
        }
        if let Event::UserEvent(Msg::Ui(v)) = event {
            if v.get("error").is_some() {
                eprintln!("{}", v["error"]);
                *flow = ControlFlow::Exit;
                return;
            }
            match text(&v, "event") {
                "extensionsChanged" => {
                    extensions::manage(&view, proxy.clone(), base.clone(), None, None).unwrap()
                }
                "installed" if !installed => {
                    eprintln!("Installed {:?}", v["list"]);
                    assert_eq!(v["list"][0]["id"], id);
                    installed = true;
                    extensions::manage(&view, proxy.clone(), base.clone(), None, Some(id.into()))
                        .unwrap();
                }
                "installed" => {
                    removed = v["list"] == json!([]);
                    *flow = ControlFlow::Exit;
                }
                _ => {}
            }
        }
    });
    ensure!(installed && removed, "Install/remove did not complete");
    Ok(())
}

#[test]
#[ignore = "isolated WebView2 profiles"]
fn action_window() -> Result<()> {
    let dir = tempfile::tempdir()?;
    let base = dir.path().join("Extensions");
    fs::create_dir_all(&base)?;
    let path = base.join("sample");
    fs::create_dir_all(&path)?;
    fs::write(
        path.join("manifest.json"),
        r#"{"manifest_version":3,"name":"Test","version":"1","incognito":"split","action":{"default_popup":"popup.html"}}"#,
    )?;
    fs::write(
        path.join("popup.html"),
        r#"<title>loading</title><script src="test.js"></script>"#,
    )?;
    fs::write(
        path.join("test.js"),
        "document.title='ready:'+chrome.runtime.id",
    )?;
    let events = EventLoopBuilder::<Msg>::with_user_event()
        .with_any_thread(true)
        .build();
    let window = WindowBuilder::new().with_visible(false).build(&events)?;
    let mut ctx = WebContext::new(Some(dir.path().join("shell")));
    let shell = WebViewBuilder::new_with_web_context(&mut ctx)
        .with_html("<html></html>")
        .build_as_child(&window)?;
    let mut app = App::new(window, shell, events.create_proxy(), dir.path().to_owned());
    app.page(0, "", false, false)?;
    use webview2_com::{
        Microsoft::Web::WebView2::Win32::*, ProfileAddBrowserExtensionCompletedHandler,
        wait_with_pump,
    };
    use windows::core::{HSTRING, Interface};
    use wry::WebViewExtWindows;
    let (tx, rx) = std::sync::mpsc::channel();
    unsafe {
        let profile = app.pages[&0]
            .webview()
            .cast::<ICoreWebView2_13>()?
            .Profile()?
            .cast::<ICoreWebView2Profile7>()?;
        profile.AddBrowserExtension(
            &HSTRING::from(path.as_path()),
            &ProfileAddBrowserExtensionCompletedHandler::create(Box::new(move |_, ext| {
                let mut raw = Default::default();
                ext.unwrap().Id(&mut raw)?;
                tx.send(webview2_com::take_pwstr(raw)).unwrap();
                Ok(())
            })),
        )?;
    }
    let id = wait_with_pump(rx)?;
    fs::write(
        base.join(format!("installed-{id}")),
        path.to_string_lossy().as_bytes(),
    )?;
    let request = json!({"extension":id,"temporary":true,"allowed":true});
    assert!(app.popup_addon(&request).is_err());
    app.allow_addon(&request)?;
    for temporary in [false, true] {
        app.popup_addon(&json!({"extension":id,"temporary":temporary}))?;
        let view = app.popup.as_ref().unwrap();
        let limit = Instant::now() + Duration::from_secs(8);
        loop {
            let (tx, rx) = std::sync::mpsc::channel();
            view.evaluate_script_with_callback("document.title", move |v| {
                let _ = tx.send(v);
            })?;
            let title = wait_with_pump(rx)?;
            if title.contains(&format!("ready:{id}")) {
                break;
            }
            ensure!(Instant::now() < limit, "popup {temporary} failed {title}");
            std::thread::sleep(Duration::from_millis(40));
        }
        eprintln!("Verified action popup temporary={temporary}");
        app.popup = None;
    }
    app.end_temporary();
    app.allow_addon(&json!({"extension":id,"allowed":false}))?;
    assert!(app.popup_addon(&request).is_err());
    Ok(())
}

#[test]
fn sleep_and_download() -> Result<()> {
    use webview2_com::{DownloadStartingEventHandler, Microsoft::Web::WebView2::Win32::*};
    use windows::core::{HSTRING, Interface};
    use wry::WebViewExtWindows;
    let server = std::net::TcpListener::bind("127.0.0.1:0")?;
    let url = format!("http://{}/", server.local_addr()?);
    std::thread::spawn(move || {
        for mut c in server.incoming().flatten().take(6) {
            std::thread::spawn(move || {
                let mut r = BufReader::new(&c);
                let mut request = String::new();
                if r.read_line(&mut request).is_err() {
                    return;
                }
                for line in r.lines().map_while(Result::ok) {
                    if line.is_empty() {
                        break;
                    }
                }
                if request.starts_with("GET /sample ") {
                    let _ = write!(
                        c,
                        "HTTP/1.1 200 OK\r\nContent-Disposition: attachment; filename=\"test.txt\"\r\nContent-Type: text/plain\r\nContent-Length: 65536\r\nConnection: close\r\n\r\n"
                    );
                    for _ in 0..64 {
                        let _ = c.write_all(&[b'a'; 1024]);
                        std::thread::sleep(Duration::from_millis(28));
                    }
                } else {
                    let html = "<html><a href='/sample' download>test</a></html>";
                    let _ = write!(
                        c,
                        "HTTP/1.1 200 OK\r\nContent-Type: text/html\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{html}",
                        html.len()
                    );
                }
            });
        }
    });
    let dir = tempfile::tempdir()?;
    let mut events = EventLoopBuilder::<Msg>::with_user_event()
        .with_any_thread(true)
        .build();
    let window = WindowBuilder::new().with_visible(false).build(&events)?;
    let mut ctx = WebContext::new(Some(dir.path().join("shell")));
    let shell = WebViewBuilder::new_with_web_context(&mut ctx)
        .with_html("<html></html>")
        .build_as_child(&window)?;
    let mut app = App::new(window, shell, events.create_proxy(), dir.path().to_owned());
    let view = browser::create(
        &mut app.normal,
        PageOptions {
            proxy: events.create_proxy(),
            window: &app.window,
            id: 1,
            url: &url,
            private: false,
            otp: false,
            pinterest: false,
            passwords: false,
            port: None,
            bypass: "",
        },
    )?;
    let file = dir.path().join("test.txt");
    let destination = HSTRING::from(file.as_os_str());
    unsafe {
        view.webview()
            .cast::<ICoreWebView2_4>()?
            .add_DownloadStarting(
                &DownloadStartingEventHandler::create(Box::new(move |_, args| {
                    args.unwrap().SetResultFilePath(&destination)
                })),
                &mut 0,
            )?;
    }
    app.downloads
        .attach(&view, 1, false, events.create_proxy())?;
    app.pages.insert(1, view);
    let deadline = Instant::now() + Duration::from_secs(22);
    let mut entered = false;
    let (mut slept, mut paused, mut started, mut done) = (false, false, false, false);
    events.run_return(|event, _, flow| {
        *flow = ControlFlow::WaitUntil(deadline);
        if Instant::now() >= deadline {
            *flow = ControlFlow::Exit;
            return;
        }
        match event {
            Event::UserEvent(Msg::Ui(v)) if v["event"] == "page-enter" => entered = true,
            Event::UserEvent(Msg::Ui(v)) if v["event"] == "noMedia" && !started => {
                started = true;
                app.tab_power(1, true, 1).unwrap();
            }
            Event::UserEvent(Msg::Ui(v)) if v["event"] == "slept" => {
                slept = v["sleeping"] == true;
                app.tab_power(1, false, 2).unwrap();
                app.pages[&1].set_visible(true).unwrap();
                app.pages[&1]
                    .evaluate_script("document.dispatchEvent(new PointerEvent('pointerenter')); document.querySelector('a').click()")
                    .unwrap();
            }
            Event::UserEvent(Msg::Transfer(key)) => {
                if let Some(item) = app.downloads.update(&key, dir.path()).unwrap() {
                    let state = text(&item, "status");
                    println!("transfer {state} {}", item["bytes"]);
                    match state {
                        "active" if !paused && item["bytes"].as_i64().unwrap() > 0 => {
                            assert!(app.downloads.busy(1));
                            app.downloads.command(dir.path(), "pause", &key).unwrap();
                        }
                        "paused" => {
                            paused = true;
                            app.downloads.command(dir.path(), "resume", &key).unwrap();
                        }
                        "done" => {
                            done = true;
                            *flow = ControlFlow::Exit;
                        }
                        "failed" | "cancelled" => *flow = ControlFlow::Exit,
                        _ => (),
                    }
                }
            }
            _ => (),
        }
    });
    assert!(entered, "missing page-enter event from the child webview");
    assert!(started, "no media guard");
    assert!(slept, "TrySuspend was not confirmed");
    assert!(done && paused, "pause/resume failed");
    assert_eq!(file.metadata()?.len(), 65536);
    assert_eq!(downloads::Downloads::load(dir.path()).history().len(), 1);
    Ok(())
}
