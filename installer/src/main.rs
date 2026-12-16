#![windows_subsystem = "windows"]
mod browser;
mod chat;

use anyhow::{Context, Result};
use serde_json::{Value, json};
use std::{
    borrow::Cow,
    path::PathBuf,
    process::Command,
    sync::{
        Arc,
        atomic::{AtomicBool, Ordering},
    },
    thread,
};
use tao::{
    dpi::LogicalSize,
    event::{Event, WindowEvent},
    event_loop::{ControlFlow, EventLoopBuilder, EventLoopProxy},
    platform::{run_return::EventLoopExtRunReturn, windows::WindowBuilderExtWindows},
    window::WindowBuilder,
};
use wry::{NewWindowResponse, WebContext, WebViewBuilder};

const VERSION: &str = env!("WEBIFY_VERSION");
enum EventMessage {
    Action(Value),
    View(Value),
}
// Only the packaged local UI can send commands. Paths come from the native folder picker.
fn run() -> Result<()> {
    let mut folder = browser::destination()?;
    let chat_dir = dirs::data_local_dir()
        .context("Нет папки пользователя")?
        .join("Webify/Yste");
    let mut busy = false;
    let cancel = Arc::new(AtomicBool::new(false));
    let mut builder = EventLoopBuilder::<EventMessage>::with_user_event();
    #[cfg(test)]
    tao::platform::windows::EventLoopBuilderExtWindows::with_any_thread(&mut builder, true);
    let mut events = builder.build();
    let proxy = events.create_proxy();
    let sender = proxy.clone();
    let window = WindowBuilder::new()
        .with_title("Установка Webify")
        .with_visible(false)
        .with_decorations(false)
        .with_undecorated_shadow(true)
        .with_resizable(false)
        .with_inner_size(LogicalSize::new(852., 570.))
        .build(&events)?;
    if let Some(monitor) = window.current_monitor() {
        let size = monitor.size().to_logical::<f64>(window.scale_factor());
        let w = 852f64.min(size.width - 35.).max(540.);
        let h = 570f64.min(size.height - 72.).max(460.);
        window.set_inner_size(LogicalSize::new(w, h));
        window.set_outer_position(tao::dpi::PhysicalPosition::new(
            monitor.position().x
                + ((monitor.size().width as f64 - w * window.scale_factor()) * 0.5) as i32,
            monitor.position().y
                + ((monitor.size().height as f64 - h * window.scale_factor()) * 0.5) as i32,
        ));
    }
    let tmp = tempfile::Builder::new().prefix("Webify-Setup-").tempdir()?;
    let mut context = WebContext::new(Some(tmp.path().join("view")));
    let view = WebViewBuilder::new_with_web_context(&mut context)
        .with_background_color((13, 13, 16, 255))
        .with_custom_protocol("webify".into(), |_, req| {
            let (kind, data): (&str, &'static [u8]) = match req.uri().path() {
                "/" => (
                    "text/html; charset=utf-8",
                    include_bytes!("../site/index.html"),
                ),
                "/setup.js" => (
                    "text/javascript; charset=utf-8",
                    include_bytes!("../site/setup.js"),
                ),
                "/setup.css" => ("text/css", include_bytes!("../site/setup.css")),
                "/yste.js" => (
                    "text/javascript",
                    include_bytes!("../../target/setup/yste.js"),
                ),
                "/portrait.png" => ("image/png", include_bytes!("../site/portrait.png")),
                _ => ("text/plain", b""),
            };
            wry::http::Response::builder()
                .header("Content-Type", kind)
                .header("X-Content-Type-Options", "nosniff")
                .body(Cow::Borrowed(data))
                .unwrap()
        })
        .with_url("webify://localhost/")
        .with_devtools(false)
        .with_hotkeys_zoom(false)
        .with_navigation_handler(|s| s == "http://webify.localhost/" || s == "webify://localhost/")
        .with_new_window_req_handler(|_, _| NewWindowResponse::Deny)
        .with_ipc_handler(move |req| {
            if req.uri().host() == Some("webify.localhost")
                && let Ok(v) = serde_json::from_str(req.body())
            {
                let _ = sender.send_event(EventMessage::Action(v));
            }
        })
        .build(&window)
        .context(concat!(
            "Не удалось открыть интерфейс. Установите Microsoft Edge WebView2 Runtime ",
            "и запустите Webify-Setup.exe ещё раз."
        ))?;
    let send = |data: Value| {
        let _ = view.evaluate_script(&format!("receive({data})"));
    };
    #[cfg(test)]
    let mut loaded = false;
    #[cfg(test)]
    let deadline = std::time::Instant::now() + std::time::Duration::from_secs(14);
    events.run_return(|event,_,flow|{
        *flow=ControlFlow::Wait;
        #[cfg(test)]
        {
            if std::time::Instant::now()>deadline{*flow=ControlFlow::Exit;return;}
            *flow=ControlFlow::WaitUntil(deadline);
        }
        match event {
            Event::WindowEvent{event:WindowEvent::CloseRequested,..} if !busy=>*flow=ControlFlow::Exit,
            Event::UserEvent(EventMessage::View(data))=>{
                if data["event"]=="done"||data["event"]=="error"{busy=false;}
                send(data);
            },
            Event::UserEvent(EventMessage::Action(v))=>match v["op"].as_str().unwrap_or_default(){
                "ready"=>{
                    send(json!({"event":"ready","version":VERSION,"path":folder,"installed":browser::installed(&folder),
                               "chatReady":chat::ready(&chat_dir),"size":env!("WEBIFY_SIZE")}));
                    #[cfg(not(test))]
                    {window.set_visible(true); window.set_focus();}
                    #[cfg(test)]
                    view.evaluate_script(concat!("post('smoke',{ok:!!document.querySelector('#path').textContent",
                      " && !document.querySelector('#go').disabled})")).unwrap();
                },
                #[cfg(test)]
                "smoke"=>{loaded=v["ok"]==true;*flow=ControlFlow::Exit;}
                "min"=>window.set_minimized(true),
                "drag"=>{let _=window.drag_window();},
                "close" if !busy=>*flow=ControlFlow::Exit,
                "choose" if !busy=>{
                    if let Some(dir)=rfd::FileDialog::new().set_title("Где создать папку Webify?").set_parent(&window).pick_folder(){
                        folder=browser::choose(dir);
                        send(json!({"event":"folder","path":folder}));
                    }
                },
                "install" if !busy=>{
                    busy=true;
                    cancel.store(false,Ordering::Release);
                    let args=(folder.clone(),chat_dir.clone(),proxy.clone(),cancel.clone());
                    thread::spawn(move||install(args.0,args.1,args.2,args.3,v));
                },
                "skip"=>cancel.store(true,Ordering::Release),
                "launch" if !busy=>{
                    if browser::installed(&folder) && Command::new(folder.join("Webify.exe")).current_dir(&folder).spawn().is_ok(){
                        *flow=ControlFlow::Exit;
                    }else{
                        send(json!({"event":"error","installed":true,"title":"Не удалось открыть браузер","text":"Закройте другие окна Webify и повторите попытку."}));
                    }
                },
                _=>()
            },
            _=>()
        }
    });
    #[cfg(test)]
    anyhow::ensure!(loaded, "WebView2 shell did not initialize");
    Ok(())
}

#[test]
fn webview_initializes() -> Result<()> {
    run()
}

fn install(
    folder: PathBuf,
    root: PathBuf,
    proxy: EventLoopProxy<EventMessage>,
    cancel: Arc<AtomicBool>,
    v: Value,
) {
    let send = |data| {
        let _ = proxy.send_event(EventMessage::View(data));
    };
    send(
        json!({"event":"progress","title":"Устанавливаем браузер","text":"Копируем файлы и создаём ярлыки…"}),
    );
    if let Err(e) = browser::install(&folder, v["desktop"] == true, v["menu"] == true) {
        send(json!({"event":"error","title":"Не удалось установить Webify","text":e.to_string()}));
        return;
    }
    if v["chat"] == true && !chat::ready(&root) {
        let result = chat::install(&root, &cancel, &send);
        if cancel.load(Ordering::Acquire) {
            send(
                json!({"event":"done","chatReady":chat::ready(&root),"text":"Чат пропущен. Для его добавления снова откройте установщик."}),
            );
            return;
        }
        if let Err(e) = result {
            send(
                json!({"event":"error","title":"Не удалось добавить чат","text":e.to_string(),"installed":true,"chat":true}),
            );
            return;
        }
    }
    send(json!({"event":"done","chatReady":chat::ready(&root)}));
}
fn main() {
    if let Err(e) = run() {
        rfd::MessageDialog::new()
            .set_title("Установка Webify")
            .set_description(format!("{e:#}"))
            .show();
    }
}
