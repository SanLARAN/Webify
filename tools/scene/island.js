import * as T from 'three';
import { coastline, engraving } from './shore.js';
import { holiday } from './holiday.js';
import { sky } from './sky.js';
import { palm } from './palm.js';

const canvas = document.getElementById('island');
const center = document.getElementById('center');
const panel = document.getElementById('panel');
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
let app,
  raf,
  active = false,
  moving = false,
  failed = false,
  lost = false;

function create() {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'low-power' });
  renderer.debug.onShaderError = () => {
    throw new Error('Island shader failed to compile');
  };
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 2000);
  camera.position.z = 960;
  const ambient = new T.HemisphereLight(0xfffaf1, 0xffdcb9, 1.64);
  ambient.position.set(0, 0, 1);
  const sun = new T.DirectionalLight(0xfff6df, 2.1);
  sun.position.set(480, 600, 860);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -500, right: 500, top: 460, bottom: -460, near: 50, far: 1700 });
  sun.shadow.normalBias = 0.74;
  sun.shadow.bias = -0.00032;
  const shadow = new T.Mesh(
    new T.PlaneGeometry(2200, 1800),
    new T.ShadowMaterial({ opacity: 0.34, color: 0x472732 }),
  );
  shadow.position.z = 12;
  shadow.receiveShadow = true;
  const text = engraving(),
    plane = coastline(text.map);
  const u = plane.material.uniforms;
  scene.add(ambient, sun, shadow, plane);
  const model = holiday(scene, () => {
    if (active) redraw();
  });
  const sway = palm(scene);
  const skyLight = sky(scene, camera, sun, ambient, plane, model, shadow);
  window.addEventListener('webify-climate', (e) => {
    skyLight.refresh(e.detail);
    redraw();
  });
  let scale = 1,
    last = 0,
    previous = 0,
    wave = 0;
  let time = 0;
  const target = document.getElementById('petIsland');
  window.addEventListener('yste-reaction', (e) => {
    if (moving && e.detail === 'happy') model.react(time);
  });
  target.onclick = () => {
    if (moving) model.react(time);
  };
  function size() {
    const bounds = canvas.getBoundingClientRect();
    const card = center.getBoundingClientRect();
    scale = card.width / 680;
    const w = bounds.width,
      h = bounds.height;
    if (!scale || !w || !h) return false;
    const x = (card.left + card.width / 2 - bounds.left) / scale;
    const y = (card.top + card.height / 2 - bounds.top) / scale;
    camera.left = -x;
    camera.right = w / scale - x;
    camera.top = y;
    camera.bottom = y - h / scale;
    camera.updateProjectionMatrix();
    plane.scale.set(w / scale, h / scale, 1);
    plane.position.set((camera.left + camera.right) * 0.5, (camera.top + camera.bottom) * 0.5, 0);
    const dpr = Math.min(devicePixelRatio, 1.5, Math.sqrt(2350000 / (w * h)));
    const width = Math.round(dpr * w),
      height = Math.round(dpr * h);
    if (canvas.width !== width || canvas.height !== height) renderer.setSize(width, height, false);
    model.rig.visible = !document.body.classList.contains('noMascot');
    u.offset.value = model.rig.visible ? -144 : 0;
    text.refresh();
    skyLight.refresh();
    if (!moving) for (const wave of u.ripples.value) wave.w = 0;
    previous = 0;
    last = 0;
    return true;
  }
  function splash(e, click) {
    const stamp = performance.now();

    const r = canvas.getBoundingClientRect(),
      x = (e.clientX - r.left) / scale + camera.left,
      y = camera.top - (e.clientY - r.top) / scale;
    if (model.rig.visible) model.look(x, y);
    if (!click && stamp - last < 92) return;
    if (
      e.clientX < r.left ||
      e.clientY < r.top ||
      e.clientX > r.right ||
      e.clientY > r.bottom ||
      (x / 440) ** 2 + (y / 270) ** 2 < 1
    )
      return;
    last = stamp;
    u.ripples.value[wave].set(x, y, time, click ? 1.35 : 0.54);
    wave = (wave + 1) % u.ripples.value.length;
  }
  function draw(now) {
    if (previous && now - previous < 32 && moving) return;
    if (moving && previous) time += Math.min(0.1, (now - previous) / 1000);
    previous = now;
    u.seconds.value = time;
    model.rest(time, moving);
    skyLight.draw(time);
    sway(time * (1 + 0.42 * skyLight.wind()));
    renderer.render(scene, camera);
    if (!lost && !canvas.classList.contains('ready')) canvas.classList.add('ready');
  }
  return { draw, size, splash };
}
function fallback(error) {
  console.warn('Island scene unavailable', error);
  failed = true;
  canvas.classList.remove('ready');
  cancelAnimationFrame(raf);
}
function tick(now) {
  try {
    app.draw(now);
    if (moving) raf = requestAnimationFrame(tick);
  } catch (error) {
    fallback(error);
  }
}
function redraw() {
  cancelAnimationFrame(raf);
  if (!active || lost || failed) return;
  try {
    app ??= create();
    if (app.size()) raf = requestAnimationFrame(tick);
  } catch (error) {
    fallback(error);
  }
}
function sync() {
  active =
    document.body.dataset.wall === '7' &&
    !document.body.classList.contains('web') &&
    !panel.open &&
    !document.hidden;
  moving = active && document.documentElement.dataset.motion !== 'off' && !reduce.matches;
  redraw();
}
for (const type of ['pointermove', 'pointerdown'])
  window.addEventListener(
    type,
    (e) => {
      if (moving && !lost && !failed) app?.splash(e, type === 'pointerdown');
    },
    { passive: true },
  );
const observer = new MutationObserver(sync);
for (const node of [document.body, document.documentElement, panel])
  observer.observe(node, {
    attributes: true,
    attributeFilter: ['class', 'data-wall', 'open', 'data-motion'],
  });
const resize = new ResizeObserver(redraw);
resize.observe(canvas);
resize.observe(center);
new MutationObserver(redraw).observe(document.getElementById('hero'), {
  childList: true,
  subtree: true,
  attributes: true,
  attributeFilter: ['hidden'],
});
reduce.addEventListener('change', sync);
document.addEventListener('visibilitychange', sync);
canvas.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  lost = true;
  canvas.classList.remove('ready');
  cancelAnimationFrame(raf);
});
canvas.addEventListener('webglcontextrestored', () => {
  lost = false;
  sync();
});
sync();
