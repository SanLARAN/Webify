use crate::{bookmarks, profile::protect};
use anyhow::{Context, Result, ensure};
use serde_json::{Value, json};
use std::{collections::HashSet, fs, io::Write, path::Path, sync::Mutex};
use wry::cookie::{
    Cookie, SameSite,
    time::{Duration, OffsetDateTime},
};

static LOCK: Mutex<()> = Mutex::new(());
const FILE: &str = "passwords.dpapi";
fn load(root: &Path) -> Result<Vec<Value>> {
    let file = root.join(FILE);
    if !file.try_exists()? {
        return Ok(vec![]);
    }
    Ok(serde_json::from_slice(&protect(fs::read(file)?, false)?)?)
}
fn save(root: &Path, entries: &[Value]) -> Result<()> {
    let mut f = tempfile::NamedTempFile::new_in(root)?;
    f.write_all(&protect(serde_json::to_vec(entries)?, true)?)?;
    f.as_file().sync_all()?;
    f.persist(root.join(FILE))?;
    Ok(())
}
pub fn vault(root: &Path, op: &str, id: &str) -> Result<Value> {
    let _guard = LOCK.lock().unwrap();
    let mut entries = load(root)?;
    if op == "reveal" {
        let entry = entries
            .iter()
            .find(|e| e["id"] == id)
            .context("Запись удалена")?;
        return Ok(json!({"event":"revealed","id":id,"password":entry["password"]}));
    }
    if op == "dropEntry" {
        entries.retain(|e| e["id"] != id);
        save(root, &entries)?;
    }
    for entry in &mut entries {
        entry
            .as_object_mut()
            .context("Ошибка хранилища")?
            .remove("password");
    }
    Ok(json!({"event":"vault","items":entries}))
}
fn parse(raw: &str, kind: &str) -> Result<Vec<Value>> {
    let mut items = vec![];
    if raw.trim_start().starts_with('{') || raw.trim_start().starts_with('[') {
        ensure!(kind == "history", "Для паролей нужен CSV");
        let data: Value = serde_json::from_str(raw)?;
        let rows = data["Browser History"]
            .as_array()
            .or_else(|| data.as_array())
            .context("Нужен экспорт истории JSON")?;
        for row in rows {
            if let Some(url) = row["url"].as_str().filter(|s| bookmarks::web(s)) {
                items.push(json!({"url":url,"name":row["title"].as_str().unwrap_or(url)}))
            }
        }
    } else {
        let mut csv = csv::Reader::from_reader(raw.as_bytes());
        let header = csv.headers()?.clone();
        let index = |keys: &[&str]| {
            header
                .iter()
                .position(|v| keys.iter().any(|key| key.eq_ignore_ascii_case(v.trim())))
        };
        let url = index(&["url", "origin", "website"]).context("Нет столбца url")?;
        let username = index(&["username", "login"]);
        let password = index(&["password"]);
        let title = index(&["title", "name"]);
        if kind == "passwords" {
            ensure!(
                username.is_some() && password.is_some(),
                "Нужны столбцы username и password"
            );
        }
        for row in csv.records() {
            let row = row.context("Ошибка формата CSV")?;
            let site = row[url].trim();
            if !bookmarks::web(site) {
                continue;
            }
            if kind == "passwords" {
                let pass = &row[password.unwrap()];
                if pass.is_empty() {
                    continue;
                }
                items.push(json!({"id":uuid::Uuid::new_v4().to_string(),"url":url::Url::parse(site)?.origin().ascii_serialization(),"login":&row[username.unwrap()],"password":pass}));
            } else {
                items.push(json!({"url":site,"name":title.map(|i|&row[i]).unwrap_or(site)}));
            }
        }
    }
    ensure!(!items.is_empty(), "Подходящие записи не найдены");
    Ok(items)
}
pub fn choose(root: &Path, kind: &str) -> Result<Value> {
    let dialog = rfd::FileDialog::new();
    let dialog = match kind {
        "links" => dialog.set_title("Быстрые ссылки из закладок HTML или Bookmarks"),
        "history" => dialog
            .set_title("История из Google Takeout или CSV")
            .add_filter("История", &["json", "csv"]),
        "passwords" => dialog
            .set_title("Экспорт паролей CSV")
            .add_filter("CSV", &["csv"]),
        _ => anyhow::bail!("Неизвестный формат"),
    };
    let Some(path) = dialog.pick_file() else {
        return Ok(json!({"event":"cancel"}));
    };
    if kind == "links" {
        return Ok(
            json!({"event":"migration","kind":kind,"items":bookmarks::read(&path)?.into_iter().take(7).collect::<Vec<_>>()}),
        );
    }
    ensure!(path.metadata()?.len() <= 32_000_000, "Максимум 32 МБ");
    let raw = fs::read_to_string(path)?;
    let mut items = parse(raw.trim_start_matches('\u{feff}'), kind)?;
    if kind == "history" {
        items.truncate(300);
        return Ok(json!({"event":"migration","kind":kind,"items":items}));
    }
    let _guard = LOCK.lock().unwrap();
    let mut entries = load(root)?;
    let key = |v: &Value| {
        (
            v["url"].as_str().unwrap_or_default().to_owned(),
            v["login"].as_str().unwrap_or_default().to_owned(),
        )
    };
    let mut seen: HashSet<_> = entries.iter().map(key).collect();
    let old = entries.len();
    entries.extend(items.into_iter().filter(|v| seen.insert(key(v))));
    save(root, &entries)?;
    Ok(json!({"event":"migration","kind":kind,"count":entries.len()-old}))
}

fn preference(row: &Value) -> Option<Cookie<'static>> {
    if row["httpOnly"] == true || row["session"] == true {
        return None;
    }
    let name = row["name"].as_str()?;
    let val = row["value"].as_str()?;
    let allowed = match name {
        "theme" | "color_scheme" => matches!(val, "light" | "dark" | "system" | "auto"),
        "lang" | "language" | "locale" => {
            let mut parts = val.split(['-', '_']);
            let valid = |s: &str| s.len() == 2 && s.bytes().all(|c| c.is_ascii_alphabetic());
            parts.next().is_some_and(valid)
                && parts.next().is_none_or(valid)
                && parts.next().is_none()
        }
        _ => false,
    };
    if !allowed {
        return None;
    }
    let host = row["domain"].as_str()?.trim_start_matches('.');
    if !host.contains('.')
        || !host
            .bytes()
            .all(|c| c.is_ascii_alphanumeric() || b".-".contains(&c))
    {
        return None;
    }
    Some(
        Cookie::build((name.to_owned(), val.to_owned()))
            .domain(host.to_owned())
            .path("/")
            .secure(true)
            .same_site(SameSite::Lax)
            .expires(OffsetDateTime::now_utc() + Duration::days(90))
            .build(),
    )
}
pub fn preferences(view: &wry::WebView) -> Result<usize> {
    let Some(path) = rfd::FileDialog::new()
        .set_title("Настройки сайтов — язык и тема")
        .add_filter("JSON", &["json"])
        .pick_file()
    else {
        return Ok(0);
    };
    ensure!(path.metadata()?.len() < 8_000_000, "Максимум 8 МБ");
    let rows: Vec<Value> = serde_json::from_slice(&fs::read(path)?)?;
    let mut n = 0;
    for cookie in rows.iter().filter_map(preference) {
        view.set_cookie(&cookie)?;
        n += 1;
    }
    Ok(n)
}
#[test]
fn import_files() -> Result<()> {
    let data = parse(
        "url,username,password\nhttps://example.org/a,test,\"x,y\"\nfile:///bad,no,no",
        "passwords",
    )?;
    assert_eq!(data.len(), 1);
    assert_eq!(data[0]["password"], "x,y");
    let dir = tempfile::tempdir()?;
    save(dir.path(), &data)?;
    assert!(
        vault(dir.path(), "vault", "")?["items"][0]
            .get("password")
            .is_none()
    );
    assert_eq!(load(dir.path())?, data);
    assert_eq!(
        parse(
            r#"{"Browser History":[{"url":"https://example.org"}]}"#,
            "history"
        )?
        .len(),
        1
    );
    assert!(preference(&json!({"domain":"example.org","name":"theme","value":"dark"})).is_some());
    assert!(preference(&json!({"domain":"example.org","name":"session","value":"dark"})).is_none());
    assert!(
        preference(&json!({"domain":"example.org","name":"lang","value":"ru","httpOnly":true}))
            .is_none()
    );
    Ok(())
}
