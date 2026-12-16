const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync('ui/app.js', 'utf8');
const env = {
  URL,
  note: () => {},
  vpn: 'Test',
  prefs: { engine: 'Google', exceptions: [{ host: 'max.ru', on: true }] },
  engines: { Google: 'https://www.google.com/search?q=' },
};
for (const name of ['direct', 'target']) {
  const start = source.indexOf('function ' + name + '(');
  const end = source.indexOf('\nfunction ', start + 1);
  vm.runInNewContext(source.slice(start, end), env);
}
test('Direct rules are limited to the exact host and its children', () => {
  for (const h of ['max.ru', 'chat.max.ru', 'a.b.max.ru', 'MAX.RU'])
    assert.equal(env.direct('https://' + h), true);
  for (const h of ['notmax.ru', 'max.ru.example.com', 'example.com/max.ru'])
    assert.equal(env.direct('https://' + h), false);
  env.prefs.exceptions[0].on = false;
  assert.equal(env.direct('https://max.ru'), false);
});
test('Use HTTPS by default and separate addresses from search terms', () => {
  assert.equal(env.target('example.org'), 'https://example.org/');
  assert.equal(env.target('localhost:8080'), 'http://localhost:8080/');
  assert.equal(env.target('a b'), env.engines.Google + 'a%20b');
  assert.equal(env.target('vless://test@example.org:443'), '');
  assert.equal(env.target('javascript:alert(1)'), '');
});

test('Tabs join a folder, move between folders and detach without losing their state', () => {
  const ctx = {};
  vm.runInNewContext(fs.readFileSync('ui/workspace.js', 'utf8'), ctx);
  const a = { id: 1, private: true },
    b = { id: 2 },
    c = { id: 3 },
    d = { id: 4 };
  ctx.tabs = [a, b, c, d];
  ctx.moveTab(a, b);
  assert.equal(a.group, b.group);
  assert.equal(a.group.name, 'Папка 1');
  ctx.moveTab(c, d);
  ctx.moveTab(a, c);
  assert.notEqual(a.group, b.group);
  assert.equal(a.group, d.group);
  ctx.moveTab(a, null);
  assert.equal(a.group, undefined);
  assert.equal(a.private, true);
});
