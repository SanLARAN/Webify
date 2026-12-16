import './wave.js';
import './intro.js';
import './resume.js';
import './glyph.ts';
import './island.js';
import { yste } from './character.js';
import './lost.js';
import { asciiPass } from './ascii.js';
import * as T from 'three';

const canvas = document.querySelector('#companion');
const clamp = (v) => Math.max(-1, Math.min(1, v));
function create() {
  const renderer = new T.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    powerPreference: 'low-power',
  });
  renderer.setSize(520, 590, false);
  const camera = new T.OrthographicCamera(-1.13, 1.13, 2.78, 0.2146, 0.1, 30);
  camera.position.z = 10;
  const scene = new T.Scene();
  renderer.localClippingEnabled = true;
  const { body, head, hands, sill } = yste(scene, () => {
    if (visible) paint();
  });
  let ascii;
  function paint() {
    if (document.body.dataset.wall === '8') {
      ascii ??= asciiPass(renderer);
      ascii(scene, camera);
    } else renderer.render(scene, camera);
  }
  let tx = -0.25,
    ty = 0.12,
    x = tx,
    y = ty,
    start,
    last = 0,
    tap = -10,
    visible = false,
    raf = 0;
  window.addEventListener('pointermove', (e) => {
    if (!visible) return;
    const b = canvas.getBoundingClientRect();
    tx = clamp((e.clientX - b.x - b.width / 2) / 335);
    ty = clamp((e.clientY - b.y - b.height * 0.4) / 245);
  });
  canvas.onclick = () => {
    tap = performance.now() / 1000;
  };
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  function frame(ms) {
    const motion = document.documentElement.dataset.motion !== 'off' && !reduce.matches;
    if (motion) raf = requestAnimationFrame(frame);
    if (motion && ms - last < 30) return;
    last = ms;
    start ??= ms;
    const t = motion ? (ms - start) / 1000 : 2,
      phase = motion ? t : 0;
    x += ((motion ? tx : -0.23) - x) * 0.16;
    y += ((motion ? ty : 0.08) - y) * 0.16;
    const jump = motion ? Math.max(0, 1 - (ms / 1000 - tap) * 1.6) : 0;
    const rise = Math.min(1, Math.max(0, (t - 0.18) / 0.94));
    body.position.y =
      -2.2 * (1 - rise) ** 3 +
      0.095 * Math.sin(Math.PI * rise) +
      0.025 * Math.sin(phase * 2.3) +
      0.09 * Math.sin(Math.PI * jump);
    head.rotation.set(
      y * 0.156 + 0.018 * Math.sin(phase * 2),
      x * 0.31,
      0.029 * Math.sin(phase * 1.65) - x * 0.05 + 0.14 * Math.sin(Math.PI * jump),
      'YXZ',
    );
    hands.forEach((g, i) => {
      const a = Math.min(1, Math.max(0, (t - 0.06 - i * 0.085) * 2.65));
      g.scale.setScalar(1 - (1 - a) ** 3);
      const wave =
        motion && i === 0 ? Math.sin(Math.PI * Math.min(1, Math.max(0, ms / 1000 - tap) / 1.25)) : 0;
      g.position.y = sill + 0.06 * Math.sin(a * Math.PI) + wave * 0.36;
      g.rotation.z = wave * Math.sin(ms * 0.017) * 0.52;
    });
    paint();
  }
  function sync() {
    const show =
      document.body.classList.contains('mono') &&
      document.body.dataset.wall !== '7' &&
      !document.body.classList.contains('web') &&
      !document.hidden &&
      !document.querySelector('#panel').open &&
      !document.body.classList.contains('noMascot');
    if (!visible && show) start = undefined;
    visible = show;
    cancelAnimationFrame(raf);
    if (show) {
      last = 0;
      raf = requestAnimationFrame(frame);
    }
  }
  const observer = new MutationObserver(sync);
  for (const node of [document.body, document.documentElement, document.querySelector('#panel')])
    observer.observe(node, {
      attributes: true,
      attributeFilter: ['class', 'data-wall', 'data-motion', 'open'],
    });
  document.addEventListener('visibilitychange', sync);
  reduce.addEventListener('change', sync);
  sync();
}
try {
  create();
} catch (e) {
  console.error(e);
  canvas.hidden = true;
  document.querySelector('#orbit').classList.add('fallback');
}
