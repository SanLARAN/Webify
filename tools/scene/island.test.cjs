const assert = require('node:assert/strict');
const { chromium } = require('playwright-core');
const { pathToFileURL } = require('node:url');
(async () => {
  const browser = await chromium.launch({
    channel: 'msedge',
    headless: true,
    args: ['--enable-unsafe-swiftshader'],
  });
  const errors = [];
  try {
    const p = await browser.newPage({ viewport: { width: 1440, height: 940 } });
    p.setDefaultTimeout(13000);
    p.on('pageerror', (err) => errors.push(err.message));
    p.on('console', (e) => {
      if (e.type() === 'error' || e.text().includes('Island scene unavailable'))
        errors.push(e.text().slice(0, 250));
    });
    await p.addInitScript(() => {
      window.calls = [];
      window.ipc = { postMessage: (s) => calls.push(JSON.parse(s)) };
      // Count only frames and ripple uniforms sent to the island's real WebGL context.
      window.draws = window.rings = 0;
      const gl = WebGL2RenderingContext.prototype,
        draw = gl.drawElements,
        vec = gl.uniform4fv;
      gl.drawElements = function (...args) {
        if (this.canvas.id === 'island') draws++;
        return draw.apply(this, args);
      };
      gl.uniform4fv = function (loc, value, ...args) {
        if (this.canvas.id === 'island' && value?.length === 28 && value.some((v, i) => i % 4 === 3 && v > 0))
          rings++;
        return vec.call(this, loc, value, ...args);
      };
    });
    const url = pathToFileURL(process.cwd() + '/ui/index.html').href;
    await p.goto(url);
    await p.evaluate(() =>
      receive({
        event: 'init',
        prefs: {
          done: true,
          theme: 'dark',
          private: false,
          compact: true,
          wall: 4,
          motion: false,
          colorful: true,
        },
      }),
    );
    await p.click('#caption');
    await p.click('[data-act="wall:7"]');
    assert.equal(await p.evaluate(() => calls.filter((m) => m.op === 'save').at(-1).prefs.wall), 7);
    await p.waitForSelector('#island.ready');
    assert.equal(await p.locator('#orbit').isVisible(), false);
    await p.waitForTimeout(1000);
    const shot = async (n) => p.screenshot({ path: 'target/' + n + '.png' });
    await shot('island93');
    const still = async () => {
      await p.waitForTimeout(380);
      const n = await p.evaluate(() => draws);
      assert.ok(n > 0);
      await p.waitForTimeout(320);
      assert.equal(await p.evaluate(() => draws), n);
    };
    await still();
    const prior = await p.evaluate(() => draws);
    await p.evaluate(() => (document.getElementById('clock').textContent = '23:58'));
    await p.waitForFunction((count) => draws > count, prior);
    await p.evaluate(() => clock());
    await p.setViewportSize({ width: 850, height: 565 });
    await p.waitForTimeout(520);
    await shot('compact93');
    await p.evaluate(() => {
      prefs.motion = true;
      style();
    });
    await p.mouse.move(132, 274);
    await p.mouse.click(144, 240);
    await p.waitForFunction(() => rings > 0);
    await p.waitForTimeout(520);
    await shot('ripples93');
    await p.emulateMedia({ reducedMotion: 'reduce' });
    await still();
    await p.click('#engine');
    await p.locator('#providers [data-act="engine:Google"]').click();
    await p.evaluate(() => {
      prefs.clock = false;
      prefs.mascot = false;
      prefs.tiles = false;
      style();
    });
    await p.waitForTimeout(440);
    await shot('quiet93');
    assert.equal(await p.locator('#clock').isVisible(), false);
    await p.evaluate(() => {
      prefs.clock = true;
      prefs.mascot = true;
      prefs.tiles = true;
      style();
    });
    await p.setViewportSize({ width: 1180, height: 740 });
    await p.evaluate(() => act('collapse'));
    await p.waitForTimeout(450);
    await shot('wideRail93');
    await p.evaluate(() => act('store'));
    await p.click('[data-act="market:chrome"]');
    for (const host of ['consent.google.com', 'chromewebstore.google.com']) {
      await p.evaluate(
        (h) => receive({ id: 900000000, event: 'load', url: 'https://' + h + '/', busy: false }),
        host,
      );
      assert.equal(await p.textContent('#storeHost'), host);
    }
    await p.keyboard.press('Escape');
    await p.fill('#query', 'море и песок');
    await p.press('#query', 'Enter');
    assert.equal(
      await p.evaluate(() => new URL(calls.filter((c) => c.op === 'open').at(-1).url).searchParams.get('q')),
      'море и песок',
    );
    await p.evaluate(() => {
      newTab();
      act('wall:4');
    });
    assert.equal(await p.locator('#island').isVisible(), false);
    assert.ok(await p.locator('#orbit').isVisible());
    await p.evaluate(() => {
      hide();
      act('wall:7');
      hide();
    });
    await p.waitForSelector('#island.ready');
    await p.setViewportSize({ width: 2560, height: 1390 });
    await p.waitForTimeout(720);
    await shot('large93');
    await p.addInitScript(() => {
      const old = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (...args) {
        if (this.id === 'island') return null;
        return old.apply(this, args);
      };
    });
    // A renderer error is expected for only the intentionally disabled canvas.
    assert.deepEqual(errors, []);
    await p.goto(url);
    await p.evaluate(() => receive({ event: 'init', prefs: { done: true, wall: 7, motion: false } }));
    await p.waitForTimeout(300);
    assert.equal(await p.locator('#island.ready').count(), 0);
    assert.equal(await p.locator('#hero').evaluate((el) => getComputedStyle(el).opacity), '1');
    assert.ok(await p.locator('#query').isVisible());
    console.log('Island, interaction, motion, search, store hosts, fallback passed');
  } finally {
    await browser.close();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
