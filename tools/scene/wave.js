import * as T from 'three';
import { yste } from './character.js';
const button = document.querySelector('#releaseStar');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let play, frame;
function init() {
  const gpu = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
  gpu.setSize(204, 216, false);
  button.replaceChildren(gpu.domElement);
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-1.56, 1.56, 3.04, -0.26, 0.1, 18);
  camera.position.z = 8;
  const rig = new T.Group();
  scene.add(rig);
  const { head, hands } = yste(rig, () => gpu.render(scene, camera));
  hands[0].visible = false;
  // A raised, pivoting mitten and a knitted cuff match Yste's dark sleeves.
  const pivot = new T.Group();
  rig.add(pivot);
  pivot.position.set(0.5, 0.91, 0.85);
  const hand = hands[1];
  pivot.add(hand);
  hand.position.set(0, 0.67, 0);
  hand.scale.setScalar(1.46);
  hand.rotation.z = Math.PI;
  const sleeve = new T.Mesh(
    new T.CylinderGeometry(0.19, 0.13, 0.61, 20),
    new T.MeshBasicMaterial({ color: 0x343338 }),
  );
  sleeve.position.y = 0.27;
  pivot.add(sleeve);
  const band = new T.Mesh(
    new T.CylinderGeometry(0.2, 0.2, 0.08, 20),
    new T.MeshBasicMaterial({ color: 0xa69bec }),
  );
  band.position.y = 0.51;
  pivot.add(band);
  rig.position.x = -0.19;
  let last = 0;
  function render(now) {
    const still = reduced.matches || document.documentElement.dataset.motion === 'off';
    if (!still) frame = requestAnimationFrame(render);
    if (!still && now - last < 42) return;
    last = now;
    const t = still ? 0 : now / 1000;
    head.rotation.z = -0.13 + 0.065 * Math.sin(t * 3);
    head.rotation.y = 0.12 * Math.sin(t * 2);
    rig.position.y = 0.04 * Math.sin(t * 3);
    pivot.rotation.z =
      -0.58 + Math.sin(11 * t) * (button.matches(':hover') ? 0.45 : 0.38 * Math.max(0, Math.sin(t * 1.6)));
    gpu.render(scene, camera);
  }
  return render;
}
function sync() {
  cancelAnimationFrame(frame);
  if (button.hidden || document.hidden) return;
  try {
    play ??= init();
    frame = requestAnimationFrame(play);
  } catch {
    button.textContent = '✳';
  }
}
const watcher = new MutationObserver(sync);
watcher.observe(button, { attributes: true, attributeFilter: ['hidden'] });
watcher.observe(document.documentElement, { attributes: true, attributeFilter: ['data-motion'] });
document.addEventListener('visibilitychange', sync);
reduced.addEventListener('change', sync);
sync();
