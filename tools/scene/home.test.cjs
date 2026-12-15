const { chromium } = require('playwright-core');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
(async () => {
  const browser = await chromium.launch({
    channel: 'msedge',
    headless: true,
    args: ['--enable-unsafe-swiftshader'],
  });
  const errors = [];
  try {
    const page = await browser.newPage({ viewport: { width: 1250, height: 840 } });
    page.setDefaultTimeout(7500);
    page.on('pageerror', (e) => {
      errors.push(e.message);
      console.error(e.message);
    });
    page.on('console', (e) => {
      if (e.type() === 'error' || e.text().includes('unavailable')) errors.push(e.text().slice(0, 200));
    });
    await page.addInitScript(() => {
      window.calls = [];
      window.ipc = { postMessage: (s) => calls.push(JSON.parse(s)) };
      Object.defineProperty(navigator, 'geolocation', {
        value: {
          getCurrentPosition(cb) {
            cb({ coords: { latitude: 46.82353, longitude: 10.24516 } });
          },
        },
      });
    });
    const url = pathToFileURL(process.cwd() + '/ui/index.html').href;
    const init = async (session = []) => {
      await page.goto(url);
      await page.evaluate(
        (session) =>
          receive({
            event: 'init',
            prefs: { done: true, private: false, compact: true, wall: 7, motion: false, theme: 'dark' },
            session,
          }),
        session,
      );
    };
    const shot = async (n) => {
      await page.waitForTimeout(540);
      await page.screenshot({ path: 'target/' + n + '94.png' });
    };
    const click = (a) => page.click('[data-act="' + a + '"]');
    const before = [
      { url: 'https://example.net/', group: { name: 'Море', id: 10 } },
      { url: 'https://example.org/', active: true, group: { name: 'Море', id: 10 } },
    ];
    await init(before);
    await page.waitForSelector('#resumeFigure canvas');
    await shot('resume');
    assert.equal(
      await page.evaluate(() => calls.some((c) => ['session', 'open', 'weather'].includes(c.op))),
      false,
    );
    await click('resumeTabs');
    assert.deepEqual(
      await page.evaluate(() => [
        tabs.length,
        active.url,
        tabs[0].group === tabs[1].group,
        calls.filter((c) => c.op === 'open').length,
      ]),
      [2, before[1].url, true, 1],
    );
    await page.evaluate(() => select(tabs[0]));
    assert.equal(await page.evaluate(() => calls.filter((c) => c.op === 'open').length), 2);
    const sound = page.locator('#actions [data-act="media"]');
    const rect = await sound.boundingBox();
    await sound.click();
    const card = await page.evaluate(() => calls.filter((c) => c.op === 'card' && c.live).at(-1));
    assert.ok(
      card.live.slider &&
        Math.abs(card.x + 112 - (rect.x + rect.width / 2)) < 1 &&
        card.y > rect.y + rect.height,
    );
    const slider = await browser.newPage({ viewport: { width: 224, height: 52 } });
    await slider.addInitScript(() => (window.ipc = { postMessage: (s) => (window.msg = JSON.parse(s)) }));
    await slider.goto(pathToFileURL(process.cwd() + '/ui/card.html').href);
    await slider.evaluate((c) => paint(['', '', '', false, c.live, false]), card);
    assert.equal(await slider.locator('button:visible').count(), 0);
    await slider.locator('#loudness').fill('37');
    await page.evaluate((m) => receive({ ...m, event: 'mix' }), await slider.evaluate(() => msg));
    assert.deepEqual(await page.evaluate(() => tabs.map((t) => t.volume ?? 100)), [37, 100]);
    await slider.screenshot({ path: 'target/slider94.png' });
    await slider.close();
    await page.evaluate(() => newTab('https://example.net/hidden', true));
    assert.deepEqual(
      await page.evaluate(() =>
        calls
          .filter((c) => c.op === 'session')
          .at(-1)
          .tabs.map((t) => t.url),
      ),
      before.map((t) => t.url),
    );
    await init(before);
    await click('fresh');
    assert.deepEqual(await page.evaluate(() => calls.filter((c) => c.op === 'session').at(-1).tabs), []);
    assert.equal(await page.evaluate(() => calls.some((c) => c.op === 'weather')), false);
    await page.waitForSelector('#island.ready');
    const time = async (h) => {
      await page.clock.setFixedTime(new Date('2026-12-16T' + h + ':00'));
      await page.evaluate(() => clock());
    };
    await time('22:32');
    await shot('night');
    assert.equal(await page.evaluate(() => document.body.dataset.night), 'yes');
    await time('17:37');
    await shot('dusk');
    assert.equal(await page.evaluate(() => document.body.dataset.night), 'no');
    await click('weather');
    await click('locate');
    const weather = await page.evaluate(() => calls.filter((c) => c.op === 'weather').at(-1));
    assert.deepEqual([weather.lat, weather.lon], [46.8, 10.2]);
    assert.ok(await page.evaluate(() => !JSON.stringify(prefs).includes('46.8')));
    await page.evaluate(
      (token) =>
        receive({
          event: 'weather',
          token,
          data: {
            place: 'Тест',
            current: {
              is_day: 1,
              temperature_2m: -5,
              weather_code: 75,
              cloud_cover: 90,
              precipitation: 3,
              wind_speed_10m: 14,
            },
          },
        }),
      weather.token,
    );
    await page.keyboard.press('Escape');
    assert.match(await page.textContent('#weather'), /Снег/);
    await time('13:15');
    await shot('snow');
    await click('weather');
    await page.fill('#city input', 'Lisbon');
    await page.press('#city input', 'Enter');
    const city = await page.evaluate(() => calls.filter((c) => c.op === 'weather').at(-1));
    assert.equal(city.city, 'Lisbon');
    await click('weatherOff');
    await page.evaluate(
      (token) => receive({ event: 'weather', token, data: { current: { temperature_2m: 44 } } }),
      city.token,
    );
    assert.equal(await page.textContent('#weather'), 'Погода');
    await page.evaluate(() => (navigator.geolocation.getCurrentPosition = (_, fail) => fail({ code: 1 })));
    await click('locate');
    assert.match(await page.textContent('#weatherInfo'), /Геопозиция недоступна/);
    assert.equal(await page.evaluate(() => prefs.weather), null);
    await page.evaluate(() => setWeather(null));
    await page.keyboard.press('Escape');
    await page.setViewportSize({ width: 880, height: 620 });
    await page.evaluate(() => {
      prefs.motion = true;
      style();
    });
    await page.click('#petIsland');
    await shot('wave');
    assert.deepEqual(errors, []);
    console.log('Session, lazy tabs, privacy, slider, night, weather and mascot passed');
  } finally {
    await browser.close();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
