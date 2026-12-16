use super::VERSION;
use anyhow::{Context, Result, bail, ensure};
use std::{
    fs,
    os::windows::process::CommandExt,
    path::{Path, PathBuf},
    process::Command,
};
use winreg::{
    RegKey,
    enums::{HKEY_CURRENT_USER, KEY_READ},
};

const KEY: &str = r"Software\SanLARAN\Webify";
const PAYLOAD: &[u8] = include_bytes!("../../target/setup/Webify.msi");
const REQUIRED: [&str; 3] = ["Webify.exe", "WebView2Loader.dll", "xray.exe"];

fn registered() -> Option<(PathBuf, String)> {
    let key = RegKey::predef(HKEY_CURRENT_USER)
        .open_subkey_with_flags(KEY, KEY_READ)
        .ok()?;
    let path = PathBuf::from(key.get_value::<String, _>("Path").ok()?);
    path.is_absolute()
        .then_some((path, key.get_value("Version").ok()?))
}
pub fn destination() -> Result<PathBuf> {
    if let Some((path, _)) = registered() {
        return Ok(path);
    }
    Ok(dirs::data_local_dir()
        .context("Папка пользователя недоступна")?
        .join("Programs")
        .join("Webify"))
}
pub fn choose(parent: PathBuf) -> PathBuf {
    if parent
        .file_name()
        .and_then(|n| n.to_str())
        .is_some_and(|s| s.eq_ignore_ascii_case("Webify"))
    {
        parent
    } else {
        parent.join("Webify")
    }
}
fn complete(path: &Path) -> bool {
    REQUIRED.iter().all(|name| path.join(name).is_file())
}
pub fn installed(path: &Path) -> bool {
    registered().is_some_and(|(p, v)| p == path && v == VERSION) && complete(path)
}

fn validate(path: &Path, managed: bool) -> Result<()> {
    ensure!(
        path.is_absolute() && path.parent().is_some(),
        "Выберите папку на локальном диске."
    );
    let name = path.to_str().context("Выберите другую папку.")?;
    ensure!(
        !name.starts_with(r"\\")
            && !name.contains(['"', '\r', '\n'])
            && name.encode_utf16().count() < 216,
        "Выберите локальный путь короче 216 символов."
    );
    if !managed && path.exists() {
        ensure!(
            path.is_dir() && fs::read_dir(path)?.next().is_none(),
            "Папка занята. Выберите пустую папку для установки Webify."
        );
    }
    Ok(())
}
pub fn install(path: &Path, desktop: bool, menu: bool) -> Result<()> {
    let existing = registered();
    if let Some((folder, _)) = &existing {
        ensure!(
            path == folder,
            "Webify уже установлен в другой папке. Сначала удалите прежнюю установку через параметры Windows."
        );
    }
    validate(path, existing.is_some())?;
    if installed(path) {
        return Ok(());
    }
    let repair = existing.is_some_and(|(_, v)| v == VERSION);
    apply(path, desktop, menu, PAYLOAD, repair)?;
    ensure!(
        installed(path),
        "Не удалось проверить файлы браузера. Повторите установку."
    );
    Ok(())
}
fn apply(path: &Path, desktop: bool, menu: bool, payload: &[u8], repair: bool) -> Result<()> {
    validate(path, true)?;
    let work = tempfile::tempdir()?;
    let file = work.path().join("Webify.msi");
    fs::write(&file, payload)?;
    let system = std::env::var_os("SystemRoot").context("Не найдена папка Windows")?;
    let mut setup = Command::new(Path::new(&system).join("System32/msiexec.exe"));
    setup
        .creation_flags(0x08000000)
        .arg("/i")
        .arg(file)
        .args([
            "/qn",
            "/norestart",
            "REBOOT=ReallySuppress",
            "MSIRESTARTMANAGERCONTROL=Disable",
        ])
        // msiexec requires quotes around the value only. The folder picker
        // supplies a local validated path and never accepts quotes.
        .raw_arg(format!(
            r#"INSTALLFOLDER="{}""#,
            path.display().to_string().trim_end_matches('\\')
        ));
    if !desktop {
        setup.arg("NODESKTOP=1");
    }
    if !menu {
        setup.arg("NOMENU=1");
    }
    if repair {
        setup.args(["REINSTALL=ALL", "REINSTALLMODE=amus"]);
    }
    let status = setup
        .status()
        .context("Не удалось запустить установщик Windows.")?;
    match status.code() {
        Some(0) => Ok(()),
        Some(1618) => bail!("Дождитесь завершения другой установки Windows и повторите попытку."),
        Some(1638) => bail!("На компьютере уже есть другая версия Webify."),
        Some(3010) => bail!("Перезагрузите Windows для завершения установки."),
        Some(code) => bail!(
            "Код Windows {code}. Закройте Webify, проверьте свободное место и права на папку."
        ),
        _ => bail!("Установка прервана."),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    #[ignore = "requires the isolated payload from installer/payload.ps1 -TestPackage"]
    fn native_install_in_custom_folder() -> Result<()> {
        let user = RegKey::predef(HKEY_CURRENT_USER);
        let key = r"Software\SanLARAN\WebifySetupTest";
        ensure!(
            user.open_subkey(key).is_err(),
            "Test product already present"
        );
        let archive = fs::read("../target/setup/WebifySetupTest.msi")?;
        let temp = tempfile::tempdir()?;
        let path = temp.path().join("Тест Webify");
        let result = apply(&path, false, false, &archive, false);
        let complete_install = complete(&path);
        let key_state = user.open_subkey(key);
        let no_links = key_state.as_ref().is_ok_and(|k| {
            k.get_value::<u32, _>("Desktop").is_err() && k.get_value::<u32, _>("Menu").is_err()
        });
        if key_state.is_ok() {
            let code = fs::read_to_string("../target/setup/WebifySetupTest.code")?;
            ensure!(
                code.trim().len() == 38 && code.starts_with('{'),
                "Invalid test identifier"
            );
            let status = Command::new(
                Path::new(&std::env::var_os("SystemRoot").unwrap()).join("System32/msiexec.exe"),
            )
            .args(["/x", code.trim(), "/qn", "/norestart"])
            .status()?;
            ensure!(status.success(), "Could not remove test installation");
        }
        result?;
        assert!(no_links);
        assert!(complete_install && !path.join("Webify.exe").exists());
        Ok(())
    }
    #[test]
    fn separate_folder() {
        let dir = tempfile::tempdir().unwrap();
        let target = choose(dir.path().to_owned());
        assert_eq!(target, choose(target.clone()));
        assert!(validate(&target, false).is_ok());
        fs::create_dir(&target).unwrap();
        fs::write(target.join("readme.txt"), "keep").unwrap();
        assert!(validate(&target, false).is_err());
        assert!(validate(Path::new(r"\\server\webify"), false).is_err());
        assert!(validate(Path::new(r"C:\"), false).is_err());
    }
}
