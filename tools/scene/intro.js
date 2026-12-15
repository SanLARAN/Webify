import * as T from 'three';
import { yste } from './character.js';
const modal = document.querySelector('#panel');
const canvas = document.createElement('canvas');
let render, raf;
function build() {
  const gpu = new T.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
  gpu.setSize(840, 840, false);
  const camera = new T.PerspectiveCamera(33, 1, 0.1, 18);
  camera.position.set(0, 1.31, 5.55);
  const scene = new T.Scene(),
    rig = new T.Group();
  scene.add(rig);
  const { body, head, hands } = yste(rig, () => gpu.render(scene, camera));
  for (const hand of hands) hand.visible = false;
  let last = 0,
    start = 0;
  function frame(now) {
    const still =
      document.documentElement.dataset.motion === 'off' ||
      matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!still) raf = requestAnimationFrame(frame);
    if (now - last < 30 && !still) return;
    last = now;
    const t = still ? 3 : (now - start) / 1000;
    const stage = Number(modal.dataset.stage);
    const f = Math.min(1, t / 1.35);
    const a = 1 - (1 - f) ** 4;
    rig.scale.setScalar(0.3 + 0.7 * a + 0.072 * Math.sin(f * 3.14));
    rig.position.set(0, -1.3 * (1 - a) + 0.057 * Math.sin(2.4 * t), -0.3 * (1 - a));
    rig.rotation.y = (1 - a) * -5.8 + 0.095 * Math.sin(t * 1.6) + 0.14;
    rig.rotation.z = -0.05 * Math.sin(t * 1.7);
    head.rotation.y = -0.17 * Math.sin(t * 1.8);
    head.rotation.z = 0.09 * Math.sin(t * 2.35) - 0.11;
    head.rotation.x = 0.06 * Math.sin(t * 2.5);
    body.rotation.y = stage % 2 ? 0.13 : -0.09;
    gpu.render(scene, camera);
  }
  return (fresh) => {
    if (fresh) start = performance.now();
    last = 0;
    raf = requestAnimationFrame(frame);
  };
}
function sync() {
  const slot = modal.querySelector('#arrival');
  const fresh = !render || modal.dataset.stage === '0';
  cancelAnimationFrame(raf);
  if (!modal.open || !slot || document.hidden) return;
  slot.replaceChildren(canvas);
  try {
    render ??= build();
    render(fresh);
  } catch {
    slot.textContent = '✳';
  }
}
new MutationObserver(sync).observe(modal, { childList: true, attributes: true, attributeFilter: ['open'] });
document.addEventListener('visibilitychange', sync);
sync();
