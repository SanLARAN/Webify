// Background webviews keep their pages. Only a confirmed WebView2 suspension
// earns a moon, and a late acknowledgement must never put a selected tab to sleep.
const transfers = new Map();
let sleepSequence = 0;
function wakeTab(t) {
  if (!t) return;
  t.idleSince = 0;
  if (!t.sleeping && !t.sleepRequest) return;
  t.sleepRequest = 0;
  t.sleeping = false;
  post('tabPower', { id: t.id, sleep: false });
}
function keepAwake(t) {
  return (
    !prefs.sleepTabs ||
    !t.url ||
    t === active ||
    t.pending ||
    t.busy ||
    t.missing ||
    t.playing ||
    t.hasMedia !== false ||
    duo?.left === t ||
    duo?.right === t ||
    [...transfers.values()].some((d) => d.tab === t.id && ongoing(d))
  );
}
function checkSleep(now = Date.now()) {
  let changed = false;
  for (const t of tabs) {
    if (keepAwake(t)) {
      if (t.sleeping) changed = true;
      wakeTab(t);
      continue;
    }
    t.idleSince ||= now;
    if (t.sleepRequest || t.sleeping || now - t.idleSince < prefs.sleepMinutes * 60000) continue;
    t.sleepRequest = ++sleepSequence;
    post('tabPower', { id: t.id, sleep: true, token: t.sleepRequest });
  }
  if (changed) refreshTabList();
}
function sleepResult(t, m) {
  if (!t) return;
  if (t.sleepRequest !== m.token || keepAwake(t)) {
    if (m.sleeping && !t.sleeping) post('tabPower', { id: t.id, sleep: false });
    if (t.sleepRequest === m.token) t.sleepRequest = 0;
    return;
  }
  t.sleepRequest = 0;
  t.sleeping = !!m.sleeping;
  t.idleSince = Date.now();
  refreshTabList();
}
function sleepMark(t) {
  return t.sleeping
    ? `<small class="sleepMark" title="Вкладка спит" aria-label="Вкладка спит">${icon('moon', 14)}</small>`
    : '';
}
function sleepSettings() {
  const times = [5, 15, 30, 60];
  return (
    toggle(
      'sleepTabs',
      'Спящие вкладки',
      'Фоновые страницы засыпают без перезагрузки. Вкладки с аудио, видео и загрузками остаются активными.',
    ) +
    (prefs.sleepTabs
      ? `<label class="line">Время бездействия<select class="field" id="sleepDelay">${times.map((n) => `<option value="${n}" ${prefs.sleepMinutes === n ? 'selected' : ''}>${n} мин</option>`).join('')}</select></label>`
      : '')
  );
}
setInterval(() => {
  if (native && tabs.length) checkSleep();
}, 15000);

const transferLabels = {
  active: 'Загружается',
  paused: 'Пауза',
  done: 'Готово',
  interrupted: 'Прервано',
  failed: 'Ошибка загрузки',
  cancelled: 'Отменено',
};
const ongoing = (d) => ['active', 'paused', 'interrupted'].includes(d.status);
let downloadFilter = 'all';
function fileSize(bytes) {
  if (!bytes) return '0 Б';
  const unit = Math.max(0, Math.min(4, Math.floor(Math.log(bytes) / Math.log(1024))));
  return (
    Number((bytes / 1024 ** unit).toFixed(1)).toLocaleString('ru') + ' ' + ['Б', 'КБ', 'МБ', 'ГБ', 'ТБ'][unit]
  );
}
function transferBadge() {
  const count = [...transfers.values()].filter(ongoing).length;
  const badge = $('#dock [data-act="downloads"]');
  if (badge) {
    badge.classList.toggle('receiving', count > 0);
    badge.title = (count ? 'Активных загрузок · ' + count : 'Загрузки') + ' · Ctrl+J';
  }
  const stat = $('#library [data-act="downloads"] kbd');
  if (stat) stat.textContent = count || '';
}
function receiveTransfer(d) {
  const before = transfers.get(d.key);
  const now = performance.now();
  if (d.status === 'active' && before && d.bytes >= before.bytes && now > before.stamp) {
    d.speed = ((d.bytes - before.bytes) * 1000) / (now - before.stamp);
  }
  d.stamp = now;
  transfers.set(d.key, d);
  if (before?.status !== d.status) {
    const t = tabs.find((x) => x.id === d.tab);
    wakeTab(t);
    if (t) refreshTabList();
    transferBadge();
    if (d.status === 'done') {
      reactYste('happy', 'Загрузка завершена');
      if (!panel.open) note('Скачано · ' + d.name + '  ·  Ctrl+J');
    }
    if (d.status === 'failed') reactYste('confused', 'Не получилось скачать файл');
    if (d.status === 'active') reactYste('focus', 'Загружаю файл…');
    const old = [...transfers.values()].filter((x) => !ongoing(x)).sort((a, b) => b.started - a.started);
    for (const item of old.slice(150)) transfers.delete(item.key);
  }
  refreshDownloads();
}
function drawDownload(d) {
  const controls = (cmd, title, key) => btn(`downloadAction:${cmd}/${d.key}`, title, key);
  const ext = d.name.match(/\.([a-z0-9]{1,5})$/i)?.[1]?.toUpperCase();
  const live = ongoing(d),
    running = d.status === 'active';
  const ratio = d.total > 0 ? Math.min(100, (d.bytes * 100) / d.total) : null;
  const details = [
    transferLabels[d.status],
    fileSize(d.bytes) + (live && d.total > 0 ? ' из ' + fileSize(d.total) : ''),
    running && d.speed > 0 ? fileSize(d.speed) + '/с' : '',
    d.host,
    new Date(d.started).toLocaleString('ru', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }),
  ]
    .filter(Boolean)
    .map(esc)
    .join(' · ');
  const actions = live
    ? (running ? controls('pause', 'Приостановить', 'pause') : controls('resume', 'Продолжить', 'play')) +
      controls('cancel', 'Отменить загрузку', 'close')
    : (d.status === 'done' ? controls('reveal', 'Показать в папке', 'folder') : '') +
      controls('remove', 'Убрать из списка', 'close');
  return `<div class="fileTile">${ext || icon('file', 20)}</div>
    <div class="fileInfo"><div class="fileTitle">${d.private ? icon('private', 14) : ''}<bdi class="ellipsis" title="${esc(d.name)}">${esc(d.name)}</bdi></div>
    <small>${details}</small>${live ? `<div class="fileTrack"><div class="${ratio == null ? 'unknown' : ''}" style="width:${ratio ?? 34}%"></div></div>` : ''}</div>
    <div class="fileActions">${actions}</div>`;
}
function refreshDownloads() {
  const list = $('#downloadRows');
  if (which !== 'downloads' || !list) return;
  const items = [...transfers.values()].sort(
    (a, b) => Number(ongoing(b)) - Number(ongoing(a)) || b.started - a.started,
  );
  const activeItems = items.filter(ongoing),
    done = items.filter((d) => d.status === 'done');
  const bytes = done.reduce((sum, d) => sum + d.bytes, 0);
  $('#dlHeading').textContent = activeItems.length
    ? 'В процессе · ' + activeItems.length
    : done.length
      ? 'Файлы загружены'
      : 'Всё под рукой';
  $('#dlSummary').textContent = activeItems.length
    ? fileSize(activeItems.reduce((sum, d) => sum + d.bytes, 0)) + ' получено'
    : done.length
      ? 'Готово · ' + done.length + '  /  ' + fileSize(bytes)
      : 'Здесь появятся загрузки с сайтов';
  $('#clearDownloads').disabled = items.length === activeItems.length;
  const q = $('#fileQuery').value.trim().toLowerCase();
  const visible = items.filter(
    (d) =>
      (downloadFilter === 'all' || (downloadFilter === 'active' ? ongoing(d) : d.status === 'done')) &&
      (!q || [d.name, d.host].join(' ').toLowerCase().includes(q)),
  );
  const existing = new Map(Array.from(list.children, (node) => [node.dataset.key, node]));
  visible.forEach((d, i) => {
    const node = existing.get(d.key) || document.createElement('article');
    if (node.lastItem !== d) {
      const focus = node.querySelector(':focus')?.dataset.act;
      node.dataset.key = d.key;
      node.className = 'downloadRow ' + d.status;
      if (node.lastItem?.status === d.status) {
        const template = document.createElement('template');
        template.innerHTML = drawDownload(d);
        node.querySelector('small').textContent = template.content.querySelector('small').textContent;
        const bar = node.querySelector('.fileTrack>div');
        const next = template.content.querySelector('.fileTrack>div');
        if (bar && next) {
          bar.style.width = next.style.width;
          bar.className = next.className;
        }
      } else node.innerHTML = drawDownload(d);
      node.lastItem = d;
      if (focus)
        Array.from(node.querySelectorAll('button'))
          .find((b) => b.dataset.act === focus)
          ?.focus({ preventScroll: true });
    }
    if (list.children[i] !== node) list.insertBefore(node, list.children[i] || null);
    existing.delete(d.key);
  });
  for (const node of existing.values()) node.remove();
  $('#downloadEmpty').hidden = !!visible.length;
  $('#downloadEmpty').textContent = q
    ? 'Ничего не найдено'
    : downloadFilter === 'active'
      ? 'Нет активных загрузок'
      : 'Список пуст';
}
function downloadsPanel() {
  downloadFilter = 'all';
  dialog(
    'downloads',
    'Загрузки',
    `<div class="lifeHero">
    <div><small>WEBIFY  /  CTRL + J</small><h3 id="dlHeading"></h3><div id="dlSummary"></div>
    <button class="openFolder" data-act="downloadAction:folder">${icon('folder', 16)}Папка загрузок</button></div>
    <div class="lifeStage"></div></div>
    <div class="dlTools">
      <div class="dlFilters">${[
        ['all', 'Все'],
        ['active', 'В процессе'],
        ['done', 'Готовые'],
      ]
        .map(
          ([key, title]) =>
            `<button data-act="filterFiles:${key}" aria-pressed="${key === 'all'}">${title}</button>`,
        )
        .join('')}</div>
      <label class="fileFind">${icon('search', 15)}<input type="search" placeholder="Поиск" id="fileQuery" aria-label="Поиск по загрузкам"></label>
    </div>
    <div id="downloadRows"></div><div id="downloadEmpty"></div>
    <div class="dlFoot"><small>Приватные загрузки видны до выхода из Webify.<br>Очистка списка оставит файлы на диске.</small>
    <button id="clearDownloads" data-act="downloadAction:clear">Очистить список</button></div>`,
  );
  $('#fileQuery').oninput = refreshDownloads;
  refreshDownloads();
}

let reactionTimer,
  lastReaction = '',
  moodUntil = 0;
function baseMood() {
  if (chatOpen && answering) return 'thinking';
  if (which === 'downloads' && [...transfers.values()].some((d) => d.status === 'active')) return 'focus';
  if (tabs.some(audible)) return 'music';
  const h = new Date().getHours();
  return h < 6 || h >= 23 ? 'sleepy' : 'idle';
}
function syncYste() {
  const mood = Date.now() < moodUntil ? lastReaction : baseMood();
  if (document.body.dataset.mood !== mood) document.body.dataset.mood = mood;
}
function reactYste(mood, words) {
  if (!prefs.mascot) return;
  lastReaction = mood;
  moodUntil = Date.now() + 3600;
  syncYste();
  const bubble = $('#ysteBubble');
  if (bubble) {
    bubble.textContent = words;
    bubble.hidden = !words || !!active?.url || panel.open;
  }
  clearTimeout(reactionTimer);
  reactionTimer = setTimeout(() => {
    moodUntil = 0;
    if (bubble) bubble.hidden = true;
    syncYste();
  }, 3700);
  window.dispatchEvent(new CustomEvent('yste-reaction', { detail: mood }));
}
function greetYste() {
  const h = new Date().getHours();
  reactYste(
    'happy',
    h < 6 ? 'Ещё не спишь?' : h < 12 ? 'Доброе утро!' : h < 18 ? 'Привет!' : 'Добрый вечер!',
  );
}

let chatOpen = false,
  normalReady = false,
  flashReady = false,
  answering = false,
  chatTask = 0,
  conversation = [],
  privateChat = false,
  regularConversation = [];
function restoreYste() {
  const canvas = $('#panel .lifeStage #companion');
  if (canvas) $('#orbit').append(canvas);
}
function mountYste() {
  const stage = $('#panel .lifeStage');
  if (stage && prefs.mascot) stage.append($('#companion'));
  syncYste();
  window.dispatchEvent(new Event('yste-stage'));
}
function chatLayout(open) {
  slideShell(() => {
    chatOpen = open;
    sideOpen = false;
    document.body.classList.toggle('chatOpen', open);
    sideState();
  });
  $('#ysteChat').inert = !open;
  const trigger = $('#railSettings [data-act="yste"]');
  trigger.setAttribute('aria-expanded', String(open));
  trigger.setAttribute('aria-controls', 'ysteChat');
  // The actual site is a native child window. Reserve room for the drawer
  // without covering the page or changing the active tab.
  syncYste();
  window.dispatchEvent(new Event('yste-stage'));
}
function closeChat() {
  if (!chatOpen) return;
  const wasPrivate = privateChat;
  if (privateChat) {
    clearChat();
    conversation = regularConversation;
    regularConversation = [];
    privateChat = false;
  }
  const canvas = $('#ysteChat #companion');
  if (canvas) $('#orbit').append(canvas);
  chatLayout(false);
  if (wasPrivate || !motionAllowed()) $('#ysteChat').replaceChildren();
  else
    setTimeout(() => {
      if (!chatOpen) $('#ysteChat').replaceChildren();
    }, 300);
}
function chooseChatMode(mode) {
  if (answering || !chatOpen || !['normal', 'flash'].includes(mode)) return;
  if (mode === 'normal' ? !normalReady : !flashReady) return;
  if (prefs.ysteMode !== mode) {
    post('stopYste');
    prefs.ysteMode = mode;
    save();
  }
  updateModes();
  $('#askYste textarea')?.focus({ preventScroll: true });
}
function updateModes() {
  const group = $('#chatModes');
  if (!group) return;
  group.dataset.mode = prefs.ysteMode;
  for (const b of group.querySelectorAll('button')) {
    const name = b.dataset.act.split(':')[1];
    b.setAttribute('aria-pressed', String(name === prefs.ysteMode));
    b.disabled = answering || (name === 'flash' ? !flashReady : !normalReady);
  }
}
function chatPanel() {
  if (chatOpen) return closeChat();
  if (panel.open) hide();
  closeMixer();
  clearPreview();
  if (active.private) {
    regularConversation = conversation;
    if (answering) {
      post('stopYste');
      ysteReply({ task: chatTask, done: true, stopped: true });
    }
    privateChat = true;
    conversation = [];
  }
  const enabled = normalReady || flashReady;
  $('#ysteChat').innerHTML = `<div class="chatTop">
    <strong>Yste</strong><small>${icon('lock', 12)} Локально</small>
    ${btn('clearChat', 'Очистить чат', 'trash')}${btn('yste', 'Свернуть чат', 'close')}</div>
    <div class="chatWelcome">
      <div class="lifeStage"></div>
      <h3>Чем помочь?</h3>
    </div>
    ${
      enabled
        ? `<div id="chatLog" role="log" aria-label="Переписка"></div>
    <div id="starters">${['Что умеет Webify?', 'Объясни, как работает VPN', 'Придумай имя для рыбки'].map((q, i) => `<button data-act="starter:${i}">${q} ${icon('send', 14)}</button>`).join('')}</div>
    <form id="askYste">
      <textarea name="prompt" rows="2" maxlength="1600" required aria-label="Сообщение для Yste" placeholder="Написать Yste…"></textarea>
      <div class="chatCompose">
        <div id="chatModes" role="group" aria-label="Модель">
          <button type="button" data-act="chooseMode:normal">Normal</button>
          <button type="button" data-act="chooseMode:flash">${icon('bolt', 15)}Flash</button>
        </div>
        <button type="submit" class="sendChat" title="Отправить" aria-label="Отправить">${icon('send')}</button>
        ${btn('stopChat', 'Остановить ответ', 'stop', 'stopChat')}
      </div>
    </form>
    <small class="chatPrivacy">${privateChat ? 'Приватный чат очистится при закрытии.' : 'Чат хранится в памяти до выхода.'} <br>Yste видит только переписку и может ошибаться.</small>`
        : '<p>Для локального чата запусти Install-Yste.ps1 из выпуска Webify и перезапусти браузер.</p>'
    }`;
  if (prefs.mascot) $('#ysteChat .lifeStage').append($('#companion'));
  chatLayout(true);
  if (!enabled) return;
  const input = $('#askYste textarea');
  input.onkeydown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      if (!answering) input.form.requestSubmit();
    }
  };
  renderConversation();
  input.focus({ preventScroll: true });
}
function renderConversation() {
  const log = $('#chatLog');
  if (!log) return;
  log.innerHTML = conversation
    .map((row) => `<div class="say ${row.role}">${esc(row.content || 'Думаю…')}</div>`)
    .join('');
  $('#starters').hidden = !!conversation.length;
  $('#ysteChat').classList.toggle('hasReplies', !!conversation.length);
  updateModes();
  $('#askYste .sendChat').hidden = answering;
  $('#askYste .stopChat').hidden = !answering;
  log.scrollTop = log.scrollHeight;
  syncYste();
}
function clearChat() {
  chatTask++;
  conversation = [];
  answering = false;
  post('stopYste');
  renderConversation();
}
function askYste(raw) {
  const content = raw.trim();
  if (answering || !content || !chatOpen || !(normalReady || flashReady)) return;
  conversation.push({ role: 'user', content: content.slice(0, 1600) });
  // Bound context and keep whole turns; never attach page contents.
  const messages = conversation.slice(-1);
  let length = content.length;
  for (let i = conversation.length - 3; i >= 0 && messages.length < 7; i -= 2) {
    const pair = conversation.slice(i, i + 2);
    length += pair[0].content.length + pair[1].content.length;
    if (length > 2600 || pair[1].content.length > 1600) break;
    if (!pair[1].failed) messages.unshift(...pair);
  }
  post('askYste', { task: ++chatTask, mode: prefs.ysteMode, messages });
  conversation.push({ role: 'assistant', content: '' });
  if (conversation.length > 60) conversation.splice(0, 2);
  answering = true;
  moodUntil = 0;
  $('#askYste textarea').value = '';
  renderConversation();
}
function ysteReply(m) {
  if (!answering || m.task !== chatTask) return;
  const row = conversation.at(-1);
  if (m.chunk) {
    row.content += m.chunk;
    const log = $('#chatLog');
    if (log) {
      const bottom = log.scrollHeight - log.scrollTop - log.clientHeight < 45;
      log.lastElementChild.textContent = row.content;
      if (bottom) log.scrollTop = log.scrollHeight;
    }
  }
  if (m.done) {
    answering = false;
    if (m.failed || m.stopped) {
      row.failed = true;
      row.content += m.stopped
        ? ' · Ответ остановлен'
        : ' Не удалось получить ответ. Проверьте установку модели и попробуйте ещё раз.';
    }
    renderConversation();
    reactYste(m.failed ? 'confused' : 'happy', '');
  }
}

// The ten-pixel gutter stays in the shell even when a native page fills the window.
let sideOpen = false,
  hideTimer,
  edgeTimer;
function sideState() {
  const auto = !!prefs.autoSidebar;
  if (!auto) sideOpen = false;
  document.body.classList.toggle('autoSidebar', auto);
  document.body.classList.toggle('revealSide', auto && sideOpen && !chatOpen);
  document.body.classList.toggle('compact', !auto && prefs.compact);
  $('#side').inert = chatOpen || (auto && !sideOpen);
  $('#rail').inert = auto && !sideOpen && !chatOpen;
}
function slideShell(change) {
  cancelAnimationFrame(railFrame);
  const main = $('main'),
    from = main.getBoundingClientRect().left;
  document.body.style.removeProperty('--left');
  main.style.removeProperty('left');
  change();
  const to = main.getBoundingClientRect().left;
  if (!motionAllowed() || to === from) return frame();
  const start = performance.now();
  function move(now) {
    const t = Math.min(1, Math.max(0, (now - start) / 295));
    if (t >= 1) main.style.removeProperty('left');
    else main.style.left = Math.round(to + (from - to) * (1 - t) ** 3) + 'px';
    frame();
    if (t < 1) railFrame = requestAnimationFrame(move);
  }
  move(start);
}
function revealSidebar(open) {
  clearTimeout(hideTimer);
  clearTimeout(edgeTimer);
  hideTimer = 0;
  if (!prefs.autoSidebar || chatOpen || panel.open || sideOpen === open) return;
  if (!open) clearPreview();
  sideOpen = open;
  slideShell(sideState);
  if (open) $('#tabs .selectedRow')?.scrollIntoView({ block: 'nearest' });
}
function leaveSidebar() {
  clearTimeout(edgeTimer);
  if (!sideOpen || chatOpen || !prefs.autoSidebar) return;
  clearTimeout(hideTimer);
  hideTimer = setTimeout(() => {
    if (mediaId || dragging) return leaveSidebar();
    revealSidebar(false);
  }, 320);
}
function bindSidebar() {
  const edge = $('#edgeTrigger');
  edge.onpointerenter = () => {
    clearTimeout(edgeTimer);
    edgeTimer = setTimeout(() => revealSidebar(true), 65);
  };
  edge.onpointerleave = () => clearTimeout(edgeTimer);
  edge.onclick = () => revealSidebar(true);
  document.addEventListener(
    'pointermove',
    (e) => {
      if (!sideOpen) return;
      if (e.clientX <= 282) {
        clearTimeout(hideTimer);
        hideTimer = 0;
      } else if (!hideTimer) leaveSidebar();
    },
    true,
  );
  document.documentElement.addEventListener('pointerleave', leaveSidebar);
  window.addEventListener('blur', leaveSidebar);
}
