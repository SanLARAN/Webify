function searchFrom(raw) {
  if (!raw) return null;
  try {
    const u = new URL(raw);
    for (const [engine, prefix] of Object.entries(engines)) {
      const base = new URL(prefix);
      if (u.origin !== base.origin || u.pathname !== base.pathname) continue;
      const query = u.searchParams.get(base.searchParams.keys().next().value);
      if (query) return { engine, query };
    }
  } catch {}
  return null;
}
function isSearchPage(raw) {
  if (!raw) return false;
  return !!searchFrom(raw) || /^https:\/\/(?:www\.)?google\.com\/sorry(?:\/|\?)/.test(raw);
}
let stepIndex = 0,
  returningToSetup = false;
function setup(step = 0) {
  returningToSetup = false;
  stepIndex = step;
  const first = !step;
  const headings = ['Привет, я Yste', 'Ваш стиль', 'Как искать?', 'Всё на месте'];
  const copy = [
    'Давайте настроим Webify. Выберите фон, поиск и данные, которые хотите взять с собой.',
    'В каждой теме часы и строка поиска остаются на своих местах.',
    'Поисковик можно сменить в любой момент. Если сайт попросит войти, повторите запрос через другой сервис.',
    'Перенесите данные сейчас или позже в настройках. Вход в Logify не обязателен.',
  ];
  const details = [
    '',
    () => wallpapers(),
    () =>
      `<div class="engineGrid">${Object.keys(engines)
        .map(
          (n) =>
            `<button aria-pressed="${prefs.engine === n}" data-act="engine:${n}">${logo(n)}${n}</button>`,
        )
        .join(
          '',
        )}</div>${toggle('private', 'Приватные вкладки по умолчанию', 'История таких вкладок не сохраняется.')}`,
    () =>
      `<div class="box">${line('import', 'Перенести данные<small>Закладки, история и пароли из экспорта</small>', 'import', '→')}${line('account', user ? esc(user.name) : 'Войти через Logify', 'user', user ? 'Готово' : '→')}</div>`,
  ];
  const template = `<div class="startFrame">
 <div class="screenWin">${$('#win').innerHTML}</div><div class="startBrand">${$('.brand').innerHTML}</div>
 <div class="startSpace" aria-hidden="true"><div class="halo"></div><div class="loop a"></div><div class="loop b"></div><span class="spark">✳</span><span class="spark two">✦</span><div id="arrival"></div></div>
 <div class="startCard"><div class="progress">${headings.map((_, i) => `<i class="${i <= step ? 'reached' : ''}"></i>`).join('')}</div>
 <h2 id="heading">${headings[step]}</h2><p>${copy[step]}</p><div class="stepContent">${details[step] ? details[step]() : ''}</div>
 <div class="row">${!first ? btn('step:' + (step - 1), 'Назад', 'back') : ''}${action(step === 3 ? 'dismiss' : 'step:' + (step + 1), (first ? 'Настроить' : step === 3 ? 'Начать работу' : 'Продолжить') + icon('forward'), 'flex startNext')}</div></div>
 ${action('dismiss', prefs.done ? 'Закрыть' : 'Пропустить', 'skipIntro')}</div>`;
  dialog('setup', '', template, 'onboarding');
  panel.dataset.stage = step;
  panel.querySelector('.startBrand').onmousedown = $('#drag').onmousedown;
  panel.style.setProperty('--intro-color', palettes[prefs.wall]?.[3] || '#9583ff');
}
function profileList(list) {
  const dest = $('#sources');
  if (!dest) return;
  if (!list.length) {
    dest.innerHTML = '<small>Стандартных профилей не найдено. Выберите файл ниже.</small>';
    return;
  }
  dest.innerHTML = `<h3>Автоматический перенос</h3><select class="field" id="sourceProfile" aria-label="Исходный профиль">${list.map((p) => `<option>${esc(p.key)}</option>`).join('')}</select>
 <div class="choices"><label><input id="takeMarks" type="checkbox" checked> Закладки</label><label><input id="takeHistory" type="checkbox" checked> История сеанса</label><label><input id="takeLinks" type="checkbox" checked> Быстрые ссылки</label></div>
 ${action('transfer', 'Перенести выбранное', 'full primary')}<div role="status" id="transferResult"></div><small>До 300 адресов в истории текущего сеанса. Для паролей выберите CSV из браузера.</small>`;
  const change = () => {
    const p = list[$('#sourceProfile').selectedIndex];
    for (const [id, value] of [
      ['takeMarks', p.marks],
      ['takeLinks', p.marks],
      ['takeHistory', p.history],
    ]) {
      $('#' + id).disabled = !value;
      $('#' + id).checked = value;
    }
  };
  $('#sourceProfile').onchange = change;
  change();
}
function runTransfer() {
  const links = $('#takeLinks').checked;
  const data = {
    key: $('#sourceProfile').value,
    marks: $('#takeMarks').checked || links,
    keepMarks: $('#takeMarks').checked,
    history: $('#takeHistory').checked,
    links,
  };
  if (!data.marks && !data.history) return note('Выберите данные');
  busy('transfer', data);
}
function mergeTransfer(list, items, max = Infinity) {
  const seen = new Set(list.map((x) => x.url));
  const count = list.length;
  for (const x of items) {
    if (list.length >= max) break;
    if (!seen.has(x.url)) {
      list.push(x);
      seen.add(x.url);
    }
  }
  return list.length - count;
}
function applyTransfer(m) {
  const marks = mergeTransfer(prefs.bookmarks, m.keepMarks ? m.marks : []);
  const history = mergeTransfer(historyItems, m.history, 300);
  const links = m.links ? mergeTransfer(prefs.links, m.marks, 7) : 0;
  if (marks || links) save();
  style();
  toolbar();
  const msg = `Добавлено закладок — ${marks}, адресов — ${history}, быстрых ссылок — ${links}. ${m.warnings.join(' ')}`;
  if ($('#transferResult')) $('#transferResult').textContent = msg;
  else note(msg);
}
