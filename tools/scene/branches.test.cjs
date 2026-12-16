const { chromium } = require('playwright-core');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
(async () => {
  const browser = await chromium.launch({
    channel: 'msedge',
    headless: true,
    args: ['--enable-unsafe-swiftshader'],
  });
  try {
    const p = await browser.newPage({ viewport: { width: 1290, height: 850 } });
    p.setDefaultTimeout(5000);
    const errors = [];
    p.on('pageerror', (err) => {
      errors.push(err.message);
      console.error(err.message);
    });
    await p.addInitScript(() => {
      window.calls = [];
      window.ipc = { postMessage: (s) => calls.push(JSON.parse(s)) };
    });
    const address = pathToFileURL(process.cwd() + '/ui/index.html').href;
    const init = async (session = []) => {
      await p.goto(address);
      await p.evaluate(
        (session) =>
          receive({
            event: 'init',
            prefs: { done: true, autoSidebar: false, private: false, compact: false, wall: 7, motion: true, theme: 'dark' },
            session,
          }),
        session,
      );
    };
    await init();
    const click = (name) => p.click('[data-act="' + name + '"]');
    const shot = async (name, width = 328) => {
      await p.waitForTimeout(500);
      await p.screenshot({ path: 'target/' + name + '95.png', clip: { x: 0, y: 0, width, height: 850 } });
    };
    await p.evaluate(async () => {
      go('https://youtube.com/');
      const fake = async (id, name, site, brand) => {
        receive({ event: 'title', id, title: name });
        const icon = document.createElement('canvas');
        icon.width = icon.height = 24;
        const ctx = icon.getContext('2d');
        ctx.fillStyle = site;
        ctx.beginPath();
        ctx.roundRect(0, 2, 24, 20, 7);
        ctx.fill();
        ctx.fillStyle = 'white';
        ctx.font = 'bold 15px Arial';
        ctx.fillText(name[0], 6, 17);
        if (brand) {
          const img = new Image();
          const svg = logo(brand).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ');
          img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
          await img.decode();
          ctx.clearRect(0, 0, 24, 24);
          ctx.drawImage(img, 0, 0, 24, 24);
        }
        receive({ event: 'favicon', id, data: icon.toDataURL().split(',')[1] });
      };
      await fake(1, 'YouTube', '#f31835', 'YouTube');
      receive({ event: 'middle', id: 1, url: 'https://youtube.com/watch?v=2' });
      await fake(2, 'Summer mix · Radio', '#f31835', 'YouTube');
      receive({ event: 'popup', id: 2, url: 'https://example.com/song' });
      await fake(3, 'Spotify · Playlist', '#149860', 'Spotify');
      receive({ event: 'audio', id: 2, playing: true });
      prefs.split = false;
      select(tabs[0]);
      receive({ event: 'middle', id: 1, url: 'https://example.org/' });
      await fake(4, 'Design inspiration', '#6947ec');
      newTab('https://pinterest.com/', true);
      await fake(5, 'Pinterest', '#ba1548');
      newTab();
    });
    await p.mouse.move(890, 450);
    await shot('tree');
    assert.equal(await p.locator('#tabs .nested').count(), 3);
    assert.equal(await p.locator('#tabs .siteMark img').count(), 5);
    assert.equal(await p.locator('#tabs .incog').count(), 1);
    assert.ok(await p.locator('#tabs [data-act="mute:2"]').isVisible());
    await click('branch:1');
    assert.equal(await p.locator('#tabs .nested').count(), 0);
    assert.ok(await p.locator('#tabs .twig:has([data-item="1"]) [data-act="mute:2"]').isVisible());
    const saved = await p.evaluate(() => calls.filter((c) => c.op === 'session').at(-1).tabs);
    assert.deepEqual(
      saved.map((t) => t.parent),
      [undefined, 1, 2, 1],
    );
    assert.equal(saved[0].collapsed, true);
    await click('branch:1');
    await p.hover('#tabs [data-item="2"]');
    await click('dissolve:2');
    assert.equal(await p.evaluate(() => tabs[2].parent.id), 1);
    await p.click('#collapse button');
    await shot('rail', 105);
    assert.ok(await p.locator('#railTabs [data-act="mute:2"]').isVisible());
    await p.evaluate(() => receive({ event: 'audio', id: 2, playing: false }));
    assert.equal(await p.locator('#railTabs .speaker').count(), 0);
    await init(saved);
    await click('resumeTabs');
    assert.deepEqual(await p.evaluate(() => tabs.map((t) => t.parent?.url)), [
      undefined,
      saved[0].url,
      saved[1].url,
      saved[0].url,
    ]);
    await p.click('#tabs .kill');
    assert.equal(await p.evaluate(() => tabs[0].parent), undefined);
    await p.click('#dock [data-act="store"]');
    await click('market:chrome');
    const storeURL =
      'https://chromewebstore.google.com/detail/dark-reader/eimadpbcbfnmbkopoojfekhnkhdbieeh?hl=ru';
    const nav = (url) => p.evaluate((url) => receive({ event: 'nav', id: 900000000, url }), url);
    for (const bad of [
      'https://consent.google.com/',
      storeURL.replace('google.com', 'google.com.other.org'),
      storeURL.replace('detail', 'search'),
    ]) {
      await nav(bad);
      assert.ok(await p.isDisabled('#downloadChrome'));
    }
    await nav(storeURL);
    await shot('store', 1290);
    await click('downloadChrome');
    assert.equal(await p.evaluate(() => calls.at(-1).extension), 'eimadpbcbfnmbkopoojfekhnkhdbieeh');
    assert.ok(await p.isDisabled('#downloadChrome'));
    await p.evaluate(() =>
      receive({
        event: 'preview',
        info: {
          ticket: 'test-ticket',
          chrome: 'eimadpbcbfnmbkopoojfekhnkhdbieeh',
          name: 'Dark Reader',
          version: '1',
          description: 'Test',
          access: ['https://*/*'],
        },
      }),
    );
    assert.ok(await p.locator('[data-act="install"]').isVisible());
    assert.ok(await p.evaluate(() => !calls.some((c) => c.op === 'install')));
    await click('install');
    assert.equal(await p.evaluate(() => calls.at(-1).ticket), 'test-ticket');
    assert.deepEqual(errors, []);
    console.log('Tree, sound, icons, restore, store listing and confirmation passed');
  } finally {
    await browser.close();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
