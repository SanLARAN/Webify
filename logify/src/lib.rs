//! Shared blocking auth client for Justify and Webify. Use from a worker thread.
use anyhow::{Context, Result, bail, ensure};
use reqwest::{Method, Proxy, blocking::Client, redirect::Policy};
use serde_json::{Value, json};
use std::time::{Duration, Instant};

const BASE: &str = "https://ppylutuhhmvhgqqqnldm.supabase.co";
// Public Supabase client identifier shipped by Justify. No admin credentials.
const KEY: &str = "sb_publishable_I7pieABKAi1hAe4fLJn17w__R_rQz5P";
struct Session {
    access: String,
    refresh: String,
    until: Instant,
}
#[derive(Default)]
pub struct AuthClient {
    session: Option<Session>,
    proxy: Option<u16>,
}

impl AuthClient {
    pub fn set_proxy(&mut self, port: Option<u16>) {
        self.proxy = port;
    }
    fn call(&self, path: &str, data: Option<Value>, auth: bool) -> Result<Value> {
        let mut builder = Client::builder()
            .redirect(Policy::none())
            .timeout(Duration::from_secs(18))
            .no_proxy();
        if let Some(port) = self.proxy {
            builder = builder.proxy(Proxy::all(format!("socks5h://127.0.0.1:{port}"))?);
        }
        let mut req = builder
            .build()?
            .request(
                if data.is_some() {
                    Method::POST
                } else {
                    Method::GET
                },
                format!("{BASE}{path}"),
            )
            .header("apikey", KEY);
        if auth {
            req = req.bearer_auth(
                &self
                    .session
                    .as_ref()
                    .context("Войдите через Logify")?
                    .access,
            );
        }
        if let Some(body) = data {
            req = req.json(&body)
        }
        let res = req
            .send()
            .map_err(|_| anyhow::anyhow!("Нет соединения с сервером Justify"))?;
        match res.status().as_u16() {
            204 => Ok(Value::Null),
            200..=299 => {
                let text = res.text()?;
                if text.is_empty() {
                    Ok(Value::Null)
                } else {
                    Ok(serde_json::from_str(&text)?)
                }
            }
            429 => bail!("Слишком много попыток. Попробуйте позже"),
            400 | 401 if path.ends_with("justify-auth") => {
                bail!("Проверьте логин, пароль и подтверждение почты")
            }
            401 | 403 => bail!("Войдите в Logify заново"),
            404 if path.starts_with("/rest") => {
                bail!("Каталог пока не развёрнут. Локальные расширения доступны")
            }
            409 => bail!("Такая версия уже отправлена"),
            s => bail!("Сервер отклонил запрос ({s})"),
        }
    }
    fn accept(&mut self, r: &Value) -> Result<()> {
        self.session = Some(Session {
            access: r["access_token"]
                .as_str()
                .context("Нет токена доступа")?
                .to_owned(),
            refresh: r["refresh_token"]
                .as_str()
                .context("Нет токена обновления")?
                .to_owned(),
            until: Instant::now()
                + Duration::from_secs(
                    r["expires_in"].as_u64().unwrap_or(3600).clamp(60, 86400) - 45,
                ),
        });
        Ok(())
    }
    pub fn login(&mut self, login: &str, password: &str) -> Result<Value> {
        ensure!(
            !login.trim().is_empty() && !password.is_empty(),
            "Заполните оба поля"
        );
        let r = self.call(
            "/functions/v1/justify-auth",
            Some(json!({"login":login.trim(),"password":password})),
            false,
        )?;
        let id = r["user"]["id"]
            .as_str()
            .context("Нет идентификатора пользователя")?;
        self.accept(&r)?;
        Ok(
            json!({"id":id,"name":r["profile"]["display_name"].as_str().or(r["profile"]["handle"].as_str()).unwrap_or(login)}),
        )
    }
    pub fn logout(&mut self) {
        let _ = self.call("/auth/v1/logout?scope=local", Some(json!({})), true);
        self.session = None;
    }
    fn refresh(&mut self) -> Result<()> {
        if self
            .session
            .as_ref()
            .is_some_and(|s| s.until <= Instant::now())
        {
            let r = self.call(
                "/auth/v1/token?grant_type=refresh_token",
                Some(json!({"refresh_token":self.session.as_ref().unwrap().refresh})),
                false,
            )?;
            self.accept(&r)?;
        }
        Ok(())
    }
    pub fn portraits(&self, owners: &[&str]) -> Result<Value> {
        ensure!((1..=20).contains(&owners.len()), "Список авторов");
        self.call(
            "/rest/v1/rpc/logify_avatars_get",
            Some(json!({"p_owners":owners})),
            false,
        )
    }
    pub fn set_portrait(&mut self, owner: &str, photo: &str) -> Result<Value> {
        self.refresh()?;
        self.call(
            "/rest/v1/rpc/logify_avatar_set",
            Some(json!({"p_owner":owner,"p_photo":photo})),
            true,
        )
    }
    pub fn store(&mut self, query: &str, body: Option<Value>) -> Result<Value> {
        ensure!(
            query.starts_with('?') && !query.contains('#'),
            "Некорректный запрос"
        );
        self.refresh()?;
        ensure!(
            body.is_none() || self.session.is_some(),
            "Нужен вход в Logify"
        );
        self.call(
            &format!("/rest/v1/webify_extensions{query}"),
            body,
            self.session.is_some(),
        )
    }
}
