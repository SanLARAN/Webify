//! User-selected profile import. No login databases, session stores or profile copies.
use crate::bookmarks;
use anyhow::{Context, Result, ensure};
use rusqlite::{Connection, OpenFlags};
use serde_json::{Value, json};
use std::path::{Path, PathBuf};

struct Profile {
    browser: &'static str,
    dir: PathBuf,
    firefox: bool,
}
fn discover() -> Vec<Profile> {
    let mut profiles = vec![];
    let local = dirs::data_local_dir().unwrap_or_default();
    let roaming = dirs::data_dir().unwrap_or_default();
    for (browser, base, firefox) in [
        ("Chrome", local.join("Google/Chrome/User Data"), false),
        ("Edge", local.join("Microsoft/Edge/User Data"), false),
        (
            "Яндекс",
            local.join("Yandex/YandexBrowser/User Data"),
            false,
        ),
        (
            "Brave",
            local.join("BraveSoftware/Brave-Browser/User Data"),
            false,
        ),
        ("Vivaldi", local.join("Vivaldi/User Data"), false),
        ("Firefox", roaming.join("Mozilla/Firefox/Profiles"), true),
    ] {
        let Ok(dirs) = std::fs::read_dir(base) else {
            continue;
        };
        for d in dirs.flatten() {
            let dir = d.path();
            if !d.file_type().is_ok_and(|f| f.is_dir()) {
                continue;
            }
            let name = d.file_name();
            let name = name.to_string_lossy();
            if !firefox && name != "Default" && !name.starts_with("Profile ") {
                continue;
            }
            if (firefox && dir.join("places.sqlite").is_file())
                || (!firefox && (dir.join("Bookmarks").is_file() || dir.join("History").is_file()))
            {
                profiles.push(Profile {
                    browser,
                    dir,
                    firefox,
                })
            }
        }
    }
    profiles.sort_by_key(|p| p.dir.clone());
    profiles
}
impl Profile {
    fn key(&self) -> String {
        format!(
            "{} · {}",
            self.browser,
            self.dir.file_name().unwrap_or_default().to_string_lossy()
        )
    }
    fn history_path(&self) -> PathBuf {
        self.dir.join(if self.firefox {
            "places.sqlite"
        } else {
            "History"
        })
    }
}
pub fn list() -> Value {
    let list=discover().iter().map(|p|json!({"key":p.key(),"marks":p.firefox||p.dir.join("Bookmarks").is_file(),"history":p.history_path().is_file()})).collect::<Vec<_>>();
    json!({"event":"sources","list":list})
}
fn read_sql(path: &Path, sql: &str) -> Result<Vec<Value>> {
    let db = Connection::open_with_flags(
        path,
        OpenFlags::SQLITE_OPEN_READ_ONLY | OpenFlags::SQLITE_OPEN_NO_MUTEX,
    )?;
    db.busy_timeout(std::time::Duration::from_millis(450))?;
    db.execute_batch("PRAGMA query_only=ON;PRAGMA trusted_schema=OFF;")?;
    let mut q = db.prepare(sql)?;
    let rows = q.query_map([], |r| {
        Ok((r.get::<_, String>(0)?, r.get::<_, Option<String>>(1)?))
    })?;
    let mut items = Vec::new();
    for row in rows {
        let (url, name) = row?;
        if bookmarks::web(&url) {
            items.push(json!({"name":name.filter(|s|!s.is_empty()).unwrap_or_else(||url.clone()),"url":url}));
        }
    }
    Ok(items)
}
pub fn transfer(v: &Value) -> Result<Value> {
    let p = discover()
        .into_iter()
        .find(|p| v["key"] == p.key())
        .context("Выберите доступный профиль")?;
    read_profile(&p, v)
}
fn read_profile(p: &Profile, v: &Value) -> Result<Value> {
    let mut warnings = vec![];
    let marks = if v["marks"] == true {
        let res = if p.firefox {
            read_sql(
                &p.history_path(),
                "SELECT p.url,coalesce(b.title,p.title) FROM moz_bookmarks b JOIN moz_places p ON b.fk=p.id WHERE b.type=1 ORDER BY b.dateAdded DESC",
            )
        } else {
            bookmarks::read(&p.dir.join("Bookmarks"))
        };
        res.unwrap_or_else(|_| {
            warnings.push("Закладки недоступны или пусты.");
            vec![]
        })
    } else {
        vec![]
    };
    let history = if v["history"] == true {
        {
            let sql = if p.firefox {
                "SELECT url,title FROM moz_places WHERE last_visit_date IS NOT NULL AND hidden=0 ORDER BY last_visit_date DESC LIMIT 300"
            } else {
                "SELECT url,title FROM urls WHERE hidden=0 ORDER BY last_visit_time DESC LIMIT 300"
            };
            read_sql(&p.history_path(), sql).unwrap_or_else(|_| {
                warnings.push(
                    "Не удалось прочитать историю. Закройте исходный браузер и повторите перенос.",
                );
                vec![]
            })
        }
    } else {
        vec![]
    };
    ensure!(
        v["history"] == true || v["marks"] == true,
        "Выберите типы данных"
    );
    Ok(
        json!({"event":"transferred","keepMarks":v["keepMarks"]==true,"marks":marks,"history":history,"links":v["links"]==true,"warnings":warnings}),
    )
}
#[test]
fn filters_urls_and_reads_only() -> Result<()> {
    let d = tempfile::tempdir()?;
    let path = d.path().join("History");
    Connection::open(&path)?.execute_batch("CREATE TABLE urls(url,title); INSERT INTO urls VALUES ('https://example.org','Site'),('chrome://flags','x'),('javascript:alert(1)','x')")?;
    assert_eq!(read_sql(&path, "SELECT url,title FROM urls")?.len(), 1);
    assert!(read_sql(&path, "DELETE FROM urls RETURNING url,title").is_err());
    Ok(())
}

#[test]
fn firefox_bookmarks_and_selected_fields() -> Result<()> {
    let d = tempfile::tempdir()?;
    let p = Profile {
        browser: "Firefox",
        dir: d.path().to_owned(),
        firefox: true,
    };
    Connection::open(p.history_path())?.execute_batch("
 CREATE TABLE moz_places(id,url,title,hidden,last_visit_date);
 INSERT INTO moz_places VALUES(1,'https://example.org','Site',0,2),(2,'https://example.net','Second',1,5);
 CREATE TABLE moz_bookmarks(fk,title,type,dateAdded);
 INSERT INTO moz_bookmarks VALUES(1,'Bookmark',1,3);
 ")?;
    let data = read_profile(
        &p,
        &json!({"marks":true,"history":true,"links":true,"keepMarks":false}),
    )?;
    assert_eq!(data["marks"][0]["name"], "Bookmark");
    assert_eq!(data["history"].as_array().unwrap().len(), 1);
    assert_eq!(data["history"][0]["name"], "Site");
    assert_eq!(data["keepMarks"], false);
    let only_marks = read_profile(&p, &json!({"marks":true,"keepMarks":true}))?;
    assert_eq!(only_marks["history"], json!([]));
    assert_eq!(only_marks["keepMarks"], true);
    Ok(())
}
