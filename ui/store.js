let marketTab = 'home',
  marketQuery = '',
  marketCategory = 'Все',
  catalogRequest = 0,
  catalogLoading = false,
  catalogMessage = '',
  marketTimer;
const collection = [
  ['focus', 'Чтение', 'Aa', 'Тихое чтение', 'Комфортная ширина и интервал в статьях'],
  ['motion', 'Интерфейс', 'Ⅱ', 'Без движения', 'Сокращает CSS-анимации на сайтах'],
  ['code', 'Чтение', '{}', 'Блоки кода', 'Моноширинный шрифт и прокрутка длинных строк'],
  ['focusring', 'Интерфейс', '◎', 'Фокус клавиатуры', 'Выделяет активный элемент при навигации с клавиатуры'],
  ['print', 'Чтение', '⎙', 'Чистая печать', 'Убирает меню и боковые панели при печати'],
  ['contrast', 'Чтение', 'T', 'Чёткий текст', 'Более плотное начертание для статей'],
];
function marketRow(symbol, name, desc, cmd, label) {
  return `<article><div class="stamp ${symbol ? 'special' : ''}">${symbol || icon('store', 25)}</div><div>${esc(name)}<small>${esc(desc)}</small></div>${action(cmd, label)}</article>`;
}
function requestCatalog(n, delay = 0) {
  clearTimeout(marketTimer);
  marketQuery = $('#marketTerm')?.value.trim() ?? marketQuery;
  const request = ++catalogRequest;
  offset = n;
  catalog = [];
  catalogMessage = '';
  catalogLoading = native;
  paintMarket();
  if (!native) return;
  const send = () => {
    if (which === 'store' && marketTab === 'home' && request === catalogRequest)
      post('catalog', { offset: n, request, term: marketQuery });
  };
  if (delay) marketTimer = setTimeout(send, delay);
  else send();
}
function paintMarket() {
  const target = $('#results');
  if (!target) return;
  for (const el of panel.querySelectorAll('.filters button'))
    el.setAttribute('aria-pressed', el.textContent === marketCategory);
  const rows = collection.filter(
    ([, cat, , name, desc]) =>
      (marketCategory === 'Все' || marketCategory === cat) &&
      (name + ' ' + desc).toLowerCase().includes(marketQuery.toLowerCase()),
  );
  const local = rows
    .map(([id, , symbol, name, desc]) => {
      const added = installed.some((x) => x.name === name);
      return marketRow(
        symbol,
        name,
        desc,
        added ? 'market:mine' : 'builtin:' + id,
        added ? 'Установлено' : 'Добавить +',
      );
    })
    .join('');
  const showRemote = ['Все', 'Сообщество'].includes(marketCategory);
  const remote = catalog
    .map((x, i) => marketRow(/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(x.portrait || '')
      ? `<img class="storePortrait" alt="Аватар автора" src="${x.portrait}">` : '', x.name + ' · ' + x.version, x.description, 'download:' + i, 'Загрузить'))
    .join('');
  const state = catalogLoading
    ? 'Загружаем каталог…'
    : catalogMessage
      ? 'Не удалось загрузить каталог сообщества. Встроенные расширения доступны.'
      : remote
        ? ''
        : marketQuery
          ? 'Ничего не найдено.'
          : 'Здесь появятся проверенные расширения пользователей.';
  target.innerHTML =
    (local
      ? '<h3>От Webify</h3>' + local
      : showRemote
        ? ''
        : '<p>Нет совпадений. Измените запрос или категорию.</p>') +
    (showRemote
      ? `<section><h3>Сообщество</h3>${remote}${state ? '<p>' + state + '</p>' : ''}<div class="marketLine">${offset ? action('catalog:' + Math.max(0, offset - 20), '← Назад') : ''}${catalog.length === 20 ? action('catalog:' + (offset + 20), 'Далее →') : catalogMessage ? action('catalog:' + offset, 'Повторить') : ''}</div></section>`
      : '');
}

let chromePending = null,
  chromeLocation = '';
function updateChromeButton(raw = chromeLocation) {
  chromeLocation = raw;
  const button = $('#downloadChrome');
  if (!button) return;
  let id = '';
  try {
    const url = new URL(raw);
    if (url.origin === 'https://chromewebstore.google.com')
      id = url.pathname.match(/^\/detail\/(?:[^/]+\/)?([a-p]{32})\/?$/)?.[1] || '';
    $('#storeHost').textContent = url.host;
  } catch {}
  const exists = id && installed.some((x) => x.id === id);
  button.dataset.extension = id;
  button.textContent = chromePending ? 'Проверяем…' : exists ? 'Установлено' : 'Добавить в Webify';
  button.disabled = !!chromePending || !id || !!exists;
  $('#chromeHint').textContent = id
    ? 'После проверки пакета вы увидите список разрешений.'
    : 'Откройте карточку расширения Manifest V3.';
}
function store() {
  chromePending = null;
  const google = marketTab === 'chrome',
    mine = marketTab === 'mine';
  const nav = (id, title) =>
    `<button data-act="market:${id}" aria-pressed="${marketTab === id}">${title}</button>`;
  const imports = action('folder', 'Из папки') + action('zip', 'Установить ZIP');
  const header = `<header>${btn('hide', 'К вкладкам', 'back')}<strong>Webify Store</strong>
 <nav>${nav('home', 'Обзор')}${nav('chrome', '<i></i>Chrome Web Store')}${nav('mine', 'Мои расширения')}</nav>
 <div class="screenWin">${$('#win').innerHTML}</div></header>`;
  const googleView = () => `<form id="chromeSearch">
 ${btn('google:back', 'Назад', 'back')}${btn('google:forward', 'Вперёд', 'forward')}${btn('google:reload', 'Обновить', 'reload')}${btn('google:home', 'Каталог', 'home')}
 <input name="query" placeholder="Поиск в Chrome Web Store" aria-label="Поиск в Chrome Web Store" maxlength="160"><button class="btn">Найти</button><button type="button" class="btn" id="downloadChrome" data-act="downloadChrome" disabled>Добавить в Webify</button></form>
 <small id="heading"><span id="storeHost">chromewebstore.google.com</span>　 /　 <span id="chromeHint"></span></small>`;
  const search = `<form id="storeSearch">${icon('search', 21)}<input type="search" id="marketTerm" maxlength="80" placeholder="Поиск расширений" aria-label="Поиск расширений" value="${esc(marketQuery)}"><button type="submit" class="btn primary">Найти</button></form>
 <div class="marketLine"><div class="filters">${['Все', 'Чтение', 'Интерфейс', 'Сообщество'].map((c) => action('category:' + c, c)).join('')}</div>${action('submit', 'Опубликовать ↗', 'primary')}</div>
 <div id="results" aria-live="polite"></div>`;
  const view =
    () => `<div class="marketLine mast"><nav>${nav('home', 'Обзор')}${nav('chrome', '<i></i>Chrome Web Store')}${nav('mine', 'Мои расширения')}</nav><div>${imports}</div></div>
 ${mine ? installed.map((item) => addonRow(item, true)).join('') || '<p>У вас пока нет расширений. Выберите расширение в обзоре или установите его из файла.</p>' : search}`;
  if (google) dialog('store', '', header + googleView(), 'market');
  else dialog('store', 'Webify Store', view());
  if (!mine && !google) {
    $('#marketTerm').oninput = () => requestCatalog(0, 320);
    paintMarket();
  }
  if (google) updateChromeButton();
  if (native) post('chromeStore', { visible: google });
}

function pinned() {
  return (Array.isArray(prefs.pinned) ? prefs.pinned : []).filter((id) => installed.some((x) => x.id === id));
}
function addonIcon(item) {
  return item.icon
    ? `<img width="19" height="19" alt="" src="${esc(item.icon)}">`
    : `<b>${esc(item.name[0])}</b>`;
}
function extensionBar() {
  if (!installed.length) return '';
  return (
    '<div id="pins">' +
    pinned()
      .map((id) => {
        const item = installed.find((x) => x.id === id);
        return `<button type="button" class="icon ${active.private && !item.allowed ? 'restricted' : ''}" data-act="launchAddon:${id}" title="${esc(item.name)}">${addonIcon(item)}</button>`;
      })
      .join('') +
    '</div>' +
    btn('addons', 'Расширения', 'store')
  );
}
function addonRow(item, manage = false) {
  const id = item.id,
    pin = pinned().includes(id);
  return `<div class="addonRow">
 <button class="launch" data-act="launchAddon:${id}" ${!item.popup ? 'disabled' : ''}>${addonIcon(item)}<span>${esc(item.name)}<small>${!item.popup ? 'Без окна' : item.allowed ? 'Доступно и во временных вкладках' : 'Обычные вкладки'}</small></span></button>
 ${btn('privateAddon:' + id, item.allowed ? 'Запретить во временных вкладках' : 'Разрешить во временных вкладках', 'private', item.allowed ? 'enabled' : '')}
 ${btn('pinAddon:' + id, pin ? 'Открепить' : 'Закрепить', 'pin', pin ? 'enabled' : '')}
 ${manage ? btn('remove:' + id, 'Удалить', 'close') : ''}</div>`;
}
function temporaryButton() {
  return !vpn && installed.some((x) => x.allowed)
    ? action('tempInfo', 'Временная вкладка с расширениями', 'full')
    : '';
}
function addonMenu() {
  const bounds = $('#actions [data-act="addons"]')?.getBoundingClientRect();
  panel.style.setProperty('--pin-right', Math.max(10, innerWidth - (bounds?.right || innerWidth)) + 'px');
  dialog(
    'addons',
    'Расширения',
    installed.map((x) => addonRow(x)).join('') +
      temporaryButton() +
      action('market:mine', 'Управление расширениями', 'full'),
    'menu extensionMenu',
  );
}
function refreshAddons() {
  if (which === 'store') store();
  else addonMenu();
}
function togglePrivateAddon(id) {
  const item = installed.find((x) => x.id === id);
  if (!item) return;
  if (item.allowed) return allowAddon(id, false);
  if (!item.canPrivate) return note('Расширение запрещает этот режим или требует переустановки.');
  dialog(
    'allowAddon',
    'Разрешить во временных вкладках?',
    `<h3>${esc(item.name)}</h3><p>Временные вкладки используют отдельный профиль на диске, а не InPrivate. Расширение сможет видеть и передавать данные этих страниц в пределах своих разрешений. Доверяйте только знакомым разработчикам.</p>` +
      action('approveAddon:' + id, 'Разрешить', 'primary full') +
      action('addons', 'Отмена', 'full'),
  );
}
function allowAddon(id, allowed) {
  busy('allowAddon', { extension: id, allowed });
}
