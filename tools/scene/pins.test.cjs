const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');
(async () => {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 980, height: 600 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript(() => {
      window.ipc = { postMessage: (s) => (window.last = JSON.parse(s)) };
      const orig = Element.prototype.attachShadow;
      Element.prototype.attachShadow = function (o) {
        return orig.call(this, { mode: 'open' });
      };
    });
    await page.addInitScript({ path: 'ui/pinterest.js' });
    const pin = (id) =>
      `<div data-test-id="pin" style="position:relative"><a href="/pin/${id}/"><img width="220" height="300" src="https://i.pinimg.com/736x/${id}.png" alt="Pin ${id}"></a><button aria-label="Save" onclick="window.saved=true">Save</button></div>`;
    await page.route('**/*', (route) =>
      route.request().resourceType() === 'image'
        ? route.fulfill({ path: 'ui/yste.png', contentType: 'image/png' })
        : route.fulfill({
            contentType: 'text/html',
            body: '<main style="display:flex;gap:12px">' + pin(11) + pin(12) + '</main>',
          }),
    );
    await page.goto('https://www.pinterest.com/');
    page.setDefaultTimeout(3000);
    const pick = async (i) =>
      page
        .locator('img')
        .nth(i)
        .click({ modifiers: ['Alt'] });
    assert.equal(
      await page.evaluate(() => getComputedStyle(document.body).backgroundColor),
      'rgb(12, 12, 14)',
    );
    await pick(0);
    await page.locator('#board').click();
    assert.ok(await page.evaluate(() => window.saved));
    await pick(1);
    assert.equal(await page.locator('[data-webify-picked]').count(), 2);
    await page.screenshot({ path: 'target/pins-selection.png' });
    const link = page.locator('a').first();
    await link.evaluate((a) => (a.href = '/pin/15/'));
    await page.waitForFunction(() => document.querySelectorAll('[data-webify-picked]').length === 1);
    await link.evaluate((a) => (a.href = '/pin/11/'));
    await page.waitForFunction(() => document.querySelectorAll('[data-webify-picked]').length === 2);
    await page.locator('#save').click();
    assert.deepEqual(await page.evaluate(() => window.last.items.map((i) => i.id)), ['11', '12']);
    await page.locator('#download').click();
    assert.equal(await page.evaluate(() => window.last.pins), 'download');
    await pick(0);
    assert.equal(await page.locator('[data-webify-picked]').count(), 1);
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('[data-webify-picked]').count(), 0);
    await page.goto('https://notpinterest.com/');
    assert.equal(await page.evaluate(() => document.adoptedStyleSheets.length), 0);
    assert.deepEqual(errors, []);
    console.log('Pinterest fixture passed');
  } finally {
    await browser.close();
  }
})();
