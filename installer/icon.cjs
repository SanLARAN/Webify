// Multi-resolution Webify mark, shared by Setup, Windows Settings and shortcuts.
const fs = require('node:fs');
const sizes = [16, 24, 32, 48, 64, 128, 256];
const header = Buffer.alloc(6 + sizes.length * 16);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(sizes.length, 4);
let offset = header.length;
const images = sizes.map((n, i) => {
  const maskStride = Math.ceil(n / 32) * 4;
  const image = Buffer.alloc(40 + 4 * n * n + maskStride * n);
  image.writeUInt32LE(40, 0);
  image.writeUInt32LE(n, 4);
  image.writeUInt32LE(n * 2, 8);
  image.writeUInt16LE(1, 12);
  image.writeUInt16LE(32, 14);
  image.writeUInt32LE(image.length - 40, 20);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      let alpha = 0,
        light = 0;
      for (let j = 0; j < 4; j++)
        for (let k = 0; k < 4; k++) {
          const a = Math.abs((x + (k + 0.5) / 4) / n - 0.5),
            b = Math.abs((y + (j + 0.5) / 4) / n - 0.5);
          if (Math.hypot(Math.max(0, a - 0.255), Math.max(0, b - 0.255)) > 0.245) continue;
          alpha++;
          const d = Math.min(a, b, Math.abs(a - b) / Math.SQRT2);
          light += Math.hypot(a, b) < 0.358 && d < (n < 32 ? 0.037 : 0.026) ? 250 : 25;
        }
      const p = 40 + 4 * (y * n + x);
      image[p] = image[p + 1] = image[p + 2] = Math.round(light / (alpha || 1));
      image[p + 3] = Math.round((alpha * 255) / 16);
      if (!alpha) image[40 + n * n * 4 + y * maskStride + (x >> 3)] |= 128 >> x % 8;
    }
  const pos = 6 + 16 * i;
  header[pos] = header[pos + 1] = n % 256;
  header.writeUInt16LE(1, pos + 4);
  header.writeUInt16LE(32, pos + 6);
  header.writeUInt32LE(image.length, pos + 8);
  header.writeUInt32LE(offset, pos + 12);
  offset += image.length;
  return image;
});
fs.writeFileSync(process.argv[2], Buffer.concat([header, ...images]));
