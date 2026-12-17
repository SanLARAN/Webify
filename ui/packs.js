'use strict';
// Silhouettes share a 32-unit grid, a pair of eyes and a user-selected ink.
const packFriends = {
  cat: ['Кот', 'M4 13Q3-4 9 3L14 8H19L24 3Q30-2 28 14Q33 22 25 27Q16 32 7 28Q-1 25 4 13Z'],
  ghost: ['Дух', 'M4 15C4-2 28-2 28 15V26Q28 33 22 27Q20 25 18 28Q16 32 13 28Q11 25 9 28Q4 32 4 26Z'],
  cup: [
    'Кофе',
    'M3 9Q3 6 6 6H21Q24 6 24 10C34 8 34 24 23 23Q21 29 13 29Q3 29 3 19ZM24 14V19C29 20 29 13 24 14',
  ],
  book: ['Книга', 'M1 8Q1 3 8 5L16 8L24 5Q31 3 31 8V24Q31 27 26 26Q22 25 16 29Q10 25 6 26Q1 27 1 24Z'],
  planet: ['Планета', 'M4 16A12 12 0 0 1 28 16Q37 18 28 22Q16 33 4 22Q-5 18 4 16'],
  bat: [
    'Мышка',
    'M2 7Q5 3 11 12L12 6L16 9L21 6L22 12Q28 3 30 7L31 21L26 19L25 25L21 23Q16 34 11 23L7 25L6 19L1 21Z',
  ],
  game: ['Геймпад', 'M2 16Q4 5 10 7L16 8L22 7Q28 5 30 16L31 24Q30 31 24 26L21 23H11L8 26Q2 31 1 24Z'],
  star: [
    'Звезда',
    'M13 4Q16-2 19 4L22 10L29 11Q34 12 29 17L24 21L25 27Q26 32 20 29L16 26L10 29Q5 32 7 24L8 21L2 16Q-2 12 4 11L10 10Z',
  ],
  fox: ['Лис', 'M2 6Q2 1 7 5L13 9H19L25 5Q30 1 30 6L28 17L31 21L25 23L16 30L7 23L1 21L4 17Z'],
  bulb: ['Идея', 'M4 14A12 12 0 1 1 23 24L21 26H11L9 24Q4 21 4 14M12 28H20Q20 32 16 32Q12 32 12 28'],
  leaf: [
    'Росток',
    'M14 10Q5 12 4 2Q14 1 16 8Q19 1 29 2Q27 12 18 10V12Q30 11 26 20L23 27Q16 33 9 27L6 20Q2 11 14 12Z',
  ],
  cloud: ['Облако', 'M8 26C-3 26-1 12 7 13C9 1 23 1 25 13C34 13 35 26 24 26Z'],
  chat: ['Чат', 'M2 12Q2 5 10 5H22Q30 5 30 12V19Q30 25 23 25H16L8 30V25Q2 25 2 19Z'],
  hat: ['Чародей', 'M6 22L10 11Q14 0 26 3L22 9L26 22Q36 24 28 28Q16 32 4 28Q-4 24 6 22'],
  bunny: ['Заяц', 'M7 14Q0-3 9 1Q13 2 14 12H18Q19 2 23 1Q32-3 25 14Q31 19 26 26Q16 34 6 26Q1 19 7 14'],
  bag: [
    'Сумка',
    'M4 13Q4 9 9 9Q9-2 16 1Q23-2 23 9Q28 9 28 13L30 26Q30 30 26 30H6Q2 30 2 26ZM12 9H20Q20 4 16 4Q12 4 12 9',
  ],
  sound: [
    'Наушники',
    'M2 15C2-2 30-2 30 15Q32 17 31 23Q30 27 26 25L24 24Q16 31 8 24L6 25Q2 27 1 23Q0 17 2 15M6 14Q16 7 26 14C24 3 8 3 6 14',
  ],
  bear: ['Медведь', 'M4 14C-3 8 6-1 12 7H20C26-1 35 8 28 14Q34 29 16 29Q-2 29 4 14'],
};
const packInks = [
  '#f3f2ed',
  '#c09772',
  '#ff5567',
  '#ff7042',
  '#ffa51f',
  '#55d473',
  '#13bdab',
  '#559aff',
  '#a47bff',
  '#ff67aa',
  '#999ca6',
];
const packTopics = {
  code: ['Разработка', 'ghost', 7],
  design: ['Дизайн', 'cat', 4],
  music: ['Музыка', 'sound', 8],
  gaming: ['Игры', 'game', 3],
  video: ['Видео', 'bat', 2],
  news: ['Новости', 'planet', 6],
  social: ['Общение', 'chat', 9],
  shopping: ['Покупки', 'bag', 5],
  study: ['Учёба', 'book', 1],
  work: ['Работа', 'cup', 0],
  travel: ['Путешествия', 'cloud', 7],
  reading: ['Чтение', 'hat', 8],
  science: ['Наука', 'bulb', 4],
  finance: ['Финансы', 'leaf', 5],
  sports: ['Спорт', 'bear', 3],
  food: ['Еда', 'bunny', 9],
};
function packColor(color, fallback = 4) {
  return /^#[a-f0-9]{6}$/i.test(color) ? color : packInks[fallback];
}
function packBadge(g, size = 21, happy = false) {
  const shape = Object.hasOwn(packFriends, g.badge) ? g.badge : 'cat';
  const y = ['bunny', 'leaf', 'hat', 'sound'].includes(shape) ? 20 : 17;
  const eyes = happy ? 'M10 1q2-5 4 0M18 1q2-5 4 0' : 'M12 -2v3M20 -2v3';
  return `<svg class="packFriend" width="${size}" height="${size}" viewBox="0 0 32 32" aria-hidden="true">
    <path fill="${packColor(g.color)}" fill-rule="evenodd" d="${packFriends[shape][1]}"/>
    <g transform="translate(0 ${y})"><path class="friendEyes" stroke="#151419" stroke-width="2.55" stroke-linecap="round" fill="none" d="${eyes}"/></g></svg>`;
}
let privatePacks = false,
  badgeStyle,
  packDraft = [],
  packRun = null,
  lastPacks = [];
function styleGrid(g) {
  badgeStyle = { badge: Object.hasOwn(packFriends, g.badge) ? g.badge : 'cat', color: packColor(g.color) };
  return `<div class="packStudio">
    <div id="packHero">${packBadge(badgeStyle, 106, true)}</div>
    <div class="packShapes" role="group" aria-label="Персонаж">${Object.entries(packFriends)
      .map(
        ([badge, [label]], i) =>
          `<button type="button" title="${label}" aria-label="${label}" aria-pressed="${badgeStyle.badge === badge}" data-act="pickBadge:${badge}">${packBadge({ badge, color: packInks[[4, 0, 1, 1, 3, 2, 3, 4, 4, 4, 5, 6, 7, 8, 9, 10, 8, 9][i]] }, 29)}</button>`,
      )
      .join('')}</div>
    <div class="packColors" role="group" aria-label="Цвет">${packInks
      .map(
        (c, i) =>
          `<button type="button" style="--inkForPack:${c}" data-act="pickTint:${c}" aria-label="${['Белый', 'Кофейный', 'Красный', 'Оранжевый', 'Янтарный', 'Зелёный', 'Бирюзовый', 'Синий', 'Фиолетовый', 'Розовый', 'Серый'][i]}" aria-pressed="${c === badgeStyle.color}"></button>`,
      )
      .join('')}
      <label title="Свой цвет"><input type="color" aria-label="Свой цвет" id="customPack" value="${badgeStyle.color}"></label>
    </div></div>`;
}
function pickPackStyle(diff) {
  Object.assign(badgeStyle, diff);
  $('#packHero').innerHTML = packBadge(badgeStyle, 106, true);
  $('#customPack').value = badgeStyle.color;
  for (const b of panel.querySelectorAll('.packStudio button')) {
    const [a, v] = b.dataset.act.split(':');
    b.setAttribute('aria-pressed', String((a === 'pickBadge' ? badgeStyle.badge : badgeStyle.color) === v));
  }
}
function manageGroup(g) {
  dialog(
    'group',
    'Оформление пака',
    `<form id="group"><input type="hidden" name="id" value="${g.id}">${styleGrid(g)}
    <div class="packSave"><input class="field" autofocus required aria-label="Название пака" name="title" maxlength="36" value="${esc(g.name)}"><button class="btn primary">Сохранить</button></div></form>
    <div class="packMembers">${tabs
      .filter((t) => t.group === g)
      .map((t) => line('extract:' + t.id, esc(t.title), 'forward', 'Вынести'))
      .join('')}</div>
    ${action('ungroup:' + g.id, 'Распустить пак', 'full')}`,
    'packPanel',
  );
}
// A branch is indivisible. A mixed, temporary or already packed descendant
// disqualifies the whole branch. Only the root's short title and host leave the UI.
function packCandidates(items, privateOnly = false) {
  const roots = new Map(),
    groups = new Map();
  for (const t of items) {
    const root = roots.get(t.parent) || t;
    roots.set(t, root);
    if (!groups.has(root)) groups.set(root, { root, rows: [], url: root.url });
    const group = groups.get(root);
    group.rows.push(t);
    if (t.group || t.private !== privateOnly || t.direct || t.temporary || !/^https?:\/\//i.test(t.url))
      group.skip = true;
  }
  return [...groups.values()].filter((g) => !g.skip && !g.root.parent);
}
function packPrompt({ root }) {
  const host = new URL(root.url).hostname.replace(/^www\./, '').replace(/[^a-z0-9.-]/gi, '');
  const title = String(root.title || '')
    .replace(/(?:https?:\/\/|www\.)\S+|\S+[?&#]\S*|\S+@\S+|[\x00-\x1f]/gi, ' ')
    .trim()
    .slice(0, 72);
  return { host, title, private: root.private };
}
function packSuggestions(groups, labels) {
  const byTopic = new Map();
  for (const [i, g] of groups.entries()) {
    const topic = labels[i];
    const host = packPrompt(g).host;
    const known = Object.hasOwn(packTopics, topic);
    const key = known ? topic : 'site:' + host;
    if (!byTopic.has(key)) {
      const [name, badge, n] = known ? packTopics[topic] : [host.slice(0, 36), 'planet', 6];
      byTopic.set(key, { name, badge, color: packInks[n], groups: [] });
    }
    byTopic.get(key).groups.push(g);
  }
  return [...byTopic.values()].filter((g) => g.groups.length > 1);
}
function cancelPacks() {
  if (packRun) post('stopYste');
  packRun = null;
  packDraft = [];
}
function privatePackButton() {
  if (privatePacks || packCandidates(tabs, true).length < 2) return '';
  return (
    '<div class="packPrivate"><small>Отдельно, локально и без сохранения</small>' +
    action('privatePacks', 'Разобрать приватные', 'full') +
    '</div>'
  );
}
function startPacks(privateOnly = false) {
  privatePacks = privateOnly;
  const groups = packCandidates(tabs, privatePacks);
  const reason =
    groups.length < 2
      ? privatePacks
        ? 'Откройте две приватные вкладки вне паков.'
        : 'Нужно хотя бы две обычные вкладки вне паков. Ветки останутся вместе.'
      : answering
        ? 'Yste отвечает в чате. Дождитесь ответа или соберите пак вручную.'
        : !normalReady && !flashReady
          ? 'Для подбора по темам установите локальную модель Yste.'
          : '';
  if (reason) return packEmpty(reason);
  packRun = { task: ++chatTask, groups };
  dialog(
    'packs',
    'Умные паки',
    `<div class="packWait" role="status">${packBadge({ badge: 'ghost', color: packInks[8] }, 76, true)}<strong>Yste подбирает темы…</strong>
    <small>Локально · названия и домены ${privatePacks ? 'приватных' : 'обычных'} вкладок</small></div>${action('hide', 'Отменить', 'full')}`,
    'packPanel',
  );
  post('packTabs', {
    task: packRun.task,
    privateOnly: privatePacks,
    mode: normalReady ? 'normal' : 'flash',
    tabs: groups.map(packPrompt),
  });
}
function packEmpty(reason) {
  dialog(
    'packs',
    'Умные паки',
    `<div class="packWait idle">${packBadge({ badge: 'cat' }, 76, true)}<p>${reason}</p></div>
    ${privatePackButton()}
    ${packCandidates(tabs, privatePacks).length > 1 ? action('manualPack', 'Выбрать вручную', 'primary full') : ''}
    ${lastPacks.length ? action('undoPacks', 'Отменить последнюю сборку', 'full') : ''}`,
    'packPanel',
  );
}
function packResult(m) {
  if (which !== 'packs' || !packRun || packRun.task !== m.task) return;
  const { groups } = packRun;
  packRun = null;
  if (m.failed || m.labels?.length !== groups.length)
    return packEmpty('Не удалось получить ответ от Yste. Попробуйте ещё раз.');
  packDraft = packSuggestions(groups, m.labels);
  if (!packDraft.length) return packEmpty('Общих тем не нашлось. Можно собрать свой пак.');
  previewPacks();
}
function manualPack() {
  packDraft = [
    { name: 'Мой пак', badge: 'cat', color: packInks[4], groups: packCandidates(tabs, privatePacks) },
  ];
  previewPacks(true);
}
function previewPacks(manual = false) {
  dialog(
    'packs',
    privatePacks ? 'Приватные паки' : manual ? 'Свой пак' : 'Умные паки',
    `
    <p>${manual ? 'Выберите вкладки для нового пака.' : 'Yste подобрала темы на этом компьютере. Значки можно менять.'}</p>
    <div id="packList">${packDraft
      .map(
        (g, i) => `<section class="packIdea">
      <div class="packSave"><button data-act="packStyle:${i}" title="Изменить значок" aria-label="Изменить значок">${packBadge(g, 34)}</button>
      <input maxlength="36" aria-label="Название пака" value="${esc(g.name)}"><small>${g.groups.length}</small></div>
      ${g.groups.map(({ root, rows }) => `<label><input type="checkbox" checked>${tabIcon(root)}<span class="ellipsis">${esc(root.title)}</span>${rows.length > 1 ? '<small>+' + (rows.length - 1) + '</small>' : ''}</label>`).join('')}
    </section>`,
      )
      .join('')}</div>
    <div id="packEdit" hidden></div>
    <div class="packFoot">${manual ? '' : action('manualPack', 'Вручную')}${action('applyPacks', 'Собрать', 'primary')}</div>
    ${privatePackButton()}
    ${lastPacks.length ? action('undoPacks', 'Отменить последнюю сборку', 'full') : ''}`,
    'packPanel',
  );
}
function editPackStyle(i) {
  const box = $('#packEdit');
  box.dataset.index = i;
  box.innerHTML = styleGrid(packDraft[i]) + action('acceptBadge', 'Готово', 'full primary');
  box.hidden = false;
  $('#packList').hidden = $('.packFoot').hidden = true;
  box.querySelector('[aria-pressed=true]').focus();
}
function acceptBadge() {
  const i = +$('#packEdit').dataset.index;
  const g = Object.assign(packDraft[i], badgeStyle);
  const b = panel.querySelectorAll('.packIdea button')[i];
  b.innerHTML = packBadge(g, 34);
  $('#packEdit').hidden = true;
  $('#packEdit').replaceChildren();
  $('#packList').hidden = $('.packFoot').hidden = false;
  b.focus();
}
function applyPacks() {
  const current = new Map(packCandidates(tabs, privatePacks).map((g) => [g.root, g]));
  const plan = [];
  for (const [i, el] of [...panel.querySelectorAll('.packIdea')].entries()) {
    const { badge, color, groups } = packDraft[i];
    const name = el.querySelector('input').value.trim();
    const rows = [];
    for (const [j, check] of [...el.querySelectorAll('input[type=checkbox]')].entries()) {
      if (!check.checked) continue;
      const group = groups[j],
        now = current.get(group.root);
      if (
        !now ||
        group.url !== now.url ||
        now.rows.length !== group.rows.length ||
        now.rows.some((t, k) => t !== group.rows[k])
      )
        return note('Вкладки изменились. Откройте паки ещё раз.');
      rows.push(...now.rows);
    }
    if (!rows.length) continue;
    if (!name || rows.length < 2) return note('Укажите название и выберите хотя бы две вкладки в паке.');
    plan.push({ name, badge, color, rows });
  }
  if (!plan.length) return note('Выберите вкладки');
  lastPacks = plan.map(({ name, badge, color, rows }) => {
    const g = { id: ++folderNumber, name, badge, color, folded: false };
    for (const t of rows) t.group = g;
    return g.id;
  });
  hide();
  toolbar();
  for (const id of lastPacks) $('#tabs [data-group="' + id + '"]')?.classList.add('joined');
  $('#tabs [data-group="' + lastPacks[0] + '"]')?.scrollIntoView({ block: 'nearest' });
  note('Паки созданы. Отменить можно в меню «Паки».');
}
function undoPacks() {
  for (const t of tabs) if (lastPacks.includes(t.group?.id)) delete t.group;
  lastPacks = [];
  hide();
  toolbar();
}
