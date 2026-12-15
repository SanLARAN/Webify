const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
(async () => {
  const browser = await chromium.launch({
    channel: 'msedge',
    headless: true,
    args: ['--enable-unsafe-swiftshader'],
  });
  try {
    const p = await browser.newPage({ viewport: { width: 1180, height: 760 } });
    const errors = [];
    p.setDefaultTimeout(4800);
    p.on('pageerror', (e) => {
      errors.push(e.message);
      console.error(e.message);
    });
    await p.addInitScript(() => {
      window.calls = [];
      window.ipc = { postMessage: (s) => calls.push(JSON.parse(s)) };
    });
    await p.goto(pathToFileURL(process.cwd() + '/ui/index.html').href);
    const shot = async (n) => {
      await p.waitForTimeout(540);
      await p.screenshot({ path: 'target/' + n + '.png' });
    };
    await p.evaluate(() =>
      receive({ event: 'init', prefs: { done: true, compact: true, theme: 'dark', motion: false } }),
    );
    await p.click('#dock [data-act="logo"]');
    assert.equal(await p.evaluate(() => which), '');
    await p.evaluate(() => {
      go('https://example.org');
      receive({ event: 'middle', url: 'https://example.net', id: 1 });
    });
    assert.equal(await p.evaluate(() => calls.filter((v) => v.op === 'panes').at(-1).ratio), 0.5);
    assert.equal(await p.locator('#railTabs button').count(), 2);
    await p.evaluate(() => {
      prefs.dwell = 200;
      receive({ event: 'pane-enter', id: 1 });
      receive({ event: 'pane-leave', id: 1 });
      receive({ event: 'pane-enter', id: 2 });
    });
    await p.waitForTimeout(350);
    assert.equal(await p.evaluate(() => duo === null && active.id === 2), true);
    await p.evaluate(() => {
      let t = tabs[0];
      t.generation = 3;
      receive({ event: 'thumbnail', id: 1, token: 3, data: 'YWJj' });
    });
    await p.locator('#railTabs button').first().hover();
    await p.waitForTimeout(420);
    assert.ok(await p.evaluate(() => calls.some((c) => c.op === 'card' && c.image === 'YWJj')));
    await p.locator('#railTabs button').first().click({ button: 'right' });

    const live = await p.evaluate(() => calls.filter((v) => v.op === 'card' && v.live).at(-1));
    assert.equal(await p.evaluate(() => panel.open), false);
    assert.equal(live.live.id, 1);
    const card = await browser.newPage({ viewport: { width: 268, height: 180 } });
    card.on('pageerror', (e) => errors.push(e.message));
    await card.addInitScript(() => {
      window.ipc = { postMessage: (s) => (window.msg = JSON.parse(s)) };
    });
    await card.goto(pathToFileURL(process.cwd() + '/ui/card.html').href);
    await card.evaluate((c) => paint([c.title, c.detail, '', false, c.live]), live);
    await card.locator('#loudness').fill('32');
    await p.evaluate((m) => receive({ ...m, event: 'mix' }), await card.evaluate(() => window.msg));
    assert.deepEqual(await p.evaluate(() => calls.filter((c) => c.op === 'media').at(-1)), {
      op: 'media',
      id: 1,
      cmd: 'volume',
      value: 0.32,
    });
    await card.waitForTimeout(300);
    await card.screenshot({ path: 'target/media9.png' });
    assert.ok(
      await card.evaluate(
        () => document.querySelector('#network').getBoundingClientRect().bottom <= innerHeight,
      ),
    );
    await card.click('#mute');
    assert.equal(await card.evaluate(() => msg.value), 0);
    await card.click('#tracks');
    await card.click('#speech');
    assert.equal(await card.evaluate(() => msg.cmd), 'speech');
    await card.click('#trackSwitch');
    assert.equal(await card.evaluate(() => msg.cmd), 'tracks');
    await card.click('#captionBack');
    await card.click('#pip');
    assert.equal(await card.evaluate(() => msg.cmd), 'pip');
    await card.close();

    await p.evaluate(() => {
      hide();
      newTab();
      receive({ event: 'version', version: '0.9.1', notes: 'Обновление Webify', available: true });
    });
    await p.locator('#releaseStar canvas').waitFor();
    await shot('rail9');
    await p.click('#releaseStar');
    assert.equal(await p.evaluate(() => which), 'release');
    await p.evaluate(() => act('account'));
    await p.click('[data-act=editProfile]');
    await p.fill('#personal input', 'Василиса');
    await p.click('[data-act="wash:1"]');
    await p.click('#personal button.primary');
    assert.equal(await p.evaluate(() => appearance().alias), 'Василиса');
    await shot('profile9');
    assert.deepEqual(
      await p.evaluate(() =>
        parseCaptions('1\n00:00:02,100 --> 00:01:00,800\nТекст\n\n01:03.043 --> 01:04.000\nHello'),
      ),
      [
        [2.1, 60.8, 'Текст'],
        [63.043, 64, 'Hello'],
      ],
    );
    await p.evaluate(() => act('settings'));
    await p.click('[data-act="toggle:adblock"]');
    assert.equal(await p.evaluate(() => prefs.adblock), false);
    await p.setViewportSize({ width: 760, height: 520 });
    await p.evaluate(() => {
      hide();
      select(tabs[0]);
    });
    assert.ok(
      await p.evaluate(
        () => document.querySelector('#bar').scrollWidth <= document.querySelector('#bar').clientWidth + 1,
      ),
    );
    const q = await browser.newPage();
    q.on('pageerror', (e) => errors.push(e.message));
    await q.route('https://example.org/', (r) =>
      r.fulfill({
        contentType: 'text/html',
        body: '<a href="https://example.net/link">Link</a><video></video><audio></audio>',
      }),
    );
    await q.addInitScript(() => {
      window.messages = [];
      window.ipc = { postMessage: (s) => messages.push(s) };
    });
    await q.addInitScript({ path: 'ui/page.js' });
    await q.goto('https://example.org/');
    await q.click('a', { button: 'middle' });
    assert.deepEqual(await q.evaluate(() => messages), ['middle:https://example.net/link']);
    await q.evaluate(() => {
      __webifyMedia('volume', 0.42);
      __webifyMedia('captions', [[0, 5, 'Привет']]);
    });
    assert.deepEqual(
      await q.evaluate(() => [
        document.querySelector('audio').volume,
        document.querySelector('video').textTracks[0].cues[0].text,
      ]),
      [0.42, 'Привет'],
    );
    assert.deepEqual(
      await q.evaluate(() => {
        const video = document.querySelector('video');
        __webifyMedia('pip');
        __webifyMini(true);
        const fullscreen =
          video.clientWidth === innerWidth &&
          video.controls &&
          getComputedStyle(video).visibility === 'visible';
        __webifyMini(false);
        return [messages.at(-1), fullscreen, video.controls, video.textTracks[0].mode];
      }),
      ['pipReady', true, false, 'showing'],
    );
    assert.deepEqual(errors, []);
    console.log('Studio passed');
  } finally {
    await browser.close();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
