import * as T from 'three';
import { yste } from './character.js';
const panel = document.getElementById('panel');
let raf, render;
function build() {
  const gl = new T.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
  gl.localClippingEnabled = true;
  gl.setSize(592, 582, false);
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-1.39, 1.39, 2.96, 0.227, 0.1, 24);
  camera.position.z = 10;
  const { head, body, hands, sill } = yste(scene, () => gl.render(scene, camera));
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  let last = 0,
    start = 0,
    x = 0,
    y = 0,
    tx = 0,
    ty = 0;
  panel.addEventListener('pointermove', (e) => {
    if (!panel.classList.contains('resumeScene')) return;
    tx = (e.clientX / innerWidth - 0.5) * 0.64;
    ty = (e.clientY / innerHeight - 0.5) * 0.4;
  });
  function draw(now) {
    const moving = !reduce.matches && document.documentElement.dataset.motion !== 'off';
    if (moving) raf = requestAnimationFrame(draw);
    if (now - last < 30 && moving) return;
    last = now;
    const t = moving ? (now - start) / 1000 : 3;
    x += ((moving ? tx : 0) - x) * 0.11;
    y += ((moving ? ty : 0) - y) * 0.11;
    const rise = Math.max(0, 1 - t / 0.88);
    body.position.y = -2.5 * rise ** 3 + 0.08 * Math.sin(rise * Math.PI) + 0.035 * Math.sin(t * 2.7);
    head.rotation.set(y + 0.033 * Math.sin(t * 2.7), x, 0.065 * Math.sin(t * 1.6) + 0.14, 'YXZ');
    hands.forEach((g, i) => {
      g.position.y = sill + 0.01 * Math.sin(t * 3 + i);
      g.scale.setScalar(Math.min(1, Math.max(0, t * 3.4 - 0.2 * i)));
    });
    gl.render(scene, camera);
  }
  return (slot) => {
    slot.replaceChildren(gl.domElement);
    start = performance.now();
    last = 0;
    raf = requestAnimationFrame(draw);
  };
}
function sync() {
  cancelAnimationFrame(raf);
  const slot = panel.querySelector('#resumeFigure');
  if (!panel.open || document.hidden || !slot) return;
  try {
    render ??= build();
    render(slot);
  } catch {
    slot.hidden = true;
  }
}
new MutationObserver(sync).observe(panel, { childList: true, attributes: true, attributeFilter: ['open'] });
document.addEventListener('visibilitychange', sync);
sync();
