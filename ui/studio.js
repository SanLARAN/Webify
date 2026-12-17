let videoFullscreen = false,
  duo = null,
  hoverTimer,
  previewToken = 0,
  previewId,
  previewTimer,
  mediaId;
// Keep only recent previews in memory. Invisible WebViews cannot reliably capture.
const snapshots = new Map();
function photograph(t) {
  if (t?.url && prefs.previews && native && !panel.open && !t.missing && (t === active || duo?.left === t)) {
    t.generation ??= 1;
    post('capture', { id: t.id, token: t.generation });
  }
}
function forgetSnapshot(t) {
  t.generation = (t.generation || 1) + 1;
  snapshots.delete(t.id);
}
function rememberSnapshot(t, m) {
  if (!t?.url || !prefs.previews || !tabs.includes(t) || t.generation !== m.token || !m.data) return;
  snapshots.delete(t.id);
  snapshots.set(t.id, m.data);
  let bytes = 0;
  for (const id of [...snapshots.keys()].reverse()) {
    bytes += snapshots.get(id).length;
    if (bytes > 12000000) snapshots.delete(id);
  }
  if (previewId === t.id && !mediaId) showCard(t, m.data);
}
function clearPreview() {
  clearTimeout(previewTimer);
  previewToken++;
  if (previewId != null && native) post('card', { hide: true });
  previewId = null;
}
function previewTab(t, y) {
  clearPreview();
  if (mediaId || !prefs.previews || panel.open || !t) return;
  previewTimer = setTimeout(() => {
    if (dragging?.ghost || panel.open || !tabs.includes(t)) return;
    previewId = t.id;
    t.previewY = y;
    showCard(t, snapshots.get(t.id));
    photograph(t);
  }, 320);
}
function showCard(t, image = '') {
  if (native)
    post('card', {
      key: 'preview-' + previewToken,
      title: t.title,
      detail: t.url ? new URL(t.url).hostname : 'Webify',
      image,
      y: t.previewY,
    });
}
function tabIcon(t) {
  if (!t.url && tabModeIcon(t) === 'specter') return '';
  return t.favicon
    ? `<img width="19" height="19" alt="" src="data:image/png;base64,${t.favicon}">`
    : t.url
      ? `<b>${esc(new URL(t.url).hostname.replace(/^www\./, '')[0].toUpperCase())}</b>`
      : icon('home', 17);
}
function railTabs() {
  const html = tabs
    .map(
      (t) =>
        `<div class="railEntry"><button class="railTab${t === active ? ' chosen' : ''}" data-item="${t.id}" data-act="tab:${t.id}" aria-label="${esc(t.title)}">${tabIcon(t)}${typeMark(t)}${sleepMark(t)}</button>${soundMark(t)}</div>`,
    )
    .join('');
  if ($('#railTabs').innerHTML !== html) {
    $('#railTabs').innerHTML = html;
    $('#railTabs .chosen')?.scrollIntoView({ block: 'nearest' });
  }
}
function bindStudio() {
  for (const area of [$('#rail'), $('#side')])
    area.addEventListener('pointerenter', () => photograph(active));
  Object.assign(paths, {
    sound: 'M3 9h4l5-4v14l-5-4H3ZM16 8q4 4 0 8M19 5q7 7 0 14',
    pip: 'M21 10V4H3v16h6M12 12h10v8H12Z',
    captions: 'M2 5h20v14H2ZM10 10q-5-2-5 2t5 2M19 10q-5-2-5 2t5 2',
    split: 'M3 4h18v16H3ZM12 4v16',
    shield: 'M12 2 3 6v5q0 7 9 11 9-4 9-11V6ZM8 12l3 3 5-6',
  });
  for (const root of [$('#tabs'), $('#railTabs')]) {
    root.addEventListener('pointerover', (e) => {
      const item = e.target.closest('[data-item]');
      if (!item || item.contains(e.relatedTarget) || previewId === Number(item.dataset.item)) return;
      previewTab(
        tabs.find((t) => t.id === +item.dataset.item),
        item.getBoundingClientRect().top - 9,
      );
    });
    root.addEventListener('pointerleave', clearPreview);
    root.addEventListener('pointerdown', clearPreview);
    root.addEventListener('wheel', clearPreview);
    root.addEventListener('contextmenu', (e) => {
      const button = e.target.closest('.speaker, .mixButton, [data-item]');
      if (button) {
        e.preventDefault();
        const id = Number(button.dataset.item || button.dataset.act.split(':')[1]);
        mediaPanel(tabs.find((t) => t.id === id));
      }
    });
  }
  $('#railTabs').onauxclick = (e) => {
    const el = e.target.closest('[data-item]');
    if (el && e.button === 1) act('close:' + el.dataset.item);
  };
  window.addEventListener('blur', clearPreview);
  document.addEventListener('pointerdown', closeMixer, true);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeMixer();
  });
  window.addEventListener('resize', closeMixer);
  $('#releaseStar').onpointerenter = () => {
    if (!latest || mediaId) return;
    clearPreview();
    previewId = -1;
    post('card', {
      title: 'Webify ' + latest.version,
      detail: latest.notes.slice(0, 108) + '\nНажмите, чтобы открыть',
      update: true,
      y: $('#releaseStar').getBoundingClientRect().bottom - 128,
    });
  };
  $('#releaseStar').onpointerleave = clearPreview;
}
function cancelDuo() {
  if (!duo) return;
  clearTimeout(hoverTimer);
  cancelAnimationFrame(duo.raf);
  duo = null;
  post('panes', { id: 0 });
  document.body.classList.remove('duo');
}
function animateDuo(to, finish) {
  const d = duo,
    start = performance.now(),
    from = d.ratio;
  cancelAnimationFrame(d.raf);
  const frame = (now) => {
    if (d !== duo) return;
    const f =
      prefs.motion && !matchMedia('(prefers-reduced-motion: reduce)').matches
        ? Math.min(1, Math.max(0, (now - start) / 330))
        : 1;
    d.ratio = from + (to - from) * (1 - (1 - f) ** 3);
    post('panes', { id: d.left.id, ratio: d.ratio });
    if (f < 1) d.raf = requestAnimationFrame(frame);
    else finish?.();
  };
  frame(start);
}
function choosePane(t) {
  if (!duo || duo.finishing) return;
  duo.finishing = true;
  animateDuo(t === duo.left ? 1 : 0, () => select(t));
}
function openPair(source, url) {
  if (mediaId) closeMixer();
  if (offline || source !== active || panel.open || !/^https?:\/\//.test(url)) return;
  if (!prefs.split || source.missing) return newTab(url, source.private, source);
  cancelDuo();
  clearPreview();
  const t = { id: ++seq, url, title: new URL(url).hostname, private: source.private, zoom: 1, busy: true };
  t.temporary = source.temporary;
  placeTab(t, source);
  active = t;
  duo = { left: source, right: t, ratio: 0.995 };
  document.body.classList.add('duo');
  toolbar();
  post('open', {
    id: t.id,
    url,
    private: t.private,
    temporary: t.temporary,
    otp: prefs.otp,
    peer: source.id,
  });
  animateDuo(0.5);
}
function paneHover(t, enter) {
  if (videoFullscreen || mediaId || !duo || duo.finishing || ![duo.left, duo.right].includes(t)) return;
  if (!enter && duo.hover !== t) return;
  clearTimeout(hoverTimer);
  duo.hover = enter ? t : null;
  if (enter)
    hoverTimer = setTimeout(() => {
      if (duo?.hover === t) choosePane(t);
    }, prefs.dwell || 1600);
}
function profileKey() {
  return 'webify:profile:' + (user?.id || user?.name || 'guest');
}
let sharedProfile = null, publicProfile = null, portraitRequest = 0, pendingPortrait = null;
function localAppearance() {
  try { return JSON.parse(localStorage.getItem(profileKey())) || {}; } catch { return {}; }
}
function appearance() {
  const local = localAppearance();
  if (!user?.id) return local;
  if (sharedProfile?.name && user.linked) local.alias = sharedProfile.name;
  if (publicProfile) {
    // When the revision matches we can keep showing the original local animation.
    local.photo = sharedProfile?.revision === publicProfile.revision && sharedProfile.photo
      ? sharedProfile.photo : publicProfile.photo;
  } else if (sharedProfile?.revision && sharedProfile.revision===local.revision || sharedProfile?.photo && !local.revision)
    local.photo = sharedProfile.photo;
  return local;
}
function fetchPortrait(reset = false) {
  if (reset) {
    sharedProfile = publicProfile = pendingPortrait = null;
    portraitRequest++;
  }
  if (!native || !user?.id || pendingPortrait) return;
  post('sharedProfile');
  post('portraits', {scope:'self',owners:[user.id],request:++portraitRequest});
}
window.addEventListener('focus', () => fetchPortrait());
function repaintPortrait() {
  toolbar();
  for (const el of panel.querySelectorAll('.profilePicture')) el.innerHTML = portrait();
  if (which === 'account') account();
}
function receivePortraits(m) {
  if (m.scope === 'store') {
    if (m.request !== catalogRequest || m.failed) return;
    for (const row of catalog) row.portrait = m.list.find(x => x.owner === row.author)?.photo;
    if (which === 'store' && marketTab === 'home') paintMarket();
    return;
  }
  if (!user?.id || m.request !== portraitRequest || m.failed) return;
  const remote = m.list.find(p => p.owner === user.id);
  if (!remote || remote.revision === publicProfile?.revision) return;
  publicProfile = remote;
  try { localStorage.setItem(profileKey(),JSON.stringify({...localAppearance(),photo:remote.photo,revision:remote.revision})); } catch {}
  repaintPortrait();
}
function publishPortrait(photo) {
  if (!user?.id) return customize({photo});
  if (user.linked) return post('editLogify');
  if (pendingPortrait) return note('Фото уже сохраняется');
  pendingPortrait = {owner:user.id,photo,request:++portraitRequest};
  post('setPortrait',pendingPortrait);
  note('Сохраняем аватар…');
}
function portraitSaved(m) {
  if (!pendingPortrait || m.owner !== user?.id || m.request !== pendingPortrait.request) return;
  const {photo} = pendingPortrait;
  pendingPortrait = null;
  if (m.failed || !m.revision) return note('Аватар не обновлён. Проверьте соединение и повторите.');
  publicProfile = {photo,revision:m.revision};
  post('logifyPhoto',{owner:user.id,photo});
  customize(publicProfile);
  note(photo ? 'Аватар виден всем' : 'Аватар удалён');
}
function portrait() {
  const p = appearance();
  if (/^data:video\/mp4;base64,[a-zA-Z0-9+/=]+$/.test(p.photo || '')) return `<video muted autoplay loop playsinline src="${p.photo}"></video>`;
  if (/^data:image\/(?:jpeg|gif);base64,[a-zA-Z0-9+/=]+$/.test(p.photo || '')) return `<img alt="" src="${p.photo}">`;
  return p.alias || user?.name ? esc((p.alias || user.name).slice(0, 1).toUpperCase()) : icon('user', 21);
}
const washes = ['#beb7ff', '#8fdbc6', '#ffb985', '#eb9eba', '#b5cbe6'];
function profileCard() {
  const p = appearance();
  return `<section class="profileCover" style="--wash:${washes[p.tint] || washes[0]}"><button class="profilePicture" data-act="avatar" title="Выбрать фото">${portrait()}</button><div><b>${esc(p.alias || user?.name || 'Гость')}</b><small>${user ? 'Logify · ' + esc(user.name) : 'Локальный профиль'}</small></div>${action('editProfile', user?.linked ? 'Изменить в Logify' : 'Оформление')}</section>`;
}
function editProfile() {
  const p = appearance();
  dialog(
    'editProfile',
    'Мой профиль',
    `<form id="personal">${profileCard()}<label>Имя в Webify<input class="field" name="alias" maxlength="36" placeholder="${esc(user?.name || 'Гость')}" value="${esc(p.alias)}"></label><p>Цвет обложки</p><div class="row">${washes.map((c, i) => `<button type="button" class="swatch" style="background:${c}" data-act="wash:${i}">${(p.tint || 0) === i ? icon('check') : ''}</button>`).join('')}</div><small>${user?.id ? 'Новое фото будет видно всем в Webify Store и Justify. Имя и цвет остаются на устройстве.' : 'Гостевой профиль хранится на этом устройстве.'}</small>${user?.id && p.photo?.startsWith('data:image/jpeg;') && !publicProfile && !p.revision ? action('sharePhoto','Показать текущее фото всем','full') : ''}<button class="btn primary full">Готово</button>${action('resetPhoto', 'Убрать фото', 'full')}</form>`,
  );
}
function customize(diff) {
  try {
    localStorage.setItem(profileKey(), JSON.stringify({ ...localAppearance(), ...diff }));
    toolbar();
    if (which === 'editProfile') {
      const alias = $('#personal input').value;
      editProfile();
      $('#personal input').value = alias;
    } else if (which === 'account') account();
  } catch {
    note('Не удалось сохранить оформление');
  }
}
async function setAvatar(file) {
  if (!file || file.size > 12e6 || !/^image\/(jpeg|png|webp)$/.test(file.type))
    return note('Выберите PNG, JPG или WebP до 12 МБ');
  const key = profileKey();
  try {
    const img = await createImageBitmap(file),
      size = Math.min(img.width, img.height),
      c = document.createElement('canvas');
    c.width = c.height = 220;
    c.getContext('2d').drawImage(
      img,
      (img.width - size) / 2,
      (img.height - size) / 2,
      size,
      size,
      0,
      0,
      220,
      220,
    );
    img.close();
    if (key === profileKey()) publishPortrait(c.toDataURL('image/jpeg', 0.88));
  } catch {
    note('Не удалось прочитать изображение');
  }
}
let mixSequence = 0;
function closeMixer() {
  if (!mediaId) return;
  mediaId = null;
  mixSequence++;
  post('card', { hide: true });
}
function toggleTabMute(t) {
  if (!t?.url) return;
  const focused = document.activeElement.closest('.speaker');
  const area = focused?.closest('nav, #tabs');
  closeMixer();
  t.muted = !t.muted;
  post('media', { id: t.id, cmd: 'mute', value: t.muted });
  refreshTabList();
  for (const button of document.querySelectorAll(`.speaker[data-act="mute:${t.id}"]`))
    button.classList.add('toggled');
  if (area) {
    const next = area.querySelector(`[data-act="mute:${t.id}"]`) || area.querySelector(`[data-item="${t.id}"]`);
    next?.focus({ preventScroll: true });
  }
}
function mediaPanel(t, anchor) {
  if (!t?.url) return;
  clearPreview();
  clearTimeout(hoverTimer);
  const el = [...document.querySelectorAll(`[data-item="${t.id}"], [data-act="mute:${t.id}"]`)]
    .find((x) => x.offsetWidth && getComputedStyle(x).visibility === 'visible');
  const r = el?.getBoundingClientRect();
  const y = r && r.top > 0 && r.top < innerHeight ? r.top - 8 : 65;
  mediaId = t.id;
  const live = { id: t.id, seq: ++mixSequence, volume: t.muted ? 0 : (t.volume ?? 100), prior: t.volume ?? 100 };
  if (anchor) {
    const rect = anchor.getBoundingClientRect();
    return post('card', {
      x: rect.left + (rect.width - 224) / 2,
      y: rect.bottom + 6,
      live: { ...live, slider: true },
    });
  }
  post('card', {
    title: t.title,
    y,
    detail: vpn
      ? t.direct
        ? 'Напрямую · без VPN'
        : direct(t.url)
          ? 'Исключение сайта'
          : 'Подключён'
      : 'Подключить ↗',
    live: { ...live, direct: !!t.direct, vpn: !!vpn },
  });
}
function mixCommand(t, m) {
  if (!t || mediaId !== t.id || m.seq !== mixSequence) return;
  const id = t.id,
    cmd = m.cmd;
  if (cmd === 'volume') {
    const level = Math.min(100, Math.max(0, Number(m.value) || 0));
    const nativeOnly = !level || (t.muted && level === (t.volume ?? 100));
    t.muted = level === 0;
    if (nativeOnly) post('media', { id, cmd: 'mute', value: t.muted });
    else {
      t.volume = level;
      post('media', { id, cmd, value: level / 100 });
    }
    refreshTabList();
    return;
  }
  closeMixer();
  if (cmd === 'vpn') return act('vpn');
  if (cmd === 'route') return post('route', { id, direct: !t.direct, url: t.url, otp: prefs.otp, muted: !!t.muted });
  if (cmd === 'pip' || cmd === 'tracks' || cmd === 'file') {
    if (t !== active) select(t);
    if (cmd === 'file') {
      const cues = parseCaptions(m.value);
      if (!cues.length) return mediaNotice('noCaptions');
      return post('media', { id, cmd: 'captions', value: cues });
    }
    post('media', { id, cmd });
  }
}

function chooseFile(accept, callback) {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = accept;
  input.onchange = () => {
    if (input.files[0]) callback(input.files[0]);
  };
  input.click();
}
let latest = null,
  updating = false;
function checkVersion(manual) {
  if (!native) return;
  if (manual) note('Проверяем GitHub…');
  post('checkVersion', { manual });
}
function versionResult(m) {
  if (m.unavailable) {
    if (m.manual) note('Не удалось получить выпуск GitHub. Повторите позже.');
    return;
  }
  if (!m.available) {
    if (m.manual) note('Установлена актуальная версия Webify');
    return;
  }
  latest = m;
  $('#releaseStar').hidden = false;
  if (m.manual) releaseSheet();
}
function releaseSheet() {
  if (!latest) return;
  dialog(
    'release',
    'Webify ' + esc(latest.version),
    `<p style="white-space:pre-line">${esc(latest.notes)}</p><small>Проверим подпись и заменим Webify.exe. Изменения вступят в силу при следующем запуске.</small>${action('installUpdate', updating ? 'Устанавливаем…' : 'Установить обновление', 'primary full')}${action('hide', 'Позже', 'full')}`,
  );
}
function mediaNotice(key) {
  const title = {
    noVideo: 'Не найдено HTML5-видео',
    pipFailed: 'Мини-плеер недоступен',
    noCaptions: 'В файле нет субтитров',
  }[key];
  clearPreview();
  previewId = -2;
  const token = previewToken;
  post('card', {
    update: true,
    title,
    detail:
      key === 'noCaptions'
        ? 'Выберите SRT или VTT с временными метками.'
        : 'Запустите ролик и попробуйте кнопку на самом видео.',
    y: 72,
  });
  setTimeout(() => {
    if (previewToken === token) clearPreview();
  }, 3100);
}

// Animate the surface once. Repainting a setting or slider must not restart it.
const motionAllowed = () => prefs.motion && !matchMedia('(prefers-reduced-motion: reduce)').matches;
function revealPanel(key, switching, wasScreen) {
  const previous = panel.dataset.view;
  panel.dataset.view = key;
  if (switching && previous === key) return;
  for (const a of panel.getAnimations()) if (a.id === 'panel-in') a.cancel();
  if (!motionAllowed()) return;
  const ease = getComputedStyle(document.documentElement).getPropertyValue('--ease').trim();
  function enter(node, transform, duration, delay = 0) {
    node?.animate(
      [
        { opacity: 0, transform },
        { opacity: 1, transform: 'none' },
      ],
      { id: 'panel-in', duration, delay, easing: ease, fill: 'backwards' },
    );
  }
  if (panel.classList.contains('screen')) {
    const nav = panel.querySelector('.screenNav');
    if (!switching || !wasScreen) {
      enter(panel, 'scale(.989)', 295);
      enter(nav, 'translateX(-16px)', 340);
    }
    enter(panel.querySelector('.scroll'), 'translateY(14px) scale(.993)', 350, 25);
  } else if (panel.matches('.market,.onboarding')) {
    enter(panel, 'translateY(10px) scale(.99)', 340);
  } else {
    enter(
      panel,
      panel.classList.contains('menu') ? 'translateY(-7px) scale(.95)' : 'translateY(14px) scale(.967)',
      290,
    );
  }
}

// The content is a native child WebView. Move its actual bounds with the toolbar.
let railFrame;
function toggleSidebar() {
  cancelAnimationFrame(railFrame);
  const body = document.body,
    main = $('main'),
    from = main.getBoundingClientRect().left;
  body.style.removeProperty('--left');
  prefs.compact = !prefs.compact;
  railTabs();
  body.classList.toggle('compact', prefs.compact);
  const to = main.getBoundingClientRect().left;
  if (motionAllowed() && from !== to) {
    const start = performance.now();
    let last;
    function move(now) {
      const t = innerWidth <= 1020 ? 1 : Math.min(1, Math.max(0, (now - start) / 310));
      const x = Math.round(to + (from - to) * (1 - t) ** 3);
      if (t === 1) body.style.removeProperty('--left');
      else body.style.setProperty('--left', x + 'px');
      if (last !== x || t === 1) frame();
      last = x;
      if (t < 1) railFrame = requestAnimationFrame(move);
    }
    move(start);
  }
  style();
  save();
}
