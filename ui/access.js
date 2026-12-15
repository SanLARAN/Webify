function migration() {
  dialog(
    'import',
    'Перенос данных',
    `<div id="sources"></div><h3>Закладки</h3><div class="box">${['Chrome', 'Edge', 'Brave', 'Яндекс', 'Выбрать HTML или Bookmarks'].map((t) => line('source:' + t, t, 'star', t.startsWith('Выбрать') ? '' : 'Default')).join('')}</div>
 <h3>Из файла экспорта</h3><div class="box">
 ${line('migrate:passwords', 'Пароли<small>CSV из Chrome, Edge или Firefox. Существующие записи сохранятся.</small>', 'private', 'CSV')}
 ${line('vault', 'Импортированные пароли', 'user', 'Открыть')}
 ${line('preferences', 'Cookies настроек<small>Только язык и тема в обычном профиле. На сайты нужно войти заново.</small>', 'settings', 'JSON')}
 ${line('migrate:history', 'История<small>До 300 адресов на время сеанса</small>', 'history', 'JSON / CSV')}
 ${line('migrate:links', 'Быстрые ссылки<small>Заполнить свободные места из закладок</small>', 'home', 'HTML')}</div>
 <p>Webify шифрует пароли средствами Windows. После импорта удалите незашифрованный CSV, если он больше не нужен.</p>`,
    'wide',
  );
  if (typeof native !== 'undefined' && native) {
    $('#sources').innerHTML = '<p>Ищем профили…</p>';
    post('sources');
    if (!prefs.done)
      $('#sources').insertAdjacentHTML('beforebegin', action('returnSetup', '← Первая настройка'));
  }
}
function finishMigration(m) {
  if (m.kind === 'passwords') {
    note('Добавлено паролей · ' + m.count);
    return;
  }
  const links = m.kind === 'links',
    list = links ? prefs.links : historyItems,
    limit = links ? 7 : 300,
    start = list.length;
  const seen = new Set(list.map((x) => x.url));
  for (const item of m.items) {
    if (list.length >= limit) break;
    if (!seen.has(item.url)) {
      list.push(item);
      seen.add(item.url);
    }
  }
  if (links) {
    style();
    save();
  }
  note(
    'Добавлено · ' + (list.length - start) + (list.length === limit ? '　Лимит ' + limit + ' записей' : ''),
  );
}
function vaultList(m) {
  dialog(
    'vault',
    'Импортированные пароли',
    `<p>Пароли доступны для ручного ввода. Нажмите на запись, чтобы показать пароль на 15 секунд.</p>
 ${m.items.length ? '<input id="vaultFilter" class="field" placeholder="Сайт или логин" aria-label="Поиск по сайту или логину">' : '<p>Пока нет сохранённых записей.</p>'}
 <div class="list">${m.items.map((x) => `<div class="row"><button id="entry-${esc(x.id)}" class="line flex" data-act="reveal:${esc(x.id)}"><span class="ellipsis">${esc(x.url)}<small>${esc(x.login)}</small></span></button>${btn('dropEntry:' + esc(x.id), 'Удалить запись', 'close')}</div>`).join('')}</div>${action('import', 'К переносу данных', 'full')}`,
    'wide',
  );
  const f = $('#vaultFilter');
  if (f)
    f.oninput = () =>
      panel
        .querySelectorAll('.list .row')
        .forEach((row) => (row.hidden = !row.textContent.toLowerCase().includes(f.value.toLowerCase())));
}
function revealEntry(m) {
  const row = document.getElementById('entry-' + m.id);
  if (!row) return;
  panel.querySelector('output')?.remove();
  const field = document.createElement('output');
  field.textContent = m.password;
  row.firstElementChild.append(field);
  const clear = () => field.remove();
  window.addEventListener('blur', clear, { once: true });
  setTimeout(() => {
    clear();
    window.removeEventListener('blur', clear);
  }, 15000);
}

function account() {
  const logo = `<svg role="img" aria-label="Logify" viewBox="0 0 76 76" width="72" height="72" fill="none" stroke="currentColor" stroke-width="6" stroke-linecap="round"><path d="M56 15C32 0 6 19 10 43S40 76 58 59L67 49M20 61 54 27Q68 13 68 33Q68 39 61 46L49 58M12 47 43 16"/></svg>`;
  const fields = `<form id="auth"><label>Почта или ник<span>${icon('user', 16)}<input name="login" placeholder="Аккаунт Justify" autocomplete="off" maxlength="254" required autofocus></span></label>
 <label>Пароль<span>${icon('private', 16)}<input type="password" name="password" placeholder="Ваш пароль" autocomplete="off" maxlength="200" required></span></label>
 <button class="enter">Войти</button></form>
 <small>Вход по паролю действует до закрытия Webify</small>
 ${hasJustify ? `<div class="divider">или</div><button class="via" data-act="justify"><svg width="20" height="20" stroke="currentColor" stroke-width="3" stroke-linecap="round"><path d="M4 8v4M10 3v14M16 6v8"/></svg>Войти через Justify</button><small>Вход сохранится до выхода из аккаунта</small>` : ''}`;
  const profile = user
    ? `<h3>${esc(user.name)}</h3><p>${user.linked ? 'Вход через Justify сохранён на этом компьютере.' : 'Вход по паролю до закрытия Webify.'}</p>${action('store', 'Webify Store', 'enter')}${action('logout', 'Выйти из Webify', 'via')}`
    : fields;
  dialog(
    'account',
    'Logify',
    `${typeof profileCard === 'function' ? profileCard() : ''}<div class="credentials"><div class="accessLogo">${logo}</div>${profile}</div>`,
  );
}
