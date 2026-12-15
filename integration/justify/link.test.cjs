const test = require('node:test');
const assert = require('node:assert/strict');
const net = require('node:net');
const { once } = require('node:events');
const { createInterface } = require('node:readline');
const { createHash } = require('node:crypto');
const { connect, requestFrom } = require('./logify.js');
const nonce = 'a'.repeat(32);
test('Only explicit loopback request arguments are handled', () => {
  assert.equal(requestFrom(['--webify-link=40000:' + nonce]), '40000:' + nonce);
  assert.equal(requestFrom(['--webify-link=host:40000:' + nonce]), '');
  assert.equal(requestFrom(['--webify-link=4000:no']), '');
});
async function pair(t, loggedIn = true, response = 1, mode = '') {
  const server = net.createServer();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  let state = {
    loggedIn,
    user: { id: 'b51172ac-a318-432e-af1a-d2753a1c30d1' },
    profile: { handle: 'Тест' },
    access: 'no-session-data',
  };
  const sent = [],
    prompts = [];
  const accept = once(server, 'connection');
  const client = connect(
    server.address().port + ':' + nonce + mode,
    null,
    {
      state: () => state,
      checkLogify: async (id) => assert.equal(id, state.user.id),
      submitLogify: async (id, body) => sent.push(body),
    },
    {
      showMessageBox: async (opt) => {
        prompts.push(opt);
        return { response };
      },
    },
  );
  const [socket] = await accept;
  server.close();
  t.after(() => {
    socket.destroy();
    client.destroy();
  });
  const lines = createInterface({ input: socket })[Symbol.asyncIterator]();
  const read = async () => JSON.parse((await lines.next()).value);
  assert.deepEqual(await read(), { nonce });
  return { read, sent, prompts, socket, state };
}
test('Signed out player has no authority', async (t) => {
  const p = await pair(t, false);
  assert.deepEqual(await p.read(), { error: 'signed_out' });
  assert.equal(p.prompts.length, 0);
});
test('Refusal returns no profile', async (t) => {
  const p = await pair(t, true, 0);
  assert.deepEqual(await p.read(), { error: 'denied' });
  assert.equal(p.prompts[0].defaultId, 0);
});
test(
  'Only approved identity crosses the link, invalid package rejected, logout closes link',
  { timeout: 5000 },
  async (t) => {
    const p = await pair(t);
    assert.deepEqual(await p.read(), { id: p.state.user.id, name: 'Тест' });
    assert.match(p.prompts[0].detail, /AAAAAA/);
    const post = (obj) => p.socket.write(JSON.stringify(obj) + '\n');
    post({});
    assert.deepEqual(await p.read(), { error: 'store' });
    assert.equal(p.sent.length, 0);
    const data = Buffer.from('test');
    post({
      name: 'Демо',
      version: '1',
      description: '',
      package: data.toString('base64'),
      digest: createHash('sha256').update(data).digest('hex'),
    });
    assert.deepEqual(await p.read(), { ok: true });
    assert.equal(p.prompts.length, 2);
    assert.equal(p.sent.length, 1);
    p.state.user = null;
    await once(p.socket, 'end');
  },
);
test(
  'Store reconnect returns no identity and requires the same account and explicit approval',
  { timeout: 4000 },
  async (t) => {
    const p = await pair(t, true, 0, ':store');
    assert.deepEqual(await p.read(), { store: true });
    assert.equal(p.prompts.length, 0);
    const post = (obj) => p.socket.write(JSON.stringify(obj) + '\n');
    post({ owner: 'different' });
    assert.deepEqual(await p.read(), { error: 'account' });
    const data = Buffer.from('test');
    post({
      owner: p.state.user.id,
      name: 'Test',
      version: '1',
      description: '',
      package: data.toString('base64'),
      digest: createHash('sha256').update(data).digest('hex'),
    });
    assert.deepEqual(await p.read(), { error: 'denied' });
    assert.equal(p.prompts.length, 1);
    assert.equal(p.sent.length, 0);
  },
);
