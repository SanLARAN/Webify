const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const fs = require('node:fs');
const path = require('node:path');
(async () => {
  const browser = await chromium.launch({ channel: 'msedge', args: ['--enable-unsafe-swiftshader'] });
  try {
    const dir = path.resolve('target/setup/preview');
    fs.mkdirSync(dir, { recursive: true });
    for (const file of ['index.html', 'setup.css', 'setup.js', 'portrait.png'])
      fs.copyFileSync(path.resolve('installer/site', file), path.join(dir, file));
    fs.copyFileSync('target/setup/yste.js', path.join(dir, 'yste.js'));
    const p = await browser.newPage({ viewport: { width: 852, height: 570 } });
    p.setDefaultTimeout(5000);
    const errors = [];
    p.on('pageerror', (err) => errors.push(err.message));
    await p.addInitScript(() => {
      window.calls = [];
      window.ipc = { postMessage: (s) => calls.push(JSON.parse(s)) };
    });
    const data = {
      event: 'ready',
      size: 46,
      path: 'C:\\Users\\Alex\\AppData\\Local\\Programs\\Webify',
      version: '0.9.9',
    };
    const send = (ev) => p.evaluate((m) => receive(m), ev);
    const last = () => p.evaluate(() => calls.at(-1));
    const shot = async (n) => {
      await p.waitForTimeout(425);
      await p.screenshot({ path: 'target/' + n + '.png' });
      assert.ok(
        await p.evaluate(() => {
          const screen = document.querySelector('main').getBoundingClientRect();
          return (
            screen.top >= 0 &&
            screen.bottom <= innerHeight + 1 &&
            screen.left > 0 &&
            screen.right < innerWidth
          );
        }),
      );
    };
    await p.goto(pathToFileURL(path.join(dir, 'index.html')).href);
    assert.deepEqual(await last(), { op: 'ready' });
    await send(data);
    await p.locator('#mascot.ready').waitFor();
    await p.mouse.move(830, 492);
    await shot('SetupMotion');
    await p.emulateMedia({ reducedMotion: 'reduce' });
    await shot('Webify-Setup');
    await p.click('#choose');
    assert.equal((await last()).op, 'choose');
    await send({ event: 'folder', path: 'D:\\Тест Webify\\Webify' });
    assert.equal(await p.textContent('#path'), 'D:\\Тест Webify\\Webify');
    await p.focus('#desktop');
    await p.keyboard.press('Space');
    await p.click('#local');
    await p.click('#go');
    assert.deepEqual(await last(), { op: 'install', chat: true, desktop: false, menu: true });
    await send({ event: 'error', title: 'Папка занята', text: 'Выберите другую папку.' });
    await p.click('#secondary');
    assert.equal(await p.locator('#desktop').isChecked(), false);
    await p.click('#go');
    await send({
      event: 'progress',
      title: 'Normal',
      chat: true,
      text: '1585 из 2504 МБ · локальный чат',
      percent: 63,
    });
    await shot('SetupProgress');
    assert.equal(await p.locator('.track').getAttribute('aria-valuenow'), '63');
    await p.click('#go');
    assert.equal((await last()).op, 'skip');
    await send({ event: 'done', chatReady: false });
    await shot('SetupInstalled');
    await p.click('#go');
    assert.equal((await last()).op, 'launch');
    await p.setViewportSize({ width: 540, height: 460 });
    await send({ ...data, installed: true });
    await shot('SetupFound');
    await p.click('#secondary');
    assert.equal((await last()).chat, true);
    await send({
      event: 'error',
      installed: true,
      chat: true,
      title: 'Не удалось добавить чат',
      text: 'Проверьте подключение к интернету.',
    });
    await shot('SetupOffline');
    await p.click('#secondary');
    assert.equal((await last()).op, 'launch');
    await send({ ...data, chatReady: true });
    await shot('SetupSmall');
    assert.ok(await p.isDisabled('#chat'));
    assert.equal(await p.evaluate(() => document.querySelector('#mascot img').naturalWidth), 620);
    assert.deepEqual(errors, []);
    console.log(
      'Setup UI: Yste, paths, optional components, keyboard, progress, retry, skip and launch passed',
    );
  } finally {
    await browser.close();
  }
})();
