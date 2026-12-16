const { chromium } = require('playwright-core');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
(async () => {
  const browser = await chromium.launch({ channel: 'msedge', args: ['--enable-unsafe-swiftshader'] });
  try {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 900 },
      reducedMotion: 'no-preference',
    });
    page.setDefaultTimeout(7000);
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text().slice(0, 200));
    });
    await page.addInitScript(() => {
      window.calls = [];
      window.ipc = { postMessage: (s) => calls.push(JSON.parse(s)) };
      // Count water paints and the offscreen Yste pass without GPU readback.
      window.waterFrames = window.asciiFrames = 0;
      const clear = CanvasRenderingContext2D.prototype.clearRect;
      CanvasRenderingContext2D.prototype.clearRect = function (...args) {
        if (this.canvas.id === 'aquarium') waterFrames++;
        return clear.apply(this, args);
      };
      const viewport = WebGL2RenderingContext.prototype.viewport;
      WebGL2RenderingContext.prototype.viewport = function (...args) {
        if (this.canvas.id === 'companion' && args[2] === 86 && args[3] === 98) asciiFrames++;
        return viewport.apply(this, args);
      };
    });
    await page.goto(pathToFileURL(process.cwd() + '/ui/index.html').href);
    await page.evaluate(() =>
      receive({
        event: 'init',
        prefs: { done: true, compact: false, private: false, wall: 4, motion: true, theme: 'dark' },
      }),
    );
    const water = page.locator('#aquarium');
    const counts = () => page.evaluate(() => [waterFrames, asciiFrames]);
    assert.deepEqual(await counts(), [0, 0]);
    await page.click('#caption');
    await page.waitForSelector('[data-act="wall:8"] canvas');
    await page.click('[data-act="wall:8"]');
    await page.waitForFunction(() => waterFrames > 3 && asciiFrames > 3);
    assert.equal(await page.evaluate(() => calls.filter((c) => c.op === 'save').at(-1).prefs.wall), 8);
    await page.mouse.click(410, 180);
    await page.waitForTimeout(1250);
    await page.mouse.move(900, 480);
    await page.screenshot({ path: 'target/aquarium.png' });
    const before = await page.locator('#companion').screenshot();
    await page.locator('#companion').click();
    await page.waitForTimeout(290);
    assert.notDeepEqual(await page.locator('#companion').screenshot(), before);
    await page.setViewportSize({ width: 980, height: 700 });
    await page.waitForTimeout(470);
    assert.equal(await water.evaluate((c) => c.width === c.clientWidth), true);
    await page.screenshot({ path: 'target/aquarium-compact.png' });
    const paused = async () => {
      await page.waitForTimeout(350);
      const old = await counts();
      await page.waitForTimeout(330);
      assert.deepEqual(await counts(), old);
    };
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await paused();
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.evaluate(() => {
      prefs.motion = false;
      style();
    });
    await paused();
    await page.evaluate(() => {
      prefs.motion = true;
      style();
    });
    await page.click('#caption');
    await paused();
    await page.click('[data-act="wall:4"]');
    assert.ok(await water.isHidden());
    await paused();
    await page.click('#caption');
    await page.click('[data-act="wall:8"]');
    await page.fill('#query', 'example.com');
    await page.press('#query', 'Enter');
    await page.waitForFunction(() => document.querySelector('#aquarium').width === 0);
    await paused();
    const [frames, ascii] = await counts();
    await page.evaluate(() => newTab());
    await page.waitForFunction(([a, b]) => waterFrames > a + 1 && asciiFrames > b + 1, [frames, ascii]);
    assert.deepEqual(errors, []);
    console.log('Aquarium, ASCII Yste, motion preferences, picker, search and pause/resume passed');
  } finally {
    await browser.close();
  }
})();
