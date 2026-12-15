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
  const videos = () =>
    Array.from(document.querySelectorAll('video')).sort(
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
  let mini;
  window.__webifyMini = (enable) => {
    if (mini) {
      mini.style.remove();
      mini.video.controls = mini.controls;
      mini.video.removeAttribute('data-webify-player');
      mini = null;
    }
    if (!enable) return;
    const video = videos()[0];
    if (!video) return;
    const style = document.createElement('style');
    mini = { video, style, controls: video.controls };
    video.setAttribute('data-webify-player', '');
    video.controls = true;
    style.textContent =
      'html,body{overflow:hidden!important;background:#000!important}body *{visibility:hidden!important}*:has(video[data-webify-player]){transform:none!important;contain:none!important;filter:none!important;clip-path:none!important;perspective:none!important;overflow:visible!important;opacity:1!important}video[data-webify-player]{visibility:visible!important;display:block!important;position:fixed!important;inset:0!important;transform:none!important;z-index:2147483647!important;background:black!important;object-fit:contain!important;width:100vw!important;height:100vh!important;max-width:none!important;max-height:none!important;margin:0!important;pointer-events:auto!important}';
    document.documentElement.append(style);
  };
  const local = new WeakMap();
  window.__webifyMedia = async (cmd, value) => {
    if (cmd === 'volume') {
      volume = Math.max(0, Math.min(1, Number(value)));
      for (const el of document.querySelectorAll('audio,video')) el.volume = volume;
      return;
    }
    const video = videos()[0];
    if (!video) return notify('noVideo');
    if (cmd === 'pip') {
      notify('pipReady');
    } else if (cmd === 'tracks') {
      const tracks = Array.from(video.textTracks).filter((t) => ['subtitles', 'captions'].includes(t.kind));
      if (!tracks.length) return notify('noCaptions');
      const current = tracks.findIndex((t) => t.mode === 'showing');
      tracks.forEach((t, i) => (t.mode = i === current + 1 ? 'showing' : 'disabled'));
    } else if (cmd === 'captions' && Array.isArray(value)) {
      for (const track of video.textTracks)
        if (['subtitles', 'captions'].includes(track.kind)) track.mode = 'disabled';
      const track = local.get(video) || video.addTextTrack('subtitles', 'Webify');
      local.set(video, track);
      track.mode = 'hidden';
      for (const cue of Array.from(track.cues || [])) track.removeCue(cue);
      for (const [a, b, t] of value) track.addCue(new VTTCue(a, b, t));
      track.mode = 'showing';
      notify('captionsReady');
    }
  };
})();
