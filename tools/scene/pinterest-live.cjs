const { chromium } = require('playwright-core');
(async () => {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1250, height: 840 }, locale: 'ru-RU' });
    await page.addInitScript({ path: 'ui/pinterest.js' });
    page.on('console', (e) => {
      if (e.text().includes('inline style')) console.log(e.text().slice(0, 100));
    });
    const res = await page.goto('https://www.pinterest.com/ideas/', {
      waitUntil: 'domcontentloaded',
      timeout: 25000,
    });
    await page.waitForTimeout(3800);
    console.log(res.status(), page.url(), await page.title());
    const snap = async (key) => {
      await page.screenshot({ path: 'target/' + key + '.png', timeout: 8000 });
      console.log(
        await page.evaluate(() => [
          document.querySelectorAll('img').length,
          document.querySelectorAll('a[href*="/pin/"]').length,
          [...getComputedStyle(document.body)].filter((s) => s.startsWith('--color-background')).slice(0, 30),
          [...document.querySelectorAll('[data-test-id]')].slice(0, 20).map((el) => el.dataset.testId),
        ]),
      );
    };
    await snap(process.argv[2] || 'ideas');
    const next = await page
      .locator('a[href*="/ideas/"][href*="/1"],a[href*="/ideas/"][href*="/9"],a[href*="/pin/"]')
      .first()
      .getAttribute('href', { timeout: 3000 })
      .catch(() => null);
    if (next) {
      const url = new URL(next, page.url());
      if (url.hostname.endsWith('.pinterest.com')) {
        console.log(url.href);
        await page.goto(url.href, { waitUntil: 'domcontentloaded' });
        await page.waitForTimeout(3500);
        await snap((process.argv[2] || 'ideas') + '-pins');
      }
    }
  } finally {
    await browser.close();
  }
})();
