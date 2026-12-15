const assert = require('node:assert/strict');
const { chromium } = require('playwright-core');
(async () => {
  const browser = await chromium.launch({
    channel: 'msedge',
    headless: true,
    args: ['--enable-unsafe-swiftshader'],
  });
  try {
    const page = await browser.newPage({ viewport: { width: 1250, height: 840 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript(() => {
      window.calls = [];
      window.ipc = { postMessage: (s) => calls.push(JSON.parse(s)) };
    });
    await page.goto(require('url').pathToFileURL(process.cwd() + '/ui/index.html').href);
    await page.evaluate(() => {
      receive({ event: 'init', prefs: { done: true, compact: true, theme: 'dark' } });
      go('https://example.org/missing');
      receive({ event: 'notFound', id: 1, url: 'https://example.org/stale' });
    });
    const scene = page.locator('#notFound');
    assert.equal(await scene.isVisible(), false);
    await page.evaluate(() => receive({ event: 'notFound', id: 1, url: 'https://example.org/missing' }));
    await page.locator('#lostCanvas.ready').waitFor({ timeout: 8000 });
    await page.waitForTimeout(2100);
    await page.screenshot({ path: 'target/lost.png' });
    assert.equal(await page.evaluate(() => calls.at(-1).cover), true);
    await page.evaluate(() => newTab());
    assert.equal(await scene.isVisible(), false);
    await page.evaluate(() => select(tabs[0]));
    assert.equal(await scene.isVisible(), true);
    await page.setViewportSize({ width: 760, height: 520 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.waitForTimeout(400);
    await page.screenshot({ path: 'target/lost-small.png' });
    await page.click('[data-act=original]');
    assert.equal(await scene.isVisible(), false);
    await page.evaluate(() => {
      receive({ event: 'notFound', id: 1, url: active.url });
      receive({ event: 'load', id: 1, url: active.url, busy: true });
    });
    assert.equal(await scene.isVisible(), false);
    assert.deepEqual(errors, []);
    console.log('404 UI passed');
  } finally {
    await browser.close();
  }
})();
