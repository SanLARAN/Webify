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
