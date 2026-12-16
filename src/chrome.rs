//! Google Web Store CRX3 downloads. Only trust the native store view's current URL.
//! Format and publisher key: chromium/src/components/crx_file/{crx3.proto,crx_verifier.cc}.
use crate::extensions::{self, Package};
use anyhow::{Context, Result, bail, ensure};
use base64::{Engine, engine::general_purpose::STANDARD};
use reqwest::{Proxy, blocking::Client, redirect::Policy};
use ring::signature;
use serde_json::json;
use sha2::{Digest, Sha256};
use std::{io::Read, path::Path, time::Duration};
use url::Url;

const PUBLISHER: &str = "61f7f2a6bfcf74cd0bc1fe2497cc9b04254c658f79f2145392867ea8366367cf";
pub fn listing(url: &str) -> Option<String> {
    let u = Url::parse(url).ok()?;
    if u.scheme() != "https"
        || u.host_str() != Some("chromewebstore.google.com")
        || u.port().is_some()
        || !u.username().is_empty()
        || u.password().is_some()
    {
        return None;
    }
    let path = u.path().trim_end_matches('/').strip_prefix("/detail/")?;
    let id = path.rsplit('/').next()?;
    (path.matches('/').count() <= 1
        && id.len() == 32
        && id.bytes().all(|b| (b'a'..=b'p').contains(&b)))
    .then(|| id.to_owned())
}

// The CRX3 protobuf only uses length-delimited fields. Bound sizes and proof counts.
fn varint(bytes: &mut &[u8]) -> Result<usize> {
    let mut result = 0;
    for shift in (0..32).step_by(7) {
        let (&b, rest) = bytes.split_first().context("CRX3 varint")?;
        *bytes = rest;
        result |= usize::from(b & 127) << shift;
        if b < 128 {
            return Ok(result);
        }
    }
    bail!("CRX3 varint")
}
fn fields(mut bytes: &[u8]) -> Result<Vec<(usize, &[u8])>> {
    let mut parts = vec![];
    while !bytes.is_empty() {
        let tag = varint(&mut bytes)?;
        ensure!(tag & 7 == 2 && parts.len() < 32, "CRX3 fields");
        let length = varint(&mut bytes)?;
        let (value, rest) = bytes.split_at_checked(length).context("CRX3 length")?;
        parts.push((tag >> 3, value));
        bytes = rest;
    }
    Ok(parts)
}
fn one<'a>(parts: &[(usize, &'a [u8])], field: usize) -> Result<&'a [u8]> {
    let mut values = parts.iter().filter(|(k, _)| *k == field);
    let value = values.next().context("CRX3 field")?.1;
    ensure!(values.next().is_none(), "CRX3 duplicate");
    Ok(value)
}
fn verify<'a>(bytes: &'a [u8], id: &str) -> Result<(&'a [u8], String)> {
    ensure!(
        bytes.len() >= 12 && &bytes[..8] == b"Cr24\x03\0\0\0",
        "Ожидается CRX3"
    );
    let len = u32::from_le_bytes(bytes[8..12].try_into()?) as usize;
    ensure!(len < 2_000_000, "CRX3 header");
    let (header, zip) = bytes[12..].split_at_checked(len).context("CRX3 header")?;
    ensure!(zip.starts_with(b"PK\x03\x04"), "CRX3 ZIP");
    let header = fields(header)?;
    let signed = one(&header, 10000)?;
    let raw_id = one(&fields(signed)?, 1)?;
    let expected: String = raw_id
        .iter()
        .flat_map(|b| [char::from(b'a' + (b >> 4)), char::from(b'a' + (b & 15))])
        .collect();
    ensure!(raw_id.len() == 16 && expected == id, "Другой ID расширения");
    let message = [
        b"CRX3 SignedData\0".as_slice(),
        &(signed.len() as u32).to_le_bytes(),
        signed,
        zip,
    ]
    .concat();
    let mut author = None;
    let mut publisher = false;
    for (kind, proof) in header {
        if !matches!(kind, 2 | 3) {
            continue;
        }
        let pair = fields(proof)?;
        let key = one(&pair, 1)?;
        let sig = one(&pair, 2)?;
        // Fixed DER SubjectPublicKeyInfo prefixes for RSA-2048/3072/4096 and P-256.
        let result = if kind == 2 {
            ensure!(
                key.len() >= 294
                    && key.len() <= 550
                    && key[0..2] == [48, 130]
                    && key[4..21]
                        == *b"\x30\x0d\x06\x09\x2a\x86\x48\x86\xf7\x0d\x01\x01\x01\x05\x00\x03\x82"
                    && key[23] == 0
                    && usize::from(u16::from_be_bytes([key[2], key[3]])) + 4 == key.len()
                    && usize::from(u16::from_be_bytes([key[21], key[22]])) + 23 == key.len(),
                "CRX3 RSA"
            );
            signature::UnparsedPublicKey::new(&signature::RSA_PKCS1_2048_8192_SHA256, &key[24..])
                .verify(&message, sig)
        } else {
            ensure!(key.len()==91 && key.starts_with(b"\x30\x59\x30\x13\x06\x07\x2a\x86\x48\xce\x3d\x02\x01\x06\x08\x2a\x86\x48\xce\x3d\x03\x01\x07\x03\x42\x00"),"CRX3 ECDSA");
            signature::UnparsedPublicKey::new(&signature::ECDSA_P256_SHA256_ASN1, &key[26..])
                .verify(&message, sig)
        };
        ensure!(result.is_ok(), "Подпись CRX3 недействительна");
        let hash = Sha256::digest(key);
        if format!("{hash:x}") == PUBLISHER {
            publisher = true
        } else if &hash[..16] == raw_id {
            author = Some(STANDARD.encode(key))
        }
    }
    ensure!(publisher, "Нет подписи Chrome Web Store");
    Ok((zip, author.context("Нет подписи разработчика")?))
}

fn allowed(u: &Url) -> bool {
    u.scheme() == "https"
        && u.username().is_empty()
        && u.password().is_none()
        && u.port().is_none()
        && matches!(
            u.host_str(),
            Some(
                "clients2.google.com"
                    | "clients2.googleusercontent.com"
                    | "chromewebstore.google.com"
                    | "redirector.gvt1.com"
                    | "edgedl.me.gvt1.com"
                    | "dl.google.com"
                    | "storage.googleapis.com"
            )
        )
}
fn fetch(id: &str, port: Option<u16>) -> Result<Vec<u8>> {
    let mut url = Url::parse("https://clients2.google.com/service/update2/crx")?;
    url.query_pairs_mut()
        .append_pair("response", "redirect")
        .append_pair("prodversion", "148.0.0.0")
        .append_pair("acceptformat", "crx3")
        .append_pair("x", &format!("id={id}&uc"));
    let mut client = Client::builder()
        .no_proxy()
        .https_only(true)
        .timeout(Duration::from_secs(110))
        .redirect(Policy::custom(|a| {
            if a.previous().len() < 5 && allowed(a.url()) {
                a.follow()
            } else {
                a.stop()
            }
        }));
    if let Some(port) = port {
        client = client.proxy(Proxy::all(format!("socks5h://127.0.0.1:{port}"))?)
    }
    let client = client.build()?;
    let request = || client.get(url.clone()).send();
    let response = request()
        .or_else(|e| if e.is_connect() { request() } else { Err(e) })
        .map_err(|err| {
            #[cfg(test)]
            eprintln!("Download error {err:?}");
            #[cfg(not(test))]
            let _ = err;
            anyhow::anyhow!("Chrome Web Store недоступен. Проверьте подключение.")
        })?;
    ensure!(
        response.status() == 200,
        "Магазин не выдал пакет ({})",
        response.status()
    );
    let mut data = vec![];
    response.take(18_000_001).read_to_end(&mut data)?;
    ensure!(data.len() <= 18_000_000, "Слишком большой файл CRX");
    Ok(data)
}
pub fn download(id: &str, base: &Path, port: Option<u16>) -> Result<Package> {
    let bytes = fetch(id, port)?;
    let (zip, key) = verify(&bytes, id)?;
    let mut pkg = extensions::extract(zip, base, Some(&key))?;
    pkg.info["chrome"] = json!(id);
    Ok(pkg)
}
#[test]
fn rejects_invalid_listing_and_crx() {
    let id = "eimadpbcbfnmbkopoojfekhnkhdbieeh";
    let url = format!("https://chromewebstore.google.com/detail/dark-reader/{id}?hl=ru");
    assert_eq!(listing(&url).as_deref(), Some(id));
    for raw in [
        url.replace(".com", ".com.bad.org"),
        url.replace("https", "http"),
        url.replace("detail", "search"),
        url.replace(id, "foo"),
    ] {
        assert!(listing(&raw).is_none())
    }
    assert!(verify(b"Cr24\x03\0\0\0\xff\xff\xff\xff", id).is_err());
    assert!(fields(&[0x0a, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff]).is_err());
}
#[cfg(feature = "webview-test")]
#[test]
#[ignore = "uses the public Chrome Web Store, no installation"]
fn store_download() -> Result<()> {
    let id = "eimadpbcbfnmbkopoojfekhnkhdbieeh";
    let mut bytes = fetch(id, None)?;
    let (zip, key) = verify(&bytes, id)?;
    let tmp = tempfile::tempdir()?;
    let package = extensions::extract(zip, tmp.path(), Some(&key))?;
    eprintln!(
        "Verified {} {}",
        package.info["name"], package.info["version"]
    );
    ensure!(verify(&bytes, "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa").is_err());
    *bytes.last_mut().unwrap() ^= 1;
    ensure!(verify(&bytes, id).is_err());
    Ok(())
}
