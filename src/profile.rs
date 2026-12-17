//! Persistent local Logify identity, deliberately separate from Store authority.
use anyhow::{Context, Result, ensure};
use serde_json::{Value, json};
use std::{fs, io::Write, path::Path};
use windows::{
    Win32::{
        Foundation::{HLOCAL, LocalFree},
        Security::Cryptography::{
            CRYPT_INTEGER_BLOB, CRYPTPROTECT_UI_FORBIDDEN, CryptProtectData, CryptUnprotectData,
        },
    },
    core::w,
};
const FILE: &str = "logify.dpapi";

pub(crate) fn protect(mut bytes: Vec<u8>, encode: bool) -> Result<Vec<u8>> {
    let input = CRYPT_INTEGER_BLOB {
        cbData: bytes.len().try_into()?,
        pbData: bytes.as_mut_ptr(),
    };
    let mut out = CRYPT_INTEGER_BLOB::default();
    // DPAPI allocates the result with LocalAlloc. Both input and output are valid for this call.
    unsafe {
        if encode {
            CryptProtectData(
                &input,
                w!("Webify"),
                None,
                None,
                None,
                CRYPTPROTECT_UI_FORBIDDEN,
                &mut out,
            )?;
        } else {
            CryptUnprotectData(
                &input,
                None,
                None,
                None,
                None,
                CRYPTPROTECT_UI_FORBIDDEN,
                &mut out,
            )?;
        }
        let result = std::slice::from_raw_parts(out.pbData, out.cbData as usize).to_vec();
        let _ = LocalFree(Some(HLOCAL(out.pbData.cast())));
        Ok(result)
    }
}
fn identity(v: &Value) -> Result<Value> {
    let uid = uuid::Uuid::parse_str(v["id"].as_str().context("Нет ID Logify")?)?;
    let name = v["name"].as_str().context("Нет имени Logify")?;
    ensure!(name.len() <= 512, "Проверьте имя Logify");
    Ok(json!({"id":uid.to_string(),"name":name,"linked":true}))
}
pub fn save(root: &Path, user: &Value) -> Result<Value> {
    let account = identity(user)?;
    let encrypted = protect(serde_json::to_vec(&account)?, true)?;
    let mut tmp = tempfile::NamedTempFile::new_in(root)?;
    tmp.write_all(&encrypted)?;
    tmp.as_file().sync_all()?;
    tmp.persist(root.join(FILE))?;
    Ok(account)
}
pub fn load(root: &Path) -> Result<Option<Value>> {
    let path = root.join(FILE);
    if !path.try_exists()? {
        return Ok(None);
    }
    ensure!(path.metadata()?.len() < 16384, "Повреждён профиль Logify");
    let data = protect(fs::read(path)?, false)?;
    Ok(Some(identity(&serde_json::from_slice(&data)?)?))
}
pub fn clear(root: &Path) -> Result<()> {
    match fs::remove_file(root.join(FILE)) {
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(()),
        result => Ok(result?),
    }
}
#[test]
fn persists_only_identity_until_logout() -> Result<()> {
    let d = tempfile::tempdir()?;
    let root = d.path();
    assert!(load(root)?.is_none());
    let id = uuid::Uuid::new_v4().to_string();
    let v = json!({"id":id,"name":"TestUser","extra":"unwanted"});
    save(root, &v)?;
    assert!(
        !fs::read(root.join(FILE))?
            .windows(8)
            .any(|s| s == b"TestUser")
    );
    assert_eq!(
        load(root)?,
        Some(json!({"id":id,"name":"TestUser","linked":true}))
    );
    clear(root)?;
    clear(root)?;
    assert!(load(root)?.is_none());
    Ok(())
}
#[test]
fn corrupt_record_is_not_a_login() {
    let d = tempfile::tempdir().unwrap();
    fs::write(d.path().join(FILE), b"invalid").unwrap();
    assert!(load(d.path()).is_err())
}

#[test]
fn restart_and_logout_in_another_process() -> Result<()> {
    const KEY: &str = "WEBIFY_TEST_PROFILE_ROOT";
    if let Some(path) = std::env::var_os(KEY) {
        let dir = Path::new(&path);
        ensure!(
            dir.starts_with(std::env::temp_dir()) && dir.join("fixture").exists(),
            "Invalid fixture"
        );
        let u = load(dir)?.context("Profile missing after restart")?;
        assert_eq!(u["name"], "Профиль для теста");
        clear(dir)?;
        return Ok(());
    }
    let dir = tempfile::tempdir()?;
    fs::write(dir.path().join("fixture"), b"test")?;
    save(
        dir.path(),
        &json!({"id":uuid::Uuid::new_v4().to_string(),"name":"Профиль для теста"}),
    )?;
    let status = std::process::Command::new(std::env::current_exe()?)
        .args(["--exact", "profile::restart_and_logout_in_another_process"])
        .env(KEY, dir.path())
        .status()?;
    assert!(status.success());
    assert!(load(dir.path())?.is_none());
    Ok(())
}

pub fn save_photo(root: &Path, owner: &str, data: &str) -> Result<()> {
    use base64::{Engine, engine::general_purpose::STANDARD};
    let id = uuid::Uuid::parse_str(owner)?;
    let dir = root.join("LogifyPhotos");
    let path = dir.join(format!("{id}.jpg"));
    if data.is_empty() {
        if path.try_exists()? {
            fs::remove_file(path)?;
        }
        return Ok(());
    }
    ensure!(data.len() < 350_000, "Фото слишком большое");
    let bytes = STANDARD.decode(
        data.strip_prefix("data:image/jpeg;base64,")
            .context("JPEG")?,
    )?;
    ensure!(
        bytes.starts_with(&[255, 216, 255]) && bytes.ends_with(&[255, 217]),
        "JPEG"
    );
    fs::create_dir_all(&dir)?;
    let mut tmp = tempfile::NamedTempFile::new_in(&dir)?;
    tmp.write_all(&bytes)?;
    tmp.persist(path)?;
    Ok(())
}

#[test]
fn photo_is_scoped_to_account() -> Result<()> {
    let dir = tempfile::tempdir()?;
    let id = uuid::Uuid::new_v4().to_string();
    let path = dir.path().join("LogifyPhotos").join(format!("{id}.jpg"));
    save_photo(dir.path(), &id, "data:image/jpeg;base64,/9j/2Q==")?;
    assert!(path.exists());
    assert!(save_photo(dir.path(), "../other", "").is_err());
    save_photo(dir.path(), &id, "")?;
    assert!(!path.exists());
    Ok(())
}

pub fn appearance(owner: &str) -> Option<Value> {
    let uid = uuid::Uuid::parse_str(owner).ok()?;
    let file = dirs::data_local_dir()?
        .join("Logify")
        .join(format!("{uid}.json"));
    let meta = fs::symlink_metadata(&file).ok()?;
    if !meta.is_file() || meta.len() > 12 * 1024 * 1024 {
        return None;
    }
    let data: Value = serde_json::from_slice(&fs::read(file).ok()?).ok()?;
    let name = data["name"]
        .as_str()
        .unwrap_or("")
        .chars()
        .take(40)
        .collect::<String>();
    let photo = data["photo"].as_str().unwrap_or("");
    Some(json!({"name":name,"photo":photo,"revision":data["revision"]}))
}
