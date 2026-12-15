(() => {
  if (
    window !== top ||
    location.protocol !== 'https:' ||
    !/(^|\.)pinterest\.(com|ru|fr|de|es|it|ca|jp|co\.uk|com\.au|com\.mx|com\.br)$/i.test(location.hostname)
  )
    return;
  // Define the semantic palette before the first paint. Keep media and brand colors intact.
  const groups = {
    '#0c0c0e': 'background-default',
    '#19191d':
      'background-elevation background-elevated-opaque-default background-subtle background-neutral-weak',
    '#24242a': 'background-secondary background-disabled background-elevated-opaque-subtle',
    '#303037': 'background-elevated-opaque-secondary hover-background-secondary pressed-background-subtle',
    '#35353c': 'hover-background-subtle hover-background-default border-decorative border-disabled',
    '#777781': 'border-interactive',
    '#f5f5f7': 'text-default icon-default text-dark icon-dark border-selected',
    '#d2d2da': 'text-neutral icon-neutral',
    '#aeaeb8': 'text-subtle icon-subtle',
    '#9999a4': 'text-disabled icon-disabled',
    '#a5baff': 'text-link icon-link text-info',
    '#ff7384': 'text-error text-primary',
    '#ff435e': 'icon-primary',
    '#202027': 'background-info-weak',
    '#35191e': 'background-error-weak',
  };
  const tokens = Object.entries(groups).flatMap(([value, keys]) =>
    keys.split(' ').map((k) => '--sema-color-' + k + ':' + value + '!important;'),
  );
  for (const alpha of [50, 60, 70, 80, 90, 95])
    tokens.push(
      '--sema-color-background-elevated-wash-' + alpha + '-default:rgb(24 24 28 / ' + alpha + '%)!important;',
    );
  const css = `
  :root:root, body, #__PWS_ROOT__, [data-color-scheme="light"] {
    ${tokens.join('')}
    --color-background-default:#0c0c0e!important;--color-background-elevation-floating:#19191d!important;
    --color-background-secondary:#24242a!important;--color-text-default:#fafafa!important;
    --color-text-subtle:#aeaeb8!important;--color-icon-default:white!important;
    color-scheme:dark!important;
  }
  html:root, body, #__PWS_ROOT__, [data-test-id="header"],[data-test-id="unauth-header"],[data-test-id="homefeed-feed"]{
    background-color:#0c0c0e!important;color:#f5f5f7!important;
  }
  :is([role=menu],[role=listbox],[data-test-id=popover],[data-test-id=search-suggestions]){background:#1b1b20!important;color:#f7f7fa!important;box-shadow:0 10px 52px #0007,0 0 0 1px #ffffff18!important}
  :is([data-test-id=header],[data-test-id=unauth-header],nav,[role=dialog],main) :is(div,section,aside)[style*="background-color: rgb(255, 255, 255)"]{background-color:#19191d!important}
  [data-test-id=search-box-container],[class*="inputParent_"]{background-color:#232329!important;color:#eee!important;border-radius:17px!important}
  [class*="inputParent_"]:focus-within{box-shadow:0 0 0 2px #a5baff!important}
  input:not([type=submit]):not([type=button]),textarea,[contenteditable=true]{color:#fff!important;caret-color:#fff!important}
  input::placeholder,textarea::placeholder{color:#aaaab5!important}
  [data-test-id=search-box-container] input,[class*="inputParent_"] input{background:transparent!important}
  [data-grid-item] a[href*="/pin/"] img,[data-test-id=pin] a[href*="/pin/"] img,[data-test-id=gated-pin-image] img{border-radius:18px;transition:opacity .18s,outline .18s}
  img[data-webify-picked]{outline:3px solid #fff!important;outline-offset:-5px!important;border-radius:18px!important;filter:brightness(.76)}
  [data-webify-card]{isolation:isolate}
  [data-webify-static]{position:relative}
  [data-webify-card]::after{content:'✓';position:absolute;inset:12px auto auto 12px;width:29px;height:29px;display:grid;place-items:center;z-index:99;background:white;color:black;border-radius:50%;font:600 17px system-ui;pointer-events:none;box-shadow:0 2px 9px #0003}
  `;
  function paint() {
    if (!document.documentElement) return;
    if ('adoptedStyleSheets' in document) {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(css);
      document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
    } else {
      const style = document.createElement('style');
      style.textContent = css;
      document.documentElement.append(style);
    }
  }
  if (document.documentElement) paint();
  else {
    const watcher = new MutationObserver(() => {
      if (document.documentElement) {
        watcher.disconnect();
        paint();
      }
    });
    watcher.observe(document, { childList: true });
  }
  function install() {
    const selected = new Map(),
      cards = '[data-test-id="pin"],[data-test-id="pinWrapper"],[data-grid-item]';
    const box = document.createElement('div'),
      root = box.attachShadow({ mode: 'closed' });
    root.innerHTML = `<style>
 :host{position:fixed;bottom:22px;left:50%;transform:translateX(-50%);z-index:2147483646;font:14px 'Segoe UI',sans-serif;color:#f5f5f7;width:max-content;max-width:96vw}
 section{display:flex;align-items:center;gap:6px;max-width:92vw;flex-wrap:wrap;justify-content:center;padding:9px;border-radius:23px;background:#18181bf7;border:1px solid #ffffff24;box-shadow:0 12px 48px #0007;backdrop-filter:blur(20px);animation:up .22s ease-out}
 button{background:#303035;border:none;border-radius:14px;color:#fafafa;font:500 14px 'Segoe UI',sans-serif;cursor:pointer;padding:11px 15px;white-space:nowrap}button:hover{background:#48484e}button:first-of-type{background:#f8f8f6;color:#111}b{padding:0 12px}button:active{scale:.95}
 @keyframes up{from{transform:translateY(12px);opacity:0}}
 </style><section><b aria-live="polite"></b><button id="save">В закладки</button><button id="download">Скачать</button><button id="copy">Копировать ссылки</button><button id="board">В Pinterest</button><button id="clear" title="Снять выделение · Esc">✕</button></section>`;
    const get = (id) => root.getElementById(id);
    function info(el) {
      const card = el.closest(cards);
      const link = el.closest('a[href*="/pin/"]') || card?.querySelector('a[href*="/pin/"]');
      const id = (link?.pathname || location.pathname).match(/^\/pin\/(?:[^/]*--)?(\d+)\/?$/)?.[1];
      const img =
        link?.querySelector('img[src*="pinimg.com"]') ||
        card?.querySelector('a[href*="/pin/"] img') ||
        el.closest('img') ||
        card?.querySelector('img[src*="pinimg.com"]');
      if (!id || !img || (!link && !card && !el.closest('[data-test-id=closeup-image]'))) return;
      const image = img.currentSrc || img.src;
      if (!/^https:\/\/i\.pinimg\.com\//.test(image)) return;
      return {
        id,
        image,
        name: (img.alt || link?.getAttribute('aria-label') || 'Pinterest').slice(0, 120),
        img,
        card: card || link || img.parentElement,
      };
    }
    function nativeButton(item) {
      return item?.card?.querySelector(
        '[data-test-id="PinBetterSaveButton"] button,[data-test-id="PinBetterSaveButton"][role="button"],button[data-test-id="save-button"],button[aria-label="Сохранить"],button[aria-label="Save"]',
      );
    }
    function mark(node = document.body) {
      // Only revisit the changed card when the virtual feed recycles DOM nodes.
      if (!node.isConnected) return;
      const scope = node.closest(cards) || node.closest('a[href*="/pin/"]') || node;
      const imgs = scope.matches('img')
        ? [scope]
        : scope.querySelectorAll('img[src*="pinimg.com"],img[data-webify-picked]');
      for (const img of imgs) {
        const item = info(img);
        const picked = item && item.img === img && selected.has(item.id);
        const old = img.closest('[data-webify-card]');
        if (img.hasAttribute('data-webify-picked') && !picked) {
          img.removeAttribute('data-webify-picked');
          old?.removeAttribute('data-webify-card');
          old?.removeAttribute('data-webify-static');
        }
        if (picked) {
          if (!img.hasAttribute('data-webify-picked')) {
            img.setAttribute('data-webify-picked', '');
            if (getComputedStyle(item.card).position === 'static')
              item.card.setAttribute('data-webify-static', '');
            item.card.setAttribute('data-webify-card', '');
          }
          selected.set(item.id, item);
        }
      }
      get('board').hidden = selected.size !== 1 || !nativeButton([...selected.values()][0])?.isConnected;
    }
    function clearMarks() {
      for (const n of document.querySelectorAll('[data-webify-picked],[data-webify-card]')) {
        n.removeAttribute('data-webify-picked');
        n.removeAttribute('data-webify-card');
        n.removeAttribute('data-webify-static');
      }
    }
    const status = (s) => (root.querySelector('b').textContent = s);
    function update() {
      if (!selected.size) {
        box.remove();
        clearMarks();
        return;
      }
      if (!box.isConnected) document.body.append(box);
      status('Выбрано · ' + selected.size);
      mark();
    }
    let scheduled = false;
    const dirty = new Set();
    new MutationObserver((records) => {
      if (!selected.size) return;
      for (const change of records) {
        if (change.type === 'attributes') dirty.add(change.target);
        else {
          const parent = change.target.closest(cards);
          if (parent) dirty.add(parent);
          else for (const child of change.addedNodes) if (child instanceof Element) dirty.add(child);
        }
      }
      if (!dirty.size || scheduled) return;
      scheduled = true;
      requestAnimationFrame(() => {
        scheduled = false;
        if (selected.size) for (const node of dirty) mark(node);
        dirty.clear();
      });
    }).observe(document.body, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ['src', 'srcset', 'href'],
    });
    window.addEventListener(
      'click',
      (e) => {
        if (!e.isTrusted || !e.altKey || e.button !== 0 || !(e.target instanceof Element)) return;
        const item = info(e.target);
        if (!item) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        if (selected.has(item.id)) selected.delete(item.id);
        else if (selected.size < 50) selected.set(item.id, item);
        else return status('До 50 пинов');
        update();
      },
      true,
    );
    get('clear').onclick = () => {
      selected.clear();
      update();
    };
    window.addEventListener(
      'keydown',
      (e) => {
        if (e.key === 'Escape' && selected.size) {
          e.stopImmediatePropagation();
          get('clear').click();
        }
      },
      true,
    );
    get('board').onclick = () => nativeButton([...selected.values()][0])?.click();
    get('copy').onclick = async () => {
      try {
        await navigator.clipboard.writeText(
          [...selected.keys()].map((id) => 'https://www.pinterest.com/pin/' + id + '/').join('\n'),
        );
        status('Ссылки скопированы');
      } catch {
        status('Нет доступа к буферу');
      }
    };
    for (const action of ['save', 'download'])
      get(action).onclick = () => {
        const items = [...selected.values()].map(({ id, image, name }) => ({ id, image, name }));
        window.ipc.postMessage(JSON.stringify({ pins: action, items }));
      };
  }
  if (document.readyState === 'loading')
    document.addEventListener('DOMContentLoaded', install, { once: true });
  else install();
})();
