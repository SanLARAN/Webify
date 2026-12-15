const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function fixture() {
  const ctx = {
    user: null,
    hasJustify: false,
    panel: { querySelector: () => ({}) },
    ResizeObserver: class {
      observe() {}
    },
    icon: () => '',
    btn: () => '',
    action: (a) => a,
    line: (a) => a,
    dialog: (name, title, html) => {
      ctx.html = html;
    },
    prefs: { links: [] },
    historyItems: [],
    note: () => {},
    save: () => {},
    style: () => {},
  };
  const src = fs.readFileSync('ui/app.js', 'utf8');
  vm.runInNewContext(
    src.slice(src.indexOf('const esc ='), src.indexOf('const paths =')) +
      fs.readFileSync('ui/access.js', 'utf8'),
    ctx,
  );
  return ctx;
}
test('Logify chooses sign-in methods and escapes profile names', () => {
  const ctx = fixture();
  ctx.account();
  assert.match(ctx.html, /id="auth"/);
  assert.doesNotMatch(ctx.html, /data-act="justify"/);
  ctx.hasJustify = true;
  ctx.account();
  assert.match(ctx.html, /data-act="justify"/);
  ctx.user = { name: '<test>', linked: true };
  ctx.account();
  assert.match(ctx.html, /&lt;test&gt;/);
  assert.doesNotMatch(ctx.html, /name="password"/);
});
test('Import preserves existing shortcuts, limits counts and skips duplicates', () => {
  const ctx = fixture();
  const items = Array.from({ length: 400 }, (_, i) => ({ url: 'https://example.org/' + i }));
  ctx.prefs.links.push(items[0]);
  ctx.finishMigration({ kind: 'links', items });
  ctx.finishMigration({ kind: 'history', items });
  assert.equal(ctx.prefs.links.length, 7);
  assert.equal(ctx.prefs.links[1], items[1]);
  assert.equal(ctx.historyItems.length, 300);
  ctx.migration();
  assert.match(ctx.html, /migrate:passwords/);
  assert.match(ctx.html, /preferences/);
});
