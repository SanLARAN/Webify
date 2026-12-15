import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Batch the many small static props into one coloured mesh per moving part.
export function shapes(parent) {
  const buffers = [];
  function add(shape, color, point, scale, rotation) {
    const geom = shape.index ? shape.toNonIndexed() : shape;
    geom.deleteAttribute('uv');
    if (!geom.attributes.normal) geom.computeVertexNormals();
    if (scale) geom.scale(...scale);
    if (rotation) geom.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(...rotation)));
    if (point) geom.translate(...point);
    const colors = new Float32Array(geom.attributes.position.count * 3);
    const tint = new T.Color(color);
    for (let i = 0; i < colors.length; i += 3) tint.toArray(colors, i);
    geom.setAttribute('color', new T.BufferAttribute(colors, 3));
    buffers.push(geom);
  }
  function oval(color, x, y, z, w, h, d, r = 0) {
    add(new T.SphereGeometry(1, 14, 9), color, [x, y, z], [w, h, d], [0, 0, r]);
  }
  function branch(color, from, to, start, end = start) {
    const a = new T.Vector3(...from),
      b = new T.Vector3(...to),
      axis = b.clone().sub(a);
    const cylinder = new T.CylinderGeometry(end, start, axis.length(), 10);
    cylinder.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), axis.normalize()));
    add(cylinder, color, a.lerp(b, 0.5).toArray());
  }
  function finish() {
    const mesh = new T.Mesh(
      mergeGeometries(buffers),
      new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }),
    );
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }
  return { oval, branch, add, finish };
}

function frond(length, width, bend, index) {
  const vertices = [],
    colors = [];
  const base = new T.Color([0x4ca427, 0x68b525, 0x1b8c48, 0x3eaa42][index % 4]);
  const blade = (x, y, z) => [x * length, y * width, Math.sin(x * Math.PI) * bend + z - x * x * 36];
  function face(a, b, c, tint) {
    vertices.push(...a, ...b, ...c);
    const color = base
      .clone()
      .lerp(new T.Color(0xc3e340), Math.max(0, (c[0] / length) * 0.37))
      .multiplyScalar(tint);
    for (let i = 0; i < 3; i++) colors.push(...color.toArray());
  }
  const count = 24;
  for (let i = 0; i < count; i++) {
    const t = i / count,
      end = (i + 1) / count;
    const root = blade(t, 0, 1),
      next = blade(end, 0, 1);
    for (const side of [-1, 1]) {
      const variation = Math.sin(i * 28 + side * 7 + index * 3.1);
      const span = (0.24 + Math.sin(Math.PI * t) * 0.76) * (1 + 0.067 * variation) * (1 - t ** 6);
      const mid = blade(t + 0.092 * span, side * span * 0.29, 0.4);
      const left = blade(t + 0.23 * span, side * span, -16 * span + variation * 5);
      const right = blade(
        Math.min(0.999, end + 0.215 * span),
        side * span * (0.77 + 0.135 * variation),
        -15 * span + variation * 4,
      );
      const tint = (side === 1 ? 1.16 : 0.76) + variation * 0.08;
      face(root, next, mid, tint * 1.14);
      face(root, mid, left, tint);
      if (i !== count - 1) {
        face(mid, left, right, tint * 0.94);
        face(mid, right, next, tint * 0.83);
      }
    }
    const ridge = blade(t, 0.025 * (1 - t), 3);
    face(root, next, ridge, 1.63);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  const leaf = new T.Mesh(geometry, new T.MeshLambertMaterial({ side: T.DoubleSide, vertexColors: true }));
  leaf.castShadow = leaf.receiveShadow = true;
  return leaf;
}

export function palm(root) {
  const { oval, branch, finish } = shapes(root);
  const trunk = (t) => [337 + 47 * t * t, 42 + 177 * t, 18 + 178 * t];
  for (let i = 0; i < 19; i++) {
    const r = 16 - i * 0.37;
    branch([0x99603a, 0xb87c46, 0xb47642][i % 3], trunk(i / 19), trunk((i + 1.12) / 19), r - 2, r + 1.5);
    branch(0xe4ac66, trunk((i + 0.83) / 19), trunk((i + 1) / 19), r + 1.6, r + 0.9);
  }
  const leaves = [];
  for (let i = 0; i < 12; i++) {
    const leaf = frond(
      146 + 26 * Math.sin(1.7 * i) - (i >= 8 ? 48 : 0),
      29 + 6 * Math.sin(i * 3.4),
      i >= 8 ? 53 : 28,
      i,
    );
    leaf.position.set(...trunk(1));
    const angle = i < 8 ? (i * Math.PI) / 4 + 0.17 + Math.sin(i * 2) * 0.1 : ((i - 8) * Math.PI) / 2 + 0.63;
    leaf.rotation.set(-0.42, 0, angle, 'XYZ');
    leaves.push({ leaf, angle });
    root.add(leaf);
  }
  for (const [x, y, z] of [
    [363, 192, 193],
    [384, 195, 211],
    [375, 175, 183],
  ]) {
    oval(0x905028, x, y, z, 13, 16, 14, -0.38);
    oval(0x633117, x - 3, y - 7, z + 12, 2, 2, 2);
  }
  // Low vegetation and stones around the foot of the tree.
  for (let i = 0; i < 16; i++) {
    const r = i * 2.4,
      d = 32 + Math.sin(i * 5) * 17;
    oval(
      [0x48962b, 0x84b623, 0x38854a][i % 3],
      337 + Math.cos(r) * d,
      42 + Math.sin(r) * d,
      24 + i * 0.75,
      28,
      8,
      4,
      r,
    );
  }
  for (const [x, y, s] of [
    [-386, 9, 23],
    [-364, 33, 13],
    [-398, 43, 9],
    [348, 9, 15],
    [372, 21, 21],
    [358, -8, 8],
    [321, -156, 14],
    [313, -168, 7],
  ]) {
    oval(0xa38862, x, y, 15, s, s * 0.8, s * 0.72, x);
    oval(0xe1bd8b, x + 1, y + 1, 19, s * 0.88, s * 0.72, s * 0.57, x);
  }
  for (const [x, y, size] of [
    [-348, 128, 0.94],
    [368, -94, 0.8],
    [-174, -241, 0.57],
  ]) {
    for (let i = 0; i < 5; i++) {
      const a = i * Math.PI * 0.4 + x;
      const end = [x + Math.cos(a) * 21 * size, y + Math.sin(a) * 21 * size, 16];
      branch(0xe45422, [x, y, 18], end, 6 * size, 1.4 * size);
      for (let j = 1; j < 4; j++)
        oval(
          0xffad6a,
          x + Math.cos(a) * j * 4 * size,
          y + Math.sin(a) * j * 4 * size,
          18 + (6 - j) * size,
          1.2 * size,
          1.2 * size,
          1.3,
        );
    }
    oval(0xf9692b, x, y, 18, 8 * size, 8 * size, 6 * size);
  }
  for (const [x, y, theta] of [
    [-274, -185, 2.1],
    [-327, 84, -1.3],
    [28, 170, 0.3],
    [355, -44, -0.7],
    [237, -231, 2.4],
  ]) {
    for (let i = -5; i < 6; i++) {
      const a = theta + i * 0.166;
      oval(
        i % 2 ? 0xffead0 : 0xf8c19c,
        x + Math.cos(a) * 6,
        y + Math.sin(a) * 6,
        16,
        8 - Math.abs(i) * 0.45,
        1.6,
        3 - Math.abs(i) * 0.2,
        a,
      );
    }
  }
  finish();
  return (time) =>
    leaves.forEach(({ leaf, angle }, i) => {
      leaf.rotation.z = angle + Math.sin(time * 1.42 + i * 2.3) * 0.035;
      leaf.rotation.y = 0.071 * Math.sin(i * 1.82 + time * 1.34);
    });
}
