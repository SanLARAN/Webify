//! Optional local chat. Downloads are opt-in and verified before becoming visible to Webify.
use anyhow::{Context, Result, bail, ensure};
use reqwest::blocking::Client;
use serde_json::{Value, json};
use sha2::{Digest, Sha256};
use std::{
    fs::{self, File},
    io::{Read, Write},
    path::Path,
    sync::atomic::{AtomicBool, Ordering},
    time::{Duration, Instant},
};

const ENGINE: &str = "llama-b13368";
const SERVER: &str = "llama-b13368/llama-server.exe";
const ENGINE_HASH: &str = "489ac235aecb3e3778bc2d42dec27d9eb06079cffbd9471a3d20dc97dd68fae2";
struct Asset {
    label: &'static str,
    file: &'static str,
    bytes: u64,
    digest: &'static str,
    url: &'static str,
}
const RUNTIME: Asset = Asset {
    label: "Движок Yste",
    file: "llama-b13368-bin-win-vulkan-x64.zip",
    bytes: 30696248,
    digest: "77549767d85ad0fa04d8c5823394baad7b24ee032e2f444b065c65d51e125a07",
    url: "https://github.com/ggml-org/llama.cpp/releases/download/b13368/llama-b13368-bin-win-vulkan-x64.zip",
};
const MODES: [Asset; 2] = [
    Asset {
        label: "Flash",
        file: "Qwen3-0.6B-Q8_0.gguf",
        bytes: 639446688,
        digest: "9465e63a22add5354d9bb4b99e90117043c7124007664907259bd16d043bb031",
        url: "https://huggingface.co/Qwen/Qwen3-0.6B-GGUF/resolve/23749fefcc72300e3a2ad315e1317431b06b590a/Qwen3-0.6B-Q8_0.gguf?download=true",
    },
    Asset {
        label: "Normal",
        file: "Qwen3-1.7B-Q8_0.gguf",
        bytes: 1834426016,
        digest: "061b54daade076b5d3362dac252678d17da8c68f07560be70818cace6590cb1a",
        url: "https://huggingface.co/Qwen/Qwen3-1.7B-GGUF/resolve/90862c4b9d2787eaed51d12237eafdfe7c5f6077/Qwen3-1.7B-Q8_0.gguf?download=true",
    },
];
pub fn ready(root: &Path) -> bool {
    root.join(SERVER).is_file()
        && MODES.iter().all(|asset| {
            root.join(asset.file)
                .metadata()
                .is_ok_and(|m| m.len() == asset.bytes)
        })
}
fn verify(file: &Path, digest: &str) -> Result<()> {
    let mut hash = Sha256::new();
    std::io::copy(&mut File::open(file)?, &mut hash)?;
    ensure!(
        format!("{:x}", hash.finalize()) == digest,
        "Контрольная сумма файла не совпала. Уже установленные файлы сохранены."
    );
    Ok(())
}
fn extract(file: &Path, root: &Path) -> Result<()> {
    let stage = tempfile::tempdir_in(root)?;
    let mut archive = zip::ZipArchive::new(File::open(file)?)?;
    archive.extract(stage.path())?;
    verify(&stage.path().join("llama-server.exe"), ENGINE_HASH)?;
    fs::rename(stage.path(), root.join(ENGINE))?;
    Ok(())
}
fn copy_checked(
    mut input: impl Read,
    mut output: impl Write,
    asset: &Asset,
    cancel: &AtomicBool,
    mut advance: impl FnMut(u64),
) -> Result<()> {
    let mut digest = Sha256::new();
    let mut buffer = vec![0; 128 * 1024];
    let mut received = 0u64;
    let mut previous = Instant::now();
    loop {
        if cancel.load(Ordering::Acquire) {
            bail!("Загрузка остановлена.")
        }
        let n = input
            .read(&mut buffer)
            .context("Загрузка прервалась. Проверьте подключение и повторите попытку.")?;
        if n == 0 {
            break;
        }
        received += n as u64;
        ensure!(received <= asset.bytes, "Неверный размер файла.");
        output
            .write_all(&buffer[..n])
            .context("Не удалось записать файл. Проверьте свободное место.")?;
        digest.update(&buffer[..n]);
        if previous.elapsed() > Duration::from_millis(150) || received == asset.bytes {
            advance(received);
            previous = Instant::now();
        }
    }
    ensure!(
        received == asset.bytes && format!("{:x}", digest.finalize()) == asset.digest,
        "Проверка загрузки не пройдена. Повторите попытку."
    );
    Ok(())
}
pub fn install(root: &Path, cancel: &AtomicBool, notify: &dyn Fn(Value)) -> Result<()> {
    fs::create_dir_all(root)?;
    let client = Client::builder()
        .user_agent("Webify-Setup")
        .https_only(true)
        .connect_timeout(Duration::from_secs(20))
        .timeout(Duration::from_secs(3600))
        .build()?;
    let total = RUNTIME.bytes + MODES.iter().map(|a| a.bytes).sum::<u64>();
    let mut completed = 0;
    for asset in [&RUNTIME, &MODES[0], &MODES[1]] {
        if cancel.load(Ordering::Acquire) {
            bail!("Чат пропущен.")
        }
        let engine = asset.file == RUNTIME.file;
        let path = root.join(asset.file);
        let report = |n: u64| {
            notify(json!({"event":"progress","chat":true,"title":asset.label,
            "text":format!("{} из {} МБ · локальный чат", (completed+n)/1_000_000,total/1_000_000),
            "percent":(completed+n)*100/total}));
        };
        report(0);
        if engine && root.join(ENGINE).exists() {
            verify(&root.join(SERVER), ENGINE_HASH)?;
        } else if path.exists() {
            verify(&path, asset.digest)?;
            if engine {
                extract(&path, root)?;
            }
        } else {
            let response = client
                .get(asset.url)
                .send()
                .and_then(|r| r.error_for_status())
                .context("Не удалось скачать файлы Yste. Проверьте подключение к интернету.")?;
            let mut tmp = tempfile::NamedTempFile::new_in(root)?;
            copy_checked(response, tmp.as_file_mut(), asset, cancel, report)?;
            tmp.as_file_mut().sync_all()?;
            if cancel.load(Ordering::Acquire) {
                bail!("Чат пропущен.")
            }
            if engine {
                extract(tmp.path(), root)?;
            } else {
                tmp.persist_noclobber(path)?;
            }
        }
        completed += asset.bytes;
    }
    ensure!(ready(root), "Не найдены файлы Yste.");
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn verify_stream_and_cancel() {
        let a = Asset {
            file: "test",
            label: "test",
            url: "",
            bytes: 3,
            digest: "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
        };
        let cancel = AtomicBool::new(false);
        for (input, ok) in [("abc", true), ("zzz", false), ("abcd", false), ("", false)] {
            assert_eq!(
                copy_checked(input.as_bytes(), Vec::new(), &a, &cancel, |_| {}).is_ok(),
                ok
            );
        }
        cancel.store(true, Ordering::Release);
        assert!(copy_checked("abc".as_bytes(), Vec::new(), &a, &cancel, |_| {}).is_err());
    }
    #[test]
    #[ignore = "requires local Yste files and a cached runtime archive"]
    fn verify_installed_assets() -> Result<()> {
        let dir = tempfile::tempdir()?;
        let file = Path::new("../target/llama-vulkan.zip");
        verify(file, RUNTIME.digest)?;
        extract(file, dir.path())?;
        let root = dirs::data_local_dir().unwrap().join("Webify/Yste");
        assert!(ready(&root));
        for mode in &MODES {
            verify(&root.join(mode.file), mode.digest)?
        }
        Ok(())
    }
}
