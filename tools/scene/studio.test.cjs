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
      receive({ event: 'init', prefs: { done: true, autoSidebar: false, compact: true, theme: 'dark', motion: false } }),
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
      receive({ event: 'fullscreen', on: true });
      receive({ event: 'pane-enter', id: 2 });
    });
    await p.waitForTimeout(340);
    assert.ok(await p.evaluate(() => duo?.ratio === 0.5));
    await p.evaluate(() => {
      receive({ event: 'fullscreen', on: false });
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
    assert.equal(await card.evaluate(() => msg.cmd), 'tracks');
    assert.equal(await card.locator('#speech').count(), 0);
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

    await p.evaluate(() => {
      hide();
      prefs.motion = true;
      style();
      act('settings');
    });
    const entering = () =>
      p.evaluate(() => panel.getAnimations({ subtree: true }).filter((a) => a.id === 'panel-in').length);
    assert.ok(await entering());
    await p.evaluate(() => Promise.all(panel.getAnimations({ subtree: true })
      .filter((a) => a.id === 'panel-in').map((a) => a.finished)));
    await p.evaluate(() => act('toggle:adblock'));
    assert.equal(await entering(), 0);
    await p.evaluate(() => act('vpn'));
    assert.ok(await entering());
    await p.evaluate(() => {
      hide();
      calls.length = 0;
      act('collapse');
    });
    await p.waitForTimeout(480);
    const widths = await p.evaluate(() => calls.filter((v) => v.op === 'frame').map((v) => v.left));
    const sideEdge = await p.evaluate(() => document.getElementById('side').getBoundingClientRect().right);
    assert.equal(sideEdge, 266);
    assert.ok(widths.some((x) => x > 70 && x < sideEdge));
    assert.equal(widths.at(-1), 280);
    await p.emulateMedia({ reducedMotion: 'reduce' });
    await p.evaluate(() => {
      act('collapse');
      act('settings');
    });
    assert.equal(await entering(), 0);
    assert.equal(await p.evaluate(() => document.querySelector('main').getBoundingClientRect().left), 70);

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
    q.setDefaultTimeout(5000);
    // Webify injects these two sources together in one scope.
    const source = ['ui/captions.js', 'ui/page.js']
      .map((file) => require('node:fs').readFileSync(file, 'utf8'))
      .join('\n');
    await q.addInitScript({ content: '(() => {\n' + source + '\n})();' });
    await q.goto('https://example.org/');
    await q.click('a', { button: 'middle' });
    assert.deepEqual(await q.evaluate(() => messages), ['page-enter', 'middle:https://example.net/link']);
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

    await q.setViewportSize({ width: 980, height: 450 });
    await q.evaluate(async () => {
      const v1 = document.querySelector('video');
      const v2 = document.createElement('video');
      document.body.style = 'background:#141416;color:white;display:flex;align-items:center;gap:12px';
      document.body.append(v2);
      for (const [i, v] of [v1, v2].entries()) {
        const c = document.createElement('canvas');
        c.width = 420;
        c.height = 278;
        const ctx = c.getContext('2d');
        const gradient = ctx.createLinearGradient(0, 0, 320, 280);
        gradient.addColorStop(0, '#1c2435');
        gradient.addColorStop(1, i ? '#856bd6' : '#54989d');
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, 420, 278);
        ctx.fillStyle = 'white';
        ctx.font = '20px sans-serif';
        ctx.fillText('Видео ' + (i + 1), 24, 240);
        v.muted = true;
        v.srcObject = c.captureStream(10);
        await v.play();
      }
      v1.addTextTrack('captions', 'Русский').mode = 'showing';
      v2.addTextTrack('subtitles', 'English').mode = 'disabled';
      v2.addTextTrack('subtitles', 'Русский').mode = 'showing';
    });
    const video = q.locator('video').last();
    await video.hover();
    await q.getByRole('button', { name: 'Субтитры', exact: true }).click();
    await q.waitForTimeout(310);
    await q.screenshot({ path: 'target/cc92.png' });
    await q.getByRole('button', { name: 'English' }).click();
    const modes = () =>
      q.evaluate(() =>
        Array.from(document.querySelectorAll('video'), (v) => Array.from(v.textTracks, (t) => t.mode)),
      );
    assert.deepEqual((await modes())[1], ['showing', 'disabled']);
    assert.equal((await modes())[0].at(-1), 'showing');
    await video.hover({ position: { x: 140, y: 160 } });
    await q.getByRole('button', { name: 'Субтитры', exact: true }).click();
    const picker = q.waitForEvent('filechooser');
    await q.getByText('Файл SRT или VTT').click();
    await (
      await picker
    ).setFiles({
      name: 'demo.srt',
      mimeType: 'text/plain',
      buffer: Buffer.from('1\n00:00:00,000 --> 00:01:00,000\nСубтитры второго ролика'),
    });
    await q.waitForFunction(() => document.querySelectorAll('video')[1].textTracks[2]?.mode === 'showing');
    assert.deepEqual((await modes())[1], ['disabled', 'disabled', 'showing']);
    await video.hover({ position: { x: 142, y: 155 } });
    await q.getByRole('button', { name: 'Мини-плеер' }).waitFor();
    await q.waitForTimeout(300);
    await q.screenshot({ path: 'target/video92.png' });
    await q.evaluate(() => {
      // Native PiP is exercised separately by the WebView2 test.
      HTMLVideoElement.prototype.requestPictureInPicture = async function () {
        window.chosen = this;
      };
    });
    await q.getByRole('button', { name: 'Мини-плеер' }).click();
    assert.ok(
      await q.evaluate(
        () =>
          chosen === document.querySelectorAll('video')[1] &&
          getComputedStyle(document.querySelector('a')).visibility === 'visible' &&
          !chosen.controls,
      ),
    );
    await q.evaluate(() => __webifyMedia('tracks'));
    await q.getByText('Выключены').click();
    assert.equal((await modes())[0].at(-1), 'disabled');
    assert.equal((await modes())[1].at(-1), 'showing');

    assert.deepEqual(errors, []);
    console.log('Studio passed');
  } finally {
    await browser.close();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
