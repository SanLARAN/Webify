use anyhow::{Context, Result, ensure};
use reqwest::blocking::Client;
use semver::Version;
use serde_json::{Value, json};
use std::{
    fs,
    io::{Read, Write},
    path::Path,
    time::Duration,
};
const API: &str = "https://api.github.com/repos/SanLARAN/Webify/releases/latest";
const CURRENT: &str = env!("CARGO_PKG_VERSION");
fn client() -> Result<Client> {
    Ok(Client::builder()
        .user_agent(concat!("Webify/", env!("CARGO_PKG_VERSION")))
        .https_only(true)
        .connect_timeout(Duration::from_secs(8))
        .timeout(Duration::from_secs(90))
        .build()?)
}
fn fetch(c: &Client, url: &str, max: u64) -> Result<Vec<u8>> {
    let mut b = Vec::new();
    c.get(url)
        .send()?
        .error_for_status()?
        .take(max + 1)
        .read_to_end(&mut b)?;
    ensure!(b.len() as u64 <= max, "Лимит размера обновления");
    Ok(b)
}
fn newer(s: &str) -> Result<bool> {
    let v = Version::parse(s)?;
    ensure!(
        v.pre.is_empty() && v.build.is_empty(),
        "Требуется стабильная версия"
    );
    Ok(v > Version::parse(CURRENT)?)
}
pub fn check() -> Result<Value> {
    let c = client()?;
    let data: Value = serde_json::from_slice(&fetch(&c, API, 512_000)?)?;
    let version = data["tag_name"]
        .as_str()
        .and_then(|s| s.strip_prefix('v'))
        .context("Неизвестный тег")?;
    let available = newer(version)?;
    if available {
        for n in ["Webify.exe", "Webify.exe.sig"] {
            ensure!(
                data["assets"]
                    .as_array()
                    .is_some_and(|a| a.iter().any(|e| e["name"] == n)),
                "Неполный выпуск"
            )
        }
    }
    Ok(
        json!({"event":"version","available":available,"version":version,"notes":data["body"].as_str().unwrap_or("").chars().take(1800).collect::<String>()}),
    )
}
fn verify(v: &str, exe: &[u8], sig: &[u8]) -> Result<()> {
    ensure!(exe.starts_with(b"MZ"), "Некорректный файл");
    let mut msg = format!("Webify {v}\n").into_bytes();
    msg.extend_from_slice(exe);
    ring::signature::UnparsedPublicKey::new(
        &ring::signature::ED25519,
        include_bytes!("release.pub"),
    )
    .verify(&msg, sig)
    .map_err(|_| anyhow::anyhow!("Подпись Webify не прошла проверку"))
}
pub fn download(v: &str) -> Result<Vec<u8>> {
    ensure!(newer(v)?, "Установлена актуальная версия");
    verified_release(v)
}
fn verified_release(v: &str) -> Result<Vec<u8>> {
    let c = client()?;
    let base = format!("https://github.com/SanLARAN/Webify/releases/download/v{v}/Webify.exe");
    let sig = fetch(&c, &format!("{base}.sig"), 64)?;
    let exe = fetch(&c, &base, 64 * 1024 * 1024)?;
    verify(v, &exe, &sig)?;
    Ok(exe)
}
pub fn install(path: &Path, exe: &[u8]) -> Result<()> {
    let parent = path.parent().context("Нет папки приложения")?;
    let mut tmp = tempfile::NamedTempFile::new_in(parent)?;
    tmp.write_all(exe)?;
    tmp.as_file().sync_all()?;
    let previous = path.with_extension(format!("{}.{}.backup", CURRENT, uuid::Uuid::new_v4()));
    fs::rename(path, &previous)?;
    if let Err(e) = tmp.persist_noclobber(path) {
        fs::rename(&previous, path)?;
        return Err(e.error.into());
    }
    Ok(())
}
#[cfg(all(test, feature = "release-test"))]
#[test]
fn public_release_signature() -> Result<()> {
    let release = check()?;
    let tag = release["version"].as_str().context("Нет версии")?;
    let downloaded = verified_release(tag)?;
    ensure!(downloaded.len() > 1024, "Пустой выпуск");
    println!("Verified public release {tag}, {} bytes", downloaded.len());
    Ok(())
}
#[test]
fn rejects_bad_releases() {
    assert!(!newer("0.8.0").unwrap());
    assert!(newer("5.1.1").unwrap());
    assert!(newer("5.1.0-alpha").is_err());
    assert!(verify("5.1.1", b"MZwrong", &[0; 64]).is_err());
}
#[test]
fn keeps_backup() -> Result<()> {
    let d = tempfile::tempdir()?;
    let p = d.path().join("test.exe");
    fs::write(&p, "before")?;
    install(&p, b"after")?;
    assert_eq!(fs::read(p)?, b"after");
    assert_eq!(fs::read_dir(d.path())?.count(), 2);
    Ok(())
}
