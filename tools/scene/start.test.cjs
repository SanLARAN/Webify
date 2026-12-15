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
    const page = await browser.newPage({ viewport: { width: 1180, height: 740 } });
    page.setDefaultTimeout(5000);
    const errors = [];
    page.on('pageerror', (e) => {
      errors.push(e.message);
      console.error(e.message);
    });
    page.on('console', (e) => {
      if (e.type() === 'error') {
        errors.push(e.text().slice(0, 200));
        console.error(errors.at(-1));
      }
    });
    await page.addInitScript(() => {
      window.calls = [];
      window.ipc = { postMessage: (s) => calls.push(JSON.parse(s)) };
    });
    await page.goto(pathToFileURL(process.cwd() + '/ui/index.html').href);
    await page.evaluate(() => receive({ event: 'init', prefs: { compact: true } }));
    const snap = async (name, delay = 600) => {
      await page.waitForTimeout(delay);
      await page.screenshot({ path: 'target/' + name + '.png' });
    };
    const click = (a) =>
      page
        .locator('#panel [data-act="' + a + '"]')
        .first()
        .click();
    await snap('welcome8', 2000);
    assert.equal(await page.locator('#arrival canvas').count(), 1);
    await click('step:1');
    await click('wall:6');
    await snap('themes8');
    await click('step:2');
    await click('engine:Google');
    await click('step:3');
    await click('import');
    await page.evaluate(() =>
      receive({ event: 'sources', list: [{ key: 'Test', marks: true, history: true }] }),
    );
    await click('transfer');
    assert.equal(await page.evaluate(() => calls.find((c) => c.op === 'transfer').keepMarks), true);
    await page.evaluate(() => {
      const item = { url: 'https://example.org/', name: 'Example' };
      receive({
        event: 'transferred',
        marks: [item, item],
        history: [item],
        keepMarks: true,
        links: true,
        warnings: [],
      });
    });
    assert.deepEqual(
      await page.evaluate(() => [prefs.bookmarks.length, historyItems.length, prefs.links.length]),
      [1, 1, 6],
    );
    await click('returnSetup');
    await click('account');
    await page.keyboard.press('Escape');
    await click('dismiss');
    await page.mouse.click(220, 280);
    await snap('glyphs8', 800);
    assert.ok(await page.evaluate(() => !!document.querySelector('#scene').getContext('webgl')));
    assert.ok(await page.evaluate(() => prefs.done));
    for (const id of ['url', 'query']) {
      const input = page.locator('#' + id);
      await input.fill('кошка & Pinterest +');
      await input.press('Enter');
      assert.equal(
        await page.evaluate(() =>
          new URL(calls.filter((c) => c.op === 'open').at(-1).url).searchParams.get('q'),
        ),
        'кошка & Pinterest +',
      );
      assert.equal(await page.evaluate(() => prefs.bookmarks.length), 1);
      await page.evaluate(() =>
        receive({ event: 'nav', id: active.id, url: 'https://www.google.com/sorry/index?continue=test' }),
      );
      await page.locator('[data-act=retrySearch]').click();
      await click('retry:Яндекс');
      assert.equal(
        await page.evaluate(() =>
          new URL(calls.filter((c) => c.op === 'open').at(-1).url).searchParams.get('text'),
        ),
        'кошка & Pinterest +',
      );
      await page.evaluate(() => act('private'));
      assert.ok(await page.locator('#home').isHidden());
      assert.equal(await page.locator('#coveredSite').textContent(), 'yandex.ru');
      await page.evaluate(() => {
        hide();
        act('home');
      });
    }
    await page.evaluate(() => {
      act('wall:2');
      hide();
    });
    await snap('polar8', 1300);
    await page.evaluate(() => act('store'));
    await page.evaluate(() => receive({ event: 'catalog', list: [], request: catalogRequest, offset: 0 }));
    await snap('catalog8');
    assert.equal(await page.locator('#results article').count(), 6);
    await page.fill('#marketTerm', 'код');
    await page.press('#marketTerm', 'Enter');
    assert.equal(await page.locator('#results article').count(), 1);
    await page.evaluate(() => {
      const result = { event: 'catalog', list: [{ name: 'Код', description: 'D', version: '1' }], offset: 0 };
      receive({ ...result, request: catalogRequest });
      receive({ ...result, list: [], request: catalogRequest - 1 });
    });
    assert.equal(await page.locator('#results article').count(), 2);
    await click('category:Сообщество');
    assert.equal(await page.locator('#results article').count(), 1);
    await page.setViewportSize({ width: 760, height: 520 });
    for (const screen of ['settings', 'store', 'account', 'vpn']) {
      await page.evaluate((k) => act(k), screen);
      await page.waitForTimeout(360);
      assert.ok(
        await page.locator('.sheet').evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
        screen + ' overflow',
      );
    }
    await page.evaluate(() => setup(1));
    await snap('small8');
    assert.deepEqual(errors, []);
    console.log('OK: setup, themes, migration, both searches, fallback, privacy, store and narrow layout');
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
