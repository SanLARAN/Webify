// A fish is a score of character cells, from tail to nose. Symbols select
// different keys in a shared glyph atlas, including translucent fin cells.
(() => {
  const water = document.getElementById('aquarium');
  const panel = document.getElementById('panel');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const tau = Math.PI * 2;
  const shapes = [
    [
      '             .:+/',
      '           .//##/-',
      ' .        .:+++=//.',
      ' :+.    .+xX#####XXx+.',
      '  /x: .+X##%#**##%###X+',
      '   >+:+#%X##*###X#)/%o#x.',
      '   >X#%##**##%@###+)###X>',
      '  /x: -+X%###++=/-/##@%+',
      ' :+.    -+xX#=/::-=Xx+.',
      ' .         :/+=-.--',
      '           /+-   /:',
      '          .-     .',
    ],
    [
      '          ./+##x:',
      '         /X##+x=.',
      '       .+#Xx+X###x:',
      ' .    :X#%+X##%###X+',
      ' :x. +%##+X##%##X)o#:',
      '  #x+#%#xX@#X###+)%#>',
      ' :x. -X+X##+//+#X#X:',
      ' .    :+##+/.-X#%+',
      '       :##+xXXx-',
      '        /##x+:',
      '          --.',
    ],
    [
      '            .:-=+/',
      ' .       .-+x#####x+.',
      ' :+.  .:+X%%X*##X#*#X+:',
      '  >X+x#####X##@#####)o#x.',
      ' .:+X%%X**%X##X#X#X#)##X+',
      ' :/-  -:+XX##Xx/=+#XXx:',
      ' .       -+x#/. -/-',
      '           .-',
    ],
  ];
  // Deep, midtone, glint. Use a single texture for every cell of a colour.
  const inks = [
    ['#087a9a', '#2aebeb', '#c1fff4'],
    ['#d34844', '#ff965c', '#ffe8a6'],
    ['#6042c5', '#ac92ff', '#f6dcff'],
    ['#1555a3', '#48afff', '#b4efff'],
    ['#088e77', '#59f6b6', '#dcffd3'],
    ['#c63172', '#ff70ad', '#ffd4e1'],
  ];
  const alphabet = '.:-=+/xX#%*@)>o';
  const surfaces = (w, h) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  };
  const cell = 24;
  let atlas;
  function glyphs() {
    if (atlas) return atlas;
    atlas = surfaces(cell * alphabet.length, cell * inks.length);
    const pen = atlas.getContext('2d');
    pen.font = 'bold 24px Consolas, monospace';
    pen.textAlign = 'center';
    pen.textBaseline = 'middle';
    inks.forEach(([base, mid, light], i) => {
      for (let j = 0; j < alphabet.length; j++) {
        const key = alphabet[j],
          x = j * cell,
          y = i * cell;
        const eye = key === 'o',
          highlight = '%*@'.includes(key);
        pen.fillStyle = eye ? '#040a15' : highlight ? mid + 'b8' : base + (j < 6 ? '40' : '95');
        pen.fillRect(x + 1, y + 1, cell - 2, cell - 2);
        pen.fillStyle = eye ? '#ffffff' : highlight || key === 'X' ? light : mid;
        pen.fillText(eye ? '●' : key, x + 12, y + 13);
      }
    });
    return atlas;
  }
  // Neighbours at the surface and on the bottom share a lane but
  // have separate ranges. The small schools cross the whole aquarium.
  // [body, colour, relative scale, depth, phase, seconds, centre, range]
  const fish = [
    [0, 0, 1.08, 0.133, -0.52, 29, 0.275, 0.174],
    [1, 1, 0.95, 0.144, 2.71, 27, 0.73, 0.17],
    [2, 3, 0.67, 0.338, -1.05, 42],
    [1, 2, 0.81, 0.594, -1.21, 49],
    [2, 4, 0.78, 0.489, 1.07, 47],
    [2, 1, 0.8, 0.826, 0.05, 24, 0.26, 0.16],
    [0, 2, 0.98, 0.864, 2.9, 29, 0.747, 0.155],
    [2, 5, 0.54, 0.938, 3.2, 46],
  ];
  const species = shapes.map((rows) => ({
    length: Math.max(...rows.map((row) => row.length)),
    height: rows.length,
    tiles: rows.flatMap((row, y) =>
      Array.from(row, (key, x) => [x, y, alphabet.indexOf(key)]).filter((a) => a[2] >= 0),
    ),
  }));
  function swim(pen, model, color, size, x, y, angle, beat) {
    const { length, height, tiles } = species[model];
    // The head banks first. The delayed turn at the tail makes the body
    // curve through depth instead of mirroring the whole sprite at once.
    const facing = Math.tanh(5.2 * Math.cos(angle)),
      depth = Math.sin(angle);
    const glow = pen.createRadialGradient(x, y, 0, x, y, size * length * 0.72);
    glow.addColorStop(0, inks[color][1] + '25');
    glow.addColorStop(0.52, inks[color][0] + '11');
    glow.addColorStop(1, inks[color][0] + '00');
    pen.fillStyle = glow;
    pen.fillRect(x - size * length, y - size * length, 2 * size * length, 2 * size * length);
    const cols = [];
    for (let i = 0; i < length; i++) {
      const u = i / length,
        tail = (1 - u) ** 2,
        wave = Math.sin(beat + u * 5);
      const turn = Math.tanh(5.2 * Math.cos(angle + (u - 0.6) * 0.36));
      const bend = tail * wave;
      cols.push([
        x + size * ((i - length * 0.54) * turn + depth * bend * 1.35),
        y +
          size *
            (bend * 1.65 + 0.23 * Math.sin(beat + u * 3) + depth * (1 - facing * facing) * (u - 0.5) * 3),
        1 + 0.17 * bend + 0.03 * Math.sin(beat * 0.65 + u * 3),
      ]);
    }
    const texture = glyphs();
    for (const [i, j, k] of tiles) {
      const [cx, cy, stretch] = cols[i];
      const px = cx - size * 0.5,
        py = cy + size * ((j - (height - 1) / 2) * stretch - 0.5);
      pen.drawImage(texture, k * cell, color * cell, cell, cell, px, py, size, size);
    }
    return cols[0];
  }

  let width = 0,
    height = 0,
    unit = 0,
    tick = 0,
    last = 0,
    raf = 0,
    ink;
  const shoals = [],
    specks = [],
    wakes = [],
    ripples = [];
  // Deterministic layout keeps the reduced-motion wallpaper stable on resize.
  let seed = 501;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  for (let i = 0; i < 340; i++) specks.push([random(), random(), random(), random() * tau]);
  for (let i = 0; i < 11; i++) {
    const dots = [];
    for (let j = 0; j < 24; j++) dots.push([random(), random() - 0.5, random()]);
    shoals.push([i % 2 ? 1 : -1, random(), (i + 0.35) / 11, 15 + random() * 17, dots]);
  }
  function drift() {
    const font = Math.max(9, unit * 1.36);
    ink.font = `${font}px Consolas, monospace`;
    for (const [sx, sy, z, phase] of specks) {
      const x = sx * width + Math.sin(phase + tick * 0.42) * 6;
      const y = height - ((sy * height + tick * (2 + z * 8)) % height);
      ink.fillStyle = z > 0.97 ? '#71bed757' : z > 0.73 ? '#79eeff71' : '#389cc962';
      if (z > 0.94) ink.fillText(z > 0.97 ? 'o' : '+', x, y);
      else ink.fillRect(x, y, z * 1.5 + 0.5, z * 1.5 + 0.5);
    }
    for (const [dir, phase, v, speed, dots] of shoals) {
      const span = unit * 31;
      const t = (phase + (tick * speed) / (width + span * 2)) % 1;
      const x = (dir === 1 ? t : 1 - t) * (width + 2 * span) - span;
      const y = v * height + 20 * Math.sin(tick * 0.33 + phase * 12);
      ink.fillStyle = dir === 1 ? '#488ec28c' : '#40c4bf82';
      for (const [a, b, z] of dots) {
        const dx = x - dir * span * a;
        if (dx < -60 || dx > width + 60) continue;
        const dy = y + unit * b * (1 + 6 * Math.sin(a * 3.1)) + 3 * Math.sin(a * 9 + tick + z * 2);
        if (z > 0.93) ink.fillText(dir === 1 ? '><>' : '<><', dx, dy);
        else ink.fillRect(dx, dy, unit * (0.35 + z * 0.65), 1.25);
      }
    }
  }
  function trails() {
    for (let i = wakes.length - 1; i >= 0; i--) {
      const [x, y, t, c, s] = wakes[i];
      const age = tick - t;
      if (age > 2.65) {
        wakes.splice(i, 1);
        continue;
      }
      ink.fillStyle = inks[c][1];
      ink.globalAlpha = 0.72 * (1 - age / 2.65);
      ink.fillRect(x + s * age * 4, y + age * 7 * s - age * 3, unit * 0.31, unit * 0.31);
    }
    ink.globalAlpha = 1;
  }
  function rings() {
    for (let i = ripples.length - 1; i >= 0; i--) {
      const [x, y, t] = ripples[i];
      const age = tick - t;
      if (age > 1.8) {
        ripples.splice(i, 1);
        continue;
      }
      ink.globalAlpha = 0.9 * (1 - age / 1.8);
      ink.fillStyle = '#9ff7ff';
      for (let j = 0; j < 28; j++) {
        const radius = (1 - Math.exp(-age * 2.15)) * (j % 2 ? 64 : 92);
        const a = (tau * j) / 28;
        ink.fillText(
          j % 5 === 0 ? '+' : '.',
          x + Math.cos(a) * radius,
          y + Math.sin(a) * radius * 0.76 - 14 * age,
        );
      }
    }
    ink.globalAlpha = 1;
  }

  function draw(delta) {
    ink.clearRect(0, 0, width, height);
    drift();
    trails();
    for (const [model, color, scale, level, phase, period, centre = 0.5, range] of fish) {
      const angle = phase + (tick * tau) / period;
      const beat = phase * 6 + tick * (2.9 + scale * 0.55);
      const size = unit * scale;
      const edge = level > 0.3 && level < 0.7;
      const path = (width - Math.min(width * 0.6, size * species[model].length * 0.78)) * 0.5;
      const x = width * centre + Math.sin(angle) * (range ? width * range : path);
      const y =
        height * (level + (edge ? 0.037 : 0.012) * Math.sin(2 * angle + phase)) +
        unit * Math.sin(tick * 0.73 + phase * 2);
      if (edge && width < 840) continue;
      const [tx, ty] = swim(ink, model, color, size, x, y, angle, beat);
      if (delta && Math.floor((tick - delta) * 9) !== Math.floor(tick * 9))
        wakes.push([tx, ty, tick, color, random() * 2 - 1]);
    }
    rings();
  }
  function resize() {
    width = water.clientWidth;
    height = water.clientHeight;
    unit = Math.max(4, Math.min(14, width / 131, height / 94));
    const ratio = Math.min(devicePixelRatio, 1.8, Math.sqrt(4e6 / Math.max(1, width * height)));
    water.width = Math.round(width * ratio);
    water.height = Math.round(height * ratio);
    ink = water.getContext('2d');
    ink.setTransform(ratio, 0, 0, ratio, 0, 0);
    wakes.length = ripples.length = 0;
  }
  const moving = () => !reduced.matches && document.documentElement.dataset.motion !== 'off';
  const visible = () =>
    document.body.dataset.wall === '8' && !document.body.classList.contains('web') && !document.hidden;
  function animate(now) {
    const elapsed = now - last;
    if (elapsed >= 32) {
      const delta = Math.min(elapsed, 80) / 1000;
      tick += delta;
      last = now;
      draw(delta);
    }
    raf = requestAnimationFrame(animate);
  }
  function sync() {
    cancelAnimationFrame(raf);
    raf = 0;
    if (!visible()) {
      if (width) {
        width = height = water.width = water.height = 0;
        wakes.length = ripples.length = 0;
      }
      return;
    }
    if (width !== water.clientWidth || height !== water.clientHeight || !ink) resize();
    if (!moving()) ripples.length = 0;
    draw(0);
    if (!panel.open && moving()) {
      last = performance.now();
      raf = requestAnimationFrame(animate);
    }
  }
  // Draw the same cells in the wallpaper picker, without starting another loop.
  function preview() {
    const sample = panel.querySelector('[data-act="wall:8"]');
    if (!sample || sample.querySelector('canvas')) return;
    const c = surfaces(250, 106);
    c.setAttribute('aria-hidden', 'true');
    const g = c.getContext('2d');
    swim(g, 0, 0, 5.5, 110, 43, 0.2, 1.6);
    swim(g, 1, 1, 2.7, 210, 65, 3, 2);
    sample.append(c);
  }
  document.getElementById('home').addEventListener('pointerdown', (e) => {
    if (!raf || e.button !== 0 || e.target.closest('button,input,form,#center')) return;
    const rect = water.getBoundingClientRect();
    if (ripples.length >= 5) ripples.shift();
    ripples.push([e.clientX - rect.x, e.clientY - rect.y, tick]);
  });
  const observer = new MutationObserver(sync);
  for (const node of [document.documentElement, document.body, panel]) {
    observer.observe(node, {
      attributes: true,
      attributeFilter: ['data-wall', 'data-motion', 'open', 'class'],
    });
  }
  new MutationObserver(preview).observe(panel, { childList: true });
  new ResizeObserver(sync).observe(water);
  reduced.addEventListener('change', sync);
  document.addEventListener('visibilitychange', sync);
  sync();
})();
