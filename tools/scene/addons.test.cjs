const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
(async () => {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    const p = await browser.newPage({ viewport: { width: 1250, height: 800 } });
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    p.setDefaultTimeout(4500);
    await p.addInitScript(() => {
      window.calls = [];
      window.ipc = { postMessage: (s) => calls.push(JSON.parse(s)) };
    });
    const id = 'a'.repeat(32);
    const list = [
      { name: 'Dark Reader', id, canPrivate: true, popup: true },
      { name: 'Тихое чтение', id: 'b'.repeat(32), popup: false, canPrivate: true },
    ];
    const init = async (pinned = []) => {
      await p.goto(pathToFileURL(process.cwd() + '/ui/index.html').href);
      await p.evaluate(
        ({ list, pinned }) => {
          receive({
            event: 'init',
            prefs: { done: true, autoSidebar: false, private: false, compact: false, motion: false, pinned },
          });
          receive({ event: 'installed', list });
        },
        { list, pinned },
      );
    };
    const click = (a) =>
      p
        .locator('[data-act="' + a + '"]:visible')
        .first()
        .click();
    await init();
    await click('addons');
    await click('pinAddon:' + id);
    const saved = await p.evaluate(() => calls.filter((x) => x.op === 'save').at(-1).prefs.pinned);
    assert.deepEqual(saved, [id]);
    await p.screenshot({ path: 'target/addons96.png' });
    await init(saved);
    await p.screenshot({ path: 'target/side96.png' });
    await click('launchAddon:' + id);
    assert.equal(await p.evaluate(() => calls.at(-1).extension), id);
    await click('addons');
    await click('privateAddon:' + id);
    assert.ok(await p.evaluate(() => !calls.some((x) => x.op === 'allowAddon')));
    await click('approveAddon:' + id);
    assert.equal(await p.evaluate(() => calls.at(-1).allowed), true);
    list[0].allowed = true;
    await p.evaluate((list) => {
      receive({ event: 'addonChanged' });
      receive({ event: 'installed', list });
    }, list);
    await click('tempInfo');
    await click('newTemp');
    assert.ok(await p.evaluate(() => active.private && active.temporary));
    await click('launchAddon:' + id);
    assert.equal(await p.evaluate(() => calls.at(-1).temporary), true);
    await p.evaluate(() => closeTab(active));
    await click('addons');
    await click('privateAddon:' + id);
    assert.equal(await p.evaluate(() => calls.at(-1).allowed), false);
    await p.evaluate(() => {
      hide();
      receive({ event: 'installed', list: [] });
    });
    assert.equal(await p.locator('#pins button').count(), 0);
    assert.deepEqual(errors, []);
    console.log('Pin, restart, permission, temporary popup, revoke, removal passed');
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
