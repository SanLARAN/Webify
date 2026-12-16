import * as T from 'three';
import { hardhat } from './hardhat.js';
import { yste } from './character.js';

function setup() {
  const stage = document.querySelector('#mascot');
  const canvas = stage.querySelector('canvas');
  const gpu = new T.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
  gpu.setSize(620, 560, false);
  const scene = new T.Scene();
  const camera = new T.OrthographicCamera(-1.55, 1.55, 3.06, 0.244, 0.1, 18);
  camera.position.z = 8;
  gpu.localClippingEnabled = true;
  const { head, body, hands } = yste(scene, () => {
    gpu.render(scene, camera);
    stage.classList.add('ready');
  });
  hardhat(head);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let mx = 0,
    my = 0,
    x = 0,
    y = 0,
    previous = -100,
    frame = 0,
    epoch = performance.now();
  function draw(now) {
    if (document.hidden) return;
    if (!reduced.matches) frame = requestAnimationFrame(draw);
    if (now - previous < 32 && !reduced.matches) return;
    previous = now;
    const t = reduced.matches ? 0 : now / 1000;
    const elapsed = reduced.matches ? 5 : (now - epoch) / 1000;
    const wave = Math.max(0, Math.sin(Math.PI * Math.min(elapsed / 1.6, 1)));
    const busy = document.body.dataset.step === 'busy';
    const done = document.body.dataset.step === 'done';
    const error = document.body.dataset.step === 'error';
    x += 0.13 * ((reduced.matches ? 0 : mx) - x);
    y += 0.13 * ((reduced.matches ? 0 : my) - y);
    head.rotation.set(
      0.135 * y + (busy ? 0.12 : 0),
      -0.08 + 0.24 * x,
      0.05 * Math.sin(t * 1.9) - x * 0.05 + (error ? -0.19 : -0.035) + 0.06 * wave,
      'YXZ',
    );
    body.position.y = 0.019 * Math.sin(t * 2.7) + (done ? 0.055 * wave : 0);
    hands.forEach((g, i) => {
      const lift = i ? wave : 0;
      g.position.y =
        0.532 + lift * (0.29 + 0.085 * Math.sin(13 * t)) + (busy ? 0.032 * Math.sin(8 * t + i * 3) : 0);
      g.position.x = (i ? 1 : -1) * 0.49 + lift * 0.18;
      g.rotation.z = lift * (0.27 * Math.sin(14 * t) + 0.4);
    });
    gpu.render(scene, camera);
  }
  window.addEventListener('pointermove', (e) => {
    const b = canvas.getBoundingClientRect();
    mx = T.MathUtils.clamp((e.clientX - b.x - b.width / 2) / 340, -1, 1);
    my = T.MathUtils.clamp((e.clientY - b.y - b.height * 0.38) / 230, -1, 1);
  });
  function reset() {
    cancelAnimationFrame(frame);
    previous = -100;
    draw(performance.now());
  }
  window.addEventListener('yste-wave', () => {
    epoch = performance.now();
    reset();
  });
  document.addEventListener('visibilitychange', reset);
  reduced.addEventListener('change', reset);
  canvas.addEventListener('webglcontextlost', () => {
    cancelAnimationFrame(frame);
    stage.classList.remove('ready');
  });
  reset();
}
try {
  setup();
} catch {
  /* The local portrait stays visible when WebGL is unavailable. */
}
