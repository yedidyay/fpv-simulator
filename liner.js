// ELVANTINE, a 200 m yacht at anchor: hull, six decks, rooms, life on board, and jet skis that jump around her.
// x runs from the stern (-40) to the bow (160), v = z - 800 across her: v < 0 looks to the harbour. Decks are 2.9 m apart, like the houses.
(World => {
  const { T, sheet, chunk } = World, { sin, cos, PI, hypot, atan, atan2, exp, abs, min, max, round, ceil, floor, sign, sqrt, SQRT1_2 } = Math;
  const CZ = 800, SEA = -1.6, H = 2.9, [L0, L1, M, D2, D3, SUN, TOP] = [0, 1, 2, 3, 4, 5, 6].map(k => k * H);
  const NAVY = 0x223d5c, DEEP = 0x18222e, WHITE = 0xf3f3f0, CREAM = 0xe6dccb, SAND = 0xcdbb9b, TEAK = 0xdccfb6, WALNUT = 0x6b4a34, MAPLE = 0xd2b48c, STEEL = 0xb9bec2, GREY = 0x6b7075, DARK = 0x2b2f34, BLACK = 0x1c1e21, LAMP = 0xfff0d0, BRASS = 0xb8975a, TEAL = 0x2f7f86, SAGE = 0x7f9479, BLUE = 0x2b4a6b, SKY = 0x8fb7cc, STONE = 0xd9d4ca, PLANT = 0x4f7a45, AQUA = 0x6fd0da, SCREEN = 0x3f7fb0;
  const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => max(a, min(b, v));

  // ---- Form of the hull: half width at a height, straight amidships, flared towards a raked bow ----
  const WAIST = 88, KEEL = -3.2, FORE = 159.6, tip = y => 152.2 + 0.95 * y, power = y => 1.8 + 0.125 * y;
  const half = (x, y) => (13.4 - (y < 3 ? 0.9 * ((3 - y) / 4.6) ** 2 : 0)) * (x < 0 ? 1 - 0.07 * (x / 40) ** 2 : x > WAIST ? 1 - min(1, (x - WAIST) / (tip(y) - WAIST)) ** power(y) : 1);
  const rim = x => x < -27 ? lerp(-0.5, 6.9, clamp((x + 39.6) / 12.6, 0, 1)) : 6.9 + (x > WAIST ? 1 * ((x - WAIST) / (FORE - WAIST)) ** 2 : 0); // the sides slope down to the swim platform
  const GATE = [22, 34, 0.1, 4.6]; // the garage doors in both sides: x from, to, y from, to
  const PORTS = [[43.5, 46.5], [48.5, 51.5], [53.5, 56.5], [60, 63], [65, 68], [70, 73], [79.2, 81.2], [83, 85], [86.6, 88.6], [90.4, 92.4], [94, 96], [97.8, 99.8]].map(([a, b]) => [a, b, 3.9, 5]); // windows in the hull; only the cinema (south, 58-78) has blind ones
  const shut = (o, side) => side > 0 && o[2] === 3.9 && o[0] > 58 && o[1] < 78;
  const COLS = [...new Set([-39.6, -38, -36, -34, -32, -30, -28.5, -27, -22, -14, -6, 4, 13, ...GATE.slice(0, 2), 38, ...PORTS.flatMap(p => p.slice(0, 2)), WAIST, 104, 109, 114, 119, 124, 129, 134, 138.5, 143, 147, 150.5, 153.5, 156, 158, FORE])].sort((a, b) => a - b);
  const ROWS = [KEEL, -2.3, -1.35, -1.12, 0.1, 1.2, 2.5, 3.9, 4.6, 5, M, 0, 0]; // the last two rows follow the edge
  const lean = (x, y) => x > WAIST ? WAIST + (x - WAIST) * (tip(y) - WAIST) / (FORE - WAIST) : x;
  const hullAt = (x, j) => { // point of the grid: in front of the waist the columns lean with the stem
    const top = rim(x), y = min(top, j === 12 ? 99 : j === 11 ? (M + top) / 2 : ROWS[j]), at = lean(x, y);
    return [at, y, half(at, y)];
  };

  // ---- Decks: outlines [x, half width] from stern to bow, with a round nose ----
  const oval = (x0, r, x1, nose, wide, flat = 0) => [...(r ? Array.from({ length: 6 }, (_, i) => [x0 + r * (1 - cos(i * PI / 10)), wide - r + r * sin(i * PI / 10)]) : [[x0, wide]]),
    ...Array.from({ length: 9 }, (_, i) => [x1 - nose + nose * sin(i * PI / 16), flat + (wide - flat) * max(0, cos(i * PI / 16)) ** 0.6])];
  const widthAt = (o, x) => { const i = clamp(o.findIndex(p => p[0] >= x), 1, o.length - 1), [a, b] = [o[i - 1], o[i]]; return b[0] === a[0] ? max(a[1], b[1]) : lerp(a[1], b[1], clamp((x - a[0]) / (b[0] - a[0]), 0, 1)); };
  const WELL = [[46, 48.9, -2, 2], [48.9, 54, -4.2, 4.2]], POOL = [-20, -4, -4, 4]; // the open staircase goes through all decks from 0 to D3
  const LAND = { [M]: [10.3, 1.3, -27], [D2]: [6.6, 1.1, 2], [D3]: [6.5, 1, 16], [SUN]: [6.5, 1, 40] }; // where the outside stairs arrive at the aft edge: v, half width, x
  const DECKS = [
    { y: L0, o: [[-29, 12.3], [84, 12.3]], holes: [] },
    { y: L1, o: [[-29, 12.3], [100, 12.3]], holes: [[13.1, 38, -12.2, 12.2], ...WELL] },
    { y: M, o: [-27, -22, -14, -6, 4, 13, 88, 96, 104, 109, 114, 119, 124, 129, 134, 138.5, 143, 147, 150, 152.5, 154.5, 156, 157.3].map(x => [x, max(0.02, half(x, M) - 0.12)]), holes: [POOL, ...WELL], hull: true },
    { y: D2, o: oval(2, 3, 117, 16, 12.6), holes: WELL, edge: true },
    { y: D3, o: oval(16, 3, 106.5, 14, 11.4), holes: WELL, edge: true },
    { y: SUN, o: oval(40, 3, 96.5, 12, 9.6), holes: [], edge: true },
    { y: TOP, o: oval(56, 2, 78, 6, 5.4), holes: [], edge: true, roof: true },
  ];
  // The houses on the decks: outline and open doors [side, where, half width]
  const HOUSES = [
    { y: M, o: oval(10, 0, 112, 12, 10.6, 1.5), doors: [['aft', 0, 5], ['side', 26, 1.4], ['side', 50, 1.7], ['fore', 0, 1]] },
    { y: D2, o: oval(22, 0, 104, 11, 9.9, 1.5), doors: [['aft', 0, 4], ['side', 50, 1.6], ['fore', 0, 1]] },
    { y: D3, o: oval(44, 0, 94, 8, 8.4, 2), doors: [['aft', 0, 2], ['side', 50, 1.3], ['side', 85, 1]] },
  ];

  // ---- Lamp light: everything inside the hull and the houses ----
  const lamps = (x0, x1, l, lo, hi) => World.insides.push({ x: (x0 + x1) / 2, z: CZ, w: (x1 - x0) / 2, l, lo, hi });
  lamps(-28.9, 13, 12.25, -0.1, 2.85); lamps(13, 84, 12.25, -0.1, 5.7); lamps(84, 100.05, 12.25, 2.8, 5.7);
  const strips = (o, x0) => { const end = o.at(-1)[0], n = ceil((end - x0) / 0.5), step = (end - x0) / n; return Array.from({ length: n }, (_, i) => [x0 + i * step, x0 + (i + 1) * step, min(widthAt(o, x0 + i * step + 1e-6), widthAt(o, x0 + (i + 1) * step - 1e-6)) - 0.1]); }; // floor and ceiling under a round front: [from, to, half width]
  HOUSES.forEach(({ y, o }, i) => { for (const [a, b, w] of strips(o, [101, 90, 79][i])) lamps(a - 0.02, b + 0.02, w + 0.04, y - 0.05, y + 2.78); });
  for (const { y, o } of HOUSES) o.slice(1).forEach(([x, h], i) => { // in fine steps where the front is round, or the ceiling there gets daylight in streaks
    const [from, wide] = o[i], n = h === wide || x - from < 0.05 ? 1 : 4, a = from + (i ? 0 : 0.1), b = x - (i === o.length - 2 ? 0.1 : 0);
    if (x - from > 0.05) for (let k = 0; k < n; k++) { const p = lerp(a, b, k / n), q = lerp(a, b, (k + 1) / n); lamps(p - 0.02, q + 0.02, min(widthAt(o, p + 1e-6), widthAt(o, q - 1e-6)) - 0.04, y - 0.05, y + 2.78); }
  });

  (World.dry ??= []).push({ x: 35.5, z: CZ, w: 64, l: 11.4, lo: -0.16 }); // no sea under the rooms in the hull

  // ---- Small tools ----
  const put = (s, tex, colour, x0, x1, v0, v1, y0, y1, solid = true) => s[solid ? 'block' : 'add'](...(solid ? [] : ['box']), tex, colour, (x0 + x1) / 2, y0, CZ + (v0 + v1) / 2, x1 - x0, y1 - y0, v1 - v0); // a box from edge to edge
  function at(s, x, y, v, q = 0) { // places things in front of a wall or under a table: u to the right, w to the front, q 0 looks to +v, 1 to +x, 2 to -v, 3 to -x
    const a = q * PI / 2, c = cos(a), n = sin(a), to = (u, w) => [x + c * u + n * w, CZ + v - n * u + c * w];
    const f = (shape, tex, colour, u, h, w, su, sh, sw, solid = false, rx = 0, rz = 0) => { const [px, pz] = to(u, w); s.add(shape, tex, colour, px, y + h, pz, su, sh, sw, rx, a, rz); if (solid) s.solid(px, y + h, pz, su, sh, sw, a); return f; };
    f.solid = (u, h, w, su, sh, sw) => { const [px, pz] = to(u, w); s.solid(px, y + h, pz, su, sh, sw, a); return f; };
    f.pane = (colour, u, h, w, su, sh, sw) => { const [px, pz] = to(u, w); s.pane(T.plain, colour, px, y + h, pz, su, sh, sw, 0, a, 0); return f; };
    f.sub = (u, w, turn = 0, h = 0) => { const [px, pz] = to(u, w); return at(s, px, y + h, pz - CZ, q + turn); };
    return f;
  }
  function beam(s, tex, colour, a, b, wide, solid = false, high = wide, shape = 'box') { // a bar between two points [x, y, v]
    const d = b.map((n, k) => n - a[k]), flat = hypot(d[0], d[2]), long = hypot(flat, d[1]), n = ceil(long / 0.8), yaw = atan2(d[0], d[2]);
    s.bricks.push([shape, tex, colour, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, CZ + (a[2] + b[2]) / 2, wide, high, long, -atan2(d[1], flat), yaw, 0]);
    if (solid) for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, up = max(high, abs(d[1]) / n); s.solid(a[0] + d[0] * t, a[1] + d[1] * t - up / 2, CZ + a[2] + d[2] * t, wide, up, flat / n + 0.02, yaw); }
  }
  // A straight wall from a to b ([x, v]); holes [where, half, from, to] along it, 'where' counted from a. frame: colour of the door frames
  function wall(s, a, b, y, high, holes = [], { thick = 0.14, tex = T.plaster, colour = CREAM, frame = WALNUT } = {}) {
    const dx = b[0] - a[0], dv = b[1] - a[1], long = hypot(dx, dv), yaw = atan2(-dv, dx);
    const piece = (t0, t1, lo, hi, w = thick, m = tex, c = colour, solid = true) => { if (t1 - t0 < 0.005 || hi - lo < 0.005) return; const t = (t0 + t1) / 2 / long; s[solid ? 'block' : 'add'](...(solid ? [] : ['box']), m, c, a[0] + dx * t, y + lo, CZ + a[1] + dv * t, t1 - t0, hi - lo, w, ...(solid ? [yaw] : [0, yaw, 0])); };
    let from = 0;
    for (const [t, h, lo, hi] of [...holes].sort((p, q) => p[0] - q[0])) {
      piece(from, t - h, 0, high); piece(t - h, t + h, 0, lo); piece(t - h, t + h, hi, high); from = t + h;
      if (frame !== null) { for (const e of [-1, 1]) piece(t + e * h - 0.05, t + e * h + 0.05, lo, hi + 0.05, thick + 0.05, T.wood, frame, false); piece(t - h, t + h, hi - 0.005, hi + 0.05, thick + 0.05, T.wood, frame, false); }
    }
    piece(from, long, 0, high);
  }
  // Floor and ceiling of a room; holes [x0, x1, v0, v1] go through both
  const cut = (rects, [a0, a1, b0, b1]) => rects.flatMap(([x0, x1, v0, v1]) => a0 >= x1 || a1 <= x0 || b0 >= v1 || b1 <= v0 ? [[x0, x1, v0, v1]] : [[x0, a0, v0, v1], [a1, x1, v0, v1], [max(x0, a0), min(x1, a1), v0, b0], [max(x0, a0), min(x1, a1), b1, v1]].filter(r => r[1] - r[0] > 0.01 && r[3] - r[2] > 0.01));
  function room(s, x0, x1, v0, v1, y, tex, colour, { up = [], down = [], ceiling = 0xf1eee7, high = 2.74, spots = 3 } = {}) { // up: holes in the ceiling, down: holes in the floor
    for (const [a, b, c, d] of down.reduce(cut, [[x0, x1, v0, v1]])) put(s, tex, colour, a, b, c, d, y + 0.004, y + 0.03, false);
    const top = up.reduce(cut, [[x0, x1, v0, v1]]);
    for (const [a, b, c, d] of top) put(s, T.plain, ceiling, a, b, c, d, y + high - 0.04, y + high - 0.012, false);
    const nx = max(1, round((x1 - x0) / spots)), nv = max(1, round((v1 - v0) / spots));
    for (let i = 0; i < nx; i++) for (let j = 0; j < nv; j++) { const x = lerp(x0, x1, (i + 0.5) / nx), v = lerp(v0, v1, (j + 0.5) / nv); if (top.some(r => x > r[0] + 0.1 && x < r[1] - 0.1 && v > r[2] + 0.1 && v < r[3] - 0.1)) s.add('cyl', T.glow, LAMP, x, y + high - 0.06, CZ + v, 0.16, 0.03, 0.16); }
  }
  // Steps from [x, y] forward to the deck above: they rise towards +x; v is the middle, n steps of 'rise' high and 'run' deep
  function flight(s, x, y, v, wide, n, rise, run, { dir = 1, tex = T.wood, colour = TEAK, sides = WHITE, solid = true } = {}) {
    for (let i = 0; i < n; i++) s[solid ? 'block' : 'add'](...(solid ? [] : ['box']), tex, colour, x + dir * (i + 0.5) * run, y + (i + 1) * rise - 0.07, CZ + v, run + 0.03, 0.07, wide);
    if (sides !== null) for (const e of [-1, 1]) beam(s, T.paint, sides, [x, y + rise / 2, v + e * (wide / 2 + 0.03)], [x + dir * n * run, y + (n + 0.5) * rise, v + e * (wide / 2 + 0.03)], 0.06, false, 0.26);
  }
  // Handrail of steel posts with three bars, along [x, v] points at height y
  function rail(s, pts, y, { high = 1.02, bars = [0.35, 0.68, 1], cap = T.metal, tint = STEEL, gap = 2, slope = 0 } = {}) {
    for (let i = 1; i < pts.length; i++) {
      const [a, b] = [pts[i - 1], pts[i]], long = hypot(b[0] - a[0], b[1] - a[1]), yaw = atan2(a[1] - b[1], b[0] - a[0]), n = max(1, round(long / gap)), cx = (a[0] + b[0]) / 2, cz = CZ + (a[1] + b[1]) / 2;
      if (long < 0.05) continue;
      bars.forEach((h, k) => { const top = k === bars.length - 1; s.add('box', top ? cap : T.metal, top ? tint : STEEL, cx, y + h * high - 0.02, cz, long + 0.03, top ? 0.045 : 0.022, top ? 0.07 : 0.022, 0, yaw, 0); });
      s.solid(cx, y, cz, long, high + 0.03, 0.07, yaw);
      for (let k = i > 1 ? 1 : 0; k <= n; k++) s.add('cyl', T.metal, STEEL, lerp(a[0], b[0], k / n), y, CZ + lerp(a[1], b[1], k / n), 0.045, high, 0.045);
    }
  }
  const STROKES = { E: [[.06, 0, .06, 1], [.06, .93, .55, .93], [.06, .5, .46, .5], [.06, .07, .55, .07]], L: [[.06, 0, .06, 1], [.06, .07, .55, .07]], V: [[0, 1, .3, 0], [.3, 0, .6, 1]], A: [[0, 0, .3, 1], [.3, 1, .6, 0], [.13, .36, .47, .36]], N: [[.06, 0, .06, 1], [.06, 1, .54, 0], [.54, 0, .54, 1]], T: [[0, .93, .6, .93], [.3, 0, .3, .93]], I: [[.3, 0, .3, 1]] };
  // The name, one letter after the other on a surface; place(t) gives [x, y, v, yaw, tilt] for the middle of a letter, t metres from the middle of the word
  const name = (s, size, colour, place) => [...'ELVANTINE'].forEach((ch, i) => {
    const [x, y, v, yaw, tilt] = place((i - 4) * size * 0.86);
    for (const [x0, y0, x1, y1] of STROKES[ch]) {
      const u = ((x0 + x1) / 2 - 0.3) * size, h = ((y0 + y1) / 2 - 0.5) * size, up = h * cos(tilt), out = h * sin(tilt);
      s.bricks.push(['box', T.paint, colour, x + u * cos(yaw) + out * sin(yaw), y + up, CZ + v - u * sin(yaw) + out * cos(yaw), (hypot(x1 - x0, y1 - y0) + 0.12) * size, 0.13 * size, 0.06, tilt, yaw, atan2(y1 - y0, x1 - x0)]);
    }
  });

  // ---- Surfaces of my own: many quads collected per photo, one draw call each ----
  const surface = layer => ({ layer, p: [], i: [], t: [] });
  const point = (m, [x, y, v], colour) => { m.p.push(x, y, CZ + v); m.t.push((colour >> 16) / 255, (colour >> 8 & 255) / 255, (colour & 255) / 255); return m.p.length / 3 - 1; };
  const quad = (m, a, b, c, d, colour) => { const [i, j, k, l] = [a, b, c, d].map(p => point(m, p, colour)); m.i.push(i, j, k, i, k, l); }; // seen from the side where a, b, c, d run anticlockwise
  function skin(m, rows, colour, flip = false, hole = () => false) { // through rows of points, smooth; seen from where the points run to the right and the rows go up
    const n = rows[0].length, first = m.p.length / 3;
    for (const row of rows) for (const p of row) point(m, p, colour);
    for (let j = 1; j < rows.length; j++) for (let i = 1; i < n; i++) { const a = first + (j - 1) * n + i - 1, b = a + 1, c = a + n, d = c + 1; if (!hole(i - 1, j - 1)) m.i.push(...(flip ? [a, c, b, b, c, d] : [a, b, c, b, d, c])); }
  }
  const loopOf = o => [...o.map(([x, h]) => [x, h]), ...[...o].reverse().filter(p => p[1] > 0.01).map(([x, h]) => [x, -h])]; // the whole edge: along +v to the bow and back along -v
  function offset(loop, d) { // the closed edge moved outwards
    return loop.map((p, i) => { const a = loop[(i + loop.length - 1) % loop.length], b = loop[(i + 1) % loop.length], u = [p[0] - a[0], p[1] - a[1]], w = [b[0] - p[0], b[1] - p[1]], k = hypot(...u) || 1, l = hypot(...w) || 1, nx = -(u[1] / k + w[1] / l), nv = u[0] / k + w[0] / l, n = hypot(nx, nv) || 1; return [p[0] + nx / n * d, p[1] + nv / n * d]; });
  }

  // ---- The ship herself, always drawn: hull, decks, outside walls, masts. Her windows are collected in PANES and get their own glass in live() ----
  const PANES = []; // four corners each, anticlockwise from outside
  const holeIn = (list, x0, x1, y0, y1) => list.some(o => (x0 + x1) / 2 > o[0] && (x0 + x1) / 2 < o[1] && (y0 + y1) / 2 > o[2] && (y0 + y1) / 2 < o[3]);
  function hull(s, paint, teak) {
    for (const side of [-1, 1]) {
      const open = [GATE, ...PORTS.filter(o => !shut(o, side))], grid = ROWS.map((_, j) => COLS.map(x => { const [a, y, h] = hullAt(x, j); return [a, y, side * h]; }));
      const gone = (i, j) => j < 10 && holeIn(open, COLS[i], COLS[i + 1], ROWS[j], ROWS[j + 1]);
      for (const [from, to, colour] of [[0, 2, DEEP], [2, 3, WHITE], [3, 12, NAVY]]) skin(paint, grid.slice(from, to + 1), colour, side < 0, (i, j) => gone(i, j + from));
      // inside of the bulwark and the rail on top of it
      const edge = (cols, d, lift, floorAt) => cols.map(x => { const y = floorAt === undefined ? rim(x) + lift : floorAt, a = lean(x, y); return [a, y, side * max(0, half(a, min(y, rim(x))) + d)]; });
      for (const [cols, lo] of [[COLS.filter(x => x <= -27), -0.95], [COLS.filter(x => x >= -27), M]]) skin(paint, [edge(cols, -0.16, 0, lo), edge(cols, -0.16, 0)], WHITE, side > 0);
      const cap = [[0.05, -0.03], [0.05, 0.05], [-0.22, 0.05], [-0.22, -0.03]].map(([d, up]) => edge(COLS, d, up));
      for (let k = 0; k < 3; k++) skin(teak, [cap[k], cap[k + 1]], TEAK, side < 0);
      // boxes against the drone: one per field of the grid, larger where the side is straight
      const bands = [0, 2, 4, 7, 9, 10, 12];
      for (let i = 1; i < COLS.length; i++) {
        const rows = COLS[i] > WAIST ? ROWS.map((_, j) => j) : bands;
        for (let k = 1; k < rows.length; k++) {
          const c = [[i - 1, rows[k - 1]], [i, rows[k - 1]], [i, rows[k]], [i - 1, rows[k]]].map(([a, b]) => grid[b][a]), high = (c[2][1] + c[3][1] - c[0][1] - c[1][1]) / 2;
          if (high < 0.02 || holeIn(open, COLS[i - 1], COLS[i], (c[0][1] + c[1][1]) / 2, (c[2][1] + c[3][1]) / 2)) continue;
          const a = [0, 1, 2].map(n => (c[0][n] + c[3][n]) / 2), b = [0, 1, 2].map(n => (c[1][n] + c[2][n]) / 2);
          const deep = COLS[i] > WAIST && c[3][1] < M + 0.01 ? 0.35 : 0; // thicker inwards in the hollow bow: upright boxes on a flared side leave gaps at their corners
          s.solid((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - high / 2, CZ + (a[2] + b[2]) / 2 - side * (0.08 + deep / 2), hypot(b[0] - a[0], b[2] - a[2]), high, 0.2 + deep, atan2(a[2] - b[2], b[0] - a[0]));
        }
      }
      for (const o of PORTS) { const d = shut(o, side) ? 0.03 : -0.03, q = [[o[0], 3.9], [o[1], 3.9], [o[1], 5], [o[0], 5]].map(([x, y]) => { const a = lean(x, y); return [a, y, side * (half(a, y) + d)]; }); PANES.push(side > 0 ? q : [q[1], q[0], q[3], q[2]]); if (!shut(o, side)) { const [a, b] = [q[0], q[1]]; s.solid((o[0] + o[1]) / 2, 3.9, CZ + (a[2] + b[2]) / 2, o[1] - o[0], 1.1, 0.1, atan2(a[2] - b[2], b[0] - a[0])); } }
      // the garage door lies open on the water side, held by two cables
      const w = half(28, 0);
      put(s, T.wood, TEAK, 22.1, 33.9, ...(side > 0 ? [w - 0.05, 17.9] : [-17.9, 0.05 - w]), 0.02, 0.085); put(s, T.paint, NAVY, 22.05, 33.95, ...(side > 0 ? [w - 0.02, 17.95] : [-17.95, 0.02 - w]), -0.2, 0.02);
      for (const x of [22.3, 33.7]) beam(s, T.metal, STEEL, [x, 0.1, side * 17.4], [x, 4.4, side * (w + 0.1)], 0.04);
      for (const [x, y0, y1, l] of [[21.95, 0, 4.7, 0.12], [34.05, 0, 4.7, 0.12], [28, 4.6, 4.72, 12.2], [28, 0, 0.1, 12]]) s.block(T.paint, WHITE, x, y0, CZ + side * (w + 12.14) / 2, l, y1 - y0, w - 12.06);
    }
    s.block(T.paint, DEEP, -39.55, KEEL, CZ, 0.1, 1.9, 23.2); s.block(T.paint, WHITE, -39.55, -1.3, CZ, 0.12, 0.28, 23.4);
  }

  // Decks with their holes: top, underside and the white edge around them; the boxes under the feet belong to it, because ducks live there also when nobody looks
  function deck(s, paint, teak, { y, o, holes, edge, roof, hull }) {
    const xs = [...new Set([...o.map(p => p[0]), ...holes.flatMap(h => [h[0], h[1]])])].sort((a, b) => a - b), shown = y >= M;
    for (let i = 1; i < xs.length; i++) {
      const [a, b] = [xs[i - 1], xs[i]], ha = widthAt(o, a + 1e-6), hb = widthAt(o, b - 1e-6), runs = [];
      let from = null;
      for (const h of holes.filter(h => h[0] <= a && h[1] >= b).sort((p, q) => p[2] - q[2])) { runs.push([from, h[2]]); from = h[3]; }
      runs.push([from, null]);
      for (const [p, q] of runs) {
        const v0 = [p ?? -ha, p ?? -hb], v1 = [q ?? ha, q ?? hb], mid0 = (v0[0] + v0[1]) / 2, mid1 = (v1[0] + v1[1]) / 2;
        s.solid((a + b) / 2, y - 0.16, CZ + (mid0 + mid1) / 2, b - a, 0.16, mid1 - mid0);
        if (!shown) continue;
        quad(roof ? paint : teak, [a, y, v1[0]], [b, y, v1[1]], [b, y, v0[1]], [a, y, v0[0]], roof ? WHITE : TEAK);
        quad(paint, [a, y - 0.16, v0[0]], [b, y - 0.16, v0[1]], [b, y - 0.16, v1[1]], [a, y - 0.16, v1[0]], WHITE);
      }
    }
    if (!edge) return;
    const loop = loopOf(o), line = [[-0.5, -0.165], [-0.35, -0.4], [0.02, -0.4], [0.1, -0.3], [0.1, 0.02], [0.04, 0.08], [-0.2, 0.08], [-0.2, -0.01]].map(([d, h]) => offset(loop, d).map(([x, v]) => [x, y + h, v]));
    for (const row of line) row.push(row[0]);
    for (let k = 1; k < line.length; k++) skin(paint, [line[k - 1], line[k]], WHITE);
    line[3].slice(1).forEach((b, i) => { const a = line[3][i], long = hypot(b[0] - a[0], b[2] - a[2]); if (long > 0.05) s.solid((a[0] + b[0]) / 2, y - 0.4, CZ + (a[2] + b[2]) / 2, long, 0.48, 0.24, atan2(a[2] - b[2], b[0] - a[0])); });
  }

  // Outside walls of a house: a white foot and top, and one long band of dark glass between them
  function house(s, { y, o, doors }) {
    const loop = loopOf(o), out = (a, b) => { const l = hypot(b[0] - a[0], b[1] - a[1]); return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; };
    loop.forEach((a, i) => {
      const b = loop[(i + 1) % loop.length], long = hypot(b[0] - a[0], b[1] - a[1]);
      if (long < 0.05) return;
      const [nx, nv] = out(a, b), aft = i === loop.length - 1, fore = a[0] === b[0] && !aft, side = a[1] === b[1], yaw = atan2(a[1] - b[1], b[0] - a[0]), P = (t, d) => [a[0] + (b[0] - a[0]) * t / long + nx * d, a[1] + (b[1] - a[1]) * t / long + nv * d];
      const gaps = doors.filter(([w, x]) => w === 'aft' ? aft : w === 'fore' ? fore : side && x > min(a[0], b[0]) && x < max(a[0], b[0])).map(([w, x, h]) => [w === 'side' ? abs(x - a[0]) : long / 2, h]).sort((p, q) => p[0] - q[0]);
      const box = (t0, t1, lo, hi, d, thick, tex, colour, solid) => { const [x, v] = P((t0 + t1) / 2, d); s[solid ? 'block' : 'add'](...(solid ? [] : ['box']), tex, colour, x, y + lo, CZ + v, t1 - t0, hi - lo, thick, ...(solid ? [yaw] : [0, yaw, 0])); };
      box(0, long, 2.36, 2.74, -0.09, 0.18, T.paint, WHITE, true);
      let from = 0;
      for (const [t, h] of [...gaps, [long, 0]]) {
        const to = t - h;
        if (to - from > 0.05) {
          box(from, to, 0, 0.42, -0.09, 0.18, T.paint, WHITE, false); const [cx, cv] = P((from + to) / 2, -0.09); s.solid(cx, y, CZ + cv, to - from, 2.4, 0.18, yaw);
          const n = max(1, round((to - from) / 2.6));
          for (let k = 0; k <= n; k++) { const at = clamp(lerp(from, to, k / n), from + 0.06, to - 0.06); box(at - 0.06, at + 0.06, 0.42, 2.36, -0.1, 0.12, T.metal, DARK, false); }
          PANES.push([[...P(from, -0.01)], [...P(to, -0.01)], [...P(to, -0.01)], [...P(from, -0.01)]].map(([x, v], k) => [x, y + (k < 2 ? 0.42 : 2.36), v]));
        }
        if (h) { for (const e of [-1, 1]) box(t + e * h - 0.05, t + e * h + 0.05, 0, 2.36, -0.09, 0.24, T.metal, STEEL, false); box(t - h, t + h, 2.3, 2.36, -0.09, 0.24, T.metal, STEEL, false); box(t - h, t + h, 0, 0.035, -0.09, 0.22, T.metal, STEEL, false); }
        from = t + h;
      }
    });
  }

  function shell() {
    const s = sheet(), paint = surface(T.paint), teak = surface(T.wood);
    hull(s, paint, teak); for (const d of DECKS) deck(s, paint, teak, d); for (const h of HOUSES) house(s, h);
    // stern: swim platform, steps into the beach club, and two long stairs up to the pool
    put(s, T.wood, TEAK, -39.5, -28.9, -11.65, 11.65, -1, -0.9); put(s, T.paint, WHITE, -39.45, -28.95, -11.6, 11.6, -1.35, -1);
    wall(s, [-28.95, -9], [-28.95, 9], -0.95, 6.59, [[9, 7, 0.95, 3.5]], { thick: 0.2, tex: T.paint, colour: NAVY, frame: null });
    put(s, T.paint, WHITE, -29.09, -26.95, -9.02, 9.02, M - 0.16, M - 0.02); put(s, T.paint, DEEP, -29.04, -28.86, -11.9, 11.9, KEEL + 0.1, -0.95); // the lid between the transom and the pool deck, and the bulkhead under the platform
    for (const e of [-1, 1]) {
      const strip = (tex, colour, x0, x1, v0, v1, y0, y1) => put(s, tex, colour, x0, x1, ...(e < 0 ? [-v1, -v0] : [v0, v1]), y0, y1);
      strip(T.paint, NAVY, -29.05, -28.85, 9, 11.6, -0.95, 4.3); strip(T.paint, NAVY, -29.05, -28.85, 11.6, 12.6, -0.95, 5.64); strip(T.paint, WHITE, -29.09, -26.95, 11.6, 12.85, M - 0.16, M - 0.02);
      strip(T.paint, WHITE, -28.85, -26.9, 8.92, 9.02, 2.74, 5.64); strip(T.paint, WHITE, -28.85, -26.9, 11.6, 11.7, 2.74, 5.64); strip(T.paint, WHITE, -27.02, -26.9, 9.02, 11.6, 2.74, 5.5); strip(T.paint, WHITE, -28.85, -27.02, 9.02, 11.6, 2.74, 2.9); // the well of the outside stairs
      for (let x = -39.5; x < -29; x += 2.12) strip(T.wood, TEAK, x, x + 2.12, 11.65, half(x, -0.95) - 0.08, -1.1, -0.9);
    }
    for (const [x0, x1, y] of [[-29.75, -28.9, -0.3], [-30.5, -29.75, -0.6]]) put(s, T.wood, TEAK, x0, x1, -7, 7, -0.95, y);
    for (const e of [-1, 1]) {
      flight(s, -37.4, -0.9, e * 10.3, 2.4, 37, 6.7 / 37, 0.28, { sides: WHITE });
      const p = [[-37.4, -0.95, e * 9], [-28.95, -0.95, e * 9], [-28.95, 4.55, e * 9], [-37.4, -0.72, e * 9]]; quad(paint, ...(e < 0 ? p : [p[1], p[0], p[3], p[2]]), WHITE); { const b = p.map(([x, y, v]) => [x, y, v + e * 0.05]); quad(paint, ...(e > 0 ? b : [b[1], b[0], b[3], b[2]]), WHITE); }
      for (let i = 0; i < 8; i++) s.solid(-36.9 + i, -0.95, CZ + e * 9.05, 1, 0.5 + i * 0.65, 0.1);
      // raked plates that carry the decks above the open stern
      for (const [a, b, wide] of [[[-3, M + 0.7, 12.45], [6.5, D2 - 0.1, 12.45], 1.7], [[9.5, D2 + 0.1, 11.25], [20, D3 - 0.15, 11.25], 1.5], [[34, D3 + 0.1, 9.45], [44, SUN - 0.15, 9.45], 1.4]]) beam(s, T.paint, WHITE, [a[0], a[1], e * a[2]], [b[0], b[1], e * b[2]], 0.24, true, wide);
      for (const [x0, x1] of [[57.5, 60], [76.5, 73.5]]) beam(s, T.paint, WHITE, [x0, SUN, e * 4.7], [x1, TOP - 0.1, e * 4.7], 0.22, true, 0.7);
      s.add('ball', T.paint, WHITE, 71, TOP + 0.5, CZ + e * 2.8, 2, 2, 2); s.solid(71, TOP, CZ + e * 2.8, 1.5, 2.4, 1.5); s.add('cyl', T.paint, WHITE, 71, TOP, CZ + e * 2.8, 1.1, 0.7, 1.1);
      beam(s, T.paint, WHITE, [63, TOP, e * 1.7], [66.5, 22, e * 0.7], 0.35, true, 0.8);
    }
    // mast with radars, aerials and lamps
    put(s, T.paint, WHITE, 65.6, 67.6, -0.8, 0.8, 21.6, 22.1); s.pole(T.paint, WHITE, 66.6, 22.1, CZ, 0.3, 4.6); s.block(T.paint, WHITE, 65.2, 19.6, CZ, 0.5, 0.16, 5.4); s.block(T.paint, WHITE, 66.6, 24, CZ, 0.3, 0.12, 3.4);
    for (const [x, y, v, l] of [[65.2, 19.76, -1.9, 2.4], [65.2, 19.76, 1.9, 2.4], [66.9, 22.1, 0, 0]]) if (l) { s.add('cyl', T.paint, WHITE, x, y, CZ + v, 0.35, 0.3, 0.35); s.add('box', T.paint, WHITE, x, y + 0.3, CZ + v, 0.2, 0.16, l, 0, 0.5 * v, 0); }
    for (const e of [-1, 1]) { s.add('ball', T.paint, WHITE, 66.6, 24.12, CZ + e * 1.4, 0.6, 0.6, 0.6); s.add('cyl', T.metal, STEEL, 66.6, 24.1, CZ + e * 0.7, 0.03, 2.6, 0.03); }
    s.add('ball', T.glow, 0xffffff, 66.6, 26.7, CZ, 0.24, 0.24, 0.24);
    // names: large on both bows, once on the stern
    for (const e of [-1, 1]) name(s, 1.7, WHITE, t => { const x = 122 + e * t, y = 4.1, h = half(x, y), turn = atan2(half(x - 0.5, y) - half(x + 0.5, y), 1), flare = atan2(half(x, y + 0.5) - half(x, y - 0.5), 1); return [x, y, e * (h + 0.03), e > 0 ? turn : PI - turn, flare]; });
    name(s, 0.9, WHITE, t => [-29.08, 4.2, t, -PI / 2, 0]);
    s.meshes = [paint, teak].map(m => ({ position: new Float32Array(m.p), index: new Uint32Array(m.i), tint: new Float32Array(m.t), layer: m.layer, colour: 0 }));
    return s;
  }
  const SHELL = chunk(60, 8, CZ, 105, Infinity, shell, true);

  // ---- Furniture. Each piece gets f = at(...): u to the right, w to the front; pieces against a wall start at w = 0 ----
  const PALE = 0xf0ebe0, LINEN = 0xfaf8f3;
  const K = {
    sofa(f, l = 2.2, c = CREAM, p = TEAL) {
      f('soft', T.fabric, c, 0, 0.1, 0, l, 0.24, 0.95)('soft', T.fabric, c, 0, 0.3, -0.38, l, 0.5, 0.2).solid(0, 0, 0, l, 0.48, 0.95).solid(0, 0.48, -0.38, l, 0.32, 0.2);
      for (const e of [-1, 1]) f('soft', T.fabric, c, e * (l / 2 - 0.1), 0.1, 0, 0.2, 0.52, 0.95);
      const n = max(1, round((l - 0.4) / 0.8)), w = (l - 0.42) / n;
      for (let i = 0; i < n; i++) f('soft', T.fabric, PALE, (i - (n - 1) / 2) * w, 0.32, 0.08, w - 0.02, 0.16, 0.76);
      for (const e of [-1, 1]) f('soft', T.fabric, p, e * (l / 2 - 0.42), 0.47, -0.22, 0.42, 0.4, 0.14, false, -0.25);
    },
    armchair(f, c = TEAL) { f('soft', T.fabric, c, 0, 0.12, 0, 0.82, 0.34, 0.8)('soft', T.fabric, c, 0, 0.4, -0.33, 0.82, 0.48, 0.16)('legs', T.wood, WALNUT, 0, 0, 0, 0.66, 0.13, 0.66).solid(0, 0, 0, 0.82, 0.48, 0.8); for (const e of [-1, 1]) f('soft', T.fabric, c, e * 0.35, 0.36, 0.02, 0.13, 0.26, 0.74); },
    chair(f, c = CREAM, legs = WALNUT) { f('legs', T.wood, legs, 0, 0, 0, 0.46, 0.44, 0.46)('soft', T.fabric, c, 0, 0.42, 0, 0.5, 0.07, 0.5)('soft', T.fabric, c, 0, 0.5, -0.22, 0.48, 0.46, 0.06, false, -0.08).solid(0, 0, 0, 0.46, 0.5, 0.46); },
    stool(f, c = TEAL, h = 0.72) { f('cyl', T.metal, STEEL, 0, 0, 0, 0.4, 0.045, 0.4)('cyl', T.metal, STEEL, 0, 0.03, 0, 0.05, h - 0.1, 0.05)('cyl', T.fabric, c, 0, h - 0.07, 0, 0.38, 0.08, 0.38)('cyl', T.metal, STEEL, 0, 0.24, 0, 0.28, 0.02, 0.28).solid(0, 0, 0, 0.3, h, 0.3); },
    low(f, l = 1.3, w = 0.7, c = WALNUT) { f('soft', T.wood, c, 0, 0.34, 0, l, 0.06, w, true)('box', T.metal, BRASS, 0, 0.02, 0, l * 0.6, 0.32, 0.05)('soft', T.paint, 0x3f6b8c, -l * 0.22, 0.4, 0, 0.3, 0.04, 0.22)('cyl', T.paint, WHITE, l * 0.24, 0.4, 0, 0.14, 0.12, 0.14)('ball', T.grass, PLANT, l * 0.24, 0.48, 0, 0.24, 0.2, 0.24); },
    round(f, d = 0.7, h = 0.74, c = WHITE) { f('cyl', T.metal, STEEL, 0, 0, 0, d * 0.55, 0.045, d * 0.55)('cyl', T.metal, STEEL, 0, 0.03, 0, 0.07, h - 0.07, 0.07)('cyl', T.paint, c, 0, h - 0.05, 0, d, 0.05, d).solid(0, h - 0.06, 0, d * 0.85, 0.06, d * 0.85).solid(0, 0, 0, 0.1, h, 0.1); },
    table(f, l = 2, w = 1, c = WALNUT, h = 0.75) { f('soft', T.wood, c, 0, h - 0.06, 0, l, 0.06, w, true); for (const e of [-1, 1]) f('box', T.wood, c, e * (l / 2 - 0.25), 0, 0, 0.1, h - 0.06, w * 0.7, true); },
    places(f, l, w, h = 0.75) { for (const e of [-1, 1]) for (let u = 0.45 - l / 2; u < l / 2 - 0.3; u += 0.75) f('cyl', T.paint, 0xffffff, u, h, e * (w / 2 - 0.24), 0.27, 0.014, 0.27)('cyl', T.paint, SKY, u, h + 0.014, e * (w / 2 - 0.24), 0.16, 0.012, 0.16)('cyl', T.paint, 0xdfeaf0, u + 0.2, h, e * (w / 2 - 0.42), 0.06, 0.15, 0.06)('box', T.metal, STEEL, u + 0.18, h, e * (w / 2 - 0.2), 0.015, 0.008, 0.2); },
    lamp(f, h = 1.55) { f('cyl', T.metal, BRASS, 0, 0, 0, 0.28, 0.045, 0.28)('cyl', T.metal, BRASS, 0, 0, 0, 0.03, h, 0.03)('cyl', T.glow, LAMP, 0, h - 0.05, 0, 0.36, 0.28, 0.36).solid(0, 0, 0, 0.2, h + 0.2, 0.2); },
    side(f, c = WALNUT) { f('soft', T.wood, c, 0, 0, 0, 0.5, 0.5, 0.42, true)('box', T.metal, BRASS, 0, 0.32, 0.215, 0.18, 0.02, 0.02)('cyl', T.metal, BRASS, 0, 0.5, 0, 0.1, 0.2, 0.1)('cyl', T.glow, LAMP, 0, 0.7, 0, 0.26, 0.2, 0.26); },
    plant(f, h = 1.6, pot = WHITE) { f('cyl', T.paint, pot, 0, 0, 0, 0.46, 0.44, 0.46)('cyl', T.bark, 0x4a3a2a, 0, 0.4, 0, 0.4, 0.05, 0.4)('cyl', T.bark, 0x6a5138, 0, 0.4, 0, 0.06, h - 0.9, 0.06).solid(0, 0, 0, 0.42, h * 0.8, 0.42); for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 0.12 + (i % 3) * 0.1; f('ball', T.grass, i % 2 ? PLANT : 0x628a52, r * cos(a), h - 0.75 + (i % 4) * 0.17, r * sin(a), 0.44, 0.2, 0.3, false, 0.3 * sin(a), 0.4 * cos(a)); } },
    picture(f, w = 1.4, h = 0.9, c = [0x5f8fa8, 0xe0c98f, 0x3d5a73], up = 1.15) { f('box', T.wood, WALNUT, 0, up, 0.025, w, h, 0.04)('box', T.paint, 0xf5f1e8, 0, up + 0.05, 0.04, w - 0.1, h - 0.1, 0.03); c.forEach((k, i) => f('box', T.paint, k, (i - 1) * w * 0.24, up + h * (0.14 + 0.1 * i), 0.052 + 0.004 * i, w * (0.34 - 0.05 * i), h * (0.55 - 0.12 * i), 0.018)); },
    rug(f, l, w, c = SKY, c2 = PALE) { f('box', T.fabric, c, 0, 0.031, 0, l, 0.012, w)('box', T.fabric, c2, 0, 0.036, 0, l - 0.3, 0.013, w - 0.3)('box', T.fabric, c, 0, 0.041, 0, l - 0.5, 0.013, w - 0.5); },
    tv(f, w = 1.7, up = 1, c = SCREEN) { f('soft', T.paint, BLACK, 0, up, 0.05, w, w * 0.57, 0.06)('box', T.glow, c, 0, up + 0.04, 0.075, w - 0.08, w * 0.57 - 0.08, 0.02)('box', T.glow, 0x9ed0dd, -w * 0.12, up + w * 0.2, 0.08, w * 0.5, w * 0.16, 0.02); },
    shelf(f, w = 2, h = 2.2, r = 1, full = 'books', c = WALNUT) { // against a wall
      f('box', T.wood, c, 0, 0, 0.02, w, h, 0.04).solid(0, 0, 0.19, w, h, 0.38);
      for (const e of [-1, 1]) f('box', T.wood, c, e * (w / 2 - 0.02), 0, 0.19, 0.04, h, 0.34);
      const dice = World.rng(r * 77 + 5), n = round(h / 0.42);
      for (let k = 0; k <= n; k++) f('box', T.wood, c, 0, k ? k * (h - 0.03) / n : 0.02, 0.19, w - 0.06, 0.03, 0.34);
      for (let k = 0; k < n; k++) for (let u = 0.08 - w / 2; u < w / 2 - 0.3;) {
        const y = k * (h - 0.03) / n + 0.03;
        if (full === 'books') { const l = 0.18 + dice() * 0.3; if (dice() < 0.82) f('box', T.paint, [BLUE, SAGE, TEAL, 0x8a7a5c, 0xe6dccb, 0x54506e, 0x3b3f45][floor(dice() * 7)], u + l / 2, y, 0.17, l - 0.015, 0.2 + dice() * 0.1, 0.2); else f('cyl', T.paint, BRASS, u + l / 2, y, 0.19, 0.12, 0.2, 0.12); u += l; }
        else if (full === 'bottles') { f('cyl', T.paint, [0x2f5a3c, 0x7a6a2c, 0xdfeaf0, 0x3a2a22, 0x3f7f86][floor(dice() * 5)], u + 0.08, y, 0.19, 0.08, 0.2 + dice() * 0.08, 0.08); u += 0.15; }
        else { f('soft', T.fabric, [0xffffff, SKY, SAND][floor(dice() * 3)], u + 0.2, y, 0.19, 0.36, 0.1 + dice() * 0.16, 0.28); u += 0.42; }
      }
    },
    bed(f, w = 1.9, c = BLUE) { // the headboard at w = 0
      f('soft', T.fabric, SAND, 0, 0, 0.06, w + 0.5, 1.15, 0.12, true)('box', T.wood, WALNUT, 0, 0.05, 1.12, w, 0.2, 2.06)('soft', T.fabric, LINEN, 0, 0.24, 1.13, w - 0.04, 0.24, 2.04)('soft', T.fabric, LINEN, 0, 0.3, 1.36, w + 0.06, 0.21, 1.62)('soft', T.fabric, c, 0, 0.32, 1.84, w + 0.09, 0.21, 0.6).solid(0, 0, 1.12, w, 0.5, 2.06);
      for (const e of w > 1.3 ? [-1, 1] : [0]) f('soft', T.fabric, 0xffffff, e * w * 0.24, 0.47, 0.42, min(0.72, w * 0.8), 0.15, 0.46, false, -0.2)('soft', T.fabric, c, e * w * 0.2, 0.52, 0.66, 0.4, 0.3, 0.12, false, -0.35);
    },
    bunk(f, c = BLUE) { for (const y of [0.3, 1.45]) f('box', T.wood, MAPLE, 0, y, 1.02, 0.94, 0.12, 2.04)('soft', T.fabric, LINEN, 0, y + 0.12, 1.02, 0.88, 0.14, 1.98)('soft', T.fabric, c, 0, y + 0.18, 1.25, 0.91, 0.12, 1.5)('soft', T.fabric, 0xffffff, 0, y + 0.24, 0.28, 0.6, 0.1, 0.36).solid(0, y, 1.02, 0.94, 0.3, 2.04); for (const u of [-0.45, 0.45]) for (const w of [0.03, 2.01]) f('box', T.wood, MAPLE, u, 0, w, 0.05, 2, 0.05); for (let k = 0; k < 5; k++) f('box', T.metal, STEEL, 0.5, 0.3 + k * 0.3, 1.8, 0.03, 0.03, 0.36); },
    closet(f, w = 1.8, c = PALE, h = 2.3) { f('box', T.wood, c, 0, 0, 0.3, w, h, 0.6, true); const n = round(w / 0.55); for (let i = 0; i < n; i++) f('box', T.wood, c, (i - (n - 1) / 2) * w / n, 0.06, 0.605, w / n - 0.02, h - 0.12, 0.02)('box', T.metal, BRASS, (i - (n - 1) / 2) * w / n + (i % 2 ? -1 : 1) * (w / n / 2 - 0.06), 1, 0.625, 0.02, 0.3, 0.02); },
    desk(f, w = 1.6, c = WALNUT, on = true) { f('soft', T.wood, c, 0, 0.7, 0.35, w, 0.05, 0.7, true); for (const e of [-1, 1]) f('box', T.wood, c, e * (w / 2 - 0.05), 0, 0.35, 0.06, 0.7, 0.64, true); f('box', T.wood, c, w / 2 - 0.3, 0.4, 0.35, 0.44, 0.3, 0.6); if (on) f('soft', T.paint, BLACK, 0, 0.95, 0.12, 0.62, 0.38, 0.03)('box', T.glow, SCREEN, 0, 0.97, 0.14, 0.58, 0.34, 0.01)('cyl', T.metal, STEEL, 0, 0.75, 0.12, 0.04, 0.24, 0.04)('box', T.paint, DARK, 0, 0.75, 0.42, 0.42, 0.02, 0.14)('cyl', T.paint, WHITE, -w / 2 + 0.25, 0.75, 0.3, 0.08, 0.1, 0.08); },
    wc(f) { f('soft', T.paint, 0xffffff, 0, 0, 0.36, 0.36, 0.4, 0.52, true)('soft', T.paint, 0xffffff, 0, 0.4, 0.38, 0.38, 0.03, 0.5)('box', T.paint, 0xffffff, 0, 0, 0.09, 0.42, 1, 0.18, true)('box', T.metal, STEEL, 0, 0.8, 0.19, 0.2, 0.1, 0.01)('cyl', T.fabric, 0xffffff, 0.34, 0.62, 0.08, 0.1, 0.1, 0.1); },
    basin(f, w = 1.2, n = 1) { f('soft', T.wood, WALNUT, 0, 0.35, 0.26, w, 0.42, 0.5, true)('soft', T.paint, WHITE, 0, 0.77, 0.27, w + 0.03, 0.05, 0.54)('box', T.metal, 0xdfe9ee, 0, 1.15, 0.03, w, 0.9, 0.02)('box', T.glow, LAMP, 0, 2.08, 0.05, w, 0.04, 0.05); for (let i = 0; i < n; i++) { const u = (i - (n - 1) / 2) * w / n; f('cyl', T.paint, 0xffffff, u, 0.82, 0.28, 0.38, 0.11, 0.38)('cyl', T.paint, 0xcfd6d8, u, 0.925, 0.28, 0.32, 0.013, 0.32)('box', T.metal, STEEL, u, 0.82, 0.06, 0.03, 0.26, 0.03)('box', T.metal, STEEL, u, 1.06, 0.13, 0.03, 0.02, 0.16); } f('soft', T.fabric, SKY, w / 2 - 0.12, 0.82, 0.42, 0.18, 0.06, 0.14); },
    shower(f, w = 1.2, d = 1) { f('box', T.paint, 0xe4e6e4, 0, 0.03, d / 2, w, 0.04, d)('box', T.metal, STEEL, 0, 1, 0.03, 0.03, 1.1, 0.03)('box', T.metal, STEEL, 0, 2.1, 0.2, 0.03, 0.03, 0.36)('cyl', T.metal, STEEL, 0, 2.06, 0.38, 0.26, 0.03, 0.26).pane(0xa9c4cc, 0, 0.05, d, w, 2, 0.02).solid(0, 0.05, d, w, 2, 0.04); f('box', T.metal, STEEL, w / 2, 0.05, d, 0.03, 2, 0.03); },
    tub(f, l = 1.8) { f('soft', T.paint, 0xffffff, 0, 0.02, 0.45, l, 0.56, 0.86, true)('soft', T.paint, 0xe8eceb, 0, 0.575, 0.45, l - 0.14, 0.012, 0.72)('box', T.glow, 0x86c8d2, 0, 0.582, 0.45, l - 0.24, 0.01, 0.62)('cyl', T.metal, STEEL, -l / 2 + 0.2, 0.58, 0.06, 0.03, 0.24, 0.03)('box', T.metal, STEEL, -l / 2 + 0.2, 0.8, 0.14, 0.03, 0.02, 0.18); for (let i = 0; i < 7; i++) f('ball', T.paint, 0xffffff, l * (0.05 + 0.055 * i), 0.55, 0.45 + 0.18 * sin(i * 2), 0.2, 0.1, 0.18); },
    counter(f, l = 2, c = PALE, top = 0x3b3f45, kind = '') { // a stretch of kitchen against a wall
      f('box', T.paint, c, 0, 0.08, 0.31, l, 0.8, 0.6).solid(0, 0, 0.31, l, 0.93, 0.62)('box', T.paint, DARK, 0, 0, 0.28, l, 0.08, 0.5)('box', T.paint, top, 0, 0.88, 0.32, l + 0.01, 0.045, 0.64);
      const n = max(1, round(l / 0.6)); for (let i = 0; i < n; i++) f('box', T.paint, c, (i - (n - 1) / 2) * l / n, 0.1, 0.615, l / n - 0.015, 0.76, 0.02)('box', T.metal, STEEL, (i - (n - 1) / 2) * l / n, 0.78, 0.635, l / n * 0.6, 0.02, 0.02);
      if (kind === 'hob') { f('box', T.paint, BLACK, 0, 0.925, 0.32, 0.9, 0.012, 0.52); for (const u of [-0.24, 0.24]) for (const w of [0.2, 0.44]) f('cyl', T.metal, GREY, u, 0.937, w, 0.18, 0.015, 0.18); f('cyl', T.metal, STEEL, -0.24, 0.95, 0.2, 0.24, 0.16, 0.24)('cyl', T.metal, DARK, 0.24, 0.95, 0.44, 0.26, 0.05, 0.26); }
      if (kind === 'sink') f('box', T.metal, 0x9aa2a6, 0, 0.927, 0.32, 0.8, 0.004, 0.44)('box', T.metal, DARK, 0, 0.93, 0.32, 0.72, 0.003, 0.36)('cyl', T.metal, STEEL, 0, 0.925, 0.07, 0.03, 0.32, 0.03)('box', T.metal, STEEL, 0, 1.23, 0.16, 0.03, 0.03, 0.2);
      if (kind === 'coffee') f('soft', T.metal, STEEL, 0, 0.925, 0.3, 0.6, 0.42, 0.44)('box', T.paint, BLACK, 0, 1.02, 0.525, 0.5, 0.14, 0.01)('cyl', T.paint, WHITE, 0.45, 0.925, 0.36, 0.09, 0.1, 0.09)('cyl', T.paint, WHITE, 0.58, 0.925, 0.28, 0.09, 0.1, 0.09);
    },
    fridge(f, c = STEEL) { f('soft', T.metal, c, 0, 0.05, 0.36, 0.9, 2.05, 0.7, true); for (const e of [-1, 1]) f('box', T.metal, c, e * 0.225, 0.08, 0.715, 0.43, 1.98, 0.02)('box', T.metal, DARK, e * 0.05, 0.9, 0.74, 0.025, 0.5, 0.025); },
    oven(f) { f('box', T.metal, STEEL, 0, 0.05, 0.34, 0.8, 2.05, 0.66, true); for (const y of [0.5, 1.15]) f('box', T.paint, BLACK, 0, y, 0.68, 0.66, 0.5, 0.02)('box', T.metal, 0xe6e6e6, 0, y + 0.43, 0.7, 0.56, 0.025, 0.03); f('box', T.glow, 0x9fd6b0, 0, 1.75, 0.68, 0.2, 0.06, 0.01); },
    bar(f, l = 5, c = WALNUT, stools = TEAL) { // counter; the guests sit on the side of +w, the shelf stands behind
      f('box', T.wood, c, 0, 0, 0, l, 1.02, 0.5, true)('soft', T.paint, 0xf0eee8, 0, 1.02, 0.08, l + 0.2, 0.06, 0.76)('box', T.glow, LAMP, 0, 0.94, 0.27, l - 0.1, 0.03, 0.03).solid(0, 1.02, 0.08, l + 0.2, 0.06, 0.76); for (let u = 0.35 - l / 2; u < l / 2; u += 0.5) f('box', T.metal, BRASS, u, 0.1, 0.255, 0.03, 0.8, 0.02);
      for (let u = 0.6 - l / 2; u < l / 2 - 0.3; u += 0.95) K.stool(f.sub(u, 0.95), stools); for (let i = 0; i < 6; i++) f('cyl', T.paint, [0xdfeaf0, 0x86c8a0, 0xe6d27a][i % 3], (i - 2.5) * l / 7, 1.08, 0.1 + 0.1 * (i % 2), 0.07, 0.15, 0.07);
    },
    lounger(f, c = 0xf7f5ef, towel = SKY) { // the feet towards +w, top at half a metre
      f('legs', T.wood, TEAK, 0, 0, 0, 0.62, 0.32, 1.8)('box', T.wood, TEAK, 0, 0.3, 0.2, 0.7, 0.06, 1.5)('soft', T.fabric, c, 0, 0.36, 0.28, 0.66, 0.13, 1.32)('soft', T.fabric, c, 0, 0.47, -0.66, 0.66, 0.12, 0.72, false, 0.42)('soft', T.fabric, towel, 0, 0.485, 0.7, 0.6, 0.02, 0.44)('soft', T.fabric, towel, 0, 0.66, -0.78, 0.44, 0.09, 0.2, false, 0.42).solid(0, 0, 0.1, 0.66, 0.49, 1.7);
    },
    parasol(f, c = WHITE, d = 3) { f('cyl', T.paint, STONE, 0, 0, 0, 0.6, 0.1, 0.6)('cyl', T.wood, TEAK, 0, 0.1, 0, 0.06, 2.5, 0.06)('cone', T.plain, c, 0, 2.22, 0, d, 0.5, d)('ball', T.wood, TEAK, 0, 2.66, 0, 0.1, 0.12, 0.1).solid(0, 0, 0, 0.12, 2.5, 0.12).solid(0, 2.25, 0, d * 0.75, 0.3, d * 0.75); },
    helm(f, c = DARK) { f('cyl', T.metal, STEEL, 0, 0, 0, 0.5, 0.05, 0.5)('cyl', T.metal, STEEL, 0, 0.05, 0, 0.12, 0.4, 0.12)('soft', T.fabric, c, 0, 0.4, 0, 0.6, 0.14, 0.58)('soft', T.fabric, c, 0, 0.52, -0.26, 0.58, 0.85, 0.12).solid(0, 0, 0, 0.6, 0.54, 0.6); for (const e of [-1, 1]) f('soft', T.fabric, BLACK, e * 0.33, 0.7, 0.02, 0.08, 0.05, 0.44); },
    speaker(f, h = 1.7) { f('soft', T.paint, BLACK, 0, 0, 0, 0.6, h, 0.5, true); for (const y of [h * 0.3, h * 0.65]) f('cyl', T.metal, GREY, 0, y - 0.01, 0.25, 0.42, 0.02, 0.42, false, PI / 2)('ball', T.paint, DARK, 0, y - 0.07, 0.25, 0.16, 0.16, 0.08); },
    ski(f, c = 0xf5f5f2, c2 = TEAL) { // a jet ski, the bow at +w; the bottom at h = 0
      f('soft', T.paint, DARK, 0, 0.1, -0.1, 0.94, 0.3, 2.5)('soft', T.paint, c, 0, 0.32, -0.25, 1.06, 0.2, 2.6)('prism', T.paint, c, 0, 0.09, 1.38, 1.05, 0.78, 0.2, false, PI / 2 - 0.12)('prism', T.paint, DARK, 0, -0.09, 1.35, 0.92, 0.7, 0.26, false, PI / 2 - 0.2)('prism', T.paint, c2, 0, 0.29, 1.32, 0.7, 0.56, 0.2, false, PI / 2 + 0.12)('soft', T.fabric, c2, 0, 0.8, -0.72, 0.3, 0.09, 0.5)('soft', T.paint, c2, 0, 0.6, -1.2, 0.4, 0.16, 0.14)('soft', T.paint, c2, 0, 0.46, 0.62, 0.72, 0.28, 1.1, false, 0.18)('soft', T.paint, c, 0, 0.5, -0.55, 0.52, 0.24, 1.5)('soft', T.fabric, BLACK, 0, 0.7, -0.6, 0.44, 0.15, 1.35)('box', T.metal, DARK, 0, 0.86, 0.36, 0.78, 0.05, 0.05)('soft', T.paint, c2, 0, 0.72, 0.42, 0.34, 0.18, 0.3, false, 0.5)('box', T.glow, SCREEN, 0, 0.87, 0.4, 0.14, 0.04, 0.12);
      for (const e of [-1, 1]) f('box', T.paint, c2, e * 0.535, 0.36, -0.2, 0.012, 0.1, 1.9)('cyl', T.fabric, BLACK, e * 0.42, 0.79, 0.36, 0.05, 0.16, 0.05, false, 0, PI / 2);
    },
  };
  // Hoop with an open ring and a net; f stands on the floor under the board, the ring hangs out to +w. The boards rest on a post behind the line
  function hoop(f) {
    f('box', T.paint, DARK, 0, 0, -1.5, 0.24, 3.1, 0.3, true)('box', T.paint, DARK, 0, 3, -0.75, 0.14, 0.14, 1.5, true)('soft', T.fabric, BLUE, 0, 0.1, -1.36, 0.44, 1.7, 0.14)('box', T.paint, 0xffffff, 0, 2.9, 0, 1.8, 1.05, 0.05, true)('box', T.paint, DARK, 0, 3, 0.03, 0.6, 0.04, 0.012)('box', T.paint, DARK, 0, 3.42, 0.03, 0.6, 0.04, 0.012);
    for (const e of [-1, 1]) f('box', T.paint, DARK, e * 0.28, 3, 0.03, 0.04, 0.46, 0.012)('box', T.paint, DARK, e * 0.88, 2.9, 0.03, 0.04, 1.05, 0.012);
    f('box', T.metal, BRASS, 0, 3.03, 0.09, 0.12, 0.03, 0.18);
    for (let i = 0; i < 16; i++) {
      const a = i * PI / 8, p = (r, b) => [r * cos(b), 0.41 + r * sin(b)], [u, w] = p(0.232, a), g = f.sub(u, w, 0);
      g('box', T.metal, BRASS, 0, 3.035, 0, 0.022, 0.022, 0.022); const r = f.sub(0, 0.41, -a * 2 / PI + 1); r('box', T.metal, BRASS, 0, 3.035, 0.232, 0.096, 0.024, 0.024);
      for (const lean of [-1, 1]) r('box', T.fabric, 0xffffff, 0.025 * lean, 2.62, 0.195, 0.012, 0.43, 0.012, false, 0.2, lean * 0.24);
    }
    for (const e of [-1, 1]) f.solid(e * 0.27, 3.02, 0.41, 0.05, 0.05, 0.46).solid(0, 3.02, 0.41 + e * 0.27, 0.5, 0.05, 0.05);
  }

  // ---- Outside: rails, stairs, pool, court, helipad, boats. One chunk per part of a deck ----
  // still water, drawn in live(): x, y, v, length, width; the round ones bubble
  const WATERS = [[-12, 5.68, 0, 16, 8], [49, SUN + 0.68, 0, 3.96, 3.96, true], [111.4, D2 + 0.68, 0, 2.96, 2.96, true]];
  const AWAY = 260; // metres at which the outside details appear
  const mid = (o, d) => offset(loopOf(o), d);
  function edgeRail(s, y, o, [lv, hw]) { // along the whole edge, open where the outside stairs arrive
    const loop = mid(o, -0.12), x = loop[0][0], from = lv + hw, k = loop.findIndex(p => p[1] >= from + 0.05), half = loop.slice(k, loop.findIndex((p, i) => i > k && p[1] <= 0.02));
    half.unshift([half[0][0] - 0.02, from]);
    const last = half.at(-1), other = half.map(([a, v]) => [a, -v]).reverse();
    rail(s, [...half, ...other], y); if (last[1] < 0.1) return;
    if (lv - hw > 0.3) rail(s, [[x, hw - lv], [x, lv - hw]], y);
  }
  function stairs(s, y, [v, hw, x], back) { // from the deck below up to the landing at x
    for (const e of [-1, 1]) {
      flight(s, x - 16 * back, y - H, e * v, hw * 2, 16, H / 16, back);
      for (const w of [v - hw - 0.03, v + hw + 0.03]) { for (const h of [0.55, 1]) beam(s, T.metal, STEEL, [x - 16 * back, y - H + h, e * w], [x, y + h, e * w], 0.04, h === 1); for (let i = 0; i <= 4; i++) s.add('cyl', T.metal, STEEL, x - (16 - i * 4) * back, y - H + i * H / 4, CZ + e * w, 0.045, 1, 0.045); }
    }
  }
  const downlights = (s, y, x0, x1, vs, gap = 3) => { for (let x = x0; x <= x1; x += gap) for (const v of vs) for (const e of v ? [-1, 1] : [1]) s.add('cyl', T.glow, LAMP, x, y, CZ + e * v, 0.18, 0.035, 0.18); };
  const ring = (s, x, y, v, r, thick, h, tex, colour, n = 20, solid = true) => { for (let i = 0; i < n; i++) { const a = i * 2 * PI / n; s[solid ? 'block' : 'add'](...(solid ? [] : ['box']), tex, colour, x + r * sin(a), y, CZ + v + r * cos(a), 2 * (r + thick / 2) * Math.tan(PI / n) + 0.01, h, thick, ...(solid ? [a] : [0, a, 0])); } };
  function spa(s, x, y, v, r) { // round whirlpool: people sit at y + 0.42, water at y + 0.68
    ring(s, x, y, v, r, 0.3, 0.8, T.tile, 0xeef2f0); ring(s, x, y + 0.8, v, r, 0.44, 0.05, T.wood, TEAK, 20, false);
    s.add('cyl', T.tile, AQUA, x, y + 0.004, CZ + v, r * 2, 0.24, r * 2); s.solid(x, y, CZ + v, r * 1.9, 0.6, r * 1.9);
    for (let i = 0; i < 3; i++) s.block(T.wood, TEAK, x - r - 0.35 - i * 0.28, y, CZ + v, 0.28, 0.6 - i * 0.2, 1.5);
  }
  const cushions = (f, l, w, c = 0xf4f0e6, p = SKY) => { f('box', T.wood, TEAK, 0, 0, 0, l, 0.18, w)('soft', T.fabric, c, 0, 0.17, 0, l - 0.06, 0.24, w - 0.06).solid(0, 0, 0, l, 0.4, w); for (let u = 0.4 - l / 2; u < l / 2 - 0.2; u += 0.62) f('soft', T.fabric, p, u, 0.42, 0.24 - w / 2, 0.5, 0.42, 0.16, false, -0.3); };
  const ringBuoy = f => { for (let i = 0; i < 10; i++) { const a = i * PI / 5; f('soft', T.paint, i % 5 ? 0xffffff : NAVY, 0.27 * sin(a), 0.27 * cos(a), 0.06, 0.2, 0.1, 0.08, false, 0, -a); } };

  chunk(-20, 4, CZ, 26, AWAY, () => { // stern: dock, pool deck, slide
    const s = sheet();
    // floating dock for the jet skis, moored to the platform
    for (let i = 0; i < 5; i++) { put(s, T.plain, 0xe9ecec, -41.15, -39.62, -12.4 + i * 5, -7.6 + i * 5, -1.8, -1.27); put(s, T.wood, TEAK, -41.1, -39.67, -12.35 + i * 5, -7.65 + i * 5, -1.27, -1.23, false); for (const v of [-12, -8]) s.add('cyl', T.metal, STEEL, -40.95, -1.27, CZ + v + i * 5, 0.09, 0.2, 0.09); }
    for (const e of [-1, 1]) { s.pole(T.metal, STEEL, -39.3, -0.9, CZ + e * 11.4, 0.06, 1.1); for (const h of [0.5, 1.05]) beam(s, T.metal, STEEL, [-39.3, h - 0.9, e * 11.4], [-37.5, h - 0.9, e * 11.4], 0.04); K.lounger(at(s, -34, -0.9, e * 8, 3)); K.lounger(at(s, -34, -0.9, e * 6.8, 3)); ringBuoy(at(s, -28.95, 1.6, e * 7.8, 3)); }
    K.parasol(at(s, -33.6, -0.9, 7.4)); K.parasol(at(s, -33.6, -0.9, -7.4)); for (let i = 0; i < 4; i++) { const f = at(s, -30.6 - i * 0.12, -0.9, -8.6, 3); f('soft', T.paint, [WHITE, TEAL, SKY, 0xe3c65b][i], 0, 0.02, 0, 0.7, 2.6, 0.08, false, -0.12); }
    for (const e of [-1, 1]) { for (const w of [9.05, 11.55]) { for (const h of [0.55, 1.02]) beam(s, T.metal, STEEL, [-37.4, h - 0.72, e * w], [-27.05, h + 5.85, e * w], 0.045, h > 1); for (let i = 0; i < 6; i++) s.add('cyl', T.metal, STEEL, -37.4 + i * 2.07, -0.8 + i * 1.31, CZ + e * w, 0.045, 1.08, 0.045); } }
    rail(s, [[-26.9, -8.9], [-26.9, 8.9]], M);
    // ensign: the flag itself waves in live()
    beam(s, T.paint, WHITE, [-27.1, 6.4, 0], [-28.5, 10.2, 0], 0.09, true); s.add('ball', T.metal, BRASS, -28.53, 10.18, CZ, 0.18, 0.18, 0.18);
    // pool: basin, white edge, ladders, lamps under water
    const [x0, x1, v0, v1] = POOL, top = M + 0.1;
    put(s, T.tile, 0x9fdde2, x0 - 0.2, x1 + 0.2, v0 - 0.2, v1 + 0.2, 4.2, 4.35);
    for (const [a, b, c, d] of [[x0 - 0.2, x0, v0 - 0.2, v1 + 0.2], [x1, x1 + 0.2, v0 - 0.2, v1 + 0.2], [x0, x1, v0 - 0.2, v0], [x0, x1, v1, v1 + 0.2]]) put(s, T.tile, 0xbfe8ea, a, b, c, d, 4.2, M - 0.01);
    for (const [a, b, c, d] of [[x0 - 0.5, x0 + 0.04, v0 - 0.5, v1 + 0.5], [x1 - 0.04, x1 + 0.5, v0 - 0.5, v1 + 0.5], [x0 + 0.04, x1 - 0.04, v0 - 0.5, v0 + 0.04], [x0 + 0.04, x1 - 0.04, v1 - 0.04, v1 + 0.5]]) put(s, T.paint, 0xf3f1ea, a, b, c, d, M - 0.02, top);
    s.solid((x0 + x1) / 2, 4.4, CZ, x1 - x0, 1.2, v1 - v0); // the water: whoever lands on it is wet (World.inPool)
    for (let i = 0; i < 4; i++) for (const v of [v0 + 0.01, v1 - 0.03]) s.add('box', T.glow, 0xd5fbff, x0 + 2 + i * 4, 4.9, CZ + v, 0.3, 0.2, 0.03);
    for (const x of [x0 + 0.05, x1 - 0.05]) for (const d of [-0.3, 0.3]) { const o = x < -10 ? -0.35 : 0.35; for (const t of [0, o]) s.add('cyl', T.metal, STEEL, x + t, t ? top : 5, CZ + 2.6 + d, 0.045, t ? 0.75 : 1.65, 0.045); beam(s, T.metal, STEEL, [x, 6.64, 2.6 + d], [x + o, 6.64, 2.6 + d], 0.045); }
    // sun beds on both sides, two and two under a parasol
    for (const e of [-1, 1]) for (let i = 0; i < 4; i++) { const x = -18.2 + i * 4.1; for (const d of [-0.75, 0.75]) K.lounger(at(s, x + d, M, e * 6.6, e > 0 ? 2 : 0), i % 2 ? CREAM : 0xf7f5ef, i % 2 ? TEAL : SKY); K.parasol(at(s, x, M, e * 8), i % 2 ? CREAM : WHITE); K.low(at(s, x, M, e * 6.9, 1), 0.5, 0.4, TEAK); }
    for (const e of [-1, 1]) for (const x of [-25.6, -2.6]) if (x < -9) K.plant(at(s, x, M, e * 4.6), 1.7); // corners of the pool deck
    cushions(at(s, -23.8, M, 0, 1), 6, 1.9, 0xf4f0e6, TEAL);
    // slide from the south bulwark into the sea
    for (let i = 0; i < 6; i++) put(s, T.wood, TEAK, -17 + i * 0.32, -16.68 + i * 0.32, 11.9, 12.85, M + i * 0.2, M + 0.2 + i * 0.2);
    put(s, T.wood, TEAK, -15.08, -12.9, 11.9, 13.4, M + 1.1, M + 1.24); for (const x of [-15, -13]) for (const v of [12, 12.9]) s.pole(T.metal, STEEL, x, M, CZ + v, 0.08, 1.1);
    rail(s, [[-15.05, 11.93], [-12.93, 11.93], [-12.93, 13.3]], M + 1.24, { gap: 1 });
    const path = [[7.02, 13.1], [6.2, 14.6], [4.4, 16.6], [2.4, 18.4], [0.6, 20.2], [-0.8, 22], [-1.35, 23.6], [-1.42, 25.2]];
    for (let i = 1; i < path.length; i++) { const [a, b] = [path[i - 1], path[i]]; beam(s, T.fabric, i % 2 ? WHITE : TEAL, [-14, a[0] - 0.2, a[1] - 0.06], [-14, b[0] - 0.2, b[1] + 0.06], 1.5, true, 0.42, 'soft'); for (const e of [-1, 1]) beam(s, T.fabric, i % 2 ? TEAL : WHITE, [-14 + e * 0.86, a[0] + 0.05, a[1] - 0.06], [-14 + e * 0.86, b[0] + 0.05, b[1] + 0.06], 0.46, true, 0.72, 'soft'); }
    for (const e of [-1, 1]) { s.block(T.fabric, WHITE, -14 + e * 1.1, -1.9, CZ + 24, 0.7, 0.75, 3.6); beam(s, T.fabric, 0xe9ecec, [-14 + e * 0.6, 3.9, 16.7], [-14 + e * 0.6, 1.2, 13.35], 0.36, false, 0.36, 'soft'); }
    return s;
  }, true);

  chunk(6, 7, CZ, 18, AWAY, () => { // the covered part between pool and saloon, and the stairs up
    const s = sheet(); stairs(s, D2, LAND[D2], 0.2875);
    downlights(s, 8.255, 4, 10, [2.5, 7.5, 11.4]);
    K.bar(at(s, 6, M, -9.4, 0), 5, WALNUT, CREAM); { const f = at(s, 6, M, -11.5, 0); f('soft', T.wood, WALNUT, 0, 0, 0, 4.4, 0.95, 0.5, true)('box', T.glow, LAMP, 0, 0.9, 0.255, 4.2, 0.03, 0.02); for (let i = 0; i < 12; i++) f('cyl', T.paint, [0x2f5a3c, 0xdfeaf0, 0xe3c65b, 0x3f7f86][i % 4], -1.9 + i * 0.34, 0.95, 0, 0.09, 0.26, 0.09); f('soft', T.metal, STEEL, 0, 0.95, 0, 0.01, 0.01, 0.01); }
    K.sofa(at(s, 6.2, M, 10.6, 2), 3.4, 0xf0ece2, SKY); K.sofa(at(s, 3.6, M, 9, 1), 2.2, 0xf0ece2, SKY); K.low(at(s, 6.1, M, 9), 1.4, 0.8, TEAK); K.armchair(at(s, 8.6, M, 9, 3), SKY);
    for (const e of [-1, 1]) K.plant(at(s, 9.4, M, e * 6), 1.9);
    return s;
  }, true);

  for (const [x, r] of [[31, 24], [79, 26]]) chunk(x, 6.5, CZ, r, AWAY, () => { // side decks of M: lamps, life rings, bollards
    const s = sheet(), fore = x > 50;
    downlights(s, 8.255, fore ? 56 : 12, fore ? 104 : 53, [11.6]);
    for (const e of [-1, 1]) for (const p of fore ? [58, 74, 96] : [16, 38]) { ringBuoy(at(s, p, M + 1, e * 10.62, e > 0 ? 0 : 2)); const f = at(s, p + 2.4, M, e * 12.75, e > 0 ? 2 : 0); f('cyl', T.metal, STEEL, -0.2, 0, 0, 0.16, 0.36, 0.16, true)('cyl', T.metal, STEEL, 0.2, 0, 0, 0.16, 0.36, 0.16, true)('box', T.metal, STEEL, 0, 0.2, 0, 0.62, 0.06, 0.08); }
    if (!fore) { // the open sides of the garage: rubber edge and lamps
      for (const e of [-1, 1]) for (const p of [24, 28, 32]) s.add('box', T.glow, LAMP, p, 4.56, CZ + e * 12.7, 0.8, 0.03, 0.1);
    }
    return s;
  }, true);

  chunk(128, 7.5, CZ, 32, AWAY, () => { // foredeck: basketball court, windlasses, anchors
    const s = sheet(), y = M, line = (x0, x1, v0, v1) => put(s, T.paint, 0xffffff, x0, x1, v0, v1, y + 0.025, y + 0.042, false);
    put(s, T.paint, 0x2f6f9a, 118.2, 136.8, -5.4, 5.4, y - 0.01, y + 0.025, false); for (const [a, b] of [[118.5, 122.9], [131.1, 135.5 + 1]]) put(s, T.paint, 0x55a0b8, a, b, -1.8, 1.8, y + 0.02, y + 0.033, false);
    line(118.5, 136.5, -5, -4.93); line(118.5, 136.5, 4.93, 5); line(118.5, 118.57, -5, 5); line(136.43, 136.5, -5, 5); line(127.465, 127.535, -5, 5);
    for (const [a, b] of [[118.5, 122.9], [132.1, 136.5]]) { for (const e of [-1, 1]) line(a, b, e * 1.8 - 0.035, e * 1.8 + 0.035); const x = a < 125 ? b : a; line(x - 0.035, x + 0.035, -1.8, 1.8); }
    const arc = (cx, r, from, to, n) => { for (let i = 0; i < n; i++) { const a = lerp(from, to, (i + 0.5) / n); s.add('box', T.paint, 0xffffff, cx + r * cos(a), y + 0.027, CZ + r * sin(a), 0.07, 0.017, abs(to - from) * r / n + 0.02, 0, -a, 0); } };
    arc(127.5, 1.6, 0, 2 * PI, 28); arc(122.9, 1.6, -PI / 2, PI / 2, 14); arc(132.1, 1.6, PI / 2, PI * 1.5, 14); arc(120.1, 4.4, -PI / 2, PI / 2, 26); arc(134.9, 4.4, PI / 2, PI * 1.5, 26);
    hoop(at(s, 119.7, y, 0, 1)); hoop(at(s, 135.3, y, 0, 3));
    // net on posts; open to the house side (x 117.6) and with two gaps beside the middle line
    const net = (a, b, high) => { const long = hypot(b[0] - a[0], b[1] - a[1]), n = round(long / 0.5), m = round(high / 0.28), yaw = atan2(a[1] - b[1], b[0] - a[0]), cx = (a[0] + b[0]) / 2, cz = CZ + (a[1] + b[1]) / 2; for (let k = 1; k < n; k++) s.add('box', T.plain, 0xf4f4f0, lerp(a[0], b[0], k / n), y + 0.1, CZ + lerp(a[1], b[1], k / n), 0.014, high - 0.1, 0.014, 0, yaw, 0); for (let k = 0; k <= m; k++) s.add('box', T.plain, 0xf4f4f0, cx, y + 0.1 + (high - 0.12) * k / m, cz, long, k % m ? 0.014 : 0.03, 0.014, 0, yaw, 0); s.solid(cx, y, cz, long, high, 0.08, yaw); for (const p of [a, b]) s.pole(T.paint, WHITE, p[0], y, CZ + p[1], 0.09, high + 0.08); };
    for (const e of [-1, 1]) { net([118, e * 5.7], [126.2, e * 5.7], 3); net([128.8, e * 5.7], [137, e * 5.7], 3); } net([137, -5.7], [137, 5.7], 4.4); for (const e of [-1, 1]) net([118, e * 1.6], [118, e * 5.7], 4.4);
    for (const e of [-1, 1]) { cushions(at(s, 123, y, e * 7.7, e > 0 ? 2 : 0), 3, 0.8, CREAM, TEAL); K.low(at(s, 125.2, y, e * 7.7), 0.6, 0.6, TEAK); }
    { const f = at(s, 127.5, y, -7.6); f('box', T.metal, STEEL, 0, 0.1, 0, 0.9, 0.05, 0.5, true); for (const u of [-0.26, 0, 0.26]) f('ball', T.paint, 0x9a6b3f, u, 0.15, 0, 0.24, 0.24, 0.24); for (const u of [-0.43, 0.43]) for (const w of [-0.23, 0.23]) f('box', T.metal, STEEL, u, 0, w, 0.03, 0.75, 0.03); }
    // anchor gear
    for (const e of [-1, 1]) {
      const f = at(s, 143, y, e * 1.7); f('box', T.paint, WHITE, 0, 0, 0, 1.5, 0.16, 1.1, true)('soft', T.paint, WHITE, -0.45, 0.16, 0, 0.5, 0.8, 0.8, true)('cyl', T.metal, STEEL, 0.25, 0.55, -0.55, 0.62, 0.5, 0.62, false, PI / 2)('cyl', T.metal, GREY, 0.25, 0.33, 0.05, 0.9, 0.4, 0.9, false, PI / 2).solid(0.25, 0.16, 0, 0.8, 0.9, 1);
      for (let i = 0; i < 14; i++) s.add('box', T.metal, GREY, 144.2 + i * 0.3, y + 0.1 + (i < 1 ? 0.2 : 0), CZ + e * (1.7 - i * 0.03), 0.28, i % 2 ? 0.16 : 0.05, i % 2 ? 0.05 : 0.16); s.pole(T.metal, GREY, 148.6, y, CZ + e * 1.3, 0.5, 0.3);
      for (const x of [140, 149.6]) for (const d of [-0.25, 0.25]) s.pole(T.metal, STEEL, x + d, y, CZ + e * (half(x, M) - 0.75), 0.24, 0.5);
      put(s, T.paint, WHITE, 139.4, 140.6, e * 1.5 - 0.6, e * 1.5 + 0.6, y, y + 0.22); s.add('cyl', T.metal, STEEL, 140, y + 0.22, CZ + e * 1.5, 0.7, 0.04, 0.7);
      // anchor in its pocket on the bow
      const X = 144.5, Y = 3.4, h = half(X, Y), turn = atan2(half(X - 0.5, Y) - half(X + 0.5, Y), 1), flare = atan2(half(X, Y + 0.5) - half(X, Y - 0.5), 1), yaw = e > 0 ? turn : PI - turn;
      const on = (shape, tex, colour, u, up, out, su, sh, sw, rz = 0) => { const k = up * cos(flare) - out * sin(flare), o = up * sin(flare) + out * cos(flare); s.bricks.push([shape, tex, colour, X + u * cos(yaw) + o * sin(yaw), Y + k, CZ + e * h - u * sin(yaw) + o * cos(yaw), su, sh, sw, flare, yaw, rz]); };
      on('soft', T.metal, STEEL, 0, 0.1, 0.03, 1.9, 2.1, 0.1); on('box', T.metal, DARK, 0, 0.35, 0.16, 0.22, 1.5, 0.2); on('box', T.metal, DARK, 0, -0.45, 0.2, 1.1, 0.3, 0.26); for (const k of [-1, 1]) on('soft', T.metal, DARK, k * 0.55, -0.1, 0.22, 0.22, 0.95, 0.12, -k * 0.35); on('cyl', T.metal, GREY, 0, 1.05, 0.14, 0.3, 0.12, 0.3);
    }
    beam(s, T.paint, WHITE, [156.4, M + 0.6, 0], [157.4, 11, 0], 0.09, true); s.add('ball', T.glow, 0xffffff, 157.4, 10.95, CZ, 0.2, 0.2, 0.2);
    return s;
  }, true);

  function lifeboat(s, x, e) { // enclosed boat in its davits outside deck D2
    const v = e * 14.1, f = at(s, x, 9.15, v, 0);
    f('soft', T.paint, WHITE, 0, 0.35, 0, 6.4, 1.15, 2.3)('soft', T.paint, WHITE, 0, 0, 0, 5.2, 0.8, 1.5)('box', T.paint, NAVY, 0, 0.98, 0, 6.1, 0.12, 2.32)('soft', T.paint, 0xe4e8e8, -0.2, 1.35, 0, 4.9, 0.85, 1.9)('soft', T.paint, WHITE, -1.4, 2.05, 0, 1.3, 0.45, 1.2)('cyl', T.metal, GREY, -3.05, 0.1, 0, 0.5, 0.5, 0.08).solid(0, 0.1, 0, 6.2, 2.1, 2.2);
    for (const k of [-1.6, -0.6, 0.4, 1.4]) for (const w of [-1, 1]) f('soft', T.paint, DEEP, k, 1.62, w * 0.93, 0.62, 0.34, 0.06);
    for (const k of [-2.3, 2.3]) { beam(s, T.paint, WHITE, [x + k, D3 + 0.1, e * 10.9], [x + k, D3 + 0.95, e * 11.9], 0.26, true); beam(s, T.paint, WHITE, [x + k, D3 + 0.95, e * 11.85], [x + k, D3 + 0.9, e * 14.2], 0.26, true); s.add('cyl', T.metal, GREY, x + k, 11.25, CZ + v, 0.05, D3 + 0.8 - 11.25, 0.05); s.add('cyl', T.metal, GREY, x + k, D3 + 0.6, CZ + v, 0.26, 0.26, 0.26); }
  }
  chunk(12, 10, CZ, 17, AWAY, () => { // D2 aft: dining table under the sky, lounge, DJ
    const s = sheet(); edgeRail(s, D2, DECKS[3].o, LAND[D2]); stairs(s, D3, LAND[D3], 0.2875);
    K.table(at(s, 8.6, D2, 0), 5.2, 1.2, TEAK); K.places(at(s, 8.6, D2, 0), 5.2, 1.2); for (let i = 0; i < 6; i++) for (const e of [-1, 1]) K.chair(at(s, 6.35 + i * 0.9, D2, e * 0.95, e > 0 ? 2 : 0), WHITE, TEAK); for (const u of [-1.4, 0, 1.4]) at(s, 8.6 + u, D2, 0)('cyl', T.paint, WHITE, 0, 0.75, 0, 0.1, 0.16, 0.1)('ball', T.grass, PLANT, 0, 0.86, 0, 0.26, 0.2, 0.26);
    for (const e of [-1, 1]) { K.sofa(at(s, 7.4, D2, e * 11.5, e > 0 ? 2 : 0), 3.2, 0xf0ece2, TEAL); K.low(at(s, 7.4, D2, e * 10.2), 1.3, 0.7, TEAK); K.armchair(at(s, 4.6, D2, e * 10.3, 1), CREAM); K.plant(at(s, 21.2, D2, e * 5.4), 1.8); K.plant(at(s, 10.2, D2, e * 11.6), 1.5); }
    { const f = at(s, 19.4, D2, 7.6, 3); f('soft', T.paint, WHITE, 0, 0, 0, 2.4, 1.05, 0.7, true)('box', T.glow, 0x8fd6e0, 0, 0.45, 0.352, 2, 0.12, 0.02)('soft', T.paint, BLACK, 0, 1.05, 0, 0.5, 0.09, 0.42)('box', T.glow, SCREEN, 0, 1.12, -0.26, 0.4, 0.24, 0.02); for (const u of [-0.6, 0.6]) f('soft', T.paint, BLACK, u, 1.05, 0, 0.5, 0.06, 0.46)('cyl', T.metal, STEEL, u, 1.11, 0, 0.36, 0.02, 0.36); K.speaker(f.sub(-1.8, 0)); K.speaker(f.sub(1.8, 0)); }
    downlights(s, 11.155, 18, 21, [1.5, 5, 8.6]);
    return s;
  }, true);
  chunk(62, 10, CZ, 36, AWAY, () => { // D2 side decks with the lifeboats
    const s = sheet(); downlights(s, 11.155, 24, 100, [10.6], 4); for (const e of [-1, 1]) for (const x of [65.5, 75.5]) lifeboat(s, x, e);
    for (const e of [-1, 1]) for (const x of [28, 36, 88]) { cushions(at(s, x, D2, e * 10.45, e > 0 ? 0 : 2), 2, 0.6, CREAM, TEAL); }
    return s;
  }, true);
  chunk(109, 10, CZ, 12, AWAY, () => { // the owner's terrace over the bow
    const s = sheet(); spa(s, 111.4, D2, 0, 1.6); downlights(s, 11.155, 105.2, 105.2, [0, 3, 6]);
    for (const e of [-1, 1]) { K.lounger(at(s, 109.8, D2, e * 4.6, 1)); K.lounger(at(s, 109.8, D2, e * 5.9, 1)); K.parasol(at(s, 109.2, D2, e * 5.25)); K.sofa(at(s, 105, D2, e * 7.6, 1), 2.4, 0xf0ece2, SAGE); K.plant(at(s, 104.8, D2, e * 2), 1.6); }
    return s;
  }, true);

  chunk(30, 13.5, CZ, 17, AWAY, () => { // helipad on D3
    const s = sheet(), y = D3; edgeRail(s, D3, DECKS[4].o, LAND[D3]); stairs(s, SUN, LAND[SUN], 0.2875);
    const X = 27.4, p = (tex, c, x0, x1, v0, v1, lo, hi) => put(s, tex, c, X + x0, X + x1, v0, v1, y + lo, y + hi, false);
    s.add('cyl', T.paint, 0x5d7480, X, y - 0.02, CZ, 16.4, 0.04, 16.4); for (let i = 0; i < 40; i++) { const a = i * PI / 20; s.add('box', T.paint, 0xffffff, X + 7.7 * sin(a), y + 0.005, CZ + 7.7 * cos(a), 1.23, 0.032, 0.3, 0, a, 0); if (i % 5 === 0) s.add('cyl', T.glow, 0xd9ffe4, X + 8.3 * sin(a), y, CZ + 8.3 * cos(a), 0.2, 0.07, 0.2); }
    for (const e of [-1, 1]) p(T.paint, 0xffffff, -2, 2, e * 1.5 - 0.25, e * 1.5 + 0.25, 0.005, 0.037); p(T.paint, 0xffffff, -0.25, 0.25, -1.25, 1.25, 0.005, 0.037);
    copter(at(s, X, y, 0, 3));
    for (const e of [-1, 1]) { K.plant(at(s, 43.2, D3, e * 3), 1.7); K.sofa(at(s, 43.2, D3, e * 6.4, 3), 2.2, 0xf0ece2, TEAL); ringBuoy(at(s, 43.95, D3 + 1, e * 4.6, 3)); }
    downlights(s, 14.055, 42, 42, [1.5, 4.5, 7.5]);
    return s;
  }, true);
  function copter(f) { // nose to +w, skids on the ground, rotor 10 m
    for (const e of [-1, 1]) { f('cyl', T.metal, DARK, e * 1.05, -1.5, 0.3, 0.1, 3.2, 0.1, false, PI / 2)('cyl', T.metal, DARK, e * 1.05, 0.02, 2.05, 0.1, 0.55, 0.1, false, 0.9); for (const w of [-0.6, 1.2]) f('box', T.metal, DARK, e * 0.8, 0.05, w, 0.07, 0.75, 0.09, false, 0, e * 0.65); }
    f('ball', T.paint, WHITE, 0, 0.55, 0.5, 1.9, 1.85, 4.2)('soft', T.paint, WHITE, 0, 0.62, -0.5, 1.7, 1.55, 2.4)('ball', T.metal, DEEP, 0, 0.86, 1.02, 1.8, 1.44, 3.3)('box', T.paint, NAVY, 0, 1.05, -0.55, 1.74, 0.2, 2.2)('soft', T.paint, WHITE, 0, 2.05, -0.4, 1, 0.5, 2.2)('cyl', T.metal, GREY, 0, 2.5, 0, 0.16, 0.55, 0.16)('ball', T.metal, GREY, 0, 2.85, 0, 0.46, 0.3, 0.46);
    f('cone', T.paint, WHITE, 0, -1.05, -3.9, 0.95, 5.2, 0.8, false, -PI / 2)('box', T.paint, NAVY, 0, 1.4, -5.9, 0.1, 1.5, 0.8, false, -0.35)('box', T.paint, WHITE, 0, 1.6, -5.2, 1.9, 0.06, 0.45)('cyl', T.metal, DARK, 0.14, 1.72, -6, 1.3, 0.03, 1.3, false, 0, PI / 2);
    for (let i = 0; i < 4; i++) { const a = PI / 4 + i * PI / 2; f.sub(2.55 * sin(a), 2.55 * cos(a), i + 0.5)('box', T.metal, DARK, 0, 2.95, 0, 0.26, 0.035, 5, false, 0.02); }
    for (const e of [-1, 1]) f('box', T.metal, STEEL, e * 0.86, 1.2, -0.4, 0.03, 0.05, 0.2)('box', T.paint, 0xcfd6d8, e * 0.855, 0.75, 0.2, 0.012, 1.1, 0.02);
    f.solid(0, 0.55, 0.3, 1.7, 1.9, 4.2).solid(0, 1.2, -4, 0.6, 0.6, 4.4).solid(0, 1.4, -5.9, 0.2, 1.5, 0.8).solid(0, 2.9, 0, 7, 0.12, 7).solid(0, 0, 0.2, 2.2, 0.3, 3.2);
  }

  chunk(68, 16.5, CZ, 32, AWAY, () => { // sun deck: whirlpool, bar and cinema under the hard top, beds
    const s = sheet(), y = SUN; edgeRail(s, SUN, DECKS[5].o, LAND[SUN]);
    spa(s, 49, y, 0, 2.1); for (const e of [-1, 1]) { for (let i = 0; i < 3; i++) K.lounger(at(s, 45.5 + i * 1.5, y, e * 7.6, e > 0 ? 2 : 0), i % 2 ? CREAM : 0xf7f5ef, i % 2 ? TEAL : SKY); K.parasol(at(s, 47.8, y, e * 5.4)); }
    K.bar(at(s, 58.6, y, 0, 3), 5, WALNUT, TEAL); { const f = at(s, 60.8, y, 0, 3); K.shelf(f, 4, 1.5, 9, 'bottles'); f('box', T.wood, WALNUT, 0, 0, -0.03, 4.1, 1.52, 0.06); }
    { const f = at(s, 75.2, y, 0, 3); f('box', T.paint, DARK, 0, 0, 0, 0.3, 1, 0.5, true)('soft', T.paint, BLACK, 0, 0.45, 0, 4.6, 2.05, 0.14, true)('box', T.glow, 0x5e9cc4, 0, 0.53, 0.075, 4.44, 1.89, 0.012)('box', T.glow, 0xe9d7a4, 0, 0.53, 0.084, 4.44, 0.6, 0.012)('box', T.glow, 0xf4f8fa, -1.1, 1.6, 0.084, 1.2, 0.3, 0.012)('box', T.glow, 0x3f8a7a, 0.9, 1.05, 0.092, 1.9, 0.42, 0.012); K.speaker(f.sub(-2.9, 0), 1.3); K.speaker(f.sub(2.9, 0), 1.3); }
    for (let r = 0; r < 2; r++) for (let i = 0; i < 4; i++) { const f = at(s, 67.4 + r * 2.3 - 0.3, y, (i - 1.5) * 1.7 + r * 0.3, 1), c = [TEAL, CREAM, SKY, SAGE][(i + r) % 4]; f('soft', T.fabric, c, 0, 0, 0, 0.95, 0.34, 1.1)('soft', T.fabric, c, 0, 0.2, -0.36, 0.9, 0.6, 0.45, false, -0.3).solid(0, 0, 0, 0.85, 0.42, 1); }
    downlights(s, 16.955, 57, 78, [1.8, 4.2]);
    for (const [x, v, l] of [[83.5, 0, 5], [88, 0, 5], [92, 0, 4]]) cushions(at(s, x, y, v, 3), l, 2, 0xf4f0e6, x > 85 ? TEAL : SKY); for (const e of [-1, 1]) { K.sofa(at(s, 80, y, e * 7.9, e > 0 ? 2 : 0), 3, 0xf0ece2, TEAL); K.round(at(s, 80, y, e * 6.4), 0.9, 0.5, TEAK); K.plant(at(s, 77.6, y, e * 7.8), 1.6); K.parasol(at(s, 85.8, y, e * 3.6)); }
    for (const e of [-1, 1]) for (let i = 0; i < 3; i++) s.add('cyl', T.paint, WHITE, 60 + i * 2, TOP, CZ + e * 3.6, 0.5, 0.22, 0.5); put(s, T.metal, DEEP, 73, 77, -1.6, 1.6, TOP + 0.02, TOP + 0.08, false); // ventilators and solar panel on the roof
    return s;
  }, true);

  // ---- Inside: walls are given by their line and doors [where, half width, from, to] in world x or v ----
  const INDOOR = 58, FULL = 2.72;
  const hx = (s, v, x0, x1, y, doors = [], o = {}) => wall(s, [x0, v], [x1, v], y, o.high ?? FULL, doors.map(([x, h, lo = 0, hi = 2.25]) => [x - x0, h, lo, hi]), o);
  const hv = (s, x, v0, v1, y, doors = [], o = {}) => wall(s, [x, v0], [x, v1], y, o.high ?? FULL, doors.map(([v, h, lo = 0, hi = 2.25]) => [v - v0, h, lo, hi]), o);
  const cove = (s, x0, x1, v0, v1, y, c = LAMP) => { for (const v of [v0, v1]) put(s, T.glow, c, x0, x1, v - 0.04, v + 0.04, y + 2.665, y + 2.7, false); for (const x of [x0, x1]) put(s, T.glow, c, x - 0.04, x + 0.04, v0, v1, y + 2.665, y + 2.7, false); };
  const sconce = f => f('box', T.metal, BRASS, 0, 1.6, 0.03, 0.08, 0.3, 0.05)('cyl', T.glow, LAMP, 0, 1.68, 0.1, 0.12, 0.2, 0.12);
  const halo = (s, x, y, v, r = 0.8) => { ring(s, x, y, v, r, 0.05, 0.05, T.metal, BRASS, 16, false); ring(s, x, y - 0.03, v, r, 0.035, 0.028, T.glow, LAMP, 16, false); for (const a of [0, 2.1, 4.2]) beam(s, T.metal, BRASS, [x + r * sin(a), y, v + r * cos(a)], [x, ceil(y / H) * H - 0.2, v], 0.012); };
  const drapes = (s, y, x, v, e, c = SAND) => { for (let i = 0; i < 4; i++) s.add('soft', T.fabric, c, x + i * 0.13, y + 0.04, CZ + v - e * (i % 2) * 0.05, 0.16, 2.6, 0.12); };
  function port(s, [a, b], e) { // window niche between the inner wall and the hull
    const x0 = lean(a, 4.45), x1 = lean(b, 4.45), far = half(x1, 4.45) - 0.06, [v0, v1] = e > 0 ? [12.05, far] : [-far, -12.05];
    for (const [p, q, lo, hi] of [[x0 - 0.05, x1 + 0.05, 3.84, 3.912], [x0 - 0.05, x1 + 0.05, 4.988, 5.06], [x0 - 0.05, x0 + 0.012, 3.84, 5.06], [x1 - 0.012, x1 + 0.05, 3.84, 5.06]]) put(s, T.paint, WHITE, p, q, v0, v1, lo, hi);
  }
  const hatch = PORTS.map(([a, b]) => [(lean(a, 4.45) + lean(b, 4.45)) / 2, (lean(b, 4.45) - lean(a, 4.45)) / 2, 1, 2.1]); // the same windows as holes in the inner wall
  const hullWall = (s, x0, x1, e, y, windows = []) => { hx(s, e * 12.1, x0, x1, y, windows.map(i => hatch[i]), { frame: WHITE }); for (const i of windows) port(s, PORTS[i], e); };
  function prow(s, o, x0, y, tex, colour) { // floor and ceiling under the round front of a house
    const end = o.at(-1)[0];
    for (const [a, b, w] of strips(o, x0)) { put(s, tex, colour, a, b, -w, w, y + 0.004, y + 0.03, false); put(s, T.plain, 0xf1eee7, a, b, -w, w, y + 2.7, y + 2.728, false); }
    o.slice(1).forEach((b, i) => { const a = o[i], l = hypot(b[0] - a[0], b[1] - a[1]); if (b[0] <= x0 || l < 0.05 || a[1] === b[1]) return; for (const e of [-1, 1]) { const yaw = -atan2(e * (b[1] - a[1]), b[0] - a[0]), x = (a[0] + b[0]) / 2 + (b[1] - a[1]) / l * 0.6, z = CZ + e * ((a[1] + b[1]) / 2 - (b[0] - a[0]) / l * 0.6); s.add('box', tex, WALNUT, x, y + 0.012, z, l + 0.2, 0.032, 0.94, 0, yaw, 0); s.add('box', T.plain, 0xe6dfd0, x, y + 2.68, z, l + 0.2, 0.03, 0.94, 0, yaw, 0); } });
    for (let x = x0 + 1.5; x < end - 1; x += 2.6) for (let v = 0; v < widthAt(o, x) - 1; v += 2.6) for (const e of v ? [-1, 1] : [1]) s.add('cyl', T.glow, LAMP, x, y + 2.665, CZ + e * v, 0.16, 0.035, 0.16);
  }
  function glassRail(s, pts, y) { for (let i = 1; i < pts.length; i++) { const [a, b] = [pts[i - 1], pts[i]], long = hypot(b[0] - a[0], b[1] - a[1]), yaw = atan2(a[1] - b[1], b[0] - a[0]), x = (a[0] + b[0]) / 2, z = CZ + (a[1] + b[1]) / 2; s.pane(T.plain, 0xc4dade, x, y + 0.05, z, long, 0.88, 0.02, 0, yaw, 0); s.add('box', T.wood, WALNUT, x, y + 0.95, z, long + 0.06, 0.05, 0.08, 0, yaw, 0); s.solid(x, y, z, long, 1, 0.07, yaw); for (const p of [a, b]) s.add('box', T.metal, BRASS, p[0], y, CZ + p[1], 0.05, 0.95, 0.05); } }
  const lounge = (s, x, y, v, l = 4, [c, p, r] = [CREAM, TEAL, SKY]) => { // two sofas and two armchairs around a table
    const f = at(s, x, y, v); K.rug(f, l + 1.6, 4.6, r); K.sofa(f.sub(0, -2, 0), l, c, p); K.sofa(f.sub(0, 2, 2), l, c, p); K.low(f, 1.7, 0.9); K.armchair(f.sub(-l / 2 - 0.6, 0, 1), p); K.armchair(f.sub(l / 2 + 0.6, 0, 3), p);
  };

  // Atrium: the open staircase from the bottom to the third deck, with all its landings
  chunk(50, 7, CZ, 13, INDOOR + 8, () => {
    const s = sheet(), floors = [[L0, 6, 42, 58], [L1, 12.1, 42, 58], [M, 10.42, 42, 58], [D2, 9.72, 42, 58], [D3, 8.22, 44.1, 57]];
    floors.forEach(([y, w, x0, x1], k) => {
      const lid = k === 4;
      room(s, x0, x1, -w, w, y, T.tile, k ? 0xe9e3d6 : 0xd9d4ca, { down: k ? WELL : [], up: lid ? [] : WELL, spots: 4 });
      if (k) { // edge of the hole
        for (const [a, b, c, d] of [[45.96, 46.02, -2.04, 2.04], [46, 48.9, -2.04, -1.98], [46, 48.9, 1.98, 2.04], [48.86, 48.92, -4.22, -2], [48.86, 48.92, 2, 4.22], [48.9, 54, -4.24, -4.18], [48.9, 54, 4.18, 4.24], [53.98, 54.04, -4.24, 4.24]]) put(s, T.paint, WHITE, a, b, c, d, y - 0.17, y + 0.036, false);
        glassRail(s, [[48.88, -2.02], [46, -2.02], [46, 2.02], [48.88, 2.02]], y); glassRail(s, [[48.95, 4.24], [54.02, 4.24], [54.02, -4.24], [48.95, -4.24]], y); if (lid) glassRail(s, [[48.9, -4.2], [48.9, -2.05]], y);
      }
      if (lid) return;
      const half = y + H / 2, run = 2.9 / 8;
      flight(s, 48.9, y, -3.1, 2.1, 8, H / 16, run, { colour: WALNUT }); flight(s, 51.8, half, 3.1, 2.1, 8, H / 16, run, { dir: -1, colour: WALNUT });
      put(s, T.wood, WALNUT, 51.8, 53.96, -4.16, 4.16, half - 0.07, half); put(s, T.paint, WHITE, 51.82, 53.94, -4.14, 4.14, half - 0.19, half - 0.07, false);
      glassRail(s, [[51.84, -2], [51.84, 2]], half);
      for (const [v, a, b] of [[-2.02, y, half], [2.02, half + H / 2, half], [-4.2, y, half], [4.2, half + H / 2, half]]) { const tilt = atan2(b - a, 2.9); s.pane(T.plain, 0xc4dade, 50.35, (a + b) / 2 + 0.18, CZ + v, 3.1, 0.72, 0.02, 0, 0, tilt); beam(s, T.wood, WALNUT, [48.9, a + 1.02, v], [51.8, b + 0.98, v], 0.07, true, 0.05); }
      if (!k) for (const v of [-4, 4]) s.pole(T.metal, BRASS, 53.8, 0, CZ + v, 0.14, D3); // columns that carry the landings
    });
    for (let i = 0; i < 30; i++) { const a = i * 2.4, r = 0.18 + 0.5 * sqrt(i / 30), low = 5.4 + 7.6 * abs(sin(i * 1.7)); s.add('cyl', T.metal, BRASS, 48.6 + r * sin(a), low, CZ + r * cos(a), 0.012, 14.3 - low, 0.012); s.add('ball', T.glow, i % 3 ? LAMP : 0xffffff, 48.6 + r * sin(a), low - 0.14, CZ + r * cos(a), 0.17, 0.17, 0.17); if (i % 2) s.add('ball', T.glow, LAMP, 48.6 + r * sin(a), low + 1.6, CZ + r * cos(a), 0.12, 0.12, 0.12); }
    s.solid(48.6, 5.4, CZ, 0.8, 8.9, 0.8); s.add('cyl', T.metal, BRASS, 48.6, 14.24, CZ, 1.6, 0.06, 1.6);
    // M: reception
    { const f = at(s, 56.6, M, -8.4, 3); f('soft', T.wood, WALNUT, 0, 0, 0, 2.6, 1.05, 0.6, true)('box', T.paint, WHITE, 0, 1.05, 0, 2.7, 0.05, 0.7)('box', T.glow, LAMP, 0, 0.12, 0.305, 2.4, 0.04, 0.02)('soft', T.paint, BLACK, 0.5, 1.15, -0.1, 0.5, 0.32, 0.03)('ball', T.grass, PLANT, -0.8, 1.25, 0, 0.4, 0.36, 0.4)('cyl', T.paint, WHITE, -0.8, 1.1, 0, 0.18, 0.2, 0.18); }
    K.sofa(at(s, 55.2, M, 9.7, 2), 3, CREAM, TEAL); K.low(at(s, 55.2, M, 8.3)); for (const e of [-1, 1]) { K.plant(at(s, 43, M, e * 9.6), 2.1); K.round(at(s, 44.4, M, e * 6), 0.9, 0.8, WALNUT); at(s, 44.4, M, e * 6)('cyl', T.paint, BLUE, 0, 0.8, 0, 0.24, 0.42, 0.24)('ball', T.grass, 0xe8d9ee, 0, 1.15, 0, 0.6, 0.45, 0.6); K.picture(at(s, 42.08, M, e * 7.4, 1), 2.2, 1.2, e > 0 ? undefined : [0x7f9479, 0xe0c98f, 0x54506e]); }
    // D2 and D3: seats around the gallery
    for (const e of [-1, 1]) { const q = e > 0 ? 2 : 0; K.sofa(at(s, 55, D2, e * 9, q), 2.6, 0xd9dfe0, BLUE); K.low(at(s, 55, D2, e * 7.7), 1.2, 0.6); K.plant(at(s, 43, D2, e * 9), 1.9); K.sofa(at(s, 45, D2, e * 8.4, 1), 1.8, 0xd9dfe0, BLUE); K.sofa(at(s, 54.8, D3, e * 7.6, q), 2.4, CREAM, SAGE); K.low(at(s, 54.8, D3, e * 6.3), 1.1, 0.6); K.plant(at(s, 45, D3, e * 7.4), 1.8); K.picture(at(s, 56.92, D3, e * 4.6, 3), 1.7, 1, [0x8fb7cc, 0xf1e2bd, 0x2f7f86]); }
    return s;
  }, true);

  // The two lower floors around the stairs
  chunk(50, 2.9, CZ, 13, INDOOR, () => {
    const s = sheet();
    // L0: laundry (north) and wine cellar (south) beside the foot of the stairs
    hx(s, -6, 42, 58, L0, [[45, 0.7]]); hx(s, 6, 42, 58, L0, [[45, 0.7]]); for (const e of [-1, 1]) { room(s, 42, 58, ...(e < 0 ? [-12.1, -6] : [6, 12.1]), L0, e < 0 ? T.tile : T.wood, e < 0 ? 0xe6ebec : WALNUT, { spots: 3.5 }); hullWall(s, 42, 58, e, L0); }
    for (let i = 0; i < 6; i++) { const f = at(s, 48.6 + i * 0.75, 0, -12.02); f('soft', T.paint, WHITE, 0, 0.02, 0.34, 0.66, 0.9, 0.62, true)('cyl', T.paint, DARK, 0, 0.24, 0.65, 0.42, 0.04, 0.42, false, PI / 2)('box', T.paint, 0xd4dadc, 0, 0.78, 0.655, 0.6, 0.1, 0.01)('soft', T.paint, WHITE, 0, 0.94, 0.34, 0.66, 0.9, 0.62, true)('cyl', T.paint, SCREEN, 0, 1.16, 0.65, 0.42, 0.04, 0.42, false, PI / 2); }
    K.shelf(at(s, 55.6, 0, -12.02), 3, 2.2, 3, 'linen', WHITE); K.table(at(s, 51.5, 0, -8.6), 3.4, 1, WHITE, 0.92); for (let i = 0; i < 4; i++) at(s, 50.4 + i * 0.7, 0, -8.6)('soft', T.fabric, [WHITE, SKY, CREAM, WHITE][i], 0, 0.92, 0, 0.5, 0.12 + i % 2 * 0.1, 0.4); K.counter(at(s, 48.8, 0, -6.09, 2), 2.4, WHITE, 0x9aa2a6, 'sink');
    for (const [x, q] of [[48, 0], [52, 0], [56, 0]]) K.shelf(at(s, x, 0, 12.02, 2), 3.4, 2.3, x, 'bottles'); K.shelf(at(s, 57.92, 0, 9, 3), 3.4, 2.3, 4, 'bottles'); K.round(at(s, 50, 0, 9.4), 1.1, 1, WALNUT); for (const q of [0, 1, 2, 3]) K.stool(at(s, 50, 0, 9.4, q).sub(0, 0.95), SAND); for (let i = 0; i < 3; i++) at(s, 54.5 + i * 0.8, 0, 6.5, 0)('cyl', T.wood, WALNUT, 0, 0, 0.1, 0.62, 0.9, 0.62, true)('cyl', T.metal, STEEL, 0, 0.2, 0.1, 0.64, 0.05, 0.64)('cyl', T.metal, STEEL, 0, 0.66, 0.1, 0.64, 0.05, 0.64);
    for (const e of [-1, 1]) { K.plant(at(s, 56.8, 0, e * 5), 1.8); sconce(at(s, 50, 0, e * 5.92, e > 0 ? 2 : 0)); sconce(at(s, 54, 0, e * 5.92, e > 0 ? 2 : 0)); }
    // L1 gallery
    for (const e of [-1, 1]) { hullWall(s, 42, 58, e, L1, [0, 1, 2]); K.sofa(at(s, 50, L1, e * 11.4, e > 0 ? 2 : 0), 3, CREAM, e > 0 ? SAGE : TEAL); K.low(at(s, 50, L1, e * 9.9)); K.armchair(at(s, 47.6, L1, e * 9.9, 1), SAGE); K.armchair(at(s, 52.4, L1, e * 9.9, 3), SAGE); K.plant(at(s, 43, L1, e * 11), 1.7); K.shelf(at(s, 57.92, L1, e * 7.6, 3), 3, 2.2, 6 + e); K.rug(at(s, 50, L1, e * 10), 6, 3.4, SAGE); K.picture(at(s, 42.08, L1, e * 7.5, 1), 2, 1.1); }
    return s;
  }, true);

  // Main saloon
  chunk(26, 7, CZ, 17, INDOOR, () => {
    const s = sheet(), y = M; room(s, 10.18, 42, -10.42, 10.42, y, T.wood, 0xc9a77c, { spots: 3.2 }); hv(s, 42, -10.42, 10.42, y, [[0, 3, 0, 2.5]]);
    cove(s, 12.4, 22.8, -9.4, -2, y); cove(s, 12.4, 22.8, 2, 9.4, y); cove(s, 29.4, 40.4, -9.4, 9.4, y);
    lounge(s, 17.4, y, -5.9, 4.2); lounge(s, 17.4, y, 5.9, 4.2, [0xdfe3e2, BLUE, SAND]); halo(s, 17.4, y + 2.1, -5.9, 0.9); halo(s, 17.4, y + 2.1, 5.9, 0.9);
    for (const x of [23, 30]) for (const e of [-1, 1]) { s.pole(T.paint, WHITE, x, y, CZ + e * 3.3, 0.34, 2.72); s.add('cyl', T.metal, BRASS, x, y + 0.03, CZ + e * 3.3, 0.42, 0.1, 0.42); K.lamp(at(s, x, y, e * 9.7)); }
    // grand piano on a round carpet
    s.add('cyl', T.fabric, SKY, 34, y + 0.028, CZ - 6, 5.4, 0.014, 5.4); { const f = at(s, 34, y, -6.2, 0); f('soft', T.paint, BLACK, 0, 0.62, -0.4, 1.5, 0.34, 1.5, true)('cyl', T.paint, BLACK, -0.28, 0.62, -1.15, 0.94, 0.34, 1.2)('box', T.paint, BLACK, 0, 0.62, 0.5, 1.5, 0.12, 0.36)('box', T.paint, 0xffffff, 0, 0.74, 0.52, 1.3, 0.02, 0.2)('box', T.paint, BLACK, 0, 0.97, 0.24, 0.8, 0.28, 0.02, false, -0.25)('box', T.paint, BLACK, 0.5, 1.3, -0.65, 0.03, 0.03, 0.03)('soft', T.paint, BLACK, -0.42, 1.18, -0.6, 1.5, 0.04, 1.7, false, 0, 0.62); for (const [u, w] of [[-0.62, 0.3], [0.62, 0.3], [0, -1.35]]) f('cyl', T.metal, BRASS, u, 0, w, 0.08, 0.62, 0.08); f('soft', T.fabric, BLACK, 0, 0.36, 1.15, 0.9, 0.12, 0.4, true); for (const u of [-0.38, 0.38]) f('box', T.paint, BLACK, u, 0, 1.15, 0.05, 0.36, 0.3); }
    for (const [x, q] of [[30.8, 1], [37.2, 3]]) { K.armchair(at(s, x, y, -5.2, q), SAGE); K.armchair(at(s, x, y, -7.4, q), SAGE); K.round(at(s, x, y, -6.3), 0.5, 0.5, WALNUT); }
    // fireplace wall and card table on the other side
    { const f = at(s, 41.92, y, 6.7, 3); f('box', T.paint, STONE, 0, 0, 0.22, 3.4, 2.66, 0.44, true)('box', T.paint, BLACK, 0, 0.42, 0.42, 2, 0.6, 0.06)('box', T.glow, 0xffd27a, 0, 0.44, 0.456, 1.8, 0.05, 0.012); for (let i = 0; i < 9; i++) f('cone', T.glow, i % 2 ? 0xffe3a0 : 0xf6c257, (i - 4) * 0.2, 0.46, 0.462, 0.17, 0.22 + 0.1 * abs(sin(i * 2.3)), 0.03); K.tv(f.sub(0, 0.42), 2, 1.25); for (const e of [-1, 1]) K.shelf(f.sub(e * 2.55, 0), 1.5, 2.3, 8 + e); }
    lounge(s, 34.4, y, 6.4, 2.6, [CREAM, SAGE, 0xb9c6b4]); { const f = at(s, 41.92, y, -6.7, 3); K.shelf(f.sub(-2, 0), 2.6, 2.3, 21); K.shelf(f.sub(2, 0), 2.6, 2.3, 22); K.picture(f, 1.2, 1.5, [0x54506e, 0xe0c98f, 0x8fb7cc]); }
    for (const e of [-1, 1]) { K.plant(at(s, 11, y, e * 9.6), 2.1); K.plant(at(s, 29, y, e * 9.7), 1.7); for (const x of [11, 23.6, 28.2, 40.6]) drapes(s, y, x, e * 10.28, e, SAND); }
    return s;
  }, true);

  // Dining room (north) and galley (south)
  chunk(66, 7, CZ, 12, INDOOR, () => {
    const s = sheet(), y = M; hv(s, 58, -10.42, 10.42, y, [[-6, 1.4, 0, 2.4], [0, 1.1], [6, 0.75]]); hx(s, -1.3, 58, 74, y, [[66, 1.5, 0, 2.4]]); hx(s, 1.3, 58, 74, y, [[62, 0.75], [70, 0.75]]);
    room(s, 58, 74, -1.3, 1.3, y, T.wood, 0xc9a77c, { spots: 4 }); K.rug(at(s, 66, y, 0), 15.4, 1.5, BLUE, SAND);
    room(s, 58, 74, -10.42, -1.3, y, T.wood, 0xb08a62, { spots: 3.5 }); cove(s, 60, 72, -9, -3, y); const d = at(s, 66, y, -6); K.rug(d, 13, 4.6, 0xb9c6b4); K.table(d, 10.4, 1.5); K.places(d, 10.4, 1.5); for (let i = 0; i < 13; i++) for (const e of [-1, 1]) K.chair(d.sub(-4.68 + i * 0.78, e * 1.1, e > 0 ? 2 : 0), CREAM); for (const e of [-1, 1]) { K.chair(d.sub(e * 5.6, 0, e > 0 ? 3 : 1), TEAL); halo(s, 66 + e * 2.9, y + 1.95, -6, 0.75); }
    for (const u of [-3, 0, 3]) d('cyl', T.paint, 0xffffff, u, 0.75, 0, 0.14, 0.2, 0.14)('ball', T.grass, u ? PLANT : 0xe8d9ee, u, 0.9, 0, 0.4, 0.26, 0.4); for (const u of [-1.5, 1.5]) for (const w of [-0.12, 0, 0.12]) d('cyl', T.metal, BRASS, u + w, 0.75, w, 0.05, 0.16, 0.05)('cyl', T.glow, LAMP, u + w, 0.91, w, 0.025, 0.1, 0.025);
    { const f = at(s, 72, y, -1.38, 2); f('soft', T.wood, WALNUT, 0, 0, 0.26, 3, 0.88, 0.5, true)('cyl', T.metal, STEEL, -0.9, 0.88, 0.26, 0.5, 0.06, 0.34)('ball', T.metal, STEEL, -0.9, 0.86, 0.26, 0.46, 0.44, 0.3)('cyl', T.paint, 0x2f5a3c, 0.6, 0.88, 0.2, 0.09, 0.3, 0.09)('cyl', T.paint, 0x7a6a2c, 0.8, 0.88, 0.28, 0.09, 0.3, 0.09); K.picture(f, 1.8, 0.95, undefined, 1.45); } K.picture(at(s, 61, y, -1.38, 2), 2, 1.1); K.shelf(at(s, 73.92, y, -6, 3), 4, 2.3, 31, 'bottles'); for (const x of [59, 73]) { K.plant(at(s, x, y, -9.6), 1.9); drapes(s, y, x - 0.6, -10.28, -1, 0xb9c6b4); }
    // galley: cooking along the wall, an island in the middle, cold stores at the end
    room(s, 58, 74, 1.3, 10.42, y, T.tile, 0xdfe3e3, { spots: 3 }); const steel = 0xc9ced1;
    for (const [x, kind] of [[60.4, ''], [62.4, 'sink'], [64.4, ''], [66.4, 'hob'], [68.4, 'hob'], [70.4, 'coffee']]) K.counter(at(s, x, y, 10.3, 2), 2, steel, 0x8f979b, kind); at(s, 67.4, y, 10.3, 2)('box', T.metal, STEEL, 0, 1.75, 0.45, 4.2, 0.5, 0.9, true)('box', T.metal, STEEL, 0, 2.25, 0.3, 1, 0.45, 0.5)('box', T.glow, LAMP, 0, 1.735, 0.5, 3.4, 0.02, 0.1);
    for (let i = 0; i < 3; i++) K.fridge(at(s, 73.9, y, 3.6 + i * 0.95, 3)); for (let i = 0; i < 2; i++) K.oven(at(s, 73.9, y, 7 + i * 0.85, 3)); K.shelf(at(s, 66, y, 1.38, 0), 5, 2.2, 41, 'linen', WHITE);
    for (const x of [63.4, 65.6, 67.8]) { const f = at(s, x, y, 5.8); f('box', T.metal, steel, 0, 0.1, 0, 2.18, 0.78, 1.1)('box', T.metal, 0xa9b0b4, 0, 0.88, 0, 2.21, 0.05, 1.2).solid(0, 0, 0, 2.2, 0.93, 1.2); for (const w of [-0.56, 0.56]) for (const u of [-0.73, 0, 0.73]) f('box', T.metal, STEEL, u, 0.14, w, 0.7, 0.7, 0.02)('box', T.metal, DARK, u, 0.72, w * 1.04, 0.4, 0.025, 0.02); } { const f = at(s, 65.6, y, 5.8); f('box', T.wood, MAPLE, -2, 0.93, 0.1, 0.6, 0.04, 0.4)('ball', T.plain, 0x7ea04a, -2.1, 0.97, 0.1, 0.12, 0.12, 0.12)('ball', T.plain, 0xe3c65b, -1.95, 0.97, 0.2, 0.1, 0.1, 0.1)('ball', T.plain, 0x7ea04a, -1.9, 0.97, 0, 0.14, 0.12, 0.14); for (let i = 0; i < 5; i++) f('cyl', T.paint, 0xffffff, 0.2 + i * 0.34, 0.93, 0.25, 0.27, 0.02, 0.27)('ball', T.plain, [0x7ea04a, 0xd9b26a][i % 2], 0.2 + i * 0.34, 0.94, 0.25, 0.14, 0.07, 0.14); f('cyl', T.metal, STEEL, 2.4, 0.93, -0.1, 0.4, 0.3, 0.4); beam(s, T.metal, STEEL, [62.6, y + 2, 5.8], [68.6, y + 2, 5.8], 0.05, true); for (const x of [62.7, 68.5]) s.add('cyl', T.metal, STEEL, x, y + 2, CZ + 5.8, 0.04, 0.72, 0.04); for (let i = 0; i < 8; i++) s.add('cyl', T.metal, i % 2 ? DARK : 0xb07a4a, 63.2 + i * 0.68, y + 1.6 + i % 3 * 0.05, CZ + 5.8, 0.22 + i % 3 * 0.05, 0.14, 0.22 + i % 3 * 0.05); }
    return s;
  }, true);

  // One guest cabin with its bathroom; u runs along the corridor, w away from it. Used on M (9 x 9.1 m) and, smaller, for the crew
  const spot = (s, x0, x1, e, y, inner) => { const f = at(s, e > 0 ? x0 : x1, y, e * inner, e > 0 ? 0 : 2), P = (u, w) => [e > 0 ? x0 + u : x1 - u, e * (inner + w)]; f.wall = (u0, w0, u1, w1, holes) => wall(s, P(u0, w0), P(u1, w1), y, FULL, holes); return f; };
  function bath(f, w, d, door) { // against the corridor in the corner u = 0; the door is in the wall u = w
    f.wall(w, 0.07, w, d, [[door - 0.07, 0.5, 0, 2.1]]); f.wall(0.07, d, w + 0.07, d);
    f('box', T.tile, 0xdfe7e8, w / 2, 0.032, d / 2 + 0.03, w - 0.14, 0.014, d - 0.14); f('box', T.tile, 0xcfdcde, w / 2, 0.04, 0.085, w - 0.14, 2.62, 0.02)('box', T.tile, 0xcfdcde, 0.085, 0.04, d / 2, 0.02, 2.62, d - 0.1);
    K.shower(f.sub(w - 0.95, 0.1), 1.1, 0.95); K.basin(f.sub(0.1, 0.75, 1), 1.1); K.wc(f.sub(0.1, d - 0.55, 1)); f('box', T.fabric, SKY, w * 0.55, 0.045, d - 0.6, 0.8, 0.02, 0.5);
  }
  function cabin(s, x0, x1, e, y, [c, p, r]) {
    const f = spot(s, x0, x1, e, y, 1.3); bath(f, 3.6, 3.2, 2.2);
    K.rug(f.sub(4, 6.1), 6, 3.6, r); K.bed(f.sub(0.07, 6.1, 1), 2, p); K.side(f.sub(0.3, 4.7, 1)); K.side(f.sub(0.3, 7.5, 1)); K.picture(f.sub(0.07, 6.1, 1), 1.8, 0.8, [p, r, c], 1.45);
    K.closet(f.sub(7.7, 0.08), 2.1, c); K.desk(f.sub(8.92, 3.6, 3), 1.7); K.chair(f.sub(7.9, 3.6, 1), p); K.tv(f.sub(8.92, 6.1, 3), 1.5, 1); f.sub(8.92, 6.1, 3)('soft', T.wood, WALNUT, 0, 0.3, 0.2, 2.2, 0.4, 0.38, true);
    K.sofa(f.sub(5.6, 8.35, 2), 2.2, c, p); K.low(f.sub(5.6, 7.1), 0.9, 0.5); K.plant(f.sub(8.3, 8.4), 1.6); K.lamp(f.sub(3.9, 8.5));
  }
  const RUNNER = (s, x0, x1, y) => { K.rug(at(s, (x0 + x1) / 2, y, 0), x1 - x0 - 0.6, 1.4, BLUE, SAND); };
  chunk(87.5, 7, CZ, 16, INDOOR, () => {
    const s = sheet(), y = M, tones = [[CREAM, TEAL, SKY], [0xdfe3e2, BLUE, SAND], [CREAM, SAGE, 0xb9c6b4]];
    room(s, 74, 101, -1.3, 1.3, y, T.wood, 0xc9a77c, { spots: 4 }); RUNNER(s, 74, 101, y);
    for (const e of [-1, 1]) {
      room(s, 74, 101, ...(e < 0 ? [-10.42, -1.3] : [1.3, 10.42]), y, T.wood, 0xd6ba92, { spots: 3 });
      hx(s, e * 1.3, 74, 101, y, [0, 1, 2].map(i => [74 + i * 9 + (e > 0 ? 5.2 : 3.8), 0.6]), { thick: 0.14 });
      for (let i = 0; i < 3; i++) { cabin(s, 74 + i * 9, 83 + i * 9, e, y, tones[(i + (e > 0 ? 1 : 0)) % 3]); hv(s, 74 + i * 9, ...(e < 0 ? [-10.42, -1.3] : [1.3, 10.42]), y); for (const x of [74.2 + i * 9, 82.4 + i * 9]) drapes(s, y, x, e * 10.28, e, tones[i][2]); sconce(at(s, 74 + i * 9 + (e > 0 ? 7 : 2), y, e * 1.22, e > 0 ? 2 : 0)); }
    }
    hv(s, 101, -10.3, 10.3, y, [[0, 1.1]]);
    return s;
  }, true);

  // Sports lounge in the bow end of the main deck: juice bar, table tennis; its door leads to the basketball court
  chunk(106, 7, CZ, 10, INDOOR, () => {
    const s = sheet(), y = M; prow(s, HOUSES[0].o, 101, y, T.wood, 0xd6ba92);
    K.bar(at(s, 104.4, y, -5.6, 0), 4, MAPLE, TEAL); { const f = at(s, 101.08, y, -7.4, 1); K.shelf(f, 2.6, 1.9, 51, 'bottles', MAPLE); } K.fridge(at(s, 101.08, y, -4.4, 1), WHITE); { const f = at(s, 104.4, y, -5.6); f('soft', T.metal, STEEL, -1.4, 1.08, -0.1, 0.3, 0.36, 0.3); for (let i = 0; i < 5; i++) f('ball', T.plain, [0xe3c65b, 0x7ea04a, 0xe9d27a][i % 3], -0.6 + i * 0.11, 1.1, -0.1 + 0.08 * (i % 2), 0.11, 0.11, 0.11); }
    { const f = at(s, 105.6, y, 5.2, 0); f('box', T.paint, 0x2f6f9a, 0, 0.72, 0, 2.74, 0.04, 1.52, true)('box', T.paint, 0xffffff, 0, 0.757, 0, 2.7, 0.012, 0.03)('box', T.paint, 0xffffff, 0, 0.757, 0.74, 2.74, 0.012, 0.03)('box', T.paint, 0xffffff, 0, 0.757, -0.74, 2.74, 0.012, 0.03)('box', T.fabric, 0xf4f4f0, 0, 0.76, 0, 0.02, 0.15, 1.7, true)('ball', T.plain, 0xffffff, 0.7, 0.765, 0.3, 0.05, 0.05, 0.05); for (const e of [-1, 1]) f('box', T.metal, GREY, e, 0, 0, 0.06, 0.72, 1.2, true)('cyl', T.paint, e > 0 ? TEAL : BLUE, e * 1.1, 0.76, -0.4, 0.17, 0.02, 0.17); }
    K.sofa(at(s, 101.6, y, 7.6, 1), 2.4, CREAM, TEAL); K.shelf(at(s, 101.08, y, 3.4, 1), 2.4, 1.6, 53, 'linen', MAPLE); { const f = at(s, 109, y, -3.6, 3); f('box', T.wood, WALNUT, 0, 0.6, 0, 1.4, 0.3, 0.8, true)('box', T.grass, 0x7fae6a, 0, 0.84, 0, 1.24, 0.07, 0.66); for (const u of [-0.6, 0.6]) for (const w of [-0.3, 0.3]) f('box', T.wood, WALNUT, u, 0, w, 0.1, 0.6, 0.1); for (let i = 0; i < 6; i++) f('cyl', T.metal, STEEL, -0.5 + i * 0.2, 0.44, 0, 0.025, 1.2, 0.025, false, PI / 2)('box', T.paint, i % 2 ? BLUE : WHITE, -0.5 + i * 0.2, 0.93, 0.12, 0.05, 0.12, 0.05)('box', T.paint, i % 2 ? BLUE : WHITE, -0.5 + i * 0.2, 0.93, -0.12, 0.05, 0.12, 0.05); }
    for (const e of [-1, 1]) K.plant(at(s, 109.6, y, e * 6.2), 1.7); K.tv(at(s, 101.08, y, 7.6, 1), 1.6, 1.35);
    return s;
  }, true);

  // D2: club with bar and dance floor
  chunk(32, 10, CZ, 13, INDOOR, () => {
    const s = sheet(), y = D2, glow = [0x5a7fd0, 0x7f6ad0, 0x49b3c4, 0x3f5fa8, 0xa884d8, 0x2f8f9f]; room(s, 22.18, 42, -9.72, 9.72, y, T.wood, 0x8a6a50, { spots: 3.6, ceiling: 0x5b6470 }); hv(s, 42, -9.72, 9.72, y, [[-5, 1.5, 0, 2.4], [5, 1.5, 0, 2.4]], { colour: 0x4b5a68 });
    put(s, T.metal, DARK, 31.4, 38.6, -3.6, 3.6, y + 0.02, y + 0.05, false); for (let i = 0; i < 7; i++) for (let j = 0; j < 7; j++) put(s, T.glow, glow[(i * 5 + j * 3 + i * j) % 6], 31.53 + i, 32.47 + i, j - 3.47, j - 2.53, y + 0.04, y + 0.07, false);
    s.add('ball', T.metal, 0xf4f8fa, 35, y + 2, CZ, 0.56, 0.56, 0.56); s.solid(35, y + 2, CZ, 0.5, 0.72, 0.5); s.add('cyl', T.metal, STEEL, 35, y + 2.5, CZ, 0.03, 0.22, 0.03); for (const e of [-1, 1]) { beam(s, T.metal, DARK, [31.6, y + 2.5, e * 3.5], [38.4, y + 2.5, e * 3.5], 0.1, true); for (let i = 0; i < 6; i++) s.add('cyl', T.metal, BLACK, 32 + i * 1.2, y + 2.22, CZ + e * 3.5, 0.16, 0.26, 0.16, e * 0.5, 0, 0), s.add('cyl', T.glow, glow[i], 32 + i * 1.2, y + 2.2, CZ + e * 3.43, 0.13, 0.02, 0.13, e * 0.5, 0, 0); }
    { const f = at(s, 41, y, 0, 3); f('soft', T.paint, BLACK, 0, 0, 0, 2.6, 1.05, 0.7, true); for (let i = 0; i < 9; i++) f('box', T.glow, glow[i % 6], (i - 4) * 0.27, 0.2, 0.352, 0.14, 0.2 + 0.4 * abs(sin(i * 1.9)), 0.012); for (const u of [-0.65, 0.65]) f('soft', T.metal, DARK, u, 1.05, 0, 0.5, 0.06, 0.46)('cyl', T.metal, STEEL, u, 1.11, 0, 0.36, 0.02, 0.36); f('soft', T.metal, GREY, 0, 1.05, 0, 0.6, 0.08, 0.44); K.speaker(f.sub(-2, 0), 2); K.speaker(f.sub(2, 0), 2); }
    K.bar(at(s, 31, y, -6.7, 0), 8, WALNUT, TEAL); { const f = at(s, 31, y, -9.5, 0); K.shelf(f, 7.6, 1.5, 61, 'bottles'); f('box', T.wood, WALNUT, 0, 0, -0.03, 7.7, 1.52, 0.06)('box', T.glow, 0x8fd6e0, 0, 1.5, 0.19, 7.5, 0.03, 0.03); }
    for (let i = 0; i < 4; i++) { const x = 25 + i * 4, f = at(s, x, y, 9.1, 2); K.sofa(f, 2.8, [0x6a5f86, BLUE][i % 2], SKY); K.round(f.sub(0, 1.3), 0.7, 0.55); K.armchair(f.sub(0, 2.4, 2), 0x6a5f86); f('cyl', T.glow, glow[i], 0, 0.55, 1.3, 0.12, 0.14, 0.12); }
    for (const e of [-1, 1]) K.plant(at(s, 23, y, e * 8.8), 1.9); K.picture(at(s, 41.92, y, -8.2, 3), 1.8, 1.2, glow);
    return s;
  }, true);
  // D2: library (north) and games room (south)
  chunk(69, 10, CZ, 14, INDOOR, () => {
    const s = sheet(), y = D2; hv(s, 58, -9.72, 9.72, y, [[0, 1.05]]); hx(s, -1.2, 58, 80, y, [[62, 0.75], [76, 0.75]]); hx(s, 1.2, 58, 80, y, [[62, 0.75], [76, 0.75]]);
    room(s, 58, 80, -1.2, 1.2, y, T.wood, 0xc9a77c, { spots: 4 }); RUNNER(s, 58, 80, y); for (const x of [66, 72]) for (const e of [-1, 1]) sconce(at(s, x, y, e * 1.12, e > 0 ? 2 : 0));
    room(s, 58, 80, -9.72, -1.2, y, T.wood, 0x9a7350, { spots: 3.6 }); for (let i = 0; i < 4; i++) K.shelf(at(s, 64.4 + i * 3.05, y, -1.28, 2), 2.95, 2.4, 70 + i); K.shelf(at(s, 58.08, y, -5.5, 1), 5, 2.4, 75); K.shelf(at(s, 79.92, y, -5.5, 3), 5, 2.4, 76); lounge(s, 64.6, y, -6.4, 2.4, [0x6f7f6a, SAND, 0xa9b79c]); { const f = at(s, 73, y, -6.2); K.rug(f, 5.6, 3.6, 0x8a7a5c); K.table(f, 3.2, 1.2); for (const u of [-1, 0, 1]) for (const e of [-1, 1]) K.chair(f.sub(u, e * 0.95, e > 0 ? 2 : 0), 0x6f7f6a); for (const u of [-0.9, 0.9]) f('cyl', T.metal, BRASS, u, 0.75, 0, 0.18, 0.03, 0.18)('cyl', T.metal, BRASS, u, 0.75, 0, 0.03, 0.36, 0.03)('soft', T.glow, 0xcfe8c4, u, 1.08, 0, 0.44, 0.1, 0.18); f('soft', T.paint, BLUE, 0.2, 0.75, 0.2, 0.26, 0.05, 0.36)('soft', T.paint, 0xe6dccb, -0.2, 0.75, -0.2, 0.4, 0.03, 0.3); }
    { const f = at(s, 78.4, y, -8.7); f('legs', T.wood, WALNUT, 0, 0, 0, 0.5, 0.6, 0.5)('ball', T.paint, 0x5f8fa8, 0, 0.5, 0, 0.7, 0.7, 0.7, true)('cyl', T.metal, BRASS, 0, 0.83, 0, 0.8, 0.03, 0.8); } K.lamp(at(s, 61, y, -8.9)); K.lamp(at(s, 68.4, y, -8.9)); K.plant(at(s, 58.9, y, -9), 1.7);
    room(s, 58, 80, 1.2, 9.72, y, T.fabric, 0x6f8894, { spots: 3.6 }); { const f = at(s, 65, y, 5.6); f('box', T.wood, WALNUT, 0, 0.58, 0, 2.9, 0.28, 1.6, true)('box', T.fabric, 0x2f7f6a, 0, 0.84, 0, 2.6, 0.03, 1.3)('box', T.wood, WALNUT, 0, 0.84, 0.72, 2.9, 0.07, 0.15)('box', T.wood, WALNUT, 0, 0.84, -0.72, 2.9, 0.07, 0.15)('box', T.wood, WALNUT, 1.38, 0.84, 0, 0.15, 0.07, 1.3)('box', T.wood, WALNUT, -1.38, 0.84, 0, 0.15, 0.07, 1.3); for (const u of [-1.2, 1.2]) for (const w of [-0.6, 0.6]) f('cyl', T.wood, WALNUT, u, 0, w, 0.18, 0.58, 0.18); for (let i = 0; i < 10; i++) f('ball', T.paint, [0xffffff, 0xe3c65b, 0x2b4a6b, 0x2f7f86, BLACK][i % 5], [0.7, 0.76, 0.76, 0.82, 0.82, 0.82, -0.6, -0.9, 0.1, -0.2][i], 0.868, [0, 0.03, -0.03, 0.06, 0, -0.06, 0.2, -0.4, 0.45, -0.1][i], 0.057, 0.057, 0.057); f('box', T.wood, MAPLE, -0.3, 0.92, 0.2, 1.4, 0.02, 0.02); for (const u of [-0.8, 0.8]) f('cone', T.paint, 0x2f5a4a, u, 1.75, 0, 0.5, 0.26, 0.5)('cyl', T.glow, LAMP, u, 1.745, 0, 0.36, 0.015, 0.36)('cyl', T.metal, BRASS, u, 2, 0, 0.02, 0.7, 0.02); }
    { const f = at(s, 73.4, y, 5.8); f('cyl', T.wood, WALNUT, 0, 0.68, 0, 1.7, 0.08, 1.7, true)('cyl', T.fabric, 0x2f7f6a, 0, 0.745, 0, 1.45, 0.025, 1.45)('cyl', T.wood, WALNUT, 0, 0, 0, 0.5, 0.68, 0.5, true); for (let i = 0; i < 5; i++) { const a = i * 2 * PI / 5; K.chair(f.sub(1.25 * sin(a), 1.25 * cos(a), a / PI * 2 + 2), BLUE); f('cyl', T.paint, [WHITE, TEAL, 0xe3c65b, BLUE, BLACK][i], 0.5 * sin(a), 0.77, 0.5 * cos(a), 0.09, 0.05 + 0.03 * (i % 3), 0.09); } }
    for (let i = 0; i < 4; i++) { const f = at(s, 65.6 + i * 1.5, y, 1.28, 0), c = [TEAL, 0x6a5f86, BLUE, 0xc9a23f][i]; f('box', T.paint, c, 0, 0, 0.35, 0.74, 1, 0.7, true)('box', T.paint, c, 0, 1, 0.2, 0.74, 0.9, 0.4, true)('box', T.glow, [SCREEN, 0x8fd08a, 0xb58ae0, 0x7fd0e0][i], 0, 1.08, 0.405, 0.58, 0.46, 0.012)('box', T.glow, 0xfff0d0, 0, 1.66, 0.405, 0.66, 0.18, 0.012)('box', T.paint, BLACK, 0, 1, 0.52, 0.66, 0.03, 0.32)('ball', T.paint, 0xe3c65b, -0.16, 1.06, 0.52, 0.06, 0.06, 0.06)('cyl', T.metal, STEEL, -0.16, 1.02, 0.52, 0.02, 0.06, 0.02); }
    { const f = at(s, 58.08, y, 5.5, 1); f('cyl', T.paint, BLACK, 0, 1.35, 0.03, 0.5, 0.05, 0.5, false, PI / 2)('cyl', T.paint, 0xe6dccb, 0, 1.38, 0.05, 0.4, 0.05, 0.4, false, PI / 2)('cyl', T.paint, TEAL, 0, 1.52, 0.07, 0.12, 0.05, 0.12, false, PI / 2); } K.sofa(at(s, 79.3, y, 5.4, 3), 3.4, 0x6a7f8c, SKY); K.low(at(s, 77.6, y, 5.4, 1), 1.3, 0.6); K.sofa(at(s, 69.4, y, 9, 2), 2.6, 0x6a7f8c, SKY); K.plant(at(s, 59, y, 8.8), 1.7);
    return s;
  }, true);
  // D2: the owner's suite
  chunk(92, 10, CZ, 14, INDOOR, () => {
    const s = sheet(), y = D2, o = HOUSES[1].o; hv(s, 80, -9.72, 9.72, y, [[0, 0.8]]); hx(s, -2.5, 80, 90, y, [[85, 0.7]]); hx(s, 2.5, 80, 90, y, [[83.2, 0.6], [88.2, 0.6]]); hv(s, 86.5, 2.5, 9.72, y); hv(s, 90, -9.72, 9.72, y, [[0, 1.3, 0, 2.4]]);
    room(s, 80, 90, -2.5, 2.5, y, T.tile, 0xe9e3d6, { spots: 3 }); room(s, 80, 90, -9.72, -2.5, y, T.wood, 0x9a7350, { spots: 3 }); room(s, 80, 86.5, 2.5, 9.72, y, T.tile, 0xe6ebea, { spots: 2.6 }); room(s, 86.5, 90, 2.5, 9.72, y, T.wood, 0xc9a77c, { spots: 2.6 }); prow(s, o, 90, y, T.wood, 0xc9a77c);
    K.rug(at(s, 85, y, 0), 8, 2.6, SAGE); for (const e of [-1, 1]) K.picture(at(s, e < 0 ? 82.2 : 85.7, y, e * 2.42, e > 0 ? 2 : 0), 1.6, 1, [0x8fb7cc, 0xf1e2bd, 0x2f7f86]); K.round(at(s, 81, y, 1.7), 0.7, 0.8, WALNUT); at(s, 81, y, 1.7)('cyl', T.paint, WHITE, 0, 0.8, 0, 0.2, 0.3, 0.2)('ball', T.grass, 0xe8d9ee, 0, 1.05, 0, 0.5, 0.4, 0.5);
    K.desk(at(s, 85, y, -7.6, 0), 2.4); K.helm(at(s, 85, y, -8.6, 0), 0x6b4a34); K.shelf(at(s, 80.08, y, -6, 1), 5, 2.4, 81); K.shelf(at(s, 89.92, y, -6, 3), 5, 2.4, 82); K.armchair(at(s, 84, y, -4.4, 2), SAGE); K.armchair(at(s, 86.4, y, -4.4, 2), SAGE); K.rug(at(s, 85, y, -6), 6, 4.4, 0x8a7a5c);
    // bathroom with a tub at the window, dressing room
    K.tub(at(s, 83.4, y, 8.7), 2.1); K.basin(at(s, 80.1, y, 5.6, 1), 2.4, 2); K.wc(at(s, 86.4, y, 7.8, 3)); K.shower(at(s, 85.5, y, 4.4, 3).sub(0, -0.92), 1.7, 1.2); K.plant(at(s, 80.7, y, 9), 1.4); at(s, 83.4, y, 6.8)('box', T.fabric, SKY, 0, 0.032, 0, 1.6, 0.02, 0.8);
    K.closet(at(s, 86.58, y, 6.6, 1), 5.4, PALE); K.closet(at(s, 89.92, y, 7.2, 3), 4.4, PALE); at(s, 88.25, y, 7)('soft', T.fabric, SAGE, 0, 0, 0, 0.6, 0.45, 1.6, true);
    // bedroom under the round front, door to the terrace
    K.rug(at(s, 92.6, y, -5.2), 4.6, 5, 0xb9c6b4); K.bed(at(s, 90.08, y, -5.2, 1), 2.4, SAGE); K.side(at(s, 90.35, y, -3.5, 1)); K.side(at(s, 90.35, y, -6.9, 1)); K.picture(at(s, 90.08, y, -5.2, 1), 2.2, 0.85, [0x7f9479, 0xe0c98f, 0x8fb7cc], 1.45); at(s, 93.2, y, -5.2, 1)('soft', T.fabric, SAND, 0, 0.08, 0, 1.8, 0.4, 0.5, true);
    lounge(s, 95.4, y, 5, 2.4, [CREAM, SAGE, SKY]); halo(s, 95.4, y + 2.1, 5, 0.7); K.tv(at(s, 90.08, y, 5.4, 1), 2, 1); at(s, 90.08, y, 5.4, 1)('soft', T.wood, WALNUT, 0, 0.3, 0.22, 3, 0.4, 0.42, true); for (const e of [-1, 1]) { K.plant(at(s, 101.6, y, e * 4.4), 1.8); drapes(s, y, 91, e * 9.58, e, 0xb9c6b4); } K.round(at(s, 100, y, -3), 0.8, 0.74); K.chair(at(s, 100, y, -4, 0), SAGE); K.chair(at(s, 99, y, -3, 1), SAGE);
    return s;
  }, true);

  // D3: observation lounge, captain, radio room
  chunk(68, 13, CZ, 13, INDOOR, () => {
    const s = sheet(), y = D3; hv(s, 57, -8.22, 8.22, y, [[0, 1.05]]); hx(s, -1.2, 57, 79, y, [[60.5, 0.8], [75, 0.8]]); hx(s, 1.2, 57, 79, y, [[62.6, 0.6], [71, 0.6]]); hv(s, 68, 1.2, 8.22, y);
    room(s, 57, 79, -1.2, 1.2, y, T.wood, 0xc9a77c, { spots: 4 }); RUNNER(s, 57, 79, y); room(s, 57, 79, -8.22, -1.2, y, T.wood, 0xb08a62, { spots: 3.4 }); for (const x of [66, 72]) sconce(at(s, x, y, -1.12, 0));
    for (const x of [61, 68, 75]) { const f = at(s, x, y, -4.4, 2); K.rug(f.sub(0, 0.9), 4.4, 3, x === 68 ? SAGE : SKY); K.sofa(f, 2.6, CREAM, x === 68 ? SAGE : TEAL); K.low(f.sub(0, 1.5), 1.1, 0.6); K.armchair(f.sub(-1.7, 1.7, 0.6), TEAL); } K.shelf(at(s, 67.6, y, -1.28, 2), 3, 2.3, 91); K.picture(at(s, 71.4, y, -1.28, 2), 1.8, 1); K.bar(at(s, 57.9, y, -5.4, 1), 2.4, WALNUT, SAND); for (const x of [64.5, 71.5]) { const f = at(s, x, y, -7.2, 2); f('cyl', T.metal, BRASS, 0, 0, 0, 0.5, 0.045, 0.5)('cyl', T.metal, BRASS, 0, 0, 0, 0.05, 1.35, 0.05)('cyl', T.paint, WHITE, 0, 1.05, 0.05, 0.16, 0.9, 0.16, false, 1.2).solid(0, 0, 0, 0.3, 1.5, 0.3); } K.plant(at(s, 78.2, y, -7.4), 1.8);
    room(s, 57, 68, 1.2, 8.22, y, T.wood, 0xd6ba92, { spots: 3 }); room(s, 68, 79, 1.2, 8.22, y, T.fabric, 0x7f8f98, { spots: 3 });
    { const f = spot(s, 57, 68, 1, y, 1.2); bath(f, 3.2, 2.8, 1.9); K.bed(f.sub(0.07, 4.9, 1), 1.6, BLUE); K.side(f.sub(0.3, 6.2, 1)); K.picture(f.sub(0.07, 4.9, 1), 1.4, 0.8, undefined, 1.45); K.closet(f.sub(8.2, 0.08), 2.4); K.desk(f.sub(10.92, 3.4, 3), 1.8); K.helm(f.sub(9.7, 3.4, 1)); K.sofa(f.sub(6.6, 6.3, 2), 2.2, 0xdfe3e2, BLUE); K.low(f.sub(6.6, 4.9), 1, 0.6); K.shelf(f.sub(10.92, 5.6, 3), 1.8, 2.2, 95); K.rug(f.sub(6, 4.4), 4, 3, SAND); }
    { const f = at(s, 73.5, y, 0); for (const u of [-3.4, -1.1, 1.2]) { K.desk(at(s, 73.5 + u, y, 8.1, 2), 2.2, WHITE); K.helm(at(s, 73.5 + u, y, 6.9, 0)); } for (let i = 0; i < 4; i++) at(s, 78.9, y, 3 + i * 0.7, 3)('box', T.metal, DARK, 0, 0.03, 0.35, 0.66, 2.1, 0.68, true)('box', T.glow, [0x8fd08a, SCREEN][i % 2], 0, 1.4, 0.695, 0.5, 0.05, 0.012)('box', T.glow, 0x8fd08a, -0.2, 0.9, 0.695, 0.06, 0.3, 0.012)('box', T.metal, GREY, 0, 0.3, 0.695, 0.56, 0.4, 0.012); K.table(at(s, 73.4, y, 4), 2.4, 1.1, MAPLE); for (const u of [-0.7, 0.7]) for (const e of [-1, 1]) K.chair(at(s, 73.4 + u, y, 4 + e * 0.9, e > 0 ? 2 : 0), BLUE); at(s, 74.8, y, 1.28, 0)('box', T.paint, WHITE, 0, 1, 0.02, 2, 1.1, 0.03)('box', T.paint, 0x8fb7cc, 0, 1.06, 0.035, 1.9, 0.98, 0.02)('ball', T.paint, 0xcdbb7a, -0.4, 1.4, 0.03, 0.5, 0.36, 0.05)('ball', T.paint, 0xcdbb7a, 0.5, 1.25, 0.03, 0.36, 0.5, 0.05); K.sofa(at(s, 68.6, y, 6, 1), 2, 0xdfe3e2, BLUE); }
    return s;
  }, true);
  // D3: bridge
  chunk(87, 13, CZ, 10, INDOOR + 12, () => {
    const s = sheet(), y = D3, o = HOUSES[2].o; hv(s, 79, -8.22, 8.22, y, [[0, 0.9]]); prow(s, o, 79, y, T.fabric, 0x5f6f78);
    const desk = (x, v, l, q) => { const f = at(s, x, y, v, q); f('box', T.paint, 0xe4e8e8, 0, 0, -0.1, l, 0.82, 0.6, true)('box', T.paint, DARK, 0, 0.8, 0, l + 0.04, 0.06, 0.86, false, 0.16)('box', T.paint, BLACK, 0, 0.98, -0.42, l, 0.46, 0.07, true, -0.12); const n = round(l / 0.72); for (let i = 0; i < n; i++) { const u = (i - (n - 1) / 2) * l / n; f('box', T.glow, [0x2f6f9a, 0x2a7f78, 0x3a5fa0, 0x3f8f6a][i % 4], u, 1.02, -0.375, l / n - 0.08, 0.38, 0.012, false, -0.12)('box', T.glow, [0x9fd6e0, 0xa9e0b0][i % 2], u + 0.08 * (i % 3 - 1), 1.1 + 0.05 * (i % 4), -0.366, l / n * 0.45, 0.03, 0.012, false, -0.12); for (let k = 0; k < 5; k++) f('box', k % 2 ? T.metal : T.glow, [LAMP, STEEL, 0x8fd08a, GREY, SKY][k], u - 0.24 + k * 0.12, 0.865 - 0.02, 0.08 + 0.1 * (k % 2), 0.05, 0.025, 0.05); } return f; };
    const c = desk(90.4, 0, 4.4, 3); desk(89.4, -4.1, 3, 3); desk(89.4, 4.1, 3, 3); c('cyl', T.metal, DARK, -0, 0.78, 0.36, 0.5, 0.05, 0.5, false, 1.2)('cyl', T.metal, STEEL, 0, 0.7, 0.28, 0.06, 0.2, 0.06, false, 1.2); for (const u of [-0.9, -0.8]) c('box', T.metal, STEEL, u, 0.88, 0.1, 0.03, 0.2, 0.04)('ball', T.paint, BLACK, u, 1.06, 0.1, 0.07, 0.07, 0.07);
    for (const v of [-1.3, 0, 1.3]) K.helm(at(s, 88.7, y, v, 1)); for (const e of [-1, 1]) { K.helm(at(s, 87.9, y, e * 4.1, 1)); }
    { const f = at(s, 82.6, y, -5, 0); f('soft', T.wood, WALNUT, 0, 0, 0, 2.4, 0.92, 1.2, true)('box', T.paint, 0xe9f0ee, 0, 0.92, 0, 2, 0.012, 0.95)('ball', T.paint, 0xcdbb7a, -0.5, 0.915, 0.1, 0.6, 0.03, 0.4)('box', T.paint, 0x3f7fb0, 0.5, 0.925, -0.1, 0.5, 0.012, 0.3)('box', T.metal, STEEL, 0.2, 0.93, 0.3, 0.5, 0.012, 0.04, false, 0, 0); for (let k = 0; k < 4; k++) f('box', T.metal, BRASS, 0, 0.18 + k * 0.19, 0.605, 0.3, 0.02, 0.02); } K.sofa(at(s, 79.7, y, 5, 1), 3.2, 0xdfe3e2, BLUE); K.low(at(s, 81.2, y, 5, 1), 1.2, 0.6); K.shelf(at(s, 79.08, y, -5.4, 1), 3.4, 2.2, 97);
    { const f = at(s, 86.6, y, 0, 3); for (let i = 0; i < 5; i++) f.sub((i - 2) * 1.2, 0)('soft', T.paint, BLACK, 0, 2.2, 0, 1, 0.42, 0.08, true, 0.2)('box', T.glow, [SCREEN, 0x2a7f78, 0x3a5fa0][i % 3], 0, 2.24, 0.045, 0.9, 0.33, 0.012, false, 0.2)('cyl', T.metal, GREY, 0, 2.55, 0, 0.04, 0.16, 0.04); }
    return s;
  }, true);

  // ---- The two decks inside the hull ----
  WATERS.push([2.5, 0.68, -8.6, 3.96, 3.96, true]);
  // Beach club behind the swim platform
  chunk(-18.5, 1.5, CZ, 15, INDOOR + 10, () => {
    const s = sheet(), y = L0; room(s, -28.85, -8, -12.1, 12.1, y, T.wood, TEAK, { spots: 3.6 }); hv(s, -8, -12.1, 12.1, y, [[0, 1.3, 0, 2.4]]); for (const e of [-1, 1]) hullWall(s, -28.85, -8, e, y);
    put(s, T.paint, WHITE, -19.2, -10.8, -3.2, 3.2, 2.6, 2.71, false); for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) put(s, T.glow, [0x6fd0da, 0x8fdde2, 0x5cc2d2][(i * 2 + j) % 3], -18.95 + i * 2.05, -17.1 + i * 2.05, j * 2.05 - 2.95, j * 2.05 - 1.1, 2.585, 2.61, false); // light like water under the pool
    for (const e of [-1, 1]) { lounge(s, -20.6, y, e * 6.6, 2.8, [0xf4f0e6, e > 0 ? TEAL : BLUE, SAND]); s.pole(T.paint, WHITE, -23.6, y, CZ + e * 3.6, 0.32, 2.72); s.pole(T.paint, WHITE, -9.6, y, CZ + e * 3.6, 0.32, 2.72); K.plant(at(s, -9, y, e * 2.4), 1.8); K.plant(at(s, -25.4, y, e * 11.3), 1.9); }
    K.bar(at(s, -10.2, y, -7.6, 3), 5.4, MAPLE, SKY); { const f = at(s, -8.08, y, -7.6, 3); K.shelf(f, 5.2, 1.5, 11, 'bottles', MAPLE); f('box', T.glow, 0x8fd6e0, 0, 1.52, 0.19, 5, 0.03, 0.03); }
    // boards, diving gear, showers
    for (let i = 0; i < 6; i++) at(s, -17.6 + i * 0.85, y, 11.95, 2)('soft', T.paint, [WHITE, TEAL, SKY, 0xe3c65b, SAGE, BLUE][i], 0, 0.06, 0.2, 0.56, 2.3, 0.07, false, -0.09)('box', T.paint, i % 2 ? WHITE : BLUE, 0, 0.3, 0.245, 0.07, 1.8, 0.02, false, -0.09); put(s, T.wood, WALNUT, -18.1, -12.9, 11.6, 12, 0.03, 0.12); beam(s, T.wood, WALNUT, [-18.1, 1.5, 11.92], [-12.9, 1.5, 11.92], 0.08);
    { const f = at(s, -8.08, y, 8.2, 3); f('box', T.wood, WALNUT, 0, 0, 0.25, 6, 0.42, 0.5, true)('box', T.wood, WALNUT, 0, 1.95, 0.06, 6, 0.1, 0.1); for (let i = 0; i < 7; i++) f('cyl', T.paint, i % 2 ? 0xe3c65b : 0xc9d3d6, (i - 3) * 0.42 - 1.4, 0.42, 0.26, 0.19, 0.62, 0.19)('cyl', T.metal, BLACK, (i - 3) * 0.42 - 1.4, 1.03, 0.26, 0.07, 0.1, 0.07); for (let i = 0; i < 5; i++) f('soft', T.fabric, i % 2 ? BLACK : BLUE, 0.6 + i * 0.52, 0.75, 0.16, 0.42, 1.2, 0.12); }
    for (const e of [-1, 1]) K.shower(at(s, -28.82, y, e * 9.6, 1), 1.3, 1); K.shelf(at(s, -23, y, -12, 0), 2.4, 1.7, 13, 'linen', WHITE); K.sofa(at(s, -15, y, -11.4, 0), 3, 0xf4f0e6, SKY); K.low(at(s, -15, y, -10.1), 1.2, 0.6);
    return s;
  }, true);

  // Spa (north) and gym (south) on both sides of the corridor
  chunk(2.5, 1.5, CZ, 15, INDOOR, () => {
    const s = sheet(), y = L0; room(s, -8, 13, -1.3, 1.3, y, T.wood, 0xc9a77c, { spots: 4 }); RUNNER(s, -8, 13, y); hx(s, -1.3, -8, 13, y, [[2.5, 0.8]]); hx(s, 1.3, -8, 13, y, [[-4, 2.4, 0.9, 2.2], [2.5, 0.9], [9, 2.4, 0.9, 2.2]]); for (const x of [-4, 9]) { s.pane(T.plain, 0xa9c4cc, x, 0.9, CZ + 1.3, 4.8, 1.3, 0.02); s.solid(x, 0.9, CZ + 1.3, 4.8, 1.3, 0.06); }
    for (const e of [-1, 1]) hullWall(s, -8, 13, e, y);
    room(s, -1, 6, -12.1, -1.3, y, T.tile, 0xcfdcde, { spots: 2.8 }); hv(s, -1, -12.1, -1.3, y, [[-9, 0.55, 0, 2.1], [-4, 0.8]]); hv(s, 6, -12.1, -1.3, y, [[-4, 0.7]]); spa(s, 2.5, y, -8.6, 2.1); cove(s, -0.4, 5.4, -11.6, -5.6, y, 0xbfeef0);
    for (const x of [-0.4, 5.4]) { K.plant(at(s, x, y, -2.1), 1.7); K.plant(at(s, x, y, -11.4), 2); } K.shelf(at(s, 5.92, y, -7.2, 3), 1.4, 1.6, 14, 'linen', WHITE);
    // sauna: two benches of boards, a stove with stones
    room(s, -8, -1, -12.1, -6.5, y, T.wood, MAPLE, { spots: 2.6, ceiling: 0xd9bd95 }); hx(s, -6.5, -8, -1, y); for (const [x0, x1, h] of [[-7.9, -6.9, 0.95], [-6.9, -6.2, 0.5]]) { for (let k = 0; k < 4; k++) put(s, T.wood, MAPLE, lerp(x0, x1, k / 4) + 0.01, lerp(x0, x1, (k + 1) / 4) - 0.01, -11.9, -6.7, h - 0.05, h, false); s.solid((x0 + x1) / 2, 0, CZ - 9.3, x1 - x0, h, 5.2); put(s, T.wood, 0xb58f66, x1 - 0.05, x1 - 0.01, -11.9, -6.7, 0.03, h - 0.05, false); }
    for (let i = 0; i < 9; i++) put(s, T.wood, MAPLE, -7.92, -1.08, -12.02, -11.98, 0.1 + i * 0.29, 0.36 + i * 0.29, false); put(s, T.glow, 0xffc98a, -7.9, -7.86, -11.6, -7, 0.75, 0.8, false); { const f = at(s, -2.4, y, -11.3); f('box', T.metal, DARK, 0, 0, 0, 0.8, 0.7, 0.7, true)('box', T.glow, 0xf6c257, 0, 0.2, 0.355, 0.5, 0.1, 0.01); for (let i = 0; i < 9; i++) f('ball', T.rock, GREY, (i % 3 - 1) * 0.22, 0.64, (floor(i / 3) - 1) * 0.2, 0.26, 0.2, 0.26); f('cyl', T.wood, WALNUT, 0.9, 0, 0.1, 0.34, 0.34, 0.34); }
    room(s, -8, -1, -6.5, -1.3, y, T.wood, 0xb08a62, { spots: 2.8 }); for (const v of [-5.5, -4, -2.5]) K.lounger(at(s, -6.6, y, v, 1), 0xf4f0e6, SAGE); for (const v of [-4.75, -3.25]) K.side(at(s, -7.6, y, v, 1)); K.picture(at(s, -7.92, y, -4, 1), 2.6, 1, [0x8fb7cc, 0x7f9479, 0xe6dccb], 1.3); K.plant(at(s, -1.7, y, -5.8), 1.5);
    // massage
    room(s, 6, 13, -12.1, -1.3, y, T.wood, 0xb08a62, { spots: 3 }); for (const v of [-4.2, -8.4]) { const f = at(s, 9.6, y, v, 1); f('legs', T.wood, WALNUT, 0, 0, 0, 0.7, 0.66, 1.9)('soft', T.fabric, LINEN, 0, 0.62, 0, 0.82, 0.16, 2)('soft', T.fabric, SAGE, 0, 0.7, 0.45, 0.86, 0.1, 0.9)('soft', T.fabric, 0xffffff, 0, 0.77, -0.75, 0.5, 0.1, 0.32).solid(0, 0, 0, 0.8, 0.8, 2); K.stool(f.sub(1.1, -0.6), SAND, 0.55); } K.counter(at(s, 12.9, y, -6.4, 3), 3.6, WALNUT, PALE, 'sink'); K.shelf(at(s, 9.6, y, -12, 0), 3, 2, 15, 'linen'); for (let i = 0; i < 5; i++) at(s, 12.6, y, -5.4 + i * 0.16)('cyl', T.glow, 0xffd9a0, 0, 0.93, 0, 0.07, 0.08 + i % 3 * 0.04, 0.07); K.picture(at(s, 6.08, y, -8.4, 1), 1.8, 1, [0x7f9479, 0xe6dccb, 0x8fb7cc]); K.plant(at(s, 12.3, y, -2.1), 1.7);
    // gym
    room(s, -8, 13, 1.3, 12.1, y, T.fabric, 0x4c555c, { spots: 3.4 }); hv(s, -8, 1.3, 12.1, y); { const f = at(s, -7.92, y, 7, 1); f('box', T.metal, 0xdfe9ee, 0, 0.4, 0.02, 8, 1.9, 0.02); for (let i = 0; i <= 4; i++) f('box', T.metal, STEEL, (i - 2) * 2, 0.4, 0.035, 0.03, 1.9, 0.02); }
    for (let i = 0; i < 5; i++) { const f = at(s, 0.6 + i * 1.6, y, 9.6, 2); f('soft', T.paint, DARK, 0, 0.03, 0, 0.8, 0.2, 1.8, true)('box', T.fabric, BLACK, 0, 0.225, -0.1, 0.52, 0.02, 1.5)('box', T.paint, WHITE, 0, 1.2, 0.86, 0.72, 0.42, 0.08, true, 0.3)('box', T.glow, [SCREEN, 0x2a7f78][i % 2], 0, 1.27, 0.815, 0.5, 0.26, 0.02, false, 0.3); for (const e of [-1, 1]) f('box', T.metal, STEEL, e * 0.37, 0.2, 0.82, 0.06, 1.1, 0.06)('box', T.metal, STEEL, e * 0.37, 0.98, 0.45, 0.05, 0.05, 0.7); }
    for (let i = 0; i < 3; i++) { const f = at(s, 9.4 + i * 1.3, y, 9.6, 2); f('box', T.metal, DARK, 0, 0.03, 0, 0.5, 0.07, 1.1)('soft', T.paint, TEAL, 0, 0.1, 0.1, 0.14, 0.62, 0.8, false, 0.2)('cyl', T.metal, GREY, 0.05, 0.3, 0.4, 0.5, 0.04, 0.5, false, 0, PI / 2)('box', T.metal, STEEL, 0, 0.6, -0.3, 0.05, 0.4, 0.05)('soft', T.fabric, BLACK, 0, 0.98, -0.32, 0.22, 0.08, 0.28)('box', T.metal, STEEL, 0, 0.6, 0.42, 0.05, 0.55, 0.05)('box', T.metal, BLACK, 0, 1.12, 0.45, 0.5, 0.05, 0.05).solid(0, 0, 0, 0.45, 1.1, 1.1); }
    { const f = at(s, 12.92, y, 5.4, 3); for (const [h, w] of [[0.45, 0.3], [0.85, 0.22]]) { f('box', T.metal, DARK, 0, h, w, 3.4, 0.05, 0.4); for (let i = 0; i < 7; i++) { const u = (i - 3) * 0.47, d = 0.16 + 0.012 * i; for (const e of [-1, 1]) f('cyl', T.metal, BLACK, u + e * 0.12, h + 0.05 + d / 2 - 0.05, w, d, 0.1, d, false, 0, PI / 2); f('cyl', T.metal, STEEL, u, h + d / 2 - 0.08, w, 0.035, 0.26, 0.035, false, 0, PI / 2); } } for (const e of [-1, 1]) f('box', T.metal, DARK, e * 1.66, 0, 0.26, 0.06, 0.9, 0.44); f.solid(0, 0, 0.26, 3.4, 1, 0.46); }
    for (const x of [-4.6, 5.6]) { const f = at(s, x, y, 4.6, 0); f('soft', T.fabric, BLACK, 0, 0.4, 0, 0.34, 0.1, 1.3, true)('legs', T.metal, STEEL, 0, 0, 0, 0.4, 0.4, 1.1); for (const e of [-1, 1]) f('box', T.metal, DARK, e * 0.55, 0, -0.55, 0.08, 1.15, 0.08, true)('cyl', T.metal, BLACK, e * 0.86, 0.93, -0.5, 0.44, 0.09, 0.44, false, 0, PI / 2)('cyl', T.metal, BLACK, e * 0.76, 0.97, -0.5, 0.36, 0.06, 0.36, false, 0, PI / 2); f('cyl', T.metal, STEEL, 0, 0.14, -0.5, 0.035, 2, 0.035, false, 0, PI / 2); }
    for (let i = 0; i < 3; i++) put(s, T.fabric, [TEAL, SAGE, 0x6a5f86][i], -6.6 + i * 1.3, -5.6 + i * 1.3, 8.2, 10.1, 0.03, 0.05, false); for (const [x, v, c] of [[-2, 7.6, 0x6a5f86], [-2.6, 6.7, SKY]]) s.add('ball', T.paint, c, x, 0.03, CZ + v, 0.68, 0.66, 0.68); K.tv(at(s, 6, y, 12, 2), 2, 1.1); K.tv(at(s, 1.4, y, 12, 2), 2, 1.1);
    return s;
  }, true);

  // Garage: two decks high, a door in each side; the drone can fly right through
  function rib(s, x, y, v, q) { // inflatable tender on its cradle, bow at +w
    const f = at(s, x, y, v, q), tube = (a, b) => { const p = f.sub(0, 0); const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = hypot(...d); p('cyl', T.paint, 0xc9d0d3, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - l / 2, (a[2] + b[2]) / 2, 0.52, l, 0.52, false, PI / 2 - atan2(d[1], hypot(d[0], d[2])), 0); };
    for (const w of [-2, 0, 1.8]) f('box', T.wood, WALNUT, 0, 0, w, 2, 0.14, 0.2)('box', T.fabric, BLACK, 0.55, 0.14, w, 0.5, 0.36, 0.16, false, 0, 0.45)('box', T.fabric, BLACK, -0.55, 0.14, w, 0.5, 0.36, 0.16, false, 0, -0.45);
    for (const e of [-1, 1]) { f.sub(e * 0.42, -0.5)('box', T.paint, NAVY, 0, 0.42, 0, 1, 0.06, 5.4, false, 0, e * 0.5); f.sub(e * 1.02, -0.6)('cyl', T.paint, 0xc9d0d3, 0, 1.02 - 2.5, 0, 0.52, 5, 0.52, false, PI / 2); f('ball', T.paint, 0xc9d0d3, e * 1.02, 0.76, -3.1, 0.52, 0.52, 0.9); for (let i = 0; i < 5; i++) { const a = (i + 0.5) * PI / 10, r = f.sub(e * 1.02 * cos(a), 1.9 + 1.7 * sin(a), e * -(PI / 2 - atan2(1.02 * sin(a), 1.7 * cos(a)) - PI / 2) * 2 / PI); r('soft', T.paint, 0xc9d0d3, 0, 0.78 + 0.02 * i * i, 0, 0.5, 0.5, 0.72); } }
    f('box', T.wood, TEAK, 0, 0.74, -0.5, 1.6, 0.06, 5)('cone', T.paint, NAVY, 0, -0.55, 2.6, 1.7, 2.4, 0.7, false, PI / 2 - 0.1)('soft', T.paint, WHITE, 0, 0.8, 0.5, 0.8, 0.75, 0.6)('box', T.paint, BLACK, 0, 1.5, 0.72, 0.8, 0.4, 0.03, false, -0.4)('soft', T.fabric, CREAM, 0, 0.8, -0.6, 1, 0.5, 0.6)('soft', T.fabric, CREAM, 0, 0.8, -2.2, 1.4, 0.42, 0.55)('soft', T.fabric, CREAM, 0, 1.2, -2.45, 1.4, 0.3, 0.14)('cyl', T.metal, STEEL, 0, 1.42, 0.18, 0.34, 0.04, 0.34, false, 0.9)
      ('soft', T.paint, BLACK, 0, 1, -3.3, 0.5, 0.7, 0.6)('box', T.metal, DARK, 0, 0.3, -3.35, 0.16, 0.8, 0.3)('box', T.metal, STEEL, 0, 2.1, -1.5, 1.7, 0.06, 0.4); for (const e of [-1, 1]) f('cyl', T.metal, STEEL, e * 0.8, 0.8, -1.5, 0.05, 1.34, 0.05);
    f.solid(0, 0, -0.5, 2.5, 1.02, 5.4).solid(0, 0.3, 2.8, 1.5, 0.75, 1.5).solid(0, 1, 0.5, 0.8, 0.85, 0.7).solid(0, 1, -2.2, 1.4, 0.4, 0.6).solid(0, 1, -3.3, 0.5, 0.7, 0.6).solid(0, 2.06, -1.5, 1.7, 0.1, 0.4);
  }
  chunk(27.5, 2.8, CZ, 19, INDOOR + 14, () => {
    const s = sheet(), y = L0, high = 5.62; room(s, 13, 42, -12.1, 12.1, y, T.paint, 0x9aa5ab, { high: 5.64, spots: 4.2 });
    hv(s, 13, -12.1, 12.1, y, [[0, 1.3, 0, 2.4]], { high, tex: T.paint, colour: WHITE }); hv(s, 42, -12.1, 12.1, y, [[0, 1.3, 0, 2.4]], { tex: T.paint, colour: WHITE }); hv(s, 42, -12.1, 12.1, L1, [[0, 2, 0, 2.4]]); for (const e of [-1, 1]) hx(s, e * 12.1, 13, 42, y, [[28, 6, 0, 4.6]], { high, tex: T.paint, colour: WHITE, frame: null });
    put(s, T.paint, 0xe3c65b, 21.9, 22, -12, 12, 0.03, 0.04, false); put(s, T.paint, 0xe3c65b, 34, 34.1, -12, 12, 0.03, 0.04, false); for (const x of [14.6, 24, 32, 37]) put(s, T.metal, STEEL, x - 0.09, x + 0.09, -12, 12, 5.36, 5.6, false); for (const x of [26, 30]) for (const v of [-8, -3, 3, 8]) put(s, T.glow, 0xf4f7ff, x - 0.6, x + 0.6, v - 0.08, v + 0.08, 5.5, 5.55, false);
    rib(s, 17.4, y, 6.6, 0); s.add('soft', T.paint, 0xe3c65b, 17.4, 5.05, CZ + 6.4, 0.6, 0.4, 0.8); s.add('cyl', T.metal, STEEL, 17.4, 2.6, CZ + 6.4, 0.03, 2.5, 0.03); put(s, T.metal, STEEL, 17.3, 17.5, 1.6, 11.6, 5.4, 5.6, false); // crane rail over the tender
    // rack with kayaks, spare jet skis on trolleys
    for (const h of [0.5, 1.4, 2.3]) { for (const v of [-10.4, -7, -3.6]) put(s, T.metal, STEEL, 13.1, 14.2, v - 0.04, v + 0.04, h, h + 0.08, false); for (const [x, c] of [[13.65, [0xe3c65b, TEAL, WHITE][round(h)]]]) s.add('ball', T.paint, c, x, h + 0.08, CZ - 7, 0.7, 0.42, 5.6), s.add('ball', T.paint, BLACK, x, h + 0.36, CZ - 7, 0.42, 0.18, 0.9); } for (const v of [-10.4, -7, -3.6]) s.pole(T.metal, STEEL, 14.2, y, CZ + v, 0.08, 3); s.solid(13.65, 0.5, CZ - 7, 0.8, 2.3, 6.6);
    for (const [x, v, c, c2] of [[17.6, -5, WHITE, BLUE], [17.6, -7.6, TEAL, WHITE], [17.6, -10.2, DARK, 0xe3c65b]]) { const f = at(s, x, 0.32, v, 1); K.ski(f, c, c2); for (const w of [-0.7, 0.7]) f('box', T.metal, STEEL, 0, -0.14, w, 0.9, 0.2, 0.1); for (const e of [-1, 1]) for (const w of [-0.7, 0.7]) f('cyl', T.fabric, BLACK, e * 0.5, -0.27, w, 0.26, 0.08, 0.26, false, 0, PI / 2); f.solid(0, -0.3, 0, 1.05, 1.1, 2.7).solid(0, 0.8, 0.36, 0.7, 0.2, 0.2); }
    // below the gallery: workbench, lockers, fenders
    put(s, T.plain, 0xf1eee7, 38.1, 41.93, -12.03, 12.03, 2.68, 2.72, false); for (const v of [-10, -6, -2, 2, 6, 10]) s.add('cyl', T.glow, LAMP, 40, 2.65, CZ + v, 0.18, 0.035, 0.18); put(s, T.paint, NAVY, 37.98, 38.12, -12.03, 12.03, 2.64, 2.94, false); for (const v of [-9, -3.4, 3.4, 9]) s.pole(T.metal, NAVY, 38.2, y, CZ + v, 0.2, 2.68);
    { const f = at(s, 41.92, y, 6.6, 3); K.desk(f, 4.4, MAPLE, false); f('box', T.wood, 0xb99a72, 0, 1.15, 0.02, 4.4, 1.2, 0.03); for (let i = 0; i < 12; i++) f('box', i % 3 ? T.metal : T.paint, [STEEL, DARK, TEAL][i % 3], (i - 5.5) * 0.35, 1.4 + 0.12 * (i % 4), 0.05, 0.05 + 0.03 * (i % 3), 0.42, 0.03); f('soft', T.paint, BLUE, 1.2, 0.75, 0.3, 0.6, 0.3, 0.3)('box', T.metal, GREY, -1.2, 0.75, 0.35, 0.4, 0.2, 0.26); K.closet(at(s, 41.92, y, 10.6, 3), 2.4, BLUE, 2.2); K.closet(at(s, 41.92, y, -9.2, 3), 4.8, BLUE, 2.2); K.shelf(at(s, 41.92, y, -4.6, 3), 3, 2.1, 17, 'linen', WHITE); }
    for (let i = 0; i < 5; i++) s.add('soft', T.paint, NAVY, 38.7, 0.03, CZ + 10.9 - i * 0.55, 0.42, 1.1, 0.42); s.solid(38.7, 0, CZ + 9.8, 0.42, 1.1, 2.6); for (const e of [-1, 1]) for (const x of [21.6, 34.6]) ringBuoy(at(s, x, 1.7, e * 12.02, e > 0 ? 2 : 0));
    // gallery with a view over the boats
    put(s, T.wood, 0xc9a77c, 38.1, 41.93, -12.03, 12.03, L1 + 0.004, L1 + 0.03, false); glassRail(s, [[38.16, -12.03], [38.16, -4], [38.16, 4], [38.16, 12.03]], L1); for (const e of [-1, 1]) { K.sofa(at(s, 41.4, L1, e * 7, 3), 2.8, CREAM, TEAL); K.low(at(s, 40, L1, e * 7, 1), 1.2, 0.6); K.plant(at(s, 41.3, L1, e * 11.2), 1.7); K.picture(at(s, 41.92, L1, e * 7, 3), 2, 0.8, undefined, 1.5); }
    return s;
  }, true);

  // Engine room
  chunk(71, 1.5, CZ, 17, INDOOR, () => {
    const s = sheet(), y = L0, engine = 0x9fb4a8; room(s, 58, 84, -12.1, 12.1, y, T.metal, 0x6f787d, { spots: 4, ceiling: 0xd6dbdc }); hv(s, 58, -12.1, 12.1, y, [[0, 1]], { tex: T.paint, colour: WHITE }); hv(s, 84, -12.1, 12.1, y, [], { tex: T.paint, colour: WHITE }); for (const e of [-1, 1]) hullWall(s, 58, 84, e, y);
    for (const e of [-1, 1]) {
      const f = at(s, 67.5, y, e * 4.4); f('box', T.metal, DARK, 0, 0.03, 0, 9, 0.24, 2.2)('soft', T.paint, engine, 0, 0.26, 0, 8, 0.95, 1.6)('soft', T.paint, engine, 0, 1.15, 0, 7.4, 0.42, 1)('cyl', T.metal, GREY, -4.3, 0.75 - 0.3, 0, 1.3, 0.6, 1.3, false, 0, PI / 2)('soft', T.paint, 0x8ba396, 4.35, 0.3, 0, 0.9, 1.3, 1.3).solid(0, 0, 0, 9.4, 1.6, 1.9); s.add('cyl', T.metal, STEEL, 60.26, 0.63 - 2.25, CZ + e * 4.4, 0.24, 4.5, 0.24, 0, 0, PI / 2); s.add('cyl', T.metal, GREY, 58.15, 0.63 - 0.12, CZ + e * 4.4, 0.62, 0.24, 0.62, 0, 0, PI / 2); s.add('box', T.metal, DARK, 60.2, 0.03, CZ + e * 4.4, 0.5, 0.82, 0.5); s.solid(60.32, 0.51, CZ + e * 4.4, 4.4, 0.24, 0.24);
      for (let i = 0; i < 8; i++) for (const w of [-1, 1]) f('box', T.metal, STEEL, -3 + i * 0.86, 1.14, w * 0.62, 0.62, 0.3, 0.36, false, w * 0.5)('cyl', T.metal, 0xb07a4a, -3 + i * 0.86, 0.66, w * 0.84, 0.06, 0.5, 0.06); for (const w of [-1, 1]) f('cyl', T.metal, 0xc9ced1, 0, 1.55 - 3.4, w * 0.24, 0.26, 6.8, 0.26, false, 0, PI / 2); f('soft', T.metal, STEEL, 3.6, 1.5, 0, 1, 0.6, 0.9)('cyl', T.metal, 0xc9ced1, 3.6, 2, 0, 0.5, 0.7, 0.5)('box', T.paint, WHITE, 1, 0.45, 0.81, 1.4, 0.4, 0.02)('box', T.paint, WHITE, 1, 0.45, -0.81, 1.4, 0.4, 0.02);
      rail(s, [[62.4, e * 2.5], [72.6, e * 2.5]], y, { tint: 0xe3c65b }); for (const [k, c] of [[0, 0x6fa06a], [1, 0x5f8fb8], [2, 0xc9ced1]]) s.add('cyl', T.paint, c, 71, 2.42 - k * 0.02 - 12.8, CZ + e * (8.4 + k * 0.34), 0.2, 25.6, 0.2, 0, 0, PI / 2), s.add('cyl', T.paint, c, 59 + k * 0.5, 0.03, CZ + e * (8.4 + k * 0.34), 0.2, 2.4, 0.2);
      for (let i = 0; i < 3; i++) { const g = at(s, 63.5 + i * 3.4, y, e * 10.6); g('cyl', T.paint, [0x8fb0c4, WHITE, 0x9fb4a8][i], 0, 0.1, 0, 1.4, 1.9, 1.4, true)('ball', T.paint, [0x8fb0c4, WHITE, 0x9fb4a8][i], 0, 1.75, 0, 1.4, 0.5, 1.4)('cyl', T.metal, STEEL, 0, 0.5, 0, 1.44, 0.05, 1.44)('cyl', T.metal, STEEL, 0, 1.5, 0, 1.44, 0.05, 1.44)('cyl', T.paint, WHITE, 0, 1.1, -e * 0.71, 0.24, 0.03, 0.24, false, PI / 2); }
      const h = at(s, 78.4, y, e * 5.6); h('box', T.metal, DARK, 0, 0.03, 0, 4.4, 0.16, 1.8)('soft', T.paint, 0xe6e4da, -0.8, 0.2, 0, 2.6, 1.3, 1.4)('cyl', T.paint, 0x5f8fb8, 1.3, 0.85 - 0.6, 0, 1.2, 1.2, 1.2, false, 0, PI / 2)('box', T.paint, DARK, -0.8, 0.6, 0.71, 1.8, 0.5, 0.02)('box', T.paint, DARK, -0.8, 0.6, -0.71, 1.8, 0.5, 0.02)('cyl', T.metal, 0xc9ced1, -1.5, 1.4, 0, 0.3, 1.3, 0.3).solid(0, 0, 0, 4.2, 1.5, 1.4);
    }
    for (let i = 0; i < 9; i++) at(s, 83.92, y, (i - 4) * 0.92, 3)('box', T.paint, 0xd9dedd, 0, 0.03, 0.3, 0.9, 2.1, 0.6, true)('box', T.paint, WHITE, 0, 0.12, 0.605, 0.82, 1.9, 0.015)('box', T.glow, [0x8fd08a, SCREEN, 0xe3c65b][i % 3], 0, 1.62, 0.617, 0.3, 0.1, 0.01)('cyl', T.metal, DARK, 0.25, 1, 0.62, 0.08, 0.02, 0.08, false, PI / 2);
    K.desk(at(s, 60.6, y, -10.9, 0), 2, WHITE); K.helm(at(s, 60.6, y, -9.7, 2)); { const f = at(s, 60.6, y, 11.95, 2); f('box', T.wood, 0xb99a72, 0, 1, 0.03, 2.4, 1.1, 0.03)('box', T.paint, BLUE, 0, 0, 0.3, 2.4, 0.9, 0.6, true); for (let i = 0; i < 8; i++) f('box', T.metal, STEEL, (i - 3.5) * 0.28, 1.2 + 0.1 * (i % 3), 0.06, 0.04, 0.5, 0.03); } for (const v of [-1.35, 1.35]) at(s, 58.08, y, v, 1)('cyl', T.paint, 0xe3c65b, 0, 0.5, 0.12, 0.17, 0.6, 0.17)('cyl', T.metal, BLACK, 0, 1.1, 0.12, 0.08, 0.1, 0.08);
    return s;
  }, true);

  // L1: corridor, crew mess (north), cinema (south)
  chunk(68, 4.4, CZ, 14, INDOOR, () => {
    const s = sheet(), y = L1; hv(s, 58, -12.1, 12.1, y, [[0, 1.05]]); hx(s, -1.2, 58, 78, y, [[62, 0.75], [74, 0.75]]); hx(s, 1.2, 58, 78, y, [[60.5, 0.75], [76, 0.75]]); hv(s, 78, -12.1, -1.2, y); hv(s, 78, 1.2, 12.1, y);
    room(s, 58, 78, -1.2, 1.2, y, T.wood, 0xc9a77c, { spots: 4 }); RUNNER(s, 58, 78, y); hullWall(s, 58, 78, -1, y, [3, 4, 5]); hullWall(s, 58, 78, 1, y); for (const x of [68, 71]) for (const e of [-1, 1]) sconce(at(s, x, y, e * 1.12, e > 0 ? 2 : 0));
    room(s, 58, 78, -12.1, -1.2, y, T.wood, 0xd6ba92, { spots: 3.4 }); for (const v of [-9.2, -5.8]) { const f = at(s, 65, y, v); K.table(f, 5, 1, MAPLE); K.places(f, 5, 1); for (let i = 0; i < 6; i++) for (const e of [-1, 1]) K.chair(f.sub(-2.05 + i * 0.82, e * 0.8, e > 0 ? 2 : 0), i % 2 ? TEAL : BLUE, MAPLE); }
    for (const [i, kind] of [[0, 'sink'], [1, ''], [2, 'hob'], [3, 'coffee']]) K.counter(at(s, 77.9, y, -4.5 - i * 1.9, 3), 1.9, PALE, GREY, kind); K.fridge(at(s, 77.9, y, -2.4, 3)); K.shelf(at(s, 58.08, y, -4, 1), 3, 2.1, 23); K.picture(at(s, 68, y, -1.28, 2), 2.4, 1.1, [SKY, 0xe3c65b, TEAL]);
    K.sofa(at(s, 72.4, y, -11.5, 0), 3, 0x6a7f8c, 0xe3c65b); K.low(at(s, 72.4, y, -10.1), 1.3, 0.7); K.armchair(at(s, 74.6, y, -9.6, 3), TEAL); K.tv(at(s, 58.08, y, -8.6, 1), 1.9, 1); K.plant(at(s, 58.9, y, -11.2), 1.8);
    // cinema: seats in rising rows look at the wall towards the stern
    room(s, 58, 78, 1.2, 12.1, y, T.fabric, 0x3d4853, { spots: 4.5, ceiling: 0x5b6470 }); put(s, T.fabric, 0x4b5a68, 58.09, 58.12, 1.3, 12, y + 0.03, y + 2.69, false); { const f = at(s, 58.12, y, 7.2, 1); f('soft', T.paint, BLACK, 0, 0.3, 0.05, 6.8, 2.3, 0.08)('box', T.glow, 0x4f8fc0, 0, 0.36, 0.09, 6.6, 2.18, 0.02)('box', T.glow, 0xf1dfae, 0, 0.36, 0.1, 6.6, 0.62, 0.02)('ball', T.glow, 0xfff3cf, 1.9, 1.75, 0.09, 0.5, 0.5, 0.06)('cone', T.glow, 0x2f6f7a, -1.5, 0.96, 0.1, 2.4, 1, 0.03)('cone', T.glow, 0x3f8a86, -0.3, 0.96, 0.105, 2, 0.6, 0.03); K.speaker(f.sub(-4.1, 0.35), 1.8); K.speaker(f.sub(4.1, 0.35), 1.8); }
    for (let i = 0; i < 4; i++) { const x = 64.6 + i * 2.5, h = i * 0.16; if (i) put(s, T.fabric, 0x4b5a68, x - 1, i === 3 ? 74.6 : x + 1.5, 3.4, 12, y, y + h); for (let j = 0; j < 4; j++) { const f = at(s, x + 0.2, y + h, 4.5 + j * 1.95, 3); K.sofa(f, 1.75, i % 2 ? 0x54506e : BLUE, SKY); } put(s, T.glow, LAMP, x - 1.01, x - 0.98, 3.5, 11.9, y + max(0.03, h - 0.04), y + max(0.05, h - 0.02), false); }
    for (const x of [62, 66, 70, 74]) { sconce(at(s, x, y, 12.02, 2)); if (x > 62 && x < 74) sconce(at(s, x, y, 1.28, 0)); } K.counter(at(s, 77.92, y, 6, 3), 2.4, WALNUT, PALE); { const f = at(s, 77.6, y, 6, 3); f('box', T.paint, 0xe3c65b, 0, 0.925, 0, 0.6, 0.12, 0.45)('box', T.metal, STEEL, 0, 1.55, 0, 0.6, 0.1, 0.45)('ball', T.plain, 0xf6ecc0, 0, 1, 0, 0.5, 0.34, 0.36).pane(0xc4dade, 0, 1.04, 0, 0.58, 0.52, 0.43); } K.plant(at(s, 77.2, y, 11.2), 1.8);
    return s;
  }, true);
  // L1: six cabins of the crew
  chunk(89, 4.4, CZ, 15, INDOOR, () => {
    const s = sheet(), y = L1, wide = 22 / 3; room(s, 78, 100, -1.2, 1.2, y, T.wood, 0xc9a77c, { spots: 4 }); RUNNER(s, 78, 100, y); hv(s, 100, -12.1, 12.1, y); K.picture(at(s, 99.92, y, 0, 3), 1.6, 1.1);
    for (const e of [-1, 1]) {
      hullWall(s, 78, 100, e, y, [6, 7, 8, 9, 10, 11]); room(s, 78, 100, ...(e < 0 ? [-12.1, -1.2] : [1.2, 12.1]), y, T.wood, 0xd6ba92, { spots: 3.6 }); hx(s, e * 1.2, 78, 100, y, [0, 1, 2].map(i => [78 + i * wide + (e > 0 ? 4 : wide - 4), 0.5]));
      for (let i = 0; i < 3; i++) {
        if (i) hv(s, 78 + i * wide, ...(e < 0 ? [-12.1, -1.2] : [1.2, 12.1]), y);
        const f = spot(s, 78 + i * wide, 78 + (i + 1) * wide, e, y, 1.2), c = [TEAL, BLUE, SAGE][i], w = wide - 0.08; bath(f, 2.8, 2.7, 1.7);
        K.bunk(f.sub(0.08, 4.2, 1), c); K.bunk(f.sub(0.08, 7, 1), c); K.closet(f.sub(5.9, 0.08), 2, PALE); K.desk(f.sub(w, 4.4, 3), 1.6, MAPLE); K.chair(f.sub(w - 1, 4.4, 1), c, MAPLE); K.tv(f.sub(w, 7.4, 3), 1.2, 1.2); K.shelf(f.sub(w, 7.4, 3), 1.6, 0.9, 30 + i + 3 * (e > 0), 'books', MAPLE);
        K.sofa(f.sub(3.7, 10.3, 2), 2.4, 0xdfe3e2, c); K.low(f.sub(3.7, 9), 0.9, 0.5, MAPLE); K.rug(f.sub(4, 6), 2.6, 4, c); K.picture(f.sub(w, 2.7, 3), 0.9, 0.7, [c, SAND, SKY]);
      }
    }
    return s;
  }, true);

  // ---- Who and what is where ----
  const E = PI / 2, sitting = (x, y, v, q, pose = 'sit', h = 0.5) => [x, y + h, CZ + v, pose, q * E], standing = (x, y, v, q, pose = 'stand') => [x, y, CZ + v, pose, q * E];
  const PEOPLE = [
    // crew: bridge, galley, reception, pool bar, engine room
    sitting(88.7, D3, -1.3, 1, 'type', 0.54), standing(86.4, D3, 2.3, 1, 'look'), standing(65.4, M, 9.15, 0, 'cook'), standing(57.3, M, -8.4, 3), standing(5.6, M, -10.05, 0, 'work'), sitting(60.6, L0, -9.7, 2, 'type', 0.54), standing(-10.2 + 0.75, L0, -7.2, 3, 'work'),
    // guests around the pool and on the sun deck
    sitting(5.05, M, -8.45, 2, 'eat', 0.72), sitting(-17.45, M, -6.6, 0, 'lie'), sitting(-10.75, M, 6.6, 2, 'lie'), sitting(-5.15, M, -6.6, 0, 'lie'), [-9.4, 5.68, CZ + 1.3, 'swim', E], [-15, 5.68, CZ - 1.6, 'swim', -E],
    sitting(49 + 1.45, SUN, 0.5, 3.2, 'sit', 0.42), sitting(49 + 0.75, SUN, 1.35, 2.35, 'sit', 0.42), sitting(47, SUN, -7.6, 0, 'lie'),
    // dinner on the aft deck, the club, library, cinema, crew mess, gym, beach club
    sitting(7.25, D2, 0.95, 2, 'eat'), sitting(8.15, D2, -0.95, 0, 'eat'), standing(36.3, D2, -1.2, 3, 'play'), standing(33.4, D2, 0.9, 1, 'wave'), sitting(62.8, D2, -6.4, 1), sitting(67.3, L1 + 0.16, 6, 3), sitting(65.41, L1, -8.4, 2, 'eat'), standing(-38.4, -0.9, 3.4, 3, 'look'),
  ];
  // Rounds of the decks: corners [x, v], filled up to a point every metre
  const lane = (y, corners) => corners.flatMap(([x, v], i) => { const [x1, v1] = corners[(i + 1) % corners.length], n = ceil(hypot(x1 - x, v1 - v)); return Array.from({ length: n }, (_, k) => [lerp(x, x1, k / n), y, CZ + lerp(v, v1, k / n)]); });
  const WALK = [
    lane(M, [[2.45, -11], [3.2, -12.05], [9.4, -12.05], [12, -11.9], [108, -11.9], [112.6, -11.2], [114.5, -9.4], [114.5, 9.4], [112.6, 11.2], [108, 11.9], [3.2, 11.95], [2.45, 11]]),
    lane(D2, [[17, -9.6], [18.4, -10.4], [20.6, -11.3], [104.6, -11.3], [106.6, -10.2], [107.2, -9], [107.2, 9], [106.6, 10.2], [104.6, 11.3], [20.6, 11.3], [18.4, 10.4], [17, 9.6]]),
  ];
  const spots = list => list.map(([x, y, v, ...rest]) => [x, y, CZ + v, ...rest]);
  const CRATES = spots([[40.6, M, 4], [72.8, M, -8.6], [73, M, 2.4], [103, M, 4.5], [40.8, D2, 8.6], [78.8, D2, -3], [78.6, D2, 2.6], [57.6, D3, -2.6], [84, D3, -6], [-27.4, L0, 10.4], [11.8, L0, 2.6], [15, L0, -3], [82.4, L0, 0], [59.2, L1, -3], [76.6, L1, 2.4]]);
  const CAMERAS = spots([[57.03, TOP, 5, -0.2], [57.03, TOP, -5, -2.95], [77.95, TOP, 0.4, 1.2], [137.04, 9.9, 5.35, PI / 2, 1]]); // on the rim of the top deck and on the fence of the court
  const DUCKS = spots([[-25.2, M, 3.4], [-1.4, M, 0], [139.6, M, 3], [115, M, -4], [14.6, D2, 3], [107.4, D2, -4], [22, D3, 8.6], [41.6, D3, -9], [63, SUN, 7], [92.6, SUN, -4.6]]);

  // ---- Jet skis: each ride is worked out once as a table over time, so it is always the same and can be checked ----
  const G = 9.81, ROUND = 130, TICK = 0.05, SEATS = [0, 1, 2, 3, 4], START = [0, 56, 0, 44, 0], HOP = { h: 3.3, s: 5.2, f: 6.3 }, STUNTS = ['hshhfhsh', 'shhfhhsh', 'hhshhfhs', 'fhhshshh', 'hshhshfh']; // speed upwards of a hop, a spin, a back flip
  const ease = k => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };
  let rides;
  function ride(i) {
    const lane = 32 + 6 * i, slot = -10 + 5 * i, out = -64 - 5 * i, bow = 178 + 5 * i, home = -42.9;
    let way = [[home, slot], [out, slot], [out, -lane], [bow, -lane], [bow, lane], [out, lane], [out, slot], [home, slot]].flatMap(([x, v], k, all) => { if (!k) return [[x, v]]; const [x0, v0] = all[k - 1], n = round(hypot(x - x0, v - v0)); return Array.from({ length: n }, (_, j) => [lerp(x0, x, (j + 1) / n), lerp(v0, v, (j + 1) / n)]); });
    for (const c of [0, 1]) { const line = Float64Array.from(way, p => p[c]); for (let pass = 0; pass < 160; pass++) for (let k = 1, last = line[0]; k < line.length - 1; k++) { const own = line[k]; line[k] = (last + 2 * own + line[k + 1]) / 4; last = own; } way.forEach((p, k) => { p[c] = line[k]; }); } // rounds the corners
    const middle = way.reduce((best, p, k) => p[0] > way[best][0] ? k : best, 0), jumps = [];
    for (let j = 0; j < 8; j++) { // four jumps on each side of the ship, and a carved S after each
      const dir = j < 4 ? 1 : -1, x0 = j < 4 ? -20 + 50 * j : 140 - 50 * (j - 4), side = k => (k < middle) === (dir > 0) && abs(way[k][1]) > lane - 1;
      jumps.push({ k: way.findIndex((p, k) => side(k) && (p[0] - x0) * dir >= 0), up: HOP[STUNTS[i][j]], kind: STUNTS[i][j] });
      if (j % 4 < 3) way = way.map((p, k) => { const q = ((p[0] - x0) * dir - 15) / 30; return side(k) && q > 0 && q < 1 ? [p[0], p[1] + 2.4 * sin(PI * q) ** 2 * sin(2 * PI * q) * dir] : p; });
    }
    const n = way.length, far = [0], yaw = [], bend = [], v = [], when = [0];
    for (let k = 1; k < n; k++) far.push(far[k - 1] + hypot(way[k][0] - way[k - 1][0], way[k][1] - way[k - 1][1]));
    for (let k = 0; k < n; k++) { const a = way[max(k - 1, 0)], b = way[min(k + 1, n - 1)], y = atan2(b[0] - a[0], b[1] - a[1]); yaw.push(k ? y + 2 * PI * round((yaw[k - 1] - y) / 2 / PI) : y); }
    for (let k = 0; k < n; k++) { const a = max(k - 2, 0), b = min(k + 2, n - 1); bend.push((yaw[b] - yaw[a]) / (far[b] - far[a])); }
    for (let k = 0; k < n; k++) { let top = min(7.7, sqrt(4.6 / max(abs(bend[k]), 0.01))); for (const j of jumps) if (far[k] > far[j.k] - 9 && far[k] < far[j.k] + 9.6 * 2 * j.up / G + 1) top = 9.6; if (far[n - 1] - far[k] < 10) top = min(top, 2.6); v.push(top); }
    v[0] = v[n - 1] = 0;
    for (let k = 1; k < n; k++) v[k] = min(v[k], sqrt(v[k - 1] ** 2 + 4.4 * (far[k] - far[k - 1])));
    for (let k = n - 2; k >= 0; k--) v[k] = min(v[k], sqrt(v[k + 1] ** 2 + 4 * (far[k + 1] - far[k])));
    for (let k = 1; k < n; k++) when.push(when[k - 1] + 2 * (far[k] - far[k - 1]) / (v[k] + v[k - 1]));
    const rows = []; // x, y, v, yaw, pitch (bow up), roll, speed, 1 in the air
    for (let t = 0, k = 0; t < when[n - 1]; t += TICK) {
      while (when[k + 1] < t) k++;
      const q = (t - when[k]) / (when[k + 1] - when[k]), mix = list => lerp(list[k], list[k + 1], q), speed = mix(v), left = far[n - 1] - mix(far), slide = ease((9 - left) / 5.5); // comes in with half a turn, so that the bow points out again
      let y = 0.03 * sin(t * 4.3 + i), turn = mix(yaw) + PI * slide, pitch = 0.05 * ease(speed / 5), roll = atan(speed ** 2 * mix(bend) / G) + 0.25 * sin(PI * slide), air = 0;
      for (const j of jumps) {
        const u = t - when[j.k], fly = 2 * j.up / G, after = u - fly;
        if (u <= -0.5) continue;
        if (j.kind === 's') turn += 2 * PI * ease(u / fly); if (j.kind === 'f') pitch += 2 * PI * ease(u / fly);
        if (u < 0) { y -= 0.14 * sin(PI * (u + 0.5) * 2); pitch += 0.3 * ease((u + 0.5) * 2); } else if (after < 0) { y = j.up * u - G / 2 * u * u; pitch += 0.3 - 0.44 * u / fly; roll = 0; air = 1; } else { y -= 0.24 * sin(PI * after * 2) * exp(-2.5 * after); pitch -= 0.14 * exp(-4 * after) * cos(6 * after); }
      }
      rows.push([lerp(way[k][0], way[k + 1][0], q), y, lerp(way[k][1], way[k + 1][1], q), turn, pitch, roll, speed, air]);
    }
    return { rows, slot: [home, slot], long: far[n - 1], time: when[n - 1] };
  }
  // Where jet ski i is at a time; in between it rests at the dock
  function skiAt(i, time, to = []) {
    rides ??= SEATS.map(ride);
    const { rows, slot } = rides[i], t = (time + START[i]) % ROUND / TICK, k = floor(t), a = rows[k], b = rows[k + 1];
    if (!b) { to[0] = slot[0]; to[1] = 0.03 * sin(time * 1.4 + i); to[2] = slot[1]; to[3] = -PI / 2; to[4] = 0.02 * sin(time * 1.1 + 2 * i); to[5] = 0.04 * sin(time * 1.7 + i); to[6] = to[7] = 0; return to; }
    for (let c = 0; c < 8; c++) to[c] = c === 7 ? a[7] : lerp(a[c], b[c], t - k);
    return to;
  }
  const ROWS_OF = (jacket, legs, hair, c, c2) => { // a jet ski with its rider in one mesh, turning about a point 0.6 m above the bottom
    const rows = [], f = (shape, tex, colour, x, h, w, sx, sy, sz, _, rx = 0, rz = 0) => { rows.push([shape, tex, colour, x, h + sy / 2 - 0.6, w, sx, sy, sz, rx, 0, rz]); return f; };
    const bone = (tex, colour, a, b, wide, deep = wide) => { const d = b.map((n, k) => n - a[k]), long = hypot(...d); rows.push(['soft', tex, colour, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 0.6, (a[2] + b[2]) / 2, wide, long + wide * 0.5, deep, Math.acos(d[1] / long), atan2(d[0], d[2]), 0]); };
    K.ski(f, c, c2); const SKIN = 0xb98463;
    bone(T.plain, jacket, [0, 0.93, -0.52], [0, 1.38, -0.2], 0.36, 0.25); bone(T.plain, SKIN, [0, 1.42, -0.17], [0, 1.52, -0.12], 0.1); f('ball', T.plain, SKIN, 0, 1.48, -0.09, 0.19, 0.24, 0.21)('ball', T.plain, hair, 0, 1.52, -0.115, 0.215, 0.22, 0.22)('box', T.plain, DARK, 0, 1.6, 0.012, 0.15, 0.045, 0.03);
    for (const e of [-1, 1]) { const elbow = [e * 0.36, 1.08, 0.04], knee = [e * 0.33, 0.95, 0.02], heel = [e * 0.4, 0.58, -0.3]; bone(T.plain, jacket, [e * 0.19, 1.36, -0.2], elbow, 0.12); bone(T.plain, SKIN, elbow, [e * 0.38, 0.9, 0.34], 0.085); bone(T.plain, legs, [e * 0.12, 0.93, -0.5], knee, 0.16); bone(T.plain, SKIN, knee, heel, 0.11); f('soft', T.fabric, DARK, e * 0.4, 0.52, -0.24, 0.1, 0.08, 0.27); }
    return rows;
  };
  const RIDERS = [[0xe3c65b, 0x22262b, 0x3a2a20, WHITE, TEAL], [0x7fd0d6, 0x2b4a6b, 0x1c1a19, 0xe3c65b, DARK], [0x8f6bb0, 0x22262b, 0xc9a86a, WHITE, 0x6a4c93], [0xb9d65a, 0x3f4a3a, 0x4a3424, 0x2b4a6b, 0xb9d65a], [WHITE, 0x2f7f86, 0x2a211c, 0x3f7fb0, WHITE]];

  // ---- Basketball on the foredeck: a played scene of 24 s, over and over. Places are from the middle of the court ----
  const COURT = [127.5, M, CZ], RING = [7.39, 3.05], SCENE = 24;
  const RUNS = [
    [[-5, 0], [-1, -1.5], [1.5, -3], [3.5, -3.2], [0, -2.4], [-4, -2.4], [-6.3, 1], [-5.7, 1.4]], [[-4, 3.2], [1, 2.8], [3.4, 2.4], [4.8, 3], [1, 2.7], [-3, 3.2], [-4.5, 3.4], [-2.4, 3.2]], [[-2, -3.2], [3, -2.4], [5, -1.5], [4.4, -0.7], [2, -1], [-2, -1.2], [-3.2, -3.2], [-3.2, -3.6]],
    [[-2.6, 1], [1.2, 0.4], [4.6, 0.7], [6.3, 0.9], [1, 0.8], [-3, 1.3], [-4.6, -0.2], [-3, 0.4]], [[-0.5, -1.4], [2.4, 0.9], [5.9, -3], [5.8, -2.6], [-1, -0.4], [-4.4, -0.3], [-2.4, -1.4], [-1.2, -1]],
  ];
  const HOLDS = [[0, 3, 0], [3.7, 6, 1], [6.6, 8.2, 2, 1], [10.15, 13, 3], [13.7, 15.5, 4, -1], [17.45, 21, 0], [21.7, 22.6, 1], [23.2, 24, 0]]; // from, to, who, then the ring that gets a shot
  const runner = (i, t, to) => { // x, v and the speed in both directions
    const u = ((t % SCENE) + SCENE) % SCENE / 3, k = floor(u), q = u - k, p = [7, 0, 1, 2].map(d => RUNS[i][(k + d) % 8]);
    for (const c of [0, 1]) { const [a, b, d, e] = p.map(n => n[c]), m = (d - a) / 2, n = (e - b) / 2, A = 2 * b - 2 * d + m + n, B = 3 * d - 3 * b - 2 * m - n; to[c] = ((A * q + B) * q + m) * q + b; to[c + 2] = ((3 * A * q + 2 * B) * q + m) / 3; }
    return to;
  };
  const facing = ([x, v, dx, dv], ball) => { const bx = ball[0] - x, bv = ball[2] - v, l = hypot(bx, bv) || 1; return atan2(dx + 0.9 * bx / l, dv + 0.9 * bv / l); };
  const arc = (a, b, long, q) => [lerp(a[0], b[0], q), lerp(a[1], b[1], q) + G / 2 * long * long * q * (1 - q), lerp(a[2], b[2], q)];
  function ballAt(time) {
    const t = time % SCENE, k = HOLDS.findLastIndex(h => h[0] <= t), [from, to, who, side] = HOLDS[k], next = HOLDS[(k + 1) % HOLDS.length];
    const held = (t, [from, to, who, side]) => { // dribbled at the right hand, lifted in front of the chest or over the head at both ends
      const p = runner(who, t, []), a = atan2(p[2] + (t > 8.2 && t < 16 ? -1 : 1), p[3]), /* also faces the ring it plays at, so a stop does not turn it round */ up = 1 - ease(min((t - from) / 0.4 + (from ? 0 : 1), (to - t) / 0.4 + (to === SCENE ? 1 : 0))), top = side && t > to - 0.5 ? 2.15 : 1.25;
      return [p[0] + 0.42 * sin(a) - 0.2 * (1 - up) * cos(a), lerp(0.13 + 0.82 * abs(cos(PI * 1.7 * t)), top, up), p[1] + 0.42 * cos(a) + 0.2 * (1 - up) * sin(a)];
    };
    if (t <= to) return held(t, HOLDS[k]);
    const start = held(to, HOLDS[k]), end = held(next[0], next);
    if (!side) return arc(start, end, next[0] - to, (t - to) / (next[0] - to));
    const u = t - to, ring = [side * RING[0], RING[1], 0], floorAt = [ring[0], 0.13, 0];
    return u < 0.95 ? arc(start, ring, 0.95, u / 0.95) : u < 1.45 ? arc(ring, floorAt, 0.5, (u - 0.95) / 0.5) : arc(floorAt, end, 0.5, (u - 1.45) / 0.5);
  }

  // ---- What moves, and what needs its own material ----
  function live(view) {
    const { THREE, scene } = view;
    World.load(SHELL); // fills PANES
    // glass: from outside nearly black and shining, from inside clear
    const g = new THREE.BufferGeometry(), idx = PANES.flatMap((_, i) => [0, 1, 2, 0, 2, 3].map(k => i * 4 + k));
    g.setAttribute('position', new THREE.Float32BufferAttribute(PANES.flatMap(q => q.flatMap(([x, y, v]) => [x, y, CZ + v])), 3)); g.setIndex(idx); g.computeVertexNormals();
    for (const [side, color, opacity, roughness] of [[THREE.FrontSide, '#0b1218', 0.9, 0.06], [THREE.BackSide, '#9fc0cc', 0.14, 0.1]]) { const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color, opacity, roughness, metalness: 0.3, envMapIntensity: 1.3, transparent: true, side, depthWrite: false })); m.matrixAutoUpdate = false; scene.add(m); }
    // pool and whirlpools: ripples from a small picture of sine waves that slides along
    const N = 64, bump = new Uint8Array(N * N * 4), wave = (i, j, a, b, p) => sin((i * a + j * b) * 2 * PI / N + p);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const nx = wave(i, j, 2, 1, 0) + wave(i, j, 3, -2, 1) + 0.7 * wave(i, j, 5, 4, 2), ny = wave(i, j, -1, 2, 4) + wave(i, j, 2, 3, 5) + 0.7 * wave(i, j, -4, 5, 3); bump.set([128 + 30 * nx, 128 + 30 * ny, 235, 255], (j * N + i) * 4); }
    const ripple = new THREE.DataTexture(bump, N, N); ripple.wrapS = ripple.wrapT = THREE.RepeatWrapping; ripple.magFilter = THREE.LinearFilter; ripple.minFilter = THREE.LinearMipmapLinearFilter; ripple.generateMipmaps = true; ripple.needsUpdate = true;
    const still = [false, true].map(bubbles => {
      const p = [], uv = [], index = [];
      for (const [x, y, v, l, w, round] of WATERS) if (!!round === bubbles) { const n = round ? 24 : 4, first = p.length / 3; for (let i = 0; i < n; i++) { const a = (i + 0.5) * 2 * PI / n, k = round ? 0.5 : SQRT1_2, px = x + l * k * sin(a), pz = CZ + v + w * k * cos(a); p.push(px, y, pz); uv.push(px / (round ? 1.1 : 4), pz / (round ? 1.1 : 4)); if (i > 1) index.push(first, first + i - 1, first + i); } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(index); g.computeVertexNormals();
      const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: bubbles ? '#bfeef0' : '#2fb3c4', transparent: true, opacity: bubbles ? 0.62 : 0.6, roughness: 0.08, normalMap: ripple, normalScale: new THREE.Vector2(1, 1).multiplyScalar(bubbles ? 1.1 : 0.45), envMapIntensity: 1.1, depthWrite: false })); m.receiveShadow = true; m.renderOrder = -1; scene.add(m); return m;
    });
    // ensign at the stern
    const cloth = new THREE.PlaneGeometry(2.7, 1.6, 12, 4), hem = cloth.attributes.position.array.slice(), paint = document.createElement('canvas'), ink = paint.getContext('2d');
    paint.width = 270; paint.height = 160; ink.fillStyle = '#f6f6f2'; ink.fillRect(0, 0, 270, 160); ink.fillStyle = '#223d5c'; ink.fillRect(0, 0, 270, 44); ink.fillRect(0, 116, 270, 44); ink.fillStyle = '#2f7f86'; ink.beginPath(); ink.arc(135, 80, 26, 0, 7); ink.fill();
    const colours = new THREE.CanvasTexture(paint); colours.colorSpace = THREE.SRGBColorSpace;
    const flag = new THREE.Mesh(cloth, new THREE.MeshStandardMaterial({ map: colours, side: THREE.DoubleSide, roughness: 0.9 })); flag.position.set(-28.25, 9.35, CZ); scene.add(flag);
    // jet skis and the game
    const skis = RIDERS.map(r => { const m = view.model(ROWS_OF(...r)); m.rotation.order = 'YXZ'; scene.add(m); return m; }), foam = Wake.create(view, SEATS.length), where = [];
    const boxes = SEATS.flatMap(() => [{ p: [0, -50, 0], h: [0.55, 0.42, 1.5], yaw: 0 }, { p: [0, -50, 0], h: [0.3, 0.4, 0.4], yaw: 0 }]);
    const shirt = (colour, shorts, hair) => [['soft', T.plain, colour, 0, 1.2, 0, 0.42, 0.62, 0.25], ['soft', T.plain, shorts, 0, 0.88, 0, 0.38, 0.3, 0.27], ['cyl', T.plain, 0xa87452, 0, 1.54, 0, 0.11, 0.12, 0.11], ['ball', T.plain, 0xa87452, 0, 1.68, 0.02, 0.2, 0.26, 0.22], ['ball', T.plain, hair, 0, 1.71, -0.01, 0.22, 0.23, 0.23]];
    const teams = [view.crowd(shirt(0xf3f3f0, 0x223d5c, 0x2a211c), 3), view.crowd(shirt(0x2f7f86, 0x22262b, 0x1c1a19), 2)], limbs = view.crowd([['soft', T.plain, 0xffffff, 0, 0, 0, 1, 1, 1]], 50), ball = view.model([['ball', T.plain, 0xe6dccb, 0, 0, 0, 0.24, 0.24, 0.24], ['cyl', T.plain, NAVY, 0, 0, 0, 0.243, 0.03, 0.243], ['cyl', T.plain, NAVY, 0, 0, 0, 0.243, 0.03, 0.243, PI / 2]]);
    scene.add(ball); for (const m of [...teams, limbs]) m.castShadow = false; // the shadow map is only drawn now and then: things that move get soft spots
    const spots = Array.from({ length: 10 }, (_, i) => { const m = i < 5 ? view.blob(0.75, 0.75) : view.blob(1.5, 2.9); m.visible = i < 5; scene.add(m); return m; }); // the jet skis' spots wait hidden, else they lie under the start in the town
    const game = [...teams, limbs, ball, ...spots.slice(0, 5)], tone = new THREE.Color(); for (let i = 0; i < 50; i++) limbs.setColorAt(i, tone.set(i % 10 > 7 ? '#f0f0ec' : '#a87452'));
    const spin = new THREE.Matrix4(), from = new THREE.Vector3(), way = new THREE.Vector3(), size = new THREE.Vector3(), turn = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), stride = [0, 1, 2, 3, 4];
    const bone = (i, a, b, wide) => { from.set(...a); way.set(...b).sub(from); const long = way.length(); from.addScaledVector(way, 0.5); limbs.setMatrixAt(i, spin.compose(from, turn.setFromUnitVectors(UP, way.divideScalar(long || 1)), size.set(wide, long + wide * 0.5, wide))); };
    function play(t, dt) {
      const at = ballAt(t); ball.position.set(COURT[0] + at[0], COURT[1] + at[1], COURT[2] + at[2]); ball.rotation.set(t * 5, 0, t * 2);
      for (let i = 0; i < 5; i++) {
        const p = runner(i, t, []), speed = hypot(p[2], p[3]), pace = min(speed / 3, 1), yaw = facing(p, at), c = cos(yaw), s = sin(yaw), a = stride[i] += dt * (2.2 + 2.3 * speed) * ease(speed / 0.5);
        const shot = HOLDS.find(h => h[3] && h[2] === i && abs(t % SCENE - h[1] - 0.1) < 0.33), up = (shot ? 0.35 * (1 - ((t % SCENE - shot[1] - 0.1) / 0.33) ** 2) : 0) + 0.05 * pace * abs(sin(a));
        spots[i].position.set(COURT[0] + p[0] - 0.85 * up, COURT[1] + 0.03, COURT[2] + p[1] - 0.6 * up);
        const put = (u, y, w) => [COURT[0] + p[0] + c * u + s * w, COURT[1] + y + up, COURT[2] + p[1] - s * u + c * w];
        teams[+(i > 2)].setMatrixAt(i % 3, spin.makeRotationY(yaw).setPosition(COURT[0] + p[0], COURT[1] + up, COURT[2] + p[1]));
        for (const e of [0, 1]) {
          const n = i * 10 + e * 4, u = e ? 0.1 : -0.1, swing = sin(a + e * PI), hip = 0.75 * pace * swing + 0.1, bend = hip - 0.15 - 1.3 * pace * max(0, cos(a + e * PI)), knee = [u, 0.86 - 0.42 * cos(hip), 0.42 * sin(hip)], foot = [u, max(0.07, knee[1] - 0.4 * cos(bend)), knee[2] + 0.4 * sin(bend)];
          bone(n, put(u, 0.88, 0), put(...knee), 0.14); bone(n + 1, put(...knee), put(...foot), 0.1); bone(i * 10 + 8 + e, put(foot[0], foot[1] - 0.02, foot[2] - 0.06), put(foot[0], foot[1] - 0.03, foot[2] + 0.13), 0.095);
          // the hands swing with the run and reach for the ball when it is near
          const dx = at[0] - p[0], dv = at[2] - p[1], ball = [c * dx - s * dv, at[1] - up, s * dx + c * dv], arm = [u * 2.3, 1.42, 0], reach = ease((1.15 - hypot(...ball.map((q, k) => q - arm[k]))) / 0.4), rest = [u * 2.6, 1.02 + 0.12 * pace, 0.12 + 0.1 * pace - 0.26 * pace * swing];
          let hand = rest.map((q, k) => lerp(q, ball[k] + (k ? 0 : u * 1.1), reach)); const off = hypot(...hand.map((q, k) => q - arm[k])); if (off > 0.6) hand = hand.map((q, k) => arm[k] + (q - arm[k]) * 0.6 / off);
          const long = min(off, 0.6), out = sqrt(0.0961 - long * long / 4), elbow = [(arm[0] + hand[0]) / 2 + u * 3 * out, (arm[1] + hand[1]) / 2 - out * 0.7, (arm[2] + hand[2]) / 2 - out * 0.55];
          bone(n + 2, put(...arm), put(...elbow), 0.1); bone(n + 3, put(...elbow), put(...hand), 0.08);
        }
      }
      for (const m of [...teams, limbs]) m.instanceMatrix.needsUpdate = true;
    }
    let now = 1;
    return {
      step(dt, p) {
        const off = hypot(p[0] - clamp(p[0], -40, 160), p[2] - CZ);
        now += dt; const near = off < 700; if (skis[0].visible !== near) for (const m of skis) m.visible = near;
        if (near) {
          skis.forEach((m, i) => {
            const [x, y, v, yaw, pitch, roll, speed, air] = skiAt(i, now, where), s = sin(yaw), c = cos(yaw);
            m.position.set(x, SEA - 0.25 + 0.6 + y, CZ + v); m.rotation.set(-pitch, yaw, -roll);
            boxes[2 * i].p = [x, SEA + 0.17 + y, CZ + v]; boxes[2 * i + 1].p = [x - 0.25 * s, SEA + 0.98 + y, CZ + v - 0.25 * c]; boxes[2 * i].yaw = boxes[2 * i + 1].yaw = yaw;
            const over = max(0, y + 0.1); spots[5 + i].position.set(x - 0.85 * over, SEA + 0.12, CZ + v - 0.6 * over); spots[5 + i].rotation.y = yaw; spots[5 + i].visible = off < 150;
            if (!air && speed > 0.5) foam.put(i, x + 0.8 * s, CZ + v + 0.8 * c, now);
          });
          foam.draw(now);
        }
        const watched = hypot(p[0] - COURT[0], p[2] - CZ) < 260; if (ball.visible !== watched) for (const m of game) m.visible = watched;
        if (watched) play(now, dt);
        if (off > 500) return;
        ripple.offset.set(now * 0.03, now * 0.022);
        if (off < 150) { const a = cloth.attributes.position; for (let i = 0; i < a.count; i++) { const u = 1.35 + hem[i * 3], k = u / 2.7; a.setXYZ(i, -u - 0.36 * (hem[i * 3 + 1] - 0.8) * -1, hem[i * 3 + 1] - 0.25 * k * k, 0.24 * k * sin(now * 5 - u * 3.2) + 0.1 * k * sin(now * 7.3 + hem[i * 3 + 1] * 2)); } a.needsUpdate = true; cloth.computeVertexNormals(); }
      }, boxes, targets: () => [],
    };
  }
  World.areas.push({ name: 'liner', crates: CRATES, cameras: CAMERAS, ducks: DUCKS, people: PEOPLE, walk: WALK, walkers: 5, live, skiAt, ballAt, panes: PANES });
  World.inPool = (x, y, z) => x > POOL[0] && x < POOL[1] && z > CZ + POOL[2] && z < CZ + POOL[3] && Math.abs(y - 5) < 0.4;
  if (typeof module !== 'undefined') module.exports = World;
})(typeof module !== 'undefined' ? require('./world.js') : World);
