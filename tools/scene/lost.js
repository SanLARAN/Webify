import * as T from 'three';
import { yste } from './character.js';
const el = document.querySelector('#notFound'),
  canvas = document.querySelector('#lostCanvas');
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
let startScene, raf;
function build() {
  const renderer = new T.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    powerPreference: 'low-power',
  });
  renderer.localClippingEnabled = true;
  renderer.setSize(1560, 750, false);
  const camera = new T.PerspectiveCamera(26, 2.08, 0.1, 60);
  camera.position.set(0, 0.63, 12.25);
  camera.lookAt(0, 0.29, 0);
  const scene = new T.Scene(),
    group = new T.Group();
  scene.add(group);
  scene.add(new T.HemisphereLight(0xfffcff, 0xa296be, 1.5));
  function light(x, y, z, color, intensity) {
    const l = new T.DirectionalLight(color, intensity);
    l.position.set(x, y, z);
    scene.add(l);
  }
  light(-3, 6, 6, 0xfff7f0, 2.1);
  light(5, 1, 1, 0xb7baff, 1.1);
  light(0, 4, -3, 0xffb0b2, 2);
  function solid(shape, depth, color, bevel = 0.075) {
    const geo = new T.ExtrudeGeometry(shape, {
      depth,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: 6,
      curveSegments: 36,
    });
    geo.translate(0, 0, -depth / 2);
    const mesh = new T.Mesh(geo, new T.MeshStandardMaterial({ color, roughness: 0.34, metalness: 0.15 }));
    group.add(mesh);
    return mesh;
  }
  function polygon(coords, ctor = T.Shape) {
    const path = new ctor();
    coords.forEach(([x, y], i) => (i ? path.lineTo(x, y) : path.moveTo(x, y)));
    path.closePath();
    return path;
  }
  const four = polygon([
    [0.25, 1.83],
    [1.08, 1.83],
    [1.08, -0.42],
    [1.55, -0.42],
    [1.55, -1.03],
    [1.08, -1.03],
    [1.08, -1.83],
    [0.33, -1.83],
    [0.33, -1.03],
    [-1.42, -1.03],
    [-1.42, -0.42],
  ]);
  four.holes.push(
    polygon(
      [
        [-0.7, -0.42],
        [0.34, -0.42],
        [0.34, 1.04],
      ],
      T.Path,
    ),
  );
  for (const side of [-1, 1]) {
    const m = solid(four, 0.68, 0xeeeaf6);
    m.position.set(side * 3.34 - 0.15, -0.06, -0.18);
    m.rotation.set(-0.095, side * 0.132, -side * 0.037);
  }
  const zero = new T.Shape();
  zero.absellipse(0, 0, 1.59, 1.94, 0, Math.PI * 2, false);
  const hole = new T.Path();
  hole.absellipse(0, 0, 1.105, 1.48, 0, Math.PI * 2, true);
  zero.holes.push(hole);
  const rim = solid(zero, 0.78, 0xc0adff);
  rim.rotation.x = -0.04;
  const figure = new T.Group();
  group.add(figure);
  const draw = () => renderer.render(scene, camera);
  const { body, head, hands, plane, sill } = yste(figure, () => {
    if (!el.hidden) draw();
  });
  plane.constant = 1.35;
  const question = new T.Group();
  group.add(question);
  const curve = new T.CatmullRomCurve3(
    [
      [-0.28, 0.22, 0],
      [-0.2, 0.39, 0],
      [0.04, 0.44, 0],
      [0.26, 0.27, 0],
      [0.207, 0.034, 0],
      [0.017, -0.12, 0],
      [0, -0.253, 0],
    ].map((p) => new T.Vector3(...p)),
  );
  const rose = new T.MeshStandardMaterial({ color: 0xff557e, roughness: 0.34 });
  question.add(new T.Mesh(new T.TubeGeometry(curve, 48, 0.092, 18, false), rose));
  function bead(pt, r) {
    const b = new T.Mesh(new T.SphereGeometry(r, 24, 16), rose);
    b.position.copy(pt);
    question.add(b);
  }
  bead(curve.getPoint(0), 0.092);
  bead(curve.getPoint(1), 0.092);
  bead(new T.Vector3(0, -0.52, 0), 0.115);
  const stars = [];
  for (const [x, y, size] of [
    [-1.42, 1.87, 0.14],
    [4.92, 1.24, 0.12],
    [-4.6, 1.4, 0.08],
    [1.85, -1.37, 0.08],
    [-1.82, -0.7, 0.08],
  ]) {
    const star = solid(
      polygon([
        [0, 1],
        [0.18, 0.19],
        [0.8, 0],
        [0.18, -0.19],
        [0, -1],
        [-0.18, -0.19],
        [-0.8, 0],
        [-0.18, 0.19],
      ]),
      0.12,
      0xe4ccff,
      0.01,
    );
    star.position.set(x, y, 0.5);
    star.scale.setScalar(size);
    stars.push(star);
  }
  let start = 0,
    last = 0;
  function frame(now) {
    const still = reduce.matches || document.documentElement.dataset.motion === 'off';
    if (!still) raf = requestAnimationFrame(frame);
    if (!still && now - last < 32) return;
    last = now;
    const t = still ? 2 : (now - start) / 1000;
    const stage = (delay, duration) => T.MathUtils.clamp((t - delay) / duration, 0, 1);
    const pop = stage(0.12, 1.25),
      rise = 1 - (1 - pop) ** 3;
    const think = stage(0.84, 0.5);
    const breathe = Math.sin(t * 2.15);
    figure.visible = rise > 0.02;
    figure.scale.setScalar(0.48 + 0.87 * rise);
    figure.position.set(
      0,
      -1.38 - sill * figure.scale.y + 0.155 * Math.sin(pop * Math.PI) + 0.025 * breathe,
      -1.7 + 2.52 * rise,
    );
    head.rotation.set(
      0.05 + 0.026 * breathe,
      -0.56 * (1 - rise) + 0.055 * Math.sin(t * 1.35),
      -0.19 * think + 0.037 * Math.sin(t * 1.6),
      'YXZ',
    );
    for (const [i, hand] of hands.entries()) {
      const grip = stage(0.45 + i * 0.08, 0.37);
      hand.visible = grip > 0;
      hand.scale.setScalar(grip);
      hand.position.y = sill + 0.075 + 0.08 * Math.sin(grip * Math.PI) - 0.018 * breathe;
    }
    group.rotation.y = 0.048 * Math.sin(t * 0.85);
    question.position.set(1.65, 1.89 + 0.06 * Math.sin(t * 2.25), 1.03);
    question.rotation.set(0, 0.15 * Math.sin(t * 2), -0.28 + 0.085 * Math.sin(t * 2.6));
    question.scale.setScalar(0.99 * think + 0.26 * Math.sin(Math.PI * think));
    stars.forEach((s, i) => (s.rotation.z = 0.23 * Math.sin(t * 1.4 + i)));
    draw();
    canvas.classList.add('ready');
  }
  return () => {
    start = performance.now();
    last = 0;
    raf = requestAnimationFrame(frame);
  };
}
function sync() {
  cancelAnimationFrame(raf);
  if (el.hidden || document.hidden || document.querySelector('#panel').open) return;
  try {
    startScene ??= build();
    startScene();
  } catch (e) {
    console.error(e);
    canvas.classList.remove('ready');
  }
}
const watcher = new MutationObserver(sync);
for (const node of [document.documentElement, el, document.querySelector('#panel')])
  watcher.observe(node, { attributes: true, attributeFilter: ['hidden', 'open', 'data-motion'] });
reduce.addEventListener('change', sync);
document.addEventListener('visibilitychange', sync);
sync();
