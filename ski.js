// The ski resort on the big mountain in the north: five pistes, a chairlift and a drag lift, a snow park, a village at the bottom,
// a restaurant half way up and a bar on the top. Skiers, chairs, skaters and the snow groomer move in live()
(World => {
  const { T, sheet, chunk, rng, pick } = World, N = World.NORTH, { sin, cos, min, max, abs, hypot, floor, ceil, round, atan, atan2, sqrt, PI } = Math;
  const clamp = (n, a, b) => min(b, max(a, n)), smooth = (a, b, n) => { const t = clamp((n - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t;
  const SNOW = 0xe4eaf2, PACKED = 0xd6dee8, WINE = 0x6e1a30, BLUE = 0x1f5fa8, GREEN = 0x1f7d4c, BLACK = 0x17191c, STEEL = 0x9aa3aa, WOOD = 0x9c6b40, DARKWOOD = 0x5f3d25, PALE = 0xd8b98c;

  // ---- The ground: level places first, then the pistes between them ----
  const V = N.pad(366, -767, 76, 40, { y: 8.4 }), RUN = N.pad(412, -828, 82, 9, { y: 12, soft: 12 }), HALF = N.pad(524, -1066, 36, 17, { y: 93 }), TOP = N.pad(400, -1306, 26, 20, { y: 205, soft: 34 });
  const PISTES = [
    { name: 1, colour: BLUE, w: 30, even: 70, steep: 0.42, way: [[424, -1306], [476, -1310], [540, -1292], [604, -1246], [630, -1180], [606, -1120], [596, -1070], [636, -1030], [662, -980], [644, -922], [592, -884], [530, -856], [478, -836]] },
    { name: 2, colour: WINE, w: 28, even: 64, steep: 0.5, way: [[384, -1302], [346, -1262], [306, -1200], [318, -1120], [292, -1040], [298, -960], [330, -900], [350, -836]] },
    { name: 3, colour: BLACK, w: 26, even: 60, steep: 0.5, way: [[410, -1290], [424, -1230], [440, -1160], [422, -1090], [436, -1020], [424, -950], [416, -890], [412, -836]] },
    { name: 4, colour: GREEN, w: 22, even: 60, steep: 0.42, way: [[510, -1056], [512, -1000], [494, -945], [516, -895], [502, -862], [474, -836]] },
    { name: 5, colour: BLACK, w: 38, even: 80, steep: 0.4, park: true, way: [[546, -1050], [556, -1000], [562, -950], [556, -900], [536, -858], [492, -836]] },
  ];
  for (const p of PISTES) p.way = N.road(p.way, { w: p.w, kind: 'piste', soft: 12, even: p.even, steep: p.steep });
  const street = N.road([[300, -790], [318, -784], [344, -781], [390, -781], [438, -781]], { w: 7, kind: 'piste' });
  const DRAG = { from: [447, -829], to: [489, -1058] }; // the skiers stand on this ground, so it gets its own smooth track
  N.road([0.03, 0.35, 0.68, 0.98].map(f => [mix(DRAG.from[0], DRAG.to[0], f), mix(DRAG.from[1], DRAG.to[1], f)]), { w: 6, kind: 'piste', soft: 9, even: 40, steep: 0.55 });
  const KIDS = N.road([[280, -874], [285, -850], [292, -824]], { w: 24, kind: 'piste', soft: 10, even: 24, steep: 0.34 }); // the practice slope
  const CHAIR = { from: [372, -829], to: [393, -1296] };
  N.clear([CHAIR.from, CHAIR.to], 20); N.clear([DRAG.from, DRAG.to], 14);
  const TRAIL = [[262, -806], [238, -816], [222, -840], [224, -868], [244, -886], [261, -872], [262, -840]]; // a round through the woods for snowshoes and sledges
  N.clear([...TRAIL, TRAIL[0]], 5);

  // ---- Ways: points every metre, and places in between ----
  function every(points, step = 1) { // [x, z] at equal distances
    const out = [points[0]]; let left = step;
    for (let i = 1; i < points.length; i++) {
      const [a, b] = points[i - 1], [c, d] = points[i], l = hypot(c - a, d - b); let at = left;
      for (; at <= l; at += step) out.push([mix(a, c, at / l), mix(b, d, at / l)]);
      left = at - l;
    }
    return out;
  }
  // The place s metres along a way and u metres to the right of it, with the heading
  function on(pts, s, u, out = {}) {
    s = clamp(s, 0, pts.length - 1.001);
    const i = floor(s), f = s - i, a = pts[i], b = pts[i + 1], p = pts[max(0, i - 4)], q = pts[min(pts.length - 1, i + 5)], l = hypot(q[0] - p[0], q[1] - p[1]) || 1, tx = (q[0] - p[0]) / l, tz = (q[1] - p[1]) / l;
    out.x = mix(a[0], b[0], f) - tz * u; out.z = mix(a[1], b[1], f) + tx * u; out.head = atan2(tx, tz);
    return out;
  }
  // Points [x, y, z, speed] of a closed way, read by time: at(t, out) gives the place. on[i] is the time at point i
  function timed(pts) {
    const cum = [0]; pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; cum.push(cum[i] + hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) / ((p[3] + q[3]) / 2)); });
    const T = cum.at(-1), n = ceil(T / 0.2), list = new Float32Array(n * 3 + 3);
    for (let k = 0, i = 0; k <= n; k++) { const t = min(T * k / n, T - 1e-6); while (cum[i + 1] <= t) i++; const f = (t - cum[i]) / (cum[i + 1] - cum[i]), p = pts[i], q = pts[(i + 1) % pts.length]; for (let j = 0; j < 3; j++) list[k * 3 + j] = mix(p[j], q[j], f); }
    return { T, on: cum, at(t, out = []) { const k = ((t / T) % 1 + 1) % 1 * n, i = floor(k) * 3, f = k - floor(k); for (let j = 0; j < 3; j++) out[j] = mix(list[i + j], list[i + j + 3], f); return out; } };
  }
  for (const p of PISTES) p.line = every(p.way.map(q => [q[0], q[2]]));

  // ---- A sheet seen from a place: x to the side, z ahead, turned by yaw ----
  function at(s, x, y, z, yaw = 0) {
    const c = cos(yaw), n = sin(yaw), X = (a, b) => x + a * c + b * n, Z = (a, b) => z - a * n + b * c;
    const o = {
      s, yaw, spot: (a, h, b) => [X(a, b), y + h, Z(a, b)], at: (a, h, b, turn = 0) => at(s, X(a, b), y + h, Z(a, b), yaw + turn),
      add(shape, tex, colour, a, h, b, sx, sy, sz, rx = 0, ry = 0, rz = 0) { s.add(shape, tex, colour, X(a, b), y + h, Z(a, b), sx, sy, sz, rx, ry + yaw, rz); },
      pane(tex, colour, a, h, b, sx, sy, sz, rx = 0, ry = 0) { s.pane(tex, colour, X(a, b), y + h, Z(a, b), sx, sy, sz, rx, ry + yaw, 0); },
      mark(tex, colour, a, h, b, sx, sy, sz, ry = 0) { s.mark(tex, colour, X(a, b), y + h, Z(a, b), sx, sy, sz, 0, ry + yaw, 0); },
      solid(a, h, b, sx, sy, sz, ry = 0) { s.solid(X(a, b), y + h, Z(a, b), sx, sy, sz, ry + yaw); },
      block(tex, colour, a, h, b, sx, sy, sz, ry = 0) { s.block(tex, colour, X(a, b), y + h, Z(a, b), sx, sy, sz, ry + yaw); },
      pole(tex, colour, a, h, b, d, high) { s.add('cyl', tex, colour, X(a, b), y + h, Z(a, b), d, high, d); s.solid(X(a, b), y + h, Z(a, b), max(0.08, d * 0.8), high, max(0.08, d * 0.8), yaw); },
    };
    return o;
  }
  const ground = (s, x, z, yaw, up = 0) => at(s, x, World.floor(x, z) + up, z, yaw);

  // ---- Lifts: two wheels, towers and a rope that sags between them. d = metres from the lower wheel, side > 0 = right hand, where it goes up ----
  function lift({ from: [x0, z0], to: [x1, z1], gauge, desk, high, towers, need, v, slow, flat }) {
    const long = hypot(x1 - x0, z1 - z0), ux = (x1 - x0) / long, uz = (z1 - z0) / long, g = gauge / 2, spot = (d, side) => [x0 + ux * d - uz * side, z0 + uz * d + ux * side];
    const under = d => max(...[-g - 1, -g, 0, g, g + 1].map(e => World.floor(...spot(d, e)))), low = World.floor(x0, z0) + desk, up = World.floor(x1, z1) + desk;
    const supports = [[-g, low], [flat, low], ...Array.from({ length: towers }, (_, i) => { const d = mix(flat, long - flat, (i + 0.45) / (towers - 0.1)); return [d, under(d) + high]; }), [long - flat, up], [long + g, up]];
    const rope = d => { let i = 1; while (i < supports.length - 1 && supports[i][0] < d) i++; const [a, h] = supports[i - 1], [b, k] = supports[i], f = clamp((d - a) / (b - a), 0, 1); return mix(h, k, f) - (b - a > 15 ? 0.045 * (b - a) * f * (1 - f) : 0); };
    for (let turn = 0; turn < 6; turn++) for (let i = 2; i < supports.length - 1; i++) { // taller towers until everything below the rope is free
      let short = 0; for (let d = supports[i - 1][0]; d < supports[i][0]; d += 1) if (d > flat + 8 && d < long - flat - 8) short = max(short, under(d) + need - rope(d));
      if (short > 0) for (const k of [i - 1, i]) if (k > 1 && k < supports.length - 2) supports[k][1] += short;
    }
    const pts = [], pace = d => mix(slow, v, smooth(flat - 3, flat + 8, min(d, long - d))), put = (d, side) => { const [x, z] = spot(d, side); pts.push([x, rope(d), z, pace(d)]); }, n = floor(long), arc = 9;
    for (let d = 0; d <= n; d++) put(d, g);
    for (let k = 1; k < arc; k++) put(long + g * sin(PI * k / arc), g * cos(PI * k / arc));
    for (let d = n; d >= 0; d--) put(d, -g);
    for (let k = 1; k < arc; k++) put(-g * sin(PI * k / arc), -g * cos(PI * k / arc));
    return { long, g, gauge, spot, supports, rope, under, flat, desk, low, up, yaw: atan2(ux, uz), loop: timed(pts) };
  }
  const chair = Object.assign(lift({ ...CHAIR, gauge: 5, desk: 4.3, high: 10.5, towers: 10, need: 7.6, v: 5, slow: 1.3, flat: 10 }), { count: 44, seats: 4 });
  const drag = Object.assign(lift({ ...DRAG, gauge: 2.4, desk: 4.6, high: 6, towers: 6, need: 4.4, v: 2.8, slow: 2.4, flat: 5 }), { count: 34, seats: 2 });
  chair.tOn = chair.loop.on[4]; chair.tOff = chair.loop.on[floor(chair.long) - 5]; drag.tOn = drag.loop.on[5]; drag.tOff = drag.loop.on[floor(drag.long) - 5];

  // ---- Words on signs: all in one picture, painted in live() ----
  const tags = [], tag = (o, a, h, b, w, high, text, ground, ink = '#ffffff', turn = 0) => { const [x, y, z] = o.spot(a, h, b); tags.push({ x, y, z, w, h: high, yaw: o.yaw + turn, text, ground, ink }); };
  const css = colour => '#' + colour.toString(16).padStart(6, '0');

  // ---- The pistes: groomed snow in the lanes of the groomer, poles, signs, nets, snow guns ----
  const here = {}, onPiste = (x, z, but, margin = 0) => PISTES.some(p => p !== but && p.line.some(q => hypot(q[0] - x, q[1] - z) < p.w / 2 + margin));
  const nearRope = (x, z, m) => [chair, drag].some(l => { const [ax, az] = l.spot(0, 0), [bx, bz] = l.spot(l.long, 0), t = clamp(((x - ax) * (bx - ax) + (z - az) * (bz - az)) / l.long ** 2, 0, 1); return hypot(ax + (bx - ax) * t - x, az + (bz - az) * t - z) < m; });
  // A skin over the ground: h(s, u) metres above it, between s0..s1 along a line and u0..u1 across
  function skin(data, line, s0, s1, ds, us, lift, shade, h = () => 0, flat = true) {
    const position = [], tint = [], index = [], n = max(1, round((s1 - s0) / ds)), m = us.length;
    for (let i = 0; i <= n; i++) for (let k = 0; k < m; k++) {
      const s = mix(s0, s1, i / n), { x, z } = on(line, s, us[k], here), c = shade(s, us[k], k);
      position.push(x, World.floor(x, z) + lift + h(s, us[k]), z); tint.push(0.851 * c, 0.878 * c, 0.914 * c);
      if (i && k) { const q = i * m + k; index.push(q - m - 1, q - m, q - 1, q - 1, q - m, q); }
    }
    (data.meshes ??= []).push({ position: new Float32Array(position), index: new Uint32Array(index), tint: new Float32Array(tint), layer: T.snow, colour: SNOW, flat });
  }
  const steps = (a, b, d) => { const n = round((b - a) / d); return Array.from({ length: n + 1 }, (_, i) => mix(a, b, i / n)); };
  const GUNS = [], NETS = { 3: [[168, 204, 1], [300, 342, -1]], 1: [[196, 232, 1], [404, 440, 1]], 2: [[286, 316, -1]] };
  PISTES.forEach((p, k) => {
    const n = p.line.length - 1, parts = round(n / 48), signs = [2, ...steps(90, n - 60, 110)];
    for (const s of p.park ? [16] : [70, n * 0.45, n - 90]) { const side = k % 2 ? 1 : -1, q = on(p.line, s, side * (p.w / 2 + 2.6)); if (!onPiste(q.x, q.z, p, 2) && !nearRope(q.x, q.z, 6)) GUNS.push({ x: q.x, y: World.floor(q.x, q.z), z: q.z, yaw: q.head - side * 1.2 }); }
    for (let i = 0; i < parts; i++) {
      const a = round(n * i / parts), b = round(n * (i + 1) / parts), c = on(p.line, (a + b) / 2, 0), y = World.floor(c.x, c.z), r = hypot(p.w / 2, (b - a) / 2) + 6;
      chunk(c.x, y, c.z, r, 480, () => { const s = sheet(); skin(s, p.line, a, b, 2, steps(-p.w / 2, p.w / 2, 1.55), 0.05 + k * 0.012, (d, u, q) => (q % 3 ? 1 : 0.955) * (floor(q / 3) % 2 ? 1.02 : 0.985)); return s; });
      chunk(c.x, y, c.z, r, 170, () => {
        const s = sheet();
        for (const side of [-1, 1]) for (let d = ceil((a + 1) / 12) * 12; d < b; d += 12) { // the right edge has poles with a long top
          const q = on(p.line, d, side * (p.w / 2 + 0.3)); if (onPiste(q.x, q.z, p, 0.5) || nearRope(q.x, q.z, 3)) continue;
          const o = ground(s, q.x, q.z, q.head); o.pole(T.paint, p.colour, 0, -0.3, 0, 0.055, 2); o.add('cyl', T.paint, 0xf2f3f0, 0, side > 0 ? 1.1 : 1.45, 0, 0.06, 0.18, 0.06);
        }
        for (const d of signs) if (d >= a && d < b) {
          const q = on(p.line, d, p.w / 2 + 1), o = ground(s, q.x, q.z, q.head + PI);
          o.pole(T.metal, STEEL, 0, -0.4, 0, 0.07, 2.9); o.add('cyl', T.paint, p.colour, 0, 1.74, 0.06, 0.8, 0.05, 0.8, PI / 2); o.add('cyl', T.paint, 0xf4f5f3, 0, 1.7, 0.045, 0.88, 0.05, 0.88, PI / 2); o.solid(0, 1.7, 0.06, 0.8, 0.8, 0.08);
          o.add('soft', T.snow, SNOW, 0, 2.13, 0.03, 0.5, 0.12, 0.16);
        }
        for (const [from, to, side] of NETS[p.name] ?? []) for (let d = max(a, from); d < min(b, to); d += 3) { // safety nets where the piste bends
          const q = on(p.line, d, side * (p.w / 2 + 1.6)), e = on(p.line, d + 3, side * (p.w / 2 + 1.6)), l = hypot(e.x - q.x, e.z - q.z), o = ground(s, q.x, q.z, atan2(e.x - q.x, e.z - q.z)), rise = World.floor(e.x, e.z) - World.floor(q.x, q.z), tilt = -atan(rise / l);
          o.pole(T.paint, 0xd8dcdf, 0, -0.5, 0, 0.06, 2.6);
          for (let j = 0; j < 8; j++) o.add('box', T.fabric, 0x23539a, 0, 0.12 + j * 0.25 + rise / 2, l / 2, 0.016, 0.016, hypot(l, rise), tilt);
          for (let j = 1; j < 8; j++) o.add('box', T.fabric, 0x23539a, 0, 0.1 + rise * j / 8, l * j / 8, 0.014, 1.8, 0.014);
          for (let j = 0; j < 2; j++) o.solid(0, 0.1 + rise * (j + 0.5) / 2 - 0.2, l * (j * 2 + 1) / 4, 0.05, 2.1, l / 2);
        }
        return s;
      });
    }
    for (const d of signs) { const q = on(p.line, d, p.w / 2 + 1); tag(ground(null, q.x, q.z, q.head + PI), 0, 1.87, 0.115, 0.52, 0.52, String(p.name), css(p.colour)); }
  });
  for (const g of GUNS) chunk(g.x, g.y, g.z, 4, 220, () => { // a snow gun: a fan in a barrel on a three-legged tower
    const s = sheet(), o = at(s, g.x, g.y, g.z, g.yaw);
    o.pole(T.paint, 0xe3c21c, 0, -0.4, 0, 0.16, 2.3); for (const a of [0, 2.1, 4.2]) o.add('box', T.metal, STEEL, sin(a) * 0.5, -0.1, cos(a) * 0.5, 0.07, 0.07, 1.3, 0.35, a);
    o.add('cyl', T.paint, 0xe3c21c, 0, 1.75, 0.1, 0.95, 1.15, 0.95, PI / 2 - 0.35); o.add('cyl', T.plain, 0x14161a, 0, 1.94, 0.68, 0.84, 0.06, 0.84, PI / 2 - 0.35); o.add('cyl', T.metal, STEEL, 0, 1.84, 0.12, 1.02, 0.1, 1.02, PI / 2 - 0.35);
    o.add('ball', T.metal, 0x30353a, 0, 2.4, 0.69, 0.22, 0.22, 0.22); o.solid(0, 1.75, 0.1, 0.95, 1, 1.15); o.block(T.paint, 0x2d5f9e, 0.75, -0.05, -0.5, 0.5, 1.1, 0.35); o.add('soft', T.snow, SNOW, 0, 2.72, -0.1, 0.7, 0.14, 0.7);
    return s;
  });

  // ---- Moguls on the black piste: bumps set like the squares of a chessboard ----
  const MOGUL = { from: 262, to: 330, half: 11 }, black = PISTES[2];
  const bump = (s, u) => 0.34 * (1 + cos(2 * PI * u / 4.4) * cos(2 * PI * s / 6.8)) * smooth(MOGUL.from, MOGUL.from + 5, s) * smooth(MOGUL.to, MOGUL.to - 5, s) * smooth(MOGUL.half, MOGUL.half - 2.5, abs(u));
  for (const [a, b] of [[262, 296], [296, 330]]) {
    const c = on(black.line, (a + b) / 2, 0), y = World.floor(c.x, c.z);
    chunk(c.x, y, c.z, 24, 260, () => {
      const s = sheet(); skin(s, black.line, a, b, 0.7, steps(-11.2, 11.2, 0.7), 0.09, (d, u) => 0.9 + 0.2 * bump(d, u), bump, false);
      for (let d = a + 0.85; d < b; d += 1.7) for (let u = -9.9; u <= 9.9; u += 2.2) { const h = bump(d, u); if (h < 0.3) continue; const q = on(black.line, d, u); s.solid(q.x, World.floor(q.x, q.z) - 0.5, q.z, 1.7, 0.45 + h, 1.7, q.head); }
      return s;
    });
  }

  // ---- The snow park on piste 5: a half-pipe, two big kickers, rails and boxes. Height over the piste at (s, u) ----
  const park = PISTES[4], PIPE = { from: 34, to: 106, u: 7, flat: 2.6, r: 3.4 }, LANE = -12, KICKS = [40, 82];
  const pipe = (s, u) => {
    const o = abs(u - PIPE.u), { flat, r } = PIPE, h = o < flat ? 0 : o < flat + r ? r - sqrt(max(0, r * r - (o - flat) ** 2)) : o < flat + r + 1.6 ? r : max(0, r - (o - flat - r - 1.6));
    return h * smooth(PIPE.from, PIPE.from + 5, s) * smooth(PIPE.to, PIPE.to - 5, s);
  };
  const kick = (s, u) => {
    let h = 0; for (const k of KICKS) { const d = s - k; if (d > 0 && d < 30) h = d < 7 ? 2.2 * (d / 7) ** 1.7 : d < 15 ? 1.7 : 1.7 * (30 - d) / 15; }
    return h * smooth(5, 3.2, abs(u - LANE));
  };
  const EDGE = [2.6, 3.3, 4, 4.7, 5.3, 5.7, 5.95, 6, 7.6, 9.3, 11];
  for (const [a, b] of [[33, 58], [58, 82], [82, 107]]) {
    const c = on(park.line, (a + b) / 2, 7), y = World.floor(c.x, c.z);
    chunk(c.x, y + 2, c.z, 19, 330, () => {
      const s = sheet(); skin(s, park.line, a, b, 1.25, [...EDGE.map(e => PIPE.u - e).reverse(), PIPE.u - 1, PIPE.u + 1, ...EDGE.map(e => PIPE.u + e)], 0.12, (d, u) => 1 + 0.03 * sin(d * 5), pipe, false);
      for (let d = a + 0.5; d < b; d++) for (const side of [-1, 1]) for (const [lo, hi] of [[3.6, 4.5], [4.5, 5.2], [5.2, 5.7], [5.7, 6], [6, 7.6], [7.6, 9], [9, 10.4]]) {
        const u = PIPE.u + side * (lo + hi) / 2, h = pipe(d, lo < 6 ? PIPE.u + side * (lo + 0.15) : u); if (h < 0.15) continue; const q = on(park.line, d, u); s.solid(q.x, World.floor(q.x, q.z) - 0.6, q.z, hi - lo, 0.68 + h, 1.05, q.head);
      }
      for (let d = a + 2; d < b; d += 6) for (const side of [-1, 1]) if (pipe(d, PIPE.u + side * 7.4) > 3) { const q = on(park.line, d, PIPE.u + side * 7.4), o = ground(s, q.x, q.z, q.head, 3.4); o.pole(T.paint, 0x2a62b8, 0, 0, 0, 0.05, 0.9); }
      return s;
    });
  }
  for (const k of KICKS) {
    const c = on(park.line, k + 15, LANE), y = World.floor(c.x, c.z);
    chunk(c.x, y + 1, c.z, 19, 330, () => {
      const s = sheet(), us = steps(LANE - 5, LANE + 5, 0.9);
      skin(s, park.line, k, k + 7, 0.7, us, 0.12, () => 1, (d, u) => kick(min(d, k + 6.99), u), false); skin(s, park.line, k + 7, k + 30, 1.15, us, 0.12, () => 1, (d, u) => kick(max(d, k + 7.01), u), false);
      const { x, z, head } = on(park.line, k + 7, LANE), o = ground(s, x, z, head); o.add('box', T.snow, 0xc9d3e0, 0, 0.9, 0.0, 6.6, 1.36, 0.05); // the lip
      for (const u of [-3, 3]) o.add('box', T.paint, 0x2a62b8, u, 2.3, -0.3, 0.12, 0.03, 0.6, 0.1);
      for (let d = k + 0.5; d < k + 30; d++) { const h = kick(d, LANE); if (h < 0.15) continue; const q = on(park.line, d, LANE); s.solid(q.x, World.floor(q.x, q.z) - 0.6, q.z, 7.4, 0.7 + h, 1.05, q.head); }
      return s;
    });
  }
  const RAILS = [[118, -13, 8, 'rail'], [134, -11, 7, 'box'], [122, -3, 9, 'box'], [138, -4, 8, 'rail'], [120, 7, 8, 'rail'], [136, 9, 6, 'box'], [152, 1, 9, 'rail']];
  {
    const c = on(park.line, 136, -2), y = World.floor(c.x, c.z);
    chunk(c.x, y, c.z, 28, 240, () => {
      const s = sheet();
      RAILS.forEach(([d, u, l, kind], i) => {
        const q = on(park.line, d, u), e = on(park.line, d + l, u), run = hypot(e.x - q.x, e.z - q.z), drop = World.floor(q.x, q.z) - World.floor(e.x, e.z), o = ground(s, q.x, q.z, atan2(e.x - q.x, e.z - q.z)), long = hypot(run, drop), rx = atan(drop / run), wide = kind === 'box' ? 0.62 : 0.09;
        o.add(kind === 'box' ? 'box' : 'cyl', kind === 'box' ? T.paint : T.metal, [0x2a62b8, 0x7b3fa0, 0x1f7d4c][i % 3], 0, 0.62 - drop / 2 - (kind === 'box' ? 0 : long / 2 - 0.05), run / 2, wide, kind === 'box' ? 0.12 : long, kind === 'box' ? long : wide, kind === 'box' ? rx : rx + PI / 2);
        if (kind === 'box') o.add('box', T.plain, 0xe9ecee, 0, 0.745 - drop / 2, run / 2, wide - 0.1, 0.012, long - 0.02, rx);
        for (const f of [0.12, 0.5, 0.88]) o.add('box', T.metal, 0x5b6268, 0, -0.4 - drop * f, run * f, kind === 'box' ? 0.5 : 0.07, 1.05, 0.08);
        for (let f = 0.5; f < 8; f++) o.solid(0, 0.1 - drop * f / 8, run * f / 8, max(wide, 0.12), 0.66, run / 8 + 0.02);
        o.add('soft', T.snow, SNOW, 0, -0.35, -1, 2.4, 0.75, 2.2, -0.12); o.solid(0, -0.3, -1, 2, 0.6, 1.8);
      });
      return s;
    });
    const g = on(park.line, 24, -4), y1 = World.floor(g.x, g.z); // a blown-up arch over the start
    chunk(g.x, y1 + 3, g.z, 9, 330, () => {
      const s = sheet(), o = at(s, g.x, y1, g.z, g.head + PI), n = 12, R = 5;
      for (let i = 0; i < n; i++) { const a = PI * i / n, b = PI * (i + 1) / n, p = [cos(a) * R, sin(a) * R * 1.05], q = [cos(b) * R, sin(b) * R * 1.05], l = hypot(q[0] - p[0], q[1] - p[1]) + 0.12, m = (p[0] + q[0]) / 2, h = (p[1] + q[1]) / 2; o.add('cyl', T.fabric, i % 2 ? 0x2a62b8 : 0xf0f2f4, m, h - l / 2, 0, 1, l, 1, 0, 0, atan2(p[0] - q[0], q[1] - p[1])); o.solid(m, h - 0.5, 0, max(0.8, abs(q[0] - p[0])), max(0.9, abs(q[1] - p[1])), 0.9); }
      return s;
    });
    tag(at(null, g.x, y1, g.z, g.head + PI), 0, 5.35, 0.62, 4.2, 0.8, 'SNOW PARK', '#2a62b8');
  }

  // ---- Towers, ropes and stations of the lifts ----
  function mast(o, h, l) { // o: the foot, z = up the mountain; h = height of the rope
    const g = l.g, big = l === chair, d = big ? 0.62 : 0.34;
    o.add('cyl', T.concrete, 0xb9bcbd, 0, -1.4, 0, d * 2.2, 1.7, d * 2.2); o.pole(T.metal, 0x8d989f, 0, 0, 0, d, h - (big ? 0.1 : 0)); o.solid(0, -1.4, 0, d * 1.9, 1.7, d * 1.9);
    o.block(T.metal, 0x6d777e, 0, h + 0.02, 0, l.gauge + 0.9, big ? 0.34 : 0.2, big ? 0.34 : 0.2);
    for (const a of [-g, g]) {
      const n = big ? 6 : 3, len = n * 0.42; o.add('box', T.metal, 0x59636a, a, h - 0.36, 0, 0.12, 0.16, len); o.add('box', T.metal, 0x59636a, a, h - 0.28, 0, 0.16, 0.34, 0.2);
      for (let i = 0; i < n; i++) { o.add('cyl', T.fabric, 0x1b1d20, a, h - 0.49, (i - (n - 1) / 2) * 0.42, 0.38, 0.09, 0.38, 0, 0, PI / 2); o.add('cyl', T.metal, 0xb9c1c6, a, h - 0.47, (i - (n - 1) / 2) * 0.42, 0.2, 0.11, 0.2, 0, 0, PI / 2); }
      o.solid(a, h - 0.36, 0, 0.18, 0.5, len);
      if (big) { o.add('box', T.metal, 0x79838a, a * 1.02 + sign(a) * 0.55, h - 0.32, 0, 0.42, 0.04, len); o.add('box', T.metal, 0x79838a, a * 1.02 + sign(a) * 0.75, h + 0.6, 0, 0.03, 0.03, len); for (const e of [-1, 0, 1]) o.add('box', T.metal, 0x79838a, a * 1.02 + sign(a) * 0.75, h - 0.3, e * len * 0.48, 0.03, 0.9, 0.03); o.solid(a * 1.02 + sign(a) * 0.6, h - 0.32, 0, 0.36, 0.95, len); }
    }
    if (big) for (let i = 0; i < h / 0.4; i++) o.add('box', T.metal, 0x59636a, 0, 0.6 + i * 0.4, -d / 2 - 0.1, 0.4, 0.03, 0.03); // a ladder
    if (big) o.add('soft', T.snow, SNOW, 0, h + 0.34, 0, l.gauge * 0.8, 0.16, 0.42);
    o.add('soft', T.fabric, 0x1d4f9c, 0, 0.05, 0, d + 0.36, 1.8, d + 0.36); o.solid(0, 0.05, 0, d + 0.3, 1.8, d + 0.3); // a pad for those who miss the piste
  }
  const sign = Math.sign;
  function ropes(s, l, a, b) { // both strands between a and b
    for (const side of [-l.g, l.g]) for (let d = a; d < b - 0.01;) {
      const e = min(b, d + 4), [x, z] = l.spot((d + e) / 2, side), y0 = l.rope(d), y1 = l.rope(e), len = hypot(e - d, y1 - y0);
      s.add('box', T.metal, 0x3b4147, x, (y0 + y1) / 2 - 0.0225, z, 0.045, 0.045, len + 0.02, -atan((y1 - y0) / (e - d)), l.yaw);
      for (let c = d; c < e - 0.01; c++) { const f = min(e, c + 1), [u, v] = l.spot((c + f) / 2, side), p = l.rope(c), q = l.rope(f); s.solid(u, min(p, q) - 0.03, v, 0.07, abs(p - q) + 0.06, f - c, l.yaw); }
      d = e;
    }
  }
  for (const l of [chair, drag]) {
    const marks = l.supports.slice(2, -2), cuts = [0, ...marks.slice(1).map(([d], i) => (d + marks[i][0]) / 2), l.long];
    marks.forEach(([d, y], i) => {
      const [x, z] = l.spot(d, 0), foot = World.floor(x, z), a = cuts[i], b = cuts[i + 1], [cx, cz] = l.spot((a + b) / 2, 0), my = (l.rope(a) + l.rope(b)) / 2;
      const c = chunk(cx, my, cz, hypot((b - a) / 2, (l.rope(b) - l.rope(a)) / 2) + 9, 420, () => { const s = sheet(); mast(at(s, x, foot, z, l.yaw), y - foot, l); ropes(s, l, a, b); return s; });
      if (l === chair) Object.assign(chunk(c.x, c.y, c.z, c.r, Infinity, () => { const s = sheet(); s.add('box', T.plain, 0x8d989f, x, foot, z, 0.6, y - foot, 0.6, 0, l.yaw); s.add('box', T.plain, 0x6d777e, x, y, z, l.gauge + 1, 0.4, 0.4, 0, l.yaw); return s; }), { far: true, of: [c] });
    });
  }
  // The roof over the wheel, open on all sides; a cabin for the operator with a door that stands open
  const HUTS = [];
  function station(l, d, dir, name) { // dir 1: the line leaves along +z of the station
    const [x, z] = l.spot(d, 0), y = World.floor(x, z), yaw = l.yaw + (dir > 0 ? 0 : PI), big = l === chair, w = big ? 7.6 : 3.8, long = big ? 14 : 7, h = l.desk, o0 = at(null, x, y, z, yaw), cab = big ? 6.6 : dir * 4.6; // at the top of the drag lift the riders leave past the other side
    HUTS.push(o0.at(cab, 0, big ? 3 : 1.5)); const mid = o0.spot(0, 3, long / 2 - 4);
    const c = chunk(mid[0], y + 3, mid[2], long * 0.8 + 3, 420, () => {
      const s = sheet(), o = at(s, x, y, z, yaw), m = long / 2 - 4, col = big ? [2.2, 8] : [2.4];
      for (const b of col) { o.block(T.concrete, 0xb4b8ba, 0, -0.5, b, big ? 1.1 : 0.7, 0.9, 1.4); o.block(T.metal, 0x59636a, 0, 0.3, b, big ? 0.7 : 0.4, h + 0.3, big ? 0.9 : 0.5); }
      o.block(T.metal, 0x4a535a, 0, h + 0.6, m, w * 0.62, 0.4, long - 1.4); o.block(T.paint, 0xe9edf0, 0, h + 1, m, w, big ? 0.95 : 0.5, long); o.add('box', T.paint, 0x1d4f9c, 0, h + 1.12, m, w + 0.04, 0.3, long + 0.04); // the housing
      o.block(T.snow, SNOW, 0, h + (big ? 1.95 : 1.5), m, w - 0.15, 0.32, long - 0.15);
      for (const a of [-l.g, l.g]) { o.add('box', T.metal, 0x7f8a91, a, h + 0.35, m + 1.5, 0.2, 0.14, long - 5); for (let i = 0; i < (big ? 12 : 4); i++) o.add('cyl', T.fabric, 0x1b1d20, a, h + 0.13, m + 1.5 + (i - (big ? 5.5 : 1.5)) * 0.72, 0.42, 0.1, 0.42, 0, 0, PI / 2); }
      ropes(s, l, dir > 0 ? 0 : l.long - 0.01, dir > 0 ? 0.02 : l.long);
      if (dir > 0) for (const a of big ? [-3.7, 3.7] : [-2.4, 2.4]) for (const b of [-2.6, -1.2]) o.pole(T.paint, 0x1d4f9c, a, 0, b, 0.06, 1); // gates
      if (big && dir > 0) for (let i = 0; i < 5; i++) for (const a of [-3.9, -6.3]) { o.pole(T.metal, STEEL, a, 0, -1 - i * 1.2, 0.05, 1.05); if (i) o.add('box', T.fabric, 0x1d4f9c, a, 0.9, -0.4 - i * 1.2, 0.03, 0.08, 1.2); }
      const k = o.at(cab, 0, big ? 3 : 1.5); // the cabin: 2.6 x 3.4 m
      k.block(T.wood, 0x8a6a48, 0, -0.4, 0, 2.6, 0.5, 3.4);
      for (const a of [-1.24, 1.24]) { k.block(T.wood, WOOD, a, 0.1, 0, 0.1, 0.95, 3.4); k.block(T.wood, WOOD, a, 2.2, 0, 0.1, 0.2, 3.4); for (const b of [-1.62, 0, 1.62]) k.block(T.wood, DARKWOOD, a, 1.05, b, 0.1, 1.15, 0.14); for (const b of [-0.8, 0.8]) { k.pane(T.plain, 0xe8f0f4, a, 1.05, b, 0.03, 1.15, 1.48); k.solid(a, 1.05, b, 0.06, 1.15, 1.48); } }
      k.block(T.wood, WOOD, 0, 0.1, -1.65, 2.4, 2.3, 0.1); k.block(T.wood, WOOD, -0.85, 0.1, 1.65, 0.7, 2.3, 0.1); k.block(T.wood, WOOD, 0.85, 0.1, 1.65, 0.7, 2.3, 0.1); k.block(T.wood, WOOD, 0, 2.22, 1.65, 1, 0.18, 0.1); k.block(T.wood, DARKWOOD, 0.55, 0.1, 2.1, 0.05, 2.1, 0.9);
      k.block(T.roof, 0x4b4f55, 0, 2.4, 0, 3.2, 0.14, 4.1); k.add('soft', T.snow, SNOW, 0, 2.52, 0, 3.15, 0.34, 4.05); k.solid(0, 2.52, 0, 3, 0.28, 3.9);
      k.block(T.metal, 0x8d979e, -0.85, 0.1, 0, 0.5, 0.95, 1.9); for (let i = 0; i < 6; i++) k.add('cyl', T.glow, i % 3 ? 0x7fd6a0 : 0xe9e2b0, -0.85, 1.05, -0.7 + i * 0.28, 0.05, 0.03, 0.05); k.block(T.fabric, 0x2c3e55, 0.1, 0.5, -0.4, 0.45, 0.08, 0.45); k.pole(T.metal, 0x30353a, 0.1, 0.1, -0.4, 0.06, 0.4); k.block(T.fabric, 0x2c3e55, 0.3, 0.6, -0.4, 0.06, 0.5, 0.42);
      return s;
    });
    Object.assign(chunk(c.x, c.y, c.z, c.r, Infinity, () => { const s = sheet(), o = at(s, x, y, z, yaw); o.add('box', T.paint, 0xe9edf0, 0, h + 1, long / 2 - 4, w, big ? 1.2 : 0.8, long); o.add('box', T.plain, 0x59636a, 0, 0, 4, 0.8, h + 1, 1); return s; }), { far: true, of: [c] });
    for (const t of [0, PI]) { const o1 = o0.at(0, 0, long / 2 - 4, t); if (big) tag(o1, 0, h + 1.62, long / 2 + 0.03, 5.6, 0.46, name, '#e9edf0', '#1d4f9c'); }
  }
  station(chair, 0, 1, 'SUMMIT EXPRESS  205 m'); station(chair, chair.long, -1, 'SUMMIT  205 m'); station(drag, 0, 1, 'PARK LIFT'); station(drag, drag.long, -1, 'PARK LIFT');

  // ---- Houses. o = a place with +z in front of the house ----
  const crates = [], cameras = [], people = [];
  // One of the people: where, what they do and where they look; ways = where they go now and then (and come back from)
  const folk = (o, a, h, b, does, look = 0, ways) => people.push([...o.spot(a, h, b), does, look + o.yaw, ...ways ? [ways] : []]);
  // A way for folk: points [a, b, height above o], and what they do at its end
  const way = (o, act, look, seat, ...pts) => Object.assign(pts.map(([a, b, h = level]) => o.spot(a, h, b)), { act, seat, face: look + o.yaw + PI });
  // The solid parts of a wall of length from..to between its holes [{ at, half, lo, hi }]
  function parts(from, to, high, holes, put) {
    const piece = (a, b, lo, hi) => { if (b - a > 0.02 && hi - lo > 0.02) put((a + b) / 2, lo, b - a, hi - lo); }; let x = from;
    for (const { at: c, half, lo, hi } of [...holes].sort((p, q) => p.at - q.at)) { piece(x, c - half, 0, high); piece(c - half, c + half, 0, lo); piece(c - half, c + half, hi, high); x = c + half; }
    piece(x, to, 0, high);
  }
  const wallX = (o, b, from, to, h, high, holes, [tex, colour], thick = 0.12) => parts(from, to, high, holes, (c, lo, len, t) => o.block(tex, colour, c, h + lo, b, len, t, thick));
  const wallZ = (o, a, from, to, h, high, holes, [tex, colour], thick = 0.12) => parts(from, to, high, holes, (c, lo, len, t) => o.block(tex, colour, a, h + lo, c, thick, t, len));
  // Holes in outer walls: F = glass front folded back, d = open door, w = window, o = open window, b = open door to a balcony
  const HOLE = { d: [0.62, 0, 2.2], D: [1.1, 0, 2.4], w: [0.6, 0.85, 2.05], W: [1.1, 0.7, 2.2], o: [0.6, 0.85, 2.05], b: [0.55, 0, 2.15], s: [0.45, 1.2, 1.95], F: [2.7, 0, 2.5] };
  const holes = list => list.map(([kind, c]) => { const [half, lo, hi] = HOLE[kind]; return { kind, at: c, half, lo, hi }; });
  const DOOR = [0.5, 0, 2.15], doorway = c => ({ at: c, half: DOOR[0], lo: 0, hi: DOOR[2] });
  // One storey of outer walls with window frames, glass and shutters; sides = { front, back, left, right }: lists of [kind, place]
  function storey(o, w, l, h, high, sides, look, shutter = DARKWOOD) {
    for (const [name, along, out, fixed] of [['front', 0, 1, l / 2], ['back', 0, -1, l / 2], ['left', 1, -1, w / 2], ['right', 1, 1, w / 2]]) {
      const list = holes(sides[name] ?? []), half = along ? l / 2 : w / 2, T3 = 0.3, f = out * (fixed - T3 / 2), end = along ? half - T3 : half;
      (along ? wallZ : wallX)(o, f, -end, end, h, high, list, look, T3);
      for (const q of list) {
        const put = (shape, tex, colour, c, y, off, len, t, deep) => along ? o.add(shape, tex, colour, f + out * off, h + y, c, deep, t, len) : o.add(shape, tex, colour, c, h + y, f + out * off, len, t, deep), m = q.hi - q.lo;
        for (const e of [-1, 1]) put('box', T.wood, 0xe9e2d2, q.at + e * (q.half - 0.035), q.lo, 0.02, 0.07, m, 0.34); put('box', T.wood, 0xe9e2d2, q.at, q.hi - 0.07, 0.02, q.half * 2 - 0.14, 0.07, 0.34);
        if ('wWos'.includes(q.kind)) {
          put('box', T.wood, 0xe9e2d2, q.at, q.lo - 0.05, 0.08, q.half * 2 + 0.16, 0.06, 0.46); put('soft', T.snow, SNOW, q.at, q.lo + 0.005, 0.24, q.half * 2, 0.07, 0.13);
          if (q.kind !== 'o') {
            along ? o.pane(T.plain, 0xdfe9ee, f, h + q.lo, q.at, 0.03, m - 0.07, q.half * 2 - 0.14) : o.pane(T.plain, 0xdfe9ee, q.at, h + q.lo, f, q.half * 2 - 0.14, m - 0.07, 0.03);
            along ? o.solid(f, h + q.lo, q.at, 0.08, m, q.half * 2) : o.solid(q.at, h + q.lo, f, q.half * 2, m, 0.08);
            put('box', T.wood, 0xe9e2d2, q.at, q.lo, 0, 0.05, m - 0.07, 0.06); put('box', T.wood, 0xe9e2d2, q.at, q.lo + m * 0.62, 0, q.half * 2 - 0.14, 0.05, 0.06);
          }
          if (shutter && q.kind !== 's') for (const e of [-1, 1]) put('box', T.wood, shutter, q.at + e * (q.half + q.half * 0.42), q.lo - 0.03, 0.18, q.half * 0.8, m + 0.06, 0.045);
        } else if (q.kind === 'F') { // three glass leaves on either side, folded flat against the wall outside
          for (const k of [-1, 1]) for (let i = 0; i < 3; i++) { const c = q.at + k * (q.half + 0.52 + i * 0.05), off = 0.2 + i * 0.07; for (const e of [-1, 1]) put('box', T.wood, DARKWOOD, c + e * 0.42, 0.01, off, 0.08, q.hi - 0.03, 0.05); for (const y of [0.01, q.hi - 0.1]) put('box', T.wood, DARKWOOD, c, y, off, 0.84, 0.08, 0.05); o.pane(T.plain, 0xdfe9ee, c, h + 0.09, f + out * off, 0.78, q.hi - 0.2, 0.02); }
        } else { // the leaf stands open against the wall outside
          const e = q.at + q.half * 2.02 > half - 0.2 ? -1 : 1, leaf = q.half * (q.kind === 'D' ? 0.98 : 1.9); for (const k of q.kind === 'D' ? [-1, 1] : [e]) { put('box', T.wood, q.kind === 'b' ? 0xe9e2d2 : DARKWOOD, q.at + k * (q.half + leaf / 2 + 0.02), 0.01, 0.2, leaf, q.hi - 0.03, 0.05); put('ball', T.metal, 0xc7b27a, q.at + k * (q.half + leaf - 0.1), 1, 0.25, 0.06, 0.06, 0.06); }
        }
      }
    }
  }
  // A gable roof (ridge along z) with deep eaves and thick snow
  function gable(o, w, l, h, rise, over = 1.1, solid = true, wood = [T.wood, WOOD]) {
    const half = w / 2 + over, a = atan(rise / (w / 2)), t = rise / (w / 2), top = h + rise + 0.05, len = half / cos(a), long = l + over * 2;
    o.add('prism', ...wood, 0, h, 0, w - 0.02, rise, l - 0.02);
    for (const e of [-1, 1]) {
      const y = top - half * t / 2; o.add('box', T.wood, DARKWOOD, e * half / 2, y, 0, len + 0.05, 0.2, long, 0, 0, -e * a); o.add('soft', T.snow, SNOW, e * half / 2 + e * sin(a) * 0.32, y + 0.2 * cos(a) + 0.09, 0, len - 0.02, 0.42, long - 0.12, 0, 0, -e * a);
      for (const b of [-1, 1]) o.add('box', T.wood, PALE, e * half / 2, y - 0.06, b * (long / 2 + 0.02), len + 0.05, 0.3, 0.05, 0, 0, -e * a);
      for (const b of steps(-l / 2 + 0.3, l / 2 - 0.3, 1.6)) o.add('box', T.wood, 0x7a5436, e * (w / 2 + over * 0.45), h - 0.28 - over * 0.45 * t + 0.16, b, over * 0.95, 0.14, 0.12, 0, 0, -e * a);
      if (solid) { const n = ceil(half / 1.1); for (let i = 0; i < n; i++) { const x = half * (i + 0.5) / n; o.solid(e * x, top - half * (i + 1) / n * t - 0.05, 0, half / n, 0.62 + half / n * t, long); } }
      const drips = rng(w * 7 + l + e); for (let b = -long / 2 + 0.3; b < long / 2; b += 0.35 + drips() * 0.7) { const z = 0.12 + drips() * 0.35; o.add('cone', T.paint, 0xcfe4f2, e * half, top - half * t - z - 0.02, b, 0.05, z, 0.05, PI); } // icicles
    }
    if (solid) for (let i = 0; i < 4; i++) o.solid(0, h + rise * i / 4, 0, w * (1 - (i + 0.5) / 4), rise / 4, l);
    o.add('soft', T.snow, SNOW, 0, top + 0.2, 0, 0.8, 0.3, long - 0.14);
  }
  function chimney(o, a, b, h, high) { o.block(T.stone, 0xb0a79a, a, h, b, 0.8, high, 0.8); o.add('box', T.concrete, 0x9a9a98, a, h + high, b, 1, 0.1, 1); o.add('soft', T.snow, SNOW, a, h + high + 0.08, b, 0.96, 0.24, 0.96); o.solid(a, h + high, b, 1, 0.28, 1); }
  // A balcony or terrace edge: carved boards or thin rods along x (or z) with a hand rail
  function railing(o, a0, b0, a1, b1, h, colour = DARKWOOD, snowy = true, gap = 0.24) {
    const l = hypot(a1 - a0, b1 - b0), turn = atan2(a1 - a0, b1 - b0), k = o.at((a0 + a1) / 2, h, (b0 + b1) / 2, turn), n = max(2, round(l / gap));
    k.solid(0, 0, 0, 0.08, 1.04, l); k.add('box', T.wood, colour, 0, 0.92, 0, 0.12, 0.08, l); k.add('box', T.wood, colour, 0, 0.12, 0, 0.06, 0.08, l); if (snowy) k.add('soft', T.snow, SNOW, 0, 0.985, 0, 0.13, 0.08, l);
    for (let i = 0; i < n; i++) k.add('box', T.wood, i % 2 ? 0x74502f : colour, 0, 0.16, l * ((i + 0.5) / n - 0.5), 0.035, 0.8, l / n * 0.68);
  }
  // Straight stairs up along +z from (a, b): n steps
  function stairs(o, a, h, b, wide, high, run, tex = T.wood, colour = PALE) {
    const n = round(high / 0.185), t = high / n, d = run / n;
    for (let i = 0; i < n; i++) { const y = h + t * (i + 1); o.add('box', tex, colour, a, y - 0.05, b + d * (i + 0.5), wide, 0.05, d + 0.03); o.add('box', tex, 0x8a6a48, a, y - t, b + d * i + 0.02, wide - 0.06, t - 0.05, 0.03); o.solid(a, y - t - 0.02, b + d * (i + 0.5), wide, t + 0.02, d); }
    for (const e of [-1, 1]) o.add('box', T.wood, DARKWOOD, a + e * (wide / 2 + 0.02), h + high / 2 - 0.16, b + run / 2, 0.05, 0.26, hypot(run, high), -atan(high / run));
  }
  // A floor with a hole for the stairs [a0, b0, a1, b1]
  function plank(o, w, l, h, hole, tex = T.wood, colour = PALE, thick = 0.2) {
    if (!hole) return o.block(tex, colour, 0, h, 0, w, thick, l);
    const [a0, b0, a1, b1] = hole, put = (x0, z0, x1, z1) => { if (x1 - x0 > 0.02 && z1 - z0 > 0.02) o.block(tex, colour, (x0 + x1) / 2, h, (z0 + z1) / 2, x1 - x0, thick, z1 - z0); };
    put(-w / 2, -l / 2, a0, l / 2); put(a1, -l / 2, w / 2, l / 2); put(a0, -l / 2, a1, b0); put(a0, b1, a1, l / 2);
  }
  const inside = (o, w, l, lo, hi) => { const [x, y, z] = o.spot(0, 0, 0), turned = abs(sin(o.yaw)) > 0.5; (World.insides ??= []).push({ x, z, w: (turned ? l : w) / 2, l: (turned ? w : l) / 2, lo: y + lo, hi: y + hi }); }; // ceilings hang 1 cm below `hi`: they count as inside and do not flicker with the gable

  // ---- Furniture ----
  function table(o, a, h, b, w = 1.4, l = 0.8, colour = WOOD) { o.add('box', T.wood, colour, a, h + 0.7, b, w, 0.05, l); o.add('legs', T.wood, colour, a, h, b, w - 0.08, 0.7, l - 0.08); o.solid(a, h + 0.68, b, w, 0.08, l); }
  function seat(o, a, h, b, turn = 0, colour = WOOD) { const k = o.at(a, h, b, turn); k.add('box', T.wood, colour, 0, 0.42, 0, 0.42, 0.04, 0.42); k.add('legs', T.wood, colour, 0, 0, 0, 0.42, 0.42, 0.42); k.add('box', T.wood, colour, 0, 0.62, -0.19, 0.4, 0.34, 0.035); for (const e of [-0.18, 0.18]) k.add('box', T.wood, colour, e, 0.44, -0.19, 0.035, 0.5, 0.035); k.solid(0, 0.36, 0, 0.4, 0.1, 0.4); }
  function set(o, a, h, b, seats = 4, cloth = 0) { // a laid table with chairs; looks along x
    table(o, a, h, b, 1.3, 0.8); if (cloth) o.add('box', T.fabric, cloth, a, h + 0.752, b, 0.4, 0.006, 0.82);
    for (let i = 0; i < seats; i++) { const x = i % 2 ? 0.32 : -0.32, side = i < 2 ? 1 : -1; seat(o, a + x, h, b + side * 0.68, side > 0 ? PI : 0); o.add('cyl', T.paint, 0xf4f3ee, a + x, h + 0.755, b + side * 0.24, 0.24, 0.015, 0.24); o.add('cyl', T.paint, i % 3 ? 0xd9b45a : 0x6d4a2e, a + x + 0.17, h + 0.755, b + side * 0.12, 0.07, 0.13, 0.07); }
    o.add('cyl', T.glow, 0xffd9a0, a, h + 0.755, b, 0.05, 0.09, 0.05);
  }
  function bed(o, a, h, b, turn, wide = 1.6, colour = 0x3d6a8c) { const k = o.at(a, h, b, turn); k.block(T.wood, WOOD, 0, 0, 0, wide + 0.08, 0.28, 2.06); k.add('soft', T.fabric, 0xf2efe8, 0, 0.26, 0, wide, 0.24, 2); k.solid(0, 0.26, 0, wide, 0.22, 2); k.add('soft', T.fabric, colour, 0, 0.42, 0.3, wide + 0.05, 0.12, 1.42); k.block(T.wood, DARKWOOD, 0, 0, -1.06, wide + 0.14, 1.05, 0.07); for (const e of wide > 1.2 ? [-0.4, 0.4] : [0]) k.add('soft', T.fabric, 0xfbfaf6, e, 0.46, -0.72, 0.62, 0.15, 0.4, -0.18); }
  function sofa(o, a, h, b, turn, wide = 2, colour = 0x7a6a58) { const k = o.at(a, h, b, turn); k.add('soft', T.fabric, colour, 0, 0.08, 0, wide, 0.36, 0.85); k.add('soft', T.fabric, colour, 0, 0.36, -0.34, wide, 0.48, 0.24); for (const e of [-1, 1]) k.add('soft', T.fabric, colour, e * (wide / 2 - 0.1), 0.2, 0, 0.2, 0.42, 0.85); k.solid(0, 0.06, 0, wide, 0.38, 0.85); k.solid(0, 0.4, -0.34, wide, 0.42, 0.22); for (const e of [-0.5, 0.5]) k.add('soft', T.fabric, 0xe8ddc8, e * (wide - 0.7), 0.44, -0.16, 0.4, 0.36, 0.14, -0.25); }
  function lamp(o, a, h, b, drop = 0.7, colour = 0xffe2b0) { o.add('cyl', T.plain, 0x2a2622, a, h - drop, b, 0.02, drop, 0.02); o.add('cone', T.metal, 0x6d5a3a, a, h - drop - 0.08, b, 0.42, 0.2, 0.42); o.add('ball', T.glow, colour, a, h - drop - 0.13, b, 0.13, 0.13, 0.13); }
  function fireplace(o, a, h, b, turn, up) { // stone, with a real hole and a chimney breast up to the ceiling
    const k = o.at(a, h, b, turn); for (const e of [-0.72, 0.72]) k.block(T.stone, 0xb8aea0, e, 0, 0, 0.46, 0.95, 0.7); k.block(T.stone, 0xb8aea0, 0, 0, -0.28, 0.98, 0.95, 0.14); k.block(T.stone, 0xa89d8f, 0, 0, 0.06, 0.98, 0.14, 0.82); k.block(T.wood, DARKWOOD, 0, 0.95, 0.03, 2.1, 0.12, 0.8); k.block(T.stone, 0xb8aea0, 0, 1.07, -0.08, 1.3, up - 1.07, 0.54);
    for (const [e, y, r] of [[-0.12, 0.15, 0.3], [0.14, 0.15, -0.35], [0, 0.26, 0.1]]) k.add('cyl', T.bark, 0x5a4030, e, y - 0.19, 0, 0.12, 0.62, 0.12, 0, r, PI / 2); for (let i = 0; i < 6; i++) k.add('cone', T.glow, i % 2 ? 0xffc34d : 0xff9a3c, -0.22 + i * 0.09, 0.22, 0.02 * (i % 3), 0.13, 0.2 + 0.09 * (i % 3), 0.13);
    k.add('cyl', T.paint, 0xe9e2d2, -0.7, 1.07, 0.1, 0.12, 0.24, 0.12); k.add('soft', T.wood, 0xa98457, 0.6, 1.07, 0.1, 0.3, 0.3, 0.08);
  }
  function skis(o, a, h, b, n, seed, turn = 0) { // a rack with skis standing in it
    const k = o.at(a, h, b, turn), r = rng(seed), w = n * 0.24 + 0.2; for (const y of [0.35, 1.05]) k.add('box', T.wood, WOOD, 0, y, 0, w, 0.07, 0.07); for (const e of [-1, 1]) { k.add('box', T.wood, WOOD, e * w / 2, 0, 0, 0.07, 1.15, 0.07); k.add('box', T.wood, WOOD, e * w / 2, 0, 0, 0.07, 0.06, 0.6); }
    for (let i = 0; i < n; i++) { const x = -w / 2 + 0.22 + i * 0.24, c = pick(r, [0x1f5fa8, 0xe9ebee, 0x1b1d20, 0x2f8f6a, 0xd8c23a, 0x7b3fa0]), z = 1.55 + r() * 0.3; if (r() < 0.12) continue; for (const e of [-0.04, 0.04]) { k.add('box', T.paint, c, x + e, 0.02, 0.09, 0.075, z, 0.02, -0.09); k.add('box', T.plain, 0x24272b, x + e, 0.75, 0.05, 0.06, 0.28, 0.06, -0.09); } }
    k.solid(0, 0, 0.02, w, 1.7, 0.24);
  }
  function shelf(o, a, h, b, turn, w, rows, seed, colours, high = 0.4) { const k = o.at(a, h, b, turn), r = rng(seed); for (let i = 0; i <= rows; i++) k.add('box', T.wood, WOOD, 0, 0.08 + i * high, 0, w, 0.04, 0.36); for (const e of [-1, 1]) k.add('box', T.wood, WOOD, e * w / 2, 0, 0, 0.04, 0.12 + rows * high, 0.36); for (let i = 0; i < rows; i++) for (let x = -w / 2 + 0.18; x < w / 2 - 0.12; x += 0.27) if (r() < 0.86) k.add('soft', T.fabric, pick(r, colours), x, 0.12 + i * high, 0, 0.2, high * (0.5 + r() * 0.25), 0.28); k.solid(0, 0, 0, w, 0.12 + rows * high, 0.36); }
  function counter(o, a, h, b, turn, w, colour = WOOD) { const k = o.at(a, h, b, turn); k.block(T.wood, colour, 0, 0, 0, w, 1.02, 0.6); k.add('box', T.wood, DARKWOOD, 0, 1.02, 0.03, w + 0.1, 0.05, 0.74); k.add('soft', T.plain, 0x23272b, w * 0.3, 1.07, 0, 0.34, 0.26, 0.28); return k; }
  const JACKETS = [0x2b6cb0, 0x2f8f6a, 0xe2c044, 0x7b3fa0, 0x34424f, 0x1fa3a3, 0xe8e8ea, 0x8fbf3f, 0x5a7fd0, 0xc77fb3];

  // ---- Chalets that are open: living room and kitchen below, two bedrooms above ----
  const level = 0.14; // the floor inside is one step up
  function chalet(x, z, yaw, seed) {
    const W0 = 11, L0 = 10, y = World.floor(x, z), p = at(null, x, y, z, yaw), H1 = 2.75, H2 = 2.6, up = level + H1 + 0.2, eaves = up + H2, colour = [0x3d6a8c, 0x4f7a55, 0x7a5a86][seed % 3];
    inside(p, W0 - 0.3, L0 - 0.3, 0.05, eaves);
    const low = { front: [['d', 2.2], ['W', -2.6]], back: [['W', 2.6], ['o', -1.2]], left: [['w', 2.6], ['w', -2.4]], right: [['w', 2.4], ['d', -2.6]] }, high = { front: [['b', -2.6], ['b', 2.6]], back: [['w', 3], ['o', 0.2]], left: [['w', 2.4]], right: [['w', 2.4], ['w', -2.6]] };
    const c = chunk(x, y + 4, z, 10, 330, () => {
      const s = sheet(), o = at(s, x, y, z, yaw);
      o.block(T.stone, 0xa9a196, 0, -0.5, 0, W0 + 0.2, 0.5 + level - 0.02, L0 + 0.2); storey(o, W0, L0, level, H1 + 0.2, low, [T.plaster, 0xf1ece0], colour); storey(o, W0, L0, up, H2, high, [T.wood, WOOD], colour);
      o.block(T.wood, PALE, 0, eaves - 0.01, 0, W0 - 0.6, 0.06, L0 - 0.6); gable(o, W0, L0, eaves, 2.6, 1.3); chimney(o, 3.9, -2.9, eaves + 0.6, 3);
      o.block(T.wood, DARKWOOD, 0, up - 0.2, L0 / 2 + 0.75, W0 - 0.4, 0.16, 1.5); railing(o, -W0 / 2 + 0.25, L0 / 2 + 1.45, W0 / 2 - 0.25, L0 / 2 + 1.45, up - 0.04); for (const e of [-1, 1]) { railing(o, e * (W0 / 2 - 0.25), L0 / 2 + 0.05, e * (W0 / 2 - 0.25), L0 / 2 + 1.4, up - 0.04); o.pole(T.wood, DARKWOOD, e * (W0 / 2 - 0.4), 0, L0 / 2 + 1.35, 0.16, up - 0.2); }
      for (let i = 0; i < 6; i++) o.add('soft', T.fabric, [0x5a8f4a, 0xd9c14a, 0xb07fc0][i % 3], -4 + i * 1.6, up + 0.66, L0 / 2 + 1.6, 0.9, 0.24, 0.2); // flower boxes
      o.block(T.stone, 0x9b948a, 2.2, 0, L0 / 2 + 0.55, 1.7, level - 0.03, 0.9); skis(o, -0.2, 0, L0 / 2 + 0.32, 7, seed + 3); // skis at the wall
      for (let i = 0; i < 40; i++) o.add('cyl', T.bark, 0xb08a5c, -W0 / 2 - 0.35, 0.02 + floor(i / 10) * 0.2 - 0.1, -3.6 + (i % 10) * 0.22 + (floor(i / 10) % 2) * 0.1, 0.2, 0.42, 0.2, 0, 0, PI / 2); o.solid(-W0 / 2 - 0.35, 0, -2.6, 0.42, 0.85, 2.3); // firewood
      o.add('soft', T.glow, 0xffd9a0, 1.2, 1.95, L0 / 2 + 0.12, 0.14, 0.24, 0.14);
      return s;
    });
    Object.assign(chunk(x, y + 4, z, 10, Infinity, () => cottageFar(x, y, z, yaw, W0, L0, eaves, 2.6)), { far: true, of: [c] });
    chunk(x, y + 3, z, 8, 60, () => {
      const s = sheet(), o = at(s, x, y, z, yaw), w = W0 - 0.6, l = L0 - 0.6, hole = [-4.6, -3.4, -3.5, 0.75];
      o.add('box', T.wood, 0xb98a5a, 0, level - 0.02, 0, w, 0.03, l); plank(o, w, l, up - 0.2, hole);
      stairs(o, -4.05, level, -3.35, 1.04, H1 + 0.2, 4.05); railing(o, -3.45, -3.4, -3.45, 0.75, up, WOOD, false); o.block(T.wood, WOOD, -4.05, up, -3.44, 1.1, 1, 0.07);
      fireplace(o, 3.9, level, -4.3, 0, H1); sofa(o, 3.6, level, -1.1, PI, 2.2, colour); sofa(o, 1.5, level, -2.6, PI / 2, 1.5, colour); table(o, 3.4, level, -2.5, 1, 0.55, DARKWOOD); o.add('box', T.fabric, 0xb9a98c, 3.2, level + 0.012, -2.3, 3, 0.02, 2.4);
      set(o, -1.9, level, 2.4, 4, 0x3d6a8c); lamp(o, -1.9, up - 0.2, 2.4); lamp(o, 3.3, up - 0.2, -2.2, 0.4);
      const k = o.at(-0.5, level, -4.32, 0); for (const [a, wide] of [[-1.4, 0.6], [1.45, 0.6]]) k.block(T.wood, 0xd9cdb4, a, 0, 0, wide, 0.9, 0.6); k.block(T.wood, 0xd9cdb4, 0, 0, 0, 2.2, 0.88, 0.6); k.add('box', T.stone, 0x59554f, 0, 0.9, 0.01, 3.5, 0.04, 0.64); k.add('box', T.metal, 0x2a2d30, -0.8, 0.94, 0, 0.55, 0.02, 0.5); k.add('cyl', T.metal, 0xaeb6bb, -0.7, 0.96, 0, 0.24, 0.16, 0.24); // kitchen under the open window
      o.block(T.paint, 0xe8eaea, 1.75, level, -4.35, 0.62, 1.9, 0.6);
      shelf(o, 5, level, 0.6, -PI / 2, 1.8, 4, seed + 9, [0x6b4a34, 0x3f5e78, 0x50704e, 0xc8b37a]); for (let i = 0; i < 4; i++) { o.add('box', T.wood, DARKWOOD, 3.6 + i * 0.25, level + 1.6, 4.62, 0.05, 0.1, 0.12); if (i % 2) o.add('soft', T.fabric, JACKETS[(seed + i) % 10], 3.6 + i * 0.25, level + 0.75, 4.52, 0.4, 0.85, 0.18); }
      // upstairs: a hall in the middle, a room to each side in front
      const wood = [T.wood, 0xc79a66]; wallX(o, 0.9, -l / 2 - 0.3, l / 2 + 0.3, up, H2, [doorway(-2.6), doorway(2.4)], wood); wallZ(o, 0, 0.96, l / 2, up, H2, [], wood); wallZ(o, 0.9, -l / 2, 0.84, up, H2, [doorway(-0.4)], wood);
      bed(o, -4.05, up, 2.1, 0, 1.6, colour); bed(o, 4.05, up, 2.1, 0, 1.6, colour); bed(o, 4.5, up, -3.3, 0, 1, 0x8c6d3d); bed(o, 2, up, -3.3, 0, 1, 0x3d8c7a);
      for (const a of [-1, 1]) { o.block(T.wood, DARKWOOD, a * 0.42, up, 3.3, 0.6, 2, 1.7); o.block(T.wood, WOOD, a * 2.95, up, 1.3, 0.4, 0.5, 0.4); o.add('ball', T.glow, 0xffe2b0, a * 2.95, up + 0.58, 1.3, 0.18, 0.2, 0.18); lamp(o, a * 2.6, up + H2, 3, 0.35); }
      o.add('box', T.fabric, 0xb9a98c, 3.2, up + 0.012, -1.6, 1.6, 0.02, 1); o.add('soft', T.fabric, 0x9a6b3f, 3.3, up + 0.02, -1.5, 0.3, 0.34, 0.26); lamp(o, 3, up + H2, -2, 0.35);
      return s;
    }, true);
    crates.push(p.spot(0.6, level, 0.5), p.spot(-1.4, up, 0.1));
    folk(p, -2.22, level + 0.45, 3.1, 'eat', PI); folk(p, 3.6, level + 0.42, -1.2, 'sit', PI);
    return p;
  }
  function cottageFar(x, y, z, yaw, w, l, h, rise, wall = 0x8a6a48) { const s = sheet(), o = at(s, x, y, z, yaw); o.add('box', T.wood, wall, 0, 0, 0, w, h, l); o.add('prism', T.snow, SNOW, 0, h - 0.7, 0, w + 2.4, rise + 1.2, l + 2.2); return s; }
  // Closed chalets with lit windows
  function cottage(x, z, yaw, w, l, seed) {
    const y = World.floor(x, z), r = rng(seed * 31 + 5), h1 = 2.6, h = 5.1 + r() * 0.5, rise = w * (0.22 + r() * 0.05), colour = pick(r, [0x3d6a8c, 0x4f7a55, 0x7a5a86, 0x5f3d25]), wood = pick(r, [WOOD, 0x7a5436, 0xb0814e]);
    const c = chunk(x, y + 4, z, hypot(w, l) / 2 + 2.5, 330, () => {
      const s = sheet(), o = at(s, x, y, z, yaw), q = rng(seed); o.block(T.stone, 0xb3aa9d, 0, -0.5, 0, w + 0.06, h1 + 0.5, l + 0.06); o.block(T.wood, wood, 0, h1, 0, w, h - h1, l); gable(o, w, l, h, rise, 1.2, true, [T.wood, wood]); chimney(o, w * 0.28, -l * 0.22, h + rise * 0.35, 2.4);
      const window = (k, a, up, big) => { k.add('box', T.wood, 0xe9e2d2, a, up, 0.02, big ? 1.5 : 1.1, 1.25, 0.07); const lit = q() < 0.7; for (const e of [-1, 1]) for (const f of [0, 1]) k.add('box', lit ? T.glow : T.plain, lit ? 0xe8b878 : 0x2a3540, a + e * (big ? 0.34 : 0.24), up + 0.08 + f * 0.56, 0.035, big ? 0.62 : 0.42, 0.52, 0.06); k.add('box', T.wood, 0xe9e2d2, a, up - 0.05, 0.09, big ? 1.66 : 1.26, 0.06, 0.24); k.add('soft', T.snow, SNOW, a, up + 0.01, 0.13, big ? 1.5 : 1.1, 0.08, 0.14); for (const e of [-1, 1]) k.add('box', T.wood, colour, a + e * (big ? 1.06 : 0.82), up - 0.02, 0.04, big ? 0.5 : 0.44, 1.3, 0.05); };
      const front = o.at(0, 0, l / 2), n = w > 9 ? 2.9 : 2.3; window(front, -n, 1, true); window(front, n, 1, true); front.add('box', T.wood, DARKWOOD, 0, 0.05, 0.03, 1.15, 2.15, 0.1); front.add('box', T.wood, 0xe9e2d2, 0, 0, 0.0, 1.35, 2.3, 0.08); front.add('box', T.glow, 0xe8b878, 0, 1.4, 0.06, 0.5, 0.4, 0.08); front.block(T.stone, 0x9b948a, 0, 0, 0.7, 1.8, 0.05, 1.1);
      for (const a of [-n, 0, n]) window(front, a, h1 + 0.95, false); front.block(T.wood, DARKWOOD, 0, h1 + 0.02, 0.7, w - 0.3, 0.16, 1.4); railing(front, -w / 2 + 0.2, 1.35, w / 2 - 0.2, 1.35, h1 + 0.18); for (const e of [-1, 1]) { railing(front, e * (w / 2 - 0.2), 0.1, e * (w / 2 - 0.2), 1.3, h1 + 0.18); front.pole(T.wood, DARKWOOD, e * (w / 2 - 0.3), 0, 1.28, 0.15, h1 + 0.05); }
      for (const [k, m] of [[o.at(w / 2, 0, 0, PI / 2), l], [o.at(-w / 2, 0, 0, -PI / 2), l], [o.at(0, 0, -l / 2, PI), w]]) for (const e of [-1, 1]) { window(k, e * m * 0.24, 1, false); window(k, e * m * 0.24, h1 + 0.95, false); }
      front.add('soft', T.snow, SNOW, w / 2 + 0.3, -0.2, -l * 0.3, 1.8, 0.9, l * 0.6); if (seed % 2) skis(front, -1.6, 0, 0.3, 5, seed);
      return s;
    });
    Object.assign(chunk(x, y + 4, z, c.r, Infinity, () => cottageFar(x, y, z, yaw, w, l, h, rise, wood)), { far: true, of: [c] });
  }
  const open3 = [chalet(318, -764, PI, 1), chalet(338, -764, PI, 2), chalet(358, -764, PI, 3)];
  [[304, -743, 0.12, 9, 8.5], [322, -740, -0.08, 10, 9], [341, -742, 0.05, 8.6, 9], [360, -740, -0.12, 10.4, 9.4], [381, -739, 0.1, 9, 8.4], [402, -740, 0, 10, 9], [424, -742, -0.14, 9.6, 9]].forEach(([x, z, turn, w, l], i) => cottage(x, z, PI + turn, w, l, i + 4));

  // ---- The hotel: lobby, bar and dining room below, three floors with ten rooms each above. Every room has a door to the corridor and one to the balcony ----
  const HOTEL = { x: 395, z: -765, w: 34, l: 14 };
  {
    const { x, z, w, l } = HOTEL, y = World.floor(x, z), p = at(null, x, y, z, PI), H1 = 3.3, H2 = 2.9, ups = [level + H1, level + H1 + H2, level + H1 + H2 * 2], eaves = level + H1 + H2 * 3, hi = w / 2 - 0.3, lo = -12, mid = Array.from({ length: 5 }, (_, i) => lo + (hi - lo) * (i + 0.5) / 5), CREAM = [T.plaster, 0xf3ead8], LARCH = [T.wood, 0xa9764a], teal = 0x2f5d62;
    inside(p, w - 0.3, l - 0.3, 0.05, eaves);
    const closed = [], shell = (h, make) => { const c = chunk(x, y + h, z, 19, 340, () => { const s = sheet(); make(at(s, x, y, z, PI)); return s; }); closed.push(c); };
    shell(1.7, o => {
      o.block(T.stone, 0xa9a196, 0, -0.5, 0, w + 0.3, 0.5 + level - 0.02, l + 0.3);
      storey(o, w, l, level, H1, { front: [['D', -4], ['W', -8.6], ['W', 1.2], ['W', 5.4], ['W', 9.4], ['d', 13.6], ['w', -14.4]], back: [['d', -14], ['W', -8], ['d', -3.4], ['W', 1], ['W', 6], ['o', 10], ['W', 14]], left: [['w', 0]], right: [['W', -3], ['W', 3]] }, [T.stone, 0xcdc3b2], 0);
      const f = l / 2; for (const a of [-7, -1]) o.pole(T.wood, DARKWOOD, a, 0, f + 2.7, 0.24, 2.85); o.block(T.wood, DARKWOOD, -4, 2.85, f + 1.5, 7, 0.2, 2.9); o.add('soft', T.snow, SNOW, -4, 3.02, f + 1.5, 6.9, 0.36, 2.8); o.solid(-4, 3.05, f + 1.5, 6.6, 0.26, 2.6); // the roof over the entrance
      o.block(T.stone, 0x9b948a, -4, 0, f + 0.9, 4.4, level - 0.03, 1.5); o.add('box', T.fabric, teal, -4, level - 0.03, f + 0.8, 2, 0.02, 1.2); for (const a of [-6.4, -1.6]) { o.block(T.wood, DARKWOOD, a, 0, f + 0.6, 0.6, 0.5, 0.6); o.add('cone', T.fabric, 0x2f5a35, a, 0.5, f + 0.6, 0.7, 1.4, 0.7); for (let i = 0; i < 10; i++) o.add('ball', T.glow, 0xffe2a0, a + 0.3 * (1 - i / 11) * cos(i * 2.4), 0.62 + i * 0.115, f + 0.6 + 0.3 * (1 - i / 11) * sin(i * 2.4), 0.05, 0.05, 0.05); }
      for (const a of [-10.6, 3.3, 11.5]) o.add('soft', T.glow, 0xffd9a0, a, 2.3, f + 0.12, 0.16, 0.34, 0.16); skis(o, 7.4, 0, f + 0.36, 6, 77);
    });
    ups.forEach((h, n) => shell(h + 1.4, o => {
      const doors = mid.flatMap(a => [['b', a - 1.45], ['w', a + 1.4]]); storey(o, w, l, h, H2, { front: [['w', -14.4], ...doors], back: [['w', -14.4], ...doors], left: [['w', 2.6]], right: [['o', 0], ['w', -3.6], ['w', 3.6]] }, n ? LARCH : CREAM, teal);
      for (const e of [-1, 1]) {
        const b = e * (l / 2 + 0.72); o.block(T.wood, DARKWOOD, (lo + hi) / 2 + 0.15, h - 0.2, b, hi - lo + 0.3, 0.16, 1.44); railing(o, lo + 0.05, b + e * 0.66, hi + 0.25, b + e * 0.66, h - 0.04, DARKWOOD, true, 0.5); for (const a of [lo + 0.05, hi + 0.25]) railing(o, a, b - e * 0.7, a, b + e * 0.6, h - 0.04, DARKWOOD, true, 0.4);
        for (const a of [lo + 0.05, mid[1] - 2.87, mid[3] - 2.87, hi + 0.25]) o.pole(T.wood, DARKWOOD, a, h - 0.2 - (n ? H2 : 0) + (n ? 0.16 : 0), b + e * 0.62, 0.14, n ? H2 - 0.16 : 0.2);
        if (e > 0) for (const a of mid) o.add('soft', T.fabric, n % 2 ? 0xb07fc0 : 0xd9c14a, a, h + 0.62, b + 0.8, 1.7, 0.24, 0.2);
      }
    }));
    shell(eaves + 2, o => { o.block(T.wood, PALE, 0, eaves - 0.01, 0, w - 0.6, 0.06, l - 0.6); gable(o.at(0, 0, 0, PI / 2), l, w, eaves, 3.9, 1.7, true, LARCH); chimney(o, 3.4, -2.6, eaves + 1, 3.6); chimney(o, -9, 2.6, eaves + 1, 3.4); for (const a of [-6, 8]) { const k = o.at(a, eaves + 0.9, l / 2 - 2.2); k.block(T.wood, 0xa9764a, 0, 0, 0, 2.4, 1.9, 3); k.add('box', T.glow, 0xe8b878, 0, 0.7, 1.5, 1.2, 0.95, 0.04); k.add('box', T.wood, 0xe9e2d2, 0, 0.7, 1.52, 0.07, 0.95, 0.04); k.add('prism', T.wood, DARKWOOD, 0, 1.9, 0.2, 3, 0.9, 3.4); k.add('prism', T.snow, SNOW, 0, 2.02, 0.2, 3.1, 1.05, 3.3); k.solid(0, 1.9, 0.2, 2, 0.8, 3.3); } });
    Object.assign(chunk(x, y + 6, z, 20, Infinity, () => { const s = sheet(), o = at(s, x, y, z, PI); o.add('box', T.stone, 0xcdc3b2, 0, 0, 0, w, 3.4, l); o.add('box', T.wood, 0xa9764a, 0, 3.4, 0, w, eaves - 3.4, l); for (const h of ups) for (const e of [-1, 1]) o.add('box', T.wood, DARKWOOD, 2.3, h - 0.1, e * 7.7, 29, 1, 1.4); o.at(0, 0, 0, PI / 2).add('prism', T.snow, SNOW, 0, eaves - 0.9, 0, l + 3.4, 5.4, w + 3.2); return s; }), { far: true, of: closed });
    tag(p, -4, 2.98, l / 2 + 2.97, 5.4, 0.42, 'HOTEL EDELWEISS', '#3a2616', '#f6e3b4');
    // inside
    const steep = [lo - 4.6, -2.9, lo - 3.2, 2.1], room = make => () => { const s = sheet(); make(at(s, x, y, z, PI)); return s; }, W1 = w - 0.6, L1 = l - 0.6, inner = [T.plaster, 0xefe6d2];
    const flight = (o, h, high) => { stairs(o, lo - 3.9, h, -2.9, 1.36, high, 5); railing(o, steep[2] + 0.05, steep[1], steep[2] + 0.05, steep[3], h + high, WOOD, false, 0.4); if (h === ups[1]) o.block(T.wood, WOOD, lo - 3.9, h + high, steep[1] - 0.05, 1.5, 1, 0.07); }; // no board where the next flight begins
    chunk(x, y + 1.7, z, 16, 70, room(o => {
      o.add('box', T.floor, 0xc9a97e, 0, level - 0.02, 0, W1, 0.03, L1); plank(o, W1, L1, ups[0] - 0.2, steep); flight(o, level, H1);
      wallZ(o, lo, -l / 2 + 0.3, l / 2 - 0.3, level, H1 - 0.2, [{ at: 4.2, half: 0.9, lo: 0, hi: 2.4 }, { at: -4.6, half: 0.6, lo: 0, hi: 2.3 }], inner); wallZ(o, 3, -l / 2 + 0.3, l / 2 - 0.3, level, H1 - 0.2, [{ at: 3.6, half: 1.1, lo: 0, hi: 2.4 }], inner);
      const k = counter(o, -8.6, level, -4.1, 0, 4, 0x8a5a34); k.block(T.wood, 0x8a5a34, 0, 1.3, -2, 4, 0.9, 0.12); for (let i = 0; i < 12; i++) k.add('box', T.metal, 0xd9b45a, -1.6 + i * 0.29, 1.5 + (i % 2) * 0.3, -1.92, 0.05, 0.14, 0.02); k.add('ball', T.metal, 0xd9b45a, -1.2, 1.07, 0.1, 0.13, 0.1, 0.13);
      fireplace(o, 2.55, level, -2.6, -PI / 2, H1 - 0.2); sofa(o, -0.6, level, -2.6, PI / 2, 2.2, 0x8a5b3a); sofa(o, 0.8, level, -0.5, PI, 1.7, teal); sofa(o, 0.8, level, -4.7, 0, 1.7, teal); table(o, 0.9, level, -2.6, 0.7, 1.1, DARKWOOD); o.add('box', T.fabric, 0x9a4a5a, 0.6, level + 0.012, -2.6, 3.4, 0.02, 3); // seats around the fire
      for (const [a, b] of [[-8, 2], [0, 3.4], [-4, 3]]) lamp(o, a, ups[0] - 0.2, b, 0.4); sofa(o, -10, level, 1.4, PI / 2, 2, 0x5d6b78); o.block(T.wood, WOOD, -10.9, level, 3.4, 0.5, 0.45, 0.5); o.add('cone', T.fabric, 0x3f6b3f, -10.9, level + 0.45, 3.4, 0.7, 1.2, 0.7);
      for (const a of [5.4, 9.2, 13]) for (const b of [-0.6, 2.4]) set(o, a, level, b, 4, 0x9a4a5a); for (const a of [7.3, 12]) lamp(o, a, ups[0] - 0.2, 1, 0.55);
      const bar = counter(o, 6.4, level, -4.2, 0, 4.4, 0x6d4326); for (let i = 0; i < 4; i++) { bar.pole(T.metal, STEEL, -1.6 + i * 1.05, 0, 0.85, 0.06, 0.7); bar.add('cyl', T.fabric, teal, -1.6 + i * 1.05, 0.7, 0.85, 0.36, 0.08, 0.36); } shelf(o, 6.4, level, -6.35, 0, 4, 4, 41, [0x3f6b3f, 0x8a5b2a, 0xd9c48a, 0x4a6a8a], 0.5); lamp(o, 5.4, ups[0] - 0.2, -4, 0.5); lamp(o, 7.6, ups[0] - 0.2, -4, 0.5);
      o.block(T.wood, 0xd9cdb4, 13.6, level, -5.9, 3.6, 0.9, 0.7); for (let i = 0; i < 6; i++) o.add('ball', T.fabric, [0xd9a45a, 0xc77f3a, 0xe8d27a][i % 3], 12.2 + i * 0.56, level + 0.88, -5.9, 0.36, 0.16, 0.36); // the buffet
    }), true);
    ups.forEach((h, n) => chunk(x, y + h + 1.4, z, 16, 46, room(o => {
      const up = h + H2, inn = [T.wood, 0xd2aa78], seed = n * 10, high = H2 - 0.2; if (n < 2) { plank(o, W1, L1, up - 0.2, steep); flight(o, h, H2); }
      o.add('box', T.fabric, 0x7d4a5a, (lo + hi) / 2, h + 0.004, 0, hi - lo, 0.012, 1.1);
      wallZ(o, lo, -l / 2 + 0.3, l / 2 - 0.3, h, high, [{ at: 0, half: 0.7, lo: 0, hi: 2.3 }], inner);
      for (const e of [-1, 1]) wallX(o, e * 0.86, lo + 0.06, hi, h, high, mid.map(a => doorway(a + 0.6)), inner);
      for (let i = 0; i < 5; i++) for (const e of [-1, 1]) {
        const a = mid[i], c = [0x3d6a8c, 0x4f7a55, 0x7a5a86, 0x9a7a3a][(seed + i * 2 + (e > 0)) % 4], k = o.at(a, h, e * 3.9, e > 0 ? 0 : PI); // the balcony lies along +z of every room
        if (i) wallZ(o, a - 2.87, e > 0 ? 0.92 : -l / 2 + 0.3, e > 0 ? l / 2 - 0.3 : -0.92, h, high, [], inn);
        bed(k, -1.7 * e, 0, -0.6, e > 0 ? PI / 2 : -PI / 2, 1.7, c); o.add('box', T.fabric, 0xe0d5bf, a, h + 0.012, e * 4.2, 2.2, 0.02, 1.6); k.block(T.wood, WOOD, -2.55 * e, 0, 0.75, 0.42, 0.5, 0.42); k.add('ball', T.glow, 0xffe2b0, -2.55 * e, 0.58, 0.75, 0.2, 0.22, 0.2);
        k.block(T.wood, DARKWOOD, 2.45 * e, 0, -0.7, 0.6, 2, 1.7); k.block(T.wood, WOOD, 2.5 * e, 0.68, 1.5, 0.5, 0.06, 1.1); seat(k, 1.95 * e, 0, 1.5, e > 0 ? PI / 2 : -PI / 2); if ((i + n) % 2) k.add('soft', T.fabric, pick(rng(i + seed), JACKETS), 1.2 * e, 0.02, -2.2, 0.5, 0.7, 0.28); // a bag
      }
      for (const a of [mid[0], mid[2], mid[4]]) o.add('ball', T.glow, 0xffe2b0, a, h + high - 0.24, 0, 0.26, 0.18, 0.26); for (const a of mid) for (const e of [-1, 1]) o.add('ball', T.glow, 0xffe2b0, a, h + high - 0.22, e * 4, 0.3, 0.16, 0.3);
    }), true));
    crates.push(p.spot(-6, level, 1), p.spot(12, ups[0], 0), p.spot(-1, ups[2], 0));
  }

  {
    const { x, z } = HOTEL, p = at(null, x, World.floor(x, z), z, PI), [f1, f2, f3] = [3.3, 6.2, 9.1].map(n => level + n), mid = [0, 1, 2, 3, 4].map(i => -12 + 5.74 * (i + 0.5)), out = 7.8;
    // (never in a chunk: the crowd is made before any chunk is built)
    folk(p, -8.6, level, -5, 'work'); folk(p, 6.4, level, -5.2, 'work'); folk(p, -0.5, level + 0.42, -2.6, 'sit', PI / 2); folk(p, 5.08, level + 0.45, 3.1, 'eat', PI); folk(p, 9.52, level + 0.45, -1.3, 'eat', 0);
    folk(p, 12.68, level + 0.45, 1.72, 'chat', 0); folk(p, 13.32, level + 0.45, 3.08, 'eat', PI); folk(p, 6.92, level + 0.76, -3.35, 'chat', PI); folk(p, 0.4, level + 0.42, -0.6, 'chat', PI); folk(p, 1.72, level, -3.3, 'work', PI / 2); folk(p, -9.9, level + 0.42, 1.8, 'sit', PI / 2); folk(p, -8.2, level, -3.1, 'talk', PI); // guests: at the tables, at the bar, around the fire, one checks in
    // the waiter, somebody who goes up to their room, somebody who comes down from the second floor
    folk(p, 11.1, level, -4.7, 'work', PI, [way(p, 'talk', -PI / 2, 0, [11.1, 0.9], [7.4, 0.9]), way(p, 'talk', PI / 2, 0, [11.1, 1.2])]);
    folk(p, -6.4, level, 4.9, 'stand', 0, [way(p, 'phone', 0, 0, [-7, 4.2], [-13.4, 4.2], [-13.4, -4], [-15.9, -4], [-15.9, -2.9], [-15.9, 2.1, f1], [-15.9, 3, f1], [-13.4, 3, f1], [-13.4, 0, f1], [mid[0] + 0.6, 0, f1], [mid[0] + 0.6, 2, f1]), way(p, 'wave', 0, 0, [-4.2, 5.4], [-4.2, 8])]);
    folk(p, 15.4, f2, 0, 'look', PI / 2, [way(p, 'talk', PI / 2, 0, [-13.4, 0, f2], [-13.4, 3, f2], [-15.9, 3, f2], [-15.9, 2.1, f2], [-15.9, -2.9, f1], [-15.9, -4, f1], [-13.4, -4, f1], [-13.4, 0, f1], [6, 0, f1])]);
    // in the rooms and on the balconies; e = the side of the corridor
    const door = (i, e, h) => way(p, 'look', e > 0 ? 0 : PI, 0, [mid[i] - 1.45, e * 6.2, h], [mid[i] - 1.45, e * out, h]);
    folk(p, mid[1] + 1.95, f1 + 0.45, -5.4, 'sit', PI / 2); folk(p, mid[3] - 1.4, f1 + 0.5, 3.3, 'lie', PI / 2); folk(p, mid[2] - 1.45, f2, 5.3, 'phone', 0, [door(2, 1, f2)]); folk(p, mid[4] + 1.5, f2, -3.3, 'work', PI / 2); folk(p, mid[0] - 1.4, f3 + 0.5, 3.3, 'lie', PI / 2); folk(p, mid[3] - 1.45, f3, -5.3, 'stand', PI, [door(3, -1, f3)]); folk(p, mid[1] + 1.95, f3 + 0.45, 5.4, 'sit', PI / 2);
    folk(p, mid[1] + 0.4, f1 - 0.04, out, 'wave', 0); folk(p, mid[3], f1 - 0.04, out, 'stand', 0.3); folk(p, mid[0] + 0.3, f2 - 0.04, out, 'phone', 0); folk(p, mid[2] + 0.2, f2 - 0.04, -out, 'look', PI); folk(p, mid[2] + 0.2, f3 - 0.04, out, 'stand', PI / 2); folk(p, mid[2] + 1.2, f3 - 0.04, out, 'stand', -PI / 2); folk(p, mid[4], f3 - 0.04, -out, 'look', PI);
  }

  // ---- Low houses with one big room: ski rental, ticket office, restaurant, bar on the top ----
  function lodge(x, z, yaw, w, l, high, rise, sides, look, outdoors, indoors) {
    const y = World.floor(x, z), p = at(null, x, y, z, yaw), eaves = level + high, r = hypot(w, l) / 2 + 2; inside(p, w - 0.3, l - 0.3, 0.05, eaves);
    const c = chunk(x, y + 3, z, r, 330, () => { const s = sheet(), o = at(s, x, y, z, yaw); o.block(T.stone, 0xa9a196, 0, -0.6, 0, w + 0.24, 0.6 + level - 0.02, l + 0.24); storey(o, w, l, level, high, sides, look, 0x3d6a8c); o.block(T.wood, PALE, 0, eaves - 0.01, 0, w - 0.6, 0.06, l - 0.6); gable(o, w, l, eaves, rise, 1.3); outdoors(o, eaves); return s; });
    Object.assign(chunk(x, y + 3, z, r, Infinity, () => cottageFar(x, y, z, yaw, w, l, eaves, rise)), { far: true, of: [c] });
    chunk(x, y + 2, z, r - 2, 60, () => { const s = sheet(), o = at(s, x, y, z, yaw); o.add('box', T.floor, 0xb98a5a, 0, level - 0.02, 0, w - 0.6, 0.03, l - 0.6); indoors(o, eaves); return s; }, true);
    return p;
  }
  const LOGS = [T.wood, 0x8f6238], SKIS = [0x1f5fa8, 0xd8c23a, 0x2f8f6a, 0x7b3fa0, 0xe9ebee];
  const rental = lodge(345, -795, 0, 16, 10, 3, 3.6, { front: [['D', 0], ['W', -5], ['W', 5]], back: [['d', 5.6], ['w', -4], ['w', 0.5]], left: [['w', 1]], right: [['o', 1.5]] }, [T.plaster, 0xf1ece0], (o, up) => {
    skis(o, -2.9, 0, 5.4, 6, 5); skis(o, 3, 0, 5.4, 6, 6); o.block(T.stone, 0x9b948a, 0, 0, 5.7, 2.6, level - 0.03, 1.2); for (let i = 0; i < 4; i++) sledge(o, 6.6 + (i % 2) * 0.7, 0, 5.8 + floor(i / 2) * 0.1, 0.1 * i); chimney(o, -4.6, -2, up + 1, 2.8);
  }, (o, up) => {
    for (const [a, b, t, n] of [[-7.35, -0.8, PI / 2, 14], [-3.6, -4.35, 0, 12], [-3.4, -0.6, 0, 9]]) skis(o, a, level, b, n, n + 3, t);
    shelf(o, 7.45, level, -2.4, -PI / 2, 3.4, 5, 8, [0x23272b, 0xe8e8ea, 0x2b6cb0, 0x4a4f55]); shelf(o, 1.6, level, -4.45, 0, 4, 5, 9, [...JACKETS, 0x23272b]); counter(o, 4.6, level, 1.4, PI, 3.4); o.block(T.wood, WOOD, -4.6, level, 2.6, 2.4, 0.44, 0.45); o.block(T.wood, WOOD, 1.6, level, -2.1, 2.4, 0.44, 0.45);
    for (let i = 0; i < 6; i++) o.add('soft', T.fabric, pick(rng(i + 60), JACKETS), -5.4 + i * 0.36, level + 0.02, 3.05 + (i % 2) * 0.12, 0.13, 0.3, 0.32); for (const [a, b] of [[-4, 0], [0, 1], [4.6, 0]]) lamp(o, a, up, b, 0.4); o.add('box', T.fabric, 0x4a5560, 0, level + 0.012, 1.4, 2.6, 0.02, 5);
  });
  tag(rental, 0, 3.72, 5.12, 8.4, 0.62, 'SKI SCHOOL  +  RENTAL', '#1f5fa8'); crates.push(rental.spot(-1.2, level, -2.6)); folk(rental, 4.6, level, 0.5, 'work', 0); folk(rental, 4.2, level, 2.6, 'talk', PI);
  const office = lodge(366, -797, 0, 6, 5, 2.7, 1.5, { front: [['o', -1.2], ['w', 1.4]], back: [['w', 1.2]], left: [['w', 0]], right: [['d', -0.8]] }, LOGS, o => { o.block(T.wood, DARKWOOD, -1.2, 0.9, 2.72, 1.5, 0.06, 0.4); }, (o, up) => { counter(o, -1.2, level, 1.75, 0, 1.8); shelf(o, -1.6, level, -2, 0, 2, 4, 12, [0xe8e8ea, 0x5a7fd0, 0xd9c48a]); seat(o, 1.6, level, 1.2, PI); lamp(o, 0, up, 0, 0.4); });
  tag(office, 0, 3.05, 2.62, 3.6, 0.46, 'SKI PASS', '#1f7d4c'); folk(office, -1.2, level, 0.9, 'work', 0); folk(office, -1.2, 0, 3.6, 'wait', PI);
  const terrace = (o, a0, b0, a1, b1, gap) => { // boards on the snow with a rail at three sides, open for `gap` in the middle of the front
    const m = (a0 + a1) / 2; o.block(T.wood, 0xb08a5c, m, -0.5, (b0 + b1) / 2, a1 - a0, 0.5 + level - 0.01, b1 - b0); for (let a = a0 + 0.6; a < a1; a += 0.6) o.add('box', T.wood, 0x8a6a48, a, level - 0.012, (b0 + b1) / 2, 0.02, 0.006, b1 - b0);
    railing(o, a0, b1, m - gap, b1, level, WOOD, true, 0.4); railing(o, m + gap, b1, a1, b1, level, WOOD, true, 0.4); for (const a of [a0, a1]) railing(o, a, b0 + 1.4, a, b1, level, WOOD, true, 0.4);
  };
  const parasol = (o, a, b, colour) => { o.pole(T.wood, PALE, a, level, b, 0.06, 2.5); o.add('cone', T.fabric, colour, a, level + 2.25, b, 2.8, 0.55, 2.8); o.add('soft', T.snow, SNOW, a, level + 2.66, b, 0.7, 0.16, 0.7); o.solid(a, level + 2.25, b, 1.9, 0.4, 1.9); };
  const alm = lodge(524, -1076, 0, 20, 12, 3.1, 4.6, { front: [['F', 0], ['W', -7], ['W', 7]], back: [['d', 7.4], ['w', -6], ['o', -1.6]], left: [['o', 2.4], ['w', -2.4]], right: [['d', 2.4], ['w', -2.4]] }, LOGS, (o, up) => {
    chimney(o, -6, -3.4, up + 0.8, 4.2); terrace(o, -10, 6.1, 10, 12.8, 1.2); [-7.6, -4.4, 4.4, 7.6].forEach((a, i) => { set(o, a, level, 8.2, 4, 0x3d6a8c); set(o, a, level, 11.2, 4, 0x3d6a8c); if (i % 3 === 0) parasol(o, a + 1.3 * sign(-a), 9.7, 0x2b6cb0); });
    skis(o, 11.4, 0, 9, 9, 21, PI / 2); skis(o, 11.4, 0, 12, 7, 22, PI / 2); skis(o, -11.4, 0, 10, 10, 23, -PI / 2); for (const a of [-4.4, 4.4]) o.add('soft', T.glow, 0xffd9a0, a, 2.1, 6.14, 0.16, 0.32, 0.16);
  }, (o, up) => {
    fireplace(o, -6, level, -5.3, 0, up - level); sofa(o, -7.6, level, -3.4, PI / 2, 1.7, 0x8a5b3a); for (const a of [-7.8, -4.2]) for (const b of [0.4, 3.8]) set(o, a, level, b, 4, 0x9a4a5a); for (const a of [4.2, 7.8]) set(o, a, level, 3.8, 4, 0x9a4a5a); set(o, 7.8, level, 0.4, 4, 0x9a4a5a);
    const k = counter(o, 3.2, level, -1.6, 0, 6, 0x6d4326); k.pane(T.plain, 0xe8f0f4, -1, 1.07, 0.1, 2.6, 0.34, 0.03); for (let i = 0; i < 5; i++) k.add('ball', T.fabric, [0xd9a45a, 0x9a5a2a, 0xe8d27a][i % 3], -2 + i * 0.5, 1.06, -0.08, 0.34, 0.18, 0.3); // the counter with the food; the kitchen lies behind it
    o.block(T.metal, 0xb8c0c5, 2.4, level, -5.35, 2.6, 0.92, 0.7); for (let i = 0; i < 3; i++) o.add('cyl', T.metal, 0x8d979e, 1.5 + i * 0.8, level + 0.92, -5.35, 0.42, 0.3, 0.42); o.block(T.metal, 0x9aa3a8, 2.4, level + 2, -5.45, 2.8, 0.5, 0.6); shelf(o, 5.4, level, -5.45, 0, 2, 4, 33, [0xe8e8ea, 0xd9c48a, 0x8a5b2a], 0.45);
    for (const [a, b] of [[-6, 2], [0, 2], [6, 2], [3, -3.4]]) lamp(o, a, up, b, 0.5); for (const a of [-3, 0, 3]) o.block(T.wood, DARKWOOD, a, up - 0.24, 0, 0.2, 0.24, 11.4);
  });
  tag(alm, 0, 4.0, 6.12, 7.2, 0.7, 'ALMHÜTTE', '#4a2f1a', '#f6e3b4'); crates.push(alm.spot(-1, level, -2.4), alm.spot(-2.6, level, 12.3));
  folk(alm, 3.6, level, -2.6, 'work', 0); folk(alm, 2.6, level, -4.5, 'cook', PI, [way(alm, 'work', PI, 0, [5.3, -4.6])]);
  { // the waiter goes from the kitchen to the tables inside and outside; three guests come in from their skis, eat and leave again
    const sit = 0.45;
    folk(alm, 6.7, level, -2.6, 'work', -PI / 2, [way(alm, 'talk', PI, 0, [6.7, 1.7], [-6, 1.7]), way(alm, 'talk', 0, 0, [6.7, 1.7], [1.1, 1.7], [1.1, 9.7], [5.4, 9.7]), way(alm, 'talk', PI, 0, [6.7, 1.7], [1.1, 1.7], [1.1, 9.7], [-5.4, 9.7]), way(alm, 'talk', 0, 0, [6.7, 1.7], [6, 2.2])]);
    folk(alm, 12.4, 0, 6.7, 'stand', PI / 2, [way(alm, 'eat', 0, sit, [10.6, 6.7, 0], [9.6, 6.7], [2, 6.6], [2, 2.4], [3.3, 2.4], [3.3, 3.1], [3.88, 3.12])]);
    folk(alm, -12.4, 0, 6.7, 'phone', -PI / 2, [way(alm, 'eat', 0, sit, [-10.6, 6.7, 0], [-9.6, 6.7], [-2, 6.6], [-2, 2.4], [-3.3, 2.4], [-3.3, 3.1], [-3.88, 3.12])]);
    folk(alm, 13.4, 0, 2.4, 'stand', PI / 2, [way(alm, 'eat', 0, sit, [10.4, 2.4, 0], [9.8, 2.4], [8.72, 2.4], [8.7, 3.1], [8.12, 3.12])]);
    folk(alm, -8.12, level + sit, -0.28, 'eat', 0); folk(alm, -7.48, level + sit, 1.08, 'chat', PI); folk(alm, -7.48, level + sit, 4.48, 'eat', PI); folk(alm, 4.52, level + sit, 4.48, 'chat', PI); folk(alm, 7.48, level + sit, 4.48, 'eat', PI); folk(alm, 8.12, level + sit, 1.08, 'eat', PI); folk(alm, -7.5, level + 0.42, -3.4, 'sit', PI / 2);
    folk(alm, -4.08, level + sit, 10.52, 'eat', 0); folk(alm, 4.08, level + sit, 8.88, 'chat', PI); folk(alm, 7.92, level + sit, 7.52, 'eat', 0); folk(alm, -7.28, level + sit, 11.88, 'chat', PI);
  } folk(alm, -7.92, level + 0.45, 8.88, 'eat', PI); folk(alm, 4.72, level + 0.45, 7.52, 'eat', 0); folk(alm, 7.28, level + 0.45, 11.88, 'chat', PI); folk(alm, -4.52, level + 0.45, -0.28, 'eat', 0);
  const bar = lodge(418, -1322, 0, 8, 6, 2.7, 2, { front: [['D', 0], ['w', -2.8], ['w', 2.8]], back: [['o', 1.6]], left: [['w', 0]], right: [['d', -0.6]] }, LOGS, o => { terrace(o, -4, 3.1, 4, 7.6, 1.2); for (const a of [-2.6, 2.6]) { o.add('cyl', T.wood, WOOD, a, level + 1.02, 5.6, 0.8, 0.05, 0.8); o.pole(T.wood, DARKWOOD, a, level, 5.6, 0.12, 1.02); o.solid(a, level + 1, 5.6, 0.66, 0.08, 0.66); o.add('cyl', T.paint, 0xd9b45a, a + 0.2, level + 1.07, 5.5, 0.08, 0.15, 0.08); } skis(o, -5, 0, 5, 8, 31, -PI / 2); }, (o, up) => {
    counter(o, -1.6, level, -1, 0, 3, 0x6d4326); shelf(o, -1.6, level, -2.45, 0, 3, 4, 51, [0x3f6b3f, 0x8a5b2a, 0xd9c48a, 0x4a6a8a], 0.45); set(o, 2.2, level, 1.1, 4, 0x3d6a8c); lamp(o, -1.4, up, 0.4, 0.5); lamp(o, 2.2, up, 1.1, 0.6);
  });
  tag(bar, 0, 3.42, 3.12, 3.8, 0.5, 'BAR 205', '#4a2f1a', '#f6e3b4'); crates.push(bar.spot(2.4, level, -1.6)); folk(bar, -1.6, level, -1.75, 'work', 0); folk(bar, -2.6, level, 4.8, 'chat', 0); folk(bar, 2.0, level, 6.2, 'phone', 2.4);

  // ---- The street and everything on it ----
  function sledge(o, a, h, b, turn = 0) { const k = o.at(a, h, b, turn); for (const e of [-0.2, 0.2]) { k.add('box', T.wood, 0x8a6a48, e, 0.02, 0, 0.035, 0.05, 1.1); k.add('box', T.wood, 0x8a6a48, e, 0.05, 0.3, 0.035, 0.22, 0.05); k.add('box', T.wood, 0x8a6a48, e, 0.05, -0.3, 0.035, 0.22, 0.05); } for (let i = 0; i < 4; i++) k.add('box', T.wood, PALE, -0.18 + i * 0.12, 0.27, 0, 0.09, 0.025, 1); k.solid(0, 0, 0, 0.46, 0.3, 1.05); }
  function snowman(o, a, b, turn, scarf) { const k = o.at(a, 0, b, turn); k.add('ball', T.snow, SNOW, 0, -0.1, 0, 1, 0.9, 1); k.add('ball', T.snow, SNOW, 0, 0.62, 0, 0.72, 0.66, 0.72); k.add('ball', T.snow, SNOW, 0, 1.16, 0, 0.48, 0.46, 0.48); k.add('cyl', T.fabric, scarf, 0, 1.13, 0, 0.44, 0.1, 0.44); k.add('box', T.fabric, scarf, 0.14, 0.78, 0.35, 0.1, 0.38, 0.03); k.add('cone', T.paint, 0xc98a4a, 0, 1.26, 0.32, 0.06, 0.24, 0.06, PI / 2); for (const e of [-0.09, 0.09]) k.add('ball', T.plain, 0x17191c, e, 1.42, 0.2, 0.05, 0.05, 0.05); k.add('cyl', T.fabric, 0x23272b, 0, 1.57, 0, 0.5, 0.03, 0.5); k.add('cyl', T.fabric, 0x23272b, 0, 1.59, 0, 0.32, 0.28, 0.32); for (const e of [-1, 1]) k.add('cyl', T.bark, 0x5a4030, e * 0.52, 0.72, 0, 0.035, 0.6, 0.035, 0, 0, -e * 1.1); k.solid(0, 0, 0, 0.75, 1.75, 0.75); }
  const heap = (o, a, b, w, h, l) => { o.add('ball', T.snow, SNOW, a, -h, b, w, h * 2, l); o.solid(a, 0, b, w * 0.7, h * 0.75, l * 0.7); };
  function fir(s, x, z, size) { // with a string of lights around it
    s.trees.push([x, z, size, 'pine', 0.4]); const y = World.floor(x, z), n = round(26 * size); for (let i = 0; i < n; i++) { const f = i / n, r = 1.25 * size * (1 - f) + 0.08; s.add('ball', T.glow, [0xffe2a0, 0x9fd0ff, 0xffd070][i % 3], x + r * cos(i * 0.95), y + size * (0.9 + 4.3 * f), z + r * sin(i * 0.95), 0.1, 0.1, 0.1); }
  }
  function car(o, a, b, turn, colour) { const k = o.at(a, 0, b, turn); k.add('body', T.paint, colour, 0, -0.5, 0, 1, 1, 1); k.add('cabin', T.metal, 0x10161b, 0, -0.5, 0, 1, 1, 1); for (const e of [-0.78, 0.78]) for (const f of [-1.32, 1.36]) { k.add('cyl', T.fabric, 0x17181a, e, 0.21, f, 0.64, 0.22, 0.64, 0, 0, PI / 2); k.add('cyl', T.metal, 0xb9c1c6, e * 1.13, 0.31, f, 0.36, 0.03, 0.36, 0, 0, PI / 2); } k.add('soft', T.snow, SNOW, 0, 1.4, -0.43, 1.46, 0.24, 1.9); k.add('soft', T.snow, SNOW, 0, 0.86, 1.5, 1.5, 0.14, 1.1, 0.05); k.solid(0, 0.15, 0, 1.75, 0.8, 4.3); k.solid(0, 0.95, -0.4, 1.5, 0.7, 2.4); }
  // The snow groomer as rows for a model (y is the centre); the front is +z
  const GROOMER = [
    ...[-1.35, 1.35].flatMap(a => [['soft', T.fabric, 0x1b1d20, a, 0.48, 0, 0.95, 0.96, 5], ...[-1.7, -0.85, 0, 0.85, 1.7].map(b => ['cyl', T.metal, 0x8d979e, a * 1.36, 0.46, b, 0.6, 0.04, 0.6, 0, 0, PI / 2]), ...Array.from({ length: 9 }, (_, i) => ['box', T.metal, 0x59636a, a, 0.97, -2 + i * 0.5, 0.97, 0.05, 0.06])]),
    ['box', T.paint, 0x1f7d4c, 0, 1.1, -0.5, 1.9, 0.7, 3.9], ['soft', T.paint, 0x1f7d4c, 0, 1.55, -1.5, 1.7, 0.7, 1.8], ['soft', T.paint, 0xf2f4f3, 0, 1.95, 0.7, 1.95, 1.5, 2], ['box', T.metal, 0x10161b, 0, 2.12, 1.68, 1.62, 0.82, 0.08], ['box', T.metal, 0x10161b, 0, 2.12, 0.75, 1.98, 0.7, 1.3], ['box', T.paint, 0xf2f4f3, 0, 2.74, 0.7, 1.9, 0.08, 1.9],
    ['cyl', T.glow, 0xffc34d, 0.5, 2.88, 0.2, 0.2, 0.2, 0.2], ['box', T.glow, 0xfff2cc, 0.6, 2.84, 1.55, 0.3, 0.12, 0.08], ['box', T.glow, 0xfff2cc, -0.6, 2.84, 1.55, 0.3, 0.12, 0.08], ['box', T.metal, 0x9aa3aa, 0, 0.62, 3.2, 4.4, 1, 0.12, -0.15], ['box', T.metal, 0x59636a, -0.6, 0.7, 2.7, 0.14, 0.16, 1], ['box', T.metal, 0x59636a, 0.6, 0.7, 2.7, 0.14, 0.16, 1],
    ['box', T.paint, 0x1f7d4c, 0, 0.6, -3.2, 4.3, 0.5, 0.8], ['box', T.metal, 0x59636a, 0, 0.75, -2.6, 0.9, 0.16, 0.9], ['box', T.fabric, 0x23272b, 0, 0.22, -3.8, 4.3, 0.06, 0.8, 0.2],
  ];
  const lane = every(street.map(q => [q[0], q[2]])), spotOn = (s, k, u, turn = 0) => { const q = on(lane, k, u); return ground(s, q.x, q.z, q.head + turn); };
  for (const [a, b] of [[0, 46], [46, 92], [92, lane.length - 2]]) {
    const c = on(lane, (a + b) / 2, 0), y = World.floor(c.x, c.z), part = Array.from({ length: ceil((b - a) / 2) + 1 }, (_, i) => { const q = on(lane, min(b, a + i * 2), 0); return [q.x, q.z]; });
    chunk(c.x, y, c.z, 27, 330, () => { const s = sheet(); N.ribbon(s, part, 6.4, T.snow, 0xcdd6e0, 0.03); for (const u of [-2.1, -0.7, 0.7, 2.1]) N.ribbon(s, part, 0.34, T.snow, 0xb4bfcb, 0.045, u); return s; });
    chunk(c.x, y + 2, c.z, 28, 260, () => {
      const s = sheet(); for (let k = ceil((a + 1) / 9) * 9, i; k < b; k += 9) {
        i = round(k / 9); const o = spotOn(s, k, i % 2 ? 4.5 : -4.5, i % 2 ? -PI / 2 : PI / 2); o.pole(T.metal, 0x23282c, 0, -0.2, 0, 0.11, 3.5); o.add('cyl', T.metal, 0x23282c, 0, 0, 0, 0.26, 0.45, 0.26); o.add('box', T.metal, 0x23282c, 0, 3.24, 0.3, 0.05, 0.05, 0.7);
        o.add('soft', T.glow, 0xffd9a0, 0, 2.78, 0.58, 0.24, 0.36, 0.24); o.add('cone', T.metal, 0x23282c, 0, 3.13, 0.58, 0.42, 0.16, 0.42); o.add('soft', T.snow, SNOW, 0, 3.24, 0.58, 0.3, 0.1, 0.3); o.solid(0, 2.76, 0.58, 0.28, 0.5, 0.28);
      }
      return s;
    });
  }
  const yard = (x, z, r, near, make, h = 1) => { const y = World.floor(x, z); return chunk(x, y + h, z, r, near, () => { const s = sheet(); make(at(s, x, y, z, 0), s); return s; }); };
  yard(328, -776, 27, 240, (o, s) => { fir(s, 310.5, -776, 1.5); fir(s, 348, -775, 1.1); snowman(o, 0, 2, PI, 0x2b6cb0); snowman(o, 1.3, 2.6, PI, 0x7b3fa0); heap(o, -8, 3, 3, 0.9, 2); heap(o, 10, 3.4, 2.6, 0.8, 1.8); sledge(o, 11.8, 0, 1.6, 0.7); sledge(o, -10, 0, 1.8, -0.4); }, 3);
  yard(424, -778, 18, 240, (o, s) => { fir(s, 417.5, -773, 1.5); fir(s, 434, -773, 1.3); fir(s, 371.5, -771, 1.4); snowman(o, 3, 4, PI, 0x1fa3a3); heap(o, 8, 5, 3.4, 1.1, 2.2); sledge(o, 1, 0, 5, 1.2); }, 3);
  tag(at(null, 304, World.floor(304, -792.5), -792.5, 0), 0, 2.1, 0.05, 0.62, 0.62, 'P', '#1f5fa8');
  yard(316, -799, 18, 260, o => { [0x3a4a5e, 0xe6e8ea, 0x6d757c, 0x2f5a48, 0x1b1d20, 0x9fb3c4, 0x4d5d8a].forEach((c, i) => car(o, -9 + i * 2.95 + (i > 3 ? 1.4 : 0), i % 2 ? 0.2 : -0.1, i % 3 ? 0 : PI, c)); heap(o, 0, -5.4, 16, 1.2, 2.6); o.pole(T.metal, STEEL, -12, -0.2, 6.45, 0.07, 2.7); o.add('box', T.paint, 0xe9edf0, -12, 1.76, 6.5, 0.7, 0.7, 0.04); });
  yard(434, -797, 8, 300, o => { for (const [shape, tex, colour, a, h, b, sx, sy, sz, ...turn] of GROOMER) o.add(shape, tex, colour, a, h - sy / 2, b, sx, sy, sz, ...turn); o.solid(0, 0.02, 0, 3.6, 1.4, 5); o.solid(0, 1.4, 0.2, 1.9, 1.4, 3.2); o.solid(0, 0.1, 3.2, 4.4, 1, 0.3); o.solid(0, 0.1, -3.3, 4.3, 0.75, 1.2); o.add('soft', T.snow, SNOW, 0, 2.77, 0.5, 1.7, 0.14, 1.2); });
  // The way up to the lifts: steps of logs in the snow, and the board with the pistes
  yard(372, -813, 10, 220, (o, s) => { for (let z = -806; z > -820; z -= 0.6) for (const e of [0]) s.add('box', T.wood, 0x8a6a48, 372 + e, World.floor(372, z) - 0.12, z, 2.6, 0.16, 0.26); for (const x of [370.5, 373.5]) for (let z = -806; z > -820; z -= 2.8) { const y = World.floor(x, z), n = World.floor(x, z - 2.8) - y; s.pole(T.wood, WOOD, x, y - 0.3, z, 0.1, 1.35); if (z > -817) s.add('box', T.wood, WOOD, x, y + 0.92 + n / 2, z - 1.4, 0.07, 0.07, hypot(2.8, n), atan(n / 2.8)); } });
  {
    const x = 363.5, z = -819.6, y = World.floor(x, z), p = at(null, x, y, z, 0);
    yard(x, z, 5, 220, o => { for (const a of [-1.9, 1.9]) o.pole(T.wood, DARKWOOD, a, -0.3, 0, 0.16, 3.1); o.block(T.wood, WOOD, 0, 1, 0, 3.7, 1.6, 0.1); o.add('prism', T.wood, DARKWOOD, 0, 2.72, 0, 0.9, 0.3, 4.4, 0, PI / 2); o.add('soft', T.snow, SNOW, 0, 2.95, 0, 4.3, 0.2, 0.6); });
    tag(p, 0, 2.3, 0.07, 3.3, 0.42, 'PISTES', '#5f3d25', '#f6e3b4'); PISTES.forEach((q, i) => tag(p, -1.4 + i * 0.7, 1.5, 0.07, 0.56, 0.56, String(q.name), css(q.colour)));
  }
  // Snow over the steep bank behind the valley station, which would be bare rock
  chunk(398, 18, -852, 26, 600, () => { const s = sheet(); skin(s, every([[398, -837], [398, -867]]), 0, 30, 2, steps(-25, 25, 2.5), 0.035, () => 1); return s; });
  // The ice rink
  const RINK = { x: 400, z: -796, w: 24, l: 13 };
  yard(RINK.x, RINK.z, 16, 300, (o, s) => {
    const { w, l } = RINK; o.block(T.paint, 0xc4dbe8, 0, -0.3, 0, w, 0.36, l); for (const [a, b, x, z] of [[0, -l / 2, w, 0.12], [-w / 4 - 0.6, l / 2, w / 2 - 1.2, 0.12], [w / 4 + 0.6, l / 2, w / 2 - 1.2, 0.12], [-w / 2, 0, 0.12, l], [w / 2, 0, 0.12, l]]) { o.block(T.paint, 0xf0f3f5, a, 0, b, x, 1.05, z); o.add('box', T.paint, 0x1f5fa8, a, 1.05, b, x + 0.04, 0.09, z + 0.04); o.add('box', T.paint, 0xe2c044, a, 0.1, b, x + 0.02, 0.16, z + 0.02); }
    const posts = [[-w / 2 - 0.3, -l / 2 - 0.3], [w / 2 + 0.3, -l / 2 - 0.3], [w / 2 + 0.3, l / 2 + 0.3], [-w / 2 - 0.3, l / 2 + 0.3]]; posts.forEach(([a, b], i) => {
      o.pole(T.wood, DARKWOOD, a, -0.2, b, 0.14, 5.1); const [c, d] = posts[(i + 1) % 4], n = round(hypot(c - a, d - b) / 0.8); for (let k = 1; k < n; k++) { const f = k / n; o.add('ball', T.glow, k % 2 ? 0xffe2a0 : 0xffd070, mix(a, c, f), 4.7 - 3.2 * f * (1 - f), mix(b, d, f), 0.12, 0.14, 0.12); }
    });
    for (const a of [-5, 5]) { o.block(T.wood, WOOD, a, 0.4, l / 2 + 1, 2.2, 0.06, 0.4); for (const e of [-0.9, 0.9]) o.add('box', T.wood, DARKWOOD, a + e, 0, l / 2 + 1, 0.08, 0.4, 0.36); }
    fir(s, 381.5, -793, 2);
  }, 2);
  tag(at(null, RINK.x, World.floor(400, -796), RINK.z, 0), 6.6, 0.62, RINK.l / 2 + 0.085, 3.4, 0.4, 'ICE RINK', '#f0f3f5', '#1f5fa8');
  // The practice slope with its moving carpet, cones and a fence of coloured nets
  const kids = every(KIDS.map(q => [q[0], q[2]])), KL = kids.length - 1;
  {
    const c = on(kids, KL / 2, 0); yard(c.x, c.z, 31, 260, (o, s) => {
      const pts = steps(1, KL - 1, 2).map(k => { const q = on(kids, k, 0); return [q.x, q.z]; }); N.ribbon(s, pts, 21, T.snow, PACKED, 0.05); N.ribbon(s, pts, 0.7, T.fabric, 0x2a2e33, 0.12, -8.6); for (const u of [-9.1, -8.1]) N.ribbon(s, pts, 0.16, T.paint, 0x2b6cb0, 0.16, u);
      for (let i = 0; i < 12; i++) { const q = on(kids, 6 + i * 3.4, (i % 2 ? 1 : -1) * 2.2 + 1.5); s.add('cone', T.paint, i % 2 ? 0x2b6cb0 : 0xe2c044, q.x, World.floor(q.x, q.z), q.z, 0.34, 0.6, 0.34); }
      for (const [k, u, c] of [[3, 7, 0x7b3fa0], [14, 9.4, 0x2f8f6a], [KL - 5, 8, 0x2b6cb0]]) { const q = on(kids, k, u); snowman(at(s, q.x, World.floor(q.x, q.z), q.z, q.head), 0, 0, 0, c); }
      for (let k = 2; k < KL - 2; k += 2.5) { const q = on(kids, k, 11.4), g = ground(s, q.x, q.z, q.head); g.pole(T.paint, [0x2b6cb0, 0xe2c044, 0x2f8f6a][round(k / 2.5) % 3], 0, -0.3, 0, 0.07, 1.5); }
    });
  }
  { const q = on(kids, KL - 2, -11), o = ground(null, q.x, q.z, 0); yard(q.x, q.z, 3, 200, k => { for (const a of [-1.2, 1.2]) k.pole(T.wood, DARKWOOD, a, -0.3, 0, 0.1, 2.5); k.block(T.wood, WOOD, 0, 1.4, 0, 2.7, 0.7, 0.07); }); tag(o, 0, 1.75, 0.05, 2.5, 0.52, 'KIDS CLUB', '#7b3fa0'); }

  // ---- People in the street, and the ways they walk ----
  const down = (x, z, does, look) => people.push([x, World.floor(x, z), z, does, look]), loop = (...c) => every([...c, c[0]].map(q => [...q])).slice(0, -1).map(([x, z]) => [x, World.floor(x, z), z]);
  down(331, -786.6, 'talk', PI / 2); down(332.3, -786.6, 'phone', -PI / 2); down(396, -787.6, 'look', PI); down(405, -787.6, 'wave', PI); down(362.3, -817.8, 'look', PI); down(375.2, -775.6, 'talk', 0.6); down(376, -774.6, 'stand', 0.6 + PI);
  down(404.6, -1311.5, 'look', 0.9); down(405.9, -1311, 'phone', 1.1); down(391.5, -1314, 'wave', -0.7); down(534.5, -1088.6, 'look', 2.6);
  // Cleared paths: along the street, round the ice rink, from the hotel over the steps to the lifts and back, and round the restaurant
  const walk = [loop([346, -778.9], [430, -778.9], [430, -783.4], [346, -783.4]), loop([385.6, -787.3], [385.6, -804.2], [414.4, -804.2], [414.4, -787.3]),
    loop([399.6, -774], [399.6, -776.8], [380.4, -776.8], [379.2, -786], [372.7, -805], [372.7, -819.3], [366.4, -819.3], [366.4, -818.3], [371.3, -818.3], [371.3, -805], [377.8, -786], [379, -775.6], [398.4, -775.6], [398.4, -774]), loop([508.6, -1086.5], [539.4, -1086.5], [539.4, -1061.4], [508.6, -1061.4])];
  const trail = every([...TRAIL, TRAIL[0]]).slice(0, -1); // round the corners
  for (let turn = 0; turn < 12; turn++) trail.forEach((q, i) => { const a = trail.at(i - 1), b = trail[(i + 1) % trail.length]; q[0] += (a[0] + b[0] - 2 * q[0]) / 4; q[1] += (a[1] + b[1] - 2 * q[1]) / 4; });
  chunk(242, World.floor(242, -846), -846, 48, 260, () => { const s = sheet(), pts = [...trail.filter((_, i) => i % 2 < 1), trail[0]]; N.ribbon(s, pts, 2, T.snow, PACKED, 0.04); for (const u of [-0.4, 0.4]) N.ribbon(s, pts, 0.3, T.snow, 0xb9c4d0, 0.055, u); return s; });
  { const o = ground(null, 267, -806.5, 0.5); yard(267, -806.5, 2, 200, k => { k = k.at(0, 0, 0, 0.5); k.pole(T.wood, DARKWOOD, 0, -0.3, 0, 0.1, 2.3); k.block(T.wood, WOOD, 0, 1.45, 0.08, 1.7, 0.42, 0.05); }); tag(o, 0, 1.66, 0.112, 1.6, 0.34, 'WINTER TRAIL', '#5f3d25', '#f6e3b4'); }
  const MAN = [427, -774], FIGHT = [362, -752.5]; // children at a snowman and in a snowball fight
  for (const h of HUTS) crates.push(h.spot(0.35, 0.1, 0.9));
  cameras.push([318, 15.67, -769, PI, 1], [338, 15.67, -769, PI, 1], [358, 15.67, -769, PI, 1], // on the outer walls of the chalets,
    [409.05, 17.19, -772, PI, 1], [412, 18.19, -770, PI / 2, 1], [411.75, 17.24, -758, 0, 1], // the hotel,
    [521.6, 98.94, -1070, 0, 1], [532.25, 95.94, -1070, 0, 1], [419.55, 208.44, -1325, PI, 1], [418, 209.04, -1319, 0, 1]); // the Almhütte and the bar

  // ---- The ways of the skiers: from the lift, down a piste, to the queue of the lift ----
  const RUNS = [
    [chair, 0, [[398, -1300], [410, -1306]], [[462, -823], [436, -823], [400, -828]]], [chair, 1, [[397.5, -1303], [391, -1307]], [[360, -824], [372, -821.5], [386, -823], [394, -829]]], [chair, 2, [[397.2, -1299], [402, -1301.5], [408, -1299]], [[402, -831]]],
    [drag, 3, [[492, -1060], [502, -1063]], [[464, -832]]], [drag, 4, [[494, -1060], [530, -1057]], [[474, -831]]],
  ].map(([l, i, before, after]) => {
    const p = PISTES[i], start = every([l.spot(l.long - 5, l.g), ...before, p.line[0]]), a = start.length; let line = [...start, ...p.line.slice(1, -1), ...every([p.line.at(-1), ...after])];
    for (let turn = 0; turn < 3; turn++) line = line.map((q, k) => k < 3 || k > line.length - 4 ? q : [0, 1].map(e => [-3, -2, -1, 0, 1, 2, 3].reduce((sum, d) => sum + line[k + d][e], 0) / 7));
    return { lift: l, piste: p, line, a, b: a + p.line.length - 2 };
  });
  chair.head = [377.5, -831]; drag.head = [451, -832.5]; // the first in the queue; the others stand behind them to the east, two abreast
  World.ski = { PISTES, RUNS, chair, drag, RINK, on, bump, tags, trail, MAN, FIGHT, kids };

  function live(view) {
    const { THREE, scene } = view, r = rng(4711), rnd = (a, b) => a + r() * (b - a), of = list => list[floor(r() * list.length)], WHITE = 0xffffff, DARK = 0x17191c;

    // ---- The signs: one picture, one mesh ----
    {
      const canvas = document.createElement('canvas'), g = canvas.getContext('2d'), cells = new Map(), position = [], uv = [], index = [], S = 1024; canvas.width = canvas.height = S; let cx = 0, cy = 0; const high = 72;
      for (const t of tags) {
        const key = t.text + t.ground + t.ink, wide = min(S, round(high * t.w / t.h));
        if (!cells.has(key)) {
          if (cx + wide > S) { cx = 0; cy += high; } g.fillStyle = t.ground; g.fillRect(cx, cy, wide, high); g.fillStyle = t.ink; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `bold ${high * 0.74}px Arial, sans-serif`; g.fillText(t.text, cx + wide / 2, cy + high * 0.54, wide * 0.94); cells.set(key, [cx + 1, cy + 1, wide - 2, high - 2]); cx += wide;
        }
        const [a, b, w, h] = cells.get(key), c = cos(t.yaw), n = sin(t.yaw), i = position.length / 3;
        for (const [e, f] of [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]]) { position.push(t.x + e * t.w * c, t.y + f * t.h, t.z - e * t.w * n); uv.push((a + (e + 0.5) * w) / S, 1 - (b + (0.5 - f) * h) / S); }
        index.push(i, i + 1, i + 2, i, i + 2, i + 3);
      }
      const shape = new THREE.BufferGeometry(), map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
      shape.setAttribute('position', new THREE.Float32BufferAttribute(position, 3)); shape.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); shape.setIndex(index); shape.computeVertexNormals();
      scene.add(new THREE.Mesh(shape, new THREE.MeshStandardMaterial({ map, roughness: 0.75 })));
    }

    // ---- What moves, as rows (y is the centre, the front is +z) ----
    const rod = (tex, colour, a, b, thick, shape = 'soft') => { const d = [0, 1, 2].map(k => b[k] - a[k]), l = hypot(...d); return [shape, tex, colour, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, thick, l + (shape === 'soft' ? thick * 0.5 : 0), thick, Math.acos(d[1] / l), atan2(d[0], d[2]), 0]; };
    const both = make => [-1, 1].flatMap(make), HIP = [0, 0.84, -0.1];
    const feet = (e, y, z) => ['soft', T.plain, 0x2b3036, e * 0.16, y, z, 0.13, 0.26, 0.31], ski = (e, y, z) => [['box', T.plain, 0xe9ebee, e * 0.16, y, z, 0.09, 0.025, 1.5], ['box', T.plain, 0x1f5fa8, e * 0.16, y + 0.015, z, 0.05, 0.012, 1.1], ['box', T.plain, 0xe9ebee, e * 0.16, y + 0.045, z + 0.81, 0.085, 0.022, 0.2, -0.45]];
    const plank = (y, z) => [['soft', T.plain, 0x2f8f8a, 0, y, z, 1.2, 0.035, 0.27], ...both(e => [['soft', T.plain, 0x2f8f8a, e * 0.68, y + 0.035, z, 0.32, 0.03, 0.26, 0, 0, e * 0.28]]), ['box', T.plain, 0xf0e6c8, 0, y + 0.02, z, 0.7, 0.012, 0.16]];
    const ROWS = {
      jacket: [rod(T.fabric, WHITE, [0, 0.86, -0.1], [0, 1.34, 0.12], 0.33), rod(T.fabric, WHITE, [-0.13, 1.32, 0.1], [0.13, 1.32, 0.1], 0.21), ...both(e => [rod(T.fabric, WHITE, [e * 0.2, 1.32, 0.1], [e * 0.36, 1.06, 0.12], 0.12), rod(T.fabric, WHITE, [e * 0.36, 1.06, 0.12], [e * 0.3, 1.02, 0.4], 0.1), ['ball', T.fabric, DARK, e * 0.29, 1.02, 0.46, 0.12, 0.12, 0.13]])],
      head: [['ball', T.paint, WHITE, 0, 1.58, 0.17, 0.27, 0.26, 0.3], ['soft', T.fabric, DARK, 0, 1.46, 0.2, 0.18, 0.18, 0.2], ['soft', T.metal, 0x1b2630, 0, 1.56, 0.29, 0.21, 0.1, 0.08]],
      pants: both(e => [rod(T.fabric, WHITE, [e * 0.16, 0.24, -0.02], [e * 0.17, 0.52, 0.16], 0.16), rod(T.fabric, WHITE, [e * 0.17, 0.52, 0.16], [e * 0.1, 0.86, -0.1], 0.18)]),
      pantsSit: both(e => [rod(T.fabric, WHITE, [e * 0.1, 0.1, -0.12], [e * 0.13, 0.12, 0.34], 0.18), rod(T.fabric, WHITE, [e * 0.13, 0.12, 0.34], [e * 0.13, -0.24, 0.42], 0.15)]),
      skis: both(e => [feet(e, 0.17, 0), ...ski(e, 0.02, 0.05), rod(T.metal, 0x59636a, [e * 0.3, 1.06, 0.46], [e * 0.44, 0.34, -0.5], 0.022, 'cyl')]), skisSit: both(e => [feet(e, -0.36, 0.46), ...ski(e, -0.51, 0.5)]),
      board: [...both(e => [feet(e, 0.17, 0)]), ...plank(0.03, 0)], boardSit: [...both(e => [feet(e, -0.36, 0.46)]), ...plank(-0.5, 0.48)], skates: both(e => [feet(e, 0.19, 0), ['box', T.metal, 0xd6dde2, e * 0.16, 0.03, 0, 0.012, 0.06, 0.33]]),
    };
    const CHAIR_ROWS = [rod(T.metal, 0x79838a, [0, 0.05, 0], [0, -0.5, -0.1], 0.1, 'box'), rod(T.metal, 0x79838a, [0, -0.45, -0.1], [0, -2.35, -0.46], 0.09, 'box'), ['box', T.metal, 0x59636a, 0, 0.02, 0, 0.14, 0.16, 0.5], ['box', T.metal, 0x79838a, 0, -2.38, -0.46, 2.16, 0.08, 0.08], ...both(e => [['box', T.metal, 0x79838a, e * 1.06, -3.1, -0.42, 0.06, 1.5, 0.06], ['box', T.metal, 0x79838a, e * 1.06, -3.5, -0.1, 0.05, 0.05, 0.6]]), ['box', T.metal, 0x59636a, 0, -3.9, -0.08, 2.14, 0.05, 0.44], ...[-0.75, -0.25, 0.25, 0.75].flatMap(a => [['soft', T.fabric, 0x23415f, a, -3.83, -0.06, 0.48, 0.1, 0.5], ['soft', T.fabric, 0x23415f, a, -3.42, -0.36, 0.46, 0.62, 0.09, -0.12]])];
    const BAR_ROWS = [...both(e => [['box', T.metal, 0xb9c1c6, e * 1, -0.02, 0.4, 0.04, 0.04, 0.86], ['box', T.metal, 0xb9c1c6, e * 0.5, -0.62, 0.86, 0.035, 1.2, 0.035], ['box', T.metal, 0x59636a, e * 0.5, -1.2, 0.86, 0.8, 0.04, 0.05]]), ['cyl', T.fabric, 0x23272b, 0, -0.02, 0.83, 0.06, 2.04, 0.06, 0, 0, PI / 2]];
    const WHEEL = [['cyl', T.metal, 0x59636a, 0, 0, 0, 0.16, 0.3, 0.16], ...Array.from({ length: 20 }, (_, i) => ['box', T.metal, i % 2 ? 0xe2c044 : 0x59636a, 0.48 * sin(i * PI / 10), 0, 0.48 * cos(i * PI / 10), 0.156, 0.16, 0.04, 0, i * PI / 10]), ...[0, 1, 2].map(i => ['box', T.metal, 0x79838a, 0, 0, 0, 0.05, 0.1, 0.94, 0, i * PI / 3])];

    // ---- Many of the same: only those near the drone are written, from the start of the list ----
    const LIFTED = 74, TOWED = 34, KIDSN = 8, SKATERS = 8, N0 = LIFTED + TOWED + KIDSN + SKATERS, all = [], heap = (rows, count, coloured) => {
      const mesh = view.crowd(rows, count); if (coloured) mesh.setColorAt(0, new THREE.Color()); mesh.used = 0; mesh.dyes = coloured; all.push(mesh); return mesh;
    };
    // People on foot that the crowd does not have: children who play in the snow, snowshoes, a sledge. The leg hangs from the hip, the arm from the shoulder
    const FEET = 13, FOOT = {
      trunk: [['soft', T.fabric, WHITE, 0, 0.3, 0, 0.42, 0.68, 0.28], ['soft', T.fabric, WHITE, 0, 0.02, 0, 0.38, 0.26, 0.29]], leg: [rod(T.fabric, WHITE, [0, 0, 0], [0, -0.7, 0], 0.17), ['soft', T.plain, DARK, 0, -0.76, 0.05, 0.14, 0.17, 0.3]], arm: [rod(T.fabric, WHITE, [0, 0, 0], [0, -0.48, 0.05], 0.13), ['ball', T.fabric, DARK, 0, -0.56, 0.06, 0.12, 0.14, 0.13]],
      face: [['ball', T.paint, 0xd9a884, 0, 0.16, 0.02, 0.22, 0.27, 0.24], ['ball', T.fabric, 0x2b6cb0, 0, 0.24, -0.01, 0.27, 0.2, 0.28], ['ball', T.fabric, 0xf0e6c8, 0, 0.36, -0.01, 0.1, 0.1, 0.1], ['cyl', T.fabric, 0xe2c044, 0, 0.03, 0.01, 0.25, 0.1, 0.25], ...both(e => [['ball', T.plain, DARK, e * 0.05, 0.17, 0.135, 0.03, 0.03, 0.02]])],
      shoe: [['soft', T.wood, 0xc98a4a, 0, 0, 0.05, 0.24, 0.03, 0.66], ['box', T.plain, 0x23272b, 0, 0.02, 0.05, 0.16, 0.02, 0.4]], ball: [['ball', T.snow, SNOW, 0, 0, 0, 1, 1, 1]],
      sled: [...both(e => [['box', T.wood, 0x8a6a48, e * 0.2, 0.045, 0, 0.035, 0.05, 1.1], ['box', T.wood, 0x8a6a48, e * 0.2, 0.16, 0.3, 0.035, 0.2, 0.05], ['box', T.wood, 0x8a6a48, e * 0.2, 0.16, -0.3, 0.035, 0.2, 0.05], rod(T.fabric, 0x23272b, [e * 0.18, 0.12, 0.55], [0, 0.78, 1.75], 0.02, 'cyl')]), ['box', T.wood, PALE, 0, 0.275, 0, 0.44, 0.03, 1]],
    };
    const foot = Object.fromEntries(Object.entries(FOOT).map(([k, rows]) => [k, heap(rows, k === 'leg' || k === 'arm' ? 2 * FEET : FEET, k === 'trunk' || k === 'leg' || k === 'arm')]));
    const plain = rows => rows.map(([shape, ...rest]) => [{ soft: 'box', ball: 'lump', cyl: 'post' }[shape] ?? shape, ...rest]); // a sixth of the triangles
    const [close, afar] = [rows => rows, plain].map(as => Object.fromEntries(Object.entries(ROWS).map(([k, rows]) => [k, heap(as(rows), k === 'skates' ? SKATERS : N0, 'jacket head pants pantsSit'.split(' ').includes(k))])));
    const chairs = heap(CHAIR_ROWS, chair.count), bars = heap(BAR_ROWS, chair.count), cords = heap([['cyl', T.fabric, 0x23272b, 0, -0.5, 0, 0.025, 1, 0.025]], drag.count), tees = heap([['cyl', T.wood, 0x8a6a48, 0, 0, 0, 0.05, 1.1, 0.05, 0, 0, PI / 2], ['cyl', T.metal, STEEL, 0, 0.18, 0, 0.035, 0.36, 0.035]], drag.count), wheels = heap(WHEEL, 4), groomer = view.model(GROOMER);
    groomer.castShadow = groomer.receiveShadow = true; groomer.rotation.order = 'YXZ'; scene.add(groomer);
    const m = new THREE.Matrix4(), e = new THREE.Euler(0, 0, 0, 'YXZ'), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), v = new THREE.Vector3(), shift = new THREE.Vector3(), size = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), hue = new THREE.Color();
    const push = (mesh, dye) => { const i = mesh.used++; m.toArray(mesh.instanceMatrix.array, i * 16); if (dye) mesh.instanceColor.array.set(dye, i * 3); };
    const put = (mesh, x, y, z, yaw, rx = 0, rz = 0, sy = 1, s = 1) => { m.compose(v.set(x, y, z), q.setFromEuler(e.set(rx, yaw, rz)), size.set(s, sy, s)); push(mesh); };
    // One person: feet at (x, y, z). turn = around their own axis, flip = head over heels, sits = on a chair (y is the seat)
    const who = {};
    function person(p, x, y, z, yaw, { rx = 0, rz = 0, turn = 0, flip = 0, sits = false } = who) {
      const eye = view.camera.matrixWorld.elements, ex = x - eye[12], ey = y - eye[13], ez = z - eye[14], away = hypot(ex, ey, ez), parts = away < 40 ? close : afar;
      if (-ex * eye[8] - ey * eye[9] - ez * eye[10] < away * 0.25 - 5) return; // not in the picture
      q.setFromEuler(e.set(rx, yaw, rz)); if (p.board && !sits) turn += PI / 2; if (turn) q.multiply(q2.setFromAxisAngle(UP, turn)); v.set(x, y, z);
      if (flip) { shift.set(0, 0.9, 0).applyQuaternion(q); v.add(shift); q.multiply(q2.setFromAxisAngle(p.board ? shift.set(0, 0, 1) : shift.set(1, 0, 0), flip)); shift.set(0, -0.9, 0).applyQuaternion(q); v.add(shift); }
      size.setScalar(p.size ?? 1); if (p.duck) size.y *= 1 - 0.3 * p.duck; m.compose(v, q, size); // small behind the bar or over the skis when the drone comes
      if (sits) {
        push(parts.pantsSit, p.pants); push(p.board ? parts.boardSit : parts.skisSit); shift.set(0, -0.74, 0.02).applyQuaternion(q); v.add(shift); m.compose(v, q, size); push(parts.jacket, p.jacket); push(parts.head, p.helmet); return;
      }
      push(parts.pants, p.pants); push(parts.jacket, p.jacket); push(p.skates ? parts.skates : p.board ? parts.board : parts.skis);
      if (p.board) { q.multiply(q2.setFromAxisAngle(UP, -1.2)); shift.set(0.16, 0, 0.12).applyQuaternion(q); v.add(shift); m.compose(v, q, size); } push(parts.head, p.helmet);
    }
    const dye = colour => hue.set(colour).toArray(), dress = more => ({ jacket: dye(of(JACKETS)), pants: dye(of([0x23272b, 0x2b3a55, 0x4a4f55, 0xe8e8ea, 0x5a4a3a, 0x23415f])), helmet: dye(of([0xf0f2f4, 0x23272b, 0x2b6cb0, 0xe2c044, 0x2f8f6a])), board: r() < 0.35, ...more });

    // ---- The skiers: down a piste, into the queue, up with the lift ----
    const lifts = [chair, drag].map((l, i) => ({ l, big: !i, queue: [], runs: RUNS.filter(x => x.lift === l), step: l.loop.T / l.count, seats: Array.from({ length: l.count }, () => []), clock: 0 })), riders = [], place = [0, 0, 0], next = [0, 0, 0], spot = {};
    function choose(p) { // the next run and how it is skied
      const k = r() + (p.skill - 1) * 0.35, run = p.up.runs[!p.skill ? 0 : p.up.big ? (k < 0.4 ? 0 : k < 0.8 ? 1 : 2) : (k < 0.3 ? 0 : 1)], tight = run.piste.name === 2, w = run.piste.w / 2 - 3; // beginners stay on the easiest piste
      p.run = run; p.s = 0; p.from = 0; p.dodge = p.slide = p.u = 0; p.wave = 2 * PI / [rnd(40, 54), rnd(28, 44), rnd(24, 34)][p.skill]; p.ph = r() * 6.3; p.A = run.piste.name === 3 ? rnd(1.6, 3) : tight ? rnd(2.5, 3.8) : [rnd(5, 7), rnd(3, 5.5), rnd(2, 3.6)][p.skill]; p.lane = tight ? rnd(-3, 3) : rnd(-1, 1) * (w - p.A); p.v = [rnd(4, 6), rnd(7, 10), rnd(11, 15)][p.skill]; p.stop = 0; p.trick = run.piste.park ? 1 + floor(r() * 3) : 0; if (p.trick) p.spin = of([2 * PI, -2 * PI, 4 * PI, 0]); p.at = 0; p.state = 'run';
      p.pause = r() < 0.5 ? run.a + r() * (run.b - run.a) : -1; p.falls = r() < 0.4 && !p.trick; if (p.trick) p.pause = -1;
    }
    for (let i = 0; i < LIFTED + TOWED; i++) {
      const up = lifts[i < LIFTED ? 0 : 1], p = dress({ up, skill: i % 10 < 3 ? 0 : i % 10 < 8 ? 1 : 2, duck: 0, ox: 0, oy: 0, oz: 0 }); // 3 in 10 are beginners with wide slow turns, 2 in 10 fast carvers
       riders.push(p); choose(p); const k = r();
      if (k < 0.42) { const free = up.seats.findIndex((list, c) => { const t = c * up.step; return t > up.l.tOn + 3 && t < up.l.tOff - 2 && list.length < (up.big ? 4 : 2) && r() < 0.35; }); if (free >= 0) { p.state = 'lift'; p.car = free; p.seat = up.seats[free].length; up.seats[free].push(p); continue; } }
      if (k > 0.92 && up.queue.length < 8) { p.state = 'queue'; p.x = up.l.head[0] + up.queue.length * 0.75; p.z = up.l.head[1]; p.y = World.floor(p.x, p.z) + 0.03; up.queue.push(p); } else p.s = r() * (p.run.line.length - 20);
    }
    const shore = (p, s) => smooth(-6, 22, s - p.run.a) * smooth(p.run.b - p.run.a + 4, p.run.b - p.run.a - 26, s - p.run.a), across = (p, s) => (p.lane + p.A * sin(p.wave * s + p.ph)) * shore(p, s) + (s < p.run.a + 30 ? p.from * (1 - shore(p, s)) : 0); // metres to the right of the middle
    // Where a skier is on the run: spot gets x, y, z, yaw and the pose
    function ride(p, exact) {
      const { run, s } = p, d = s - run.a, on1 = shore(p, s); let u = p.lane * on1 + (d < 30 ? p.from * (1 - on1) : 0) + p.dodge, slope = 0, bend = 0, h = 0, flip = 0, turn = 0, rz = 0, air = false, pipeline = 0;
      const a = p.wave * s + p.ph; let A = p.A * on1; if (p.trick) A *= smooth(118, 150, d);
      if (p.trick === 1 || p.trick === 3) { const t = smooth(0, 26, d) * smooth(175, 135, d); u = mix(u, LANE, t); for (const k of KICKS) { const x = d - k - 7; if (x > 0 && x < 18.4) { const f = x / 18.4; h = max(h, 2.2 + 0.66 * x - 0.04 * x * x); air = true; if (p.trick === 1) turn = p.spin * smooth(0.05, 0.92, f); else flip = -2 * PI * smooth(0.08, 0.9, f); } } h = max(h, kick(d, u)); }
      if (p.trick === 2) {
        const t = smooth(4, 34, d) * smooth(150, 112, d), big = 9.6 * smooth(36, 54, d) * smooth(106, 90, d), c = big * sin((d - 36) * PI / 17), n = abs(c), side = sign(c), arc = PIPE.r * PI / 2; let w = n, fi = 0;
        if (n > PIPE.flat) { fi = min(PI / 2, (n - PIPE.flat) / PIPE.r); w = PIPE.flat + PIPE.r * sin(fi); h = PIPE.r * (1 - cos(fi)); if (n > PIPE.flat + arc) { h += n - PIPE.flat - arc; w -= 0.12; air = true; } }
        u = mix(u, PIPE.u, t) + side * w; rz = -side * fi * 0.96; pipeline = -atan(big * PI / 17 * cos((d - 36) * PI / 17)) * 0.9;
      }
      u += A * sin(a); slope = A * p.wave * cos(a) + p.slide / max(3, p.now ?? 3); bend = -A * p.wave * p.wave * sin(a);
      on(run.line, s, u, spot); const { x, z } = spot, yaw = spot.head - atan(slope); if (run.piste.name === 3 && d > MOGUL.from && d < MOGUL.to) h = bump(d, u) * 0.85;
      p.u = u; p.head = spot.head; spot.x = x; spot.z = z; spot.yaw = yaw; spot.bend = bend; spot.air = air; if (!exact) return;
      const fx = sin(yaw), fz = cos(yaw), y = World.floor(x, z), low = World.floor(x + fx * 0.7, z + fz * 0.7), back = World.floor(x - fx * 0.7, z - fz * 0.7);
      spot.y = y + h + 0.03 + 0.06 * on1; who.rx = clamp(atan((back - low) / 1.4) * (air ? 0.5 : 0.92), -0.6, 0.6); who.rz = rz || clamp(atan(p.now * p.now * bend / 9.8), -0.62, 0.62); who.turn = turn + pipeline; who.flip = flip; who.sits = false;
    }
    function travel(p, dt) {
      const { run, s } = p, len = run.line.length - 1, d = s - run.a, n = run.b - run.a; let go = mix(3, p.v, smooth(-10, 25, d) * smooth(n + 4, n - 36, d)); if (p.trick && d > 20 && d < 115) go = p.trick === 2 ? 6.5 : 9.5; go = min(go, 0.8 + (len - s) * 0.5);
      // Nobody skis into somebody else or into the drone: around them, and slower while there is no room
      let want = 0; const speed = p.now ?? 3, ahead = 5 + speed * 1.5;
      if (p.seen) for (const o of riders) {
        if (o === p || o.run !== run || o.state !== 'run') continue; const ds = o.s - s; if (ds < 0 || ds > ahead || ds === 0 && o.u < p.u) continue;
        const du = p.trick || d < 12 ? p.u - o.u : across(p, o.s) + p.dodge - o.u; if (abs(du) < 2.4 && !p.trick) want = p.dodge + (du < 0 ? -1 : 1) * (2.4 - abs(du));
        if (ds < 2 + speed * 0.7 && abs(p.u - o.u) < 1.5) go = min(go, max(0, (o.now ?? 3) * 0.9 + (ds - 2.2) * 0.8));
      }
      if (p.fright > 0) want = p.dodge + p.fright * p.flee; const room = run.piste.w / 2 - 1.5, side = clamp(want, -room - (p.u - p.dodge), room - (p.u - p.dodge)) * shore(p, s), was = p.dodge; p.dodge += clamp(side - was, -3.2 * dt, 3.2 * dt); p.slide = dt ? mix(p.slide, (p.dodge - was) / dt, min(1, dt * 5)) : 0;
      if (p.pause > 0 && s > p.pause) { p.stop = p.falls ? 7 : rnd(4, 9); p.pause = -1; p.down = p.falls; p.t0 = p.stop; } if (p.stop > 0) { p.stop -= dt; go = 0; }
      p.now = p.now === undefined ? go : p.now + clamp(go - p.now, (p.down ? -14 : -8) * dt, 3 * dt); p.s = min(len, s + max(0, p.now) * dt);
      if (len - p.s < 1.2) { ride(p, false); p.state = 'queue'; p.x = spot.x; p.z = spot.z; p.yaw = spot.yaw; p.up.queue.push(p); }
    }
    const jump = (p, x, y, z) => { p.ox = p.px - x; p.oy = p.py - y; p.oz = p.pz - z; p.at = 1; }; // slides over to a new place instead of jumping there
    function carry(up, dt) {
      const { l, seats, queue } = up, T1 = l.loop.T, before = up.clock; up.clock = (before + dt) % T1;
      for (let c = 0; c < l.count; c++) {
        const t = (up.clock + c * up.step) % T1, was = (before + c * up.step) % T1;
        if (was < l.tOn && t >= l.tOn && queue.length > 1) { const n = min(queue.length > 10 ? 4 : queue.length > 5 ? 3 : 2, l.seats, queue.length); for (const p of queue.splice(0, n)) { p.state = 'lift'; p.car = c; p.seat = seats[c].length; seats[c].push(p); p.fresh = 1; } }
        if (was < l.tOff && t >= l.tOff) { for (const p of seats[c]) { choose(p); p.now = 2; p.s = (p.seat % 2) * 1.2; p.from = (p.seat - (l.seats - 1) / 2) * 0.9; p.fresh = 1; } seats[c] = []; }
      }
      queue.forEach((p, i) => { const tx = l.head[0] + floor(i / 2) * 1.5, tz = l.head[1] + (i % 2 ? 0.55 : -0.55), dx = tx - p.x, dz = tz - p.z, d = hypot(dx, dz), go = queue.some((o, k) => k < i && (o.x - p.x) * dx + (o.z - p.z) * dz > 0 && hypot(o.x - p.x, o.z - p.z) < 1) ? 0 : min(d, (d > 4 ? 2.6 : 1) * dt); if (d > 0.01) { p.x += dx / d * go; p.z += dz / d * go; } const want = d > 1.5 ? atan2(dx, dz) : -PI / 2, turn = atan2(sin(want - p.yaw), cos(want - p.yaw)); p.yaw = (p.yaw ?? -PI / 2) + (turn || 0) * min(1, dt * 3); });
    }
    riders.forEach(p => { p.yaw = -PI / 2; });

    // ---- Snow in the air: behind the skis, from the snow guns, and falling around the camera ----
    const PUFFS = 900, puffs = { at: new Float32Array(PUFFS * 3), look: new Float32Array(PUFFS * 2), v: new Float32Array(PUFFS * 3), age: new Float32Array(PUFFS).fill(9), life: new Float32Array(PUFFS).fill(1), big: new Float32Array(PUFFS), i: 0 }, pixels = { value: 900 };
    const cloud = (n, attributes, uniforms, vertexShader, softness) => {
      const g = new THREE.BufferGeometry(); for (const [k, a, w] of attributes) g.setAttribute(k, new THREE.BufferAttribute(a, w)); g.setDrawRange(0, n);
      const mesh = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms, transparent: true, depthWrite: false, vertexShader, fragmentShader: `varying float vShow; void main() { float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vec3(.86, .9, .95), vShow * (1. - smoothstep(${softness}, 1., d)));\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` }));
      mesh.frustumCulled = false; mesh.renderOrder = 3; scene.add(mesh); return mesh;
    };
    const dust = cloud(PUFFS, [['position', puffs.at, 3], ['look', puffs.look, 2]], { pixels }, 'attribute vec2 look; uniform float pixels; varying float vShow; void main() { vec4 v = viewMatrix * vec4(position, 1.); vShow = look.y * smoothstep(.4, 2., -v.z); gl_Position = look.y > 0. ? projectionMatrix * v : vec4(2., 2., 2., 1.); gl_PointSize = min(pixels * look.x / max(-v.z, .3), 300.); }', '.05');
    const puff = (x, y, z, vx, vy, vz, life, big) => { const i = puffs.i = (puffs.i + 1) % PUFFS; puffs.at.set([x, y, z], i * 3); puffs.v.set([vx, vy, vz], i * 3); puffs.age[i] = 0; puffs.life[i] = life; puffs.big[i] = big; };
    const FLAKES = 2600, BOX = 34, eye = { value: new THREE.Vector3() }, time = { value: 0 }, show = { value: 0 };
    const flakes = cloud(FLAKES, [['position', Float32Array.from({ length: FLAKES * 3 }, () => r() * BOX), 3], ['seed', Float32Array.from({ length: FLAKES }, () => r()), 1]], { pixels, eye, time, show },
      `attribute float seed; uniform float pixels, time, show; uniform vec3 eye; varying float vShow; void main() { vec3 p = position + vec3(time * (.5 + seed * .5) + sin(time * (.6 + seed) + seed * 40.) * .5, -time * (1. + seed * .9), time * .25 + cos(time * (.5 + seed) + seed * 70.) * .5); p = mod(p - eye, ${BOX}.) - ${BOX / 2}.; float far = length(p); vec4 v = viewMatrix * vec4(p + eye, 1.); vShow = show * smoothstep(${BOX / 2}., ${BOX / 2 - 6}., far) * smoothstep(.25, .8, far) * .85; gl_Position = projectionMatrix * v; gl_PointSize = clamp(pixels * (.022 + .022 * seed) / max(-v.z, .2), 1.6, 26.); }`, '.35');

    // ---- The ski school, the skaters and the groomer ----
    const school = (() => { const way = [], add = (k, u, go) => { const p = on(kids, k, u); way.push([p.x, 0, p.z, go]); }; for (let k = KL - 3; k > 3; k -= 1.5) add(k, -8.6, 1); for (let u = -7; u < 1; u += 1.5) add(2.4, u, 1.6); for (let k = 3; k < KL - 4; k += 0.8) add(k, 1.6 + 4.2 * sin(k * 0.42), 2.6); for (let u = 0; u > -8; u -= 1.5) add(KL - 2.6, u, 1.5); return timed(way); })();
    const pupils = Array.from({ length: KIDSN }, (_, i) => dress({ size: i ? 0.68 : 1.02, board: false })), skaters = Array.from({ length: SKATERS }, (_, i) => dress({ skates: true, board: false, size: i % 3 === 2 ? 0.75 : 1, k: 0.42 + 0.075 * (i % 7), ph: i * 2.4, go: rnd(2.2, 3.8) })), ICE = World.floor(RINK.x, RINK.z) + 0.06;
    const GROOM = { from: 446, to: 236, u: 10.8, v: 2.6, wait: 30, spin: 6 }, trip = (GROOM.from - GROOM.to) / GROOM.v, lap = 2 * (trip + GROOM.spin) + GROOM.wait, second = PISTES[1].line;
    function groom(t) { // up along the side of piste 2, round on the spot, down again, a break
      t %= lap; const up = min(1, t / trip), round1 = smooth(trip, trip + GROOM.spin, t), back = clamp((t - trip - GROOM.spin) / trip, 0, 1), round2 = smooth(2 * trip + GROOM.spin, 2 * (trip + GROOM.spin), t), s = mix(GROOM.from, GROOM.to, up - back), p = on(second, s, GROOM.u, spot), yaw = p.head + PI + PI * round1 + PI * round2, { x, z } = p, fx = sin(yaw), fz = cos(yaw), f = (a, b) => World.floor(x + fx * a + fz * b, z + fz * a - fx * b), front = f(2, 0), rear = f(-2, 0);
      groomer.position.set(x, (front + rear) / 2 + 0.06, z); groomer.rotation.set(-atan((front - rear) / 4), yaw, atan((f(0, 1.3) - f(0, -1.3)) / 2.6)); return (up > 0 && up < 1) || (back > 0 && back < 1) ? 1 : 0;
    }
    const boxes = [], store = [], NEAR = 14, solid = (x, y, z, w, h, l, yaw, p) => { if (hypot(x - p[0], z - p[2]) > NEAR || abs(y - p[1]) > NEAR) return; const b = store[boxes.length] ??= { p: [0, 0, 0], h: [0, 0, 0], yaw: 0 }; b.p[0] = x; b.p[1] = y; b.p[2] = z; b.h[0] = w; b.h[1] = h; b.h[2] = l; b.yaw = yaw; boxes.push(b); };
    const middle = [440, -1050], VIEW = 520; let clock = 0, look = 0, wanted = 0, warm = 4, guns = 0;

    // A drone inside a house has no snow around it
    const indoors = p => World.insides.some(h => abs(p[0] - h.x) < h.w && abs(p[2] - h.z) < h.l && p[1] > h.lo && p[1] < h.hi);
    // People on foot: hips at (x, y + 0.84), legs that swing, two arms with their own angles. low = 0..1 how far they bend down
    const kid = (size = 0.68) => ({ ...dress(), size }), hikers = Array.from({ length: 4 }, () => kid(1)), puller = kid(1), passenger = kid(0.62), fighters = Array.from({ length: 4 }, () => kid(rnd(0.66, 0.8))), builders = Array.from({ length: 3 }, () => kid(rnd(0.62, 0.76)));
    const trek = timed(trail.map(([x, z]) => [x, World.floor(x, z), z, 0.85])), pace = { trek: 0, school: 0, play: 0 }, calm = { trek: 1, school: 1, play: 1 };
    function figure(k, x, y, z, yaw, p, { swing = 0, low = 0, lean = 0, left = swing * 0.8, right = -swing * 0.8, sits = false, shoes = false } = {}) {
      const c = cos(yaw), n = sin(yaw), g = k.size, far = hypot(x - p[0], y + g - p[1], z - p[2]); k.duck = (k.duck ?? 0) + ((far < 5 ? 1 : 0) - (k.duck ?? 0)) * 0.12; low = max(low, k.duck * 0.8); lean += low * 0.7; const hip = sits ? 0.1 : 0.84 - 0.36 * low;
      const piece = (mesh, dye, a, h, b, rx, sy = 1, ry = 0) => { m.compose(v.set(x + (a * c + b * n) * g, y + h * g, z + (b * c - a * n) * g), q.setFromEuler(e.set(rx, yaw + ry, 0)), size.set(g, g * sy, g)); push(mesh, dye); }, up = hip + 0.52 * cos(lean), out = 0.52 * sin(lean);
      piece(foot.trunk, k.jacket, 0, hip, 0, lean); piece(foot.arm, k.jacket, -0.24, up, out, left); piece(foot.arm, k.jacket, 0.24, up, out, right);
      const look = far < 28 ? atan2(p[0] - x, p[2] - z) - yaw : 0; piece(foot.face, null, 0, up + 0.1, out + 0.02, far < 28 ? clamp(-atan2(p[1] - y - 1.4 * g, hypot(p[0] - x, p[2] - z)), -0.9, 0.4) : lean * 0.4, 1, clamp(atan2(sin(look), cos(look)), -1.2, 1.2)); // eyes on the drone
      for (const s of [-1, 1]) { const a = sits ? -1.35 : swing * s; piece(foot.leg, k.pants, s * 0.1, hip, 0, a, sits ? 0.9 : hip / 0.84); if (shoes) piece(foot.shoe, null, s * 0.13, hip - 0.8 * (hip / 0.84) * cos(a), -0.8 * sin(a), 0); }
      solid(x, y + (sits ? 0.5 : 0.8) * g, z, 0.26, (sits ? 0.5 : 0.8) * g, 0.26, yaw, p);
    }
    const ease = (key, x, z, dt, p, far) => { calm[key] += clamp((hypot(x - p[0], z - p[2]) < far ? 0 : 1) - calm[key], -dt * 2, dt); pace[key] += dt * calm[key]; return pace[key]; }; // a group stops while the drone is among them
    const onWay = (way, t, ahead) => { const a = way.at(t, place), b = way.at(t + ahead, next); return atan2(b[0] - a[0], b[2] - a[2]); };
    function onFoot(dt, p, close) {
      if (close(242, -846, 260)) {
        const T = trek.T, a = trek.at(pace.trek, place), b = trek.at(pace.trek + T / 2, next), t = hypot(a[0] - p[0], a[2] - p[2]) < hypot(b[0] - p[0], b[2] - p[2]) ? ease('trek', a[0], a[2], dt, p, 9) : ease('trek', b[0], b[2], dt, p, 9), go = calm.trek;
        hikers.forEach((k, i) => { const yaw = onWay(trek, t - i * 2.3, 0.5); figure(k, place[0], place[1] + 0.07, place[2], yaw, p, { swing: 0.42 * go * sin(t * 4.2 + i), lean: 0.12, shoes: true }); });
        const s = t + T / 2, yaw = onWay(trek, s, 0.5); figure(puller, place[0], place[1] + 0.05, place[2], yaw, p, { swing: 0.45 * go * sin(s * 4.4), lean: 0.22, left: 0.5, right: 0.5 });
        const turn = onWay(trek, s - 2.4, 0.5), rise = atan((next[1] - place[1]) / max(0.2, hypot(next[0] - place[0], next[2] - place[2]))); put(foot.sled, place[0], place[1] + 0.05, place[2], turn, -rise); figure(passenger, place[0] - sin(turn) * 0.2, place[1] + 0.34, place[2] - cos(turn) * 0.2, turn, p, { sits: true, left: -0.9, right: -0.9 });
      }
      if (close(MAN[0], MAN[1], 200)) { // one pats the snowman on either side, the third rolls the next ball
        const t = ease('play', MAN[0], MAN[1], dt, p, 7), y = World.floor(...MAN); builders.slice(0, 2).forEach((k, i) => { const e = i ? 1 : -1; figure(k, MAN[0] + e * 0.86, y, MAN[1], -e * PI / 2, p, { low: 0.25 + 0.25 * sin(t * 0.7 + i * 2), left: -1.5 + 0.3 * sin(t * 7), right: -1.5 - 0.3 * sin(t * 7 + i) }); });
        const a = t * 0.35, x = MAN[0] - 4.6 + 1.5 * cos(a), z = MAN[1] - 1.4 + 1.1 * sin(a), yaw = atan2(-1.5 * sin(a), 1.1 * cos(a)); figure(builders[2], x, y, z, yaw, p, { swing: 0.4 * calm.play * sin(t * 4), low: 0.45, left: -1.2, right: -1.2 }); put(foot.ball, x + sin(yaw) * 0.72, y + 0.27, z + cos(yaw) * 0.72, yaw, t * 1.8, 0, 0.6, 0.6);
      }
      if (close(FIGHT[0], FIGHT[1], 200)) fighters.forEach((k, i) => { // two against two: bend down for snow, throw, and duck when one comes
        const e = i % 2 ? 1 : -1, row = i < 2 ? -1.6 : 1.6, x = FIGHT[0] + e * 3.6, z = FIGHT[1] + row, y = World.floor(x, z), cycle = (clock + i * 1.37) % 5, other = (clock + (i ^ 1) * 1.37) % 5, low = max(smooth(0, 0.6, cycle) * smooth(1.6, 1, cycle), smooth(2.5, 2.8, other) * smooth(3.4, 3, other)), arm = cycle > 1.6 && cycle < 3 ? mix(-2.9, 0.2, smooth(2.1, 2.4, cycle)) : -0.3;
        figure(k, x, y, z, -e * PI / 2, p, { low, right: low > 0.5 ? -0.6 : arm, left: -0.35, swing: 0.12 }); const f = (cycle - 2.25) / 0.85; if (f > 0 && f < 1) put(foot.ball, x - e * (0.4 + 7.4 * f), y + 1.25 + 2.2 * f - 2.6 * f * f, z, 0, 0, 0, 0.11, 0.11);
      });
    }
    function step(dt, p) {
      dt = min(dt, 0.1); clock += dt; boxes.length = 0; const first = warm > 0 && warm--; // the first frames show everything once, so that nothing has to be prepared during the flight
      if ((look -= dt) < 0) { look = 0.25; wanted = N.snow(p[0], p[2]) > 0.3 && !indoors(p) ? 1 : 0; pixels.value = view.renderer.domElement.height * 0.9; }
      show.value += clamp(wanted - show.value, -dt * 1.2, dt * 0.6); flakes.visible = first || show.value > 0.01; time.value = clock % 2000; eye.value.copy(view.camera.position);
      const near = hypot(p[0] - middle[0], p[2] - middle[1]) < 850; for (const mesh of all) { mesh.visible = near || first; mesh.used = 0; } groomer.visible = dust.visible = near || first; if (!near && !first) return;
      const close = (x, z, far) => hypot(x - p[0], z - p[2]) < far, [big, small] = lifts;
      carry(big, dt); carry(small, dt);
      // the chairs, their safety bars and those who sit there
      for (let c = 0; c < chair.count; c++) {
        const t = big.clock + c * big.step, a = chair.loop.at(t, place), b = chair.loop.at(t + 0.25, next), phase = t % chair.loop.T; if (!close(a[0], a[2], VIEW + 150)) continue;
        const yaw = atan2(b[0] - a[0], b[2] - a[2]), full = big.seats[c].length, swing = full ? 0.02 * sin(clock * 1.7 + c) : 0.035 * sin(clock * 1.3 + c), down = full && phase > chair.tOn + 5 && phase < chair.tOff - 6; put(chairs, a[0], a[1], a[2], yaw, swing); bars.lift ??= new Float32Array(chair.count); bars.lift[c] += clamp((down ? 1 : 0) - bars.lift[c], -dt, dt);
        const n = sin(yaw), k = cos(yaw); put(bars, a[0] - n * 0.4, a[1] - 2.95, a[2] - k * 0.4, yaw, mix(-1.5, 0.32, bars.lift[c])); solid(a[0] - n * 0.15, a[1] - (full ? 3.2 : 3.45), a[2] - k * 0.15, 1.1, full ? 0.95 : 0.6, 0.45, yaw, p); solid(a[0] - n * 0.3, a[1] - 1.2, a[2] - k * 0.3, 0.08, 1.2, 0.2, yaw, p);
        for (const s of big.seats[c]) { const o = 0.75 - s.seat * 0.5, x = a[0] + k * o + n * -0.02, z = a[2] - n * o, y = a[1] - 3.78; who.rx = -0.18; who.rz = who.turn = who.flip = 0; who.sits = true; settle(s, x, y, z, yaw, dt); }
      }
      for (let c = 0; c < drag.count; c++) {
        const t = small.clock + c * small.step, a = drag.loop.at(t, place), b = drag.loop.at(t + 0.25, next); if (!close(a[0], a[2], VIEW)) continue;
        const yaw = atan2(b[0] - a[0], b[2] - a[2]), full = small.seats[c].length, floorY = World.floor(a[0], a[2]), long = full ? a[1] - floorY - 0.85 : 1.5; put(cords, a[0], a[1], a[2], yaw, 0, 0, long); put(tees, a[0], a[1] - long - 0.36, a[2], yaw);
        const n = sin(yaw), k = cos(yaw); for (const s of small.seats[c]) { const o = s.seat ? -0.36 : 0.36, x = a[0] + k * o + n * 0.16, z = a[2] - n * o + k * 0.16, y = World.floor(x, z) + 0.05; who.rx = -atan((World.floor(x + n, z + k) - World.floor(x - n, z - k)) / 2); who.rz = who.turn = who.flip = 0; who.sits = false; settle(s, x, y, z, yaw + (s.board ? -PI / 2 * 0.2 : 0), dt); }
      }
      // on the snow
      for (const s of riders) {
        if (s.state === 'run') {
          travel(s, dt); const q1 = s.run.line[floor(s.s)]; s.seen = close(q1[0], q1[1], VIEW); if (!s.seen) { s.at = 0; s.fresh = 0; continue; } ride(s, true);
          { const dx = p[0] - spot.x, dz = p[2] - spot.z, n = sin(s.head), c = cos(s.head), side = dz * n - dx * c, on2 = dx * n + dz * c, scare = abs(p[1] - spot.y - 1) < 5 && on2 > -2 && on2 < 16 && abs(side) < 3.5; s.fright = scare ? 3.5 - abs(side) : 0; if (scare) s.flee = side > 0 ? -1 : 1; } // to the other side
          const { x, y, z, yaw, bend, air } = spot;
          if (s.down && s.stop > -0.8) { const f = smooth(0, 0.5, s.t0 - s.stop) * smooth(-0.8, 0.3, s.stop); who.rz = mix(who.rz, 1.42, f); settle(s, x, y + 0.14 * f, z, yaw + f * 1.2, dt); }
          else settle(s, x, y, z, yaw, dt);
          if (close(x, z, 130)) { const hard = air ? 0 : min(1, abs(bend) * s.now * s.now / 7) * (s.now > 4), side = sign(bend); if (r() < hard * dt * 26 || s.down && s.t0 - s.stop < 0.5 && r() < dt * 40) puff(x - sin(yaw) * 0.5, y + 0.08, z - cos(yaw) * 0.5, sin(yaw) * s.now * 0.35 + cos(yaw) * side * 2.2 + (r() - 0.5), 0.8 + r() * 1.4, cos(yaw) * s.now * 0.35 - sin(yaw) * side * 2.2 + (r() - 0.5), 0.5 + r() * 0.6, 0.5 + r() * 0.5); }
        } else if (s.state === 'queue' && close(s.x, s.z, VIEW)) { who.rx = who.rz = who.turn = who.flip = 0; who.sits = false; settle(s, s.x, World.floor(s.x, s.z) + 0.03, s.z, s.yaw, dt); }
      }
      onFoot(dt, p, close);
      // The ski school: the teacher in front, the children behind in a line
      const front = school.at(pace.school - 6, place), lesson = close(286, -850, 300) ? ease('school', front[0], front[2], dt, p, 10) : 0;
      if (lesson) pupils.forEach((s, i) => {
        const t = lesson - i * 1.9, a = school.at(t, place), b = school.at(t + 0.4, next), yaw = atan2(b[0] - a[0], b[2] - a[2]), y = World.floor(a[0], a[2]); who.rx = -atan((World.floor(b[0], b[2]) - y) / max(0.3, hypot(b[0] - a[0], b[2] - a[2]))); who.rz = who.turn = who.flip = 0; who.sits = false; person(s, a[0], y + 0.1, a[2], yaw);
      });
      if (close(RINK.x, RINK.z, 300)) for (const s of skaters) { // round and round, the inner ones on smaller ovals
        const A = 10.6 * s.k, B = 5.2 * s.k, a = s.ph += s.go / sqrt((A * sin(s.ph)) ** 2 + (B * cos(s.ph)) ** 2) * dt, x = RINK.x + A * cos(a), z = RINK.z - B * sin(a), yaw = atan2(-A * sin(a), -B * cos(a)), stride = sin(clock * 4 + s.k * 90); who.rx = 0.08; who.rz = -0.12 - 0.06 * stride; who.turn = 0.12 * stride; who.flip = 0; who.sits = false; person(s, x, ICE, z, yaw); solid(x, ICE + 0.85, z, 0.3, 0.85, 0.3, yaw, p);
      }
      const works = groom(clock); solid(groomer.position.x, groomer.position.y + 1, groomer.position.z, 2.1, 1, 3.4, groomer.rotation.y, p); solid(groomer.position.x, groomer.position.y + 2.3, groomer.position.z, 1, 0.5, 1.2, groomer.rotation.y, p);
      if (works && close(groomer.position.x, groomer.position.z, 130) && r() < dt * 14) puff(groomer.position.x - sin(groomer.rotation.y) * 4 + rnd(-2, 2), groomer.position.y + 0.3, groomer.position.z - cos(groomer.rotation.y) * 4 + rnd(-1, 1), 0, 0.6, 0, 1.2, 1);
      [chair, drag].forEach((l, i) => { const a = clock * (i ? 2.4 : 1.3) / l.g; for (const [d, h] of [[0, l.low], [l.long, l.up]]) { const [x, z] = l.spot(d, 0); put(wheels, x, h - 0.02, z, a, 0, 0, 1, l.gauge); } });
      // snow from the guns: a long soft plume
      if ((guns += dt) > 0.06) { guns = 0; for (const g of GUNS) if (close(g.x, g.z, 230)) { const c = cos(0.45), a = g.yaw + rnd(-0.12, 0.12); puff(g.x + sin(g.yaw) * 0.8, g.y + 2.3, g.z + cos(g.yaw) * 0.8, sin(a) * c * 8, 3.6 + r(), cos(a) * c * 8, 2 + r(), 1.5 + r()); } }
      const { at: where, look: seen, v: go, age, life, big: wide } = puffs;
      for (let i = 0; i < PUFFS; i++) {
        if (age[i] > life[i]) { seen[i * 2 + 1] = 0; continue; } const f = (age[i] += dt) / life[i], drag1 = 1 - min(1, dt * 1.1); for (let k = 0; k < 3; k++) { where[i * 3 + k] += go[i * 3 + k] * dt; go[i * 3 + k] *= drag1; } go[i * 3 + 1] -= 3 * dt; seen[i * 2] = wide[i] * (0.35 + f * 1.5); seen[i * 2 + 1] = max(0, 0.3 * (1 - f) * min(1, f * 8));
      }
      dust.geometry.attributes.position.needsUpdate = dust.geometry.attributes.look.needsUpdate = true;
      for (const mesh of all) { if (first && !mesh.used) m.makeScale(1e-4, 1e-4, 1e-4).toArray(mesh.instanceMatrix.array); /* one too small to see, else it stands life-size at the start */ mesh.count = first ? max(1, mesh.used) : mesh.used; mesh.visible = mesh.count > 0; mesh.instanceMatrix.clearUpdateRanges(); mesh.instanceMatrix.addUpdateRange(0, mesh.count * 16); mesh.instanceMatrix.needsUpdate = true; if (mesh.dyes) { mesh.instanceColor.clearUpdateRanges(); mesh.instanceColor.addUpdateRange(0, mesh.count * 3); mesh.instanceColor.needsUpdate = true; } }

      function settle(s, x, y, z, yaw, dt) { // draws a rider; after a change of state they glide over from their last place
        if (s.fresh && s.px !== undefined) jump(s, x, y, z); s.fresh = 0; if (s.at > 0) { s.at = max(0, s.at - dt / 0.9); const f = s.at * s.at * (3 - 2 * s.at); x += s.ox * f; y += s.oy * f; z += s.oz * f; }
        s.px = x; s.py = y; s.pz = z; s.duck += clamp((hypot(x - p[0], y + 1 - p[1], z - p[2]) < 7 ? 1 : 0) - s.duck, -dt * 2, dt * 5); person(s, x, y, z, yaw); solid(x, y + 0.75, z, 0.32, who.sits ? 0.5 : 0.75, 0.4, yaw, p);
      }
    }
    return { step, boxes, targets: () => [] };
  }

  World.areas.push({ name: 'ski', crates, cameras, ducks: [], people, walk, walkers: 14, live });

  if (typeof module !== 'undefined') module.exports = World;
})(typeof module !== 'undefined' ? require('./north.js') : World);
