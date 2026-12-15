const { chromium } = require('playwright-core');
(async () => {
  const browser = await chromium.launch({
    channel: 'msedge',
    headless: true,
    args: ['--enable-unsafe-swiftshader'],
  });
  try {
    const page = await browser.newPage({ viewport: { width: 1250, height: 850 } });
    page.on('pageerror', (err) => console.log(err.message));
    page.on('console', (e) => {
      if (e.type() === 'error') console.log(e.text().slice(0, 200));
    });
    await page.addInitScript(() =>
      localStorage.setItem('webify', JSON.stringify({ done: true, wall: 4, compact: true })),
    );
    await page.goto(require('url').pathToFileURL(process.cwd() + '/ui/index.html').href);
    await page.mouse.move(350, 480);
    await page.waitForTimeout(2100);
    await page.screenshot({ path: 'target/home6.png', clip: { x: 295, y: 160, width: 733, height: 500 } });
    for (const k of process.argv.slice(2)) {
      await page.evaluate((k) => act(k), k);
      await page.waitForTimeout(600);
      await page.screenshot({ path: 'target/' + k + '6.png' });
    }
    await page.setViewportSize({ width: 760, height: 520 });
    for (const k of ['settings', 'store', 'account', 'vpn']) {
      await page.evaluate((k) => act(k), k);
      await page.waitForTimeout(380);
      const spill = await page.locator('.sheet').evaluate((el) => el.scrollWidth - el.clientWidth);
      console.log('horizontal overflow', k, spill);
    }
    await page.evaluate(() => hide());
    await page.waitForTimeout(1500);
    await page.screenshot({ path: 'target/small6.png' });
  } finally {
    await browser.close();
  }
})();
