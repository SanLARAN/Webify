//! Optional local inference. No tabs, files or browser tools are passed to the model.
use crate::{Proxy, send, text};
use anyhow::{Context, Result, bail, ensure};
use reqwest::blocking::Client;
use serde_json::{Value, json};
use std::{
    io::{BufRead, BufReader},
    net::TcpListener,
    os::windows::process::CommandExt,
    path::Path,
    process::{Child, Command, Stdio},
    sync::{Arc, Mutex},
    thread,
    time::Duration,
};

const MODEL: &str = "Qwen3-1.7B-Q8_0.gguf";
const FLASH: &str = "Qwen3-0.6B-Q8_0.gguf";
const SERVER: &str = "llama-b13368/llama-server.exe";
const SYSTEM: &str = "Ты Yste (Исте), дружелюбный маскот браузера Webify. Отвечай кратко, понятно, по-русски, если не попросили другой язык. У тебя нет доступа к вкладкам, файлам и интернету. Не выдумывай действия. Для загрузок в Webify есть Ctrl+J. Настройки спящих вкладок в разделе «Вкладки и защита». /no_think";

pub fn installed(root: &Path, flash: bool) -> bool {
    let dir = root.join("Yste");
    dir.join(SERVER).is_file()
        && dir
            .join(if flash { FLASH } else { MODEL })
            .metadata()
            .is_ok_and(|m| m.len() == if flash { 639446688 } else { 1834426016 })
}
struct Runtime {
    flash: bool,
    child: Child,
    endpoint: String,
    secret: String,
    task: u64,
}
impl Drop for Runtime {
    fn drop(&mut self) {
        let _ = self.child.kill();
        let _ = self.child.wait();
    }
}
#[derive(Default, Clone)]
pub struct Chat(
    Arc<Mutex<Option<Runtime>>>,
    Arc<std::sync::atomic::AtomicU64>,
);
impl Chat {
    pub fn stop(&self) {
        self.1.store(0, std::sync::atomic::Ordering::Release);
        self.0.lock().unwrap().take();
    }
    pub fn ask(&self, root: &Path, p: &Proxy, v: &Value) {
        let task = v["task"].as_u64().unwrap_or_default();
        self.1.store(task, std::sync::atomic::Ordering::Release);
        let root = root.to_owned();
        let p = p.clone();
        let messages = v["messages"].clone();
        let flash = v["mode"] == "flash";
        let chat = self.clone();
        thread::spawn(move || {
            let result = chat.generate(&root, task, flash, &messages, |chunk| {
                send(&p, json!({"event":"reply","task":task,"chunk":chunk}));
            });
            if result.is_err() {
                chat.unload(task);
            }
            send(
                &p,
                json!({"event":"reply","task":task,"done":true,"failed":result.is_err()}),
            );
            if result.is_ok() {
                for _ in 0..180 {
                    thread::sleep(Duration::from_secs(1));
                    if chat.1.load(std::sync::atomic::Ordering::Acquire) != task {
                        return;
                    }
                }
                chat.unload(task);
            }
        });
    }
    fn unload(&self, task: u64) {
        let mut guard = self.0.lock().unwrap();
        if guard.as_ref().is_some_and(|s| s.task == task) {
            guard.take();
        }
    }
    fn generate(
        &self,
        root: &Path,
        task: u64,
        flash: bool,
        rows: &Value,
        mut emit: impl FnMut(&str),
    ) -> Result<()> {
        ensure!(installed(root, flash), "Модель Yste не установлена");
        let mut history = vec![json!({"role":"system","content":SYSTEM})];
        let rows = rows.as_array().context("Нет сообщений")?;
        ensure!(!rows.is_empty() && rows.len() <= 7, "Неверная история");
        for row in rows {
            let role = text(row, "role");
            let content = text(row, "content");
            ensure!(
                matches!(role, "user" | "assistant") && content.chars().count() <= 1600,
                "Неверный формат"
            );
            history.push(json!({"role":role,"content":content}));
        }
        let (endpoint, secret) = {
            let mut slot = self.0.lock().unwrap();
            ensure!(
                self.1.load(std::sync::atomic::Ordering::Acquire) == task,
                "Остановлено"
            );
            if let Some(r) = slot.as_mut()
                && (r.flash != flash || r.child.try_wait()?.is_some())
            {
                slot.take();
            }
            if slot.is_none() {
                let dir = root.join("Yste");
                let port = TcpListener::bind("127.0.0.1:0")?
                    .local_addr()?
                    .port()
                    .to_string();
                let secret = uuid::Uuid::new_v4().simple().to_string();
                let child = Command::new(dir.join(SERVER))
                    .current_dir(dir.join("llama-b13368"))
                    .arg("-m")
                    .arg(dir.join(if flash { FLASH } else { MODEL }))
                    .args([
                        "--host",
                        "127.0.0.1",
                        "--port",
                        &port,
                        "--offline",
                        "--no-webui",
                        "--no-slots",
                        "--no-agent",
                        "--no-chat-input-special",
                        "--reasoning",
                        "off",
                        "--no-warmup",
                        "-c",
                        "4096",
                        "-np",
                        "1",
                        "-t",
                        "6",
                        "-ngl",
                        "auto",
                        "--alias",
                        "yste",
                    ])
                    .env("LLAMA_API_KEY", &secret)
                    .creation_flags(0x08000000)
                    .stdin(Stdio::null())
                    .stdout(Stdio::null())
                    .stderr(Stdio::null())
                    .spawn()?;
                *slot = Some(Runtime {
                    flash,
                    child,
                    endpoint: format!("http://127.0.0.1:{port}"),
                    secret,
                    task,
                });
            }
            let r = slot.as_mut().unwrap();
            r.task = task;
            (r.endpoint.clone(), r.secret.clone())
        };
        let client = Client::builder()
            .no_proxy()
            .redirect(reqwest::redirect::Policy::none())
            .connect_timeout(Duration::from_millis(450))
            .timeout(Duration::from_secs(120))
            .build()?;
        let mut ready = false;
        for _ in 0..180 {
            {
                let mut slot = self.0.lock().unwrap();
                let r = slot.as_mut().context("Остановлено")?;
                ensure!(
                    r.task == task && r.child.try_wait()?.is_none(),
                    "Сервер остановлен"
                );
            }
            if client
                .get(format!("{endpoint}/health"))
                .bearer_auth(&secret)
                .timeout(Duration::from_secs(1))
                .send()
                .is_ok_and(|r| r.status().is_success())
            {
                ready = true;
                break;
            }
            thread::sleep(Duration::from_millis(180));
        }
        ensure!(ready, "Движок не готов");
        let request = json!({"model":"yste","messages":history,"max_tokens":400,"temperature":0.55,
            "stream":true,"chat_template_kwargs":{"enable_thinking":false}});
        let response = client
            .post(format!("{endpoint}/v1/chat/completions"))
            .bearer_auth(secret)
            .json(&request)
            .send()?
            .error_for_status()?;
        let mut any = false;
        for line in BufReader::new(response).lines() {
            let line = line?;
            let Some(data) = line.strip_prefix("data: ") else {
                continue;
            };
            if data == "[DONE]" {
                if any {
                    return Ok(());
                }
                break;
            }
            let delta: Value = serde_json::from_str(data)?;
            if let Some(chunk) = delta["choices"][0]["delta"]["content"]
                .as_str()
                .filter(|s| !s.is_empty())
            {
                emit(chunk);
                any = true;
            }
        }
        bail!("Неполный ответ")
    }
}
#[cfg(all(test, feature = "webview-test"))]
#[test]
#[ignore = "uses the separately installed local model"]
fn local_reply() -> Result<()> {
    let chat = Chat::default();
    for (task, flash) in [(1, false), (2, true)] {
        chat.1.store(task, std::sync::atomic::Ordering::Release);
        let mut reply = String::new();
        chat.generate(&dirs::data_local_dir().unwrap().join("Webify"),task,flash,
            &json!([{"role":"user","content":"Как в Webify открыть загрузки? Ответь по-русски одной строкой."}]),
            |chunk|reply.push_str(chunk))?;
        println!("Flash={flash}: {reply}");
        assert!(reply.to_ascii_lowercase().replace(' ', "").contains("ctrl+j"));
    }
    chat.stop();
    Ok(())
}
