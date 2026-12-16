let hasJustify = false,
  folderNumber = 0,
  dragging = null;
function providers() {
  const menu = $('#providers'),
    button = $('#engine');
  menu.innerHTML = Object.keys(engines)
    .map(
      (n) =>
        `<button data-act="engine:${n}" class="line">${logo(n)}<span class="flex">${n}</span>${prefs.engine === n ? icon('check', 16) : ''}</button>`,
    )
    .join('');
  menu.showPopover();
  const rect = button.getBoundingClientRect();
  const above = rect.bottom + menu.offsetHeight + 12 > innerHeight;
  menu.style.left = Math.min(rect.left - 6, innerWidth - menu.offsetWidth - 12) + 'px';
  menu.style.top = (above ? rect.top - menu.offsetHeight - 9 : rect.bottom + 9) + 'px';
  menu.style.transformOrigin = above ? 'bottom left' : 'top left';
  menu.querySelector('button').focus({ preventScroll: true });
}
function renderScreen(name, title, content) {
  const views = {
    settings: ['Настройки', 'settings'],
    downloads: ['Загрузки', 'downloads'],
    store: ['Webify Store', 'store'],
    vpn: ['Webify VPN', 'vpn'],
    account: ['Logify', 'user'],
  };
  const navigation = Object.entries(views)
    .map(
      ([k, [label, key]]) =>
        `<button class="line ${k === name ? 'current' : ''}" data-act="${k}">${icon(key)}${label}</button>`,
    )
    .join('');
  const group =
    name === 'vpn'
      ? `<div class="signal ${vpn && !offline ? 'live' : ''}">${icon('vpn', 50)}<strong>${offline ? 'Соединение прервано' : vpn ? 'Клиент запущен' : 'VPN выключен'}</strong><span>${vpn ? esc(vpn) : 'Только для Webify'}</span></div>`
      : '';
  return `<div class="screenWin">${$('#win').innerHTML}</div><nav class="screenNav"><div class="screenBrand">${$('.brand').innerHTML}</div>${navigation}<div class="spacer"></div>${line('hide', 'К вкладкам', 'back', 'Esc')}</nav><div class="scroll"><section class="sheet"><div class="row"><h2 id="heading">${title}</h2>${btn('hide', 'Вернуться', 'close')}</div>${group}${content}<div role="status" class="notice"></div></section></div>`;
}
function customBackground() {
  const image = localStorage.getItem('background');
  if (prefs.wall === 5 && !image) prefs.wall = 4;
  document.body.classList.toggle('photo', prefs.wall === 5);
  document.body.classList.toggle('dense', !!prefs.dense);
  document.body.classList.toggle('colorful', !!prefs.colorful);
  $('main').style.backgroundImage = prefs.wall === 5 ? 'url("' + image + '")' : '';
  $('main').style.setProperty('--shade', prefs.shade / 100);
}
async function loadPhoto(file) {
  if (!file) return;
  try {
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 25 * 1024 * 1024)
      throw Error();
    const bitmap = await createImageBitmap(file);
    const ratio = Math.min(1, 2560 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width * ratio;
    canvas.height = bitmap.height * ratio;
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    let data = canvas.toDataURL('image/jpeg', 0.88);
    if (data.length > 3600000) data = canvas.toDataURL('image/jpeg', 0.65);
    localStorage.setItem('background', data);
    act('wall:5');
  } catch {
    note('Выберите PNG, JPG или WebP до 25 МБ. Для больших фото уменьшите разрешение.');
  }
}
function revealBranch(t) {
  if (t.group) t.group.folded = false;
  for (let p = t.parent; p; p = p.parent) p.folded = false;
}
function placeTab(t, source) {
  if (!source || !tabs.includes(source)) return tabs.push(t);
  t.parent = source;
  t.group = source.group;
  revealBranch(t);
  let i = tabs.indexOf(source) + 1;
  const branch = new Set([source]);
  while (i < tabs.length && branch.has(tabs[i].parent)) branch.add(tabs[i++]);
  tabs.splice(i, 0, t);
}
function promoteChildren(t, items = tabs) {
  for (const item of items) if (item.parent === t) item.parent = t.parent;
  t.folded = false;
}
function moveTab(source, target, items = tabs) {
  if (!source || source === target) return;
  // Manual folders act on a single tab. Keep descendants in their existing folder.
  promoteChildren(source, items);
  delete source.parent;
  if (!target) {
    delete source.group;
    return;
  }
  if (!target.group) {
    let root = target;
    while (root.parent) root = root.parent;
    const g = { id: ++folderNumber, name: 'Папка ' + folderNumber };
    root.group = g;
    for (const row of items) if (row.parent?.group === g) row.group = g;
    target.group = g;
  }
  source.group = target.group;
  source.group.folded = false;
}
function tabModeIcon(t) {
  return t.temporary ? 'private' : t.private ? 'specter' : 'globe';
}
function tabModeLabel(t) {
  return t.temporary ? 'Временная вкладка' : t.private ? 'Приватная вкладка' : 'Обычная вкладка';
}
function typeMark(t) {
  const label = tabModeLabel(t);
  const mode = tabModeIcon(t);
  const badge = mode === 'specter' ? (t.url ? 'incog' : 'incog solo') : t.temporary ? 'tempMark' : '';
  const size = mode === 'specter' ? (t.url ? 16 : 22) : 11;
  return `<em class="typeMark ${badge}" title="${label}" role="img" aria-label="${label}">${icon(mode, size)}</em>`;
}
function audible(t) {
  return t.playing && !t.muted;
}
function soundMark(t) {
  if (!t.playing && !t.muted) return '';
  const label = (t.muted ? 'Включить звук' : 'Выключить звук') + ' · ' + esc(t.title);
  return `<button class="speaker" aria-label="${label}" title="${label} · ПКМ для настроек"
    data-act="mute:${t.id}" aria-pressed="${!!t.muted}">
    <svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="2">
      <path class="cone" fill="currentColor" stroke="none" d="M2 9.5A1.5 1.5 0 0 1 3.5 8H6l5.1-4.1A.9.9 0 0 1 12.6 4.6v14.8a.9.9 0 0 1-1.5.7L6 16H3.5A1.5 1.5 0 0 1 2 14.5Z"/>
      <g class="waves">
        <path d="M16 8.5a5 5 0 0 1 0 7"/>
        <path d="M16 8.5a5 5 0 0 1 0 7"/>
      </g>
      <path class="cross" pathLength="1" d="m16 9 6 6m0-6-6 6"/>
    </svg>
  </button>`;
}
function refreshTabList() {
  railTabs();
  if (!dragging?.ghost) $('#tabs').innerHTML = tabRows();
}
function tabRows() {
  const children = new Map(),
    folders = new Map(),
    hiddenSound = new Map();
  for (const t of tabs) {
    if (t.parent) {
      if (!children.has(t.parent)) children.set(t.parent, []);
      children.get(t.parent).push(t);
    } else if (t.group) {
      if (!folders.has(t.group)) folders.set(t.group, []);
      folders.get(t.group).push(t);
    }
    if (t.playing || t.muted) {
      // Keep muted children reachable, but give playing children priority.
      const mark = (owner) => {
        if (owner?.folded && (!hiddenSound.has(owner) || audible(t))) hiddenSound.set(owner, t);
      };
      for (let p = t.parent; p; p = p.parent) mark(p);
      mark(t.group);
    }
  }
  let selected = active;
  for (let p = active?.parent; p; p = p.parent) if (p.folded) selected = p;
  const render = (roots) => {
    const queue = roots.map((t) => [t, 0]).reverse(),
      html = [];
    while (queue.length) {
      const [t, depth] = queue.pop(),
        kids = children.get(t) || [],
        folded = !!t.folded;
      const hidden = hiddenSound.get(t);
      const mix = !hidden || audible(t) || (t.muted && !audible(hidden)) ? t : hidden;
      const fold = kids.length
        ? `<button class="branchControl twist" aria-expanded="${!folded}" title="${folded ? 'Развернуть' : 'Свернуть'} ветку" data-act="branch:${t.id}">${icon('down', 13)}</button>`
        : '';
      const dissolve = kids.length
        ? `<button class="branchControl release" data-act="dissolve:${t.id}" title="Распустить ветку" aria-label="Распустить ветку">${icon('detach', 15)}</button>`
        : '';
      html.push(`<div class="twig ${depth ? 'nested' : ''} ${t === selected ? 'selectedRow' : ''}" style="--level:${Math.min(depth, 4)}">
      ${fold}<button class="tab ${t === active ? 'active' : ''}" data-item="${t.id}" data-act="tab:${t.id}" title="${esc(t.title)}"><div class="siteMark">${tabIcon(t)}${typeMark(t)}</div>
      <span>${esc(t.title)}</span>${sleepMark(t)}${folded && kids.length ? '<small class="branchCount">' + kids.length + '</small>' : ''}
      </button>${soundMark(mix) || (t.url ? btn('media:' + t.id, 'Звук, видео и VPN', 'settings', 'mixButton') : '')}${dissolve}<button class="branchControl kill" title="Закрыть вкладку" aria-label="Закрыть вкладку" data-act="close:${t.id}">${icon('close', 13)}</button></div>`);
      if (!folded) for (let i = kids.length - 1; i >= 0; i--) queue.push([kids[i], depth + 1]);
    }
    return html.join('');
  };
  return tabs
    .map((t) => {
      if (t.parent) return '';
      const g = t.group;
      if (!g) return render([t]);
      const roots = folders.get(g);
      if (!roots) return '';
      folders.delete(g);
      return `<section class="bundle" data-group="${g.id}"><div class="row"><button class="folder" data-act="fold:${g.id}">${icon('folder', 17)}<span class="ellipsis">${esc(g.name)}</span><small>${tabs.filter((x) => x.group === g).length}</small></button>${hiddenSound.has(g) ? soundMark(hiddenSound.get(g)) : ''}${btn('rename:' + g.id, 'Управление папкой', 'edit')}</div><div class="children" ${g.folded ? 'hidden' : ''}>${render(roots)}</div></section>`;
    })
    .join('');
}

function bindDrag() {
  const box = $('#tabs');
  box.addEventListener('pointerdown', (e) => {
    const el = e.target.closest('[data-item]');
    if (e.button !== 0 || !el || e.target.closest('i,.branchControl')) return;
    dragging = { x: e.clientX, y: e.clientY, el, source: tabs.find((t) => t.id === +el.dataset.item) };
  });
  window.addEventListener('pointermove', (e) => {
    const d = dragging;
    if (!d) return;
    if (!d.ghost) {
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 6) return;
      box.setPointerCapture(e.pointerId);
      d.ghost = d.el.cloneNode(true);
      d.ghost.classList.add('ghost');
      document.body.append(d.ghost);
      d.el.classList.add('moving');
    }
    d.ghost.style.left = e.clientX - 76 + 'px';
    d.ghost.style.top = e.clientY - 17 + 'px';
    const hit = document.elementFromPoint(e.clientX, e.clientY);
    const dest = hit?.closest('.tab,.folder');
    if (dest !== d.dest) {
      d.dest?.classList.remove('merging');
      d.dest = dest;
      if (dest && dest !== d.el) dest.classList.add('merging');
    }
    d.target = dest?.dataset.item
      ? tabs.find((t) => t.id === +dest.dataset.item)
      : tabs.find((t) => t.group && t.group.id === +dest?.closest('.bundle')?.dataset.group);
    d.out = !!hit?.closest('#side') && !dest && !hit.closest('.bundle');
  });
  function finish(e) {
    const d = dragging;
    dragging = null;
    if (!d?.ghost) return;
    d.ghost.remove();
    d.el.classList.remove('moving');
    d.dest?.classList.remove('merging');
    if (e.type === 'pointerup' && (d.target || d.out)) {
      moveTab(d.source, d.target);
      toolbar();
      const merged = box.querySelector('[data-group="' + d.source.group?.id + '"]');
      merged?.classList.add('joined');
    } else toolbar();
  }
  window.addEventListener('pointerup', finish);
  window.addEventListener('pointercancel', finish);
  window.addEventListener('blur', finish);
}
function manageGroup(g) {
  dialog(
    'group',
    'Папка вкладок',
    `<form id="group"><input type="hidden" name="id" value="${g.id}"><input class="field" autofocus required name="title" maxlength="36" value="${esc(g.name)}"><button class="btn primary full">Переименовать</button></form><div class="box">${tabs
      .filter((t) => t.group === g)
      .map((t) => line('extract:' + t.id, esc(t.title), 'forward', 'Вынести'))
      .join('')}</div>${action('ungroup:' + g.id, 'Разобрать папку', 'full')}`,
  );
}
