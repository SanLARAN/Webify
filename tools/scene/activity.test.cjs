const { chromium } = require('playwright-core');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
(async () => {
  const browser = await chromium.launch({ channel: 'msedge', args: ['--enable-unsafe-swiftshader'] });
  try {
    const p = await browser.newPage({
      viewport: { width: 1250, height: 808 },
      reducedMotion: 'no-preference',
    });
    p.setDefaultTimeout(5200);
    const errors = [];
    p.on('pageerror', (err) => {
      errors.push(err.message);
      console.error(err.message);
    });
    p.on('console', (m) => {
      if (m.type() === 'error') console.error(m.text().slice(0, 200));
    });
    await p.addInitScript(() => {
      window.calls = [];
      window.ipc = { postMessage: (s) => calls.push(JSON.parse(s)) };
    });
    await p.goto(pathToFileURL(process.cwd() + '/ui/index.html').href);
    await p.evaluate(() =>
      receive({
        event: 'init',
        prefs: { done: true, private: false, compact: false, wall: 4, motion: true, theme: 'dark' },
        localChat: true,
        flash: true,
      }),
    );
    const shot = async (n) => {
      await p.waitForTimeout(1300);
      await p.screenshot({ path: 'target/' + n + '.png' });
    };
    const click = (a) =>
      p
        .locator('#panel [data-act="' + a + '"]')
        .first()
        .click();
    await p.evaluate(() => {
      go('https://example.net/');
      for (let i = 2; i <= 5; i++) newTab('https://example.org/' + i);
      for (const t of tabs) {
        receive({ event: 'load', id: t.id, busy: false });
        receive({ event: 'noMedia', id: t.id });
        t.idleSince = Date.now() - 1900000;
      }
      receive({ event: 'audio', id: 2, playing: true });
      receive({ event: 'hasMedia', id: 3 });
      window.file = (key, name, status, bytes, total, tab, priv = false) =>
        receive({
          event: 'transfer',
          item: {
            key,
            name,
            status,
            bytes,
            total,
            tab,
            host: 'example.org',
            started: Date.now(),
            private: priv,
          },
        });
      file('d', 'Фон рабочего стола.png', 'done', 8012294, 8012294, 1);
      file('a', 'Ночной океан.flac', 'active', 12428545, 24000000, 4);
      file('b', 'Webify-Windows-x64.zip', 'paused', 8200001, 30720000, 4, true);
      for (const t of tabs) t.idleSince = Date.now() - 1900000;
      checkSleep();
    });
    assert.deepEqual(
      await p.evaluate(() => calls.filter((m) => m.op === 'tabPower' && m.sleep).map((m) => m.id)),
      [1],
    );
    await p.evaluate(() => receive({ event: 'slept', id: 1, token: tabs[0].sleepRequest, sleeping: true }));
    assert.equal(await p.locator('#tabs .sleepMark').count(), 1);
    const edge = async () => {
      await p.mouse.move(1, 370);
      await p.waitForTimeout(470);
      assert.ok(await p.evaluate(() => sideOpen));
    };
    assert.equal(await p.evaluate(() => $('main').getBoundingClientRect().left), 10);
    await edge();
    await shot('edge99');
    await p.mouse.move(130, 120);
    await p.evaluate(() => receive({ event: 'page-enter', id: active.id }));
    await p.waitForTimeout(740);
    assert.ok(await p.evaluate(() => !sideOpen));
    await edge();
    await p.mouse.move(650, 430);
    await p.waitForTimeout(740);
    assert.ok(await p.evaluate(() => !sideOpen));
    await edge();
    await p.click('#dock [data-act="downloads"]');
    await shot('downloads99');
    assert.equal(await p.locator('.downloadRow').count(), 3);
    await click('downloadAction:pause/a');
    assert.equal(await p.evaluate(() => calls.at(-1).op), 'downloadAction');
    assert.equal(await p.evaluate(() => calls.at(-1).cmd), 'pause');
    await p.evaluate(() => file('a', 'Ночной океан.flac', 'done', 24000000, 24000000, 4));
    await click('filterFiles:done');
    assert.equal(await p.locator('.downloadRow').count(), 2);
    await p.fill('#fileQuery', 'FLAC');
    assert.equal(await p.locator('.downloadRow').count(), 1);
    await click('downloadAction:reveal/a');
    assert.equal(await p.evaluate(() => calls.at(-1).cmd), 'reveal');
    await click('hide');
    await edge();
    await p.click('#bottom [data-act="yste"]');
    await shot('chat99');
    assert.ok(await p.evaluate(() => document.activeElement === $('#askYste textarea')));
    assert.equal(await p.evaluate(() => panel.open), false);
    assert.ok(await p.evaluate(() => $('main').getBoundingClientRect().left > 400));
    await p.click('[data-act="chooseMode:flash"]');
    await p.keyboard.insertText('Как в Webify открыть загрузки?');
    await p.press('#askYste textarea', 'Enter');
    assert.deepEqual(await p.evaluate(() => calls.filter((m) => m.op === 'askYste').at(-1).messages), [
      { role: 'user', content: 'Как в Webify открыть загрузки?' },
    ]);
    await p.evaluate(() => {
      receive({ event: 'reply', task: chatTask, chunk: 'Ctrl+J для загрузок в Webify.' });
      receive({ event: 'reply', task: chatTask, done: true });
    });
    assert.equal(await p.locator('.say.assistant').textContent(), 'Ctrl+J для загрузок в Webify.');
    assert.equal(await p.evaluate(() => calls.filter((m) => m.op === 'askYste').at(-1).mode), 'flash');
    await shot('chatReply99');
    await p.click('[data-act="chooseMode:normal"]');
    assert.equal(await p.locator('.say').count(), 2);
    await p.keyboard.press('Escape');
    await p.evaluate(() => {
      newTab('', true);
      act('yste');
    });
    assert.equal(await p.locator('.say').count(), 0);
    await p.evaluate(() => {
      askYste('Секрет');
      ysteReply({ task: chatTask, chunk: '<em>только текст</em>', done: true });
    });
    assert.equal(await p.locator('.say em').count(), 0);
    await p.keyboard.press('Escape');
    await p.evaluate(() => {
      select(tabs[4]);
      act('yste');
    });
    assert.equal(await p.locator('.say.assistant').textContent(), 'Ctrl+J для загрузок в Webify.');
    await p.click('#ysteChat [data-act="clearChat"]');
    assert.equal(await p.locator('.say').count(), 0);
    await p.keyboard.press('Escape');
    await p.setViewportSize({ width: 790, height: 554 });
    await edge();
    await shot('smallEdge99');
    await p.click('#railSettings [data-act="settings"]');
    await click('toggle:autoSidebar');
    assert.equal(await p.evaluate(() => prefs.autoSidebar), false);
    await p.selectOption('#sleepDelay', '5');
    assert.equal(await p.evaluate(() => prefs.sleepMinutes), 5);
    await click('toggle:sleepTabs');
    assert.ok(
      await p.evaluate(
        () => !prefs.sleepTabs && calls.some((m) => m.op === 'tabPower' && !m.sleep && m.id === 1),
      ),
    );
    await click('toggle:sleepTabs');
    await click('theme:light');
    await p.setViewportSize({ width: 790, height: 554 });
    await click('downloads');
    await shot('smallDownloads99');
    await click('hide');
    assert.equal(await p.evaluate(() => $('main').getBoundingClientRect().left), 70);
    await p.mouse.move(1, 370);
    await p.waitForTimeout(420);
    assert.ok(await p.evaluate(() => !sideOpen));
    await p.click('#railSettings [data-act="yste"]');
    await shot('smallChat99');
    await p.keyboard.press('Escape');
    await p.evaluate(() => newTab());
    assert.equal(await p.locator('#orbit #companion').count(), 1);
    await p.evaluate(() => {
      receive({ event: 'audio', id: 2, playing: true });
      syncYste();
    });
    await p.waitForTimeout(500);
    assert.equal(await p.evaluate(() => document.body.dataset.mood), 'music');
    await p.evaluate(() => {
      const t = tabs[0];
      t.idleSince = 1;
      checkSleep();
      const token = t.sleepRequest;
      select(t);
      receive({ event: 'slept', id: t.id, token, sleeping: true });
    });
    assert.equal(await p.evaluate(() => !!active.sleeping), false);
    const video = await browser.newPage();
    video.on('pageerror', (err) => errors.push(err.message));
    await video.addInitScript(() => {
      window.states = [];
      window.ipc = { postMessage: (s) => states.push(s) };
    });
    await video.addInitScript({ path: 'ui/media-guard.js' });
    await video.goto('data:text/html,<iframe srcdoc="<video muted></video>"></iframe>');
    const child = video.frames()[1];
    await child.evaluate(async () => {
      const canvas = document.createElement('canvas');
      const stream = canvas.captureStream(10);
      setInterval(() => canvas.getContext('2d').fillRect(0, 0, 20, 20), 80);
      const el = document.querySelector('video');
      el.srcObject = stream;
      el.muted = true;
      await Promise.race([
        el.play(),
        new Promise((_, reject) => setTimeout(() => reject(new Error('video play timeout')), 3500)),
      ]);
    });
    await video.waitForFunction(() => states.at(-1) === 'hasMedia', null, { timeout: 3500 });
    await child.evaluate(() => document.querySelector('video').pause());
    await video.waitForTimeout(100);
    assert.equal(await video.evaluate(() => states.at(-1)), 'hasMedia');
    await child.evaluate(() => {
      const el = document.querySelector('video');
      el.srcObject = null;
      el.load();
    });
    await video.waitForFunction(() => states.at(-1) === 'noMedia', null, { timeout: 3500 });
    assert.deepEqual(errors, []);
    console.log('Downloads, sleep exclusions, wake race, local chat and mascot passed');
  } finally {
    await browser.close();
  }
})();
