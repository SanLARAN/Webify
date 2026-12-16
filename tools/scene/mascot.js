import './wave.js';
import './intro.js';
import './resume.js';
import './glyph.ts';
import './island.js';
import { laptop } from './laptop.js';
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
  let ascii, notebook;
  const chat = document.querySelector('#ysteChat');
  chat.addEventListener('input', (e) => {
    if (visible && notebook?.desk.visible && e.target.matches('#askYste textarea')) {
      notebook.type(performance.now());
    }
  });
  function paint() {
    if (notebook?.desk.visible) return renderer.render(scene, notebook.camera);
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
  let cheer = -10;
  window.addEventListener('yste-reaction', (e) => {
    if (e.detail === 'happy') cheer = performance.now() / 1000;
  });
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
    const mood = document.body.dataset.mood;
    const music = motion && mood === 'music' ? Math.sin(phase * 5.8) : 0;
    const nod = mood === 'sleepy' ? 0.55 + 0.38 * Math.cos(phase * 1.24) : 0;
    const thinking = mood === 'thinking' || mood === 'focus';
    const tilt = thinking ? 0.1 + 0.055 * Math.sin(phase * 2.7) : mood === 'confused' ? -0.18 : 0;
    const celebrate = motion ? Math.sin(Math.PI * Math.min(1, Math.max(0, (ms / 1000 - cheer) / 1.62))) : 0;
    const rise = Math.min(1, Math.max(0, (t - 0.18) / 0.94));
    body.position.y =
      -2.2 * (1 - rise) ** 3 +
      0.095 * Math.sin(Math.PI * rise) +
      0.025 * Math.sin(phase * 2.3) +
      0.09 * Math.sin(Math.PI * jump) +
      0.043 * music -
      0.052 * nod +
      0.042 * celebrate;
    head.rotation.set(
      y * 0.156 + 0.018 * Math.sin(phase * 2) + 0.115 * nod + 0.05 * music + (thinking ? 0.105 : 0),
      x * 0.31 + (thinking ? 0.13 * Math.sin(phase * 1.7) : 0),
      0.029 * Math.sin(phase * 1.65) -
        x * 0.05 +
        0.14 * Math.sin(Math.PI * jump) +
        tilt +
        music * 0.11 -
        nod * 0.072,
      'YXZ',
    );
    hands.forEach((g, i) => {
      const a = Math.min(1, Math.max(0, (t - 0.06 - i * 0.085) * 2.65));
      g.scale.setScalar(1 - (1 - a) ** 3);
      const wave =
        motion && i === 0 ? Math.sin(Math.PI * Math.min(1, Math.max(0, ms / 1000 - tap) / 1.25)) : 0;
      const lift = Math.max(wave, celebrate * (i ? 0.7 : 1));
      g.position.y =
        sill +
        0.06 * Math.sin(a * Math.PI) +
        lift * 0.36 +
        Math.max(0, music * (i ? 1 : -1)) * 0.11 +
        (thinking && !i ? 0.045 * (1 + Math.sin(phase * 4.8)) : 0);
      g.rotation.z = lift * Math.sin(ms * 0.017 + i * Math.PI) * 0.52;
    });
    if (notebook?.desk.visible) notebook.pose(ms, motion, phase, head);
    paint();
  }
  function sync() {
    if (chat.contains(canvas)) {
      if (!notebook?.desk.visible) {
        notebook ??= laptop(scene, hands);
        notebook.desk.visible = true;
        renderer.setSize(840, 480, false);
      }
    } else if (notebook?.desk.visible) {
      notebook.hide();
      renderer.setSize(520, 590, false);
    }
    const onStage = !!canvas.closest('.lifeStage');
    const onHome =
      document.body.classList.contains('mono') &&
      document.body.dataset.wall !== '7' &&
      !document.body.classList.contains('web') &&
      !document.querySelector('#panel').open;
    const show = (onStage || onHome) && !document.hidden && !document.body.classList.contains('noMascot');
    if (!visible && show) start = undefined;
    visible = show;
    cancelAnimationFrame(raf);
    if (show) {
      last = 0;
      raf = requestAnimationFrame(frame);
    }
  }
  window.addEventListener('yste-stage', sync);
  const observer = new MutationObserver(sync);
  for (const node of [document.body, document.documentElement, document.querySelector('#panel')])
    observer.observe(node, {
      attributes: true,
      attributeFilter: ['class', 'data-wall', 'data-motion', 'data-mood', 'open'],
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
