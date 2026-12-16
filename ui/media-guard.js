// Runs in each frame. Only a yes/no signal leaves the document, never a URL.
(() => {
  const topFrame = window === window.top;
  const players = new Set();
  const frames = new Set();
  let last;
  const occupied = (el) => !el.ended && (!el.paused || el.srcObject || (el.currentSrc && el.readyState > 0));
  function check(event) {
    // Includes audio elements playing off-DOM. Don't retain paused, detached elements.
    if (event?.target instanceof HTMLMediaElement) players.add(event.target);
    for (const el of players) if (el.ended || el.paused) players.delete(el);
    for (const child of frames) if (child.closed) frames.delete(child);
    // Keep paused movies, muted players and picture-in-picture alive too.
    const media = !!(
      document.pictureInPictureElement ||
      players.size ||
      navigator.mediaSession?.playbackState === 'playing' ||
      Array.from(document.querySelectorAll('audio,video')).some(occupied)
    );
    const busy = media || frames.size > 0;
    if (!topFrame) {
      if (last !== busy) window.top.postMessage(busy ? 'webify:media-present' : 'webify:media-gone', '*');
      last = busy;
      return;
    }
    if (busy === last) return;
    last = busy;
    window.ipc?.postMessage(busy ? 'hasMedia' : 'noMedia');
  }
  if (topFrame)
    addEventListener('message', (e) => {
      if (!e.source || e.source === window) return;
      if (e.data === 'webify:media-present') frames.add(e.source);
      else if (e.data === 'webify:media-gone') frames.delete(e.source);
      else return;
      check();
    });
  for (const event of [
    'play',
    'playing',
    'loadedmetadata',
    'pause',
    'ended',
    'emptied',
    'enterpictureinpicture',
    'leavepictureinpicture',
    'pageshow',
  ])
    addEventListener(event, check, true);
  addEventListener('pagehide', () => {
    if (!topFrame && last) window.top.postMessage('webify:media-gone', '*');
    last = undefined;
  });
  setInterval(check, 10000);
})();
