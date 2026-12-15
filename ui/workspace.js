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
function tabRows() {
  const seen = new Set();
  const item = (t) =>
    `<button class="tab ${t === active ? 'active' : ''}" data-item="${t.id}" data-act="tab:${t.id}" title="${esc(t.title)}">${icon(t.busy ? 'reload' : t.private ? 'private' : t.url ? 'globe' : 'home', 15)}<span>${esc(t.title)}</span>${t.url ? '<i class="mixButton" data-act="media:' + t.id + '" title="Звук, видео и VPN">' + icon('sound', 14) + '</i>' : ''}<i data-act="close:${t.id}" title="Закрыть вкладку">${icon('close', 14)}</i></button>`;
  return tabs
    .map((t) => {
      const g = t.group;
      if (!g) return item(t);
      if (seen.has(g)) return '';
      seen.add(g);
      const group = tabs.filter((x) => x.group === g);
      return `<section class="bundle" data-group="${g.id}"><div class="row"><button class="folder" data-act="fold:${g.id}">${icon('folder', 17)}<span class="ellipsis">${esc(g.name)}</span><small>${group.length}</small></button>${btn('rename:' + g.id, 'Управление папкой', 'edit')}</div><div class="children" ${g.folded ? 'hidden' : ''}>${group.map(item).join('')}</div></section>`;
    })
    .join('');
}
function moveTab(source, target) {
  if (!source || source === target) return;
  if (!target) {
    delete source.group;
    return;
  }
  const group = target.group || { id: ++folderNumber, name: 'Папка ' + folderNumber };
  source.group = target.group = group;
  group.folded = false;
}
function bindDrag() {
  const box = $('#tabs');
  box.addEventListener('pointerdown', (e) => {
    const el = e.target.closest('[data-item]');
    if (e.button !== 0 || !el || e.target.closest('i')) return;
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
