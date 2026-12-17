use crate::{bookmarks, profile};
use anyhow::{Result, ensure};
use serde_json::{Value, json};
use std::path::Path;

fn snapshot(rows: &Value) -> Result<Value> {
    let tabs = rows
        .as_array()
        .ok_or_else(|| anyhow::anyhow!("Нет списка вкладок"))?;
    let mut list = Vec::new();
    for row in tabs {
        if row["private"] != false || row["direct"] == true {
            continue;
        }
        let Some(url) = row["url"].as_str().filter(|s| bookmarks::web(s)) else {
            continue;
        };
        let group = row["folder"].as_u64().map(|id| {
            let name = row["name"]
                .as_str()
                .unwrap_or("Папка")
                .chars()
                .take(36)
                .collect::<String>();
            let mut group = json!({"id": id, "name": name, "folded": row["folded"] == true});
            if let Some(key) = row["badge"]
                .as_str()
                .filter(|s| s.len() <= 16 && s.bytes().all(|c| c.is_ascii_lowercase()))
            {
                group["badge"] = json!(key);
            }
            if let Some(color) = row["color"].as_str().filter(|s| {
                s.len() == 7 && s.starts_with('#') && s[1..].bytes().all(|c| c.is_ascii_hexdigit())
            }) {
                group["color"] = json!(color);
            }
            group
        });
        let mut saved = json!({"url":url,"active":row["active"]==true,"group":group});
        if let Some(tab) = row["tab"].as_u64() {
            saved["tab"] = json!(tab);
            saved["collapsed"] = json!(row["collapsed"] == true);
            if let Some(parent) = row["parent"].as_u64() {
                saved["parent"] = json!(parent);
            }
        }
        list.push(saved);
    }
    Ok(Value::Array(list))
}

pub fn save(root: &Path, rows: &Value) -> Result<()> {
    let path = root.join("tabs.dat");
    let list = snapshot(rows)?;
    if list.as_array().is_some_and(Vec::is_empty) {
        if path.exists() {
            std::fs::remove_file(path)?;
        }
        return Ok(());
    }
    let bytes = serde_json::to_vec(&list)?;
    ensure!(bytes.len() < 8_000_000, "Слишком большой список вкладок");
    let mut tmp = tempfile::NamedTempFile::new_in(root)?;
    std::io::Write::write_all(&mut tmp, &profile::protect(bytes, true)?)?;
    tmp.persist(path)?;
    Ok(())
}

pub fn load(root: &Path) -> Result<Value> {
    let path = root.join("tabs.dat");
    if !path.exists() {
        return Ok(json!([]));
    }
    ensure!(
        path.metadata()?.len() < 9_000_000,
        "Неверный формат вкладок"
    );
    Ok(serde_json::from_slice(&profile::protect(
        std::fs::read(path)?,
        false,
    )?)?)
}

#[test]
fn restores_public_tabs_only() -> Result<()> {
    let dir = tempfile::tempdir()?;
    let root = dir.path();
    save(
        root,
        &json!([
            {"url":"https://example.org/a","private":false,"active":true,"folder":2,"name":"Справка","title":"unused"},
            {"url":"https://example.org/private","private":true},
            {"url":"https://example.org/unknown"},
            {"url":"file:///hidden","private":false},
            {"url":"https://example.org/direct","private":false,"direct":true}
        ]),
    )?;
    assert_eq!(
        load(root)?,
        json!([{"url":"https://example.org/a","active":true,"group":{"id":2,"name":"Справка","folded":false}}])
    );
    save(
        root,
        &json!([
            {"tab":4,"url":"https://example.org/a","collapsed":true,"private":false},
            {"tab":5,"parent":4,"url":"https://example.org/b","private":false}
        ]),
    )?;
    let saved = load(root)?;
    assert_eq!(saved[0]["collapsed"], true);
    assert_eq!(saved[1]["parent"], saved[0]["tab"]);
    let rows = json!([{"url":"https://example.net","private":false,"folder":8,"badge":"cat","color":"#ff9b32"}]);
    save(root, &rows)?;
    let restored = load(root)?;
    assert_eq!(restored[0]["group"]["badge"], "cat");
    assert_eq!(restored[0]["group"]["color"], "#ff9b32");
    save(root, &json!([]))?;
    assert!(!root.join("tabs.dat").exists());
    Ok(())
}
