'use strict';
const $ = (s) => document.querySelector(s);
const post = (op, data = {}) => window.ipc?.postMessage(JSON.stringify({ op, ...data }));
const title = $('#title'),
  go = $('#go'),
  secondary = $('#secondary');
let skipping = false;
let step = 'initial',
  installed = false,
  chatReady = false,
  adding = false,
  offerChat = false;
function folder(path) {
  $('#path').title = $('#path').textContent = path;
}
function buttons(primary, other = '') {
  go.querySelector('span').textContent = primary;
  secondary.hidden = !other;
  secondary.textContent = other;
  go.disabled = false;
  $('#close').disabled = false;
}
function change(view, heading, product = 'Webify') {
  offerChat = false;
  step = document.body.dataset.step = view;
  title.replaceChildren(
    document.createTextNode(heading),
    document.createElement('br'),
    document.createTextNode(product),
  );
  $('#options').hidden = view !== 'options';
  $('#status').hidden = view === 'options';
  $('.track').hidden = view !== 'busy';
}
function options() {
  change('options', 'Установка');
  buttons('Установить Webify');
}
function progress(m) {
  if (step !== 'busy' || adding !== !!m.chat)
    change('busy', m.chat ? 'Загрузка' : 'Установка', m.chat ? 'чата Yste' : 'Webify');
  adding = !!m.chat;
  $('#action').textContent = m.title;
  $('#message').textContent = m.text || '';
  $('#statusIcon').setAttribute('d', 'M12 3v13m-5-5 5 5 5-5M4 17v2q0 2 2 2h12q2 0 2-2v-2');
  const bar = $('.track');
  bar.classList.toggle('busy', m.percent == null);
  if (m.percent == null) bar.removeAttribute('aria-valuenow');
  else bar.setAttribute('aria-valuenow', m.percent);
  $('.track div').style.width = (m.percent || 0) + '%';
  buttons(adding ? 'Пропустить чат' : 'Устанавливаем…');
  if (skipping && adding) go.querySelector('span').textContent = 'Останавливаем…';
  go.disabled = !adding || skipping;
  $('#close').disabled = true;
}
function finished(info) {
  change('done', 'Webify', 'установлен');
  installed = true;
  $('#statusIcon').setAttribute('d', 'm4 12 5 5 11-11');
  $('#action').textContent = 'Всё готово';
  $('#message').textContent =
    info ||
    (chatReady ? 'Локальный чат с Yste готов к работе.' : 'Можно открыть браузер и настроить его под себя.');
  buttons('Открыть Webify', 'Закрыть');
  window.dispatchEvent(new Event('yste-wave'));
}
function receive(m) {
  if (m.event === 'ready') {
    folder(m.path);
    $('#version').textContent = m.version;
    $('#size').textContent = m.size + ' МБ';
    chatReady = m.chatReady;
    if (chatReady) {
      $('#chat').checked = $('#chat').disabled = true;
      $('#extra').textContent = 'Уже установлен';
    }
    installed = m.installed;
    if (installed) {
      finished(
        'Эта версия уже установлена. ' +
          (chatReady ? 'Локальный чат подключён.' : 'При желании можно добавить локальный чат.'),
      );
      offerChat = !chatReady;
      if (offerChat) buttons('Открыть Webify', 'Добавить чат · 2,5 ГБ');
    } else options();
  } else if (m.event === 'folder') folder(m.path);
  else if (m.event === 'progress') progress(m);
  else if (m.event === 'done') {
    chatReady = m.chatReady;
    finished(m.text);
  } else if (m.event === 'error') {
    installed = m.installed;
    adding = !!m.chat;
    change('error', installed ? 'Webify' : 'Установка', installed ? 'установлен' : 'Webify');
    $('#statusIcon').setAttribute('d', 'M12 4v10m0 4v1');
    $('#action').textContent = m.title;
    $('#message').textContent = m.text;
    buttons('Повторить', installed ? (adding ? 'Открыть Webify' : 'Закрыть') : 'Назад');
  }
}
function begin(chat) {
  skipping = false;
  progress({ title: 'Подготовка файлов', text: 'Проверяем папку установки…' });
  post('install', { desktop: $('#desktop').checked, menu: $('#menu').checked, chat });
}
go.onclick = () => {
  if (step === 'busy') {
    skipping = true;
    go.disabled = true;
    post('skip');
  } else if (step === 'done' || (step === 'error' && installed && !adding)) post('launch');
  else if (step === 'options' || step === 'error')
    begin(($('#chat').checked && !chatReady) || (adding && installed));
};
secondary.onclick = () => {
  if (step === 'done' && offerChat) begin(true);
  else if (step === 'error' && !installed) options();
  else if (step === 'error' && adding) post('launch');
  else post('close');
};
$('#choose').onclick = () => post('choose');
$('#min').onclick = () => post('min');
$('#close').onclick = () => post('close');
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && step !== 'busy') post('close');
});
document.addEventListener('mousedown', (e) => {
  if (e.button === 0 && !e.target.closest('button,label,.sheet')) post('drag');
});
post('ready');
