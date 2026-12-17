'use strict';
const $ = (s) => document.querySelector(s),
  panel = $('#panel'),
  native = !!window.ipc;
const esc = (s) =>
  String(s ?? '').replace(
    /[<>"'&]/g,
    (c) => ({ '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '&': '&amp;' })[c],
  );
const paths = {
  moon:'M20 14A9 9 0 0 1 10 4a9 9 0 1 0 10 10Z',
  downloads:'M12 3v12m-5-5 5 5 5-5M4 16v2q0 3 3 3h10q3 0 3-3v-2',
  bolt:'M13.5 2 4 14h7l-1 8 10-13h-7z',
  trash:'M3 6h18M10 3h4M6 6l1 14h10l1-14M10 10v6m4-6v6',
  yste:'M3 11Q3 3 12 3T21 11Q21 19 12 19H9L4 22l1-6Q3 14 3 11ZM9 10v2m6-2v2',
  pause:'M8 5v14m8-14v14',
  play:'M7 4v16l13-8Z',
  stop:'M6 6h12v12H6z',
  send:'M12 20V4m-7 7 7-7 7 7',
  file:'M5 3h9l5 5v13H5ZM14 3v6h5',

  pin: 'M14 2l8 8-3 1-4 4-1 5-10-10 5-1 4-4zM9 15l-7 7',
  book: 'M12 6Q8 3 2 4v15q6-1 10 2 4-3 10-2V4q-6-1-10 2v15',
  bag: 'M4 8h16l1 13H3L4 8Zm4 0a4 4 0 0 1 8 0M8 11v1m8-1v1',
  key: 'M13 14a6 6 0 1 0-3-3L2 19v3h4v-3h3v-3h2ZM17 7h.01',
  detach: 'M4 3v10q0 5 5 5h10m-5-5 5 5-5 5M12 3h8v8M20 3l-9 9',
  folder: 'M2 6q0-2 2-2h6l3 3h7q2 0 2 2v9q0 2-2 2H4q-2 0-2-2Z',
  collapse: 'M5 4h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V6q0-2 2-2M9 4v16',
  back: 'M19 12H5m7-7-7 7 7 7',
  forward: 'M5 12h14m-7-7 7 7-7 7',
  reload: 'M20 5v6h-6M20 11a8 8 0 1 0-2 7',
  home: 'M3 10 12 3l9 7v10H15v-6H9v6H3Z',
  plus: 'M5 12h14M12 5v14',
  close: 'M6 6l12 12M6 18 18 6',
  min: 'M5 12h14',
  max: 'M5 5h14v14H5Z',
  private: 'M12 2 3.5 5v6q0 7 8.5 11 8.5-4 8.5-11V5ZM8.5 12l2.5 2.5 4.5-5',
  lock: 'M6 10h12q2 0 2 2v7q0 2-2 2H6q-2 0-2-2v-7q0-2 2-2ZM8 10V7a4 4 0 1 1 8 0v3M12 14v3',
  star: 'm12 2 3 6.5 7 .9-5.2 5 1.4 7-6.2-3.5-6.2 3.5 1.4-7-5.2-5 7-.9Z',
  vpn: 'M12 2 4 5v6q0 7 8 11 8-4 8-11V5ZM12 9a1.5 1.5 0 1 1-.01 0M12 12v3',
  store: 'M4 4h6a2.5 2.5 0 1 1 5 0h5v6a2.5 2.5 0 1 1 0 5v5h-6a2.5 2.5 0 1 0-5 0H4v-5a2.5 2.5 0 1 0 0-5Z',
  user: 'M12 4a4 4 0 1 1-.01 0M4 21a8 6.5 0 0 1 16 0',
  menu: 'M4 6h16M4 12h16M4 18h16',
  down: 'm6 9 6 6 6-6',
  globe: 'M12 2a10 10 0 1 1-.01 0M2 12h20M12 2q-9 10 0 20 9-10 0-20Z',
  search: 'M10 3a7 7 0 1 1-.01 0M15 15l6 6',
  check: 'm5 12 5 5 9-10',
  history: 'M3 4v6h6M3 10a9 9 0 1 1 2 8M12 7v5l3 2',
  settings: 'M3 7h4m4 0h10M3 17h10m4 0h4M9 5a2 2 0 1 1-.01 0M15 15a2 2 0 1 1-.01 0',
  wall: 'M2 19 9 6l4 7 3-5 6 11ZM17 3a1 1 0 1 1-.01 0',
  import: 'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5',
  setup: 'm12 2 2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5Z',
  otp: 'M3 5h18v14H3ZM3 6l9 7 9-7',
  edit: 'M4 16 16 4l4 4L8 20H4ZM13 7l4 4',
};
function icon(k, s = 18, solid = false) {
  if (k === 'specter') {
    return `<em class="specter" aria-hidden="true" style="width:${s}px;height:${s}px">
      <svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="white" stroke="none">
        <g class="blink">
          <rect x="3.5" y="7" width="7.5" height="10" rx="3.75"/>
          <rect x="13" y="7" width="7.5" height="10" rx="3.75"/>
          <g class="glance" fill="#121833">
            <ellipse cx="7.25" cy="12" rx="2" ry="3"/>
            <ellipse cx="16.75" cy="12" rx="2" ry="3"/>
          </g>
        </g>
      </svg></em>`;
  }
  return `<svg width="${s}" height="${s}" aria-hidden="true" viewBox="0 0 24 24" fill="${solid ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[k]}"/></svg>`;
}
function logo(key) {
  const symbols = {
    Brave:
      '<path fill="#fa5621" d="M5 2l3 1h8l3-1 4 6-2 9-9 6-9-6-2-9Z"/><path fill="#fff" d="M5 7l4-2 3 1 3-1 4 2-3 7-4 5-4-5Zm2 1 4 4V8Zm10 0h-4v4Zm-8 6 3 2 3-2-3-1Z"/>',
    DuckDuckGo:
      '<circle cx="12" cy="12" r="11.5" fill="#df532f"/><path fill="white" d="M8 6q7-3 7 4l-2 4 3 7H9L8 13Q3 8 8 6"/><path fill="#ffbf31" d="m11 11 10-1q-2 5-10 3Z"/><circle cx="11" cy="8" r="1"/><path fill="#65ae37" d="M8 15l8 3v-4l-8 5Z"/>',
    Google:
      '<path fill="#4285F4" d="M22.6 12.2c0-.8-.1-1.6-.2-2.2H12v4.3h6a5.1 5.1 0 0 1-2.2 3.3v2.8h3.6c2.1-1.9 3.2-4.8 3.2-8.2"/> <path fill="#34A853" d="M12 23c3 0 5.5-1 7.4-2.6l-3.6-2.8a6.6 6.6 0 0 1-10-3.5H2.1V17a11 11 0 0 0 9.9 6"/><path fill="#FBBC05" d="M5.8 14.1a7 7 0 0 1 0-4.2V7H2.1a11 11 0 0 0 0 10Z"/><path fill="#EA4335" d="M12 5.4c1.7 0 3.1.6 4.3 1.7L19.5 4A10.7 10.7 0 0 0 2.1 7l3.7 2.9A6.6 6.6 0 0 1 12 5.4"/>',
    YouTube:
      '<rect x=".5" y="4" width="23" height="16" rx="5" fill="#ff1737"/><path d="M10 8.5 16 12l-6 3.5" fill="white"/>',
    Telegram:
      '<circle cx="12" cy="12" r="11.5" fill="#28a8ed"/><path fill="white" d="M5 11.6 18.2 6q.9-.3.7.9L17 17.5q-.2 1.1-1.3.5l-4.6-3.3q-.6-.4.1-1.1l4.6-4.4q.4-.7-.5-.2l-6.2 4.1q-.6.3-1.5 0L5 12.4q-.9-.4 0-.8"/>',
    GitHub:
      '<path fill="white" d="M12 .7a11.5 11.5 0 0 0-3.6 22.4c.6.1.8-.2.8-.6v-2.2c-3.3.7-4-1.4-4-1.4-.5-1.3-1.3-1.7-1.3-1.7-1-.7.1-.7.1-.7 1.2.1 1.8 1.2 1.8 1.2 1 1.8 2.7 1.3 3.4 1 .1-.7.4-1.3.8-1.6-2.6-.3-5.3-1.3-5.3-5.7 0-1.3.5-2.3 1.2-3.1-.1-.3-.5-1.5.1-3.1 0 0 1-.4 3.2 1.2a11 11 0 0 1 5.8 0c2.2-1.6 3.2-1.2 3.2-1.2.6 1.6.2 2.8.1 3.1.7.8 1.2 1.8 1.2 3.1 0 4.5-2.7 5.4-5.3 5.7.5.4.8 1.1.8 2.2v3.2c0 .4.2.7.8.6A11.5 11.5 0 0 0 12 .7Z"/>',
    Spotify:
      '<circle cx="12" cy="12" r="11.6" fill="#29e27c"/><path d="M5 8q7-2.2 14 1.4M6 12q6-2 12 1.1M7 16q5-1.6 10 1" stroke="#122522" fill="none" stroke-width="1.85" stroke-linecap="round"/>',
    Яндекс:
      '<circle cx="12" cy="12" r="11.5" fill="#f33"/><path d="M15 20V5H12C6 5 6 13 12 13L7 20" fill="none" stroke="white" stroke-width="2.2"/>',
  };
  return Object.hasOwn(symbols, key)
    ? `<svg viewBox="0 0 24 24">${symbols[key]}</svg>`
    : key === 'DuckDuckGo'
      ? icon('search', 25)
      : esc(key.charAt(0).toUpperCase());
}
const engines = {
  Google: 'https://www.google.com/search?q=',
  DuckDuckGo: 'https://duckduckgo.com/?q=',
  Яндекс: 'https://yandex.ru/search/?text=',
  Brave: 'https://search.brave.com/search?q=',
};
const defaults = {
  exceptions: [{ host: 'max.ru', on: false }],
  wall: 4,
  adblock: true,
  sleepTabs: true,
  sleepMinutes: 15,
  ysteMode: 'normal',
  split: true,
  previews: true,
  dwell: 1600,
  updates: true,
  shade: 32,
  passwords: false,
  theme: 'light',
  compact: false,
  autoSidebar: true,
  accent: 0,
  engine: 'Google',
  mascot: true,
  pinterest: true,
  motion: true,
  clock: true,
  tiles: true,
  private: true,
  otp: true,
  done: false,
  bookmarks: [],
  links: [
    ['YouTube', 'youtube.com'],
    ['Telegram', 'web.telegram.org'],
    ['GitHub', 'github.com'],
    ['Spotify', 'open.spotify.com'],
    ['Яндекс', 'ya.ru'],
  ].map(([name, url]) => ({ name, url: 'https://' + url })),
};
let pinBatch = [];
let suggestion = null;
let prefs = { ...defaults },
  seq = 0,
  tabs = [],
  active,
  closed = [],
  historyItems = [],
  which = '',
  user = null,
  playerOnline = false,
  servers = [],
  vpn = '',
  offline = false,
  installed = [],
  catalog = [],
  offset = 0,
  edit = -1,
  timer;
function post(op, args = {}) {
  if (op === 'card') args.motion = prefs.motion;
  if (native) window.ipc.postMessage(JSON.stringify({ op, ...args }));
  else if (op === 'open') location.assign(args.url);
  else if (op === 'save') localStorage.setItem('webify', JSON.stringify(prefs));
  else if (!['show', 'frame', 'focus', 'close', 'drag', 'installed'].includes(op))
    note('Эта функция доступна в Webify для Windows');
}
function save() {
  post('save', { prefs });
}
function note(s) {
  let el = panel.open ? $('.notice') : $('#toast');
  if (!el) return;
  el.textContent = s;
  clearTimeout(timer);
  timer = setTimeout(() => (el.textContent = ''), 4600);
}
const btn = (a, t, k = a, c = '') =>
  `<button type="button" class="icon ${c}" data-act="${a}" title="${t}" aria-label="${t}">${icon(k)}</button>`;
const action = (a, t, c = '') => `<button type="button" class="btn ${c}" data-act="${a}">${t}</button>`;
const line = (a, t, k = a, extra = '') =>
  `<button class="line" data-act="${a}">${icon(k)}<span class="flex">${t}</span><kbd>${extra}</kbd></button>`;
function clock() {
  syncYste();
  let d = new Date();
  let date = d.toLocaleDateString('ru', { weekday: 'long', day: 'numeric', month: 'long' });
  $('#date').textContent = date[0].toUpperCase() + date.slice(1);
  $('#clock').textContent = d.toLocaleTimeString('ru', { hour: '2-digit', minute: '2-digit' });
}
setInterval(clock, 10000);
function frame() {
  post('frame', { left: Math.round($('main').getBoundingClientRect().left) });
}
window.addEventListener('resize', frame);
function style() {
  customBackground();
  document.body.classList.toggle('noMascot', !prefs.mascot);
  document.body.classList.add('mono');
  landscape(prefs.wall);
  sideState();
  $('#hello').hidden = prefs.clock;
  frame();
  const root = document.documentElement;
  root.dataset.theme = prefs.theme;
  root.dataset.motion = prefs.motion ? 'on' : 'off';
  root.style.setProperty('--accent', colors()[prefs.accent]);
  $('#clock').hidden = $('#date').hidden = !prefs.clock;
  $('#favorites').hidden = !prefs.tiles;
  $('#engine').innerHTML = logo(prefs.engine) + icon('down', 13);
  $('#favorites').innerHTML =
    prefs.links
      .map(
        (x, i) =>
          `<button class="shortcut" data-act="link:${i}" title="${esc(x.url)} · ПКМ для изменения"><div class="tile">${logo(x.name)}</div><span>${esc(x.name)}</span></button>`,
      )
      .join('') +
    (prefs.links.length < 7
      ? `<button class="shortcut add" data-act="add"><div class="tile">${icon('plus')}</div><span>Добавить</span></button>`
      : '');
  $('#caption').innerHTML = icon('wall', 17) + (palettes[prefs.wall]?.[0] || 'Мои обои');
  $('#custom').innerHTML = icon('settings', 16) + 'Настроить';
  $('#welcome').hidden = true;
}
function colors() {
  return prefs.theme === 'light'
    ? ['#2261c8', '#7045c4', '#05785c', '#b72d51']
    : ['#8dbbff', '#c6a6ff', '#79e5bf', '#ff9eac'];
}
function toolbar() {
  wakeTab(active);
  syncYste();
  saveTabs();
  refreshTabList();
  $('#count').textContent = tabs.length;
  $('#mode').innerHTML =
    icon(tabModeIcon(active), 16) +
    (active.temporary ? 'Временная · расширения' : active.private ? 'Приватная вкладка' : 'Обычная вкладка');
  $('#identity').innerHTML =
    '<div class="avatar">' +
    portrait() +
    '</div><span class="ellipsis"><b>' +
    esc(appearance().alias || user?.name || 'Гость') +
    '</b><small>' +
    (user ? 'Аккаунт Logify' : 'Войти через Logify') +
    '</small></span>' +
    icon('down', 14);
  $('#library').innerHTML =
    '<div class="label">Библиотека</div>' +
    line('bookmarks', 'Закладки', 'star', prefs.bookmarks.length || '') +
    line('history', 'История') +
    line('downloads', 'Загрузки') +
    line('store', 'Webify Store');
  transferBadge();
  $('#dock [data-act=home]').classList.toggle('current', !active.url);
  $('#bottom').innerHTML = line('import', 'Перенос данных') + line('yste', 'Чат с Yste') + line('settings', 'Настройки');
  $('#nav').innerHTML =
    btn('collapse', 'Панель вкладок') +
    btn('new', 'Новая вкладка', 'plus') +
    btn('back', 'Назад') +
    btn('forward', 'Вперёд') +
    btn('reload', 'Обновить · Ctrl+R') +
    btn('home', 'На главную');
  $('[data-act=back]').disabled = !active.back;
  $('[data-act=forward]').disabled = !active.forward;
  $('#scheme').innerHTML =
    active.direct || direct(active.url)
      ? '<small style="color:#e49948">Напрямую</small>'
      : icon(active.url ? (active.url.startsWith('https:') ? 'lock' : 'globe') : 'search', 16);
  if (document.activeElement !== $('#url')) $('#url').value = active.url;
  let marked = prefs.bookmarks.some((x) => x.url === active.url);
  $('#star').innerHTML = btn(
    'bookmark',
    marked ? 'Удалить из закладок' : 'Добавить в закладки · Ctrl+D',
    'star',
    marked ? 'selected' : '',
  );
  const retry = active.search && isSearchPage(active.url);
  $('#actions').innerHTML =
    extensionBar() +
    (duo
      ? btn('pickLeft', 'Развернуть левую вкладку', 'back') +
        btn('pickRight', 'Развернуть правую вкладку', 'forward')
      : '') +
    (active.url ? btn('media', 'Громкость вкладки', 'sound') : '') +
    (retry
      ? '<button class="again" data-act="retrySearch" title="Повторить поиск в другом сервисе">' +
        icon('search', 15) +
        '<span>Другой поиск</span></button>'
      : '') +
    (active.otp && active.url.startsWith('https:')
      ? btn('readCode', 'Вставить код из письма', 'otp', 'selected')
      : '') +
    `<button class="vpn ${vpn && !offline ? 'on' : ''}" data-act="vpn" title="VPN для Webify">${icon('vpn', 16)}${offline ? 'Сбой' : vpn ? 'VPN · вкл' : 'VPN'}</button>` +
    btn(
      'private',
      active.private ? tabModeLabel(active) + ' · сменить режим' : 'Новая приватная вкладка',
      active.private ? tabModeIcon(active) : 'private',
      active.private ? 'selected' : '',
    ) +
    btn('menu', 'Меню');
}
function missingState() {
  const showError = !!active?.missing && !!active.url;
  $('#notFound').hidden = !showError;
  $('#home').hidden = showError;
  if (showError) {
    const button = $('#lostBack');
    button.dataset.act = active.back ? 'back' : 'home';
    button.innerHTML = icon(active.back ? 'back' : 'home', 17) + (active.back ? 'Назад' : 'На главную');
  }
  return showError;
}
function show() {
  const missing = missingState();
  $('#coveredSite').textContent = active.url && !missing ? new URL(active.url).hostname : '';
  post('show', { id: active.url ? active.id : 0, cover: panel.open || missing });
}
function select(t, keepFolds = false) {
  if (active && t !== active) active.idleSince = Date.now();
  closeMixer();
  if (!t) return;
  if (active !== t) photograph(active);
  clearPreview();
  cancelDuo();
  if (chatOpen && privateChat !== !!t.private) closeChat();
  active = t;
  if (t.pending) {
    t.pending = false;
    t.busy = true;
    post('open', { id: t.id, url: t.url, private: false, otp: prefs.otp });
  }
  if (!keepFolds) revealBranch(t);
  document.body.classList.toggle('web', !!t.url);
  $('#url').blur();
  $('#query').value = '';
  toolbar();
  $('#tabs .selectedRow')?.scrollIntoView({ block: 'nearest' });
  show();
}
function newTab(url = '', priv = prefs.private, parent = null, temporary = !!parent?.temporary) {
  const t = { id: ++seq, url: '', title: 'Новая вкладка', private: !!vpn || priv, zoom: 1 };
  t.temporary = temporary && !vpn;
  if (t.temporary) post('startTemporary', { id: t.id });
  placeTab(t, parent);
  select(t);
  if (url) go(url);
}
function closeTab(t) {
  if (!t) return;
  forgetSnapshot(t);
  const i = tabs.indexOf(t);
  if (!t.private && t.url) closed = [t.url, ...closed].slice(0, 20);
  post('close', { id: t.id });
  promoteChildren(t);
  tabs.splice(i, 1);
  if (!tabs.length) newTab();
  else select(active === t ? tabs[Math.min(i, tabs.length - 1)] : active);
}
function target(input) {
  const s = input.trim();
  if (!s) return '';
  if (
    /^(?:javascript|file|data|blob|chrome|edge|about|vless|trojan|ss|vmess|ftp):/i.test(s) ||
    /^[\w+.-]+:\/\/[^/]*@/i.test(s)
  ) {
    note('Этот адрес нельзя открыть. Ссылки VPN добавляются на панели VPN.');
    return '';
  }
  const local = /^(localhost|127\.0\.0\.1|\[::1\])([:/]|$)/i.test(s);
  if (!/\s/.test(s) && (/^[a-z][\w+.-]*:\/\//i.test(s) || local || s.split('/')[0].includes('.'))) {
    try {
      const u = new URL(/^https?:\/\//i.test(s) ? s : (local ? 'http://' : 'https://') + s);
      if (!u.username && !u.password && /^https?:$/.test(u.protocol)) return u.href;
    } catch {}
  }
  return engines[prefs.engine] + encodeURIComponent(s);
}
function go(s) {
  clearPreview();
  cancelDuo();
  const url = target(s);
  if (!url) return;
  if (offline) return note('VPN остановлен. Сначала отключите его.');
  hide();
  $('#url').blur();
  $('#query').blur();
  document.body.classList.add('web');
  active.missing = false;
  active.search = searchFrom(url);
  missingState();
  Object.assign(active, { url, favicon: '', playing: false, title: new URL(url).hostname, busy: true });
  toolbar();
  post('open', { id: active.id, url, private: active.private, temporary: active.temporary, otp: prefs.otp });
}
function hide() {
  if (which === 'packs') cancelPacks();
  restoreYste();
  returningToSetup = false;
  pinBatch = [];
  if (which === 'store') chromePending = null;
  if (which === 'preview') post('cancelPreview', { ticket: panel.dataset.ticket });
  if (which === 'link') post('cancelLink');
  if (panel.open) {
    suggestion = null;
    panel.close();
    panel.innerHTML = '';
    which = '';
    mountYste();
    show();
  }
}
function dialog(name, title, content, cls = '') {
  if (which === 'packs' && name !== 'packs') cancelPacks();
  closeChat();
  if (prefs.autoSidebar && sideOpen) revealSidebar(false);
  restoreYste();
  closeMixer();
  clearPreview();
  if (duo) {
    cancelDuo();
    toolbar();
  }
  if (!['account', 'import', 'vault', 'link', 'removeEntry', 'setup'].includes(name))
    returningToSetup = false;
  if (which === 'store' && name !== 'store' && marketTab === 'chrome')
    post('chromeStore', { visible: false });
  const wasScreen = panel.classList.contains('screen');
  const old = which === name ? panel.querySelector('.scroll')?.scrollTop : 0;
  which = name;
  panel.className = cls;
  panel.innerHTML =
    (title ? `<div class="row"><h2 id="heading">${title}</h2>${btn('hide', 'Закрыть', 'close')}</div>` : '') +
    content +
    '<div role="status" class="notice"></div>';
  if (['settings', 'vpn', 'account', 'store', 'downloads'].includes(name) && cls !== 'market') {
    panel.className = 'screen ' + name;
    panel.innerHTML = renderScreen(name, title, content);
    panel.querySelector('.scroll').scrollTop = old || 0;
  }
  const switching = panel.open;
  if (!switching) {
    panel.showModal();
    show();
  }
  mountYste();
  revealPanel(name === 'store' ? 'store-' + marketTab : name, switching, wasScreen);
  panel.scrollTop = 0;
  panel.querySelector('[autofocus]')?.focus();
}
const toggle = (k, t, sub = '') =>
  `<button class="line" data-act="toggle:${k}" role="switch" aria-checked="${prefs[k]}"><span class="flex">${t}${sub ? `<small>${sub}</small>` : ''}</span><div class="switch ${prefs[k] ? 'yes' : ''}"></div></button>`;
function wallpapers() {
  return (
    '<div class="wallPicker">' +
    palettes
      .map(([title, a, b, c], i) =>
        i === 5
          ? ''
          : '<button aria-pressed="' +
            (prefs.wall === i) +
            '" class="sample ' +
            (prefs.wall === i ? 'chosen' : '') +
            '" style="background:radial-gradient(ellipse at 75% 5%,' +
            c +
            ',' +
            b +
            ' 45%,' +
            a +
            ')" data-act="wall:' +
            i +
            '">' +
            title +
            '</button>',
      )
      .join('') +
    '</div><div class="row photoTools">' +
    action('photo', 'Выбрать свои обои') +
    (localStorage.getItem('background') ? action('wall:5', 'Мои обои') : '') +
    '</div>'
  );
}
function searchChoices() {
  return `<div class="row wrap">${Object.keys(engines)
    .map((n) => action('engine:' + n, n, prefs.engine === n ? 'chosen' : ''))
    .join('')}</div>`;
}
function settings() {
  dialog(
    'settings',
    'Настройки',
    `<h3>Фон новой вкладки</h3>${wallpapers()}${prefs.wall === 5 ? '<label class="line">Затемнение<input type="range" min="0" max="85" id="shade" value="' + prefs.shade + '"></label>' : ''}<h3>Интерфейс и акцент</h3><div class="row">${action('theme:dark', 'Тёмный', prefs.theme === 'dark' ? 'chosen' : '')}${action('theme:light', 'Светлый', prefs.theme === 'light' ? 'chosen' : '')}<span class="flex"></span>${colors()
      .map(
        (c, i) =>
          `<button title="Акцент ${i + 1}" class="swatch" style="background:${c}" data-act="accent:${i}">${prefs.accent === i ? icon('check') : ''}</button>`,
      )
      .join(
        '',
      )}</div><div class="box">${toggle('clock', 'Часы и дата')}${toggle('tiles', 'Быстрые ссылки')}${toggle('mascot', 'Живой маскот', 'Yste реагирует на музыку, время суток и загрузки.')}${toggle('pinterest', 'Pinterest', 'Чёрный интерфейс и выбор пинов по Alt + ЛКМ. Изменения действуют в новых вкладках.')}${toggle('motion', 'Плавные переходы')}${toggle('autoSidebar', 'Скрывать боковую панель', 'Подведите указатель к левому краю, чтобы показать панель. Отключите для ручного управления.')}${toggle('dense', 'Компактные вкладки')}${toggle('colorful', 'Цветные значки сайтов')}</div><h3>Вкладки и защита</h3><div class="box">${sleepSettings()}${toggle('split', 'Две вкладки по щелчку колёсиком', 'Наведите мышь на одну из сторон, чтобы развернуть её.')}<label class="line">Задержка<select class="field" id="dwell">${[900, 1600, 3000, 5000].map((n) => '<option value="' + n + '" ' + (n === prefs.dwell ? 'selected' : '') + '>' + n / 1000 + ' с</option>').join('')}</select></label>${toggle('previews', 'Предпросмотр при наведении')}${toggle('adblock', 'Блокировать рекламу', 'Блокирует запросы к известным рекламным доменам. Обновите открытую страницу после изменения.')}</div><h3>Обновления</h3><div class="box">${toggle('updates', 'Проверять GitHub при запуске', 'Проверка через прямое подключение. Установка после подтверждения.')}${line('checkVersion', 'Проверить обновления', 'reload', 'v0.9.9')}</div><h3>Профиль и приватность</h3><div class="box">${line('import', 'Перенос данных', 'import')}${line('vault', 'Импортированные пароли', 'private')}${toggle('private', 'Приватные вкладки по умолчанию', 'После перезапуска можно восстановить только обычные вкладки.')}${toggle('passwords', 'Предлагать сохранять логины и пароли', 'Встроенный менеджер WebView2 в обычных вкладках. Отключение не удалит сохранённые данные.')}${toggle('otp', 'Коды из писем', 'Подстановка по нажатию в новых вкладках HTTPS.')}</div><h3>Поисковая система</h3>${searchChoices()}<div></div><small>Нажмите правой кнопкой на быструю ссылку, чтобы изменить или удалить её.</small>`,
    'wide',
  );
}

function menu() {
  dialog(
    'menu',
    '',
    line('new', 'Новая вкладка', 'plus', 'Ctrl T') +
      line('private', 'Режим вкладки', tabModeIcon(active), active.temporary ? 'Временный' : active.private ? 'Приватный' : 'Обычный') +
      line('history', 'История', 'history', 'Ctrl H') +
      line('bookmarks', 'Закладки', 'star') +
      line('import', 'Перенос данных') +
      (active.url
        ? `<hr><div class="row">${btn('smaller', 'Уменьшить', 'min')}<span class="flex" style="text-align:center">${Math.round(active.zoom * 100)}%</span>${btn('larger', 'Увеличить', 'plus')}</div>`
        : '') +
      '<hr>' +
      line('store', 'Webify Store') +
      line('vpn', 'VPN и исключения') +
      line('otp', 'Код из письма') +
      line('account', 'Logify', 'user') +
      line('settings', 'Настройки') +
      line('setup', 'Быстрая настройка'),
    'menu',
  );
}
function privacy() {
  dialog(
    'private',
    tabModeLabel(active),
    `<p>InPrivate работает без расширений. Для разрешённых расширений откройте отдельную временную вкладку. Они не скрывают ваш IP от сайтов. Скачанные файлы и закладки сохраняются.</p><div class="box">${toggle('private', 'Приватные вкладки по умолчанию', 'После перезапуска можно восстановить только обычные вкладки.')}</div>${action('incognito', 'Открыть приватную вкладку', 'primary full')}${temporaryButton()}${vpn ? '<p>Обычные вкладки доступны после отключения VPN.</p>' : action('regular', 'Открыть обычную вкладку', 'full')}`,
  );
}
function bookmarkList(history = false) {
  const list = history ? historyItems : prefs.bookmarks;
  dialog(
    history ? 'history' : 'bookmarks',
    history ? 'История сеанса' : 'Закладки',
    `<p>${history ? 'Только обычные вкладки. При выходе история очищается.' : 'Сохраняются на этом устройстве.'}</p>
 <input class="field" placeholder="Поиск по названию или адресу" id="filter" autofocus>
 <div class="list">${list.map((x, i) => `<div class="row"><button class="line flex" data-act="${history ? 'visit' : 'mark'}:${i}">${icon(history ? 'history' : 'star')}<span class="ellipsis">${esc(x.name)}<small class="ellipsis">${esc(x.url)}</small></span></button>${btn((history ? 'unvisit:' : 'unmark:') + i, 'Удалить', 'close')}</div>`).join('') || '<p>Здесь пока пусто</p>'}</div>${history ? action('clear', 'Очистить историю', 'full') : action('import', 'Перенести данные', 'full')}`,
  );
  $('#filter').oninput = (e) =>
    panel
      .querySelectorAll('.list .row')
      .forEach((row) => (row.hidden = !row.textContent.toLowerCase().includes(e.target.value.toLowerCase())));
}
function vpnPanel() {
  dialog(
    'vpn',
    'Webify VPN',
    `<p>${offline ? 'Клиент остановлен. Новая навигация приостановлена.' : vpn ? `Запущен Xray · ${esc(vpn)}. Доступность удалённого сервера не проверена.` : 'Только для Webify. При смене подключения все открытые вкладки закроются. В режиме VPN доступны только приватные вкладки.'}</p>
 ${
   vpn
     ? action('disconnect', 'Отключить VPN и закрыть вкладки', 'primary full')
     : `<form id="profiles"><textarea class="field" rows="3" name="link" required placeholder="Вставьте vless://, trojan:// или HTTPS-ссылку на подписку" spellcheck="false"></textarea><small>Профили хранятся до выхода. Подписку загружаем напрямую.</small>
 <button class="btn full">Добавить профили</button></form>
 ${servers.length ? `<select class="field" id="server">${servers.map((x, i) => `<option value="${i}">${esc(x)}</option>`).join('')}</select>${action('connect', 'Запустить VPN и закрыть вкладки', 'primary full')}${action('forget', 'Забыть профили', 'full')}` : ''}`
 }
 <h3>Напрямую без VPN</h3><small>Сайт и его поддомены увидят ваш IP. Запросы к этим доменам с других сайтов тоже пойдут напрямую. ${vpn ? 'Для изменения отключите VPN.' : ''}</small>
 <div class="box">${prefs.exceptions.map((x, i) => `<div class="row"><button class="line flex" data-act="bypass:${i}" ${vpn ? 'disabled' : ''}><span class="flex">${esc(x.host)}</span><div class="switch ${x.on ? 'yes' : ''}"></div></button>${vpn ? '' : btn('drop:' + i, 'Удалить', 'close')}</div>`).join('') || '<small>Нет исключений</small>'}</div>
 ${vpn ? '' : '<form id="domain" class="row"><input class="field" name="host" placeholder="example.org" required><button class="btn">Добавить</button></form>'}`,
  );
}
function direct(url) {
  if (!vpn || !url) return false;
  const h = new URL(url).hostname.toLowerCase().replace(/\.$/, '');
  return prefs.exceptions.some((x) => x.on && (x.host === h || h.endsWith('.' + x.host)));
}
function codePanel() {
  dialog(
    'otp',
    'Код подтверждения',
    `<p>Скопируйте код или текст письма. На сайте HTTPS нажмите на поле для одноразового кода. Нажмите значок конверта на верхней панели и проверьте домен перед подтверждением.</p><div class="box">${toggle('otp', 'Показывать подсказку', 'Применяется к новым вкладкам.')}</div><small>Webify читает буфер только по вашему нажатию. Код не сохраняется и не отправляется автоматически. Чтение почтового ящика не подключено.</small>`,
  );
}
function editLink(i) {
  edit = i;
  let item = prefs.links[i];
  dialog(
    'edit',
    item ? 'Изменить ссылку' : 'Быстрая ссылка',
    `<form id="shortcut"><input class="field" name="name" maxlength="32" placeholder="Название" autofocus required value="${esc(item?.name)}"><input class="field" name="url" required placeholder="Адрес сайта" value="${esc(item?.url)}"><button class="btn primary full">Сохранить</button></form>${item ? action('deleteLink', 'Удалить ссылку', 'full') : ''}`,
  );
}
function busy(op, args = {}) {
  panel.querySelectorAll('button:not([data-act=hide])').forEach((x) => (x.disabled = true));
  note('Подождите…');
  post(op, args);
}
function act(raw) {
  const [a, arg] = raw.split(':'),
    i = Number(arg),
    t = tabs.find((x) => x.id === i);
  switch (a) {
    case 'packs':
      return startPacks();
    case 'privatePacks':
      return startPacks(true);
    case 'manualPack':
      return manualPack();
    case 'applyPacks':
      return applyPacks();
    case 'undoPacks':
      return undoPacks();
    case 'packStyle':
      return editPackStyle(i);
    case 'pickBadge':
      return pickPackStyle({ badge: arg });
    case 'pickTint':
      return pickPackStyle({ color: arg });
    case 'acceptBadge':
      return acceptBadge();
    case 'downloads':
      return downloadsPanel();
    case 'yste':
      return chatPanel();
    case 'chooseMode':
      return chooseChatMode(arg);
    case 'starter':
      return askYste($('#starters').children[i].textContent);
    case 'clearChat':
      return clearChat();
    case 'stopChat':
      post('stopYste');
      return ysteReply({task:chatTask,done:true,stopped:true});
    case 'filterFiles':
      downloadFilter=arg;
      for(const b of panel.querySelectorAll('.dlFilters button'))
        b.setAttribute('aria-pressed',String(b.dataset.act===raw));
      return refreshDownloads();
    case 'downloadAction': {
      const [cmd,key]=arg.split('/');
      return post('downloadAction',{cmd,key});
    }
    case 'weather':
      return weatherPanel();
    case 'locate':
      return setWeather({ auto: true });
    case 'weatherOff':
      return setWeather(null);
    case 'fresh':
    case 'resumeTabs':
      if (which === 'resume') answerResume(a === 'resumeTabs');
      break;
    case 'savePins': {
      const seen = new Set(prefs.bookmarks.map((x) => x.url));
      let added = 0;
      for (const { url, name } of pinBatch)
        if (!seen.has(url)) {
          prefs.bookmarks.unshift({ url, name });
          seen.add(url);
          added++;
        }
      save();
      hide();
      toolbar();
      note('Добавлено в закладки · ' + added);
      break;
    }
    case 'downloadPins': {
      const items = pinBatch;
      hide();
      post('downloadPins', { items });
      note('Выберите папку для изображений');
      break;
    }
    case 'migrate':
      busy('migrate', { kind: arg });
      break;
    case 'preferences':
      busy('preferences');
      break;
    case 'vault':
      dialog('vault', 'Импортированные пароли', '');
      post('vault');
      break;
    case 'dropEntry':
      dialog(
        'removeEntry',
        'Удалить пароль?',
        action('dropConfirmed:' + arg, 'Удалить', 'primary full') + action('vault', 'Назад', 'full'),
      );
      break;
    case 'dropConfirmed':
      post('dropEntry', { id: arg });
      break;
    case 'reveal':
      post('reveal', { id: arg });
      break;
    case 'justify':
      post('justify');
      break;
    case 'photo':
      $('#photo').click();
      break;
    case 'branch':
      if (t) {
        t.folded = !t.folded;
        toolbar();
      }
      break;
    case 'dissolve':
      if (t) {
        promoteChildren(t);
        toolbar();
      }
      break;
    case 'fold':
    case 'rename':
    case 'ungroup': {
      const g = tabs.find((x) => x.group?.id === i)?.group;
      if (!g) return;
      if (a === 'rename') return manageGroup(g);
      if (a === 'fold') g.folded = !g.folded;
      else {
        tabs.forEach((x) => {
          if (x.group === g) delete x.group;
        });
        hide();
      }
      toolbar();
      break;
    }
    case 'extract':
      if (t) moveTab(t, null);
      hide();
      toolbar();
      break;
    case 'logo':
      if (active.url) newTab('', active.private);
      else $('#query').focus();
      break;
    case 'pickLeft':
      if (duo) choosePane(duo.left);
      break;
    case 'pickRight':
      if (duo) choosePane(duo.right);
      break;
    case 'editProfile':
      if (user?.linked) post('editLogify');
      else editProfile();
      break;
    case 'avatar':
      if (user?.linked) { post('editLogify'); break; }
      if (user && which !== 'editProfile') return editProfile();
      chooseFile('image/jpeg,image/png,image/webp', setAvatar);
      break;
    case 'wash':
      customize({ tint: i });
      break;
    case 'sharePhoto':
      return publishPortrait(appearance().photo);
    case 'resetPhoto':
      publishPortrait('');
      break;
    case 'mute':
      toggleTabMute(t);
      break;
    case 'media':
      mediaPanel(t || active, t ? null : $('#actions [data-act="media"]'));
      break;
    case 'checkVersion':
      checkVersion(true);
      break;
    case 'release':
      releaseSheet();
      break;
    case 'updatedConfirm':
      post('exit');
      break;
    case 'installUpdate':
      if (!latest || updating) break;
      updating = true;
      post('installUpdate', { version: latest.version });
      note('Проверяем подпись и готовим обновление…');
      break;
    case 'collapse':
      if(chatOpen) return closeChat();
      if(prefs.autoSidebar) return revealSidebar(!sideOpen);
      if (innerWidth <= 1020) {
        dialog(
          'tabs',
          'Вкладки',
          '<div class="list">' +
            tabs
              .map(
                (x) =>
                  '<div class="row">' +
                  line(
                    'tab:' + x.id,
                    '<span class="ellipsis">' + esc(x.title) + '</span>',
                    tabModeIcon(x),
                  ) +
                  btn('close:' + x.id, 'Закрыть', 'close') +
                  '</div>',
              )
              .join('') +
            '</div>' +
            line('new', 'Новая вкладка', 'plus', 'Ctrl T'),
        );
        break;
      }
      toggleSidebar();
      break;
    case 'min':
    case 'max':
    case 'exit':
      post(a);
      break;
    case 'hide':
      if (which === 'resume') return;
      if (which === 'setup') return act('dismiss');
      if (returningToSetup && ['account', 'import', 'vault', 'link'].includes(which)) {
        if (which === 'link') post('cancelLink');
        return setup(3);
      }
      hide();
      break;
    case 'new':
    case 'incognito':
    case 'regular':
      hide();
      newTab('', a === 'new' ? prefs.private : a === 'incognito');
      break;
    case 'address':
      hide();
      post('focus');
      $('#url').focus();
      $('#url').select();
      break;
    case 'next':
    case 'prev':
      hide();
      select(tabs[(tabs.indexOf(active) + (a === 'next' ? 1 : -1) + tabs.length) % tabs.length]);
      break;
    case 'restore':
      if (closed.length && !vpn) {
        hide();
        newTab(closed.shift(), false);
      } else note('Нет закрытых обычных вкладок');
      break;
    case 'tab':
      hide();
      select(t);
      break;
    case 'close':
      hide();
      closeTab(t || active);
      break;
    case 'original':
      active.missing = false;
      show();
      break;
    case 'home':
      if (!active.url) return $('#query').focus();
      forgetSnapshot(active);
      active.favicon = '';
      active.playing = false;
      active.direct = false;
      active.volume = undefined;
      active.muted = false;
      active.search = null;
      active.missing = false;
      post('close', { id: active.id, keepTemporary: !!active.temporary });
      Object.assign(active, {
        url: '',
        title: 'Новая вкладка',
        back: false,
        forward: false,
        busy: false,
        zoom: 1,
      });
      select(active);
      break;
    case 'back':
    case 'forward':
    case 'reload':
      if (active.url) post(a, { id: active.id });
      else landscape(prefs.wall);
      break;
    case 'smaller':
    case 'larger':
      active.zoom = Math.max(0.5, Math.min(2.5, active.zoom + (a === 'larger' ? 0.1 : -0.1)));
      post('zoom', { id: active.id, value: active.zoom });
      menu();
      break;
    case 'link':
      go(prefs.links[i].url);
      break;
    case 'add':
      editLink(-1);
      break;
    case 'deleteLink':
      prefs.links.splice(edit, 1);
      save();
      style();
      hide();
      break;
    case 'bookmark': {
      if (!active.url) return bookmarkList();
      let index = prefs.bookmarks.findIndex((x) => x.url === active.url);
      if (index >= 0) prefs.bookmarks.splice(index, 1);
      else prefs.bookmarks.unshift({ name: active.title, url: active.url });
      save();
      toolbar();
      note(index < 0 ? 'Добавлено в закладки' : 'Закладка удалена');
      break;
    }
    case 'history':
      bookmarkList(true);
      break;
    case 'bookmarks':
      bookmarkList();
      break;
    case 'clear':
      historyItems = [];
      bookmarkList(true);
      break;
    case 'visit':
      go(historyItems[i].url);
      break;
    case 'mark':
      go(prefs.bookmarks[i].url);
      break;
    case 'unvisit':
      historyItems.splice(i, 1);
      bookmarkList(true);
      break;
    case 'unmark':
      prefs.bookmarks.splice(i, 1);
      save();
      toolbar();
      bookmarkList();
      break;
    case 'menu':
      menu();
      break;
    case 'private':
      privacy();
      break;
    case 'retrySearch':
      if (active.search)
        dialog(
          'retry',
          'Повторить поиск',
          '<p>' +
            esc(active.search.query) +
            '</p>' +
            Object.keys(engines)
              .map(
                (n) =>
                  '<button class="line retryRow" data-act="retry:' +
                  n +
                  '">' +
                  logo(n) +
                  esc(n) +
                  (n === active.search.engine ? ' · текущий' : '') +
                  '</button>',
              )
              .join(''),
        );
      break;
    case 'retry':
      if (active.search && Object.hasOwn(engines, arg))
        go(engines[arg] + encodeURIComponent(active.search.query));
      break;
    case 'step':
      setup(i);
      break;
    case 'returnSetup':
      setup(3);
      break;
    case 'transfer':
      runTransfer();
      break;
    case 'setup':
      setup(0);
      break;
    case 'dismiss':
      prefs.done = true;
      if (!active.url) active.private = !!vpn || prefs.private;
      toolbar();
      save();
      style();
      hide();
      break;
    case 'import':
      if (which === 'setup') returningToSetup = true;
      migration();
      break;
    case 'source':
      busy('import', { source: arg });
      break;
    case 'settings':
      settings();
      break;
    case 'engines':
      providers();
      break;
    case 'wall':
      if (arg == null) return dialog('wall', 'Фон новой вкладки', '<br>' + wallpapers(), 'wide');
      prefs.wall = i;
      landscape(i);
      save();
      style();
      if (which === 'wall') hide();
      else if (which === 'setup') setup(stepIndex);
      else act(which);
      break;
    case 'theme':
    case 'toggle':
    case 'accent':
    case 'engine':
      if (arg === 'previews') snapshots.clear();
      if (a === 'toggle') prefs[arg] = !prefs[arg];
      else prefs[a] = a === 'accent' ? i : arg;
      if (arg === 'sleepTabs') checkSleep();
      if (arg === 'motion')
        for (const t of tabs) if (t.url) post('media', { id: t.id, cmd: 'motion', value: prefs.motion });
      save();
      style();
      if ($('#providers').matches(':popover-open')) {
        $('#providers').hidePopover();
        $('#query').focus();
      } else if (which === 'setup') setup(stepIndex);
      else act(which);
      break;
    case 'vpn':
      vpnPanel();
      break;
    case 'bypass':
    case 'drop':
      if (vpn) return;
      if (a === 'bypass') prefs.exceptions[i].on = !prefs.exceptions[i].on;
      else prefs.exceptions.splice(i, 1);
      save();
      vpnPanel();
      break;
    case 'forget':
    case 'disconnect':
    case 'logout':
    case 'folder':
    case 'zip':
    case 'publish':
      busy(a);
      break;
    case 'install':
      if (which === 'preview') busy(a, { ticket: panel.dataset.ticket });
      break;
    case 'connect':
      busy('connect', {
        index: Number($('#server').value),
        bypass: prefs.exceptions.filter((x) => x.on).map((x) => x.host),
      });
      break;
    case 'account':
      if (which === 'setup') returningToSetup = true;
      account();
      break;
    case 'readCode':
      post('readCode', { id: active.id });
      break;
    case 'fillCode':
      if (suggestion && active.id === suggestion.id) post('fillCode', suggestion);
      hide();
      break;
    case 'otp':
      codePanel();
      break;
    case 'category':
      marketCategory = arg;
      paintMarket();
      break;
    case 'market':
      marketTab = arg;
      store();
      if (arg === 'home') requestCatalog(0);
      break;
    case 'tempInfo':
      return dialog(
        'tempInfo',
        'Временная вкладка',
        '<p>Отдельный профиль с разрешёнными расширениями. Это не InPrivate. Данные сайтов записываются на диск и могут остаться после сбоя. Вкладки не восстанавливаются.</p>' +
          action('newTemp', 'Открыть временную вкладку', 'primary full') +
          action('hide', 'Отмена', 'full'),
      );
    case 'newTemp':
      hide();
      return newTab('', true, null, true);
    case 'addons':
      return addonMenu();
    case 'pinAddon':
      prefs.pinned = pinned().includes(arg) ? pinned().filter((id) => id !== arg) : [...pinned(), arg];
      save();
      toolbar();
      return refreshAddons();
    case 'privateAddon':
      return togglePrivateAddon(arg);
    case 'approveAddon':
      return allowAddon(arg, true);
    case 'launchAddon': {
      if (vpn) return note('Расширения недоступны при VPN');
      const item = installed.find((x) => x.id === arg);
      if (!item) return;
      if (active.private && !item.allowed) return togglePrivateAddon(arg);
      if (active.private && !active.temporary) return act('tempInfo');
      if (!item.popup) return note('У этого расширения нет своего окна.');
      hide();
      const rect = (
        $('#actions [data-act="launchAddon:' + arg + '"]') || $('#actions [data-act="addons"]')
      ).getBoundingClientRect();
      post('popupAddon', {
        extension: arg,
        temporary: !!active.temporary,
        private: active.private,
        x: rect.right,
        y: rect.bottom + 6,
      });
      break;
    }
    case 'downloadChrome': {
      const button = $('#downloadChrome');
      if (!button?.dataset.extension || button.disabled) return;
      chromePending = button.dataset.extension;
      button.disabled = true;
      button.textContent = 'Проверяем…';
      post('downloadChrome', { extension: chromePending });
      break;
    }
    case 'google':
      if (arg === 'home') post('chromeStore', { visible: true, query: '' });
      else post(arg, { id: 900000000 });
      break;
    case 'store':
      marketTab = 'home';
      marketQuery = '';
      marketCategory = 'Все';
      store();
      requestCatalog(0);
      post('installed');
      break;
    case 'catalog':
      requestCatalog(i);
      break;
    case 'submit':
      if (!user) return account();
      if (user.linked && !playerOnline) {
        dialog(
          'link',
          'Подключение к Logify',
          '<p>Для отправки архива откройте приложение входа. Подтвердите публикацию после выбора файла.</p>' +
            action('hide', 'Отменить', 'full'),
        );
        post('publisher');
        return;
      }
      dialog(
        'submit',
        'Отправить на проверку',
        `<p>Автор · <b>${esc(user.name)}</b></p><p>${user.linked ? 'Подтвердите отправку в приложении входа. ' : ''}Выберите ZIP до 2 МБ с manifest.json в корне. Убедитесь, что в архиве нет личных данных. После проверки архив и ваш идентификатор автора будут доступны всем.</p>${action('publish', 'Выбрать и отправить ZIP', 'primary full')}`,
      );
      break;
    case 'builtin':
      busy('builtin', { kind: arg });
      break;
    case 'remove':
      busy('remove', { id: arg });
      break;
    case 'download':
      busy('download', { id: catalog[i].id, digest: catalog[i].digest });
      break;
  }
}
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (el && !el.disabled) {
    e.preventDefault();
    act(el.dataset.act);
  }
});
panel.addEventListener('cancel', (e) => {
  e.preventDefault();
  act('hide');
});
panel.addEventListener('click', (e) => {
  if (e.target !== panel) return;
  let r = panel.getBoundingClientRect();
  if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) act('hide');
});
document.addEventListener('contextmenu', (e) => {
  e.preventDefault();
  let k = e.target.closest('[data-act]')?.dataset.act;
  if (k?.startsWith('link:')) editLink(Number(k.split(':')[1]));
});
$('#tabs').onauxclick = (e) => {
  let tab = e.target.closest('.tab');
  if (e.button === 1 && tab) act(tab.dataset.act.replace('tab', 'close'));
};

$('#drag').onmousedown = (e) => {
  if (!e.button) post(e.detail === 2 ? 'max' : 'drag');
};
$('#url').onfocus = (e) => e.target.select();
$('#url').onblur = (e) => (e.target.value = active.url);
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && chatOpen) return closeChat();
  if (e.key === 'Escape' && sideOpen) return revealSidebar(false);
  if (e.key === 'Escape' && !panel.open) {
    $('#url').blur();
    show();
  }
});
document.addEventListener('submit', (e) => {
  e.preventDefault();
  const f = e.target,
    d = Object.fromEntries(new FormData(f));
  switch (f.getAttribute('id')) {
    case 'askYste':
      return askYste(d.prompt);
    case 'personal':
      customize({ alias: d.alias.trim() });
      account();
      break;
    case 'storeSearch':
      requestCatalog(0);
      break;
    case 'chromeSearch':
      post('chromeStore', { visible: true, query: d.query });
      break;
    case 'group': {
      const g = tabs.find((x) => x.group?.id === Number(d.id))?.group;
      if (!g || !d.title.trim()) return note('Введите название пака');
      Object.assign(g, { name: d.title.trim(), ...badgeStyle });
      hide();
      toolbar();
      break;
    }
    case 'address':
      go($('#url').value);
      break;
    case 'search':
      go($('#query').value);
      break;
    case 'profiles':
      busy('profiles', d);
      f.reset();
      break;
    case 'auth':
      busy('login', d);
      f.reset();
      break;
    case 'domain': {
      let host;
      try {
        const u = new URL('https://' + d.host.trim());
        host = u.hostname;
        if (
          !host.includes('.') ||
          u.host !== host ||
          u.username ||
          u.password ||
          u.pathname !== '/' ||
          u.hash ||
          u.search ||
          !/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(host)
        )
          throw Error();
      } catch {
        return note('Введите домен без пути и порта');
      }
      if (prefs.exceptions.some((x) => x.host === host)) return note('Домен уже есть в списке');
      prefs.exceptions.push({ host, on: false });
      save();
      vpnPanel();
      break;
    }
    case 'shortcut': {
      let url = target(d.url);
      if (!d.name.trim() || !url || url.startsWith(engines[prefs.engine]))
        return note('Проверьте название и адрес');
      prefs.links[edit < 0 ? prefs.links.length : edit] = { name: d.name.trim(), url };
      save();
      style();
      hide();
      break;
    }
  }
});
window.receive = (m) => {
  if (
    m.error ||
    [
      'servers',
      'vpn',
      'published',
      'account',
      'cancel',
      'preview',
      'extensionsChanged',
      'transferred',
      'migration',
      'preferences',
      'vault',
      'import',
    ].includes(m.event)
  ) {
    panel.querySelectorAll('button').forEach((b) => (b.disabled = false));
    if ($('.notice')) $('.notice').textContent = '';
  }
  if (m.event === 'sentToJustify' && which === 'submit') {
    note('Подтвердите отправку в приложении входа');
    return;
  }
  if (m.event === 'waiting') {
    dialog(
      'link',
      'Подтвердите вход',
      '<p>Сравните код с открывшимся окном и подтвердите вход.</p><div class="pairCode">' +
        esc(m.code) +
        '</div><p>Webify получит только имя и идентификатор аккаунта. Вход сохранится до выхода из Webify. Сверьте код в течение 90 секунд.</p>' +
        action('hide', 'Отменить', 'full'),
    );
    return;
  }
  if (m.event === 'unlinked') {
    playerOnline = false;
    toolbar();
    if (which === 'link' || which === 'account' || which === 'submit') account();
  }
  if (m.error) {
    if (chromePending) {
      chromePending = null;
      updateChromeButton();
    }
    updating = false;
    if (active?.busy && !panel.open) {
      active.busy = false;
      toolbar();
    }
    return note(m.error);
  }
  let t = tabs.find((t) => t.id === m.id);
  switch (m.event) {
    case 'packResult':
      return packResult(m);
    case 'reply':
      return ysteReply(m);
    case 'transfer':
      return receiveTransfer(m.item);
    case 'removedTransfer':
      for(const [key,d] of transfers)
        if(!ongoing(d) && (m.all || key===m.key))transfers.delete(key);
      return refreshDownloads();
    case 'hasMedia':
    case 'noMedia':
      if(t?.url){
        t.hasMedia=m.event==='hasMedia';
        wakeTab(t);
        refreshTabList();
      }
      break;
    case 'slept':
      return sleepResult(t,m);
    case 'fullscreen':
      videoFullscreen = m.on;
      if (m.on) {
        clearTimeout(hoverTimer);
        if (duo) duo.hover = null;
        closeMixer();
        clearPreview();
      }
      break;
    case 'weather':
      return acceptWeather(m.token, m.data);
    case 'mix':
      mixCommand(t, m);
      break;
    case 'middle':
      openPair(t, m.url);
      break;
    case 'page-enter':
      if (t && (t === active || t === duo?.left || t === duo?.right)) leaveSidebar();
      break;
    case 'pane-enter':
    case 'pane-leave':
      if (m.event === 'pane-enter') leaveSidebar();
      paneHover(t, m.event === 'pane-enter');
      break;
    case 'thumbnail':
      rememberSnapshot(t, m);
      break;
    case 'audio':
      if (t?.url) {
        t.playing = !!m.playing;
        wakeTab(t);
        syncYste();
        refreshTabList();
      }
      break;
    case 'iconChanged':
      if (t?.url) post('favicon', { id: t.id });
      break;
    case 'favicon':
      if (t && t.url && m.data && (!m.url || m.url === t.url)) {
        t.favicon = m.data;
        refreshTabList();
      }
      break;
    case 'route':
      if (t) {
        t.direct = m.direct;
        hide();
        select(t);
      }
      break;
    case 'version':
      versionResult(m);
      break;
    case 'updated':
      latest = null;
      $('#releaseStar').hidden = true;
      dialog(
        'updated',
        'Обновление установлено',
        '<p>Запустите Webify ещё раз, чтобы открыть новую версию. Предыдущий EXE сохранён рядом в файле .backup.</p>' +
          action('updatedConfirm', 'Закрыть Webify', 'primary full') +
          action('hide', 'Позже', 'full'),
      );
      break;
    case 'noVideo':
    case 'noCaptions':
    case 'pipFailed':
      if (active === t && !panel.open) mediaNotice(m.event);
      break;
    case 'pins': {
      if (t !== active || panel.open) return;
      pinBatch = m.items;
      const save = m.action === 'save';
      dialog(
        'pinBatch',
        save ? 'Сохранить в Webify' : 'Скачать изображения',
        '<p>Выбрано пинов · ' +
          pinBatch.length +
          (save
            ? '　Ссылки останутся в закладках после закрытия браузера.'
            : '　Сохранится доступный на странице размер. Файлы с теми же именами останутся без изменений.') +
          '</p>' +
          '<div class="list">' +
          pinBatch
            .map((x) => '<div class="line ellipsis">' + esc(x.name) + ' · ' + esc(x.id) + '</div>')
            .join('') +
          '</div>' +
          action(save ? 'savePins' : 'downloadPins', save ? 'В закладки' : 'Выбрать папку', 'primary full') +
          action('hide', 'Отмена', 'full'),
      );
      break;
    }
    case 'pinsDone':
      note(
        'Скачано изображений · ' +
          m.count +
          ' из ' +
          m.total +
          (m.count < m.total ? '　Остальные уже есть или недоступны.' : ''),
      );
      break;
    case 'sources':
      if (which === 'import') profileList(m.list);
      break;
    case 'transferred':
      applyTransfer(m);
      break;
    case 'migration':
      finishMigration(m);
      break;
    case 'preferences':
      note('Перенесено настроек сайтов · ' + m.count);
      break;
    case 'vault':
      if (['vault', 'import', 'removeEntry'].includes(which)) vaultList(m);
      break;
    case 'revealed':
      if (which === 'vault') revealEntry(m);
      break;
    case 'portraits':
      return receivePortraits(m);
    case 'portraitSaved':
      return portraitSaved(m);
    case 'sharedProfile':
      if (user?.id && user.id === m.owner) {
        sharedProfile = m.data;
        const old = localAppearance();
        if (user.linked && !m.data && !old.revision && old.photo?.startsWith('data:image/jpeg;'))
          post('logifyPhoto',{owner:user.id,photo:old.photo});
        repaintPortrait();
      }
      break;
    case 'publisher':
      playerOnline = true;
      if (which === 'link') act('submit');
      break;
    case 'disconnected':
      playerOnline = false;
      if (which === 'submit') {
        account();
        note('Подключение закрыто. Профиль Webify сохранён.');
      }
      break;
    case 'init':
      hasJustify = !!m.justify;
      user = m.user || null;
      fetchPortrait(true);
      if (m.damaged) note('Не удалось открыть сохранённый профиль. Войдите заново.');
      prefs = { ...defaults, ...m.prefs };
      if (![5,15,30,60].includes(prefs.sleepMinutes)) prefs.sleepMinutes=15;
      normalReady=!!m.localChat;
      flashReady=!!m.flash;
      if(!normalReady) prefs.ysteMode="flash";
      if(!flashReady || prefs.ysteMode!=="flash") prefs.ysteMode="normal";
      for(const d of m.downloads||[]) transfers.set(d.key,d);
      if (!Object.hasOwn(engines, prefs.engine)) prefs.engine = 'Google';
      style();
      clock();
      newTab();
      if (!prefs.done) setup(0);
      else resumePrompt(m.session);
      if (native) post('installed');
      if (native && prefs.updates) checkVersion(false);
      const watchWeather = new MutationObserver(syncWeather);
      watchWeather.observe(document.body, { attributes: true, attributeFilter: ['class', 'data-wall'] });
      watchWeather.observe(panel, { attributes: true, attributeFilter: ['open'] });
      document.addEventListener('visibilitychange', syncWeather);
      syncWeather();
      break;
    case 'key':
      if (which === 'resume') break;
      if (which === 'store') {
        if (m.cmd === 'close') hide();
        if (marketTab === 'chrome' && m.cmd === 'reload') act('google:reload');
        if (marketTab === 'chrome' && m.cmd === 'address') $('#chromeSearch input').focus();
        break;
      }
      act(m.cmd);
      break;
    case 'popup':
      if (t && !panel.open) newTab(m.url, t.private, t);
      break;
    case 'field':
      if (t && !!t.otp !== m.visible) {
        t.otp = m.visible;
        if (t === active) toolbar();
      }
      break;
    case 'suggest':
      if (t === active && !panel.open && active.otp) {
        suggestion = m;
        dialog(
          'suggest',
          'Код из письма',
          '<p>Заполнить поле на <b>' +
            esc(new URL(m.url).host) +
            '</b>? Сайт может сразу отправить код.</p>' +
            action('fillCode', 'Вставить ' + esc(m.code), 'primary full'),
        );
        setTimeout(() => {
          if (suggestion === m) hide();
        }, 25000);
      }
      break;
    case 'notFound':
      if (!t?.url || m.url !== t.url) break;
      t.missing = true;
      t.busy = false;
      if (t === active) show();
      toolbar();
      break;
    case 'refused':
    case 'title':
    case 'nav':
    case 'load':
      if (m.id === 900000000 && which === 'store' && marketTab === 'chrome') {
        if (m.event === 'refused') note('Переход за пределы магазина заблокирован · ' + m.host);
        if (m.event === 'nav' || m.event === 'load') updateChromeButton(m.url);
        if (m.event === 'load') {
          $('#chromeSearch').setAttribute('aria-busy', String(m.busy));
          if (m.url?.startsWith('https://')) $('#storeHost').textContent = new URL(m.url).host;
        }
        return;
      }
      if (!t || !t.url) return;
      if (m.event === 'title') t.title = m.title || new URL(t.url).hostname;
      if (/^https?:\/\//.test(m.url)) t.url = m.url;
      if (m.event === 'nav') {
        t.search = searchFrom(t.url) || (isSearchPage(t.url) ? t.search : null);
        t.back = m.back;
        t.forward = m.forward;
        if (t === active && t.missing) missingState();
      }
      if (m.event === 'load') {
        t.busy = m.busy;
        wakeTab(t);
        if (t.busy) {
          t.hasMedia = undefined;
          t.favicon = '';
          forgetSnapshot(t);
        } else {
          if (!prefs.motion) post('media', { id: t.id, cmd: 'motion', value: false });
          post('favicon', { id: t.id });
          setTimeout(() => photograph(t), 650);
          if (t.volume != null)
            post('media', { id: t.id, cmd: 'volume', value: t.volume / 100, muted: !!t.muted });
          else if (t.muted) post('media', { id: t.id, cmd: 'mute', value: true });
          if (duo && [duo.left, duo.right].includes(t))
            post('panes', { id: duo.left.id, ratio: duo.ratio, refresh: true });
        }
        if (t.busy) {
          t.otp = false;
          if (t.missing) {
            t.missing = false;
            if (t === active) show();
          }
        }
        if (!t.private && !t.busy) {
          historyItems.unshift({ url: t.url, name: t.title });
          historyItems.length = Math.min(300, historyItems.length);
        }
      }
      toolbar();
      break;
    case 'import': {
      const seen = new Set(prefs.bookmarks.map((x) => x.url)),
        before = seen.size;
      for (const x of m.items)
        if (!seen.has(x.url)) {
          prefs.bookmarks.push(x);
          seen.add(x.url);
        }
      save();
      toolbar();
      note('Добавлено закладок · ' + (seen.size - before));
      break;
    }
    case 'servers':
      servers = m.names;
      vpnPanel();
      break;
    case 'vpn':
    case 'offline':
      if (m.event === 'vpn') vpn = m.name;
      offline = m.event === 'offline';
      snapshots.clear();
      weatherToken++;
      nextWeather = 0;
      tabs = [];
      closed = [];
      hide();
      newTab();
      if (offline) vpnPanel();
      else note(vpn ? 'Клиент VPN запущен' : 'VPN отключён');
      break;
    case 'account':
      user = m.user;
      fetchPortrait(true);
      playerOnline = !!user?.linked;
      toolbar();
      account();
      break;
    case 'addonChanged':
      addonMenu();
      post('installed');
      break;
    case 'installed':
      installed = m.list;
      prefs.pinned = pinned();
      toolbar();
      if (which === 'addons') addonMenu();
      if (which === 'store' && marketTab === 'chrome') updateChromeButton();
      if (which === 'store') {
        if (marketTab === 'mine') store();
        else if (marketTab === 'home') paintMarket();
      }
      break;
    case 'extensionsChanged':
      marketTab = 'mine';
      store();
      post('installed');
      note('Список расширений изменён');
      break;
    case 'preview': {
      const x = m.info;
      if (x.chrome) {
        if (which !== 'store' || marketTab !== 'chrome' || x.chrome !== chromePending) {
          post('cancelPreview', { ticket: x.ticket });
          return;
        }
        chromePending = null;
      }
      panel.dataset.ticket = x.ticket;
      dialog(
        'preview',
        'Добавить расширение?',
        `${x.chrome ? '<small>Chrome Web Store · Подписи проверены<br>' + esc(x.chrome) + '</small>' : ''}<h3>${esc(x.name)} · ${esc(x.version)}</h3><p>${esc(x.description)}</p><h3>Разрешения и сайты</h3><p>${esc(x.access.join(' · ') || 'Не указаны')}</p><small>Устанавливайте только доверенные расширения. Их код может читать данные доступных им страниц.</small>${action('install', 'Установить в обычный профиль', 'primary full')}`,
      );
      break;
    }
    case 'catalog':
      if (m.request !== catalogRequest) break;
      catalog = m.list;
        if (catalog.length) post('portraits',{scope:'store',owners:[...new Set(catalog.map(x=>x.author).filter(Boolean))],request:catalogRequest});
      offset = m.offset;
      catalogMessage = m.problem || '';
      catalogLoading = false;
      if (which === 'store' && marketTab === 'home') paintMarket();
      break;
    case 'published':
      marketTab = 'home';
      store();
      requestCatalog(0);
      note('Расширение отправлено на проверку');
      break;
  }
};
$('#dock').innerHTML =
  '<button data-act="logo" title="Webify">' +
  $('.brand svg').outerHTML +
  '</button><hr>' +
  btn('home', 'На главную') +
  btn('bookmarks', 'Закладки', 'star') +
  btn('history', 'История') +
  btn('downloads', 'Загрузки · Ctrl+J') +
  btn('store', 'Webify Store') +
  btn('vpn', 'VPN') +
  btn('account', 'Logify', 'user');
$('#railSettings').innerHTML = btn('yste', 'Чат с Yste') + btn('settings', 'Настройки');
$('#collapse').innerHTML = btn('collapse', 'Свернуть панель');
$('#addTab').innerHTML = line('new', 'Новая вкладка', 'plus', 'Ctrl T');
$('#win').innerHTML =
  btn('min', 'Свернуть') + btn('max', 'Развернуть или восстановить') + btn('exit', 'Закрыть', 'close');
$('#submit').innerHTML = icon('forward', 22);
bindStudio();
bindDrag();
bindSidebar();
$('#companion').addEventListener('click', greetYste);
$('#photo').onchange = (e) => {
  loadPhoto(e.target.files[0]);
  e.target.value = '';
};
panel.addEventListener('input', (e) => {
  if (e.target.id === 'customPack') return pickPackStyle({ color: e.target.value });
  if (e.target.id === 'shade') {
    prefs.shade = Number(e.target.value);
    customBackground();
  }
});
panel.addEventListener('change', (e) => {
  if (e.target.id === 'sleepDelay') {
    prefs.sleepMinutes=Number(e.target.value);
    save();
    checkSleep();
  }
  if (e.target.id === 'dwell') {
    prefs.dwell = Number(e.target.value);
    save();
  }
  if (e.target.id === 'shade') save();
});
if (native) post('ready');
else receive({ event: 'init', prefs: JSON.parse(localStorage.getItem('webify') || 'null') });
$('#windowDrag').onmousedown = $('#drag').onmousedown;
