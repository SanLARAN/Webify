use anyhow::{Context, Result, ensure};
use regex::Regex;
pub fn extract(text: &str) -> Result<String> {
    ensure!(text.len() < 100_000, "Скопируйте только фрагмент с кодом");
    let re = Regex::new(r"\b[0-9]{4,8}\b")?;
    let mut codes = re.find_iter(text).map(|m| m.as_str());
    let code = codes.next().context("Скопируйте код из 4–8 цифр")?;
    ensure!(
        codes.all(|c| c == code),
        "Найдено несколько чисел. Скопируйте только код"
    );
    Ok(code.to_owned())
}
#[test]
fn codes() {
    assert_eq!(extract("Код подтверждения: 001234.").unwrap(), "001234");
    assert!(extract("1111 2222").is_err());
    assert!(extract("123456789").is_err());
}
