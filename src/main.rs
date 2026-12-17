#![windows_subsystem = "windows"]
mod addons;
mod bookmarks;
mod browser;
mod chrome;
mod downloads;
mod power;
mod yste;
mod extensions;
mod justify;
mod migration;
mod otp;
mod pins;
mod session;
mod studio;
mod update;
mod weather;
const CHROME: u64 = 900000000;
mod profile;
mod transfer;
mod tunnel;
use anyhow::{Context, Result, bail, ensure};
use browser::{BAR, PageOptions, bounds};
use serde_json::{Value, json};
use std::{
    collections::HashMap,
    fs,
    path::PathBuf,
    sync::{Arc, Mutex},
    time::{Duration, Instant},
};
use tao::{
    dpi::LogicalSize,
    event::{Event, WindowEvent},
    event_loop::{ControlFlow, EventLoopBuilder, EventLoopProxy},
    platform::windows::WindowBuilderExtWindows,
    window::{Window, WindowBuilder},
};
use wry::{NewWindowResponse, WebContext, WebView, WebViewBuilder, WebViewBuilderExtWindows};

enum Msg {
    HideAddon(u64),
    Transfer(String),
    Command(Value),
    Fullscreen(u64, bool),
    Upgrade(Vec<u8>),

    Waiting(String, std::net::TcpStream),
    Grant(String, Option<std::net::TcpStream>, Value),
    Ui(Value),
    Servers(Vec<(String, Value)>),
    Connected(tunnel::Tunnel, String, String),
    Package(extensions::Package),
}
type Proxy = EventLoopProxy<Msg>;
fn send(p: &Proxy, v: Value) {
    let _ = p.send_event(Msg::Ui(v));
}
fn text<'a>(v: &'a Value, k: &str) -> &'a str {
    v[k].as_str().unwrap_or_default()
}
fn asset(path: &str) -> (&'static str, &'static [u8]) {
    match path {
        "/" => (
            "text/html; charset=utf-8",
            include_bytes!("../ui/index.html"),
        ),
        "/style.css" => ("text/css", include_bytes!("../ui/style.css")),
        "/mascot.js" => ("text/javascript", include_bytes!("../ui/mascot.js")),
        "/revamp.css" => ("text/css", include_bytes!("../ui/revamp.css")),
        "/start.js" => ("text/javascript", include_bytes!("../ui/start.js")),
        "/aquarium.js" => ("text/javascript", include_bytes!("../ui/aquarium.js")),
        "/art.js" => ("text/javascript", include_bytes!("../ui/art.js")),
        "/workspace.js" => ("text/javascript", include_bytes!("../ui/workspace.js")),
        "/store.js" => ("text/javascript", include_bytes!("../ui/store.js")),
        "/store.css" => ("text/css", include_bytes!("../ui/store.css")),
        "/access.js" => ("text/javascript", include_bytes!("../ui/access.js")),
        "/access.css" => ("text/css", include_bytes!("../ui/access.css")),
        "/captions.js" => ("text/javascript", include_bytes!("../ui/captions.js")),
        "/home.js" => ("text/javascript", include_bytes!("../ui/home.js")),
        "/home.css" => ("text/css", include_bytes!("../ui/home.css")),
        "/studio.js" => ("text/javascript", include_bytes!("../ui/studio.js")),
        "/island.css" => ("text/css", include_bytes!("../ui/island.css")),
        "/ghost-mesh.css" => ("text/css", include_bytes!("../ui/ghost-mesh.css")),
        "/studio.css" => ("text/css", include_bytes!("../ui/studio.css")),
        "/activity.js" => ("text/javascript", include_bytes!("../ui/activity.js")),
        "/packs.js" => ("text/javascript", include_bytes!("../ui/packs.js")),
        "/packs.css" => ("text/css", include_bytes!("../ui/packs.css")),
        "/activity.css" => ("text/css", include_bytes!("../ui/activity.css")),
        "/app.js" => ("text/javascript", include_bytes!("../ui/app.js")),
        _ => ("text/plain", b""),
    }
}

struct App {
    popup: Option<WebView>,
    popup_generation: u64,
    temp_ids: std::collections::HashSet<u64>,
    temporary: Option<addons::Temporary>,
    shell: WebView,
    tools: studio::Tools,
    downloads: downloads::Downloads,
    chat: yste::Chat,

    fullscreen: Option<u64>,
    chrome: bool,
    link: Option<justify::Link>,
    remembered: Option<Value>,
    password_owner: Option<String>,
    pages: HashMap<u64, WebView>,
    window: Window,
    proxy: Proxy,
    root: PathBuf,
    normal: WebContext,
    private: WebContext,
    active: u64,
    covered: bool,
    passwords: bool,
    pinterest: bool,
    normal_views: std::collections::HashSet<u64>,
    left: u32,
    servers: Vec<(String, Value)>,
    tunnel: Option<tunnel::Tunnel>,
    bypass: String,
    offline: bool,
    auth: Arc<Mutex<logify::AuthClient>>,
    pending: Option<extensions::Package>,
}
impl App {
    fn new(window: Window, shell: WebView, proxy: Proxy, root: PathBuf) -> Self {
        Self {
            popup: None,
            popup_generation: 0,
            temp_ids: Default::default(),
            temporary: None,
            shell,
            tools: Default::default(),
            downloads: downloads::Downloads::load(&root),
            chat: Default::default(),

            fullscreen: None,
            chrome: false,
            link: None,
            remembered: None,
            password_owner: None,
            window,
            proxy,
            pages: HashMap::new(),
            active: 0,
            covered: false,
            passwords: false,
            pinterest: true,
            normal_views: Default::default(),
            left: 272,
            normal: WebContext::new(Some(root.join("Default"))),
            private: WebContext::new(Some(root.join("Private"))),
            root,
            auth: Default::default(),
            pending: None,
            servers: vec![],
            tunnel: None,
            bypass: String::new(),
            offline: false,
        }
    }

    fn emit(&self, v: Value) {
        let _ = self
            .shell
            .evaluate_script(&format!("window.receive?.({v})"));
    }
    fn fullscreen(&mut self, next: Option<u64>) {
        if self.fullscreen == next {
            return;
        }
        if let Some(id) = next {
            if self.covered
                || (self.active != id && self.tools.peer != Some(id))
                || !self.pages.contains_key(&id)
            {
                return;
            }
            self.tools.dismiss();
        } else if let Some(view) = self.fullscreen.and_then(|id| self.pages.get(&id)) {
            let _ = view.evaluate_script(
                "if(document.fullscreenElement) document.exitFullscreen().catch(()=>{});",
            );
        }
        self.popup = None;
        self.fullscreen = next;
        self.emit(json!({"event":"fullscreen","on":next.is_some()}));
        self.window.set_fullscreen(
            next.map(|_| tao::window::Fullscreen::Borderless(self.window.current_monitor())),
        );
        self.layout();
        if let Some(view) = next.and_then(|id| self.pages.get(&id)) {
            let _ = view.focus();
        }
    }
    fn layout(&self) {
        let selected = (!self.covered)
            .then(|| self.pages.get(&self.active))
            .flatten()
            .filter(|_| self.active != 0);
        let _ = self.shell.set_bounds(bounds(&self.window, 0, 0));
        for (&id, v) in &self.pages {
            if let Some(full) = self.fullscreen {
                if full == id {
                    let _ = v.set_bounds(bounds(&self.window, 0, 0));
                }
                let _ = v.set_visible(full == id);
                continue;
            }
            let show = if id == CHROME {
                self.covered && self.chrome
            } else {
                selected.is_some() && (id == self.active || self.tools.peer == Some(id))
            };
            if show {
                let _ = v.set_bounds(if id == CHROME {
                    bounds(&self.window, 164, 10)
                } else {
                    self.tools.rect(&self.window, self.left, id)
                });
            }
            let _ = v.set_visible(show);
        }
    }
    fn page(&mut self, id: u64, url: &str, private: bool, otp: bool) -> Result<()> {
        ensure!(
            !self.offline || id == 0,
            "Клиент VPN остановился. Отключите VPN вручную"
        );
        let direct = self.tools.direct.contains(&id);
        let private = private || self.tunnel.is_some() && id != 0;
        let port = if id == 0 || direct {
            None
        } else {
            self.tunnel.as_ref().map(|t| t.port)
        };
        let temporary = self.temp_ids.contains(&id);
        if temporary {
            ensure!(private && !direct, "Неверный режим");
            self.temp_context()?;
        }
        let opts = PageOptions {
            proxy: self.proxy.clone(),
            window: &self.window,
            id,
            url,
            private,
            otp,
            passwords: self.passwords,
            pinterest: self.pinterest && id != CHROME && id != 0,
            port,
            bypass: &self.bypass,
        };
        let page = browser::create_mode(
            if temporary {
                &mut self.temporary.as_mut().unwrap().ctx
            } else if direct {
                self.tools.direct_ctx.get_or_insert_with(|| {
                    WebContext::new(Some(
                        self.root.join(format!("direct-{}", uuid::Uuid::new_v4())),
                    ))
                })
            } else if private {
                &mut self.private
            } else {
                &mut self.normal
            },
            opts,
            temporary,
        )?;
        if id != 0 && id != CHROME {
            studio::blocker(&page, self.tools.ads.clone())?;
            self.downloads.attach(&page, id, private || temporary, self.proxy.clone())?;
        }
        if !private {
            self.normal_views.insert(id);
        }
        self.pages.insert(id, page);
        Ok(())
    }
    fn switch(&mut self, t: Option<tunnel::Tunnel>, name: &str) {
        self.fullscreen(None);
        self.pages.retain(|id, _| *id == 0);
        self.end_temporary();
        self.temp_ids.clear();
        self.normal_views.retain(|id| *id == 0);
        self.tools.reset();
        self.active = 0;
        self.private = WebContext::new(Some(
            self.root
                .join(format!("private-{}", std::process::id()))
                .join(uuid::Uuid::new_v4().to_string()),
        ));
        self.tunnel = t;
        self.offline = false;
        self.layout();
        self.emit(json!({"event":"vpn","name":name}))
    }
    fn worker(&self, v: Value) {
        let p = self.proxy.clone();
        let auth = self.auth.clone();
        let remembered = self.remembered.clone();
        let linked = self
            .link
            .as_ref()
            .and_then(|l| l.socket.as_ref())
            .map(|s| s.try_clone());
        let root = self.root.clone();
        let base = self.root.join("Extensions");
        let port = self.tunnel.as_ref().map(|t| t.port);
        let config = self
            .servers
            .get(v["index"].as_u64().unwrap_or(u64::MAX) as usize)
            .cloned();
        std::thread::spawn(move || {
            let work = || -> Result<Msg> {
                let op = text(&v, "op");
                let data = match op {
                    "weather" => {
                        json!({"event":"weather","token":v["token"],"data":weather::current(&v,port).ok()})
                    }
                    "downloadPins" => pins::download(&v, port)?,
                    "portraits" => {
                        let mut client = logify::AuthClient::default();
                        client.set_proxy(port);
                        let ids: Vec<_> = v["owners"].as_array().context("Нет авторов")?.iter()
                            .filter_map(Value::as_str).filter(|id| uuid::Uuid::parse_str(id).is_ok()).take(20).collect();
                        let result = client.portraits(&ids);
                        json!({"event":"portraits","request":v["request"],"scope":v["scope"],
                            "failed":result.is_err(),"list":result.unwrap_or_default()})
                    }
                    "checkVersion" => match update::check() {
                        Ok(mut result) => {
                            result["manual"] = v["manual"].clone();
                            result
                        }
                        Err(_) => {
                            json!({"event":"version","manual":v["manual"],"unavailable":true})
                        }
                    },
                    "installUpdate" => {
                        return Ok(Msg::Upgrade(update::download(text(&v, "version"))?));
                    }
                    "sources" => transfer::list(),
                    "transfer" => transfer::transfer(&v)?,
                    "migrate" => migration::choose(&root, text(&v, "kind"))?,
                    "import" => {
                        json!({"event":"import","items":bookmarks::choose(text(&v,"source"))?})
                    }
                    "profiles" => return Ok(Msg::Servers(tunnel::profiles(text(&v, "link"))?)),
                    "connect" => {
                        let (name, out) = config.context("Выберите сервер")?;
                        let bypass = tunnel::bypass(&v["bypass"])?;
                        return Ok(Msg::Connected(tunnel::start(&out)?, name, bypass));
                    }
                    "downloadChrome" => {
                        return Ok(Msg::Package(chrome::download(
                            text(&v, "extension"),
                            &base,
                            port,
                        )?));
                    }
                    "builtin" => {
                        return Ok(Msg::Package(extensions::builtin(&base, text(&v, "kind"))?));
                    }
                    "folder" | "zip" | "publish" => {
                        let dialog = rfd::FileDialog::new().add_filter("Chrome MV3", &["zip"]);
                        let Some(path) = (if op == "folder" {
                            dialog.pick_folder()
                        } else {
                            dialog.pick_file()
                        }) else {
                            return Ok(Msg::Ui(json!({"event":"cancel"})));
                        };
                        if op == "folder" {
                            return Ok(Msg::Package(extensions::inspect(path)?));
                        }
                        if op == "zip" {
                            return Ok(Msg::Package(extensions::unpack(
                                &extensions::archive(&path, 16_000_000)?,
                                &base,
                            )?));
                        }
                        let mut body = extensions::submission(&path)?;
                        if let Some(user) = remembered {
                            ensure!(linked.is_some(), "Подключите Justify для отправки");
                            body["owner"] = user["id"].clone();
                        }
                        if let Some(socket) = linked {
                            justify::publish(socket?, &body)?;
                            return Ok(Msg::Ui(json!({"event":"sentToJustify"})));
                        }
                        let mut client = auth.lock().unwrap();
                        client.set_proxy(port);
                        client.store("?", Some(body))?;
                        json!({"event":"published"})
                    }
                    _ => {
                        let mut client = auth.lock().unwrap();
                        client.set_proxy(port);
                        match op {
                            "login" => {
                                json!({"event":"account","user":client.login(text(&v,"login"),text(&v,"password"))?})
                            }
                            "setPortrait" => {
                                let owner = text(&v,"owner");
                                let photo = text(&v,"photo");
                                let result = client.set_portrait(owner, photo);
                                json!({"event":"portraitSaved","owner":owner,"request":v["request"],
                                    "failed":result.is_err(),"revision":result.ok()})
                            }
                            "logout" => {
                                client.logout();
                                json!({"event":"account","user":null})
                            }
                            "catalog" => {
                                let offset = v["offset"].as_u64().unwrap_or(0);
                                let query = extensions::catalog_query(text(&v, "term"), offset);
                                match client.store(&query, None) {
                                    Ok(list) => {
                                        json!({"event":"catalog","offset":offset,"list":list,"request":v["request"]})
                                    }
                                    Err(e) => {
                                        json!({"event":"catalog","offset":offset,"list":[],"request":v["request"],"problem":e.to_string()})
                                    }
                                }
                            }
                            "download" => {
                                return Ok(Msg::Package(extensions::download(
                                    &mut client,
                                    text(&v, "id"),
                                    text(&v, "digest"),
                                    &base,
                                )?));
                            }
                            _ => bail!("Неизвестная команда"),
                        }
                    }
                };
                Ok(Msg::Ui(data))
            };
            let _ =
                p.send_event(work().unwrap_or_else(|e| Msg::Ui(json!({"error":e.to_string()}))));
        });
    }
    fn command(&mut self, v: Value, flow: &mut ControlFlow) -> Result<()> {
        let op = text(&v, "op");
        let id = v["id"].as_u64().unwrap_or_default();
        let file = self.root.join("preferences.json");
        if matches!(
            op,
            "show"
                | "open"
                | "close"
                | "frame"
                | "popupAddon"
                | "allowAddon"
                | "remove"
                | "hideAddon"
        ) {
            self.popup = None;
        }
        if self.fullscreen.is_some()
            && (op == "open"
                || op == "show" && (self.fullscreen != Some(id) || v["cover"] == true)
                || op == "close" && self.fullscreen == Some(id))
        {
            self.fullscreen(None);
        }
        match op {
            "hideAddon" => {}
            "popupAddon" => self.popup_addon(&v)?,
            "allowAddon" => self.allow_addon(&v)?,
            "startTemporary" => {
                ensure!(
                    id > 0 && id != CHROME && !self.pages.contains_key(&id),
                    "Неверная вкладка"
                );
                self.temp_context()?;
                self.temp_ids.insert(id);
            }
            "weather" if self.offline => self.emit(json!({"event":"weather","token":v["token"]})),
            "session" if self.tunnel.is_none() && !self.offline => {
                session::save(&self.root, &v["tabs"])?
            }
            "session" => (),
            "card" if self.fullscreen.is_some() => (),
            "sharedProfile" => {
                let owner = self.remembered.as_ref().map(|u|text(u,"id")).or(self.password_owner.as_deref());
                if let Some(owner) = owner {
                    let data = profile::appearance(owner);
                    self.emit(json!({"event":"sharedProfile","owner":owner,"data":data}));
                }
            }
            "editLogify" => {
                let dir = justify::find().context("Установите Logify")?;
                let exe = dir.join("Logify.exe");
                ensure!(exe.is_file(), "Установите приложение Logify");
                let mut child = std::process::Command::new(exe).current_dir(dir).spawn()?;
                std::thread::spawn(move || { let _ = child.wait(); });
            }
            "logifyPhoto" | "setPortrait" => {
                let owner = text(&v,"owner");
                let password_login = self.password_owner.as_deref() == Some(owner);
                let linked = self.remembered.as_ref().is_some_and(|u|text(u,"id")==owner);
                ensure!(password_login || (op=="logifyPhoto" && linked), "Выберите фото в Logify");
                if op == "setPortrait" {
                    self.worker(v);
                } else {
                    profile::save_photo(&self.root, owner, text(&v, "photo"))?;
                }
            }
            "justify" => {
                ensure!(self.remembered.is_none(), "Профиль уже сохранён");
                self.link = Some(justify::begin(self.proxy.clone(), false)?);
            }
            "publisher" => {
                ensure!(self.remembered.is_some(), "Войдите в Logify");
                self.link = Some(justify::begin(self.proxy.clone(), true)?);
            }
            "cancelLink" => {
                if self.link.as_ref().is_some_and(|l| l.socket.is_none()) {
                    self.link = None;
                }
            }
            "logout" if self.link.is_some() || self.remembered.is_some() => {
                profile::clear(&self.root).context("Не удалось удалить сохранённый профиль")?;
                self.remembered = None;
                self.link = None;
                self.emit(json!({"event":"account","user":null}));
            }
            "login" if self.link.is_some() || self.remembered.is_some() => {
                bail!("Сначала завершите вход через Logify")
            }
            "tabPower" if id != 0 && id != CHROME => {
                let token = v["token"].as_u64().unwrap_or_default();
                if self.tab_power(id, v["sleep"] == true, token).is_err() {
                    self.emit(json!({"event":"slept","id":id,"token":token,"sleeping":false}));
                }
            }
            "downloadAction" => {
                let (cmd,key) = (text(&v,"cmd"), text(&v,"key"));
                self.downloads.command(&self.root, cmd, key)?;
                if matches!(cmd, "clear" | "remove") {
                    self.emit(json!({"event":"removedTransfer","key":key,"all":cmd=="clear"}));
                }
            }
            "askYste" | "packTabs" => self.chat.ask(&self.root, &self.proxy, &v),
            "stopYste" => self.chat.stop(),
            "ready" => {
                let prefs = fs::read(file)
                    .ok()
                    .and_then(|b| serde_json::from_slice::<Value>(&b).ok());
                self.tools
                    .ads
                    .set(prefs.as_ref().is_none_or(|p| p["adblock"] != false));
                self.pinterest = prefs.as_ref().is_none_or(|p| p["pinterest"] != false);
                self.passwords = prefs.as_ref().is_some_and(|p| p["passwords"] == true);
                let justify = justify::find().is_some();
                let stored = profile::load(&self.root);
                let damaged = stored.is_err();
                self.remembered = stored.unwrap_or_default();
                let session = session::load(&self.root).unwrap_or_default();
                self.emit(json!({"event":"init","localChat":yste::installed(&self.root,false),"flash":yste::installed(&self.root,true),"downloads":self.downloads.history(),"session":session,"prefs":prefs,"justify":justify,"user":self.remembered,"damaged":damaged}));
                self.window.set_visible(true);
                self.window.set_focus();
            }
            "save" => {
                self.tools.ads.set(v["prefs"]["adblock"] != false);
                self.pinterest = v["prefs"]["pinterest"] != false;
                let enabled = v["prefs"]["passwords"] == true;
                if self.passwords != enabled {
                    if let Some(view) = self.normal_views.iter().find_map(|id| self.pages.get(id)) {
                        browser::password_prompt(view, enabled)?;
                    }
                    self.passwords = enabled;
                }
                let mut f = tempfile::NamedTempFile::new_in(&self.root)?;
                serde_json::to_writer(&mut f, &v["prefs"])?;
                f.persist(file)?;
            }
            "exit" => *flow = ControlFlow::Exit,
            "min" => self.window.set_minimized(true),
            "max" => self.window.set_maximized(!self.window.is_maximized()),
            "drag" => {
                let _ = self.window.drag_window();
            }
            "downloadChrome" => {
                ensure!(
                    self.covered && self.chrome && !self.offline,
                    "Откройте Chrome Web Store"
                );
                let url = self.pages.get(&CHROME).context("Откройте каталог")?.url()?;
                let extension = chrome::listing(&url).context("Откройте страницу расширения")?;
                ensure!(
                    extension == text(&v, "extension"),
                    "Страница изменилась. Выберите расширение ещё раз."
                );
                self.worker(v);
            }
            "chromeStore" => {
                self.chrome = v["visible"] == true;
                if self.chrome && self.covered {
                    let mut url =
                        url::Url::parse("https://chromewebstore.google.com/category/extensions")?;
                    if let Some(query) = v["query"].as_str().filter(|s| !s.trim().is_empty()) {
                        url.set_path("/search");
                        url.path_segments_mut().unwrap().push(query.trim());
                    }
                    if !self.pages.contains_key(&CHROME) {
                        self.page(CHROME, url.as_str(), true, false)?;
                    } else if v["query"].is_string() {
                        self.pages[&CHROME].load_url(url.as_str())?;
                    }
                }
                self.layout();
            }
            "downloadPins" if self.offline => bail!("Клиент VPN остановился"),
            "focus" => {
                self.shell.focus()?;
            }
            "frame" => {
                self.left = v["left"].as_u64().unwrap_or(272).clamp(0, 500) as u32;
                self.layout();
            }
            "panes" | "card" | "capture" | "media" | "route" | "favicon" => {
                self.studio(op, id, &v)?
            }
            "show" => {
                self.tools.dismiss();
                self.active = id;
                self.covered = v["cover"] == true;
                if !self.covered {
                    self.chrome = false;
                }
                self.layout();
                if self.covered || id == 0 {
                    let _ = self.shell.focus();
                } else if let Some(page) = self.pages.get(&id) {
                    let _ = page.focus();
                }
            }
            "open" => {
                let url = text(&v, "url");
                ensure!(
                    id > 0 && bookmarks::web(url),
                    "Разрешены только HTTP и HTTPS"
                );
                if let Some(page) = self.pages.get(&id) {
                    page.load_url(url)?
                } else {
                    if v["temporary"] == true {
                        self.temp_ids.insert(id);
                    }
                    self.page(id, url, v["private"] == true, v["otp"] == true)?
                }
                self.active = id;
                self.covered = false;
                if let Some(peer) = v["peer"].as_u64() {
                    self.studio("panes", peer, &json!({"ratio":0.995}))?;
                } else {
                    self.layout();
                }
                self.pages[&id].focus()?;
            }
            "close" if id != 0 => {
                self.tools.direct.remove(&id);
                self.normal_views.remove(&id);
                self.pages.remove(&id);
                if v["keepTemporary"] != true {
                    self.temp_ids.remove(&id);
                }
                if self.temp_ids.is_empty() {
                    self.end_temporary();
                }
                self.layout();
            }
            "back" | "forward" | "reload" | "zoom" if id != 0 => {
                if let Some(page) = self.pages.get(&id) {
                    match op {
                        "back" => page.go_back()?,
                        "forward" => page.go_forward()?,
                        "reload" => page.reload()?,
                        _ => page.zoom(v["value"].as_f64().unwrap_or(1.).clamp(0.5, 2.5))?,
                    }
                }
            }
            "readCode" if id != 0 && self.active == id => {
                let page = self.pages.get(&id).context("Вкладка закрыта")?;
                let url = page.url()?;
                ensure!(url.starts_with("https://"), "Коды доступны только по HTTPS");
                let code = otp::extract(
                    &clipboard_win::get_clipboard_string()
                        .map_err(|_| anyhow::anyhow!("В буфере нет текста"))?,
                )?;
                self.emit(json!({"event":"suggest","id":id,"url":url,"code":code}));
            }
            "fillCode" if id != 0 && self.active == id => {
                let page = self.pages.get(&id).context("Вкладка закрыта")?;
                let url = page.url()?;
                ensure!(
                    url.starts_with("https://") && url == text(&v, "url"),
                    "Страница изменилась"
                );
                let code = otp::extract(text(&v, "code"))?;
                page.evaluate_script(&format!(r#"(()=>{{if(location.href!=={})return;const el=document.activeElement;if(!(el instanceof HTMLInputElement)||el.disabled||el.readOnly)return;
 const set=(e,v)=>{{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,v);e.dispatchEvent(new Event('input',{{bubbles:true}}));e.dispatchEvent(new Event('change',{{bubbles:true}}))}};
 const code='{code}';if(el.maxLength===1){{const slots=[...(el.form||document).querySelectorAll('input[maxlength="1"]')].filter(e=>e.getClientRects().length&&!e.disabled);const i=slots.indexOf(el);if(i>=0&&slots.length-i>=code.length)[...code].forEach((v,j)=>set(slots[i+j],v))}}else set(el,code)}})()"#,json!(url)))?;
            }
            "disconnect" => self.switch(None, ""),
            "forget" => {
                self.servers.clear();
                self.emit(json!({"event":"servers","names":[]}));
            }
            "vault" | "reveal" | "dropEntry" => {
                if self.covered {
                    self.emit(migration::vault(&self.root, op, text(&v, "id"))?);
                }
            }
            "preferences" => {
                if !self.pages.contains_key(&0) {
                    self.page(0, "", false, false)?;
                }
                let n = migration::preferences(&self.pages[&0])?;
                self.emit(json!({"event":"preferences","count":n}));
            }
            "cancelPreview" => {
                if self
                    .pending
                    .as_ref()
                    .is_some_and(|p| p.info["ticket"] == v["ticket"])
                {
                    self.pending = None;
                }
            }
            "installed" | "install" | "remove" => {
                ensure!(
                    op == "installed" || self.temporary.is_none(),
                    "Закройте временные вкладки перед изменением расширений"
                );
                if !self.pages.contains_key(&0) {
                    self.page(0, "", false, false)?;
                }
                let path = if op == "install" {
                    ensure!(
                        self.pending.as_ref().is_some_and(
                            |p| p.info["ticket"] == v["ticket"] && v["ticket"].is_string()
                        ),
                        "Выберите расширение ещё раз"
                    );
                    Some(
                        self.pending
                            .take()
                            .context("Выберите расширение")?
                            .persist(),
                    )
                } else {
                    None
                };
                extensions::manage(
                    &self.pages[&0],
                    self.proxy.clone(),
                    self.root.join("Extensions"),
                    path,
                    (op == "remove").then(|| text(&v, "id").to_owned()),
                )?;
            }
            "profiles" if self.tunnel.is_some() => bail!("Сначала отключите VPN"),
            _ => self.worker(v),
        }
        Ok(())
    }
}

fn app_icon() -> tao::window::Icon {
    let mut pixels = Vec::new();
    for y in -32..32i32 {
        for x in -32..32i32 {
            let corner = (x.abs() - 17).max(0).pow(2) + (y.abs() - 17).max(0).pow(2) > 225;
            let d = x * x + y * y;
            let ray = x.abs() <= 1 || y.abs() <= 1 || (x.abs() - y.abs()).abs() <= 2;
            let v = if d <= 22 * 22 && ray { 250 } else { 30 };
            pixels.extend([v, v, v, if corner { 0 } else { 255 }]);
        }
    }
    tao::window::Icon::from_rgba(pixels, 64, 64).unwrap()
}

fn run() -> Result<()> {
    let root = dirs::data_local_dir()
        .context("Нет LocalAppData")?
        .join("Webify");
    fs::create_dir_all(root.join("Extensions"))?;
    let events = EventLoopBuilder::<Msg>::with_user_event().build();
    let proxy = events.create_proxy();
    let ipc = proxy.clone();
    let window = WindowBuilder::new()
        .with_title("Webify")
        .with_window_icon(Some(app_icon()))
        .with_visible(true)
        .with_decorations(false)
        .with_undecorated_shadow(true)
        .with_inner_size(LogicalSize::new(1240., 820.))
        .with_min_inner_size(LogicalSize::new(760., 520.))
        .build(&events)?;
    let mut ctx = WebContext::new(Some(root.join("Interface")));
    let shell = WebViewBuilder::new_with_web_context(&mut ctx)
        .with_bounds(bounds(&window, 0, 0))
        .with_background_color((20, 23, 36, 255))
        .with_custom_protocol("webify".into(), |_, req| {
            let (mime, bytes) = asset(req.uri().path());
            wry::http::Response::builder()
                .header("Content-Type", mime)
                .header("X-Content-Type-Options", "nosniff")
                .header("Cache-Control", "no-store")
                .body(std::borrow::Cow::Borrowed(bytes))
                .unwrap()
        })
        .with_url("webify://localhost/")
        .with_devtools(false)
        .with_hotkeys_zoom(false)
        .with_additional_browser_args("--disable-features=msWebOOUI")
        .with_navigation_handler(|s| s == "http://webify.localhost/" || s == "webify://localhost/")
        .with_new_window_req_handler(|_, _| NewWindowResponse::Deny)
        .with_ipc_handler(move |req| {
            if req.uri().host() == Some("webify.localhost")
                && let Ok(v) = serde_json::from_str(req.body())
            {
                let _ = ipc.send_event(Msg::Command(v));
            }
        })
        .build_as_child(&window)?;
    browser::keys(&shell, proxy.clone())?;

    let mut app = App::new(window, shell, proxy, root);
    events.run(move |event, _, flow| {
        if matches!(*flow, ControlFlow::Exit) {
            app.tunnel.take();
            return;
        }
        *flow = ControlFlow::Wait;
        match event {
            Event::WindowEvent {
                event: WindowEvent::CloseRequested,window_id,..
            } if window_id==app.window.id() => *flow = ControlFlow::Exit,
            Event::LoopDestroyed => {
                app.tunnel.take();
            }
            Event::WindowEvent {
                event: WindowEvent::Resized(_) | WindowEvent::ScaleFactorChanged { .. },
                ..
            } => app.layout(),
            Event::UserEvent(msg) => match msg {
                Msg::HideAddon(n)=>{if n==app.popup_generation{app.popup=None;}},
                Msg::Fullscreen(id,on) => {
                    if on || app.fullscreen==Some(id) {app.fullscreen(on.then_some(id));}
                }
                Msg::Upgrade(exe)=>{
 match std::env::current_exe().map_err(anyhow::Error::from).and_then(|p|update::install(&p,&exe)){
 Ok(())=>app.emit(json!({"event":"updated"})), Err(e)=>app.emit(json!({"error":format!("Не удалось заменить файл. {e}")}))
 }
 },
                Msg::Transfer(key) => match app.downloads.update(&key,&app.root) {
                    Ok(Some(item)) => app.emit(json!({"event":"transfer","item":item})),
                    Ok(None) => (),
                    Err(e) => app.emit(json!({"error":e.to_string()})),
                },
                Msg::Command(v) => {
                    if let Err(e) = app.command(v, flow) {
                        app.emit(json!({"error":e.to_string()}))
                    }
                }
                Msg::Waiting(id, socket) => {
                    if let Some(link) = app.link.as_mut().filter(|l| l.id == id) {
                        link.waiting = Some(socket);
                    } else {
                        let _ = socket.shutdown(std::net::Shutdown::Both);
                    }
                }
                Msg::Grant(id, socket, v) => {
                    if let Some(link) = app.link.as_mut().filter(|l| l.id == id) {
                        if let Some(s) = socket {
                            if v["event"]=="account" {
                                match profile::save(&app.root, &v["user"]) {
                                    Ok(u) => app.remembered = Some(u),
                                    Err(_) => {
                                        app.link = None;
                                        app.emit(json!({"event":"unlinked","error":"Windows не смогла сохранить профиль Logify. Повторите вход."}));
                                        return;
                                    }
                                }
                            }
                            link.waiting = None;
                            link.socket = Some(s);
                        }
                        if v["event"] == "unlinked"||v["event"]=="disconnected" {
                            app.link = None;
                        }
                        app.emit(v)
                    }
                }
                Msg::Ui(v) if v["event"]=="pins"=>{
                    if !app.covered && v["id"]==app.active && app.pages.get(&app.active).and_then(|p|p.url().ok()).is_some_and(|s|pins::supported(&s)) {app.emit(v)}
                }
                Msg::Ui(v) => {
                    if v["event"] == "account" {
                        app.password_owner = v["user"]["id"].as_str().map(str::to_owned);
                    }
                    app.emit(v)
                },
                Msg::Servers(list) => {
                    app.servers = list;
                    let names = app.servers.iter().map(|s| &s.0).collect::<Vec<_>>();
                    app.emit(json!({"event":"servers","names":names}));
                }
                Msg::Connected(t, name, bypass) => {
                    app.bypass = bypass;
                    app.switch(Some(t), &name)
                }
                Msg::Package(mut pkg) => {
                    if pkg.info["chrome"].is_string() && (!app.covered || !app.chrome) { return; }
                    pkg.info["ticket"]=json!(uuid::Uuid::new_v4().to_string());
                    app.emit(json!({"event":"preview","info":pkg.info}));
                    app.pending = Some(pkg);
                }
            },
            _ => {}
        }
        if matches!(*flow, ControlFlow::Exit) {
            app.chat.stop();
            app.end_temporary();app.tunnel.take();
        } else if !app.offline
            && let Some(t) = app.tunnel.as_mut()
        {
            if t.stopped() {
                app.fullscreen(None);
                app.tools.reset();
                app.offline = true;
                app.pages.retain(|id, _| *id == 0);
                app.layout();
                app.emit(json!({"event":"offline"}));
            } else {
                *flow = ControlFlow::WaitUntil(Instant::now() + Duration::from_secs(2))
            }
        }
    });
}

fn main() {
    if let Err(e) = run() {
        rfd::MessageDialog::new()
            .set_title("Webify")
            .set_description(format!("{e:#}"))
            .show();
    }
}

#[cfg(all(test, feature = "webview-test"))]
mod native_test;
