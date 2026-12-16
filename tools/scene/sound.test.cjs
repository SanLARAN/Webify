const { chromium } = require('playwright-core');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');

(async () => {
  const browser = await chromium.launch({ channel: 'msedge', args: ['--enable-unsafe-swiftshader'] });
  try {
    const page = await browser.newPage({
      viewport: { width: 1360, height: 840 },
      reducedMotion: 'no-preference',
    });
    page.setDefaultTimeout(5000);
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));
    await page.addInitScript(() => {
      window.calls = [];
      window.ipc = { postMessage: (s) => calls.push(JSON.parse(s)) };
    });
    await page.goto(pathToFileURL(process.cwd() + '/ui/index.html').href);
    await page.evaluate(() => {
      receive({
        event: 'init',
        prefs: { done: true, autoSidebar: false, private: false, compact: false, wall: 4, motion: true, theme: 'dark' },
      });
      go('https://example.net/');
      newTab('https://example.org/', false, active);
      receive({ event: 'audio', id: 2, playing: true });
      newTab();
    });
    const target = page.locator('#tabs [data-act="mute:2"]:visible');
    const rail = page.locator('#railTabs [data-act="mute:2"]');
    const latest = () => page.evaluate(() => calls.filter((c) => c.op === 'media').at(-1));
    const activeId = () => page.evaluate(() => active.id);
    assert.ok(await target.isVisible());
    assert.equal(await target.locator('.waves path').count(), 2);
    await target.click({ button: 'right' });
    await page.evaluate(() => receive({ event: 'mix', id: 2, cmd: 'volume', value: 37, seq: mixSequence }));
    assert.deepEqual(await latest(), { op: 'media', id: 2, cmd: 'volume', value: 0.37 });
    await target.click();
    assert.deepEqual(await latest(), { op: 'media', id: 2, cmd: 'mute', value: true });
    assert.equal(await activeId(), 3);
    assert.ok(await target.locator('.cross').isVisible());
    assert.equal(await target.getAttribute('aria-pressed'), 'true');
    assert.equal(await page.evaluate(() => mediaId), null);
    await target.press('Enter');
    assert.deepEqual(await latest(), { op: 'media', id: 2, cmd: 'mute', value: false });
    assert.equal(await page.evaluate(() => tabs[1].volume), 37);
    await page.click('[data-act="branch:1"]');
    await target.click();
    assert.ok(await target.isVisible());
    await page.evaluate(() => receive({ event: 'load', id: 2, busy: false }));
    assert.deepEqual(await latest(), { op: 'media', id: 2, cmd: 'volume', value: 0.37, muted: true });
    await target.click({ button: 'right' });
    const state = await page.evaluate(() => calls.filter((c) => c.op === 'card' && c.live).at(-1).live);
    assert.deepEqual([state.id, state.volume, state.prior], [2, 0, 37]);
    const card = await browser.newPage();
    await card.addInitScript(() => {
      window.ipc = { postMessage: (s) => (window.cmd = JSON.parse(s)) };
    });
    await card.goto(pathToFileURL(process.cwd() + '/ui/card.html').href);
    await card.evaluate((live) => paint(['title', 'detail', '', false, live]), state);
    await card.click('#mute');
    const cmd = await card.evaluate(() => window.cmd);
    assert.equal(cmd.value, 37);
    await page.evaluate((m) => receive({ ...m, event: 'mix' }), cmd);
    await card.close();
    assert.deepEqual(await latest(), { op: 'media', id: 2, cmd: 'mute', value: false });
    await page.click('#collapse button');
    await rail.click();
    assert.equal(await activeId(), 3);
    assert.equal(await rail.getAttribute('aria-pressed'), 'true');
    await page.evaluate(() => receive({ event: 'audio', id: 2, playing: false }));
    await rail.click();
    assert.equal(await rail.count(), 0);

    await page.evaluate(() => {
      prefs.compact = false;
      style();
      receive({ event: 'audio', id: 2, playing: true });
      moveTab(tabs[1], tabs[0]);
      tabs[0].group.folded = true;
      refreshTabList();
    });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.waitForTimeout(350);
    assert.equal(await target.evaluate((el) => el.getAnimations({ subtree: true }).length), 0);
    await target.click();
    assert.deepEqual(await latest(), { op: 'media', id: 2, cmd: 'mute', value: true });
    assert.equal(await activeId(), 3);
    assert.ok(await page.evaluate(() => tabs[0].group.folded));
    assert.deepEqual(errors, []);
    console.log('Speaker controls, slider, folded branches, folders, compact rail and reload passed');
  } finally {
    await browser.close();
  }
})();
