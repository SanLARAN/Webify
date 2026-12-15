'use strict';
const fs = require('node:fs'),
  path = require('node:path');
const dir = path.resolve(process.argv[2], 'resources/app/main');
const read = (f) => fs.readFileSync(path.join(dir, f), 'utf8');
const main = read('main.js'),
  cloud = read('cloud.js');
if (main.includes("require('./logify')")) {
  const file = path.join(dir, 'logify.js');
  const previous = fs.readFileSync(file);
  const next = fs.readFileSync(path.join(__dirname, 'logify.js'));
  if (previous.equals(next)) process.exit(0);
  const hash = require('node:crypto').createHash('sha256').update(previous).digest('hex');
  if (hash !== '232e15849ae7b4e9388cde8bf59a8ba60905984f4510a50ecaf1328e39ed2337')
    throw Error('Logify has local changes. Update stopped.');
  new (require('node:vm').Script)(next.toString());
  const backup = file + '.backup-' + Date.now();
  fs.copyFileSync(file, backup, fs.constants.COPYFILE_EXCL);
  const staging = file + '.new';
  fs.writeFileSync(staging, next, { flag: 'wx' });
  fs.renameSync(staging, file);
  console.log('Logify updated. Backup:', backup);
  process.exit(0);
}
function edit(s, from, to) {
  if (s.split(from).length !== 2) throw Error('Unsupported Justify version: ' + from);
  return s.replace(from, to);
}
let updated = edit(
  main,
  'if (!app.requestSingleInstanceLock()) {',
  `const logify = require('./logify');
const webifyRequest = logify.requestFrom(process.argv);
const handleWebify = request => {
  if (!request) return;
  if (win && !win.isDestroyed()) {
    if (win.isMinimized()) win.restore();
    win.show();
    win.focus();
  }
  logify.connect(request,win,require('./cloud'),require('electron').dialog);
};
if (!app.requestSingleInstanceLock({webifyRequest})) {`,
);
updated = edit(
  updated,
  "app.on('second-instance', () => {",
  `app.on('second-instance', (_event, _args, _cwd, data) => {
    if (data?.webifyRequest) { handleWebify(data.webifyRequest); return; }`,
);
updated = edit(
  updated,
  '    try { remote.init(); }',
  `    handleWebify(webifyRequest);
    try { remote.init(); }`,
);
let cloudNext = edit(
  cloud,
  'module.exports = { init, state,',
  `// Logify limits delegated operations to identity confirmation and Store submission.
async function checkLogify(owner) {
  if (acc?.user.id !== owner) throw Error('Account changed');
  const current = await call('/auth/v1/user', {method:'GET'});
  if (current?.id !== owner || acc?.user.id !== owner) throw Error('Account changed');
}
async function submitLogify(owner, body) {
  await checkLogify(owner);
  if (acc?.user.id !== owner) throw Error('Account changed');
  return call('/rest/v1/webify_extensions', {body});
}
module.exports = { checkLogify, submitLogify, init, state,`,
);
const moduleCode = fs.readFileSync(path.join(__dirname, 'logify.js'), 'utf8');
for (const code of [updated, cloudNext, moduleCode]) new (require('node:vm').Script)(code);
const backup = path.join(dir, 'logify-backup-' + Date.now());
fs.mkdirSync(backup);
for (const f of ['cloud.js', 'main.js']) fs.copyFileSync(path.join(dir, f), path.join(backup, f));
fs.writeFileSync(path.join(dir, 'logify.js'), moduleCode, { flag: 'wx' });
try {
  fs.writeFileSync(path.join(dir, 'cloud.js'), cloudNext);
  fs.writeFileSync(path.join(dir, 'main.js'), updated);
} catch (e) {
  for (const f of ['cloud.js', 'main.js']) fs.copyFileSync(path.join(backup, f), path.join(dir, f));
  throw e;
}
console.log('Logify installed. Backup:', backup);
