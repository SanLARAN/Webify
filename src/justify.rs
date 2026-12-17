//! Local Logify grant. Justify retains all credentials and confirms each upload.
use crate::{Msg, Proxy, send};
use anyhow::{Context, Result, bail, ensure};
use serde_json::{Value, json};
use std::{
    io::{BufRead, BufReader, Read, Write},
    net::{Shutdown, TcpListener, TcpStream},
    path::PathBuf,
    process::Command,
    sync::{
        Arc,
        atomic::{AtomicBool, Ordering},
    },
    thread,
    time::{Duration, Instant},
};

pub fn find() -> Option<PathBuf> {
    let mut paths = Vec::new();
    if let Some(dir) = dirs::document_dir() {
        paths.push(dir.join("Justify"))
    }
    if let Some(dir) = dirs::data_local_dir() {
        paths.push(dir.join("Programs/Justify"))
    }
    for key in ["ProgramFiles", "ProgramFiles(x86)", "JUSTIFY_DIR"] {
        if let Some(path) = std::env::var_os(key) {
            let dir = PathBuf::from(path);
            paths.push(if key == "JUSTIFY_DIR" {
                dir
            } else {
                dir.join("Justify")
            })
        }
    }
    let mut providers: Vec<PathBuf> = paths.iter().map(|dir| dir.join("Logify")).collect();
    if let Some(dir) = dirs::data_local_dir() {
        providers.push(dir.join("Programs/Logify"));
    }
    if let Some(app) = providers.into_iter().find(|p| {
        p.join("Logify.exe").is_file() && p.join("resources/app/webify.js").is_file()
    }) {
        return Some(app);
    }
    paths.into_iter().find(|p| {
        p.join("Justify.exe").is_file() && p.join("resources/app/main/logify.js").is_file()
    })
}
pub struct Link {
    pub id: String,
    pub closed: Arc<AtomicBool>,
    pub socket: Option<TcpStream>,
    pub waiting: Option<TcpStream>,
}
impl Drop for Link {
    fn drop(&mut self) {
        self.closed.store(true, Ordering::Release);
        if let Some(s) = self.socket.take().or(self.waiting.take()) {
            let _ = s.shutdown(Shutdown::Both);
        }
    }
}
fn read_line(socket: &mut BufReader<TcpStream>) -> Result<Value> {
    let mut s = String::new();
    socket.take(4096).read_line(&mut s)?;
    ensure!(s.ends_with('\n'), "Нет ответа от приложения входа");
    Ok(serde_json::from_str(&s)?)
}
fn handshake(socket: TcpStream, nonce: &str) -> Result<BufReader<TcpStream>> {
    // On Windows an accepted socket can inherit FIONBIO from the listener.
    // Only accept() is polled. All data I/O runs on this worker with timeouts.
    socket.set_nonblocking(false)?;
    socket.set_read_timeout(Some(Duration::from_secs(3)))?;
    let mut reader = BufReader::new(socket);
    ensure!(
        read_line(&mut reader)?["nonce"] == nonce,
        "Неверный код запроса"
    );
    reader
        .get_ref()
        .set_read_timeout(Some(Duration::from_secs(90)))?;
    Ok(reader)
}
pub fn begin(proxy: Proxy, publish_only: bool) -> Result<Link> {
    let dir = find().context("Установите Logify или обновите Justify")?;
    let listener = TcpListener::bind(("127.0.0.1", 0))?;
    listener.set_nonblocking(true)?;
    let port = listener.local_addr()?.port();
    let nonce = uuid::Uuid::new_v4().simple().to_string();
    let link = Link {
        id: nonce.clone(),
        closed: Default::default(),
        socket: None,
        waiting: None,
    };
    let closed = link.closed.clone();
    if !publish_only {
        send(
            &proxy,
            json!({"event":"waiting","code":nonce[..6].to_uppercase()}),
        );
    }
    let mode = if publish_only { ":store" } else { "" };
    thread::spawn(move || {
        let run = || -> Result<()> {
            let mut launcher = Command::new(dir.join(if dir.join("Logify.exe").is_file() { "Logify.exe" } else { "Justify.exe" }))
                .current_dir(dir)
                .arg(format!("--webify-link={port}:{nonce}{mode}"))
                .spawn()
                .context("Не удалось открыть приложение входа")?;
            thread::spawn(move || {
                let _ = launcher.wait();
            });
            let deadline = Instant::now() + Duration::from_secs(90);
            let mut input = loop {
                if closed.load(Ordering::Acquire) {
                    return Ok(());
                }
                ensure!(
                    Instant::now() < deadline,
                    "Истекло время ожидания Logify"
                );
                match listener.accept() {
                    Ok((socket, _)) => {
                        if let Ok(reader) = handshake(socket, &nonce) {
                            break reader;
                        }
                    }
                    Err(e) if e.kind() == std::io::ErrorKind::WouldBlock => {
                        thread::sleep(Duration::from_millis(80))
                    }
                    Err(e) => return Err(e.into()),
                }
            };
            drop(listener);
            let _ = proxy.send_event(Msg::Waiting(nonce.clone(), input.get_ref().try_clone()?));

            let answer = read_line(&mut input)
                .context("Logify не ответил вовремя. Повторите подтверждение")?;
            match answer["error"].as_str() {
                Some("signed_out") => bail!("Сначала войдите в открывшемся окне, затем повторите"),
                Some("denied") => bail!("Вход в Logify отменён"),
                Some(_) => bail!("Logify не смог проверить аккаунт"),
                None => {}
            }
            let event = if publish_only {
                ensure!(answer["store"] == true, "Обновите приложение входа");
                json!({"event":"publisher"})
            } else {
                let uid = uuid::Uuid::parse_str(answer["id"].as_str().context("Нет профиля")?)?;
                let name = answer["name"].as_str().context("Нет имени")?;
                json!({"event":"account","user":{"id":uid.to_string(),"name":name,"linked":true}})
            };
            input.get_ref().set_read_timeout(None)?;
            input
                .get_ref()
                .set_write_timeout(Some(Duration::from_secs(10)))?;
            let stream = input.get_ref().try_clone()?;
            let _ = proxy.send_event(Msg::Grant(nonce.clone(), Some(stream), event));
            while let Ok(reply) = read_line(&mut input) {
                let result = if reply["ok"] == true {
                    json!({"event":"published"})
                } else if reply["error"] == "account" {
                    json!({"error":"В Logify выбран другой аккаунт. Выберите профиль, связанный с Webify."})
                } else if reply["error"] == "denied" {
                    json!({"error":"Публикация отменена"})
                } else {
                    json!({"error":"Не удалось отправить архив. Проверьте доступность магазина"})
                };
                let _ = proxy.send_event(Msg::Grant(nonce.clone(), None, result));
            }
            let _ = proxy.send_event(Msg::Grant(
                nonce.clone(),
                None,
                json!({"event":"disconnected"}),
            ));
            Ok(())
        };
        if let Err(e) = run() {
            let _ = proxy.send_event(Msg::Grant(
                nonce,
                None,
                json!({"event":"unlinked","error":e.to_string()}),
            ));
        }
    });
    Ok(link)
}
pub fn publish(mut socket: TcpStream, body: &Value) -> Result<()> {
    let mut line = serde_json::to_vec(body)?;
    line.push(b'\n');
    socket.write_all(&line).context("Приложение входа недоступно")?;
    Ok(())
}

#[test]
fn accepts_delayed_confirmation_on_nonblocking_listener() -> Result<()> {
    let listener = TcpListener::bind(("127.0.0.1", 0))?;
    listener.set_nonblocking(true)?;
    let mut peer = TcpStream::connect(listener.local_addr()?)?;
    let (socket, _) = listener.accept()?;
    socket.set_nonblocking(true)?;
    let sender = thread::spawn(move || -> std::io::Result<()> {
        thread::sleep(Duration::from_millis(80));
        peer.write_all(b"{\"nonce\":\"test\"}\n")?;
        thread::sleep(Duration::from_millis(120));
        peer.write_all(b"{\"name\":\"account\"}\n")?;
        Ok(())
    });
    let mut reader = handshake(socket, "test")?;
    assert_eq!(read_line(&mut reader)?["name"], "account");
    sender.join().unwrap()?;
    Ok(())
}
