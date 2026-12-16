import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

// The wide chat view shares the existing canvas, body and hands.
export function laptop(scene, hands) {
  const desk = new T.Group();
  scene.add(desk);
  const camera = new T.OrthographicCamera(-2.45, 2.45, 2.73, -0.07, 0.1, 25);
  camera.position.set(0, 1.86, 9.83);
  camera.lookAt(0, 0, 0);

  function box(parent, width, height, depth, radius, color, x, y, z) {
    const mesh = new T.Mesh(
      new RoundedBoxGeometry(width, height, depth, 3, radius),
      new T.MeshBasicMaterial({ color }),
    );
    parent.add(mesh);
    mesh.position.set(x, y, z);
    return mesh;
  }

  // Ink outlines and discrete face colours match the flat shading of Yste.
  const base = new T.Group();
  desk.add(base);
  const pivot = 1.18;
  const yaw = -0.66;
  base.rotation.y = yaw;
  base.position.set(-0.744 - Math.sin(yaw) * pivot, 0, pivot * (1 - Math.cos(yaw)));
  base.updateMatrix();
  const target = new T.Vector3();
  function ink(parent, w, h, d, x, y, z, shades) {
    const shell = box(parent, w, h, d, 0.044, 0xffffff, x, y, z);
    const normals = shell.geometry.attributes.normal;
    const palette = shades.map((hex) => new T.Color(hex));
    const colors = [];
    for (let i = 0; i < normals.count; i++) {
      const color = palette[normals.getY(i) > 0.62 ? 0 : normals.getZ(i) > 0.7 ? 1 : 2];
      colors.push(color.r, color.g, color.b);
    }
    shell.geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    shell.material.vertexColors = true;
    const edge = box(parent, w + 0.032, h + 0.032, d + 0.032, 0.05, 0x101018, x, y, z);
    edge.material.side = T.BackSide;
  }

  // A single, unmarked deck with an outlined lid left of the character.
  ink(base, 1.72, 0.123, 1.77, 0, 0.49, 1.23, [0x585861, 0x353540, 0x393943]);
  const lid = new T.Group();
  base.add(lid);
  lid.position.set(0, 0.545, 2.067);
  lid.rotation.x = 0.195;
  ink(lid, 1.748, 1.025, 0.095, 0, 0.503, 0, [0x74747e, 0x45454f, 0x34343e]);
  const mark = new T.Group();
  lid.add(mark);
  mark.position.set(0, 0.502, 0.051);
  mark.scale.y = 0.86;
  for (let i = 0; i < 4; i++) {
    const stroke = new T.Mesh(new T.PlaneGeometry(0.4, 0.036), new T.MeshBasicMaterial({ color: 0xffffff }));
    stroke.rotation.z = (i * Math.PI) / 4;
    mark.add(stroke);
  }

  const sleeves = hands.map(() => {
    const arm = new T.Mesh(
      new T.CylinderGeometry(0.151, 0.167, 1, 12),
      new T.MeshBasicMaterial({ color: 0x24242c }),
    );
    desk.add(arm);
    const cuff = new T.Mesh(
      new T.CylinderGeometry(0.163, 0.17, 0.1, 12),
      new T.MeshBasicMaterial({ color: 0x41414c }),
    );
    desk.add(cuff);
    return { arm, cuff };
  });
  const up = new T.Vector3(0, 1, 0),
    shoulder = new T.Vector3(),
    delta = new T.Vector3();
  const strikes = [-1000, -1000];
  let count = 0,
    last = -1000;
  function type(now) {
    // Animate the timing of edits, never the typed text.
    if (now - last < 64) return;
    last = now;
    strikes[count++ % 2] = now;
  }
  function pose(ms, motion, phase, head) {
    const attention = motion ? 1 - T.MathUtils.smoothstep(ms - last, 170, 660) : 0;
    head.rotation.x = -0.105 + head.rotation.x * 0.38 + attention * 0.19;
    head.rotation.y = head.rotation.y * 0.25 - 0.12 - attention * 0.18;
    head.rotation.z *= 0.52;
    hands.forEach((g, i) => {
      const side = i ? 1 : -1;
      const elapsed = motion ? ms - strikes[i] : 1000;
      const lift = Math.sin(Math.PI * T.MathUtils.clamp(elapsed / 125, 0, 1));
      const press =
        T.MathUtils.smoothstep(elapsed, 86, 139) * (1 - T.MathUtils.smoothstep(elapsed, 160, 301));
      const reach = 1 - T.MathUtils.smoothstep(elapsed, 140, 365);
      // Move from the resting pose to the angled deck, independently per hand.
      target.set(i ? 0.68 : 0.145, 0, i ? 0.53 : 0.78).applyMatrix4(base.matrix);
      target.x = T.MathUtils.lerp(side * 0.399, target.x, reach);
      target.z = T.MathUtils.lerp(0.58, target.z, reach);
      const approach = motion ? 0.55 : 1;
      g.position.x += (target.x - g.position.x) * approach;
      g.position.z += (target.z - g.position.z) * approach;
      g.position.y = 0.739 + Math.sin(phase * 2.7 + i) * 0.012 + 0.159 * lift - 0.063 * press;
      g.rotation.set(0.11 + 0.18 * press, yaw * 0.53 - side * 0.29, side * (0.04 + lift * 0.22));
      const { arm, cuff } = sleeves[i];
      shoulder.set(side * 0.405, 0.89, 0.185);
      delta.subVectors(g.position, shoulder);
      arm.scale.y = delta.length();
      arm.position.copy(shoulder).addScaledVector(delta, 0.5);
      cuff.position.copy(shoulder).addScaledVector(delta, 0.76);
      arm.quaternion.setFromUnitVectors(up, delta.normalize());
      cuff.quaternion.copy(arm.quaternion);
    });
  }
  function hide() {
    desk.visible = false;
    last = -1000;
    hands.forEach((g, i) => {
      strikes[i] = -1000;
      g.position.x = i ? 0.49 : -0.49;
      g.position.z = 0.5;
      g.rotation.set(0, 0, 0);
    });
  }
  return { desk, camera, type, pose, hide };
}
