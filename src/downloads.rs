//! Only the trusted shell can address a transfer, by its opaque key.
use crate::{Msg, Proxy, profile, text};
use anyhow::{Context, Result, bail, ensure};
use serde_json::{Value, json};
use std::{
    cell::{Cell, RefCell},
    collections::HashMap,
    io::Write,
    path::{Path, PathBuf},
    rc::Rc,
    time::{Instant, SystemTime, UNIX_EPOCH},
};
use webview2_com::{
    BytesReceivedChangedEventHandler, DownloadStartingEventHandler,
    Microsoft::Web::WebView2::Win32::*, StateChangedEventHandler, take_pwstr,
};
use windows::core::Interface;
use wry::{WebView, WebViewExtWindows};

const FILE: &str = "downloads.dat";
const LIMIT: usize = 150;
#[derive(Clone)]
struct Transfer {
    op: ICoreWebView2DownloadOperation,
    tab: u64,
    private: bool,
    started: u64,
}
#[derive(Default)]
pub struct Downloads {
    active: Rc<RefCell<HashMap<String, Transfer>>>,
    recent: Vec<Value>,
}
fn now() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis() as u64
}
fn snapshot(key: &str, t: &Transfer) -> Result<Value> {
    unsafe {
        let op = &t.op;
        let (mut path, mut uri) = (Default::default(), Default::default());
        let (mut state, mut reason, mut can) =
            (Default::default(), Default::default(), Default::default());
        let (mut total, mut bytes) = (-1, 0);
        op.State(&mut state)?;
        op.ResultFilePath(&mut path)?;
        let path = PathBuf::from(take_pwstr(path));
        let host = if op.Uri(&mut uri).is_ok() {
            url::Url::parse(&take_pwstr(uri))
                .ok()
                .and_then(|u| u.host_str().map(str::to_owned))
        } else {
            None
        };
        let _ = op.BytesReceived(&mut bytes);
        let _ = op.TotalBytesToReceive(&mut total);
        let status = match state {
            COREWEBVIEW2_DOWNLOAD_STATE_IN_PROGRESS => "active",
            COREWEBVIEW2_DOWNLOAD_STATE_COMPLETED => "done",
            _ => {
                let _ = op.InterruptReason(&mut reason);
                let _ = op.CanResume(&mut can);
                match reason {
                    COREWEBVIEW2_DOWNLOAD_INTERRUPT_REASON_USER_CANCELED => "cancelled",
                    COREWEBVIEW2_DOWNLOAD_INTERRUPT_REASON_USER_PAUSED if can.as_bool() => "paused",
                    _ if can.as_bool() => "interrupted",
                    _ => "failed",
                }
            }
        };
        Ok(
            json!({"key":key,"tab":t.tab,"private":t.private,"started":t.started,
            "name":path.file_name().unwrap_or_default().to_string_lossy(),"path":path,"host":host,
            "bytes":bytes.max(0),"total":total,"status":status}),
        )
    }
}
fn public(mut row: Value) -> Value {
    if let Some(obj) = row.as_object_mut() {
        obj.remove("path");
    }
    row
}
impl Downloads {
    pub fn load(root: &Path) -> Self {
        let path = root.join(FILE);
        let recent = path
            .metadata()
            .ok()
            .filter(|m| m.len() < 4_000_000)
            .and_then(|_| std::fs::read(path).ok())
            .and_then(|b| profile::protect(b, false).ok())
            .and_then(|b| serde_json::from_slice::<Vec<Value>>(&b).ok())
            .unwrap_or_default();
        Self {
            recent,
            ..Default::default()
        }
    }
    pub fn history(&self) -> Vec<Value> {
        self.recent.iter().cloned().map(public).collect()
    }
    fn save(&self, root: &Path) -> Result<()> {
        let saved: Vec<_> = self
            .recent
            .iter()
            .filter(|x| x["private"] == false && x["status"] == "done")
            .collect();
        let mut f = tempfile::NamedTempFile::new_in(root)?;
        f.write_all(&profile::protect(serde_json::to_vec(&saved)?, true)?)?;
        f.persist(root.join(FILE))?;
        Ok(())
    }
    pub fn busy(&self, tab: u64) -> bool {
        self.active.borrow().values().any(|t| t.tab == tab)
    }
    pub fn attach(&self, view: &WebView, tab: u64, private: bool, proxy: Proxy) -> Result<()> {
        let active = Rc::downgrade(&self.active);
        unsafe {
            let handler = DownloadStartingEventHandler::create(Box::new(move |_, args| {
                let (Some(registry), Some(args)) = (active.upgrade(), args) else {
                    return Ok(());
                };
                let op = args.DownloadOperation()?;
                let key = uuid::Uuid::new_v4().simple().to_string();
                let (p, k) = (proxy.clone(), key.clone());
                let last = Cell::new(Instant::now());
                op.add_BytesReceivedChanged(
                    &BytesReceivedChangedEventHandler::create(Box::new(move |_, _| {
                        if last.get().elapsed().as_millis() >= 200 {
                            last.set(Instant::now());
                            let _ = p.send_event(Msg::Transfer(k.clone()));
                        }
                        Ok(())
                    })),
                    &mut 0,
                )?;
                let (p, k) = (proxy.clone(), key.clone());
                op.add_StateChanged(
                    &StateChangedEventHandler::create(Box::new(move |_, _| {
                        let _ = p.send_event(Msg::Transfer(k.clone()));
                        Ok(())
                    })),
                    &mut 0,
                )?;
                // WebView2 chooses the destination and handles duplicate filenames.
                registry.borrow_mut().insert(
                    key.clone(),
                    Transfer {
                        op,
                        tab,
                        private,
                        started: now(),
                    },
                );
                let _ = proxy.send_event(Msg::Transfer(key));
                args.SetHandled(true)
            }));
            view.webview()
                .cast::<ICoreWebView2_4>()?
                .add_DownloadStarting(&handler, &mut 0)?;
        }
        Ok(())
    }
    pub fn update(&mut self, key: &str, root: &Path) -> Result<Option<Value>> {
        let Some(t) = self.active.borrow().get(key).cloned() else {
            return Ok(None);
        };
        let row=snapshot(key,&t).unwrap_or_else(|_|json!({"key":key,"tab":t.tab,"private":t.private,"name":"Загрузка","status":"failed","started":t.started,"bytes":0}));
        if matches!(text(&row, "status"), "done" | "failed" | "cancelled") {
            self.active.borrow_mut().remove(key);
            self.recent.insert(0, row.clone());
            self.recent.truncate(LIMIT);
            if !t.private && row["status"] == "done" {
                self.save(root)?;
            }
        }
        Ok(Some(public(row)))
    }
    pub fn command(&mut self, root: &Path, cmd: &str, key: &str) -> Result<()> {
        match cmd {
            "clear" | "remove" => {
                self.recent.retain(|d| cmd != "clear" && d["key"] != key);
                self.save(root)?;
            }
            "folder" | "reveal" => {
                let mut explorer = std::process::Command::new("explorer.exe");
                if cmd == "folder" {
                    explorer.arg(dirs::download_dir().context("Нет папки загрузок")?);
                } else {
                    let entry = self
                        .recent
                        .iter()
                        .find(|r| r["key"] == key && r["status"] == "done")
                        .context("Файл не найден")?;
                    let path = Path::new(text(entry, "path"));
                    ensure!(
                        path.is_absolute() && path.is_file(),
                        "Файл перемещён или удалён"
                    );
                    explorer.arg("/select,").arg(path);
                }
                explorer.spawn()?;
            }
            _ => {
                let t = self
                    .active
                    .borrow()
                    .get(key)
                    .cloned()
                    .context("Загрузка уже завершена")?;
                unsafe {
                    match cmd {
                        "pause" => t.op.Pause()?,
                        "resume" => t.op.Resume()?,
                        "cancel" => t.op.Cancel()?,
                        _ => bail!("Неизвестная команда загрузки"),
                    }
                }
            }
        }
        Ok(())
    }
}
#[test]
fn history_excludes_private_and_failed() -> Result<()> {
    let dir = tempfile::tempdir()?;
    let mut list = Downloads::default();
    for (private, status) in [(true, "done"), (false, "failed"), (false, "done")] {
        list.recent
            .push(json!({"key":"abc","path":"private folder","private":private,"status":status}));
    }
    list.save(dir.path())?;
    let saved = Downloads::load(dir.path()).history();
    assert_eq!(saved.len(), 1);
    assert!(saved[0].get("path").is_none());
    assert_eq!(saved[0]["private"], false);
    list.command(dir.path(), "clear", "")?;
    assert!(Downloads::load(dir.path()).history().is_empty());
    Ok(())
}
