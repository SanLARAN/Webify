import * as T from 'three';
import { yste } from './character.js';
import { shapes } from './palm.js';

export function holiday(root, redraw) {
  const rig = new T.Group();
  root.add(rig);
  rig.position.set(166, 99, 17);
  rig.rotation.z = -0.91;
  rig.scale.setScalar(0.946);
  const { head } = yste(rig, redraw, true);
  rig.add(head);
  head.position.set(0, 48, 53);
  head.scale.setScalar(83);
  head.traverse((m) => {
    if (m.isMesh) m.castShadow = true;
  });
  const { oval, branch, add, finish } = shapes(rig);
  const stripe = 0xe45648,
    white = 0xfff6df,
    skin = 0xe7b3a5,
    blue = 0x143948,
    aqua = 0x1fa8ae;
  // Woven beach mat with a rolled edge and individual tassels.
  add(new T.BoxGeometry(151, 252, 4), white, [0, 0, 1]);
  for (let i = -3; i <= 3; i++) add(new T.BoxGeometry(19, 252, 1), stripe, [21 * i, 0, 3]);
  for (const s of [-1, 1]) {
    branch(white, [-76, 124 * s, 4], [76, 124 * s, 4], 2);
    for (let i = -23; i <= 23; i++)
      branch(
        white,
        [i * 3.2, 125 * s, 3],
        [i * 3.2 + Math.cos(i * 17), s * (130 + 2 * Math.sin(i)), 1],
        0.97,
        0.64,
      );
  }
  // A short-sleeve surf suit, aqua piping and an embroidered sun.
  for (const s of [-1, 1]) {
    const knee = [s * 13, -76, 24 + s * 4],
      ankle = [s * 5 - 5, -105, 19 - s * 5];
    branch(skin, [s * 13, -55, 23], knee, 10, 9);
    oval(skin, ...knee, 9, 10, 9);
    branch(skin, knee, ankle, 9, 7);
    oval(skin, ankle[0] + s * 3, -109, ankle[2], 8, 12, 8, s * 0.48);
    branch(blue, [s * 12, -36, 23], [s * 14, -63, 23], 15, 13);
    branch(aqua, [s * 14, -58, 23], [s * 14, -62, 23], 13.8);
    const elbow = [s * 46, 7, 23];
    branch(skin, elbow, [s * 44, 39, 23], 8, 7);
    oval(skin, ...elbow, 8, 9, 8);
    branch(blue, [s * 16, -4, 23], [s * 36, 3, 23], 14, 11);
    branch(skin, [s * 36, 3, 23], elbow, 9, 8);
    branch(aqua, [s * 32, 1, 23], [s * 36, 3, 23], 12);
  }
  oval(blue, 0, -22, 24, 27, 36, 19);
  oval(aqua, 0, 5, 28, 15, 10, 12);
  oval(skin, 0, 9, 29, 10, 9, 12);
  branch(aqua, [-20, -41, 37], [20, -41, 37], 2.2);
  oval(0xffc14c, 0, -21, 43, 6, 6, 1);
  for (let i = 0; i < 8; i++) {
    const x = Math.cos(i * 0.785),
      y = Math.sin(i * 0.785);
    branch(white, [8 * x, 8 * y - 21, 43], [11 * x, 11 * y - 21, 42], 0.8);
  }
  // Coconut with a cut lid, straw and slice of lime.
  oval(0x874329, -107, -31, 17, 17, 17, 15);
  oval(white, -107, -31, 29, 12, 12, 4);
  oval(0x6a371c, -107, -31, 31, 9, 9, 3);
  branch(stripe, [-107, -31, 33], [-117, -15, 53], 1.6);
  branch(stripe, [-117, -15, 53], [-114, -9, 55], 1.6);
  oval(0x72aa27, -95, -23, 34, 6, 7, 3);
  oval(0xd0e854, -95, -23, 36, 5, 6, 2);
  finish();
  const flower = shapes(head);
  for (let i = 0; i < 5; i++) {
    const a = i * 1.257;
    flower.oval(0xff6055, -0.51 + Math.cos(a) * 0.09, 0.47 + Math.sin(a) * 0.09, 0.41, 0.1, 0.064, 0.043, a);
  }
  flower.oval(0xffc13b, -0.51, 0.47, 0.46, 0.057, 0.057, 0.04);
  flower.finish();
  return {
    rig,
    rest(time) {
      head.rotation.set(
        0.018 * Math.sin(time * 1.65),
        -0.06 + 0.055 * Math.sin(0.63 * time),
        0.08 + 0.029 * Math.sin(0.87 * time),
      );
      head.position.y = 48 + 1.15 * Math.sin(1.7 * time);
    },
  };
}
