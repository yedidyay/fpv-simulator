// The coast west of the harbour: a sandy beach, cliffs with a cave and an arch, and rocks. Loaded after world.js (and harbour.js); adds its chunks to World.
// Lengths in metres, y up, the sea is south of World.COAST. The rock is one function that tells the distance to its surface; the mesh and the collisions both come from it.
(World => {
  const { T, COAST, sheet, chunk, rng } = World, SEA = -1.6;
  const clamp = v => v < 0 ? 0 : v > 1 ? 1 : v, ease = (a, b, v) => { v = clamp((v - a) / (b - a)); return v * v * (3 - 2 * v); };
  // The smaller (or larger) of two distances, rounded off over k metres where they meet
  const smin = (a, b, k) => { const h = k - Math.abs(a - b); return Math.min(a, b) - (h > 0 ? h * h / (4 * k) : 0); }, smax = (a, b, k) => -smin(-a, -b, k);
  const table = new Uint8Array(512), value = new Float32Array(256);
  { const r = rng(4711); for (let i = 0; i < 512; i++) table[i] = i < 256 ? r() * 256 : table[i - 256]; for (let i = 0; i < 256; i++) value[i] = r() * 2 - 1; }
  const size2 = (a, b) => Math.sqrt(a * a + b * b); // Math.hypot is many times slower, and this runs millions of times
  function noise(x, y, z) { // smooth, from -1 to 1, changes over about 1 metre
    const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z);
    let u = x - i, v = y - j, w = z - k; u *= u * (3 - 2 * u); v *= v * (3 - 2 * v); w *= w * (3 - 2 * w);
    const a = table[i & 255], b = table[i + 1 & 255], j0 = j & 255, k0 = k & 255, k1 = k + 1 & 255;
    const aa = table[a + j0], ab = table[a + (j + 1 & 255)], ba = table[b + j0], bb = table[b + (j + 1 & 255)];
    const p = value[table[aa + k0]], q = value[table[ab + k0]], m = value[table[aa + k1]], n = value[table[ab + k1]];
    const n0 = p + (value[table[ba + k0]] - p) * u, n1 = q + (value[table[bb + k0]] - q) * u, f0 = m + (value[table[ba + k1]] - m) * u, f1 = n + (value[table[bb + k1]] - n) * u;
    const near = n0 + (n1 - n0) * v;
    return near + (f0 + (f1 - f0) * v - near) * w;
  }

  // ---- Sand ----
  const WEST = -720, EAST = -141, DEEP = 446, BACK = 398; // the beach goes on past the cliffs, as far as the land does
  function sand(x, z) {
    const out = z - COAST, dunes = ease(402, 408, z) * (1 - ease(415, 428, z)) * ease(-338, -326, x);
    return 0.03 + (out > 0 ? -3 * Math.sin(Math.min(1, out / 16) * Math.PI / 2) : 0) + dunes * (0.17 + 0.17 * noise(x / 9, 0.5, z / 6)) + 0.05 * noise(x / 5, 7.5, z / 5) * ease(402, 406, z);
  }
  const before = World.floor;
  World.sandy = (x, z) => x > WEST && x < EAST && z > BACK && z < COAST + 6;
  World.floor = (x, z) => x > WEST && x < EAST && z > BACK && z < 475 ? Math.max(z <= COAST ? 0 : -3, sand(x, z)) : before(x, z);

  // ---- Rock ----
  // Ridges [from x, z, to x, z, radius, top]
  const RIDGES = [[-413, 387, -374, 392, 14, 24], [-392, 400, -386, 436, 18, 27], [-364, 396, -349, 401, 12, 17], [-394, 440, -404, 460, 9, 19], [-353, 412, -341, 452, 4.6, 13.5],
    [-426, 440, -425, 443, 4.5, 15], [-357, 468, -355, 470, 3.4, 10], [-331, 466, -330, 466, 2.2, 5.5]];
  const ARCH = { x: -345.8, y: 1.6, z: 436, along: [12 / 41.76, 40 / 41.76], w: 5, h: 7 };
  // The cave: [x, y, z, radius] along the way; the chamber and the hole in its ceiling
  const WAY = [[-326, 2.7, 402.5, 3.3], [-343, 2.7, 401.5, 3.2], [-353, 2.8, 404.5, 3], [-362, 2.8, 399.5, 3], [-371, 3, 402.5, 3.1], [-383, 3, 407.5, 3.2], [-390, 2.6, 415, 3.2], [-387, 2, 426, 3.1], [-381.5, 1.2, 437, 3.1], [-383, 1, 450, 3.2], [-380, 1, 478, 3.6]];
  const ROOM = { x: -388, y: 3.4, z: 407, w: 7.3, h: 6.2, l: 7.3 }, HOLE = { x: -387.5, z: 406.5, r: 1.6 };
  const PILLARS = [[-393.2, 403.8, 0.75], [-382.6, 412.6, 0.85], [-384.4, 401.8, 0.7]];

  const boulders = []; // [x, y, z, radius, length]
  {
    const r = rng(88), throwRocks = (n, x0, x1, z0, z1, small, large) => {
      for (let i = 0; i < n; i++) {
        const x = x0 + r() * (x1 - x0), z = z0 + r() * (z1 - z0), size = small + r() * r() * (large - small);
        if (x > -346 && x < -320 && z > 397 - size && z < 408 + size) continue; // the way into the cave
        if (Math.hypot(x - ARCH.x, z - ARCH.z) < 9 + size) continue;
        boulders.push([x, sand(x, z) + size * 0.2, z, size, 0.8 + r() * 0.5]);
      }
    };
    throwRocks(9, -336, -325, 408, 432, 0.7, 2.4); throwRocks(5, -338, -326, 384, 397, 0.8, 2); throwRocks(9, -376, -350, 416, 448, 1, 3); throwRocks(7, -422, -408, 412, 455, 1, 3);
    throwRocks(16, -147.5, -144.5, 412, 440, 1, 1.9); throwRocks(5, -312, -296, 428, 438, 0.7, 1.7);
    boulders.push([-170, -1.7, 431, 1.5, 1.2], [-167.4, -2, 432.5, 1.1, 1], [-224, 0.15, 419, 0.8, 1.2], [-315.4, 0.2, 412, 1, 1.1], [-157, 0.2, 405, 1.2, 1], [-155.2, 0.1, 406.4, 0.7, 1.2]);
  }
  const PATCH = 8, patches = Array.from({ length: 40 * 16 }, (_, n) => { // the boulders near each square of 8 metres
    const x = (n >> 4) * PATCH - 440, z = (n & 15) * PATCH + 380;
    return boulders.filter(b => { const m = b[3] * b[4] * 1.3 + 2 + PATCH / 2; return Math.abs(b[0] - x) < m && Math.abs(b[2] - z) < m; });
  });
  const near = (x, z) => { const i = Math.floor((x + 444) / PATCH), k = Math.floor((z - 376) / PATCH); return i >= 0 && k >= 0 && k < 16 ? patches[i * 16 + k] : undefined; };

  const LEGS = new Float64Array(WAY.slice(1).flatMap(([bx, by, bz, br], i) => { const [x, y, z, r] = WAY[i], u = [bx - x, by - y, bz - z]; return [x, y, z, r, ...u, br - r, 1 / (u[0] ** 2 + u[1] ** 2 + u[2] ** 2)]; }));
  function hollow(x, y, z) { // distance to the air of the cave
    let d = 99;
    for (let i = 0; i < LEGS.length; i += 9) {
      const px = x - LEGS[i], py = y - LEGS[i + 1], pz = z - LEGS[i + 2], ux = LEGS[i + 4], uy = LEGS[i + 5], uz = LEGS[i + 6], t = clamp((px * ux + py * uy + pz * uz) * LEGS[i + 8]);
      const a = px - ux * t, b = py - uy * t, c = pz - uz * t, g = Math.sqrt(a * a + b * b + c * c) - LEGS[i + 3] - LEGS[i + 7] * t;
      if (g < d + 1.5) d = smin(d, g, 1.5);
    }
    const a = (x - ROOM.x) / ROOM.w, b = (y - ROOM.y) / ROOM.h, c = (z - ROOM.z) / ROOM.l;
    d = smin(d, (Math.sqrt(a * a + b * b + c * c) - 1) * 6.4, 1.2);
    if (y > 5) d = smin(d, size2(x - HOLE.x, z - HOLE.z) - HOLE.r - Math.max(0, y - 19) * 0.22, 0.8);
    if (d > 3) return d;
    d += 0.42 * noise(x / 2.4, y / 2.4, z / 2.4) * (y > 9 ? 0.4 : 1);
    return smax(d, sand(x, z) + 0.35 + 0.1 * noise(x / 2.3, 3.5, z / 2.3) - y, 0.6);
  }
  const ROWS = new Float64Array(RIDGES.flatMap(([ax, az, bx, bz, r, top]) => [ax, az, bx - ax, bz - az, 1 / ((bx - ax) ** 2 + (bz - az) ** 2), r, top]));
  function hill(x, y, z) { // the cliffs without the cave
    let d = 99, layer = 0;
    const slim = 1.08 - Math.max(0, y) * 0.0093;
    for (let i = 0; i < ROWS.length; i += 7) {
      const px = x - ROWS[i], pz = z - ROWS[i + 1], ux = ROWS[i + 2], uz = ROWS[i + 3], t = clamp((px * ux + pz * uz) * ROWS[i + 4]), side = size2(px - ux * t, pz - uz * t) - ROWS[i + 5] * slim;
      if (side > 12) continue;
      layer ||= Math.sin(y * 1.75 + 2.2 * noise(x / 15, y / 9, z / 15)) * 0.36; // ledges
      d = smin(d, smax(side + layer, y - ROWS[i + 6], 3.5), 4);
    }
    if (d > 3.6) return d - 3.2; // the noise changes no more than that
    const u = (x - ARCH.x) * ARCH.along[0] + (z - ARCH.z) * ARCH.along[1], v = (x - ARCH.x) * ARCH.along[1] - (z - ARCH.z) * ARCH.along[0];
    if (Math.abs(v) < 12) d = smax(d, (1 - size2(u / ARCH.w, (y - ARCH.y) / ARCH.h)) * ARCH.w, 1.5);
    if (d < -3.6) d += 3.2; else d += 2.1 * noise(x / 11, y / 13, z / 11) + 0.85 * noise(x / 4.4, y / 5, z / 4.4) + 0.24 * noise(x / 2.4, y / 2.4, z / 2.4);
    return d;
  }
  function cliffs(x, y, z) {
    let d = hill(x, y, z);
    if (d > 3) return d;
    if (x > -402 && x < -322 && z > 392) {
      const air = hollow(x, y, z);
      if (air < 6) {
        d = smax(d, -air, 0.5);
        if (y < 11 && air < 1) for (const p of PILLARS) d = smin(d, size2(x - p[0], z - p[1]) - p[2] * (0.75 + 0.05 * (y - 3.6) * (y - 3.6)) + 0.12 * noise(x, y / 1.5, z), 0.7);
      }
    }
    return d;
  }
  function body(x, y, z) { // all that is drawn as rock surface
    let d = x < -316 ? cliffs(x, y, z) : 99;
    const some = near(x, z);
    if (some) for (let i = 0; i < some.length; i++) {
      const [bx, by, bz, r, long] = some[i], a = (x - bx) / long, b = (y - by) / 0.8, c = z - bz, g = Math.sqrt(a * a + b * b + c * c) - r;
      if (g < d + 1) d = Math.min(d, g < 2 ? g * 0.85 + r * 0.24 * noise(x / r / 1.2 + bx, y / r / 1.2, z / r / 1.2) : g * 0.85 - r * 0.24);
    }
    return d;
  }
  // Stone spikes in the cave [x, y of the tip, z, height, radius at the thick end, 1 hanging or -1 standing]; too thin for the mesh, so drawn as cones
  const down = (x, y, z) => { for (let i = 0; i < 80 && y > -5; i++) { const d = body(x, y, z); if (d < 0.004) break; y -= Math.max(0.003, d * 0.5); } return y; }; // the rock below a point
  const up = (x, y, z) => { for (let i = 0; i < 80 && y < 40; i++) { const d = body(x, y, z); if (d < 0.004) break; y += Math.max(0.003, d * 0.5); } return y; };
  const spikes = [];
  {
    const r = rng(31);
    for (let i = 0; i < 46; i++) {
      const w = WAY[1 + Math.floor(r() * 9)], room = i < 26, a = r() * 6.3, far = Math.sqrt(r()) * (room ? 6 : 1.9), x = (room ? ROOM.x : w[0]) + Math.sin(a) * far, z = (room ? ROOM.z : w[2]) + Math.cos(a) * far;
      const roof = up(x, 3, z), long = room ? 0.7 + r() * r() * 3 : 0.4 + r() * 0.6;
      if (Math.hypot(x - HOLE.x, z - HOLE.z) < 2.6 || roof > 11 || body(x, 3, z) < 0.3) continue;
      spikes.push([x, roof - long, z, long + 0.35, 0.1 + long * 0.11, 1]);
      if (room && far > 4 && r() < 0.6) { const foot = down(x, 3, z), h = 0.35 + r() * 0.8; spikes.push([x, foot + h, z, h + 0.3, 0.12 + h * 0.2, -1]); }
    }
  }
  World.rock = (x, y, z) => {
    if (z < 360 || z > 492 || x < -450 || x > -136 || y > 40) return 99;
    let d = body(x, y, z);
    if (d < 6 && y < 11 && x < -335) for (const [sx, tip, sz, h, r, hangs] of spikes) {
      const out = size2(x - sx, z - sz), t = (y - tip) * hangs;
      if (out < d + r && t < h) d = Math.min(d, t < 0 ? size2(out, t) : (out - r * t / h) * 0.95);
    }
    return d;
  };
  World.rock.body = body;

  // Surface nets: one corner in every cell that the surface passes through, then moved onto the surface. The cells lie on one grid for all chunks, so the edges fit.
  function carve(x0, y0, z0, nx, ny, nz, size, f, paint) {
    const w = nx + 2, h = ny + 2, l = nz + 2, val = new Float32Array(w * h * l).fill(NaN), at = (i, j, k) => (i + 1) + w * ((j + 1) + h * (k + 1));
    const X = i => (x0 + i) * size, Y = j => (y0 + j) * size, Z = k => (z0 + k) * size, B = 3, reach = B * size * 0.87 * 1.2;
    for (let k = -1; k <= nz; k += B) for (let j = -1; j <= ny; j += B) for (let i = -1; i <= nx; i += B) { // whole blocks far from the surface are skipped
      const d = f(X(i + B / 2), Y(j + B / 2), Z(k + B / 2)), close = Math.abs(d) < reach;
      for (let c = k; c <= Math.min(nz, k + B); c++) for (let b = j; b <= Math.min(ny, j + B); b++) for (let a = i; a <= Math.min(nx, i + B); a++) {
        const n = at(a, b, c);
        if (close ? !(Math.abs(val[n]) < 50) : val[n] !== val[n]) val[n] = close ? Math.max(-49, Math.min(49, f(X(a), Y(b), Z(c)))) : Math.sign(d) * 99;
      }
    }
    const spot = new Int32Array(w * h * l).fill(-1), position = [], normal = [], tint = [], index = [], e = 0.04;
    for (let k = -1; k < nz; k++) for (let j = -1; j < ny; j++) for (let i = -1; i < nx; i++) {
      const o = at(i, j, k); let mask = 0;
      for (let c = 0; c < 8; c++) if (val[o + (c & 1) + (c >> 1 & 1) * w + (c >> 2) * w * h] < 0) mask |= 1 << c;
      if (!mask || mask === 255) continue;
      let x = 0, y = 0, z = 0, n = 0;
      for (let c = 0; c < 8; c++) for (let axis = 0; axis < 3; axis++) {
        const q = c | 1 << axis; if (q === c || (mask >> c & 1) === (mask >> q & 1)) continue;
        const a = val[o + (c & 1) + (c >> 1 & 1) * w + (c >> 2) * w * h], b = val[o + (q & 1) + (q >> 1 & 1) * w + (q >> 2) * w * h], t = a / (a - b);
        x += (c & 1) + (axis === 0 ? t : 0); y += (c >> 1 & 1) + (axis === 1 ? t : 0); z += (c >> 2) + (axis === 2 ? t : 0); n++;
      }
      x = X(i + x / n); y = Y(j + y / n); z = Z(k + z / n);
      // onto the surface: first with the slope between the corners of the cell, then with the real one
      const c0 = val[o], c1 = val[o + 1], c2 = val[o + w], c3 = val[o + 1 + w], c4 = val[o + w * h], c5 = val[o + 1 + w * h], c6 = val[o + w + w * h], c7 = val[o + 1 + w + w * h];
      let gx = (c1 + c3 + c5 + c7 - c0 - c2 - c4 - c6) / size / 4, gy = (c2 + c3 + c6 + c7 - c0 - c1 - c4 - c5) / size / 4, gz = (c4 + c5 + c6 + c7 - c0 - c1 - c2 - c3) / size / 4, off = f(x, y, z);
      for (let turn = 0; turn < 3; turn++) {
        const go = Math.max(-0.4 * size, Math.min(0.4 * size, off / Math.max(0.15, gx * gx + gy * gy + gz * gz)));
        x -= gx * go; y -= gy * go; z -= gz * go;
        const a = f(x + e, y - e, z - e), b = f(x - e, y - e, z + e), c = f(x - e, y + e, z - e), d = f(x + e, y + e, z + e), s = 4 * e;
        gx = (a - b - c + d) / s; gy = (-a - b + c + d) / s; gz = (-a + b - c + d) / s; off = (a + b + c + d) / 4;
        if (Math.abs(off) < 0.03) break;
      }
      const g = Math.hypot(gx, gy, gz) || 1;
      spot[o] = position.length / 3;
      position.push(x, y, z); normal.push(gx / g, gy / g, gz / g); tint.push(...paint(x, y, z, gy / g));
    }
    const step = [1, w, w * h];
    for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const o = at(i, j, k), solid = val[o] < 0;
      for (let axis = 0; axis < 3; axis++) {
        if (val[o + step[axis]] < 0 === solid) continue;
        const u = step[(axis + 1) % 3], v = step[(axis + 2) % 3], q = [spot[o - u - v], spot[o - v], spot[o], spot[o - u]];
        if (!solid) q.reverse();
        const far = (a, b) => (position[a * 3] - position[b * 3]) ** 2 + (position[a * 3 + 1] - position[b * 3 + 1]) ** 2 + (position[a * 3 + 2] - position[b * 3 + 2]) ** 2;
        if (far(q[0], q[2]) < far(q[1], q[3])) index.push(q[0], q[1], q[2], q[0], q[2], q[3]); else index.push(q[1], q[2], q[3], q[1], q[3], q[0]);
      }
    }
    return { position: new Float32Array(position), normal: new Float32Array(normal), index: new Uint32Array(index), tint: new Float32Array(tint), layer: T.rock, colour: 0xffffff };
  }
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  const flames = []; // [x, y, z, reach] of the lamps and the fire in the cave
  function paint(x, y, z, up) {
    const layers = noise(x / 30, y / 1.2 + noise(x / 15, y / 9, z / 15), z / 30), green = ease(0.74, 0.9, up) * ease(7, 11, y + 2 * noise(x / 5, 0.5, z / 5));
    let c = mix([0.80, 0.78, 0.76], [1, 0.92, 0.8], clamp(0.5 + layers)).map(v => v * (0.9 + 0.1 * noise(x / 3, y / 3, z / 3)));
    c = mix(c, [0.46, 0.58, 0.24], green * 0.9);
    c = mix([0.36, 0.40, 0.33], c, ease(-1.5, -0.4, y + 0.4 * noise(x / 2, 0, z / 2))); // wet, with weed
    if (x < -402 || x > -322 || z < 392 || hollow(x, y, z) > 1) return c;
    const light = Math.max(ease(-6, -0.5, hill(x, y, z)), 0.7 * (1 - ease(1, 5, size2(x - HOLE.x, z - HOLE.z)))); // no lamp reaches the walls of the cave, so its darkness is in the colour
    let warm = 0; for (const [fx, fy, fz, reach] of flames) warm = Math.max(warm, 1 - Math.sqrt((x - fx) ** 2 + (y - fy) ** 2 + (z - fz) ** 2) / reach);
    return mix(c, [1, 0.9, 0.72], ease(0.7, 0.95, up) * ease(1.2, 0.6, y) * ease(-0.6, 0, y)).map((v, i) => Math.min(1, v * (0.66 + 0.34 * light) + warm ** 0.7 * [0.55, 0.42, 0.26][i]));
  }

  const SIDE = 24, fine = [];
  for (let x = -438; x < -138; x += SIDE) for (let z = 366; z < 486; z += SIDE) for (const [lo, hi] of x < -318 ? [[z + SIDE <= COAST ? -1 : -5, 12], [12, 35]] : [[z + SIDE <= COAST ? -1 : -4, 4]]) {
    const cliff = x < -318, size = cliff ? 1 : 0.5; // shortcut: 1 m cells in the cave too; 0.5 m there needs a strip that joins both sizes
    const rocks = boulders.some(([bx, by, bz, r, long]) => { const m = r * 1.3 * Math.max(1, long); return bx + m > x && bx - m < x + SIDE && bz + m > z && bz - m < z + SIDE && by + m > lo && by - m < hi; });
    let some = rocks;
    if (cliff) for (let i = 0; i <= 8 && !some; i++) for (let j = 0; j <= 5 && !some; j++) for (let k = 0; k <= 8 && !some; k++) some = Math.abs(body(x + i * 3, lo + (hi - lo) * j / 5, z + k * 3)) < 2;
    if (!some) continue;
    const c = chunk(x + 12, (lo + hi) / 2, z + 12, Math.hypot(17, (hi - lo) / 2), cliff ? 250 : 170, () => Object.assign(sheet(), { meshes: [carve(x / size, lo / size, z / size, SIDE / size, (hi - lo) / size, SIDE / size, size, body, paint)].filter(m => m.index.length) }));
    if (cliff) fine.push(c);
  }
  // From far away: the same rock in cells of 4 m, a little thinner so it stays inside the fine one
  Object.assign(chunk(-383, 12, 426, 80, Infinity, () => Object.assign(sheet(), { meshes: [carve(-112, -1, 91, 33, 10, 31, 4, (x, y, z) => hill(x, y, z) + 0.9, paint)] })), { far: true, of: fine });

  // The sand is one surface. It is so light that it is always there
  chunk(-300, 0, 422, 200, Infinity, () => {
    const xs = [], zs = [], position = [], normal = [], tint = [], index = [];
    for (let x = WEST; x < EAST; x += x < -440 ? 8 : x < -340 ? 4 : 2) xs.push(x);
    xs.push(EAST); for (let z = BACK; z <= DEEP; z += 2) zs.push(z);
    for (const z of zs) for (const x of xs) {
      const y = z === BACK ? -0.08 : sand(x, z), gx = (sand(x + 0.5, z) - sand(x - 0.5, z)), gz = sand(x, z + 0.5) - sand(x, z - 0.5), l = Math.hypot(gx, 1, gz), wet = 0.55 + 0.45 * ease(-1.7, -0.9, y + 0.25 * noise(x / 7, 0, z / 3)), v = wet * (0.94 + 0.06 * noise(x / 4, 2, z / 4));
      position.push(x, y, z); normal.push(-gx / l, 1 / l, -gz / l); tint.push(v, v * 0.95, v * 0.85);
    }
    const w = xs.length;
    for (let k = 0; k + 1 < zs.length; k++) for (let i = 0; i + 1 < w; i++) { const a = k * w + i; index.push(a, a + w, a + 1, a + 1, a + w, a + w + 1); }
    return Object.assign(sheet(), { meshes: [{ position: new Float32Array(position), normal: new Float32Array(normal), index: new Uint32Array(index), tint: new Float32Array(tint), layer: T.sand, colour: 0xffffff }] });
  });

  // ---- Things on the beach ----
  const BLUE = 0x2f6fb0, SKY = 0x58b4c8, YELLOW = 0xf2c93a, WHITE = 0xf4f1e8, GREEN = 0x3f9a5a, PLANK = 0xb89468, OLD = 0x8a6f50, DARK = 0x2c3236, STEEL = 0xc8ccd0; // nothing red or orange: that means target
  const CHEER = [BLUE, YELLOW, WHITE, GREEN, SKY], ground = World.floor, r = rng(1207), one = list => list[Math.floor(r() * list.length)];
  const spots = World.beachSpots = { crates: [], cameras: [], ducks: [], people: [], walk: [] }, person = (x, y, z, does, heading) => spots.people.push([x, y, z, does, heading]);
  const strips = new Map(), put = (x, make) => { const k = Math.floor(x / 36); if (!strips.has(k)) strips.set(k, []); strips.get(k).push(make); };
  const taken = [[-248, -233, 398, 420], [-289, -281, 398, 422], [-196.5, -175.5, 403, 415]], free = (x, z, m) => taken.every(([a, b, c, d]) => x < a - m || x > b + m || z < c - m || z > d + m) && body(x, 1, z) > m;
  // Pieces of a thing that stands at x, y, z and looks to yaw (0 is south, to the sea): u to its left, h up, v forward
  function frame(s, x, y, z, yaw = 0) {
    const c = Math.cos(yaw), n = Math.sin(yaw), at = (u, v) => [x + u * c + v * n, z + v * c - u * n];
    const o = {
      add(shape, tex, colour, u, h, v, sx, sy, sz, rx = 0, ry = 0, rz = 0) { const [a, b] = at(u, v); s.add(shape, tex, colour, a, y + h, b, sx, sy, sz, rx, yaw + ry, rz); },
      solid(u, h, v, sx, sy, sz) { const [a, b] = at(u, v); s.solid(a, y + h, b, sx, sy, sz, yaw); },
      block(tex, colour, ...rest) { o.add('box', tex, colour, ...rest); o.solid(...rest); },
      pole(tex, colour, u, h, v, d, high) { o.add('cyl', tex, colour, u, h, v, d, high, d); o.solid(u, h, v, d * 0.8, high, d * 0.8); },
      beam(tex, colour, [u, h, v], [u1, h1, v1], thick, wide = thick) { const flat = Math.hypot(u1 - u, v1 - v); o.add('box', tex, colour, (u + u1) / 2, (h + h1 - thick) / 2, (v + v1) / 2, wide, thick, Math.hypot(flat, h1 - h), -Math.atan2(h1 - h, flat), Math.atan2(u1 - u, v1 - v)); },
      // A straight wall along u or v; holes are [from, to, bottom, top] measured along the wall
      wall(tex, colour, [u, v], [u1, v1], h, high, holes = [], thick = 0.1) {
        const long = Math.hypot(u1 - u, v1 - v), du = (u1 - u) / long, dv = (v1 - v) / long;
        const part = (a, b, lo, hi) => { if (b - a > 0.02 && hi - lo > 0.02) o.block(tex, colour, u + du * (a + b) / 2, h + lo, v + dv * (a + b) / 2, du * (b - a) + dv * thick, hi - lo, dv * (b - a) + du * thick); };
        let from = 0;
        for (const [a, b, lo, hi] of holes) { part(from, a, 0, high); part(a, b, 0, lo); part(a, b, hi, high); from = b; }
        part(from, long, 0, high);
      },
    };
    return o;
  }

  function towel(x, z, yaw, colour) {
    const y = ground(x, z), gx = ground(x + 0.5, z) - ground(x - 0.5, z), gz = ground(x, z + 0.5) - ground(x, z - 0.5), c = Math.cos(yaw), n = Math.sin(yaw), tilt = [-Math.atan(gx * n + gz * c), yaw, Math.atan(gx * c - gz * n)];
    put(x, s => { s.add('box', T.fabric, colour, x, y - 0.01, z, 0.9, 0.055, 1.85, ...tilt); s.add('box', T.fabric, colour === WHITE ? BLUE : WHITE, x, y - 0.01, z, 0.3, 0.061, 1.85, ...tilt); });
    return y + 0.05;
  }
  function lounger(x, z, yaw, colour, flat) {
    const y = ground(x, z);
    put(x, s => {
      const f = frame(s, x, y, z, yaw);
      f.add('legs', T.metal, STEEL, 0, 0, 0, 0.62, 0.32, 1.7); f.solid(0, 0, 0, 0.66, 0.4, 1.9);
      if (flat) { f.add('box', T.plain, WHITE, 0, 0.3, 0, 0.68, 0.05, 1.92); f.add('box', T.fabric, colour, 0, 0.35, 0, 0.6, 0.06, 1.86); return; }
      f.add('box', T.plain, WHITE, 0, 0.3, 0.3, 0.68, 0.05, 1.32); f.add('box', T.fabric, colour, 0, 0.35, 0.3, 0.6, 0.06, 1.28);
      f.beam(T.plain, WHITE, [0, 0.32, -0.34], [0, 0.78, -0.86], 0.05, 0.68); f.beam(T.fabric, colour, [0, 0.38, -0.31], [0, 0.84, -0.83], 0.06, 0.6);
    });
    return y + 0.41;
  }
  function parasol(x, z, colour) {
    const y = ground(x, z);
    put(x, s => {
      s.pole(T.metal, WHITE, x, y - 0.3, z, 0.055, 2.75); s.solid(x, y + 2, z, 1.9, 0.3, 1.9);
      s.add('cone', T.fabric, colour, x, y + 1.95, z, 2.8, 0.55, 2.8); s.add('cone', T.fabric, colour === WHITE ? GREEN : WHITE, x, y + 2.237, z, 1.4, 0.275, 1.4);
    });
  }

  // The kiosk: a serving hatch and a door on the side of the sea, a door at the back
  {
    const X = -212, Z = 404.5, UP = 0.42; taken.push([-219.5, -204, 398, 415], [-214.5, -208.7, 409, 425]);
    put(X, s => {
      const f = frame(s, X, 0, Z);
      f.block(T.wood, PLANK, 0, -0.3, 0, 7.2, 0.3 + UP, 5.2);
      f.wall(T.wood, SKY, [-3.5, 2.5], [3.5, 2.5], UP, 2.7, [[1.1, 5.2, 1, 2.15], [5.55, 6.75, 0, 2.2]]); f.wall(T.wood, SKY, [-3.5, -2.5], [3.5, -2.5], UP, 2.7, [[0.5, 1.7, 0, 2.2]]);
      f.wall(T.wood, SKY, [-3.5, -2.5], [-3.5, 2.5], UP, 2.7); f.wall(T.wood, SKY, [3.5, -2.5], [3.5, 2.5], UP, 2.7, [[1.2, 3.2, 1, 2]]);
      for (const u of [-3.5, 3.5]) for (const v of [-2.5, 2.5]) f.add('box', T.wood, WHITE, u, UP, v, 0.18, 2.7, 0.18);
      f.block(T.wood, WHITE, 0, 3.12, 0.2, 7.9, 0.14, 6); f.add('box', T.wood, BLUE, 0, 3.02, 3.2, 7.9, 0.34, 0.06);
      for (let i = 0; i < 6; i++) f.beam(T.fabric, i % 2 ? WHITE : BLUE, [-2.1 + i * 0.7, 2.98, 2.55], [-2.1 + i * 0.7, 2.6, 3.8], 0.04, 0.7);
      f.solid(-0.35, 2.6, 3.2, 4.2, 0.35, 1.2);
      f.block(T.wood, PLANK, 2.65, -0.2, 2.9, 1.4, 0.42, 0.6); f.block(T.wood, PLANK, -2.4, -0.2, -2.75, 1.3, 0.42, 0.4);
      f.block(T.wood, WHITE, -0.35, 1.42, 2.72, 4.1, 0.05, 0.42);
      f.add('cone', T.paint, 0xd8a860, 2.4, 3.2, 1.6, 0.62, 1.1, 0.62, Math.PI); f.add('ball', T.plain, WHITE, 2.4, 4.1, 1.6, 0.8, 0.66, 0.8); f.add('ball', T.plain, 0x8fd0b0, 2.4, 4.55, 1.6, 0.64, 0.56, 0.64); f.solid(2.4, 3.26, 1.6, 0.6, 1.8, 0.6);
      f.block(T.paint, WHITE, -3.95, 0.05, 1.6, 0.7, 0.95, 1.3); s.pane(T.plain, 0xbfe0ea, X - 3.95, 1.0, Z + 1.6, 0.66, 0.04, 1.2); // ice cream freezer
      f.add('box', T.plain, 0x26352c, 1.9, UP + 1.15, 2.58, 0.5, 0.8, 0.04); f.add('box', T.wood, PLANK, 1.9, UP + 1.95, 2.59, 0.56, 0.05, 0.06);
    });
    chunk(X, 2, Z, 5, 60, () => {
      const s = sheet(), f = frame(s, X, UP, Z);
      f.block(T.wood, PLANK, -0.35, 0, 2.05, 4.1, 0.92, 0.6); f.add('box', T.stone, WHITE, -0.35, 0.92, 2.05, 4.2, 0.05, 0.7);
      f.block(T.paint, WHITE, 0.95, 0, -2.1, 3.8, 0.86, 0.64); f.add('box', T.metal, STEEL, 0.95, 0.86, -2.1, 3.9, 0.04, 0.68);
      for (const h of [1.3, 1.72, 2.14]) { f.add('box', T.wood, PLANK, 0.95, h, -2.28, 3.7, 0.04, 0.3); for (let i = 0; i < 8; i++) f.add('cyl', T.metal, [0x2f7a4a, 0xd8c060, 0x5a90b8, 0xe8e4da, 0x7a4a2a][(i + Math.round(h * 5)) % 5], -0.6 + i * 0.44, h + 0.04, -2.28, 0.08, 0.27, 0.08); }
      f.solid(0.95, 1.3, -2.3, 3.7, 1.15, 0.3);
      f.block(T.paint, 0xdfe6e8, -3.05, 0, 0.7, 0.7, 1.95, 1.1); f.add('box', T.glow, 0xdff0ff, -2.69, 0.15, 0.7, 0.02, 1.6, 0.95); for (const h of [0.3, 0.8, 1.3]) for (let i = 0; i < 4; i++) f.add('cyl', T.metal, [BLUE, GREEN, YELLOW][Math.round(h * 2 + i) % 3], -2.64, h, 0.37 + i * 0.22, 0.09, 0.2, 0.09);
      f.block(T.metal, 0x9aa0a4, 0.2, 0.9, -2.0, 0.6, 0.45, 0.45); f.add('box', T.plain, DARK, 0.2, 1.0, -1.77, 0.5, 0.12, 0.03); f.add('box', T.metal, 0x70777c, 1.9, 0.88, -2.05, 0.5, 0.03, 0.4); f.beam(T.metal, STEEL, [1.9, 0.9, -2.24], [1.9, 1.15, -2.2], 0.03);
      f.add('box', T.plain, DARK, 1.2, 0.97, 2.05, 0.34, 0.24, 0.3); f.add('box', T.fabric, WHITE, -1.6, 0.97, 2.1, 0.3, 0.12, 0.2); for (let i = 0; i < 4; i++) f.add('cyl', T.metal, 0xe8f2f4, -0.7 + i * 0.14, 0.97, 2.0, 0.07, 0.13, 0.07);
      for (const u of [-1.8, 1.4]) f.add('soft', T.glow, 0xfff0d0, u, 2.6, 0, 0.5, 0.07, 0.5);
      for (const [h, v] of [[0, -1], [0.36, -1], [0, -0.45]]) f.block(T.wood, BLUE, -3.15, h, v, 0.5, 0.34, 0.45); // drink crates
      return s;
    }, true);
    World.insides.push({ x: X, z: Z, w: 3.4, l: 2.4, lo: 0.3, hi: 3.1 });
    person(X - 0.4, UP, Z + 1.3, 'stand', 0);
    for (const u of [-2, -1, 0, 1]) {
      const y = ground(X + u, Z + 3.4);
      put(X, s => { s.add('cyl', T.wood, PLANK, X + u, y + 0.72, Z + 3.4, 0.36, 0.06, 0.36); s.add('cyl', T.metal, STEEL, X + u, y, Z + 3.4, 0.06, 0.72, 0.06); s.add('cyl', T.metal, STEEL, X + u, y, Z + 3.4, 0.4, 0.03, 0.4); s.solid(X + u, y, Z + 3.4, 0.3, 0.78, 0.3); });
      if (u !== 0) person(X + u, y + 0.78, Z + 3.4, 'sit', Math.PI);
    }
    for (const [x, z, colour] of [[-216.6, 412, YELLOW], [-206.6, 412.4, GREEN]]) {
      const y = ground(x, z); parasol(x, z, colour);
      put(X, s => { s.add('cyl', T.wood, WHITE, x, y + 0.7, z, 1, 0.05, 1); s.solid(x, y + 0.65, z, 0.8, 0.1, 0.8); });
      for (let i = 0; i < 3; i++) {
        const a = 0.5 + i * 2.1, sx = x + Math.sin(a), sz = z + Math.cos(a), sy = ground(sx, sz);
        put(X, s => { const f = frame(s, sx, sy, sz, a + Math.PI); f.add('legs', T.metal, WHITE, 0, 0, 0, 0.42, 0.44, 0.42); f.add('box', T.fabric, colour, 0, 0.44, 0, 0.46, 0.05, 0.46); f.add('box', T.fabric, colour, 0, 0.6, -0.22, 0.46, 0.34, 0.04, -0.15); f.solid(0, 0, 0, 0.44, 0.48, 0.44); });
        if (i < 2) person(sx, sy + 0.49, sz, 'sit', a + Math.PI);
      }
    }
    person(X + 1.9, ground(X + 1.9, Z + 5), Z + 5, 'stand', Math.PI); person(X - 3.9, ground(X - 3.9, Z + 3.2), Z + 3.2, 'stand', Math.PI);
    spots.crates.push([X + 2.7, UP, Z - 0.4]); spots.cameras.push([X - 2.6, 3.26, Z + 2.95, 0], [X - 3.55, 2.62, Z + 0.05, -Math.PI / 2, 1]);
  }

  // The lifeguard: a deck on posts with a cabin, a ramp to the east and a ladder in front
  {
    const X = -262, Z = 412.5, Y = ground(X, Z), D = 2.4; taken.push([-267, -251, 406, 421]);
    put(X, s => {
      const f = frame(s, X, Y, Z);
      for (const u of [-1.65, 1.65]) for (const v of [-2.1, 0, 2.1]) f.pole(T.wood, OLD, u, -0.6, v, 0.2, D + 0.6 - 0.12);
      for (const u of [-1.65, 1.65]) { f.beam(T.wood, OLD, [u, 0.2, -2.1], [u, D - 0.25, 0], 0.07); f.beam(T.wood, OLD, [u, D - 0.25, 0], [u, 0.2, 2.1], 0.07); }
      for (let i = 0; i < 10; i++) f.add('box', T.wood, PLANK, 0, D - 0.12, -2.07 + i * 0.46, 3.7, 0.12, 0.44); f.solid(0, D - 0.12, 0, 3.7, 0.12, 4.6);
      f.wall(T.wood, WHITE, [-1.5, -2.1], [1.5, -2.1], D, 2.2); f.wall(T.wood, WHITE, [-1.5, 0.2], [1.5, 0.2], D, 2.2, [[0.9, 2.1, 0, 2]]);
      for (const u of [-1.5, 1.5]) f.wall(T.wood, WHITE, [u, -2.1], [u, 0.2], D, 2.2, [[0.6, 1.8, 0.95, 1.8]]);
      f.add('box', T.wood, YELLOW, 0, D + 0.3, -2.16, 3.1, 0.3, 0.03); for (const u of [-1.56, 1.56]) f.add('box', T.wood, YELLOW, u, D + 0.3, -0.95, 0.03, 0.3, 2.4);
      f.add('prism', T.roof, 0x4a7f9a, 0, D + 2.2, -0.9, 3.5, 0.6, 3); f.solid(0, D + 2.2, -0.9, 3.4, 0.2, 2.9); f.solid(0, D + 2.4, -0.9, 1, 0.38, 2.9);
      f.pole(T.metal, WHITE, 1.5, D + 2.2, 0.4, 0.05, 2); f.add('box', T.fabric, YELLOW, 1.05, D + 3.65, 0.4, 0.85, 0.5, 0.02);
      for (const [u, v] of [[-1.75, 0.5], [-1.75, 2.2], [-0.6, 2.2], [0.6, 2.2], [1.75, 2.2]]) f.add('box', T.wood, WHITE, u, D, v, 0.08, 0.95, 0.08);
      for (const h of [0.5, 0.92]) { f.add('box', T.wood, WHITE, -1.75, D + h, 1.35, 0.05, 0.07, 1.7); f.add('box', T.wood, WHITE, 0.58, D + h, 2.2, 2.4, 0.07, 0.05); }
      f.solid(-1.75, D, 1.35, 0.06, 1, 1.7); f.solid(0.58, D, 2.2, 2.4, 1, 0.06);
      for (const u of [-1.5, -0.9]) f.beam(T.wood, OLD, [u, -0.3, 3.2], [u, D + 0.3, 2.25], 0.08); for (let i = 0; i < 6; i++) f.add('box', T.wood, OLD, -1.2, 0.25 + i * 0.4, 3.0 - i * 0.141, 0.6, 0.05, 0.08);
      f.beam(T.wood, PLANK, [1.85, D - 0.05, 1.3], [8.6, -0.1, 1.3], 0.1, 1.3); for (let i = 0; i < 12; i++) f.solid(2.15 + i * 0.56, D - 0.34 - i * 0.205, 1.3, 0.56, 0.24, 1.3);
      for (const v of [0.68, 1.92]) { f.beam(T.wood, WHITE, [1.85, D + 0.9, v], [8.2, 0.95, v], 0.07, 0.05); for (let i = 0; i < 4; i++) f.add('box', T.wood, WHITE, 2 + i * 2, D - 0.15 - i * 0.74, v, 0.07, 1.05, 0.07); }
      f.add('legs', T.wood, WHITE, 0.3, D, 1.3, 0.6, 0.6, 0.6); f.add('box', T.wood, WHITE, 0.3, D + 0.6, 1.3, 0.66, 0.05, 0.62); f.add('box', T.wood, WHITE, 0.3, D + 0.75, 1.0, 0.66, 0.6, 0.05, -0.12); f.solid(0.3, D, 1.3, 0.62, 0.64, 0.6);
      f.add('cyl', T.plain, WHITE, -1.1, D + 0.95, 0.29, 0.62, 0.09, 0.62, Math.PI / 2); f.add('cyl', T.plain, BLUE, -1.1, D + 0.95, 0.31, 0.3, 0.09, 0.3, Math.PI / 2); // ring buoy
      f.add('ball', T.paint, YELLOW, 2.0, 0, -1.2, 0.55, 2.5, 0.12, 0, 0, 0.12);
      f.add('box', T.wood, PLANK, 0, D + 0.45, -1.8, 2.6, 0.06, 0.45); f.solid(0, D, -1.8, 2.6, 0.5, 0.45); f.add('box', T.paint, WHITE, -0.9, D + 1.3, -2.0, 0.45, 0.35, 0.14); f.add('box', T.paint, GREEN, -0.9, D + 1.44, -1.92, 0.24, 0.07, 0.02); f.add('box', T.paint, GREEN, -0.9, D + 1.36, -1.92, 0.07, 0.24, 0.02);
      f.add('soft', T.glow, 0xfff0d0, 0, D + 2.12, -0.95, 0.5, 0.07, 0.5); f.add('cyl', T.metal, DARK, 0.8, D + 0.51, -1.8, 0.1, 0.2, 0.1); f.add('box', T.fabric, BLUE, 0.2, D + 0.51, -1.8, 0.5, 0.1, 0.35);
    });
    World.insides.push({ x: X, z: Z - 0.95, w: 1.45, l: 1.1, lo: Y + D - 0.1, hi: Y + D + 2.15 });
    person(X + 0.3, Y + D + 0.65, Z + 1.3, 'sit', 0); spots.cameras.push([X, Y + D + 2.79, Z + 0.25, 0]); spots.crates.push([X + 0.1, Y + D, Z - 1.1]);
  }

  // Cabins to change in; two of them are open
  taken.push([-311, -299.5, 401, 409]);
  for (let i = 0; i < 6; i++) {
    const x = -309.2 + i * 1.6, z = 404.5, y = ground(x, z), open = i === 1 || i === 4;
    put(x, s => {
      const f = frame(s, x, y, z), colour = CHEER[i % 5], door = i % 5 === 2 ? BLUE : WHITE;
      f.block(T.wood, PLANK, 0, -0.3, 0, 1.4, 0.42, 1.4); f.wall(T.wood, colour, [-0.68, -0.68], [0.68, -0.68], 0.12, 2.1, [], 0.06);
      for (const u of [-0.68, 0.68]) f.wall(T.wood, colour, [u, -0.68], [u, 0.68], 0.12, 2.1, [], 0.06);
      f.wall(T.wood, colour, [-0.68, 0.68], [0.68, 0.68], 0.12, 2.1, [[0.2, 1.16, 0, 1.95]], 0.06);
      if (open) { f.block(T.wood, door, -0.5, 0.15, 1.17, 0.05, 1.9, 0.92); f.block(T.wood, PLANK, 0, 0.5, -0.5, 1.28, 0.05, 0.3); } else { f.block(T.wood, door, 0, 0.13, 0.69, 0.96, 1.93, 0.05); f.add('ball', T.metal, DARK, 0.36, 1.1, 0.74, 0.07, 0.07, 0.07); }
      f.add('prism', T.roof, WHITE, 0, 2.22, 0.05, 1.58, 0.5, 1.7); f.solid(0, 2.22, 0, 1.4, 0.25, 1.6);
    });
  }

  // Volleyball
  {
    const X = -186, Z = 409;
    put(X, s => {
      const line = (x, z, x1, z1) => { const n = Math.ceil(Math.hypot(x1 - x, z1 - z) / 2); for (let i = 0; i < n; i++) { const p = [0, 1].map(k => { const a = x + (x1 - x) * (i + k) / n, b = z + (z1 - z) * (i + k) / n; return [a, ground(a, b) + 0.012, b]; }); frame(s, 0, 0, 0).beam(T.fabric, BLUE, ...p, 0.05, 0.06); } };
      line(X - 8, Z - 4, X + 8, Z - 4); line(X + 8, Z - 4, X + 8, Z + 4); line(X + 8, Z + 4, X - 8, Z + 4); line(X - 8, Z + 4, X - 8, Z - 4);
      const f = frame(s, X, 0.2, Z);
      for (const v of [-4.6, 4.6]) { f.pole(T.metal, BLUE, 0, -0.4, v, 0.11, 2.95); f.beam(T.fabric, WHITE, [0, 2.4, v], [0, -0.1, v * 1.35], 0.02); }
      for (const h of [1.45, 2.38]) f.add('box', T.fabric, h > 2 ? YELLOW : WHITE, 0, h, 0, 0.03, 0.06, 9.2); for (let i = 1; i < 6; i++) f.add('box', T.fabric, 0xd8d8d0, 0, 1.45 + i * 0.16, 0, 0.012, 0.012, 9.1); for (let i = 0; i <= 40; i++) f.add('box', T.fabric, 0xd8d8d0, 0, 1.48, -4.5 + i * 0.225, 0.012, 0.92, 0.012);
      f.solid(0, 1.45, 0, 0.04, 1, 9.1); f.add('ball', T.plain, YELLOW, 2.1, 3.1, -0.6, 0.22, 0.22, 0.22);
    });
    for (const [u, v] of [[-2.2, 0.8], [-5, -2], [-5.6, 2.2], [2.6, -0.8], [5.2, 2], [5.8, -2.2]]) person(X + u, ground(X + u, Z + v), Z + v, 'play', u < 0 ? Math.PI / 2 : -Math.PI / 2);
  }

  // The jetty: level, a slope down, and a low part to step into the boats
  const JETTY = -285, deck = z => 0.3 - clamp((z - 424) / 8);
  function boat(s, x, y, z, yaw, colour, oars = true) {
    const f = frame(s, x, y, z, yaw);
    f.add('box', T.wood, PLANK, 0, 0, -0.5, 1.16, 0.05, 2.5); f.add('box', T.wood, PLANK, 0, 0, 1.0, 0.75, 0.05, 0.6); f.add('box', T.wood, PLANK, 0, 0, 1.42, 0.3, 0.05, 0.4);
    for (const q of [-1, 1]) { f.beam(T.wood, colour, [q * 0.6, 0.14, -1.72], [q * 0.6, 0.14, 0.75], 0.72, 0.05); f.beam(T.wood, colour, [q * 0.6, 0.14, 0.73], [0, 0.2, 1.86], 0.74, 0.05); f.beam(T.wood, WHITE, [q * 0.61, 0.51, -1.74], [q * 0.61, 0.51, 0.75], 0.04, 0.09); f.beam(T.wood, WHITE, [q * 0.61, 0.51, 0.73], [0, 0.58, 1.9], 0.04, 0.09); }
    f.add('box', T.wood, colour, 0, -0.22, -1.72, 1.22, 0.74, 0.05); for (const v of [-1.25, -0.35, 0.55]) f.add('box', T.wood, PLANK, 0, 0.27, v, 1.16, 0.04, 0.26);
    if (oars) for (const q of [-1, 1]) { f.beam(T.wood, 0xd8c49a, [q * 0.3, 0.34, -1.4], [q * 0.2, 0.36, 1.0], 0.045); f.beam(T.wood, 0xd8c49a, [q * 0.2, 0.36, 0.95], [q * 0.18, 0.37, 1.4], 0.03, 0.14); }
    f.solid(0, -0.2, -0.45, 1.24, 0.6, 2.6); f.solid(0, -0.2, 1.1, 0.7, 0.6, 0.8);
  }
  put(JETTY, s => {
    const f = frame(s, JETTY, 0, 0);
    for (let z = 415.75; z < 456; z += 0.5) f.add('box', T.wood, z % 1 ? PLANK : 0xa9855a, 0, deck(z) - 0.06, z, z > 452 ? 7.6 : 2.2, 0.06, 0.45, z > 424 && z < 432 ? Math.atan(1 / 8) : 0);
    for (const u of [-0.8, 0.8]) for (const [a, b] of [[415.5, 424], [424, 432], [432, 456]]) f.beam(T.wood, OLD, [u, deck(a) - 0.16, a], [u, deck(b) - 0.16, b], 0.18, 0.12);
    f.solid(0, 0.18, 419.75, 2.2, 0.12, 8.5); for (let z = 424.5; z < 432; z++) f.solid(0, deck(z) - 0.12, z, 2.2, 0.12, 1); f.solid(0, -0.82, 442.2, 2.2, 0.12, 20.4); f.solid(0, -0.82, 454, 7.6, 0.12, 3.9);
    for (let z = 420; z < 452; z += 4) for (const u of [-1.12, 1.12]) f.pole(T.wood, OLD, u, -3.4, z, 0.2, deck(z) + (z % 8 ? 3.45 : 4.3));
    for (const u of [-3.7, 0, 3.7]) f.pole(T.wood, OLD, u, -3.4, 456, 0.22, 3.6); for (const u of [-3.7, 3.7]) f.pole(T.wood, OLD, u, -3.4, 452, 0.22, 3.6);
    for (const u of [1.6, 2.1]) f.add('box', T.metal, STEEL, u, -2.4, 456.1, 0.05, 2.5, 0.05); for (let i = 0; i < 6; i++) f.add('box', T.metal, STEEL, 1.85, -2.3 + i * 0.32, 456.1, 0.5, 0.04, 0.05);
    for (const [u, z, yaw, colour] of [[-2.05, 437.6, 0, BLUE], [2.05, 438.4, Math.PI, GREEN], [-2.05, 446.2, Math.PI, WHITE], [2.05, 445.6, 0, YELLOW]]) { boat(s, JETTY + u, SEA + 0.05, z, yaw, colour); f.beam(T.fabric, 0xd8d0b8, [Math.sign(u) * 1.15, -0.6, 440], [u, SEA + 0.6, z + Math.cos(yaw) * 1.8], 0.03); }
  });
  person(JETTY - 2.6, -0.7, 455.7, 'sit', 0); person(JETTY - 1.7, -0.7, 455.7, 'sit', 0); person(JETTY + 2.6, -0.7, 453.6, 'stand', 0.6); person(JETTY - 0.3, -0.7, 443, 'stand', 0); person(JETTY + 0.95, 0.3, 422, 'sit', Math.PI / 2);
  for (let x = -328; x < -150; x += 10) if (Math.abs(x - JETTY) > 6) put(x, s => { s.add('soft', T.paint, x % 20 ? YELLOW : WHITE, x, SEA - 0.2, 449, 0.5, 0.5, 0.5); s.solid(x, SEA - 0.2, 449, 0.4, 0.45, 0.4); s.add('cyl', T.metal, DARK, x, SEA + 0.28, 449, 0.08, 0.1, 0.08); });

  // On the sand: a boat, kayaks, boards, wind screens, a castle
  taken.push([-300.5, -290.5, 411, 421], [-226, -219, 402, 408], [-236, -229.5, 414, 421]);
  put(-296, s => {
    boat(s, -298.6, ground(-298.6, 417) + 0.2, 417, 0.25, SKY, false);
    [YELLOW, BLUE, GREEN].forEach((colour, i) => { const x = -295.4 + i * 1.15, y = ground(x, 416.5), f = frame(s, x, y, 416.5, 0.1); f.add('ball', T.paint, colour, 0, 0, 0, 0.72, 0.38, 3.5); f.add('ball', T.fabric, DARK, 0, 0.3, -0.1, 0.42, 0.1, 0.8); f.beam(T.metal, STEEL, [-0.1, 0.4, -1], [0.12, 0.42, 1.1], 0.03); f.solid(0, 0, 0, 0.62, 0.36, 3); });
  });
  put(-222, s => {
    const f = frame(s, -222.4, ground(-222.4, 405), 405);
    for (const u of [-1.9, 1.9]) f.pole(T.wood, OLD, u, -0.4, 0, 0.12, 1.9); f.add('box', T.wood, OLD, 0, 1.3, 0, 3.9, 0.1, 0.1); f.add('box', T.wood, OLD, 0, 0.35, 0, 3.9, 0.1, 0.1); f.solid(0, 0, 0.1, 3.9, 1.9, 0.4);
    CHEER.forEach((colour, i) => { f.add('ball', T.paint, colour, -1.5 + i * 0.75, 0.02, 0.24, 0.56, 2.2, 0.09, -0.14); f.add('box', T.paint, colour === WHITE ? BLUE : WHITE, -1.5 + i * 0.75, 0.3, 0.285, 0.05, 1.6, 0.012, -0.14); });
  });
  person(-220.4, ground(-220.4, 407.4), 407.4, 'stand', Math.PI);
  {
    const x = -233, z = 417.2, y = ground(x, z);
    put(x, s => {
      const f = frame(s, x, y - 0.03, z), tower = (u, v, d, h) => { f.add('cyl', T.sand, 0xe8d8b0, u, 0, v, d, h, d); f.add('cone', T.sand, 0xd8c498, u, h, v, d * 1.1, d * 0.9, d * 1.1); };
      f.add('cyl', T.sand, 0xe0d0a8, 0, 0, 0, 2, 0.14, 2); for (const u of [-0.55, 0.55]) for (const v of [-0.55, 0.55]) tower(u, v, 0.3, 0.55); tower(0, 0, 0.5, 0.75);
      for (const q of [-0.55, 0.55]) { f.add('box', T.sand, 0xe0d0a8, q, 0.1, 0, 0.14, 0.28, 1); f.add('box', T.sand, 0xe0d0a8, 0, 0.1, q, 1, 0.28, 0.14); }
      f.solid(0, 0, 0, 1.4, 0.5, 1.4); f.add('box', T.wood, PLANK, 0, 1.1, 0, 0.02, 0.4, 0.02); f.add('box', T.fabric, BLUE, 0.1, 1.36, 0, 0.18, 0.12, 0.01);
      f.add('cyl', T.paint, YELLOW, 1.35, 0.02, 0.5, 0.26, 0.26, 0.26); f.add('box', T.paint, BLUE, 1.5, 0.03, -0.3, 0.16, 0.03, 0.22); f.beam(T.wood, PLANK, [1.5, 0.06, -0.2], [1.55, 0.09, 0.2], 0.03);
    });
    person(x - 1.3, ground(x - 1.3, z), z, 'sit', Math.PI / 2); person(x + 0.4, ground(x + 0.4, z - 1.5), z - 1.5, 'sit', 0); person(x + 2.3, ground(x + 2.3, z - 0.6), z - 0.6, 'stand', -Math.PI / 2);
  }
  for (const [x, z, yaw] of [[-318, 411.5, 0.2], [-272.6, 409.5, -0.2], [-199.8, 417.4, 0.1], [-169.5, 409, -0.15], [-227.4, 411.4, 0]]) {
    taken.push([x - 2.4, x + 2.4, z - 1.2, z + 2.6]);
    put(x, s => {
      const f = frame(s, x, 0, z, yaw), post = i => { const u = -2 + i, v = i % 2 ? -0.35 : 0, [a, b] = [x + u * Math.cos(yaw) + v * Math.sin(yaw), z + v * Math.cos(yaw) - u * Math.sin(yaw)]; return [u, ground(a, b), v]; };
      for (let i = 0; i < 5; i++) { const [u, h, v] = post(i); f.add('box', T.wood, PLANK, u, h - 0.2, v, 0.04, 1.55, 0.04); if (i < 4) { const next = post(i + 1); for (const [k, at] of [0.22, 0.6, 0.98].entries()) f.beam(T.fabric, k % 2 ? WHITE : i % 2 ? GREEN : BLUE, [u, h + at, v], [next[0], next[1] + at, next[2]], 0.38, 0.02); } }
      f.solid(0, 0, -0.18, 4, 1.4, 0.3);
    });
    for (const u of [-0.9, 0.7]) { const at = u + x, y = towel(at, z + 1.4, yaw, one(CHEER)); if (r() < 0.75) person(at, y, z + 1.4, u < 0 ? 'lie' : 'sit', yaw); }
  }

  // Parasols with two places each
  for (const z0 of [407.4, 412.6, 417.8]) for (let x0 = -320 + (z0 % 5) * 1.1; x0 < -151; x0 += 7.4) {
    const x = x0 + r() * 1.4 - 0.7, z = z0 + r() * 1.2 - 0.6, colour = one(CHEER), long = r() < 0.55, other = one(CHEER);
    if (!free(x, z, 2)) continue;
    taken.push([x - 1.4, x + 1.4, z - 1, z + 1]); parasol(x, z, colour);
    for (const side of [-1, 1]) {
      const px = x + side * 0.95, pz = z + 0.25, yaw = side * -0.08 + r() * 0.1, busy = r(), flat = busy < 0.36, y = long ? lounger(px, pz, yaw, other, flat) : towel(px, pz, yaw, other);
      if (busy < 0.36) person(px, y, pz, 'lie', yaw); else if (!long && busy < 0.55) person(px, y, pz, 'sit', yaw);
    }
    if (r() < 0.5) { const bx = x + 0.1, bz = z - 0.75, y = ground(bx, bz), cool = r() < 0.6; put(bx, s => { if (cool) { s.block(T.plain, BLUE, bx, y - 0.02, bz, 0.5, 0.32, 0.32); s.add('box', T.plain, WHITE, bx, y + 0.3, bz, 0.52, 0.06, 0.34); } else { s.add('soft', T.fabric, other, bx, y - 0.02, bz, 0.5, 0.34, 0.26); s.add('frame', T.fabric, DARK, bx, y + 0.25, bz, 0.24, 0.24, 0.03); } }); }
  }

  // The boardwalk at the back, with benches, lamps, bins and showers
  for (let x = -324; x < -150; x += 6) put(x, s => {
    for (let i = 0; i < 5; i++) s.add('box', T.wood, i % 2 ? PLANK : 0xad8a60, x + 3, 0.02, 399.24 + i * 0.53, 5.97, 0.12, 0.5);
    s.solid(x + 3, 0, 400.3, 6, 0.14, 2.64);
    const n = Math.round((x + 324) / 6) % 4;
    if (n === 1) { const f = frame(s, x + 3, 0, 398.3); f.add('legs', T.metal, DARK, 0, 0, 0, 1.5, 0.43, 0.4); for (const v of [-0.12, 0.1]) f.add('box', T.wood, PLANK, 0, 0.43, v, 1.7, 0.05, 0.19); f.add('box', T.wood, PLANK, 0, 0.6, -0.26, 1.7, 0.36, 0.05, -0.15); f.solid(0, 0, 0, 1.7, 0.48, 0.42); }
    if (n === 3) { s.pole(T.metal, 0x3f5a48, x + 1.6, 0, 398.4, 0.5, 0.85); s.add('cyl', T.plain, 0x1c2022, x + 1.6, 0.83, 398.4, 0.42, 0.04, 0.42); s.pole(T.metal, DARK, x + 4, 0, 398.4, 0.1, 3.5); s.add('soft', T.glow, 0xfff0d0, x + 4, 3.5, 398.4, 0.3, 0.34, 0.3); s.add('cone', T.metal, DARK, x + 4, 3.84, 398.4, 0.46, 0.16, 0.46); }
  });
  for (const [x, side] of [[-315, -0.4], [-291, 0.4], [-267, -0.4], [-219, 0.4], [-171, 0]]) person(x + side, 0.48, 398.3, 'sit', 0);
  for (const x of [-235.4, -245]) put(x, s => {
    const y = ground(x, 403.4), f = frame(s, x, y, 403.4);
    f.block(T.concrete, 0xcac6bc, 0, -0.2, 0, 1.6, 0.26, 1.6); f.pole(T.metal, STEEL, 0, 0, -0.5, 0.09, 2.35); f.beam(T.metal, STEEL, [0, 2.32, -0.5], [0, 2.32, 0], 0.05); f.add('cyl', T.metal, STEEL, 0, 2.22, 0, 0.24, 0.07, 0.24); f.add('box', T.paint, BLUE, 0, 1.1, -0.44, 0.1, 0.14, 0.06);
  });
  person(-235.4, ground(-235.4, 403.4) + 0.06, 403.45, 'stand', 0);

  // From the road to the beach: a lane with a footpath, the parking place, and planks over the sand
  chunk(-240, 1, 343, 34, 300, () => {
    const s = sheet();
    for (let z = 318; z < 374; z += 11.2) { s.add('box', T.asphalt, 0xffffff, -240.8, 0, z + 0.2, 5, 0.04, 11.2); s.add('box', T.pavement, 0xffffff, -237.2, 0, z + 0.2, 1.8, 0.07, 11.2); s.mark(T.paint, 0xe8e8e0, -240.8, 0.04, z, 0.12, 0.01, 3); s.pole(T.metal, DARK, -235.9, 0, z, 0.1, 3.8); s.add('soft', T.glow, 0xfff0d0, -236.1, 3.75, z, 0.6, 0.12, 0.25); }
    s.pole(T.metal, STEEL, -235.8, 0, 314.4, 0.08, 2.6); s.block(T.paint, BLUE, -235.8, 2.1, 314.33, 1.5, 0.5, 0.05); s.add('box', T.paint, WHITE, -236.1, 2.3, 314.3, 0.6, 0.08, 0.02); s.add('cone', T.paint, YELLOW, -235.4, 2.22, 314.29, 0.4, 0.2, 0.03); s.add('box', T.paint, WHITE, -235.4, 2.16, 314.29, 0.02, 0.28, 0.03);
    return s;
  });
  const PAINT = [0xf2f2ee, 0x1c1f23, 0x9aa1a8, 0x2c5288, 0x54705c, 0xd9c7a0, 0x2f7f92];
  function car(s, x, z, yaw, colour) {
    const f = frame(s, x, 0.05, z, yaw);
    f.add('body', World.LAYERS.length, colour, 0, -0.5, 0, 1, 1, 1); f.add('cabin', T.metal, 0x10161b, 0, -0.5, 0, 1, 1, 1); f.add('soft', World.LAYERS.length, colour, 0, 1.425, -0.43, 1.42, 0.05, 1.3);
    for (const v of [-1.32, 1.36]) for (const u of [-1, 1]) { f.add('cyl', T.fabric, 0x1b1c1e, u * 0.81, 0.21, v, 0.66, 0.24, 0.66, 0, 0, Math.PI / 2); f.add('cyl', T.metal, STEEL, u * 0.83, 0.22, v, 0.4, 0.22, 0.4, 0, 0, Math.PI / 2); }
    for (const u of [-0.62, 0.62]) { f.add('soft', T.plain, WHITE, u, 0.555, 2.17, 0.4, 0.13, 0.1); f.add('soft', T.plain, 0x701818, u, 0.675, -2.17, 0.38, 0.13, 0.08); }
    for (const [h, v] of [[0.44, 2.2], [0.56, -2.21]]) f.add('box', T.plain, 0xf3d032, 0, h, v, 0.52, 0.12, 0.03);
    f.solid(0, 0.15, 0, 1.75, 0.8, 4.3); f.solid(0, 0.95, -0.4, 1.5, 0.5, 2.4);
  }
  for (let i = 0; i < 5; i++) { const x = -264 + i * 11; put(x, s => s.add('box', T.asphalt, 0xf0f0f0, x, 0, 383, 11, 0.05, 17)); }
  for (let i = 0; i <= 20; i++) for (const z of [377.2, 388.8]) {
    const x = -269 + i * 2.7, gap = z < 380 && x > -246.5 && x < -235; if (gap || x > -214.5) continue;
    const colour = r() < 0.42 && x < -217.5 && !(z < 380 && x > -249.3 && x < -235) && one(PAINT), out = z < 380 ? 0 : Math.PI;
    put(x, s => { s.mark(T.paint, 0xf0f0ea, x, 0.05, z, 0.1, 0.01, 4.6); if (colour) car(s, x + 1.35, z, out, colour); });
  }
  person(-243.4, 0.05, 386.6, 'stand', 0); person(-228.3, 0.05, 384.6, 'stand', 2);
  for (let i = 0; i < 25; i++) put(-240, s => { const z = 401.9 + i * 0.56, y = Math.max(ground(-240, z), ground(-240.7, z), ground(-239.3, z)); s.add('box', T.wood, i % 2 ? PLANK : 0xad8a60, -240, y - 0.03, z, 1.7, 0.08, 0.5); });
  put(-240, s => { for (let z = 391.6; z < 399; z += 1.24) s.add('box', T.pavement, 0xffffff, -240, 0, z + 0.6, 2.4, 0.06, 1.24); });

  // Bathers: up to the hips where the sand is 0.9 m under water, and further out
  for (const [x, h] of [[-318, 0], [-272, 3], [-270.6, 5.6], [-231, 0.3], [-203, 2.8], [-181, 0]]) { let z = 426; while (ground(x, z) > SEA - 0.9) z += 0.1; person(x, ground(x, z), z, 'stand', h); }
  for (const [x, z, h] of [[-320, 441, 1.6], [-268, 438, -1.4], [-255, 444, 1.5], [-236, 436.5, 0.5], [-224, 442, -1.6], [-196, 439, 3], [-176, 443, 1.4], [-162, 437, 0]]) person(x, SEA, z, 'swim', h);

  // ---- In the cave ----
  const below = (x, z, y = 3) => down(x, y, z), FIRE = [-391, 406.6];
  flames.push([FIRE[0], 0.9, FIRE[1], 10]);
  for (const [x, z] of [[-338, 402], [-350, 403.6], [-362, 399.8], [-373, 403], [-384, 403.4], [-393, 408.6], [-385.4, 410.6], [-389.4, 417], [-386.6, 428], [-382, 439]]) flames.push([x, up(x, 3, z) - 1, z, 9]);
  chunk(-386, 4, 412, 30, 75, () => {
    const s = sheet(), at = (x, z, yaw = 0) => frame(s, x, below(x, z), z, yaw);
    for (const [x, tip, z, h, thick, hangs] of spikes) s.add('cone', T.rock, 0x8f8578, x, hangs > 0 ? tip : tip - h, z, thick * 2, h, thick * 2, hangs > 0 ? Math.PI : 0);
    for (const [x, y, z] of flames.slice(1)) { s.add('box', T.fabric, OLD, x, y + 0.14, z, 0.03, 1, 0.03); s.add('cyl', T.metal, DARK, x, y + 0.12, z, 0.2, 0.05, 0.2); s.add('soft', T.glow, 0xffdc98, x, y - 0.13, z, 0.17, 0.25, 0.17); s.add('cyl', T.metal, DARK, x, y - 0.17, z, 0.2, 0.05, 0.2); s.solid(x, y - 0.17, z, 0.16, 0.34, 0.16); }
    const fire = at(...FIRE);
    for (let i = 0; i < 8; i++) fire.add('soft', T.rock, 0x8a857c, Math.sin(i * 0.785) * 0.5, -0.06, Math.cos(i * 0.785) * 0.5, 0.3, 0.24, 0.26, 0, i * 0.785);
    for (let i = 0; i < 4; i++) fire.beam(T.bark, 0x5a4030, [Math.sin(i * 1.6) * 0.38, 0.02, Math.cos(i * 1.6) * 0.38], [-Math.sin(i * 1.6) * 0.06, 0.42, -Math.cos(i * 1.6) * 0.06], 0.09);
    for (const [u, v, d, h, colour] of [[0, 0, 0.36, 0.62, 0xffb040], [0.12, 0.06, 0.22, 0.42, 0xffd870], [-0.1, -0.08, 0.2, 0.36, 0xffe8a0]]) fire.add('cone', T.glow, colour, u, 0.08, v, d, h, d); fire.solid(0, 0, 0, 0.9, 0.35, 0.9);
    for (const [x, z, yaw] of [[-392.3, 407.8, 0.7], [-389.8, 405.2, 0.7]]) { const f = at(x, z, yaw); f.add('cyl', T.bark, 0x6a5038, 0, -0.62, 0, 0.38, 1.6, 0.38, 0, 0, Math.PI / 2); f.solid(0, 0, 0, 1.5, 0.36, 0.34); }
    boat(s, -385.4, below(-385.4, 409.8) + 0.2, 409.8, 2.4, 0x6a8088);
    const chest = (x, z, yaw, open) => {
      const f = at(x, z, yaw); f.wall(T.wood, 0x7a5230, [-0.5, -0.3], [0.5, -0.3], 0, 0.5, [], 0.05); f.wall(T.wood, 0x7a5230, [-0.5, 0.3], [0.5, 0.3], 0, 0.5, [], 0.05); for (const u of [-0.5, 0.5]) f.wall(T.wood, 0x7a5230, [u, -0.3], [u, 0.3], 0, 0.5, [], 0.05);
      for (const u of [-0.35, 0.35]) f.add('box', T.metal, 0xb09040, u, 0, 0.33, 0.07, 0.5, 0.02); f.add('box', T.metal, 0xb09040, 0, 0.36, 0.34, 0.14, 0.16, 0.03);
      if (!open) { f.add('box', T.wood, 0x7a5230, 0, 0.5, 0, 1.05, 0.12, 0.68); f.add('prism', T.wood, 0x7a5230, 0, 0.62, 0, 0.68, 0.14, 1.05, 0, Math.PI / 2); f.solid(0, 0.5, 0, 1, 0.2, 0.6); return; }
      f.beam(T.wood, 0x7a5230, [0, 0.52, -0.33], [0, 1.12, -0.55], 0.08, 1.05); f.add('box', T.sand, 0xe8c860, 0, 0.05, 0, 0.94, 0.3, 0.54); for (let i = 0; i < 12; i++) f.add('soft', T.metal, i % 4 ? 0xf0c840 : 0x60b0d8, -0.38 + (i * 0.37 % 0.8), 0.32, -0.2 + (i * 0.23 % 0.42), 0.12, 0.08, 0.12, i, i);
    };
    chest(-392.2, 411, 2.4, true); chest(-393.4, 409.3, 1.9, false);
    for (const [x, z, h, yaw, size] of [[-384.8, 403.4, 0, 0.3, 0.7], [-385.7, 402.8, 0, -0.2, 0.7], [-385.2, 403.1, 0.7, 0.6, 0.6], [-372.4, 400.6, 0, 0.4, 0.6]]) { const f = at(x, z, yaw); f.block(T.wood, PLANK, 0, h, 0, size, size, size); for (const v of [-1, 1]) f.add('frame', T.wood, OLD, 0, h, v * size / 2, size, size, 0.05); }
    for (const [x, z] of [[-387.2, 402.4], [-388.1, 402.1]]) { const f = at(x, z); f.pole(T.wood, 0x80603c, 0, 0, 0, 0.62, 0.86); for (const h of [0.14, 0.64]) f.add('cyl', T.metal, 0x4a4e50, 0, h, 0, 0.65, 0.06, 0.65); }
    return s;
  }, true);
  World.insides.push({ x: ROOM.x, z: ROOM.z, w: 6.8, l: 6.8, lo: -0.5, hi: 9 }, { x: -357.5, z: 402, w: 23, l: 4, lo: -0.5, hi: 6.6 }, { x: -385.5, z: 431, w: 5, l: 17, lo: -4, hi: 6.4 });

  // Places for targets and people: y is what they stand, sit or lie on (the sea for swimmers); the heading looks to (sin, cos), so 0 is out to sea
  spots.crates.push([-383.2, below(-383.2, 406), 406], [-390.4, below(-390.4, 413.4), 413.4], [-355, below(-355, 404.3), 404.3], [JETTY + 3, -0.7, 455]);
  for (const [x, z, y] of [[-386.6, 412.6, 3], [-381, 390, 34], [-396, 424, 34]]) spots.ducks.push([x, below(x, z, y), z]);
  spots.ducks.push([-292, SEA, 432], [-164, ground(-164, 422), 422], [JETTY - 0.4, 0.3, 418.5], [-336, SEA, 446]);
  const loop = points => spots.walk.push(points.flatMap(([x, z, y], i) => { const [x1, z1] = points[(i + 1) % points.length], n = Math.ceil(Math.hypot(x1 - x, z1 - z) / 4); return Array.from({ length: n }, (_, k) => { const a = x + (x1 - x) * k / n, b = z + (z1 - z) * k / n; return [a, y ?? ground(a, b), b]; }); }));
  loop([[-322, 399.7, 0.14], [-152, 399.7, 0.14], [-152, 401.1, 0.14], [-322, 401.1, 0.14]]);
  loop([[-280, 423.2], [-153, 423.2], [-153, 424.7], [-280, 424.7]]); loop([[-322, 423.4], [-290, 423.4], [-290, 424.8], [-322, 424.8]]);
  loop([[-209.6, 410.4], [-210, 417], [-211.6, 424], [-213.4, 424], [-212.6, 417], [-211.6, 410.4]]);

  for (const [k, list] of strips) chunk(k * 36 + 18, 2, 414, 45, 300, () => { const s = sheet(); for (const make of list) make(s); return s; });
  if (typeof module !== 'undefined') module.exports = World;
})(typeof module !== 'undefined' ? require('./world.js') : World);
