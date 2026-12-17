let resumeList = [],
  lastSnapshot = '[]';
function saveTabs() {
  if (!native || resumeList.length || vpn || offline) return;
  const rows = tabs
    .filter((t) => !t.private && !t.direct && /^https?:\/\//.test(t.url))
    .map((t) => ({
      tab: t.id,
      parent: t.parent?.id,
      collapsed: !!t.folded,
      url: t.url,
      private: false,
      active: t === active,
      folder: t.group?.id,
      name: t.group?.name,
      badge: t.group?.badge,
      color: t.group?.color,
      folded: !!t.group?.folded,
    }));
  const key = JSON.stringify(rows);
  if (lastSnapshot === key) return;
  lastSnapshot = key;
  post('session', { tabs: rows });
}
function resumePrompt(items) {
  resumeList = (Array.isArray(items) ? items : []).filter((row) => {
    try {
      const url = new URL(row.url);
      return !url.username && !url.password && /^https?:$/.test(url.protocol);
    } catch {
      return false;
    }
  });
  if (!resumeList.length) return;
  lastSnapshot = null;
  const count = resumeList.length;
  const label =
    count % 100 >= 11 && count % 100 <= 14
      ? 'вкладок'
      : count % 10 === 1
        ? 'вкладка'
        : [2, 3, 4].includes(count % 10)
          ? 'вкладки'
          : 'вкладок';
  dialog(
    'resume',
    '',
    `<div class="screenWin">${$('#win').innerHTML}</div>
    <div class="returnStage">
      <div id="resumeFigure" aria-hidden="true"></div>
      <section class="returnSign">
        <span>${icon('collapse', 17)} ${count} ${label}</span>
        <h2 id="heading">Восстановить вкладки?</h2>
        <p>Остались с прошлого раза. Страницы загрузятся, когда вы их откроете.</p>
        <div><button class="btn" data-act="fresh">Начать заново</button>
        <button class="btn primary" data-act="resumeTabs" autofocus>Восстановить ${icon('forward', 16)}</button></div>
      </section>
    </div>`,
    'resumeScene',
  );
}
function answerResume(yes) {
  const list = resumeList;
  resumeList = [];
  hide();
  if (!yes) {
    saveTabs();
    return;
  }
  const groups = new Map(),
    parents = new Map();
  tabs = list.map((item) => {
    const row = {
      id: ++seq,
      url: item.url,
      private: false,
      zoom: 1,
      pending: true,
      title: new URL(item.url).hostname,
      search: searchFrom(item.url),
    };
    const g = item.group;
    if (g) {
      if (!groups.has(g.id)) groups.set(g.id, { id: ++folderNumber, name: g.name, folded: g.folded, badge: g.badge, color: g.color });
      row.group = groups.get(g.id);
    }
    const parent = parents.get(item.parent);
    if (parent && parent.group === row.group) row.parent = parent;
    if (item.tab) parents.set(item.tab, row);
    row.folded = !!item.collapsed;
    return row;
  });
  select(
    tabs[
      Math.max(
        0,
        list.findIndex((row) => row.active),
      )
    ],
    true,
  );
}

// The browser keeps only the user's choice. Approximate coordinates live for one request.
let climate = null,
  weatherToken = 0,
  nextWeather = 0,
  weatherStatus = '',
  weatherTimer;
function conditions(w) {
  if (!w) return 'Погода';
  const code = w.weather_code;
  if (code >= 95) return 'Гроза';
  if (code >= 85 || (code >= 71 && code <= 77)) return 'Снег';
  if (code >= 51) return code < 60 ? 'Морось' : 'Дождь';
  if (code >= 45) return 'Туман';
  return ['Ясно', 'Малооблачно', 'Переменная облачность', 'Пасмурно'][code] || 'Облачно';
}
function paintWeather() {
  const cur = climate?.current;
  const label = cur
    ? Math.round(cur.temperature_2m) + '° · ' + conditions(cur)
    : weatherStatus === 'Получаем погоду…'
      ? 'Погода…'
      : weatherStatus
        ? 'Погода · !'
        : 'Погода';
  const weather = $('#weather');
  weather.textContent = label;
  weather.title =
    weatherStatus || [climate?.place, 'Погода на острове · Open-Meteo'].filter(Boolean).join(' · ');
  const info = $('#weatherInfo');
  if (info)
    info.textContent =
      weatherStatus ||
      (cur
        ? climate.place + ' · ' + label + ' · ветер ' + Math.round(cur.wind_speed_10m) + ' км/ч'
        : 'Освещение меняется по часам устройства.');
  window.islandWeather = climate;
  window.dispatchEvent(new CustomEvent('webify-climate', { detail: climate }));
}
function weatherPanel() {
  dialog(
    'weather',
    'Погода на острове',
    `
    <div id="weatherInfo" role="status"></div>
    <p>Смена дня и ночи работает без сети. Для местной погоды Webify отправит в Open-Meteo координаты с точностью до 0,1° или название города. Обновление каждые 15 минут, пока остров открыт.</p>
    ${action('locate', 'По геопозиции устройства', 'primary full')}
    <form id="city"><input aria-label="Город" class="field" placeholder="Город" required minlength="2" maxlength="90" value="${esc(prefs.weather?.city || '')}"><button class="btn">Применить</button></form>
    <small>Данные Open-Meteo · CC BY 4.0. Координаты не сохраняются. Выбранный город хранится в настройках.</small>
    ${prefs.weather ? action('weatherOff', 'Отключить и забыть город', 'full') : ''}`,
  );
  $('#city').onsubmit = (e) => {
    e.preventDefault();
    const city = $('#city input').value.trim();
    if (city.length >= 2) setWeather({ city });
  };
  paintWeather();
}
function setWeather(mode) {
  weatherToken++;
  climate = null;
  weatherStatus = '';
  nextWeather = 0;
  prefs.weather = mode;
  save();
  weatherPanel();
  syncWeather();
}
function acceptWeather(token, data, problem) {
  if (token !== weatherToken || !prefs.weather) return;
  climate = data || null;
  weatherStatus = problem || (!data ? 'Данные недоступны. Проверьте город и подключение.' : '');
  if (!data) nextWeather = Date.now() + 5 * 60000;
  paintWeather();
}
function syncWeather() {
  clearTimeout(weatherTimer);
  if (
    !native ||
    !prefs.weather ||
    prefs.wall !== 7 ||
    document.hidden ||
    document.body.classList.contains('web') ||
    (panel.open && which !== 'weather')
  )
    return;
  if (nextWeather <= Date.now()) {
    nextWeather = Date.now() + 900000;
    const token = ++weatherToken;
    const current = () => weatherToken === token;
    const fail = (err) => {
      if (!current()) return;
      acceptWeather(token, null, 'Геопозиция недоступна. Разрешите её в Windows или укажите город.');
      if (err?.code === 1) {
        prefs.weather = null;
        save();
        if (which === 'weather') weatherPanel();
      }
    };
    if (!climate) {
      weatherStatus = 'Получаем погоду…';
      paintWeather();
    }
    if (offline) acceptWeather(token, null);
    else if (prefs.weather.city) post('weather', { city: prefs.weather.city, token });
    else if (navigator.geolocation)
      navigator.geolocation.getCurrentPosition(
        ({ coords }) => {
          if (current() && !offline)
            post('weather', { lat: +coords.latitude.toFixed(1), lon: +coords.longitude.toFixed(1), token });
        },
        fail,
        { enableHighAccuracy: false, timeout: 12000, maximumAge: 600000 },
      );
    else fail();
  }
  weatherTimer = setTimeout(syncWeather, Math.min(60000, Math.max(1000, nextWeather - Date.now())));
}
