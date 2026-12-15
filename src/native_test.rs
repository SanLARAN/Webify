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
                        "<html><img src='/bad.png'><iframe src='/badframe'></iframe></html>",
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
    use tao::platform::windows::WindowExtWindows;
    use wry::WebViewExtWindows;
    let mini = WindowBuilder::new().with_visible(false).build(&events)?;
    view.reparent(mini.hwnd())?;
    view.set_bounds(bounds(&mini, 0, 0))?;
    view.reparent(window.hwnd())?;
    view.set_visible(true)?;
    studio::blocker(&view, std::rc::Rc::new(std::cell::Cell::new(true)))?;
    let proxy = events.create_proxy();
    let mut captured = false;
    let mut ipc_ok = false;
    let _card = studio::make_card(
        &window,
        proxy.clone(),
        bounds(&window, BAR, 20),
        r#"window.paint(["example","direct","",false,{"seq":5,"id":1,"volume":40}]);document.getElementById('mute').click()"#,
    )?;

    let deadline = Instant::now() + Duration::from_secs(9);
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
            let url = text(&v, "url");
            if v["event"] == "load" && v["busy"] == false {
                loaded.push(url.to_owned());
                if url.ends_with("/ok") {
                    studio::capture(&view, proxy.clone(), 1, 1, false).unwrap();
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
    assert!(captured, "WebView2 preview missing");
    assert!(loaded.iter().any(|u| u.ends_with("/ok")), "{loaded:?}");
    assert_eq!(missing, [format!("{base}/missing")]);
    Ok(())
}
