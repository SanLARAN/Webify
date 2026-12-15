use anyhow::{Context, Result, ensure};
use reqwest::{Proxy, blocking::Client, redirect::Policy};
use serde_json::{Value, json};
use std::{io::Read, time::Duration};
use url::Url;

fn fetch(client: &Client, url: Url) -> Result<Value> {
    let mut body = Vec::new();
    client
        .get(url)
        .send()?
        .error_for_status()?
        .take(64000)
        .read_to_end(&mut body)?;
    Ok(serde_json::from_slice(&body)?)
}
fn forecast(lat: f64, lon: f64) -> Result<Url> {
    ensure!(
        (-90.0..=90.0).contains(&lat) && (-180.0..=180.0).contains(&lon),
        "Координаты вне диапазона"
    );
    let mut url = Url::parse("https://api.open-meteo.com/v1/forecast")?;
    let fields = "temperature_2m,weather_code,cloud_cover,wind_speed_10m,wind_direction_10m,precipitation,is_day";
    url.query_pairs_mut()
        .append_pair("latitude", &format!("{lat:.1}"))
        .append_pair("longitude", &format!("{lon:.1}"))
        .append_pair("current", fields)
        .append_pair("daily", "sunrise,sunset")
        .append_pair("timeformat", "unixtime")
        .append_pair("forecast_days", "1")
        .append_pair("timezone", "auto");
    Ok(url)
}
pub fn current(request: &Value, port: Option<u16>) -> Result<Value> {
    let mut builder = Client::builder()
        .no_proxy()
        .https_only(true)
        .redirect(Policy::none())
        .timeout(Duration::from_secs(14));
    if let Some(port) = port {
        builder = builder.proxy(Proxy::all(format!("socks5h://127.0.0.1:{port}"))?);
    }
    let client = builder.build()?;
    let (lat, lon, place) = if let Some(city) = request["city"].as_str() {
        ensure!((2..=90).contains(&city.chars().count()), "Введите город");
        let mut url = Url::parse("https://geocoding-api.open-meteo.com/v1/search")?;
        url.query_pairs_mut()
            .append_pair("name", city)
            .append_pair("count", "1")
            .append_pair("language", "ru");
        let data = fetch(&client, url)?;
        let item = &data["results"][0];
        (
            item["latitude"].as_f64().context("Город не найден")?,
            item["longitude"].as_f64().context("Город не найден")?,
            format!(
                "{}, {}",
                crate::text(item, "name"),
                crate::text(item, "country")
            ),
        )
    } else {
        (
            request["lat"].as_f64().context("Нет широты")?,
            request["lon"].as_f64().context("Нет долготы")?,
            "Рядом с вами".to_owned(),
        )
    };
    let data = fetch(&client, forecast(lat, lon)?)?;
    let now = &data["current"];
    ensure!(
        now["temperature_2m"].is_number() && now["weather_code"].is_number(),
        "Нет данных"
    );
    Ok(
        json!({"place":place,"current":now,"sunrise":data["daily"]["sunrise"][0],"sunset":data["daily"]["sunset"][0]}),
    )
}
#[test]
fn weather_rounds_coordinates() {
    let url = forecast(47.1234, -1.876).unwrap();
    assert!(
        url.query()
            .unwrap()
            .starts_with("latitude=47.1&longitude=-1.9&")
    );
    assert!(forecast(96., 0.).is_err());
}
#[test]
#[cfg(feature = "webview-test")]
#[ignore = "online integration with Open-Meteo"]
fn weather_public_city() -> Result<()> {
    let result = current(&json!({"city":"Lisbon"}), None)?;
    ensure!(result["sunset"].is_number() && result["current"]["cloud_cover"].is_number());
    Ok(())
}
