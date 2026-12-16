// Content-side controls. These cannot invoke shell commands or read browser preferences.
(() => {
  if (window.top !== window) return;
  const notify = (s) => window.ipc?.postMessage(s);
  document.addEventListener(
    'auxclick',
    (e) => {
      if (e.button !== 1 || !e.isTrusted || e.defaultPrevented || e.shiftKey) return;
      const a = e.composedPath().find((node) => node instanceof HTMLAnchorElement && node.href);
      if (
        !a ||
        a.hasAttribute('download') ||
        !/^https?:$/.test(a.protocol) ||
        a.username ||
        a.password ||
        a.href.length > 8192
      )
        return;
      e.preventDefault();
      e.stopImmediatePropagation();
      notify('middle:' + a.href);
    },
    true,
  );
  // Native child pages have their own pointer boundary, separate from the shell.
  document.addEventListener('pointerenter', () => notify('page-enter'));
  let inside = false;
  window.addEventListener('webify-split-reset', () => {
    inside = false;
  });
  window.addEventListener(
    'pointermove',
    (e) => {
      if (!e.isTrusted) return;
      if (!window.__webifyWatch) {
        inside = false;
        return;
      }
      if (!inside) {
        inside = true;
        notify('pane-enter');
      }
    },
    true,
  );
  function leave() {
    if (inside) notify('pane-leave');
    inside = false;
  }
  document.addEventListener('pointerleave', leave);
  window.addEventListener('blur', leave);
  let volume;
  const elements = document.getElementsByTagName('video');
  const videos = () =>
    Array.from(elements).sort(
      (a, b) =>
        Number(a.paused) - Number(b.paused) ||
        b.clientWidth * b.clientHeight - a.clientWidth * a.clientHeight,
    );
  document.addEventListener(
    'play',
    (e) => {
      if (volume != null && e.target instanceof HTMLMediaElement) e.target.volume = volume;
    },
    true,
  );
  // The page keeps its own player, stream and audio. Only the selected video enters PiP.
  const local = new WeakMap();
  const tracks = (video) =>
    Array.from(video.textTracks).filter((t) => ['subtitles', 'captions'].includes(t.kind));
  function youtubeCC(video) {
    if (!/(^|\.)youtube(-nocookie)?\.com$/i.test(location.hostname)) return;
    return video
      .closest('.html5-video-player')
      ?.querySelector('.ytp-subtitles-button:not([disabled]):not([aria-disabled=true])');
  }
  function selectTrack(video, next) {
    const cc = youtubeCC(video);
    if (cc && (cc.getAttribute('aria-pressed') === 'true') !== (next === cc)) cc.click();
    for (const t of tracks(video)) t.mode = t === next ? 'showing' : 'disabled';
  }
  function attach(video, cues) {
    if (!cues.length) return notify('noCaptions');
    const track = local.get(video) || video.addTextTrack('subtitles', 'Файл Webify');
    local.set(video, track);
    track.mode = 'hidden';
    for (const c of Array.from(track.cues || [])) track.removeCue(c);
    for (const [a, b, t] of cues) {
      const cue = new VTTCue(a, b, t);
      if (!t.includes('\n')) cue.line = -2;
      track.addCue(cue);
    }
    selectTrack(video, track);
  }
  document.addEventListener(
    'emptied',
    (e) => {
      const track = local.get(e.target);
      if (!track) return;
      track.mode = 'hidden';
      for (const c of Array.from(track.cues || [])) track.removeCue(c);
      track.mode = 'disabled';
    },
    true,
  );
  function pick(video) {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.srt,.vtt';
    const src = video.currentSrc,
      stream = video.srcObject;
    input.onchange = async () => {
      const file = input.files[0];
      if (!file) return;
      if (file.size > 2000000) return notify('noCaptions');
      try {
        const cues = parseCaptions(await file.text());
        if (video.isConnected && video.currentSrc === src && video.srcObject === stream) attach(video, cues);
      } catch {
        notify('noCaptions');
      }
    };
    input.click();
  }
  async function picture(video) {
    hide();
    try {
      if (document.pictureInPictureElement === video) await document.exitPictureInPicture();
      else await video.requestPictureInPicture();
    } catch {
      notify('pipFailed');
    }
  }

  // A small top-layer panel works above custom players without modifying their layout or styles.
  let host,
    box,
    owner,
    timer,
    expanded = false,
    pending;
  function hide() {
    clearTimeout(timer);
    cancelAnimationFrame(pending);
    pending = null;
    if (box?.matches(':popover-open')) box.hidePopover();
    owner = null;
    expanded = false;
  }
  function build() {
    host = document.createElement('div');
    host.style.cssText =
      'all:initial!important;position:fixed!important;inset:0 auto auto 0!important;width:0!important;height:0!important';
    const root = host.attachShadow({ mode: 'open' });
    const style = new CSSStyleSheet();
    style.replaceSync(`
      section { position:fixed;inset:auto;margin:0;padding:4px;box-sizing:border-box;
        color-scheme:dark; color:#fafafa;background:linear-gradient(130deg,#28282bf2,#141416f2);
        font:13px/1.35 "Segoe UI Variable Text","Segoe UI",sans-serif; border:1px solid #ffffff27;
        box-shadow:0 6px 24px #0004,inset 0 1px #fff1;backdrop-filter:blur(20px);
        border-radius:16px; max-width:96vw; max-height:min(65vh,300px); overflow:auto;
        scrollbar-width:thin; user-select:none; }
      section:popover-open { display:flex;gap:3px }
      section.menu { flex-direction:column;width:232px;padding:7px;gap:2px }
      button {display:flex;align-items:center;justify-content:center;gap:10px;font:inherit;
        color:inherit;background:transparent;cursor:pointer;border:none;padding:7px 10px;
        min-height:32px;flex-shrink:0;border-radius:11px;transition:background .16s,transform .2s}
      .menu button { justify-content:space-between;text-align:left;overflow-wrap:anywhere }
      b { display:flex;justify-content:space-between;align-items:center;color:#bbbcc2;padding-left:10px;font-weight:500 }
      b button {font-size:18px;padding:2px 9px}
      button:hover,button:focus-visible { background:#ffffff20 }
      button:active { transform:scale(.96) }
      button[aria-pressed=true] {background:#fff1}
      button[aria-pressed=true]::after {content:"✓"}
      .file {color:#d5c9ff}
      svg {width:18px;height:18px;stroke:currentColor;fill:none;stroke-width:1.75;stroke-linejoin:round;stroke-linecap:round}
      @media(prefers-reduced-motion: reduce){button{transition:none}}
    `);
    box = document.createElement('section');
    box.popover = 'manual';
    box.setAttribute('aria-label', 'Видео Webify');
    root.adoptedStyleSheets = [style];
    root.append(box);
    document.documentElement.append(host);
    box.onpointerenter = () => clearTimeout(timer);
    box.onpointerleave = () => {
      if (!expanded) timer = setTimeout(hide, 850);
    };
    box.onclick = (e) => e.stopPropagation();
  }
  function button(label, fn, path) {
    const el = document.createElement('button');
    el.type = 'button';
    el.title = label;
    el.setAttribute('aria-label', label);
    if (path) {
      const ns = 'http://www.w3.org/2000/svg',
        svg = document.createElementNS(ns, 'svg'),
        p = document.createElementNS(ns, 'path');
      svg.setAttribute('viewBox', '0 0 24 24');
      p.setAttribute('d', path);
      svg.append(p);
      el.append(svg);
    } else el.textContent = label;
    el.onclick = fn;
    box.append(el);
    return el;
  }
  function controls(video, menu = false) {
    if (!host?.isConnected) build();
    clearTimeout(timer);
    if (!menu) timer = setTimeout(hide, 2200);
    if (owner === video && expanded === menu && box.matches(':popover-open')) return;
    owner = video;
    expanded = menu;
    box.replaceChildren();
    box.classList.toggle('menu', menu);
    if (menu) {
      const header = document.createElement('b');
      header.textContent = 'Субтитры';
      box.append(header);
      const close = button('Закрыть', hide);
      close.textContent = '×';
      header.append(close);
      const cc = youtubeCC(video);
      const list = tracks(video).filter((t) => t !== local.get(video) || t.cues?.length);
      const current =
        cc?.getAttribute('aria-pressed') === 'true' ? cc : list.find((t) => t.mode === 'showing');
      function option(label, track) {
        const el = button(label, () => {
          selectTrack(video, track);
          hide();
        });
        el.setAttribute('aria-pressed', String(track === current));
      }
      option('Выключены');
      if (cc) option('Дорожка YouTube', cc);
      list.forEach((t, i) => option(t.label || t.language || 'Дорожка ' + (i + 1), t));
      const file = button('＋  Файл SRT или VTT', () => {
        hide();
        pick(video);
      });
      file.className = 'file';
      file.title = 'До 2 МБ · текст будет доступен сайту';
    } else {
      button(
        'Субтитры',
        () => controls(video, true),
        'M5 4h14q3 0 3 3v10q0 3-3 3H5q-3 0-3-3V7q0-3 3-3ZM10 10q-5-2-5 2t5 2M19 10q-5-2-5 2t5 2',
      );
      button(
        document.pictureInPictureElement === video ? 'Вернуть видео' : 'Мини-плеер',
        () => picture(video),
        'M21 9V6q0-2-2-2H5q-2 0-2 2v12q0 2 2 2h4M12 12h10v8H12Z',
      );
    }
    if (!box.matches(':popover-open')) box.showPopover();
    const r = video.getBoundingClientRect();
    const center = (Math.max(r.left, 0) + Math.min(r.right, innerWidth)) / 2;
    box.style.left =
      Math.max(6, Math.min(innerWidth - box.offsetWidth - 6, center - box.offsetWidth / 2)) + 'px';
    box.style.top = Math.max(6, Math.min(innerHeight - box.offsetHeight - 8, Math.max(0, r.top) + 12)) + 'px';
    box.scrollTop = 0;
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches && window.__webifyMotion !== false)
      box.animate(
        [
          { opacity: 0, transform: 'translateY(-7px) scale(.96)' },
          { opacity: 1, transform: 'none' },
        ],
        { duration: 270, easing: 'cubic-bezier(.18,.8,.25,1)' },
      );
  }
  document.addEventListener(
    'pointermove',
    (e) => {
      if (!elements.length && !owner) return;
      if (!e.isTrusted || e.buttons || e.pointerType === 'touch' || expanded || e.target === host || pending)
        return;
      pending = requestAnimationFrame(() => {
        pending = null;
        const video = Array.prototype.find.call(elements, (v) => {
          if (v.readyState < 1 || !v.videoWidth) return false;
          if (
            v !== e.target &&
            !(v.parentElement !== document.body && v.parentElement?.contains(e.target)) &&
            !v.closest('.html5-video-player')?.contains(e.target)
          )
            return false;
          const r = v.getBoundingClientRect();
          return (
            r.width >= 210 &&
            r.height >= 118 &&
            e.clientX >= r.left &&
            e.clientX <= r.right &&
            e.clientY >= r.top &&
            e.clientY <= r.bottom
          );
        });
        if (video) controls(video);
        else if (owner && !box.matches(':hover')) hide();
      });
    },
    true,
  );
  document.addEventListener(
    'pointerdown',
    (e) => {
      if (e.target !== host) hide();
    },
    true,
  );
  document.addEventListener(
    'keydown',
    (e) => {
      if (e.key === 'Escape') hide();
    },
    true,
  );
  document.addEventListener('scroll', hide, true);
  window.addEventListener('resize', hide);
  window.addEventListener('pagehide', hide);
  document.addEventListener('fullscreenchange', hide);
  document.addEventListener('visibilitychange', hide);
  document.addEventListener(
    'emptied',
    (e) => {
      if (e.target === owner) hide();
    },
    true,
  );
  window.__webifyMedia = async (cmd, value) => {
    if (cmd === 'motion') {
      window.__webifyMotion = !!value;
      return;
    }
    if (cmd === 'volume') {
      volume = Math.max(0, Math.min(1, Number(value)));
      for (const el of document.querySelectorAll('audio,video')) el.volume = volume;
      return;
    }
    const video = document.pictureInPictureElement || videos()[0];
    if (!video) return notify('noVideo');
    if (cmd === 'pip') return picture(video);
    if (cmd === 'tracks') controls(video, true);
    if (cmd === 'captions' && Array.isArray(value)) attach(video, value);
  };
})();
