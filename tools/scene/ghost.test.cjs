const { chromium } = require('playwright-core');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');

(async () => {
  const browser = await chromium.launch({ channel: 'msedge', args: ['--enable-unsafe-swiftshader'] });
  try {
    const page = await browser.newPage({
      viewport: { width: 1290, height: 850 },
      reducedMotion: 'no-preference',
    });
    page.setDefaultTimeout(5000);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript(() => (window.ipc = { postMessage() {} }));
    await page.goto(pathToFileURL(process.cwd() + '/ui/index.html').href);
    await page.evaluate(() => {
      receive({
        event: 'init',
        prefs: { done: true, autoSidebar: false, private: false, compact: false, wall: 7, motion: true, theme: 'dark' },
      });
      newTab('https://example.org/', true);
      receive({ event: 'title', id: active.id, title: 'Пример сайта' });
      const c = document.createElement('canvas');
      c.width = c.height = 20;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#ff3945';
      ctx.fillRect(0, 0, 20, 20);
      receive({ event: 'favicon', id: active.id, data: c.toDataURL().split(',')[1] });
      receive({ event: 'audio', id: active.id, playing: true });
      newTab('', true, null, true);
      newTab('', true);
    });
    await page.mouse.move(900, 480);
    await page.waitForTimeout(500);
    const shot = (name, width) =>
      page.screenshot({ path: 'target/ghost-' + name + '.png', clip: { x: 0, y: 0, width, height: 610 } });
    await shot('tabs', 322);
    for (const root of ['#tabs', '#railTabs']) {
      assert.equal(await page.locator(root + ' .specter').count(), 2);
      assert.equal(await page.locator(root + ' .tempMark').count(), 1);
      assert.equal(await page.locator(root + ' .solo').count(), 1);
      assert.equal(await page.locator(root + ' [data-item="2"] img').count(), 1);
      assert.equal(await page.locator(root + ' [data-act="mute:2"]').count(), 1);
    }
    assert.ok(await page.locator('#actions .specter').isVisible());
    const ghost = page.locator('#tabs .solo .specter');
    await ghost.evaluate(async (el) => {
      const image = new Image();
      image.src = getComputedStyle(el, '::before').backgroundImage.slice(5, -2);
      await image.decode();
      if (image.height !== 65 * image.width) throw Error('Bad mesh sprite');
    });
    const frames = await ghost.evaluate((el) => {
      const animations = el.getAnimations({ subtree: true });
      for (const a of animations) {
        a.pause();
        a.effect.updateTiming({ delay: 0 });
      }
      return [0, 1100, 3264].map((t) => {
        for (const a of animations) a.currentTime = t;
        return [
          getComputedStyle(el, '::before').backgroundPosition,
          getComputedStyle(el.querySelector('.glance')).transform,
          getComputedStyle(el.querySelector('.blink')).transform,
        ];
      });
    });
    assert.notEqual(frames[0][0], frames[1][0]);
    assert.notEqual(frames[0][1], frames[1][1]);
    assert.notEqual(frames[0][2], frames[2][2]);
    await page.click('#collapse button');
    await page.waitForTimeout(550);
    await shot('rail', 80);
    const small = page.locator('#railTabs .solo .specter');
    assert.ok(await small.isVisible());
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const animated = (el) => el.getAnimations({ subtree: true }).length;
    assert.equal(await small.evaluate(animated), 0);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    assert.equal(await small.evaluate(animated), 4);
    await page.evaluate(() => (document.documentElement.dataset.motion = 'off'));
    assert.equal(await small.evaluate(animated), 0);
    assert.deepEqual(errors, []);
    console.log('Private tab ghosts, mesh, motion controls and both sidebar layouts passed');
  } finally {
    await browser.close();
  }
})();
