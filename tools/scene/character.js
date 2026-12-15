import * as T from 'three';
import model from '../../ui/yste.bin';
import texture from '../../ui/yste.png';
export function yste(scene, onLoad, headOnly = false) {
  const map = new T.TextureLoader().load(texture, () => {
    onLoad();
  });
  map.colorSpace = T.SRGBColorSpace;
  const body = new T.Group();
  if (!headOnly) scene.add(body);
  const head = new T.Group();
  head.position.y = 1.73;
  body.add(head);
  const data = new Float32Array(model.buffer, model.byteOffset, model.byteLength / 4);
  for (const outline of [0, 1])
    for (const part of headOnly ? [head] : [head, body]) {
      const p = [],
        uv = [];
      for (let i = 0; i < data.length; i += 7) {
        const [x, y, z, u, v, id, m] = data.subarray(i, i + 7);
        if (m !== outline || [0, 601, 1608].includes(id) !== (part === head)) continue;
        // Pose the extended cuff down to the sill; preserve UVs on both shells.
        const cuff = id === 430 && y < -0.29 && z > 0.78 ? Math.min(1, (-y - 0.29) * 4.8) : 0;
        p.push(y, z - part.position.y - cuff * 0.21, x);
        uv.push(u, v);
      }
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
      g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
      part.add(new T.Mesh(g, new T.MeshBasicMaterial(outline ? { color: 0x15151c } : { map })));
    }

  if (headOnly) return { head };

  // The original mesh has closed sleeves. Small separate hands overlap the ledge.

  const sill = 0.52;
  const plane = new T.Plane(new T.Vector3(0, 1, 0), -sill);
  body.traverse((m) => {
    if (m.material) m.material.clippingPlanes = [plane];
  });
  const hands = [];
  for (const side of [-1, 1]) {
    const hand = new T.Group();
    scene.add(hand);
    hands.push(hand);
    hand.position.set(0.49 * side, sill, 0.5);
    for (const outer of [true, false]) {
      const mat = new T.MeshBasicMaterial({
        color: outer ? 0x17141c : 0xd3abaa,
        side: outer ? T.BackSide : T.FrontSide,
      });
      function oval(x, y, z, a, b, c) {
        const m = new T.Mesh(new T.SphereGeometry(1, 12, 8), mat),
          pad = outer ? 0.012 : 0;
        m.position.set(x, y, z);
        m.scale.set(a + pad, b + pad, c + pad);
        hand.add(m);
      }
      oval(0, 0.066, 0, 0.166, 0.117, 0.13);
      oval(0, 0.025, 0.02, 0.152, 0.071, 0.13);
      for (let j = -1; j < 3; j++)
        oval((j - 0.5) * 0.074, -0.029, 0.12, 0.044, 0.095 - 0.011 * Math.abs(j - 0.5), 0.08);
    }
  }

  return { body, head, hands, sill, plane };
}
