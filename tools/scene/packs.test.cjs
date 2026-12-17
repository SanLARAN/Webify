const { chromium } = require('playwright-core');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');

(async () => {
  const browser = await chromium.launch({ channel: 'msedge', args: ['--enable-unsafe-swiftshader'] });
  try {
    const page = await browser.newPage({ viewport: { width: 1250, height: 840 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.setDefaultTimeout(4500);
    await page.addInitScript(() => {
      window.calls = [];
      window.ipc = { postMessage: (s) => calls.push(JSON.parse(s)) };
    });
    await page.goto(pathToFileURL(process.cwd() + '/ui/index.html').href);
    const click = (a) => page.click('[data-act="' + a + '"]:visible');
    const call = (k) => page.evaluate((k) => calls.filter((v) => v.op === k).at(-1), k);
    const receiveEvent = (m) => page.evaluate((m) => receive(m), m);
    const shot = async (name) =>
      page.locator('dialog').screenshot({ path: 'target/' + name + '.png', animations: 'disabled' });
    await page.evaluate(() => {
      receive({
        event: 'init',
        prefs: { done: true, private: false, autoSidebar: false, compact: false, wall: 4, theme: 'dark' },
        localChat: true,
        flash: true,
      });
      go('https://github.com/example/?key=secret');
      active.title = 'GitHub · Webify';
      newTab('https://docs.rs/', false, active);
      newTab('https://open.spotify.com/', false);
      active.title = 'Spotify · Плейлист';
      newTab('https://rust-lang.org/', false);
      active.title = 'Rust · Документация';
      newTab('https://music.yandex.ru/', false);
      active.title = 'Яндекс Музыка';
      newTab('https://private.example.com/', true);
      newTab();
    });
    await click('packs');
    const req = await call('packTabs');
    assert.equal(req.tabs.length, 4);
    assert.ok(!JSON.stringify(req.tabs).match(/private\.example|secret|docs\.rs/));
    await receiveEvent({ event: 'packResult', task: req.task, labels: ['code', 'music', 'code', 'music'] });
    await shot('packs-review');
    await click('packStyle:0');
    await click('pickBadge:cat');
    await click('pickTint:#ffa51f');
    await click('acceptBadge');
    await click('applyPacks');
    assert.equal(await page.locator('#tabs .bundle').count(), 2);
    const snap = await call('session');
    assert.equal(snap.tabs[0].badge, 'cat');
    assert.equal(snap.tabs[1].parent, snap.tabs[0].tab);
    assert.equal(snap.tabs[0].folder, snap.tabs[1].folder);
    assert.equal(snap.tabs[0].folder, snap.tabs[3].folder);
    assert.equal(snap.tabs.length, 5);
    await page.locator('#side').screenshot({ path: 'target/packs-side.png', animations: 'disabled' });
    await click('rename:1');
    await shot('packs-editor');
    await click('pickBadge:bunny');
    await page.fill('#customPack', '#81c9bb');
    await page.fill('#group input[name=title]', 'Код');
    await page.click('#group .primary');
    assert.equal((await call('session')).tabs[0].color, '#81c9bb');
    assert.equal((await call('session')).tabs[0].badge, 'bunny');
    await click('packs');
    await click('undoPacks');
    assert.equal(await page.locator('#tabs .bundle').count(), 0);
    await click('packs');
    const stale = await call('packTabs');
    await page.keyboard.press('Escape');
    assert.ok(await call('stopYste'));
    await receiveEvent({ event: 'packResult', task: stale.task, labels: ['code', 'music', 'code', 'music'] });
    assert.equal(await page.locator('dialog[open]').count(), 0);
    await page.evaluate(() => newTab('https://second.private.net/', true));
    await click('packs');
    const regular = await call('packTabs');
    assert.equal(regular.privateOnly, false);
    await receiveEvent({
      event: 'packResult',
      task: regular.task,
      labels: ['code', 'music', 'code', 'music'],
    });
    await click('privatePacks');
    const priv = await call('packTabs');
    assert.equal(priv.privateOnly, true);
    assert.ok(priv.tabs.length === 2 && priv.tabs.every((t) => t.private));
    await receiveEvent({ event: 'packResult', task: priv.task, labels: ['music', 'music'] });
    await click('applyPacks');
    assert.ok(!(await call('session')).tabs.some((t) => t.url.includes('private')));
    await page.evaluate(() => {
      normalReady = flashReady = false;
    });
    await click('packs');
    await click('undoPacks');
    await click('packs');
    await click('manualPack');
    await page.locator('.packIdea label').last().click();
    await click('applyPacks');
    assert.equal(await page.locator('#tabs .bundle').count(), 1);
    const id = '00000000-1111-2222-3333-444444444444';
    const photo = 'data:image/jpeg;base64,/9j/2Q==';
    await receiveEvent({ event: 'account', user: { id, name: 'Tester' } });
    assert.equal(await call('setPortrait'), undefined);
    let resolve = await call('portraits');
    await receiveEvent({
      event: 'portraits',
      request: resolve.request,
      scope: 'self',
      list: [{ owner: id, revision: 'a', photo }],
    });
    assert.equal(await page.locator('.profilePicture img').count(), 1);
    await click('editProfile');
    await click('resetPhoto');
    const save = await call('setPortrait');
    assert.equal(save.photo, '');
    await receiveEvent({ event: 'portraitSaved', request: save.request, owner: id, revision: 'b' });
    assert.equal(await page.locator('.profilePicture img').count(), 0);
    await receiveEvent({ event: 'account', user: null });
    await receiveEvent({
      event: 'portraits',
      request: resolve.request,
      scope: 'self',
      list: [{ owner: id, revision: 'a', photo }],
    });
    assert.equal(await page.locator('.profilePicture img').count(), 0);
    await page.evaluate(() => act('store'));
    const search = await call('catalog');
    await receiveEvent({
      event: 'catalog',
      list: [{ name: 'Example', description: 'Test', version: '1', author: id }],
      request: search.request,
      offset: 0,
    });
    await receiveEvent({
      event: 'portraits',
      scope: 'store',
      request: search.request,
      list: [{ owner: id, photo }],
    });
    assert.equal(await page.locator('.storePortrait').count(), 1);
    assert.deepEqual(errors, []);
    console.log(
      'Pack editing, privacy, session, undo, cancellation, fallback, avatar and guest catalog passed.',
    );
  } finally {
    await browser.close();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
