'use strict';
// A single, consent-bound Webify connection. Only public identity and a reviewed
// Store submission cross this boundary. Cloud authentication stays in Justify.
const net = require('node:net');
const { createHash } = require('node:crypto');
let prompting = false;
function requestFrom(argv) {
  const match = argv.find((a) => /^--webify-link=[1-9]\d{3,4}:[a-f0-9]{32}(?::store)?$/.test(a));
  return match?.slice('--webify-link='.length) || '';
}
function connect(request, win, cloud, dialog) {
  const m = /^([1-9]\d{3,4}):([a-f0-9]{32})(:store)?$/.exec(request);
  if (!m || +m[1] > 65535 || prompting) return;
  const nonce = m[2];
  const socket = net.createConnection({ host: '127.0.0.1', port: Number(m[1]) });
  let timer,
    owner,
    reading = '',
    busy = false;
  const send = (data) => {
    if (!socket.destroyed) socket.write(JSON.stringify(data) + '\n');
  };
  const same = () => owner && cloud.state().user?.id === owner && !socket.destroyed;
  const ask = async (message, detail, button) => {
    const options = {
      type: 'question',
      title: 'Logify · Webify',
      message,
      detail,
      buttons: ['Отмена', button],
      defaultId: 0,
      cancelId: 0,
      noLink: true,
    };
    const answer =
      win && !win.isDestroyed()
        ? await dialog.showMessageBox(win, options)
        : await dialog.showMessageBox(options);
    return answer.response === 1;
  };
  socket.setEncoding('utf8');
  socket.on('error', () => socket.destroy());
  socket.on('close', () => clearInterval(timer));
  socket.setTimeout(95000, () => socket.destroy());
  socket.once('connect', async () => {
    if (prompting) return socket.destroy();
    prompting = true;
    try {
      send({ nonce });
      const state = cloud.state();
      if (!state.loggedIn) return socket.end('{"error":"signed_out"}\n');
      owner = state.user.id;
      const name = String(state.profile?.display_name || state.profile?.handle || 'Justify')
        .replace(/[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/g, '')
        .slice(0, 80);
      if (m[3]) {
        send({ store: true });
      } else {
        const ok = await ask(
          'Разрешить вход в Webify?',
          `Код сверки   ${nonce.slice(0, 6).toUpperCase()}\n\nСравните с кодом в Webify. Если вы не начинали вход, нажмите «Отмена».\n\nWebify получит имя «${name}» и идентификатор аккаунта и сохранит вход на этом компьютере до выхода из Webify. Публикации подтверждаются отдельно.`,
          'Разрешить вход',
        );
        if (!ok || !same()) return socket.end('{"error":"denied"}\n');
        await cloud.checkLogify(owner);
        if (!same()) return socket.destroy();
        send({ id: owner, name });
      }
      socket.setTimeout(0);
      timer = setInterval(() => {
        if (!same()) socket.destroy();
      }, 1000);
      socket.on('data', async (data) => {
        if (busy || !same()) return socket.destroy();
        reading += data.toString('utf8');
        if (reading.length > 2900000) return socket.destroy();
        if (!reading.includes('\n')) return;
        busy = true;
        try {
          const b = JSON.parse(reading);
          reading = '';
          if ((m[3] || b.owner) && b.owner !== owner) return send({ error: 'account' });
          const body = {};
          for (const k of ['name', 'version', 'description', 'digest', 'package']) {
            if (typeof b[k] !== 'string') throw Error();
            body[k] = b[k];
          }
          if (
            !body.name ||
            body.name.length > 80 ||
            body.version.length > 32 ||
            body.description.length > 500 ||
            /[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/.test(body.name + body.version)
          )
            throw Error();
          const bytes = Buffer.from(body.package, 'base64');
          if (bytes.length > 2097152 || createHash('sha256').update(bytes).digest('hex') !== body.digest)
            throw Error();
          const permit = await ask(
            'Отправить архив в Webify Store?',
            `${body.name} · ${body.version}\n${bytes.length} байт\nSHA-256  ${body.digest}\n\nАрхив отправится через соединение Justify, вне VPN Webify. После модерации он будет доступен публично.`,
            'Отправить',
          );
          if (!permit || !same()) return send({ error: 'denied' });
          await cloud.submitLogify(owner, body);
          send({ ok: true });
        } catch {
          send({ error: 'store' });
        } finally {
          busy = false;
        }
      });
    } catch {
      socket.end('{"error":"verify"}\n');
    } finally {
      prompting = false;
    }
  });
  return socket;
}
module.exports = { requestFrom, connect };
