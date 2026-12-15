use anyhow::{Context, Result, bail, ensure};
use base64::{Engine, engine::general_purpose::*};
use serde_json::{Value, json};
use std::{
    io::{Read, Write},
    net::{TcpListener, TcpStream},
    os::windows::process::CommandExt,
    process::{Child, Command, Stdio},
    time::Duration,
};
use url::Url;

pub struct Tunnel {
    child: Child,
    pub port: u16,
}
impl Drop for Tunnel {
    fn drop(&mut self) {
        let _ = self.child.kill();
        let _ = self.child.wait();
    }
}
impl Tunnel {
    pub fn stopped(&mut self) -> bool {
        !matches!(self.child.try_wait(), Ok(None))
    }
}

fn profile(input: &str) -> Result<Value> {
    let u = Url::parse(input).map_err(|_| anyhow::anyhow!("Проверьте ссылку"))?;
    let host = u
        .host_str()
        .context("Укажите сервер")?
        .trim_matches(['[', ']']);
    let port = u.port().context("В ссылке нет порта")?;
    let user = percent_encoding::percent_decode_str(u.username()).decode_utf8()?;
    ensure!(
        !user.is_empty() && u.password().is_none(),
        "Проверьте данные профиля"
    );
    let get = |key: &str, default: &str| {
        u.query_pairs()
            .find(|(k, _)| k == key)
            .map(|(_, v)| v.into_owned())
            .unwrap_or_else(|| default.into())
    };
    let security = get("security", if u.scheme() == "trojan" { "tls" } else { "" });
    let network = get("type", "tcp");
    let sni = get("sni", host);
    let mut stream = json!({"network":network,"security":security});
    match security.as_str() {
        "tls" => stream["tlsSettings"] = json!({"serverName":sni,"fingerprint":get("fp","chrome")}),
        "reality" => {
            let key = get("pbk", "");
            ensure!(!key.is_empty(), "Отсутствует ключ Reality");
            stream["realitySettings"] = json!({"serverName":sni,"fingerprint":get("fp","chrome"),"password":key,"shortId":get("sid",""),"spiderX":get("spx","/")});
        }
        _ => bail!("Поддерживаются только TLS и Reality"),
    }
    match network.as_str() {
        "raw" | "tcp" => ensure!(
            get("headerType", "none") == "none",
            "TCP с заголовками не поддерживается"
        ),
        "ws" => stream["wsSettings"] = json!({"path":get("path","/"),"host":get("host",&sni)}),
        "grpc" => {
            stream["grpcSettings"] =
                json!({"serviceName":get("serviceName",""),"multiMode":get("mode","")=="multi"})
        }
        "xhttp" => {
            stream["xhttpSettings"] =
                json!({"path":get("path","/"),"host":get("host",&sni),"mode":get("mode","auto")})
        }
        _ => bail!("Доступны TCP, WebSocket, gRPC и XHTTP"),
    }
    let settings = match u.scheme() {
        "vless" => {
            ensure!(
                get("encryption", "none") == "none",
                "Дополнительное шифрование VLESS пока не поддерживается"
            );
            json!({"vnext":[{"address":host,"port":port,"users":[{"id":user,"encryption":"none","flow":get("flow","")}]}]})
        }
        "trojan" => json!({"servers":[{"address":host,"port":port,"password":user}]}),
        _ => bail!("Вставьте VLESS, Trojan или HTTPS-подписку"),
    };
    Ok(json!({"protocol":u.scheme(),"settings":settings,"streamSettings":stream}))
}

pub fn profiles(input: &str) -> Result<Vec<(String, Value)>> {
    let input = input.trim();
    let text = if input.starts_with("https://") {
        let mut data = Vec::new();
        reqwest::blocking::Client::builder()
            .timeout(Duration::from_secs(14))
            .redirect(reqwest::redirect::Policy::none())
            .build()?
            .get(input)
            .send()
            .and_then(|r| r.error_for_status())
            .map_err(|_| anyhow::anyhow!("Не удалось получить подписку"))?
            .take(1_048_577)
            .read_to_end(&mut data)?;
        ensure!(data.len() <= 1_048_576, "Подписка слишком большая");
        String::from_utf8(data)?
    } else {
        input.to_owned()
    };
    let body = if text.contains("://") {
        text
    } else {
        let compact: String = text.split_whitespace().collect();
        let bytes = [STANDARD, URL_SAFE, STANDARD_NO_PAD, URL_SAFE_NO_PAD]
            .iter()
            .find_map(|e| e.decode(&compact).ok())
            .context("Нужна ссылка VLESS, Trojan или HTTPS-подписка")?;
        String::from_utf8(bytes)?
    };
    let mut list = vec![];
    for line in body
        .lines()
        .map(str::trim)
        .filter(|x| !x.is_empty())
        .take(500)
    {
        match profile(line) {
            Ok(config) => {
                let u = Url::parse(line)?;
                let name = percent_encoding::percent_decode_str(
                    u.fragment()
                        .filter(|s| !s.is_empty())
                        .or(u.host_str())
                        .unwrap_or("VPN"),
                )
                .decode_utf8_lossy()
                .chars()
                .take(72)
                .collect();
                list.push((name, config))
            }
            Err(e) if body.trim().lines().count() == 1 => return Err(e),
            _ => {}
        }
    }
    ensure!(!list.is_empty(), "В подписке нет поддерживаемых серверов");
    Ok(list)
}

pub fn start(outbound: &Value) -> Result<Tunnel> {
    let port = TcpListener::bind("127.0.0.1:0")?.local_addr()?.port();
    let config = json!({"log":{"loglevel":"none"},"inbounds":[{"listen":"127.0.0.1","port":port,"protocol":"socks","settings":{"udp":false}}],"outbounds":[outbound]});
    let path = std::env::current_exe()?.with_file_name("xray.exe");
    let child = Command::new(path)
        .args(["run", "-config", "stdin:", "-format", "json"])
        .creation_flags(0x08000000)
        .stdin(Stdio::piped())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .spawn()
        .context("Поместите xray.exe рядом с webify.exe")?;
    let mut tunnel = Tunnel { port, child };
    tunnel
        .child
        .stdin
        .take()
        .context("Нет входного потока Xray")?
        .write_all(config.to_string().as_bytes())?;
    for _ in 0..50 {
        ensure!(!tunnel.stopped(), "Xray отклонил профиль");
        if let Ok(mut sock) =
            TcpStream::connect_timeout(&([127, 0, 0, 1], port).into(), Duration::from_millis(100))
        {
            sock.set_read_timeout(Some(Duration::from_secs(2)))?;
            sock.write_all(&[5, 1, 0])?;
            let mut reply = [0; 2];
            sock.read_exact(&mut reply)?;
            ensure!(reply == [5, 0], "SOCKS5 не ответил");
            return Ok(tunnel);
        }
        std::thread::sleep(Duration::from_millis(60))
    }
    bail!("Xray не запустился")
}

#[cfg(test)]
mod tests {
    use super::*;
    const LINK: &str = "vless://c75ab6a7-3682-4904-9ee6-176ca42ea324@example.org:443?security=tls&type=ws&path=%2Fa#My%20VPN";
    #[test]
    #[ignore = "requires the packaged xray.exe next to the test binary"]
    fn local_socks_handshake() {
        let mut t = start(&profile(LINK).unwrap()).unwrap();
        assert!(!t.stopped());
        let port = t.port;
        drop(t);
        assert!(
            TcpStream::connect_timeout(&([127, 0, 0, 1], port).into(), Duration::from_millis(100))
                .is_err()
        );
    }
    #[test]
    fn subscription() {
        let list = profiles(&STANDARD.encode(LINK)).unwrap();
        assert_eq!(list[0].0, "My VPN");
        assert_eq!(list[0].1["streamSettings"]["wsSettings"]["path"], "/a");
    }
    #[test]
    fn reject_cleartext() {
        assert!(profiles("vless://user@a:80").is_err());
    }
}

pub fn bypass(v: &Value) -> Result<String> {
    let domains = v.as_array().context("Нет списка исключений")?;
    ensure!(domains.len() <= 100, "Максимум 100 исключений");
    let mut rules = String::new();
    for domain in domains {
        let host = domain.as_str().unwrap_or("");
        ensure!(
            host.len() <= 253
                && host.contains('.')
                && host.split('.').all(|label| (1..=63).contains(&label.len())
                    && !label.starts_with('-')
                    && !label.ends_with('-')
                    && label
                        .bytes()
                        .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == b'-')),
            "Неверный домен исключения"
        );
        rules.push_str(&format!(";{host};*.{host}"));
    }
    Ok(rules)
}
#[test]
fn explicit_bypass() {
    assert_eq!(bypass(&json!(["max.ru"])).unwrap(), ";max.ru;*.max.ru");
    for bad in [
        "*",
        "*.ru",
        "a.ru;*",
        "bad..ru",
        "a.ru --debug",
        "http://max.ru",
    ] {
        assert!(bypass(&json!([bad])).is_err())
    }
}
