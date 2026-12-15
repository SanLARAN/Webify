// Offline release signing. Never publish .release/ or move the signing key into dist.
const fs = require('node:fs'),
  crypto = require('node:crypto');
const file = '.release/webify-ed25519.pem';
const pub = 'src/release.pub';
if (process.argv[2] === 'init') {
  if (fs.existsSync(file) || fs.existsSync(pub)) throw Error('Release identity already exists');
  const keys = crypto.generateKeyPairSync('ed25519');
  fs.mkdirSync('.release', { recursive: true, mode: 0o700 });
  fs.writeFileSync(file, keys.privateKey.export({ format: 'pem', type: 'pkcs8' }), {
    mode: 0o600,
    flag: 'wx',
  });
  fs.writeFileSync(pub, keys.publicKey.export({ format: 'der', type: 'spki' }).subarray(-32), { flag: 'wx' });
} else {
  const version = fs.readFileSync('Cargo.toml', 'utf8').match(/^version = "([^"]+)"/m)[1];
  const exe = fs.readFileSync('dist/Webify-' + version.split('.').slice(0, 2).join('.') + '/Webify.exe');
  const payload = Buffer.concat([Buffer.from('Webify ' + version + '\n'), exe]);
  const key = crypto.createPrivateKey(fs.readFileSync(file));
  const sig = crypto.sign(null, payload, key);
  if (
    !crypto
      .createPublicKey(key)
      .export({ format: 'der', type: 'spki' })
      .subarray(-32)
      .equals(fs.readFileSync(pub)) ||
    !crypto.verify(null, payload, crypto.createPublicKey(key), sig)
  )
    throw Error('Signing key mismatch');
  fs.writeFileSync('dist/Webify.exe.sig', sig);
  console.log('Verified Webify ' + version);
}
