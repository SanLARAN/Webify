use super::*;
use std::io::{BufRead, BufReader, Write};
use tao::platform::{run_return::EventLoopExtRunReturn, windows::EventLoopBuilderExtWindows};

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
    let mut captured = false;
    let mut pip = false;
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
        if let Event::UserEvent(Msg::Ui(v)) = event {
            if v["event"] == "mix" && v["value"] == 0 && v["id"] == 1 {
                ipc_ok = true
            }
            if v["event"] == "title" && text(&v, "title").starts_with("media:") {
                pip = text(&v, "title") == "media:ok";
                eprintln!("WebView2 {}", text(&v, "title"));
                studio::capture(&view, proxy.clone(), 1, 1, false).unwrap();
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
                view.load_url(&format!("{base}/missing")).unwrap()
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
