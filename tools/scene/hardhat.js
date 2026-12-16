import * as T from 'three';

// Miniature helmet perched on the left slope of the fringe. The head is its only
// transform parent, so the brim follows the existing look and nod animations.
export function hardhat(head) {
  const hat = new T.Group();
  head.add(hat);
  hat.position.set(-0.265, 0.687, -0.048);
  hat.rotation.set(0.127, -0.48, 0.251, 'ZXY');
  const ink = new T.MeshBasicMaterial({ side: T.BackSide, color: 0x0d0c12 });
  const yellow = 0xf5cc62,
    light = 0xffdf83,
    shadow = 0xd6a248;
  function part(geometry, material, origin, scale) {
    const fill = new T.Mesh(geometry, material);
    const line = new T.Mesh(geometry, ink);
    line.scale.set(...scale);
    line.position.set(...origin.map((v, i) => v * (1 - scale[i])));
    hat.add(fill, line);
  }
  // Polygonal cross-sections. All faces on the lit side share one flat shade.
  // The peak projects forward over the fringe, and only the ears get a small lip.
  const sides = 12;
  const ring = (x, y, z, peak = 0) =>
    Array.from({ length: sides }, (_, i) => {
      const a = (2 * Math.PI * (i + 0.5)) / sides;
      const front = Math.max(0, Math.cos(a));
      const extra = peak * front ** 2;
      return [x * Math.sin(a), y - extra * 0.19, z * Math.cos(a) + extra];
    });
  function section(rows, shade, centerY, scale) {
    const points = [],
      colors = [];
    for (let i = 0; i < rows.length - 1; i++)
      for (let j = 0; j < sides; j++) {
        const n = (j + 1) % sides;
        const a = rows[i][j],
          b = rows[i][n],
          c = rows[i + 1][n],
          d = rows[i + 1][j];
        const color = new T.Color(shade(i, j));
        for (const vertex of [a, b, c, a, c, d]) {
          points.push(...vertex);
          colors.push(color.r, color.g, color.b);
        }
      }
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(points, 3));
    geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    part(geometry, new T.MeshBasicMaterial({ vertexColors: true }), [0, centerY, 0], scale);
  }
  section(
    [
      ring(0, 0.01, 0),
      ring(0.394, 0.01, 0.418),
      ring(0.377, 0.167, 0.393),
      ring(0.29, 0.305, 0.305),
      ring(0.151, 0.37, 0.165),
      ring(0, 0.382, 0),
    ],
    (i, j) =>
      i === 0
        ? shadow
        : i === 4
          ? light
          : j >= 1 && j <= 6
            ? shadow
            : i > 1 && j >= 7 && j <= 10
              ? light
              : yellow,
    0.175,
    [1.034, 1.065, 1.033],
  );
  section(
    [
      ring(0, -0.013, 0),
      ring(0.429, -0.013, 0.44, 0.121),
      ring(0.44, 0.008, 0.45, 0.129),
      ring(0.408, 0.041, 0.426, 0.022),
      ring(0, 0.041, 0),
    ],
    (i) => [0x83542b, 0xbe813e, 0xffdd7c, 0xedb449][i],
    0.01,
    [1.032, 1.4, 1.031],
  );

  // One raised spine follows the side silhouette.
  const ridge = new T.Shape();
  ridge.moveTo(-0.39, 0.135);
  for (const [z, y] of [
    [-0.346, 0.26],
    [-0.256, 0.355],
    [-0.147, 0.407],
    [0.14, 0.407],
    [0.269, 0.354],
    [0.357, 0.268],
    [0.392, 0.18],
    [0.372, 0.166],
    [0.25, 0.285],
    [0.13, 0.34],
    [-0.14, 0.34],
    [-0.26, 0.27],
  ])
    ridge.lineTo(z, y);
  ridge.closePath();
  const crest = new T.ExtrudeGeometry(ridge, { bevelEnabled: false, depth: 0.088 });
  crest.translate(0, 0, -0.044);
  crest.rotateY(-Math.PI / 2);
  part(
    crest,
    [new T.MeshBasicMaterial({ color: 0xc59341 }), new T.MeshBasicMaterial({ color: light })],
    [0, 0.28, 0],
    [1.27, 1.077, 1.04],
  );
  return hat;
}
