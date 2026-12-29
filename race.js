// The race track in the north: a circuit with pits, grandstands, a paddock and a camp site, and the cars that race on it
(World => {
  const { T, sheet, chunk, rng, insides } = World, { PI, sin, cos, min, max, abs, hypot, floor, ceil, round, sqrt, sign, atan2, exp } = Math, TAU = PI * 2;
  const GLOSS = World.LAYERS.length; // the shiny car paint that graphics.js adds after the materials of World
  const speedsOn = typeof module !== 'undefined' ? require('./sim.js').speedsOn : globalThis.speedsOn;
  const clamp = (v, a, b) => min(b, max(a, v)), mix = (a, b, t) => a + (b - a) * t, ease = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const range = n => Array.from({ length: n }, (_, i) => i), wrap = a => atan2(sin(a), cos(a));
  const NAVY = 0x1d3a6e, WHITE = 0xf2f2ee, STEEL = 0xb4babf, DARK = 0x24282c, BLACK = 0x15171a, GREY = 0x8d959b, PALE = 0xdfe3e4, YELLOW = 0xf2c93a, GREEN = 0x3f9a5a, SKY = 0x58b4c8, GLASS = 0xbfe0ea, LAMP = 0xfff0d0, CREAM = 0xe9e2d0, OLD = 0x8a6f50; // nothing red or orange: that means target
  const spots = { crates: [], cameras: [], ducks: [], people: [], walk: [] }, person = (x, y, z, does, heading) => spots.people.push([x, y, z, does, heading]);

  // ---- The line of the track: corners [x, z, radius], driven anticlockwise as seen from above. Places on it are (s, u): s along it from the start line, u to the left ----
  const CORNERS = [[466, -428, 38], [466, -492, 16], [446, -514, 16], [446, -588, 30], [318, -588, 22], [318, -488, 14], [290, -488, 14], [258, -583, 25], [182, -583, 35], [164, -505, 120], [176, -428, 38]];
  const WIDE = 5.5, START = 330, STRAIGHT = -428;
  function evenly(points, n) { // a closed line
    const long = [0]; points.forEach((p, i) => { const q = points[(i + 1) % points.length]; long.push(long[i] + hypot(q[0] - p[0], q[1] - p[1])); });
    const total = long.at(-1), count = n ?? round(total), out = []; let k = 0;
    for (let i = 0; i < count; i++) { const at = total * i / count; while (long[k + 1] < at) k++; const p = points[k], q = points[(k + 1) % points.length], t = (at - long[k]) / (long[k + 1] - long[k] || 1); out.push([mix(p[0], q[0], t), mix(p[1], q[1], t)]); }
    return Object.assign(out, { total });
  }
  const line = (() => {
    const raw = [[START, STRAIGHT]], n = CORNERS.length;
    CORNERS.forEach(([x, z, r], i) => {
      const [ax, az] = CORNERS[(i + n - 1) % n], [bx, bz] = CORNERS[(i + 1) % n], a = atan2(x - ax, z - az), turn = wrap(atan2(bx - x, bz - z) - a), t = r * Math.tan(abs(turn) / 2), side = r * sign(turn), steps = ceil(abs(turn) * r * 2);
      const mx = x - sin(a) * t + cos(a) * side, mz = z - cos(a) * t - sin(a) * side;
      for (let k = 0; k <= steps; k++) { const h = a + turn * k / steps; raw.push([mx - cos(h) * side, mz + sin(h) * side]); }
    });
    let points = evenly(raw);
    for (let pass = 0; pass < 2; pass++) points = points.map((_, i) => [0, 1].map(k => { let sum = 0; for (let d = -5; d <= 5; d++) sum += points[(i + d + points.length) % points.length][k]; return sum / 11; }));
    return evenly(points);
  })();
  const N = line.length, STEP = line.total / N, LONG = line.total, I = i => (i % N + N) % N;
  const H = line.map((_, i) => { const a = line[I(i - 1)], b = line[I(i + 1)]; return atan2(b[0] - a[0], b[1] - a[1]); });
  const K = H.map((_, i) => wrap(H[I(i + 2)] - H[I(i - 2)]) / 4 / STEP);
  const at = s => { const f = ((s / STEP) % N + N) % N, i = floor(f) % N, j = (i + 1) % N, t = f - floor(f); return { x: mix(line[i][0], line[j][0], t), z: mix(line[i][1], line[j][1], t), h: H[i] + wrap(H[j] - H[i]) * t, k: mix(K[i], K[j], t) }; };
  const spot = (s, u) => { const p = at(s); return [p.x + cos(p.h) * u, p.z - sin(p.h) * u]; };
  const where = (x, z) => { let best = 0, d = 1e9; line.forEach((p, i) => { const e = hypot(p[0] - x, p[1] - z); if (e < d) { d = e; best = i; } }); return { s: best * STEP, i: best, d, u: (x - line[best][0]) * cos(H[best]) - (z - line[best][1]) * sin(H[best]) }; };
  const onMain = i => abs(line[i][1] - STRAIGHT) < 0.3, mainX = i => onMain(i) ? line[i][0] : NaN;

  // The racing line: the offsets that bend the least. Points 5 m apart, each pulled to where its neighbours want it
  const RACING = (() => {
    const m = round(N / 5), c = range(m).map(i => { const q = at(i * LONG / m); return [q.x, q.z, cos(q.h), -sin(q.h)]; }), o = c.map(() => 0), px = c.map(q => q[0]), pz = c.map(q => q[1]);
    for (let pass = 0; pass < 2500; pass++) for (let i = 0; i < m; i++) {
      const a = (i + m - 2) % m, b = (i + m - 1) % m, d = (i + 1) % m, e = (i + 2) % m, [cx, cz, lx, lz] = c[i], x = (4 * (px[b] + px[d]) - px[a] - px[e]) / 6 - cx, z = (4 * (pz[b] + pz[d]) - pz[a] - pz[e]) / 6 - cz;
      o[i] = clamp(x * lx + z * lz, -3.7, 3.7); px[i] = cx + lx * o[i]; pz[i] = cz + lz * o[i];
    }
    let fine = range(N).map(i => { const f = i * m / N, j = floor(f), t = f - j; return mix(o[j % m], o[(j + 1) % m], t); });
    for (let pass = 0; pass < 2; pass++) fine = fine.map((_, i) => { let sum = 0; for (let d = -4; d <= 4; d++) sum += fine[I(i + d)]; return sum / 9; });
    return fine;
  })();

  // What lies beside the track, for every metre of it: the barrier's distance, kerbs, painted strips, the apron of the pit lane (right side of the straight)
  const LEFT = 1, RIGHT = -1, off = { [LEFT]: Array(N).fill(8.6), [RIGHT]: Array(N).fill(8.6) }, blue = { [LEFT]: Array(N).fill(0), [RIGHT]: Array(N).fill(0) };
  function bump(side, x, z, half, extra, paint = 0) {
    const { i } = where(x, z);
    for (let d = -half - 16; d <= half + 16; d++) { off[side][I(i + d)] += extra * ease(half + 16, half, abs(d)); if (abs(d) < half + 6) blue[side][I(i + d)] = max(blue[side][I(i + d)], paint * ease(half + 6, half - 2, abs(d))); }
  }
  bump(RIGHT, 455, -441, 30, 4.4, 1.7); bump(RIGHT, 463, -497, 9, 2.6); bump(LEFT, 446, -524, 13, 5); bump(RIGHT, 436, -581, 24, 2.2); bump(RIGHT, 325, -582, 14, 2.2); bump(LEFT, 304, -488, 25, 7.6, 1.7);
  bump(RIGHT, 263, -575, 18, 2.2); bump(RIGHT, 173, -573, 26, 3); bump(RIGHT, 187, -439, 26, 3, 1.5); bump(LEFT, 299, STRAIGHT, 54, 1);
  const PIT = { wall: -8.6, lane: -12.5, box: -17, edge: -20.5, from: 246, to: 380, limit: 14 };
  const apron = line.map((_, i) => { const x = mainX(i); return x > 214 && x < 416 ? 14.85 * ease(214, 244, x) * (1 - ease(384, 416, x)) : 0; }); // how far it reaches beyond the edge of the track
  const laneU = x => -(3.4 + 9.1 * ease(212, 244, x) * (1 - ease(380, 414, x)));
  const curb = line.map((_, i) => { let k = 0; for (let d = -8; d <= 8; d++) k = max(k, abs(K[I(i + d)])); return k > 1 / 75; }), kerbed = (i, side) => curb[i] && !(side === RIGHT && apron[i] > 0);
  apron.forEach((a, i) => { if (a > 0) off[RIGHT][i] = max(off[RIGHT][i], WIDE + 0.15 + a + 0.6); });
  const railed = (i, side) => side === LEFT ? !(mainX(i) > 246 && mainX(i) < 352) : !(mainX(i) > 262 && mainX(i) < 348);

  // ---- Meshes made of single corners; the colour of each corner goes along as `tint` ----
  const rgb = c => [(c >> 16 & 255) / 255, (c >> 8 & 255) / 255, (c & 255) / 255], shade = (c, f) => rgb(c).map(v => min(1, v * f));
  const shadeOf = c => { const [r, g, b] = shade(c, 0.82).map(v => round(v * 255)); return r << 16 | g << 8 | b; };
  const mesh = (layer, more) => ({ layer, colour: 0xffffff, p: [], n: [], c: [], i: [], ...more }), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = a => { const l = hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const vert = (m, p, n, c) => { m.p.push(p[0], p[1], p[2]); m.n.push(n[0], n[1], n[2]); if (!c.length) c = rgb(c); m.c.push(c[0], c[1], c[2]); return m.p.length / 3 - 1; };
  function quad(m, a, b, c, d, colour, normal) { // colour: one, or one for each corner
    const n = normal ?? unit(cross(sub(c, a), sub(d, b))), many = Array.isArray(colour) && colour.length === 4, i = vert(m, a, n, many ? colour[0] : colour);
    vert(m, b, n, many ? colour[1] : colour); vert(m, c, n, many ? colour[2] : colour); vert(m, d, n, many ? colour[3] : colour); m.i.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  const done = ({ layer, colour, p, n, c, i, flat }) => ({ layer, colour, ...(flat && { flat }), position: new Float32Array(p), normal: new Float32Array(n), tint: new Float32Array(c), index: new Uint32Array(i) });
  const finish = (s, ...list) => Object.assign(s, { meshes: [...(s.meshes ?? []), ...list.filter(m => m.i.length).map(done)] });
  // A skin around rings of points (all with the same number of them), closed at both ends. It finds out by itself which side is outside
  function skin(m, rings, colour, hard = false, open = false) {
    const k = rings[0].length, e = rings.length - 1, faces = [], paint = typeof colour === 'function' ? colour : () => colour, P = ([j, i]) => rings[j][i], zero = rings[0][0]; let volume = 0;
    for (let j = 0; j < e; j++) for (let i = 0; i < k; i++) faces.push([[j, i], [j, (i + 1) % k], [j + 1, (i + 1) % k], [j + 1, i]]);
    const sides = faces.length; for (let i = 1; i < k - 1; i++) faces.push([[0, 0], [0, i + 1], [0, i]], [[e, 0], [e, i], [e, i + 1]]);
    for (const f of faces) for (let t = 1; t + 1 < f.length; t++) volume += dot(sub(P(f[0]), zero), cross(sub(P(f[t]), zero), sub(P(f[t + 1]), zero)));
    if (volume < 0) faces.forEach(f => f.reverse());
    const flat = faces.map(f => f.length === 4 ? cross(sub(P(f[2]), P(f[0])), sub(P(f[3]), P(f[1]))) : cross(sub(P(f[1]), P(f[0])), sub(P(f[2]), P(f[0]))));
    const put = (f, normal) => { const id = f.map(q => vert(m, P(q), normal, paint(...q))); for (let t = 1; t + 1 < id.length; t++) m.i.push(id[0], id[t], id[t + 1]); };
    if (hard) { faces.forEach((f, q) => put(f, unit(flat[q]))); return; }
    const sum = rings.map(r => r.map(() => [0, 0, 0])), ids = rings.map(r => r.map(() => -1));
    faces.slice(0, sides).forEach((f, q) => { for (const [j, i] of f) for (let a = 0; a < 3; a++) sum[j][i][a] += flat[q][a]; });
    for (const f of faces.slice(0, sides)) { const id = f.map(([j, i]) => ids[j][i] < 0 ? ids[j][i] = vert(m, rings[j][i], unit(sum[j][i]), paint(j, i)) : ids[j][i]); m.i.push(id[0], id[1], id[2], id[0], id[2], id[3]); }
    if (!open) faces.slice(sides).forEach((f, q) => put(f, unit(flat[sides + q])));
  }
  const ring = (n, at) => range(n).map(i => at(TAU * i / n)), pow = (v, e) => sign(v) * abs(v) ** e;
  // A thin round bar through points
  function bar(m, points, d, colour, sides = 5, open = false) {
    skin(m, points.map((p, i) => { const a = points[max(0, i - 1)], b = points[min(points.length - 1, i + 1)], w = unit(sub(b, a)), side = unit(abs(w[1]) > 0.9 ? cross(w, [1, 0, 0]) : cross(w, [0, 1, 0])), up = cross(side, w); return ring(sides, t => [0, 1, 2].map(k => p[k] + (side[k] * cos(t) + up[k] * sin(t)) * d / 2)); }), colour, false, open);
  }

  // Pieces of a thing that stands at x, y, z and looks to yaw (0 is south): u to its left, h up, v forward
  function frame(s, x = 0, y = 0, z = 0, yaw = 0) {
    const c = cos(yaw), n = sin(yaw), place = (u, v) => [x + u * c + v * n, z + v * c - u * n];
    const o = {
      place, yaw, y,
      add(shape, tex, colour, u, h, v, sx, sy, sz, rx = 0, ry = 0, rz = 0) { const [a, b] = place(u, v); s.add(shape, tex, colour, a, y + h, b, sx, sy, sz, rx, yaw + ry, rz); },
      pane(tex, colour, u, h, v, sx, sy, sz, rx = 0, ry = 0, rz = 0) { const [a, b] = place(u, v); s.pane(tex, colour, a, y + h, b, sx, sy, sz, rx, yaw + ry, rz); },
      glass(u, h, v, sx, sy, sz) { o.pane(T.plain, GLASS, u, h, v, sx, sy, sz); o.solid(u, h, v, sx, sy, sz); },
      solid(u, h, v, sx, sy, sz) { const [a, b] = place(u, v); s.solid(a, y + h, b, sx, sy, sz, yaw); },
      block(tex, colour, ...rest) { o.add('box', tex, colour, ...rest); o.solid(...rest); },
      pole(tex, colour, u, h, v, d, high) { o.add('cyl', tex, colour, u, h, v, d, high, d); o.solid(u, h, v, d * 0.8, high, d * 0.8); },
      beam(tex, colour, [u, h, v], [u1, h1, v1], thick, wide = thick) { const flat = hypot(u1 - u, v1 - v); o.add('box', tex, colour, (u + u1) / 2, (h + h1 - thick) / 2, (v + v1) / 2, wide, thick, hypot(flat, h1 - h), -atan2(h1 - h, flat), atan2(u1 - u, v1 - v)); },
      // A straight wall along u or v; holes are [from, to, bottom, top] measured along the wall
      wall(tex, colour, [u, v], [u1, v1], h, high, holes = [], thick = 0.15) {
        const long = hypot(u1 - u, v1 - v), du = (u1 - u) / long, dv = (v1 - v) / long;
        const part = (a, b, lo, hi) => { if (b - a > 0.02 && hi - lo > 0.02) o.block(tex, colour, u + du * (a + b) / 2, h + lo, v + dv * (a + b) / 2, abs(du) * (b - a) + abs(dv) * thick, hi - lo, abs(dv) * (b - a) + abs(du) * thick); };
        let from = 0;
        for (const [a, b, lo, hi] of holes) { part(from, a, 0, high); part(a, b, 0, lo); part(a, b, hi, high); from = b; }
        part(from, long, 0, high);
      },
      // A flat plate from u0..u1, v0..v1 with a rectangular hole
      plate(tex, colour, u0, u1, v0, v1, h, thick, hole) {
        const part = (a, b, c, d) => { if (b - a > 0.02 && d - c > 0.02) o.block(tex, colour, (a + b) / 2, h, (c + d) / 2, b - a, thick, d - c); };
        if (!hole) return part(u0, u1, v0, v1);
        const [a, b, c, d] = hole; part(u0, a, v0, v1); part(b, u1, v0, v1); part(a, b, v0, c); part(a, b, d, v1);
      },
      // Railing from a to b (u, v), with a post about every 1.5 m
      rail(tex, colour, [u, v], [u1, v1], h, high = 1.05, pane = false) {
        const long = hypot(u1 - u, v1 - v), n = max(1, round(long / 1.5)), along = abs(u1 - u) > abs(v1 - v), size = (t, l) => along ? [l, t, 0.05] : [0.05, t, l];
        for (let i = 0; i <= n; i++) o.add('box', tex, colour, mix(u, u1, i / n), h, mix(v, v1, i / n), 0.045, high, 0.045);
        const mu = (u + u1) / 2, mv = (v + v1) / 2; o.add('box', tex, colour, mu, h + high - 0.04, mv, ...size(0.05, long)); o.solid(mu, h, mv, ...size(high, long));
        if (pane) o.pane(T.plain, GLASS, mu, h + 0.08, mv, along ? long : 0.015, high - 0.16, along ? 0.015 : long); else for (const t of [0.3, 0.6]) o.add('box', tex, colour, mu, h + high * t, mv, ...size(0.025, long));
      },
      // Stairs in a well 3.8 m wide (u0..u0 + 3.8) from v0 to v0 + 4.76: up along v, a landing, and back beside it
      stairs(u0, v0, h, high, tex = T.plaster, colour = PALE) {
        const rise = high / 24;
        for (let i = 0; i < 12; i++) { o.block(tex, colour, u0 + 0.93, h + (i + 1) * rise - rise - 0.1, v0 + 0.14 + i * 0.28, 1.84, rise + 0.1, 0.29); o.block(tex, colour, u0 + 2.87, h + (13 + i) * rise - rise - 0.1, v0 + 3.22 - i * 0.28, 1.84, rise + 0.1, 0.29); }
        o.block(tex, colour, u0 + 1.9, h + high / 2 - 0.2, v0 + 4.06, 3.8, 0.2, 1.4);
        o.beam(T.metal, DARK, [u0 + 1.9, h + 1.05, v0], [u0 + 1.9, h + high / 2 + 1.05, v0 + 3.36], 0.05); o.beam(T.metal, DARK, [u0 + 1.9, h + high + 1.05, v0], [u0 + 1.9, h + high / 2 + 1.05, v0 + 3.36], 0.05);
        for (let i = 0; i <= 4; i++) { const v = v0 + i * 0.84, a = h + i * high / 8, b = h + high - i * high / 8; o.add('box', T.metal, DARK, u0 + 1.9, a, v, 0.03, b + 1.02 - a, 0.03); }
      },
      lamp(u, h, v, sx = 1.2, sz = 0.3) { o.add('box', T.glow, LAMP, u, h - 0.04, v, sx, 0.03, sz); },
    };
    return o;
  }

  // Loose things go by place into chunks of 36 m
  const cells = new Map();
  function put(x, z, make, near = 110, indoor = false, afar = null) { const key = [floor(x / 36), floor(z / 36), near, indoor].join(); if (!cells.has(key)) cells.set(key, { x: floor(x / 36) * 36 + 18, z: floor(z / 36) * 36 + 18, near, indoor, list: [] }); const c = cells.get(key); c.list.push(make); if (afar) (c.afar ??= []).push(afar); }
  const made = (list, more) => { const s = sheet(); for (const make of list) make(s); return more ? finish(s, ...more(s)) : s; };

  // Words: a sign is a board in the world and a face with the word on it, painted in the page (one picture for all of them)
  const signs = [], ADS = [['QUONDRA', NAVY, WHITE], ['BRIXELLO', YELLOW, BLACK], ['ZUVANTI', WHITE, NAVY], ['MOLDEWERK', 0x2b2f33, YELLOW], ['PLINTAR OIL', GREEN, WHITE], ['TORVIQ TYRES', BLACK, WHITE], ['HALDRUNE', 0x2f7f92, WHITE], ['OMBREX', WHITE, BLACK], ['KESTAVI', 0x5b3f8c, WHITE], ['LUMIQO', SKY, BLACK], ['DUCKS & CO', YELLOW, NAVY], ['FEDERKIEL', WHITE, GREEN], ['NORDUX', NAVY, YELLOW]];
  const word = (text, back, ink, x, y, z, w, h, yaw) => signs.push({ text, back, ink, x, y, z, w, h, yaw }); // y = the middle
  function board(ad, x, y, z, w, h, yaw, { legs = 0, near = 260, both = false } = {}) { // y = the lower edge
    const [text, back, ink] = ad, d = 0.045; word(text, back, ink, x + sin(yaw) * d, y + h / 2, z + cos(yaw) * d, w, h, yaw); if (both) word(text, back, ink, x - sin(yaw) * d, y + h / 2, z - cos(yaw) * d, w, h, yaw + PI);
    put(x, z, s => { const f = frame(s, x, 0, z, yaw); f.block(T.metal, DARK, 0, y, 0, w, h, 0.07); if (legs) for (const u of [-1, 1]) f.pole(T.metal, GREY, u * w * 0.38, 0, -0.08, 0.09, y + h * 0.8); }, near);
  }

  // ---- The ground of the track: strips side by side, so that no two lie in one plane ----
  const P = (i, u, y) => { const j = I(i); return [line[j][0] + cos(H[j]) * u, y, line[j][1] - sin(H[j]) * u]; }, val = (v, i) => typeof v === 'function' ? v(I(i)) : v;
  const cuts = (a, b) => { const out = [a]; for (let i = a; i < b;) { i = min(b, i + (curb[I(i)] || curb[I(i + 1)] ? 1 : 2)); out.push(i); } return out; };
  function strip(m, list, right, left, yr, yl, colour, when) { // from the line `right` to the line `left`
    for (let k = 0; k + 1 < list.length; k++) {
      const i = list[k], j = list[k + 1], a = val(right, i), b = val(right, j), c = val(left, j), d = val(left, i);
      if (d - a < 0.01 && c - b < 0.01 || when && !(when(I(i)) && when(I(j)))) continue;
      quad(m, P(i, a, val(yr, i)), P(j, b, val(yr, j)), P(j, c, val(yl, j)), P(i, d, val(yl, i)), typeof colour === 'function' ? colour(I(i), I(j)) : colour);
    }
  }
  const neg = v => i => -val(v, i), outward = (m, list, side, from, to, y0, y1, colour, when) => side === LEFT ? strip(m, list, from, to, y0, y1, colour, when) : strip(m, list, neg(to), neg(from), y1, y0, colour, when);
  const lift = curb.map((c, i) => { let n = 0; for (let d = -3; d <= 3; d++) n += curb[I(i + d)]; return c ? clamp((n - 4) / 3, 0, 1) * 0.055 : 0; });
  const extra = side => i => side === RIGHT && apron[i] > 0 ? 0 : off[side][i] - 8.6, gravelFrom = side => i => 6.5 + blue[side][i], gravelTo = side => i => mix(gravelFrom(side)(i), off[side][i] - 0.15, ease(1.2, 2.2, extra(side)(i)));
  const bumpy = i => 0.05 + 0.03 * sin(i * 1.7) * sin(i * 0.37), tar = [0.92, 0.92, 0.93], rubber = [0.62, 0.62, 0.64], patch = i => { const v = 0.97 + 0.03 * sin(floor(i / 23) * 7.3); return tar.map(c => c * v); };
  const PIECES = 14, cut = k => 4 * round(k * N / PIECES / 4);
  for (let k = 0; k < PIECES; k++) {
    const a = cut(k), b = k === PIECES - 1 ? N : cut(k + 1), mid = line[I((a + b) >> 1)];
    chunk(mid[0], 0, mid[1], 45, Infinity, () => {
      const s = sheet(), list = cuts(a, b), road = mesh(T.asphalt), paint = mesh(T.paint), sand = mesh(T.sand), edge = 5.35;
      const u = [-2.3, -0.8, 0.8, 2.3].map(d => i => clamp(RACING[i] + d, -edge, edge)), bounds = [-edge, ...u, edge];
      for (let q = 0; q < 5; q++) { const dark = v => v === 2 || v === 3; strip(road, list, bounds[q], bounds[q + 1], 0.05, 0.05, (i, j) => { const p = patch(i), o = patch(j); return [dark(q) ? rubber : p, dark(q) ? rubber : o, dark(q + 1) ? rubber : o, dark(q + 1) ? rubber : p]; }); }
      for (const side of [LEFT, RIGHT]) {
        const plain = i => !kerbed(i, side) && !(side === RIGHT && apron[i] > 0);
        outward(paint, list, side, edge, WIDE, 0.05, 0.05, 0xf0f0ea);
        outward(road, list, side, WIDE, WIDE + 0.3, 0.05, -0.04, tar, i => plain(i) || plain(I(i + 1)) || plain(I(i - 1)));
        const block = i => i % 2 ? 0xf4f4f0 : NAVY, on = i => kerbed(i, side);
        outward(paint, list, side, WIDE, 5.8, 0.05, i => 0.05 + lift[i], block, on); outward(paint, list, side, 5.8, 6.35, i => 0.05 + lift[i], i => 0.05 + lift[i], block, on); outward(paint, list, side, 6.35, 6.6, i => 0.05 + lift[i], -0.03, block, on);
        outward(paint, list, side, 6.5, gravelFrom(side), 0.045, 0.045, i => floor(i / 3) % 4 ? 0x2d62a8 : 0xe8ecee);
        const lo = gravelFrom(side), hi = gravelTo(side), third = t => i => mix(lo(i), hi(i), t), tone = i => shade(0xe4dccb, 0.94 + 0.06 * sin(i * 2.1));
        outward(sand, list, side, lo, third(0.35), 0.035, i => bumpy(i), tone); outward(sand, list, side, third(0.35), third(0.7), i => bumpy(i), i => bumpy(i + 5), tone); outward(sand, list, side, third(0.7), hi, i => bumpy(i + 5), 0.03, tone); outward(sand, list, side, hi, i => hi(i) + (hi(i) > lo(i) + 0.2 ? 0.25 : 0), 0.03, -0.05, tone);
      }
      const rim = i => WIDE + 0.15 + apron[i], pit = i => apron[i] > 0, light = [0.98, 0.98, 0.97];
      for (const [p, q] of [[0, 0.3], [0.3, 0.65], [0.65, 1]]) outward(road, list, RIGHT, i => mix(WIDE, rim(i), p), i => mix(WIDE, rim(i), q), 0.05, 0.05, light, pit);
      outward(road, list, RIGHT, rim, i => rim(i) + 0.3, 0.05, -0.04, light, i => pit(i) && !(mainX(i) > 262 && mainX(i) < 342));
      for (let i = a; i < b; i += 4) { // under all this no grass grows
        const reach = side => side === RIGHT && apron[I(i)] > 0 ? rim(I(i)) : extra(side)(I(i)) > 1.2 ? off[side][I(i)] : 6.2, l = reach(LEFT), r = reach(RIGHT), [x, , z] = P(i + 2, (l - r) / 2, 0);
        s.add('box', T.asphalt, DARK, x, -0.3, z, l + r - 0.4, 0.26, 4.6, 0, H[I(i + 2)]);
      }
      return finish(s, road, paint, sand);
    });
  }

  // ---- Barriers: rails on posts, walls, tyres and fences ----
  const BEAM = [[0, 0], [-0.07, 0.08], [0, 0.16], [-0.07, 0.24], [0, 0.32], [0.04, 0.32], [0.04, 0]];
  const tyred = { [LEFT]: line.map((_, i) => extra(LEFT)(i) > 4.4), [RIGHT]: line.map((_, i) => extra(RIGHT)(i) > 2) };
  for (let k = 0; k < 16; k++) {
    const a = 4 * round(k * N / 64), b = k === 15 ? N : 4 * round((k + 1) * N / 64), mid = line[I((a + b) >> 1)];
    chunk(mid[0], 0.5, mid[1], 38, 300, () => {
      const s = sheet(), steel = mesh(T.metal), r = rng(k + 40);
      for (const side of [LEFT, RIGHT]) {
        let run = [];
        const close = () => { if (run.length > 1) for (const y of [0.24, 0.6]) skin(steel, run.map(i => BEAM.map(([d, h]) => P(i, side * (off[side][I(i)] + d), y + h))), STEEL); run = []; };
        for (let i = a; ; i = min(b, i + 4)) {
          if (!railed(I(i), side)) close(); else run.push(i);
          if (i >= b) break;
          const j = min(b, i + 4), p = P(i, side * off[side][I(i)], 0), q = P(j, side * off[side][I(j)], 0), yaw = atan2(q[0] - p[0], q[2] - p[2]), n = [cos(yaw) * side, -sin(yaw) * side];
          if (!railed(I(i), side)) continue;
          s.add('box', T.metal, 0x9aa1a6, p[0] + n[0] * 0.11, -0.1, p[2] + n[1] * 0.11, 0.13, 1.05, 0.1, 0, yaw);
          if (railed(I(j), side)) s.solid((p[0] + q[0]) / 2 + n[0] * 0.05, 0, (p[2] + q[2]) / 2 + n[1] * 0.05, 0.24, 0.95, hypot(q[0] - p[0], q[2] - p[2]) + 0.1, yaw);
          if (!tyred[side][I(i)] || !tyred[side][I(j)]) continue;
          const long = hypot(q[0] - p[0], q[2] - p[2]), n0 = round(long / 0.72);
          for (let t = 0; t < n0; t++) for (let h = 0; h < 4; h++) s.add('cyl', T.fabric, h % 2 ? 0x1b1c1e : 0x222427, mix(p[0], q[0], (t + 0.5) / n0) - n[0] * (0.47 + r() * 0.03), 0.02 + h * 0.22, mix(p[2], q[2], (t + 0.5) / n0) - n[1] * 0.47, 0.68, 0.215, 0.68);
          for (let t = 0; t < 2; t++) s.add('box', T.paint, t ? 0xf0f0ea : NAVY, mix(p[0], q[0], t / 2 + 0.25) - n[0] * 0.85, 0.06, mix(p[2], q[2], t / 2 + 0.25) - n[1] * 0.85, 0.03, 0.8, long / 2 + 0.03, 0, yaw);
          s.solid((p[0] + q[0]) / 2 - n[0] * 0.45, 0, (p[2] + q[2]) / 2 - n[1] * 0.45, 0.82, 0.92, long, yaw);
        }
        close();
      }
      return finish(s, steel);
    });
  }
  // A catch fence: posts that lean over the track at the top, and cables. From metre a to b along the line u, on a wall `foot` high
  function fence(side, a, b, u, foot = 0) {
    for (let i = a; i < b; i += 4) {
      const j = min(b, i + 4), [x, , z] = P(i, side * val(u, i), 0), [x1, , z1] = P(j, side * val(u, j), 0), yaw = atan2(x1 - x, z1 - z), long = hypot(x1 - x, z1 - z);
      put(x, z, s => {
        const f = frame(s, x, foot, z, yaw), high = 3.6 - foot, wire = 0xc6cbce, post = v => { f.add('box', T.metal, GREY, 0, 0, v, 0.1, high, 0.1); f.beam(T.metal, GREY, [0, high - 0.05, v], [-side * 0.75, high + 0.7, v], 0.08); };
        post(0); if (j >= b) post(long);
        for (let h = 0.25; h < high; h += 0.3) f.add('box', T.metal, wire, 0, h, long / 2, 0.014, 0.014, long);
        for (const t of [0.4, 0.95]) f.add('box', T.metal, wire, -side * 0.75 * t, high - 0.05 + 0.75 * t, long / 2, 0.014, 0.014, long);
        for (let v = 0.5; v < long; v += 0.5) f.add('box', T.metal, wire, 0, 0.1, v, 0.007, high - 0.2, 0.007);
        f.solid(0, 0, long / 2, 0.1, high, long); f.solid(-side * 0.4, high - 0.05, long / 2, 0.75, 0.75, long);
      }, 90);
    }
  }
  const iOf = x => { const { i } = where(x, STRAIGHT); return i > N / 2 ? i - N : i; }; // on the main straight, below 0 before the start line
  for (let x = 246; x < 352; x += 8) { // the wall in front of the main stand
    const long = min(8, 352 - x), z = STRAIGHT - 9.6, c = x + long / 2;
    put(c, z, s => { s.block(T.plaster, 0xe6e6e2, c, 0, z, long - 0.02, 1.05, 0.35); s.add('box', T.paint, NAVY, c, 0.88, z + 0.18, long - 0.02, 0.12, 0.02); }, 300);
    if (long === 8) { const [text, back, ink] = ADS[round((x - 246) / 8) % ADS.length]; word(text, back, ink, c, 0.45, z + 0.19, 5.6, 0.66, 0); }
  }
  fence(LEFT, iOf(246), iOf(352), 9.6, 1.05);

  // ---- Paint on the track ----
  const world = s => frame(s); // u is x and v is z
  const distant = (x, y, z, r, of, make) => Object.assign(chunk(x, y, z, r, Infinity, make), { far: true, of });
  for (const [from, to] of [[214, 290], [290, 366], [366, 420]]) chunk((from + to) / 2, 0, -420, 45, 220, () => {
    const s = sheet(), white = 0xf4f4ee, m = (x, z, sx, sz, colour = white) => { if (x >= from && x < to) s.mark(T.paint, colour, x, 0.05, z, sx, 0.01, sz); };
    for (let i = 0; i < 20; i++) for (const k of [0, 1]) m(START + 0.2 + k * 0.42, STRAIGHT - 5.04 + i * 0.53, 0.42, 0.53, (i + k) % 2 ? 0x101113 : white);
    for (let i = 0; i < 12; i++) { const x = START - 4 - i * 8, z = STRAIGHT + (i % 2 ? 2.6 : -2.6); m(x, z, 0.14, 2.5); for (const e of [-1, 1]) m(x - 0.55, z + e * 1.18, 0.96, 0.14); m(x - 5.2, z, 0.1, 0.9, YELLOW); }
    for (let x = 248; x < 380; x += 4) m(x + 1, STRAIGHT + 14.4, 2, 0.12);
    for (let i = 0; i <= 8; i++) m(264 + i * 7, STRAIGHT + 17.5, 0.12, 5.6);
    for (let i = 0; i < 8; i++) { const x = 267.5 + i * 7; m(x, STRAIGHT + 14.9, 5.6, 0.1, YELLOW); for (const e of [-1, 1]) { m(x + e * 1.9, STRAIGHT + 16.1, 0.5, 0.1, YELLOW); m(x + e * 1.9, STRAIGHT + 17.9, 0.5, 0.1, YELLOW); } }
    for (const x of [250, 376]) for (let k = 0; k < 3; k++) m(x + k * 0.6, STRAIGHT + 14.6, 0.25, 10.4);
    const side = mesh(T.paint, { flat: true });
    for (let x = from; x < to; x += 2) if (x < 246 || x >= 380) quad(side, [x, 0.062, STRAIGHT - laneU(x) - 2.1], [x + 2, 0.062, STRAIGHT - laneU(x + 2) - 2.1], [x + 2, 0.062, STRAIGHT - laneU(x + 2) - 2.25], [x, 0.062, STRAIGHT - laneU(x) - 2.25], white, [0, 1, 0]);
    return finish(s, side);
  });
  // Rubber where they brake and where they leave the corners
  const skid = rng(77);
  for (const [x, z] of [[405, -428], [464, -480], [448, -530], [340, -588], [318, -520], [270, -550], [176, -545], [214, -428]]) {
    const { i, s: far } = where(x, z), marks = range(7).map(() => [floor(skid() * 26) - 22, 10 + floor(skid() * 22), (skid() - 0.5) * 1.6, 0.1 + skid() * 0.14]);
    chunk(x, 0, z, 34, 160, () => {
      const m = mesh(T.asphalt, { flat: true });
      for (const [a, long, shift, wide] of marks) for (const e of [-0.8, 0.8]) for (let k = 0; k < long; k += 2) {
        const j = i + a + k, fade = t => { const v = 0.62 - 0.4 * sin(PI * clamp(t / long, 0.02, 0.98)); return [v, v, v]; }, u = n => clamp(RACING[I(n)] + e + shift, -5, 5);
        quad(m, P(j, u(j) - wide, 0.058), P(j + 2, u(j + 2) - wide, 0.058), P(j + 2, u(j + 2) + wide, 0.058), P(j, u(j) + wide, 0.058), [fade(k), fade(k + 2), fade(k + 2), fade(k)], [0, 1, 0]);
      }
      return finish(sheet(), m);
    });
  }

  // ---- The pit wall with its stands for the engineers ----
  const WALLZ = STRAIGHT - PIT.wall;
  for (let x = PIT.from; x < PIT.to; x += 6.7) { const c = x + 3.35, k = round((x - PIT.from) / 6.7); put(c, WALLZ, s => { s.block(T.plaster, 0xe6e6e2, c, 0, WALLZ, 6.68, 1.1, 0.4); s.add('box', T.paint, k % 2 ? NAVY : WHITE, c, 1.1, WALLZ, 6.68, 0.03, 0.42); }, 300); word(...ADS[(k * 5 + 2) % ADS.length], c, 0.56, WALLZ - 0.215, 5.4, 0.7, PI); }
  fence(RIGHT, iOf(PIT.from + 1), iOf(PIT.to - 1), 8.6, 1.1);
  for (const x of [271, 285, 299, 313, 341, 362]) put(x, WALLZ + 1, s => {
    const f = frame(s, x, 0.05, WALLZ + 0.25, 0);
    f.block(T.metal, 0x4a5056, 0, 0, 0.75, 4.6, 0.4, 1.4); f.block(T.metal, 0x4a5056, 2.55, 0, 0.75, 0.5, 0.2, 1.2);
    f.block(T.paint, NAVY, 0, 0.4, 0.2, 4.4, 0.75, 0.12); f.block(T.wood, 0x3a3f45, 0, 1.13, 0.42, 4.4, 0.05, 0.5);
    for (let i = 0; i < 5; i++) { f.add('box', T.plain, BLACK, -1.76 + i * 0.88, 1.32, 0.3, 0.7, 0.42, 0.05, -0.12); f.add('box', T.glow, [0x9fd0e8, 0xa8e0b0, 0xe8e0a0, 0x9fd0e8, 0xd0d8e8][i], -1.76 + i * 0.88, 1.35, 0.332, 0.62, 0.34, 0.012, -0.12); }
    for (const u of [-1.4, 0, 1.4]) { f.add('cyl', T.metal, STEEL, u, 0.4, 1.02, 0.06, 0.6, 0.06); f.add('soft', T.fabric, DARK, u, 1, 1.02, 0.36, 0.08, 0.36); }
    for (const u of [-2.2, 2.2]) for (const v of [0.12, 1.35]) f.pole(T.metal, STEEL, u, 0.4, v, 0.06, 2.3);
    f.block(T.paint, WHITE, 0, 2.7, 0.72, 4.8, 0.08, 1.6); f.add('box', T.paint, YELLOW, 0, 2.78, 0.72, 4.6, 0.03, 0.4); f.lamp(0, 2.69, 0.7, 3);
  });
  person(271, 1.12, WALLZ + 1.27, 'type', PI); person(313, 1.12, WALLZ + 1.27, 'type', PI); person(286.4, 1.12, WALLZ + 1.27, 'chat', PI);

  // ---- Start and finish: a bridge of lattice with the lights ----
  const NAME = 'QUACKRING';
  put(START, STRAIGHT, s => {
    const f = frame(s, START + 0.4, 0, STRAIGHT, 0), a = -10.45, b = 9.2, lo = 6.3, hi = 7.7;
    for (const v of [a, b]) { for (const u of [-0.45, 0.45]) f.pole(T.metal, NAVY, u, 0, v, 0.2, hi + 0.1); for (let h = 0.4; h < 6.6; h += 1.05) f.beam(T.metal, STEEL, [-0.45, h, v], [0.45, h + 1.05, v], 0.05); f.block(T.plaster, PALE, 0, 0, v, 1.4, 0.25, 0.6); }
    for (const u of [-0.45, 0.45]) {
      for (const h of [lo, hi]) f.add('box', T.metal, NAVY, u, h, (a + b) / 2, 0.12, 0.12, b - a);
      for (let i = 0; i < 14; i++) { const v = mix(a, b, i / 14), w = mix(a, b, (i + 1) / 14); f.beam(T.metal, STEEL, [u, i % 2 ? hi : lo + 0.1, v], [u, i % 2 ? lo + 0.1 : hi, w], 0.06); }
    }
    for (let i = 0; i <= 14; i++) for (const h of [lo, hi]) f.add('box', T.metal, STEEL, 0, h + 0.03, mix(a, b, i / 14), 0.8, 0.06, 0.06);
    f.solid(0, lo, (a + b) / 2, 1.1, hi - lo + 0.15, b - a);
    for (let i = 0; i < 5; i++) { const v = -2.4 + i * 1.2; f.add('box', T.metal, DARK, -0.3, 6.02, v, 0.05, 0.3, 0.05); f.block(T.metal, BLACK, -0.3, 5.05, v, 0.25, 1, 0.62); for (const h of [5.18, 5.62]) f.add('ball', T.glow, h < 5.4 ? 0x7af0a0 : 0xf4f6f0, -0.43, h, v, 0.06, 0.3, 0.3); }
    for (const v of [-7, 5.4]) f.block(T.paint, DARK, -0.58, lo + 0.1, v, 0.08, 1.35, 5.2);
  }, 300, false, s => { s.add('box', T.metal, NAVY, START, 6.2, STRAIGHT, 0.9, 1.6, 18); for (const e of [-1, 1]) s.add('box', T.metal, NAVY, START, 0, STRAIGHT + e * 9, 0.6, 6.4, 0.3); });
  word(NAME, NAVY, WHITE, START - 0.23, 7.05, STRAIGHT - 7, 5, 1.2, -PI / 2); word('START  FINISH', WHITE, BLACK, START - 0.23, 7.05, STRAIGHT + 5.4, 5, 1.2, -PI / 2);

  // ---- Beside the track: brake boards, fences at the fast corners, marshals, advertising ----
  const beside = (i, side, more) => { const j = I(i), [x, , z] = P(j, side * (off[side][j] + more), 0); return { x, z, h: H[j], yaw: atan2(-side * cos(H[j]), side * sin(H[j])) }; };
  const inPlot = (x, z, m = 0.4) => x > 150 + m && x < 480 - m && z > -600 + m && z < -365 - m;
  for (const [text, x] of [['150', 278], ['100', 327], ['50', 378]]) board([text, WHITE, BLACK], x, 1.25, x > 352 ? STRAIGHT - 9.1 : STRAIGHT - 9.45, 1.5, 0.9, -PI / 2 + 0.25, { legs: x > 352, near: 200 });
  for (const [x, z, side] of [[362, -588, LEFT], [318, -548, LEFT], [272, -542, LEFT], [172, -478, LEFT], [446, -545, LEFT]]) { const { i } = where(x, z), b = beside(i, side, 0.75); board(['50', WHITE, BLACK], b.x, 1.1, b.z, 1.1, 0.8, b.h + PI, { legs: 1, near: 160 }); }
  const outerFence = side => i => off[side][i] + 0.4;
  for (const [side, a, b] of [[RIGHT, where(436, -428).i, where(466, -486).i], [LEFT, where(318, -503).i, where(287, -503).i], [RIGHT, where(170, -466).i, where(200, -428).i]]) fence(side, a, b, outerFence(side));

  const marshal = (x, z, side, there) => {
    const b = beside(where(x, z).i, side, 1.9);
    put(b.x, b.z, s => {
      const f = frame(s, b.x, 0, b.z, b.yaw), wood = 0xa58a62;
      f.block(T.wood, wood, 0, 0.86, 0, 2.3, 0.09, 1.9); for (const u of [-1.05, 1.05]) for (const v of [-0.85, 0.85]) f.pole(T.metal, STEEL, u, 0, v, 0.08, 3.2);
      for (let k = 0; k < 4; k++) f.block(T.wood, wood, 0, 0.12 + k * 0.19, -1.85 + k * 0.25, 1, 0.06, 0.27); for (const u of [-0.5, 0.5]) f.beam(T.metal, STEEL, [u, 0.06, -2], [u, 0.86, -0.95], 0.06);
      f.rail(T.metal, STEEL, [-1.05, 0.85], [1.05, 0.85], 0.95, 0.95); for (const u of [-1.05, 1.05]) f.rail(T.metal, STEEL, [u, -0.85], [u, 0.85], 0.95, 0.95);
      f.block(T.paint, YELLOW, 0, 3.2, 0, 2.7, 0.08, 2.3); f.add('box', T.paint, NAVY, 0, 3.05, 1.12, 2.6, 0.2, 0.03);
      for (const [k, colour] of [YELLOW, 0x2f6fc0, GREEN].entries()) { const u = -0.75 + k * 0.3; f.add('cyl', T.wood, 0xd8c8a0, u, 0.95, 0.76, 0.025, 1.3, 0.025, -0.1); f.add('box', T.fabric, colour, u + 0.02, 1.62, 0.7, 0.03, 0.55, 0.3, -0.1, 0.5); }
      f.add('cyl', T.paint, YELLOW, 0.85, 0.95, -0.55, 0.16, 0.5, 0.16); f.add('cyl', T.metal, DARK, 0.85, 1.45, -0.55, 0.05, 0.1, 0.05);
      f.pole(T.metal, GREY, 1.55, 0, 0.9, 0.09, 2.2); f.block(T.metal, BLACK, 1.55, 2.2, 0.9, 0.8, 0.62, 0.12); for (const u of [-0.24, 0, 0.24]) for (const h of [2.29, 2.52]) f.add('box', T.glow, 0x70e898, 1.55 + u, h, 0.965, 0.17, 0.16, 0.015);
    }, 130);
    if (there) person(b.x, 0.95, b.z, there, b.yaw);
  };
  marshal(416, -428, LEFT, 'stand'); marshal(446, -538, LEFT); marshal(424, -588, LEFT); marshal(304, -488, RIGHT, 'stand'); marshal(222, -583, LEFT, 'stand'); marshal(168, -515, LEFT); marshal(200, -428, LEFT);
  let turnOf = 0;
  for (let i = 8; i < N; i += 13) for (const side of [i % 2 ? LEFT : RIGHT]) { // where nothing else stands
    const b = beside(i, side, 0.85), j = I(i), clash = [[416, -440], [430, -538], [424, -577], [304, -499], [222, -572], [178, -515], [200, -439]].some(([x, z]) => hypot(b.x - x, b.z - z) < 7);
    if (onMain(j) && line[j][0] > 205 && line[j][0] < 425 || clash || abs(K[j]) > 1 / 24 || !inPlot(b.x, b.z, 2)) continue;
    if (side === LEFT ? b.z > -500 && b.x > 280 && b.x < 325 : b.x > 465 || b.x < 215 && b.z > -470) continue; // the fences
    const near = where(b.x, b.z); if (near.d < 8.9) continue;
    board(ADS[(turnOf++ * 7) % ADS.length], b.x, 0.55, b.z, 5.4, 1.02, b.yaw, { legs: 1, near: 220 });
  }

  // ---- A foot bridge over the track and the pit lane ----
  const BRIDGE = 236, DECK = 6.2;
  const bridgeEnd = (s, z, yaw) => { // a tower with two storeys of stairs; the deck arrives at v = -1.3
    const f = frame(s, BRIDGE, 0, z, yaw), tex = T.metal, c = 0x6f787f;
    f.stairs(-1.9, 0, 0, DECK / 2); f.stairs(-1.9, 0, DECK / 2, DECK / 2);
    for (const h of [DECK / 2, DECK]) f.block(T.metal, c, 0, h - 0.18, -0.65, 3.8, 0.18, 1.3);
    f.add('box', T.pavement, 0xffffff, 0, 0, -0.9, 4.4, 0.05, 1.8);
    for (const u of [-1.96, 1.96]) for (const v of [-1.25, 1.7, 4.72]) f.pole(tex, NAVY, u, 0, v, 0.14, DECK + 1.15);
    for (const u of [-1.96, 1.96]) { f.rail(tex, STEEL, [u, 0], [u, 4.72], DECK); f.rail(tex, STEEL, [u, -1.3], [u, 0], DECK / 2); f.rail(tex, STEEL, [u, 3.4], [u, 4.72], DECK / 4); f.rail(tex, STEEL, [u, -1.3], [u, 0], DECK); f.rail(tex, STEEL, [u, 3.4], [u, 4.72], DECK * 0.75); }
    f.rail(tex, STEEL, [-1.9, -1.27], [1.9, -1.27], DECK / 2); f.rail(tex, STEEL, [-1.9, 4.74], [1.9, 4.74], DECK / 4); f.rail(tex, STEEL, [-1.9, 4.74], [1.9, 4.74], DECK * 0.75); f.rail(tex, STEEL, [-1.9, 0.02], [-0.05, 0.02], DECK);
    for (const [a, b] of [[-1.96, -1.2], [1.2, 1.96]]) f.rail(tex, STEEL, [a, -1.27], [b, -1.27], DECK);
  };
  put(BRIDGE, -440, s => bridgeEnd(s, -445.3, PI), 260); put(BRIDGE, -404, s => bridgeEnd(s, -404.7, 0), 260);
  put(BRIDGE, -425, s => {
    const f = world(s), a = -444, b = -406;
    f.block(T.metal, 0x6f787f, BRIDGE, DECK - 0.18, (a + b) / 2, 2.6, 0.18, b - a); f.add('box', T.floor, 0x9a9f9c, BRIDGE, DECK, (a + b) / 2, 2.3, 0.02, b - a);
    for (const e of [-1, 1]) {
      const x = BRIDGE + e * 1.27; f.solid(x, DECK, (a + b) / 2, 0.08, 1.2, b - a); f.block(T.metal, NAVY, x, DECK - 0.42, (a + b) / 2, 0.14, 0.42, b - a);
      for (const h of [1.15, 0.6, 0.3]) f.add('box', T.metal, h > 1 ? NAVY : STEEL, x, DECK + h, (a + b) / 2, 0.06, h > 1 ? 0.08 : 0.03, b - a);
      for (let v = a; v <= b; v += 1.9) f.add('box', T.metal, NAVY, x, DECK, v, 0.07, 1.16, 0.07);
      for (const z of [-437.9, -408.4]) { f.pole(T.metal, NAVY, x, 0, z, 0.3, DECK - 0.42); f.block(T.plaster, PALE, x, 0, z, 0.8, 0.3, 0.8); }
      f.block(T.paint, WHITE, x + e * 0.1, DECK - 0.5, STRAIGHT, 0.05, 1.8, 11.4);
    }
    for (const z of [-437.9, -408.4]) f.add('box', T.metal, NAVY, BRIDGE, DECK - 0.6, z, 2.6, 0.2, 0.2);
  }, 300, false, s => { s.add('box', T.metal, NAVY, BRIDGE, DECK - 0.5, -425, 2.6, 1.7, 38); for (const z of [-447, -403]) for (const e of [-1.9, 1.9]) s.add('box', T.metal, NAVY, BRIDGE + e, 0, z, 0.2, 7.3, 5); });
  for (const e of [-1, 1]) word(NAME, NAVY, WHITE, BRIDGE + e * 1.41, DECK + 0.4, STRAIGHT, 9.6, 1.6, e * PI / 2);
  person(BRIDGE + 0.9, DECK + 0.02, -430.5, 'stand', PI / 2);

  // ---- Light masts, towers for the television, big screens ----
  const screens = [], MASTS = [[226, -458], [345, -463], [412, -458], [424, -566], [346, -566], [222, -560], [194, -462], [216, -396], [345.4, -398.5]];
  for (const [i, [x, z]] of MASTS.entries()) {
    const aim = atan2(clamp(x, 240, 420) - x + (i % 2 ? 4 : -4), STRAIGHT - z || 1), yaw = z < -520 ? atan2(where(x, z).i ? line[where(x, z).i][0] - x : 0, line[where(x, z).i][1] - z) : aim;
    put(x, z, s => {
      const f = frame(s, x, 0, z, yaw);
      f.block(T.plaster, PALE, 0, -0.1, 0, 1.3, 0.5, 1.3); f.pole(T.metal, STEEL, 0, 0.4, 0, 0.5, 9.8); f.pole(T.metal, STEEL, 0, 10.2, 0, 0.38, 10.8);
      for (let h = 1; h < 20.6; h += 0.6) f.add('box', T.metal, GREY, 0, h, -0.42, 0.4, 0.03, 0.03); for (const u of [-0.2, 0.2]) f.add('box', T.metal, GREY, u, 0.6, -0.42, 0.03, 20.4, 0.03);
      f.block(T.metal, 0x6f787f, 0, 21, 0, 2.6, 0.08, 1.7); for (const v of [-0.82, 0.82]) f.rail(T.metal, STEEL, [-1.27, v], [1.27, v], 21.08, 1); f.rail(T.metal, STEEL, [1.27, -0.82], [1.27, 0.82], 21.08, 1);
      for (let r = 0; r < 2; r++) for (let u = -2; u <= 2; u++) { f.add('box', T.metal, DARK, u * 0.62, 22.3 + r * 0.62, 0.9, 0.52, 0.5, 0.2, 0.35); f.add('box', T.glow, 0xfdfdf4, u * 0.62, 22.33 + r * 0.62, 1.0, 0.44, 0.42, 0.03, 0.35); }
      for (const u of [-1.2, 1.2]) f.add('box', T.metal, DARK, u, 21.08, 0.8, 0.07, 2.4, 0.07); for (const h of [22.4, 23.05]) f.add('box', T.metal, DARK, 0, h, 0.8, 2.9, 0.06, 0.06); f.solid(0, 22.2, 0.92, 3.1, 1.3, 0.3);
    }, 300, false, s => { s.add('box', T.metal, STEEL, x, 0, z, 0.45, 21.2, 0.45); s.add('box', T.metal, 0x8f989c, x, 21, z, 3, 2.4, 1.6, 0, yaw); });
    if (i !== 5 && i !== 7) spots.cameras.push([x - 1.05 * cos(yaw), 21.08, z + 1.05 * sin(yaw), yaw - PI / 2]);
  }
  const tv = (x, z, yaw) => {
    put(x, z, s => {
      const f = frame(s, x, 0, z, yaw), high = 5;
      for (const u of [-1.1, 1.1]) for (const v of [-1.1, 1.1]) f.pole(T.metal, STEEL, u, 0, v, 0.07, high + 1.05);
      for (let k = 0; k < 2; k++) for (const e of [-1.1, 1.1]) { const a = k * 2.4 + 0.1; f.beam(T.metal, GREY, [-1.1, a, e], [1.1, a + 2.3, e], 0.045); f.beam(T.metal, GREY, [e, a, -1.1], [e, a + 2.3, 1.1], 0.045); for (const [p, q] of [[[-1.1, e], [1.1, e]], [[e, -1.1], [e, 1.1]]]) f.beam(T.metal, STEEL, [p[0], a + 2.35, p[1]], [q[0], a + 2.35, q[1]], 0.05); }
      f.block(T.wood, 0xa58a62, 0, high - 0.07, 0, 2.3, 0.07, 2.3); f.rail(T.metal, STEEL, [-1.1, 1.1], [1.1, 1.1], high); for (const u of [-1.1, 1.1]) f.rail(T.metal, STEEL, [u, -1.1], [u, 1.1], high);
      f.add('box', T.fabric, NAVY, 0, high + 0.05, 1.14, 2.2, 0.9, 0.02); for (let h = 0.3; h < high; h += 0.35) f.add('box', T.metal, GREY, 0.6, h, -1.16, 0.5, 0.03, 0.03); for (const u of [0.36, 0.84]) f.add('box', T.metal, GREY, u, 0, -1.16, 0.035, high + 0.9, 0.035);
      for (const [u, v] of [[0, 0.75], [-0.3, 0.25], [0.3, 0.25]]) f.beam(T.metal, DARK, [u, high, v], [0, high + 1.25, 0.42], 0.035);
      f.add('box', T.plain, 0x33383c, 0, high + 1.25, 0.35, 0.26, 0.32, 0.6); f.add('cyl', T.plain, BLACK, 0, high + 1.41, 0.65, 0.22, 0.45, 0.22, PI / 2); f.add('box', T.plain, BLACK, 0.18, high + 1.45, 0.05, 0.16, 0.12, 0.2); f.solid(0, high, 0.42, 0.4, 1.55, 0.8);
    }, 130);
    person(x - 0.42 * sin(yaw), 5, z - 0.42 * cos(yaw), 'work', yaw);
  };
  tv(262, -466, 0.5); tv(425, -441.5, 0.9);
  const screen = (x, z, yaw) => {
    const w = 9.6, h = 5.4, y = 4.6; screens.push({ x: x + sin(yaw) * 0.42, y: y + h / 2, z: z + cos(yaw) * 0.42, w, h, yaw });
    put(x, z, s => {
      const f = frame(s, x, 0, z, yaw); f.block(T.metal, BLACK, 0, y - 0.25, 0, w + 0.5, h + 0.5, 0.8); f.block(T.plaster, PALE, 0, 0, -0.4, w * 0.8, 0.4, 2.2);
      for (const u of [-3.2, 3.2]) { f.pole(T.metal, NAVY, u, 0.4, 0, 0.4, y - 0.65); f.beam(T.metal, NAVY, [u, 0.4, -1.3], [u, y + 1.5, -0.4], 0.14); } for (let i = 0; i < 6; i++) f.add('box', T.metal, GREY, -4 + i * 1.6, y + 0.2, -0.43, 1.2, h - 0.6, 0.06);
    }, 300, false, s => { s.add('box', T.metal, BLACK, x, y - 0.25, z, w + 0.5, h + 0.5, 0.8, 0, yaw); s.add('box', T.metal, NAVY, x, 0, z, 6.8, y, 0.4, 0, yaw); s.add('box', T.metal, NAVY, x, y + h + 0.25, z, 6.6, 1.4, 0.3, 0, yaw); });
    word(NAME, NAVY, WHITE, x + sin(yaw) * 0.43, y + h + 0.95, z + cos(yaw) * 0.43, 6.4, 1.2, yaw); put(x, z, s => frame(s, x, 0, z, yaw).block(T.metal, NAVY, 0, y + h + 0.25, 0.3, 6.6, 1.4, 0.2), 300);
  };
  screen(394, -399, atan2(-92, -52)); screen(386, -464, PI);

  // ---- The race car: 5.2 m long, looks to +z. Rows for the straight parts, skins for the bodywork; the wheels are apart because they turn ----
  const TEAMS = [[NAVY, YELLOW, WHITE], [WHITE, GREEN, BLACK], [BLACK, 0xc9a24a, WHITE], [SKY, WHITE, NAVY], [0x5b3f8c, WHITE, YELLOW]], DUCKRED = [0xe01b22, WHITE, WHITE];
  const WHEELS = [[0.79, 1.62, 0.3], [-0.79, 1.62, 0.3], [0.77, -1.5, 0.38], [-0.77, -1.5, 0.38]], TYRE = 0.34; // u, v, width
  const DIGITS = ['abcdef', 'bc', 'abged', 'abgcd', 'fgbc', 'afgcd', 'afgedc', 'abc', 'abcdefg', 'abcdfg'], PARTS = { a: [0, 1, 1, 0], b: [0.5, 0.5, 0, 1], c: [0.5, -0.5, 0, 1], d: [0, -1, 1, 0], e: [-0.5, -0.5, 0, 1], f: [-0.5, 0.5, 0, 1], g: [0, 0, 1, 0] };
  function racer([main, second, third], number, duck = false) {
    const rows = [], body = mesh(GLOSS), dark = mesh(T.metal), add = (...r) => rows.push(r), both = make => { make(1); make(-1); };
    const tub = [[2.5, 0.08, 0.2, 0.3], [2.3, 0.13, 0.18, 0.37], [1.8, 0.18, 0.17, 0.46], [1.2, 0.24, 0.15, 0.55], [0.65, 0.31, 0.13, 0.62], [0.3, 0.37, 0.12, 0.65], [-0.45, 0.4, 0.11, 0.66], [-0.75, 0.38, 0.11, 0.6]];
    skin(body, tub.map(([z, w, lo, hi]) => ring(14, t => [w * pow(cos(t), 0.6), (lo + hi) / 2 + (hi - lo) / 2 * pow(sin(t), 0.6), z])), (j, i) => i >= 3 && i <= 4 || j < 1 ? second : main);
    const cover = [[-0.42, 0.17, 0.5, 0.98], [-0.62, 0.21, 0.3, 0.99], [-1.05, 0.24, 0.12, 0.88], [-1.6, 0.17, 0.12, 0.66], [-2.15, 0.08, 0.16, 0.42]];
    skin(body, cover.map(([z, w, lo, hi]) => ring(12, t => [w * pow(cos(t), 0.7) * (1 - 0.45 * max(0, sin(t))), (lo + hi) / 2 + (hi - lo) / 2 * pow(sin(t), 0.8), z])), (j, i) => i === 3 ? second : main);
    both(e => skin(body, [[0.42, 0.18, 0.2, 0.5], [0.1, 0.24, 0.1, 0.53], [-0.6, 0.23, 0.09, 0.47], [-1.2, 0.13, 0.09, 0.32], [-1.5, 0.06, 0.1, 0.2]].map(([z, w, lo, hi]) => ring(10, t => [e * (0.36 + 0.24 * (z > -0.7 ? 1 : 0.7)) + w * pow(cos(t), 0.6), (lo + hi) / 2 + (hi - lo) / 2 * pow(sin(t), 0.6), z])), (j, i) => i === 2 || i === 3 ? third : main));
    both(e => add('soft', T.plain, BLACK, e * 0.59, 0.24, 0.42, 0.28, 0.2, 0.03));
    add('soft', T.plain, BLACK, 0, 0.8, -0.415, 0.2, 0.15, 0.03); // the intake over the head
    add('box', T.metal, 0x1a1d20, 0, 0.05, -0.35, 1.3, 0.035, 2.9); add('box', T.wood, 0x3a3026, 0, 0.035, 0, 0.3, 0.02, 3.4); both(e => add('box', T.metal, 0x1a1d20, e * 0.3, 0.06, -2, 0.02, 0.2, 0.5));
    // Wings
    add('soft', GLOSS, second, 0, 0.12, 2.5, 1.86, 0.025, 0.32, -0.06); both(e => { add('soft', GLOSS, main, e * 0.56, 0.18, 2.36, 0.72, 0.02, 0.17, -0.3); add('soft', GLOSS, main, e * 0.6, 0.25, 2.26, 0.62, 0.02, 0.12, -0.5); add('box', T.paint, third, e * 0.93, 0.07, 2.4, 0.02, 0.24, 0.5); });
    add('soft', GLOSS, second, 0, 0.84, -2.32, 1.02, 0.03, 0.3, -0.12); add('soft', GLOSS, main, 0, 0.93, -2.47, 1.02, 0.025, 0.2, -0.45); add('soft', T.metal, 0x1a1d20, 0, 0.42, -2.3, 0.9, 0.025, 0.2, -0.15); both(e => add('box', GLOSS, main, e * 0.52, 0.4, -2.36, 0.022, 0.64, 0.5)); add('box', T.metal, 0x1a1d20, 0, 0.3, -2.25, 0.03, 0.56, 0.18);
    add('soft', T.glow, 0xdff2ff, 0, 0.26, -2.23, 0.09, 0.12, 0.03);
    // Arms from the wheels to the body, the hoop over the driver, mirrors
    for (const [u, v] of WHEELS) { const e = sign(u), front = v > 0, x = e * (front ? 0.2 : 0.14); for (const [dz, h, h1] of [[0.3, 0.24, 0.2], [-0.3, 0.24, 0.2], [0.24, 0.44, 0.4], [-0.24, 0.44, 0.38]]) bar(dark, [[x, h1, v + dz], [e * 0.66, h, v]], 0.028, 0x202326, 3); bar(dark, [[x, front ? 0.44 : 0.42, v - 0.05], [e * 0.64, 0.2, v]], 0.026, 0x202326, 3); }
    bar(dark, [[0, 0.62, 0.42], [0, 0.82, 0.28], [0, 0.9, 0.16]], 0.05, 0x202326, 5); both(e => bar(dark, [[0, 0.9, 0.16], [e * 0.2, 0.92, 0.04], [e * 0.29, 0.91, -0.2], [e * 0.27, 0.8, -0.42], [e * 0.24, 0.64, -0.5]], 0.05, duck ? main : 0x202326, 5));
    both(e => { add('soft', GLOSS, main, e * 0.5, 0.62, 0.3, 0.17, 0.09, 0.08); add('box', T.metal, 0x202326, e * 0.4, 0.64, 0.3, 0.18, 0.015, 0.03); });
    // The driver
    add('soft', T.plain, 0x0c0d0e, 0, 0.55, -0.02, 0.5, 0.125, 0.86); add('soft', T.fabric, 0x2a2d31, 0, 0.62, -0.34, 0.34, 0.22, 0.12); add('cyl', T.plain, BLACK, 0, 0.62, 0.27, 0.26, 0.03, 0.26, 1.1);
    if (duck) {
      add('ball', T.fabric, 0xf6d13b, 0, 0.5, -0.12, 0.42, 0.4, 0.46); add('ball', T.fabric, 0xf6d13b, 0, 0.8, -0.08, 0.32, 0.32, 0.34); add('soft', T.plain, 0xf08a1d, 0, 0.88, 0.14, 0.15, 0.04, 0.24, 0.1); add('soft', T.plain, 0xd87812, 0, 0.85, 0.13, 0.12, 0.03, 0.18);
      add('ball', T.paint, WHITE, 0, 0.88, -0.12, 0.37, 0.3, 0.39); add('box', T.paint, NAVY, 0, 1.172, -0.12, 0.08, 0.02, 0.26); both(e => { add('ball', T.plain, 0x0a0a0a, e * 0.1, 0.93, 0.055, 0.05, 0.06, 0.05); add('ball', T.fabric, 0xe0b424, e * 0.22, 0.6, 0.05, 0.12, 0.1, 0.4, 0.3); });
    } else {
      add('soft', T.fabric, third, 0, 0.56, -0.14, 0.44, 0.16, 0.26); add('ball', T.paint, number % 2 ? third : second, 0, 0.67, -0.1, 0.27, 0.29, 0.31); add('ball', T.plain, 0x14181c, 0, 0.75, -0.045, 0.235, 0.13, 0.25); add('box', T.paint, number % 2 ? second : third, 0, 0.945, -0.12, 0.06, 0.02, 0.2);
    }
    // Numbers on white plates: on the nose and on both sides of the engine cover
    const text = String(number), plate = (u, h, v, rx, ry, size) => {
      const m = text.length, place = (a, b, d) => { const y = b * cos(rx) - d * sin(rx), z = b * sin(rx) + d * cos(rx); return [u + a * cos(ry) + z * sin(ry), h + y, v - a * sin(ry) + z * cos(ry)]; };
      const flat = (colour, a, b, w, l, d) => { const [x, y, z] = place(a, b, d), k = l / 2; add('box', T.paint, colour, x, y - k, z, w, l, 0.006, rx, ry); };
      flat(WHITE, 0, 0, size * (0.6 + 0.55 * m), size * 1.5, 0); [...text].forEach((c, i) => { for (const p of DIGITS[c]) { const [a, b, w, l] = PARTS[p]; flat(BLACK, (i - (m - 1) / 2) * size * 0.62 + a * size * 0.4, b * size * 0.48, w ? size * 0.4 : size * 0.12, l ? size * 0.46 : size * 0.12, 0.005); } });
    };
    plate(0, 0.545, 1.35, -1.41, 0, 0.17); both(e => plate(e * 0.238, 0.56, -1.0, -0.2, e * PI / 2, 0.2));
    return { rows, skins: [body, dark] };
  }
  const garaged = TEAMS.map((_, i) => () => (garaged[i] = (c => () => c)(racer(TEAMS[i], i * 2 + 1)))()); // built when the first garage needs one
  function park(s, i, x, y, z, yaw, wheels = 4) { // a race car that stands in a garage or a tent
    const { rows, skins } = garaged[i](), f = frame(s, x, y, z, yaw), c = cos(yaw), n = sin(yaw);
    for (const r of rows) f.add(...r);
    for (const [u, v, w] of WHEELS.slice(0, wheels)) { f.add('cyl', T.fabric, 0x1b1c1e, u, TYRE - w / 2, v, TYRE * 2, w, TYRE * 2, 0, 0, PI / 2); f.add('cyl', T.metal, STEEL, u + sign(u) * 0.01, TYRE - w / 2, v, 0.4, w, 0.4, 0, 0, PI / 2); }
    finish(s, ...skins.map(m => { const o = mesh(m.layer); o.c = m.c; o.i = m.i; for (let k = 0; k < m.p.length; k += 3) { o.p.push(x + m.p[k] * c + m.p[k + 2] * n, y + m.p[k + 1], z + m.p[k + 2] * c - m.p[k] * n); o.n.push(m.n[k] * c + m.n[k + 2] * n, m.n[k + 1], m.n[k + 2] * c - m.n[k] * n); } return o; }));
    f.solid(0, 0.05, 0, 1.2, 0.6, 5); f.solid(0, 0.6, -0.4, 0.6, 0.38, 1.1); f.solid(0, 0.4, -2.36, 1.06, 0.65, 0.5);
  }
  function saloon(s, x, z, yaw, colour, y = 0.05) {
    const f = frame(s, x, y, z, yaw);
    f.add('body', GLOSS, colour, 0, -0.5, 0, 1, 1, 1); f.add('cabin', T.metal, 0x10161b, 0, -0.5, 0, 1, 1, 1); f.add('soft', GLOSS, colour, 0, 1.425, -0.43, 1.42, 0.05, 1.3);
    for (const v of [-1.32, 1.36]) for (const u of [-1, 1]) { f.add('cyl', T.fabric, 0x1b1c1e, u * 0.81, 0.21, v, 0.66, 0.24, 0.66, 0, 0, PI / 2); f.add('cyl', T.metal, STEEL, u * 0.83, 0.22, v, 0.4, 0.22, 0.4, 0, 0, PI / 2); }
    for (const u of [-0.62, 0.62]) { f.add('soft', T.plain, WHITE, u, 0.555, 2.17, 0.4, 0.13, 0.1); f.add('soft', T.plain, 0x701818, u, 0.675, -2.17, 0.38, 0.13, 0.08); }
    f.solid(0, 0.15, 0, 1.75, 0.8, 4.3); f.solid(0, 0.95, -0.4, 1.5, 0.5, 2.4); return f;
  }
  const van = (s, x, z, yaw, colour, y = 0.05) => {
    const f = frame(s, x, y, z, yaw); f.add('van', GLOSS, colour, 0, -0.03, 0, 1, 1, 1); f.add('box', T.metal, 0x10161b, 0, 1.3, 1.52, 1.62, 0.55, 0.06, -0.6); for (const u of [-0.955, 0.955]) { f.add('box', T.metal, 0x10161b, u, 1.25, 0.75, 0.02, 0.5, 0.9); f.add('box', T.metal, 0x10161b, u, 1.3, -1.1, 0.02, 0.45, 1.6); }
    for (const v of [-1.45, 1.5]) for (const u of [-1, 1]) { f.add('cyl', T.fabric, 0x1b1c1e, u * 0.85, 0.22, v, 0.68, 0.24, 0.68, 0, 0, PI / 2); f.add('cyl', T.metal, STEEL, u * 0.87, 0.23, v, 0.4, 0.22, 0.4, 0, 0, PI / 2); }
    for (const u of [-0.72, 0.72]) f.add('soft', T.plain, WHITE, u, 0.68, 2.3, 0.3, 0.18, 0.1); f.solid(0, 0.15, 0, 1.85, 1.9, 4.5); return f;
  };

  // ---- The pit building: eight garages, over them the lounge and the race control, on top a terrace ----
  const PB = { x0: 264, x1: 340, z0: -407.5, z1: -390, up: 4.2, top: 7.6, well: [336.1, -402] }, WELL = [336.1, 339.9, -402, -397.24], bay = i => PB.x0 + i * 7;
  insides.push({ x: 302, z: -398.75, w: 37.9, l: 8.7, lo: 0, hi: 3.95 }, { x: 302, z: -398.75, w: 37.9, l: 8.7, lo: 4.1, hi: 7.4 });
  const middle = [];
  for (const [from, to] of [[264, 292], [292, 320], [320, 340]]) middle.push(chunk((from + to) / 2, 2, -399, 19, 300, () => { // ground floor
    const s = sheet(), f = world(s), wall = 0xe4e6e6, bays = range(8).map(bay).filter(x => x >= from && x < to);
    f.block(T.plaster, 0xb9bfc0, (from + to) / 2, -0.15, -398.75, to - from + 0.2, 0.19, 17.6);
    const a = max(from, 264.16), b = min(to, 339.84); f.add('box', T.floor, 0xb9bfc0, (a + b) / 2, -0.05, -398.75, b - a, 0.1, 17.18); f.plate(T.plaster, WHITE, a, b, -407.34, -390.16, 3.87, 0.03, to === 340 ? WELL : null); // corners inside the lamp-lit box: the light of the meadow must not reach the ceiling
    f.wall(T.plaster, WHITE, [from, PB.z0], [to, PB.z0], 0.05, 3.85, bays.length ? bays.map(x => [x - from + 0.35, x - from + 6.65, 0, 3.4]) : [[1.2, 5.2, 0.9, 3], [7.4, 10, 0, 2.6], [12.2, 18.8, 0.9, 3]], 0.3);
    f.wall(T.plaster, WHITE, [from, PB.z1], [to, PB.z1], 0.05, 3.85, bays.length ? bays.map(x => [x - from + 2.1, x - from + 4.9, 0, 2.8]) : [[4, 6.4, 0, 2.6], [9, 14, 0.9, 2.8]], 0.3);
    if (from === 264) f.wall(T.plaster, WHITE, [from, PB.z0], [from, PB.z1], 0.05, 3.85, [[7.2, 9.8, 1.2, 2.8]], 0.3); if (to === 340) f.wall(T.plaster, WHITE, [to, PB.z0], [to, PB.z1], 0.05, 3.85, [[1.2, 4.4, 0.9, 3]], 0.3);
    for (const x of bays) f.wall(T.plaster, wall, [x + 7, PB.z0 + 0.15], [x + 7, PB.z1 - 0.15], 0.05, 3.85, [[13.9, 15.1, 0, 2.2]], 0.2);
    if (from === 264) f.glass(264, 1.25, -399, 0.04, 1.6, 2.6);
    if (!bays.length) { f.glass(323.2, 0.95, PB.z0, 4, 2.1, 0.04); f.glass(335.5, 0.95, PB.z0, 6.6, 2.1, 0.04); f.glass(340, 0.95, -404.7, 0.04, 2.1, 3.2); f.glass(331.5, 0.95, PB.z1, 5, 1.9, 0.04); }
    // Shutters rolled up, numbers, the fascia
    for (const x of bays) { f.add('cyl', T.metal, STEEL, x + 3.5, 0.32, PB.z0 + 0.42, 0.34, 6.3, 0.34, 0, 0, PI / 2); for (const e of [0.35, 6.65]) f.add('box', T.metal, GREY, x + e, 0.05, PB.z0 - 0.17, 0.1, 3.5, 0.06); f.add('box', T.metal, GREY, x + 3.5, 3.45, PB.z0 - 0.17, 6.4, 0.08, 0.06); }
    if (to === 340) f.stairs(PB.well[0], PB.well[1], 0.05, 4.15, T.plain, 0xc9c8c2);
    return s;
  }));
  for (let i = 0; i < 8; i++) { word(String(i + 1), i % 2 ? NAVY : YELLOW, i % 2 ? WHITE : BLACK, bay(i) + 0.95, 3.72, PB.z0 - 0.17, 0.62, 0.36, PI); }
  for (const [from, to] of [[264, 306], [306, 340]]) middle.push(chunk((from + to) / 2, 6, -399, 24, 300, () => { // the floor above, and the roof
    const s = sheet(), f = world(s), hall = to === 340, z0 = -409.6, mid = (from + to) / 2, hole = hall ? WELL : null;
    f.plate(T.plaster, 0xeceeed, from, to, z0, PB.z1 + 0.15, 3.9, 0.3, hole); f.plate(T.plaster, 0xeceeed, from, to, z0 - 0.4, PB.z1 + 0.4, 7.3, 0.3, hole);
    const a = max(from, 264.16), b = min(to, 339.84); f.plate(T.plaster, WHITE, a, b, -407.34, -390.16, 7.27, 0.03, hole); f.add('box', T.wood, 0xc4a27a, (a + min(to, 328)) / 2, 4.2, -398.75, min(to, 328) - a - 0.02, 0.012, 17.18); if (hall) for (const [a, b, c, d] of [[328, 336.05, -407.34, -390.16], [336.05, 339.84, -407.34, -402.02], [336.05, 339.84, -397.2, -390.16]]) f.add('box', T.tile, 0xd8d6ce, (a + b) / 2, 4.2, (c + d) / 2, b - a, 0.012, d - c);
    // Front: panes in slim frames, every third one is open towards the balcony
    for (let x = from; x < to - 0.1; x += 3.5) {
      const w = min(3.5, to - x), n = round((x - 264) / 3.5), open = n % 3 === 1; f.block(T.metal, DARK, x, 4.2, PB.z0, 0.12, 3.1, 0.16); f.add('box', T.metal, DARK, x + w / 2, 4.21, PB.z0, w, 0.08, 0.12); f.add('box', T.metal, DARK, x + w / 2, 7.22, PB.z0, w, 0.08, 0.14);
      if (open) { f.add('box', T.metal, DARK, x + w / 2, 4.22, PB.z0, 0.06, 3, 0.1); f.solid(x + w / 4, 4.2, PB.z0, w / 2 - 0.1, 3.1, 0.05); f.pane(T.plain, GLASS, x + w / 4, 4.3, PB.z0, w / 2 - 0.1, 2.9, 0.03); } else f.glass(x + w / 2, 4.3, PB.z0, w - 0.12, 2.9, 0.04);
    }
    const holes = []; for (let x = 1; x < to - from - 2.6; x += 3.5) holes.push([x, x + 2.4, 0.9, 2.5]);
    f.wall(T.plaster, WHITE, [from, PB.z1], [to, PB.z1], 4.2, 3.1, holes, 0.3); holes.forEach(([a, b], n) => { f.add('box', T.metal, GREY, from + (a + b) / 2, 5.07, PB.z1 + 0.18, b - a + 0.1, 0.04, 0.14); if (n % 4 !== 2) f.glass(from + (a + b) / 2, 5.1, PB.z1, b - a, 1.6, 0.04); });
    const end = hall ? to : from; f.wall(T.plaster, WHITE, [end, PB.z0], [end, PB.z1], 4.2, 3.1, hall ? [[1, 5, 0.9, 2.6]] : [[1, 4.4, 0.1, 2.8], [7, 10.4, 0.9, 2.6]], 0.3); if (hall) f.glass(end, 5.1, -404.5, 0.04, 1.7, 4); else { f.glass(end, 4.3, -404.8, 0.04, 2.7, 3.4); f.glass(end, 5.1, -398.8, 0.04, 1.7, 3.4); }
    f.rail(T.metal, STEEL, [from + 0.05, z0 + 0.08], [to - 0.05, z0 + 0.08], 4.2, 1.05, true); f.rail(T.metal, STEEL, [end + (hall ? -0.06 : 0.06), z0 + 0.1], [end + (hall ? -0.06 : 0.06), PB.z0 - 0.1], 4.2, 1.05, true);
    if (hall) {
      f.wall(T.plaster, 0xeceae4, [306, PB.z0], [306, PB.z1], 4.2, 3.1, [[14.9, 16.2, 0, 2.2]], 0.15); f.wall(T.plaster, 0xeceae4, [328, PB.z0], [328, PB.z1], 4.2, 3.1, [[14.9, 16.2, 0, 2.2]], 0.15);
      f.wall(T.plaster, 0xeceae4, [306, -393.2], [328, -393.2], 4.2, 3.1, [[3, 4.2, 0, 2.2], [6, 12, 0.9, 2.4], [17, 18.2, 0, 2.2]], 0.12); f.glass(315, 5.1, -393.2, 6, 1.5, 0.03);
      f.stairs(PB.well[0], PB.well[1], 4.2, 3.4, T.plain, 0xc9c8c2); f.rail(T.metal, STEEL, [336.05, -402], [336.05, -397.2], 4.2); f.rail(T.metal, STEEL, [336.05, -397.18], [339.8, -397.18], 4.2);
      f.wall(T.plaster, WHITE, [336, -404], [340, -404], 7.6, 2.5, [[1.6, 3.2, 0, 2.15]], 0.15); f.wall(T.plaster, WHITE, [336, -397.1], [340, -397.1], 7.6, 2.5, [], 0.15); f.wall(T.plaster, WHITE, [336, -404], [336, -397.1], 7.6, 2.5, [], 0.15); f.wall(T.plaster, WHITE, [340, -404], [340, -397.1], 7.6, 2.5, [[2, 5, 0.9, 2]], 0.15); f.glass(340, 8.5, -400.5, 0.03, 1.1, 3); f.block(T.metal, DARK, 338, 10.1, -400.55, 4.5, 0.12, 7.4); f.lamp(338, 10.08, -403, 1);
    }
    f.add('box', T.floor, 0xa9aba6, mid - (hall ? 2.1 : 0), 7.6, -400, to - from - (hall ? 4.4 : 0.1), 0.012, 19.6);
    for (const z of [z0 - 0.3, PB.z1 + 0.3]) f.rail(T.metal, STEEL, [from + 0.05, z], [to - 0.05, z], 7.6, 1.05, true); f.rail(T.metal, STEEL, [end + (hall ? -0.06 : 0.06), z0 - 0.25], [end + (hall ? -0.06 : 0.06), PB.z1 + 0.25], 7.6, 1.05, true);
    f.add('box', T.paint, NAVY, mid, 7.12, z0 - 0.42, to - from, 0.62, 0.05); f.add('box', T.paint, YELLOW, mid, 7.02, z0 - 0.42, to - from, 0.1, 0.06); f.add('box', T.paint, NAVY, mid, 7.12, PB.z1 + 0.42, to - from, 0.62, 0.05); f.add('box', T.paint, WHITE, mid, 3.75, z0 - 0.02, to - from, 0.55, 0.05); f.add('box', T.paint, NAVY, mid, 3.82, PB.z1 + 0.2, to - from, 0.42, 0.06);
    return s;
  }));
  for (const [i, x] of [275, 302, 329].entries()) { word(NAME, NAVY, i % 2 ? YELLOW : WHITE, x, 7.43, PB.z0 - 2.548, 7, 0.52, PI); word(NAME, NAVY, WHITE, x, 7.43, PB.z1 + 0.448, 7, 0.52, 0); }
  for (let i = 0; i < 9; i++) word(...ADS[(i * 3 + 1) % ADS.length], 268 + i * 8.4, 4.02, PB.z0 - 2.15, 5.4, 0.5, PI);
  distant(302, 4, -399, 42, middle, () => {
    const s = sheet(), a = (tex, colour, ...r) => s.add('box', tex, colour, ...r);
    for (let i = 0; i <= 8; i++) a(T.plaster, WHITE, bay(i), 0, -398.8, 0.7, 3.9, 17.4); a(T.plaster, WHITE, 330, 0, -398.8, 20, 3.9, 17.4); a(T.plaster, 0x4a4f54, 292, 0, -396, 55, 3.6, 11); a(T.plaster, 0xdadcdb, 302, 3.8, -399.6, 76, 0.6, 19.8);
    a(T.metal, 0x5d7887, 302, 4.4, -399, 75.4, 2.8, 16.8); for (let x = 264; x < 340; x += 7) a(T.metal, DARK, x, 4.4, -407.4, 0.16, 2.8, 0.2); a(T.paint, NAVY, 302, 7.1, -399.8, 76.2, 0.62, 20.7); a(T.floor, 0xa9aba6, 302, 7.6, -399.8, 75.6, 0.1, 20); a(T.plaster, WHITE, 338, 7.6, -400.5, 4, 2.6, 7);
    return s;
  });

  // What is in the garages
  const cabinet = (f, u, v, colour, yaw = 0) => { f.block(T.paint, colour, u, 0.12, v, 0.9, 0.85, 0.5); f.add('box', T.metal, DARK, u, 0.97, v, 0.94, 0.04, 0.54); for (let k = 0; k < 5; k++) f.add('box', T.metal, STEEL, u, 0.24 + k * 0.15, v + (yaw ? -0.26 : 0.26), 0.74, 0.02, 0.02); for (const e of [-0.36, 0.36]) f.add('cyl', T.fabric, BLACK, u + e, 0, v, 0.1, 0.12, 0.1); };
  const tyres = (f, u, v, n, blanket) => { for (let k = 0; k < n; k++) { f.add('cyl', T.fabric, blanket ?? 0x1d1e20, u, 0.02 + k * 0.33, v, 0.7, 0.31, 0.7); f.add('cyl', T.metal, STEEL, u, 0.05 + k * 0.33, v, 0.4, 0.285, 0.4); } f.solid(u, 0, v, 0.6, n * 0.33, 0.6); };
  const rack = (f, u, v, long) => { for (const h of [0.35, 1.15, 1.95]) for (const d of [-0.2, 0.2]) f.add('cyl', T.metal, GREY, u + d, h - long / 2, v, 0.04, long, 0.04, PI / 2); for (const e of [-1, 1]) for (const d of [-0.3, 0.3]) f.add('box', T.metal, GREY, u + d, 0, v + e * long / 2, 0.05, 2.5, 0.05); for (const h of [0.35, 1.15, 1.95]) for (let k = 0; k < floor(long / 0.4); k++) { f.add('cyl', T.fabric, 0x1d1e20, u, h + 0.22, v - long / 2 + 0.24 + k * 0.4, 0.66, 0.3, 0.66, PI / 2); f.add('cyl', T.metal, STEEL, u, h + 0.22, v - long / 2 + 0.24 + k * 0.4, 0.38, 0.31, 0.38, PI / 2); } f.solid(u, 0, v, 0.68, 2.5, long); };
  const LODGERS = [0, 1, 'tyres', 2, 'check', 3, 4, 'safety'], own = i => typeof LODGERS[i] === 'number';
  for (let i = 0; i < 8; i++) chunk(bay(i) + 3.5, 1.5, -399, 10, i % 3 ? 75 : 85, () => {
    const s = sheet(), who = LODGERS[i], team = own(i) ? TEAMS[who] : [GREY, YELLOW, WHITE], tint = team[0] === WHITE ? team[1] : team[0], f = frame(s, bay(i) + 3.5, 0.05, -398.75, PI), r = rng(i + 5); // v forward is towards the track
    for (const u of [-3.05, 3.05]) { f.add('box', T.paint, tint, u * 1.1, 0.001, 1, 0.02, 2.6, 13); s.mark(T.paint, tint, bay(i) + 3.5 + u * 0.93, 0.05, -399.5, 0.12, 0.01, 15); }
    f.add('box', T.paint, tint, 0, 2.95, -8.5, 6.6, 0.7, 0.04);
    for (const u of [-2, 0, 2]) f.lamp(u, 3.75, 0, 0.3, 13);
    f.add('box', T.metal, STEEL, 0, 3.1, 1.6, 5.4, 0.08, 0.08); for (const u of [-2.6, 2.6]) f.add('box', T.metal, STEEL, u, 3.1, 1.6, 0.05, 0.75, 0.05); for (const u of [-1.3, 1.3]) { f.add('cyl', T.fabric, YELLOW, u, 2.2, 1.6, 0.03, 0.9, 0.03); f.add('cyl', T.fabric, YELLOW, u, 2.85, 1.55, 0.3, 0.2, 0.3, PI / 2); }
    if (own(i)) {
      park(s, who, bay(i) + 3.5, 0.05, -401.3, PI, who === 1 ? 2 : 4); if (who === 1) { for (const e of [-0.5, 0.5]) f.block(T.metal, YELLOW, e * 0.6, 0, 1.05, 0.12, 0.1, 0.3); tyres(f, 1.9, 1.2, 2); }
      for (const e of [-1, 1]) { cabinet(f, e * 2.9, -1.6, tint, 0); cabinet(f, e * 2.9, -2.7, tint, 0); }
      f.block(T.wood, 0x9a7a56, 1.95, 0.82, -7.9, 2.5, 0.06, 0.7); for (const u of [0.8, 3.1]) f.add('box', T.metal, DARK, u, 0, -7.9, 0.06, 0.82, 0.6); for (let k = 0; k < 4; k++) f.add('soft', T.paint, k % 2 ? tint : STEEL, 1.1 + k * 0.5, 0.88, -7.9, 0.3, 0.16, 0.22); f.block(T.metal, DARK, 1.95, 1.5, -8.42, 2.2, 0.9, 0.05); for (let k = 0; k < 7; k++) f.add('box', T.metal, STEEL, 1.1 + k * 0.28, 1.65, -8.38, 0.04, 0.3 + r() * 0.3, 0.02);
      tyres(f, -2.9, -4.2, 4, tint); tyres(f, -2.9, -5, 4, tint); tyres(f, 2.9, -4.3, 3);
      f.block(T.metal, DARK, -2.95, 0, 3.6, 0.6, 1.05, 1.5); for (const v of [3.2, 4]) { f.add('box', T.plain, BLACK, -2.95, 1.1, v, 0.06, 0.4, 0.66); f.add('box', T.glow, v < 3.5 ? 0x9fd0e8 : 0xa8e0b0, -2.915, 1.13, v, 0.012, 0.33, 0.58); }
      f.add('cyl', T.metal, STEEL, 2.95, 0, 4.4, 0.24, 1.4, 0.24); f.add('cyl', T.metal, 0x3d6fa8, 2.95, 0, 4.75, 0.24, 1.4, 0.24); f.solid(2.95, 0, 4.55, 0.3, 1.5, 0.7); f.add('box', T.metal, STEEL, 0.9, 0.06, 4.6, 0.5, 0.08, 1.4); f.add('box', T.metal, STEEL, 0.9, 0.1, 5.3, 0.04, 0.8, 0.04, 0.3);
    } else if (who === 'tyres') {
      for (const u of [-2.85, 2.85]) { rack(f, u, 4.6, 4.8); rack(f, u, -0.9, 4.8); } f.block(T.metal, 0x4a5056, -0.4, 0, 1.6, 0.9, 1.05, 1.1); f.add('cyl', T.metal, STEEL, -0.4, 1.05, 1.6, 0.12, 0.5, 0.12); f.add('cyl', T.fabric, 0x1d1e20, -0.4, 1.3, 1.6, 0.68, 0.3, 0.68); tyres(f, 0.8, 3.2, 4); tyres(f, 0.8, 4.1, 3); tyres(f, -1, 5.2, 2);
    } else if (who === 'check') {
      f.block(T.metal, 0x5a646c, 0, 0, 2.2, 2.3, 0.22, 5.4); f.add('box', T.floor, 0x33383c, 0, 0.22, 2.2, 2.1, 0.012, 5.2); park(s, 2, bay(i) + 3.5, 0.285, -400.95, PI);
      for (const u of [-1.6, 1.6]) for (const v of [-0.6, 5]) f.pole(T.metal, YELLOW, u, 0, v, 0.08, 1.7); for (const u of [-1.6, 1.6]) f.add('box', T.metal, YELLOW, u, 1.66, 2.2, 0.06, 0.06, 5.6); f.add('box', T.metal, YELLOW, 0, 1.66, -0.6, 3.2, 0.06, 0.06);
      f.block(T.wood, 0x8b8f92, 2.5, 0.75, -4.4, 1.5, 0.05, 0.75); for (const u of [1.85, 3.15]) f.add('box', T.metal, DARK, u, 0, -4.4, 0.05, 0.75, 0.6); f.add('box', T.plain, BLACK, 2.5, 0.85, -4.55, 0.7, 0.42, 0.05); f.add('box', T.glow, 0xd0d8e8, 2.5, 0.88, -4.518, 0.62, 0.35, 0.012); cabinet(f, -2.7, -4.4, YELLOW);
    } else {
      const c = saloon(s, bay(i) + 3.5, -401.5, PI, YELLOW); c.add('box', T.metal, DARK, 0, 1.5, -0.4, 1.1, 0.05, 0.3); for (const u of [-0.4, 0, 0.4]) c.add('soft', T.glow, u ? 0xf4f0c0 : 0x80d8f0, u, 1.54, -0.4, 0.34, 0.12, 0.24); for (const u of [-0.905, 0.905]) c.add('box', T.paint, NAVY, u, 0.42, 0.1, 0.012, 0.2, 2);
      cabinet(f, -2.8, -3, YELLOW); f.block(T.metal, GREY, 2.9, 0, -3, 0.8, 1.9, 1.6); for (let k = 0; k < 6; k++) f.add('cone', T.plain, YELLOW, -2.7, k * 0.09, -5.2, 0.3, 0.5, 0.3); f.solid(-2.7, 0, -5.2, 0.3, 0.9, 0.3);
    }
    return s;
  }, true);
  for (const i of [0, 3, 5]) person(bay(i) + 5.4, 0.05, -400.4 + (i % 3), 'work', -PI / 2); spots.crates.push([bay(2) + 4.6, 0.05, -393.5], [bay(4) + 3.5, 0.05, -392.6], [bay(1) + 1.6, 0.05, -391.95], [bay(7) + 3.5, 0.05, -395]);

  // Upstairs: bar and sofas, the race control with its wall of monitors; in the hall a desk, the cup and the way up
  const chair = (f, u, v, yaw, colour) => { const c = cos(yaw), n = sin(yaw); f.add('soft', T.fabric, colour, u, 0.42, v, 0.46, 0.07, 0.46, 0, yaw); f.add('soft', T.fabric, colour, u - 0.21 * n, 0.5, v - 0.21 * c, 0.44, 0.45, 0.06, 0, yaw); f.add('cyl', T.metal, STEEL, u, 0, v, 0.06, 0.42, 0.06); f.add('cyl', T.metal, STEEL, u, 0, v, 0.42, 0.03, 0.42); };
  const table = (f, u, v, d = 0.8, h = 0.74) => { f.add('cyl', T.wood, 0xb98f62, u, h - 0.04, v, d, 0.04, d); f.add('cyl', T.metal, DARK, u, 0, v, 0.07, h - 0.04, 0.07); f.add('cyl', T.metal, DARK, u, 0, v, d * 0.55, 0.03, d * 0.55); f.solid(u, h - 0.08, v, d * 0.7, 0.08, d * 0.7); };
  const sofa = (f, u, v, long, yaw, colour) => { const g = frame(f.s, f.x + u, f.y, f.z + v, yaw); g.block(T.fabric, colour, 0, 0.1, 0, long, 0.32, 0.85); g.block(T.fabric, colour, 0, 0.42, -0.34, long, 0.42, 0.18); for (const e of [-1, 1]) g.add('soft', T.fabric, colour, e * (long / 2 - 0.09), 0.42, 0.05, 0.18, 0.18, 0.75); };
  const pot = (f, u, v, high = 1.5) => { f.add('cyl', T.plaster, WHITE, u, 0, v, 0.5, 0.5, 0.5); f.solid(u, 0, v, 0.4, 0.5, 0.4); for (let k = 0; k < 7; k++) { const a = k * 2.4, l = high * (0.6 + 0.4 * sin(k * 5) ** 2); f.add('soft', T.bark, 0x3f7a38, u + cos(a) * 0.12, 0.45, v + sin(a) * 0.12, 0.1, l, 0.03, 0.35, a); } };
  const floorUp = 4.212;
  chunk(275, 6, -399, 14, 85, () => {
    const s = sheet(), f = frame(s, 275, floorUp, -399); Object.assign(f, { s, x: 275, y: floorUp, z: -399 }); // u -11..10, v -8.5..9
    for (const v of [-5, 0, 5]) f.lamp(0, 3.04, v, 18, 0.25);
    f.block(T.wood, 0x6b4a30, 4, 0, 6.6, 9, 1.08, 0.6); f.add('box', T.tile, 0x22262a, 4, 1.08, 6.55, 9.2, 0.05, 0.8); f.block(T.wood, 0x6b4a30, 4, 0.9, 8.7, 8, 0.06, 0.32); f.add('box', T.wood, 0x6b4a30, 4, 1.7, 8.74, 8, 0.05, 0.26); f.add('box', T.wood, 0x6b4a30, 4, 2.2, 8.74, 8, 0.05, 0.26);
    const r = rng(9); for (const h of [0.96, 1.75, 2.25]) for (let k = 0; k < 22; k++) f.add('cyl', T.plain, [0x2f6b45, 0x7a5a2a, 0xd8d2c0, 0x3a5a8a][floor(r() * 4)], 0.3 + k * 0.35, h, 8.72, 0.075, 0.2 + r() * 0.12, 0.075);
    for (let k = 0; k < 6; k++) { f.add('cyl', T.fabric, NAVY, 0.4 + k * 1.45, 0.72, 5.6, 0.36, 0.06, 0.36); f.add('cyl', T.metal, STEEL, 0.4 + k * 1.45, 0, 5.6, 0.05, 0.72, 0.05); f.add('cyl', T.metal, STEEL, 0.4 + k * 1.45, 0, 5.6, 0.36, 0.02, 0.36); }
    for (const [u, v] of [[-8, -1], [-3.4, -1.5], [1.4, -1], [6.4, -1.5]]) { table(f, u, v, 1); for (let k = 0; k < 4; k++) { const a = k * PI / 2 + 0.5; chair(f, u + sin(a) * 0.95, v + cos(a) * 0.95, a + PI, k % 2 ? NAVY : 0xb9c2c8); } }
    for (const u of [-7.6, -1, 5.6]) sofa(f, u, -6.2, 3, PI, 0x39527a); for (const u of [-10.2, 9.2]) pot(f, u, 7.4, 1.6); return s;
  }, true);
  chunk(296, 6, -399, 13, 85, () => {
    const s = sheet(), f = Object.assign(frame(s, 296, floorUp, -399), { s, x: 296, y: floorUp, z: -399 }); // u -11..10
    for (const v of [-5, 0, 5]) f.lamp(0, 3.04, v, 18, 0.25);
    for (const u of [-6, 0]) sofa(f, u, -6.2, 3, PI, 0x39527a); sofa(f, -7, 6.6, 3.4, PI, 0x8a8f96); sofa(f, -7, 3.4, 3.4, 0, 0x8a8f96); f.block(T.wood, 0x8a6a48, -7, 0, 5, 1.6, 0.36, 0.8);
    for (const [u, v] of [[-7.5, -1.3], [-3, -1.6], [1.6, -1.2]]) { table(f, u, v, 1); for (let k = 0; k < 4; k++) { const a = k * PI / 2 + 0.2; chair(f, u + sin(a) * 0.95, v + cos(a) * 0.95, a + PI, k % 2 ? NAVY : 0xb9c2c8); } }
    // A pinball-sized race simulator and the cup cabinet
    f.block(T.paint, NAVY, 3.6, 0, 6.2, 0.8, 0.45, 1.6); chair(f, 3.6, 6.4, 0, YELLOW); f.block(T.metal, DARK, 3.6, 0.7, 7.7, 1.8, 0.75, 0.07); f.add('box', T.glow, 0x86b8dc, 3.6, 0.76, 7.655, 1.7, 0.63, 0.012); f.add('box', T.glow, 0x4a5058, 3.6, 0.76, 7.645, 0.9, 0.2, 0.012);
    f.block(T.wood, 0x5a4030, 9.4, 0, 2, 0.5, 0.9, 5); for (let k = 0; k < 5; k++) { f.add('cyl', T.metal, 0xe0b84a, 9.4, 0.9, k, 0.14, 0.04, 0.14); f.add('cone', T.metal, 0xe0b84a, 9.4, 0.94, k, 0.1, 0.14, 0.1); f.add('ball', T.metal, 0xe8c45a, 9.4, 1.02, k, 0.22, 0.26 + (k % 2) * 0.1, 0.22); }
    pot(f, -10.2, 0.2, 1.7); pot(f, 9.2, -6.8, 1.5); return s;
  }, true);
  chunk(317, 6, -399.5, 13, 85, () => {
    const s = sheet(), f = frame(s, 317, floorUp, -400); for (const v of [-3.4, 2.4]) f.lamp(0, 3.04, v, 18, 0.2); // u -11..11, v -7.5..6.8; the desks look at the track (-v)
    for (const [v, h] of [[-3.6, 0], [0.4, 0.3]]) {
      if (h) { f.block(T.wood, 0x4a4f55, 0, 0, v + 0.6, 17, h, 3.2); }
      f.block(T.wood, 0xb8bdc0, 0, h + 0.7, v, 15, 0.05, 0.85); for (let u = -7.3; u <= 7.4; u += 2.92) f.add('box', T.metal, DARK, u, h, v, 0.06, 0.7, 0.7);
      for (let k = 0; k < 10; k++) { const u = -6.75 + k * 1.5; f.add('box', T.plain, BLACK, u, h + 0.87, v - 0.22, 0.66, 0.4, 0.04); f.add('box', T.glow, [0x9fd0e8, 0xa8e0b0, 0xd8dce8, 0xe8d890][(k * 3 + (h ? 1 : 0)) % 4], u, h + 0.9, v - 0.195, 0.6, 0.34, 0.012); f.add('box', T.metal, DARK, u, h + 0.75, v - 0.24, 0.06, 0.14, 0.04); f.add('box', T.plain, 0x2a2d31, u, h + 0.75, v + 0.1, 0.42, 0.02, 0.15); if (k % 2 === 0) chair(Object.assign(frame(s, 317, floorUp + h, -400)), u + 0.2, v + 0.85, PI, 0x2f3a48); }
    }
    for (const u of [-9.6, 9.8]) pot(f, u, 5.6, 1.4);
    f.block(T.metal, DARK, 0, 2.2, 6.6, 5.6, 0.8, 0.06); for (let k = 0; k < 4; k++) f.add('box', T.glow, [0x9fd0e8, 0x50708a, 0xa8e0b0, 0xd8dce8][k], -2.05 + k * 1.37, 2.26, 6.555, 1.25, 0.68, 0.012); return s;
  }, true);
  chunk(331, 2, -399, 11, 80, () => {
    const s = sheet(), f = world(s); f.lamp(327, 3.85, -399, 8, 0.25); f.lamp(327, 3.85, -404, 8, 0.25);
    f.block(T.wood, 0x6b4a30, 326, 0.05, -396.5, 3.6, 1.05, 0.7); f.add('box', T.tile, 0x22262a, 326, 1.1, -396.5, 3.8, 0.05, 0.85); f.block(T.metal, DARK, 326.5, 1.15, -396.4, 0.5, 0.36, 0.05);
    f.block(T.plaster, WHITE, 330, 0.05, -401, 0.8, 1, 0.8); f.add('cyl', T.metal, 0xe0b84a, 330, 1.05, -401, 0.3, 0.06, 0.3); f.add('cone', T.metal, 0xe0b84a, 330, 1.1, -401, 0.2, 0.4, 0.2); f.add('ball', T.metal, 0xe8c45a, 330, 1.3, -401, 0.44, 0.56, 0.44); for (const e of [-0.26, 0.26]) f.add('soft', T.metal, 0xe0b84a, 330 + e, 1.45, -401, 0.05, 0.3, 0.05);
    pot({ add: (...a) => { a[4] += 0.05; f.add(...a); }, solid: (...a) => { a[1] += 0.05; f.solid(...a); } }, 321, -406.2); f.add('box', T.fabric, NAVY, 327.5, 0.05, -400.5, 7, 0.012, 9);
    sofa(Object.assign(f, { s, x: 0, y: 0.05, z: 0 }), 333, -393, 3, PI, 0x8a8f96); return s;
  }, true);
  chunk(297, 8.6, -399, 40, 170, () => { // the terrace
    const s = sheet(), f = Object.assign(frame(s, 0, 7.612, 0), { s, x: 0, y: 7.612, z: 0 });
    for (const [k, x] of [269, 277, 285, 293, 301, 309, 317, 325].entries()) for (const z of k % 2 ? [-395] : [-403.5, -393.8]) { table(f, x, z, 1); f.add('cyl', T.metal, STEEL, x, 0.7, z, 0.05, 1.75, 0.05); f.add('cone', T.fabric, k % 3 ? WHITE : NAVY, x, 2.15, z, 2.8, 0.5, 2.8); for (let i = 0; i < 3; i++) { const a = i * TAU / 3 + k; chair(f, x + sin(a) * 0.95, z + cos(a) * 0.95, a + PI, k % 2 ? 0x9aa6ae : NAVY); } }
    for (let x = 268; x < 333; x += 8) { f.block(T.wood, 0x7a5a3a, x, 0, -390.9, 3.4, 0.5, 0.6); for (let k = 0; k < 9; k++) f.add('ball', T.bark, k % 2 ? 0x3f7a38 : 0x55924a, x - 1.5 + k * 0.37, 0.35, -390.9, 0.5, 0.5 + (k % 3) * 0.12, 0.5); }
    for (const x of [288, 312]) { f.block(T.metal, 0xc4c9cc, x, 0, -399.4, 2.2, 1.1, 1.3); f.add('cyl', T.metal, DARK, x, 1.1, -399.4, 0.9, 0.06, 0.9); }
    return s;
  });
  person(279.4, floorUp, -393.6, 'talk', 0); person(277.9, floorUp, -391.6, 'stand', PI); person(311.5, floorUp, -402.6, 'stand', PI); person(320.5, floorUp, -402.7, 'phone', PI); person(281.6, 7.612, -407.2, 'look', PI);
  spots.crates.push([270.5, floorUp, -394.4], [312, floorUp, -396.4], [331, 7.612, -394.5], [331.5, floorUp, -395]);
  spots.cameras.push([339.4, 10.22, -397.1, 0.4], [263.85, 5.8, -396.95, -PI / 2, 1]);

  // ---- The stands. The audience are simple still figures out of six moulds, stamped into a mesh for every two bays ----
  const mould = build => { const m = mesh(T.fabric); build(m); return m; }, PART = { skin: 0, top: 1, legs: 2, hair: 3 };
  const sitter = (lean, left, right, turn = 0, long = false) => mould(m => { // looks to +z, y 0 is the seat
    const at = (h, z) => [0, h, z + h * lean], hands = (e, [elbow, hand]) => { const s = at(0.47, 0); bar(m, [[e * 0.19, s[1], s[2]], [e * elbow[0], elbow[1], elbow[2]], [e * hand[0], hand[1], hand[2]]], 0.085, j => j === 2 ? PART.skin : PART.top, 3, true); };
    skin(m, [[0, 0.15, 0.1], [0.28, 0.17, 0.11], [0.5, 0.2, 0.1], [0.56, 0.07, 0.06]].map(([h, w, d]) => ring(6, t => { const p = at(h, 0); return [w * cos(t), p[1], p[2] + d * sin(t)]; })), PART.top, false, true);
    const c = at(0.72, 0.01); skin(m, [[-0.13, 0.05], [-0.05, 0.095], [0.05, 0.105], [0.11, 0.06], [0.13, 0]].map(([h, r]) => ring(6, t => [r * cos(t + turn), c[1] + h, c[2] + r * 1.1 * sin(t + turn)])), (j, i) => j >= 2 || (i >= 3 && j >= 1) ? PART.hair : PART.skin, false, true);
    if (long) skin(m, [[0.62, 0.06], [0.45, 0.1]].map(([h, r]) => ring(4, t => { const p = at(h, -0.09); return [r * cos(t), p[1], p[2] + 0.04 * sin(t)]; })), PART.hair, false, true);
    for (const e of [-1, 1]) bar(m, [[e * 0.09, 0.06, 0], [e * 0.11, 0.08, 0.42], [e * 0.11, -0.4, 0.4 + e * 0.03]], 0.13, PART.legs, 3, true);
    hands(1, left); hands(-1, right);
  });
  const LAP = [[0.25, 0.24, 0.06], [0.1, 0.14, 0.3]], UP = [[0.3, 0.66, 0.08], [0.26, 0.98, 0.12]], CLAP = [[0.26, 0.3, 0.16], [0.03, 0.42, 0.32]], EYES = [[0.26, 0.42, 0.2], [0.07, 0.7, 0.15]], KNEE = [[0.17, 0.16, 0.3], [0.06, 0.22, 0.48]];
  const SITTERS = [sitter(0.02, LAP, LAP), sitter(-0.05, LAP, LAP, 0.4, true), sitter(0.1, UP, UP), sitter(0.05, CLAP, CLAP, -0.3), sitter(0.3, KNEE, KNEE, 0.2), sitter(0, EYES, LAP, 0, true)];
  const CRUDE = mould(m => { skin(m, [[0, 0.17], [0.55, 0.17], [0.86, 0.07]].map(([h, w]) => ring(4, t => [w * 1.2 * cos(t + PI / 4), h, w * sin(t + PI / 4) + 0.05])), j => j === 2 ? PART.hair : PART.top); });
  const CHAIR = mould(m => { const side = [[0, 0.22], [0, -0.17], [0.36, -0.25], [0.36, -0.29], [-0.05, -0.22], [-0.05, 0.22]]; skin(m, [-0.22, 0.22].map(u => side.map(([h, v]) => [u, h, v])), 0, true); });
  // Thousands of figures: written straight into arrays of the right length, because a chunk has to be there within one frame
  function stamped(layer, list) { // list: [mould, x, y, z, cos, sin of where it looks, colours]
    let points = 0, corners = 0; for (const [m] of list) { points += m.p.length / 3; corners += m.i.length; }
    const position = new Float32Array(points * 3), normal = new Float32Array(points * 3), tint = new Float32Array(points * 3), index = new Uint32Array(corners); let v = 0, e = 0;
    for (const [{ p, n, c, i }, x, y, z, a, b, colours] of list) {
      const first = v / 3;
      for (let k = 0; k < p.length; k += 3, v += 3) { const q = colours[round(c[k + 2] * 255)]; position[v] = x + p[k] * a + p[k + 2] * b; position[v + 1] = y + p[k + 1]; position[v + 2] = z + p[k + 2] * a - p[k] * b; normal[v] = n[k] * a + n[k + 2] * b; normal[v + 1] = n[k + 1]; normal[v + 2] = n[k + 2] * a - n[k] * b; tint[v] = q[0]; tint[v + 1] = q[1]; tint[v + 2] = q[2]; }
      for (let k = 0; k < i.length; k++) index[e++] = i[k] + first;
    }
    return { layer, colour: 0xffffff, position, normal, tint, index };
  }
  const SKINS = [0xf0c8a4, 0xd9a57c, 0xa8744c, 0x74492e].map(rgb), TOPS = [0xf2f2ee, 0x274b8a, 0xf2c230, 0x2f7a55, 0x8fb4d0, 0x5b3f8c, 0x24282c, 0xd8d0c0, 0x3a93a8, 0xe8b8c8].map(rgb), PANTS = [0x2c3a55, 0x3c3f44, 0x8a7a60, 0x1c1f24].map(rgb), HAIRS = [0x2a1c12, 0x5a3a20, 0xb08a4a, 0x15120f, 0xf2f2ee, 0x274b8a, 0xf2c230].map(rgb), SEATS = [YELLOW, 0x2e62a8, NAVY].map(c => [rgb(c)]);
  const STEP_UP = 0.42, STEP_IN = 0.85, FIRST = 1.3, WALK = 1.6, rowH = k => FIRST + k * STEP_UP, rowV = k => -(WALK + k * STEP_IN);
  function stand(name, x, z, yaw, bays, rows, width, seed) {
    const half = bays * width / 2, back = rowV(rows), top = rowH(rows - 1), roof = top + 5.4, seats = floor((width - 1.5) / 0.5), a = cos(yaw), b = sin(yaw), here = (u, v) => [x + u * a + v * b, z + v * a - u * b], mid = here(0, back / 2);
    const people = (from, to, crude) => () => { // seats and audience of the bays from..to
      const cloth = [], chairs = [], r = rng(seed * 100 + from);
      for (let q = from; q < to; q++) for (let k = 0; k < rows; k++) for (let n = 0; n < seats; n++) {
        const u = -half + q * width + 1.5 + (n + 0.5) * (width - 1.5) / seats, [px, pz] = here(u, rowV(k) - 0.55), y = rowH(k) + 0.44;
        if (!crude) chairs.push([CHAIR, px, y, pz, a, b, SEATS[(n + k + q * 3) % 9 < 1 ? 0 : (k + q) % 5 < 2 ? 1 : 2]]);
        if (r() < 0.64) { const mine = [SKINS, TOPS, PANTS, HAIRS].map(list => list[floor(r() * list.length)]), t = (r() - 0.5) * 0.5; cloth.push([crude ? CRUDE : SITTERS[floor(r() * 6)], px, y, pz, cos(yaw + t), sin(yaw + t), mine]); }
      }
      return Object.assign(sheet(), { meshes: [stamped(T.fabric, cloth), ...crude ? [] : [stamped(T.paint, chairs)]] });
    };
    for (let q = 0; q < bays; q += 2) { const to = min(bays, q + 2), [cx, cz] = here(-half + (q + to) / 2 * width, back / 2), near = chunk(cx, 5, cz, 10, 28, people(q, to)); distant(cx, 5, cz, 10, [near], people(q, to, true)); }
    const frameworks = [];
    for (let q = 0; q < bays; q += 6) { // steps, beams, roof
      const to = min(bays, q + 6), u0 = -half + q * width, u1 = -half + to * width, c = (u0 + u1) / 2, long = u1 - u0, [cx, cz] = here(c, back / 2);
      frameworks.push(chunk(cx, 6, cz, long / 2 + 9, 300, () => {
        const s = sheet(), f = frame(s, x, 0, z, yaw), grey = 0xc6c9c8;
        f.block(T.plaster, grey, c, FIRST - 0.25, -WALK / 2, long, 0.25, WALK); f.block(T.plaster, grey, c, 0, -0.1, long, FIRST - 0.25, 0.2); f.rail(T.metal, STEEL, [u0, -0.06], [u1, -0.06], FIRST, 1.05);
        for (let k = 0; k < rows; k++) {
          const h = rowH(k), v = rowV(k); f.block(T.plaster, k % 2 ? 0xc9cccb : 0xd2d5d4, c, h - 0.14, v - STEP_IN / 2, long, 0.14, STEP_IN); f.add('box', T.plaster, 0xb4b8b8, c, h - STEP_UP, v - 0.05, long, STEP_UP - 0.14, 0.1);
          for (let i = q; i < to; i++) { const u = -half + i * width; if (k) f.block(T.plaster, 0xd9d7c8, u + 0.75, h - STEP_UP, v + 0.2, 1.3, 0.21, 0.4); f.add('box', T.paint, YELLOW, u + 0.75, h - 0.03, v - 0.03, 1.3, 0.035, 0.07); f.solid(u + 1.5 + (width - 1.5) / 2, h, v - 0.72, width - 1.5, 0.8, 0.3); }
        }
        for (let i = q; i <= to; i++) if (i < to || to === bays) {
          const u = -half + i * width + (i === bays ? -0.2 : i ? 0 : 0.2);
          f.beam(T.plaster, grey, [u, FIRST - 0.4, -WALK - 0.4], [u, top - 0.18, back + 0.2], 0.5, 0.36); for (const v of [back * 0.56, back + 0.35]) { const h = FIRST - 0.75 + (-v - WALK) / STEP_IN * STEP_UP; f.block(T.plaster, grey, u, 0, v, 0.4, h, 0.4); }
          f.block(T.metal, WHITE, u, 0, back - 0.7, 0.35, roof - 0.2, 0.45); f.beam(T.metal, WHITE, [u, roof - 0.2, back - 0.9], [u, roof + 0.75, -1.4], 0.36, 0.22); f.beam(T.metal, STEEL, [u, roof - 3.2, back - 0.6], [u, roof + 0.2, back * 0.5], 0.2, 0.16); f.beam(T.metal, STEEL, [u, top - 0.2, back - 0.55], [u, top - 0.2, back + 0.3], 0.2, 0.2);
        }
        f.beam(T.metal, 0xeef0f0, [c, roof + 0.02, back - 1.3], [c, roof + 1.12, -0.6], 0.14, long + 0.3); for (let k = 0; k < 4; k++) f.solid(c, roof - 0.1 + k * 0.27, back - 1.3 + (-0.7 - back) / 4 * (k + 0.5), long + 0.3, 0.3, (-0.7 - back) / 4 + 0.1);
        f.block(T.paint, NAVY, c, roof + 0.35, -0.55, long + 0.3, 1.1, 0.12); f.add('box', T.paint, YELLOW, c, roof + 0.35, -0.47, long + 0.3, 0.12, 0.05);
        f.rail(T.metal, STEEL, [u0, back + 0.02], [u1, back + 0.02], top, 1.1); for (let u = u0 + 3.75; u < u1; u += 7.5) f.lamp(u, roof + 0.05, back / 2, 1.6, 0.4);
        for (const [e, u] of [[-1, u0], [1, u1]]) if (abs(abs(u) - half) < 0.01) { // the open ends: a slanting rail, and stairs from the ground to the walkway
          f.beam(T.metal, STEEL, [u - e * 0.05, FIRST + 1.05, -WALK], [u - e * 0.05, top + 1.05, back + 0.3], 0.06); f.beam(T.metal, STEEL, [u - e * 0.05, FIRST + 0.55, -WALK], [u - e * 0.05, top + 0.55, back + 0.3], 0.04); for (let k = 0; k < rows; k += 2) { f.add('box', T.metal, STEEL, u - e * 0.05, rowH(k), rowV(k) - 0.4, 0.05, 1.2, 0.05); f.solid(u - e * 0.05, rowH(k), rowV(k) - STEP_IN, 0.05, 1.05, STEP_IN * 2); }
          for (let k = 0; k < 7; k++) f.block(T.plaster, grey, u + e * (0.15 + k * 0.3), 0, -WALK / 2, 0.31, FIRST * (7 - k) / 8, WALK); f.beam(T.metal, STEEL, [u + e * 0.05, FIRST + 1, -WALK + 0.05], [u + e * 2.1, 1.05, -WALK + 0.05], 0.05); f.pole(T.metal, STEEL, u + e * 2.1, 0, -WALK + 0.05, 0.05, 1.05);
        }
        return s;
      }));
      const [wx, wz] = here(c, -0.55); for (let u = u0 + long / 6; u < u1; u += long / 3) { const [ex, ez] = here(u, -0.42); word(name, NAVY, WHITE, ex, roof + 1, ez, 9, 0.72, yaw); }
    }
    distant(mid[0], 6, mid[1], half + 9, frameworks, () => {
      const s = sheet(), f = frame(s, x, 0, z, yaw), long = half * 2; f.beam(T.plaster, 0xa9b0b6, [0, FIRST - 0.1, -WALK], [0, top, back], 0.3, long); f.add('box', T.plaster, 0xb0b4b4, 0, 0, -0.8, long, FIRST, 1.6);
      for (let k = 0; k < rows; k += 3) f.add('box', T.paint, 0x2e62a8, 0, rowH(k) + 0.1, rowV(k) - 0.7, long, 0.3, 0.25); f.beam(T.metal, 0xeef0f0, [0, roof + 0.02, back - 1.3], [0, roof + 1.12, -0.6], 0.3, long + 0.3); f.add('box', T.paint, NAVY, 0, roof + 0.35, -0.55, long + 0.3, 1.1, 0.14);
      for (let i = 0; i <= bays; i += 2) f.add('box', T.metal, WHITE, -half + i * width, 0, back - 0.7, 0.5, roof, 0.5); return s;
    });
    return { here, half, back, top };
  }
  const main = stand('QUACKRING  GRANDSTAND', 295, -441.6, 0, 12, 14, 7.5, 3), second = stand('NORDUX  TRIBUNE', 450, -467, PI / 2, 5, 9, 7, 7);
  // Under the big stand: drinks, snacks, caps. All with an open side to fly in
  [['PANCAKES', YELLOW, NAVY], ['COLD DRINKS', SKY, BLACK], ['CAPS & FLAGS', GREEN, WHITE]].forEach(([text, back, ink], i) => {
    const x = 265 + i * 30, z = -452.9; word(text, back, ink, x, 2.42, z - 1.36, 4.4, 0.5, PI);
    put(x, z, s => {
      const f = frame(s, x, 0.02, z, PI); f.block(T.wood, 0x8a7458, 0, 0, 0, 5, 0.08, 2.4); f.wall(T.paint, back, [-2.5, -1.2], [2.5, -1.2], 0.08, 2.5); for (const e of [-1, 1]) f.wall(T.paint, back, [e * 2.45, -1.2], [e * 2.45, 1.2], 0.08, 2.5, e > 0 ? [[0.5, 1.5, 0, 2.1]] : []); f.block(T.paint, WHITE, 0, 2.58, 0.2, 5.3, 0.1, 3);
      f.block(T.wood, 0xc4a27a, 0, 0.08, 1, 4.7, 1, 0.45); f.lamp(0, 2.55, 0, 3, 0.2); const r = rng(i + 40);
      for (let k = 0; k < 12; k++) i === 2 ? f.add('ball', T.fabric, [NAVY, YELLOW, WHITE, GREEN][k % 4], -2 + k * 0.36, 1.08, 1, 0.24, 0.18, 0.24) : f.add('cyl', T.paint, [WHITE, YELLOW, SKY][floor(r() * 3)], -2 + k * 0.36, 1.08, 1, 0.1, 0.16, 0.1);
      for (const h of [1.2, 1.7]) { f.add('box', T.wood, 0x8a7458, 0, h, -1, 4.4, 0.04, 0.3); for (let k = 0; k < 14; k++) f.add('soft', T.paint, [WHITE, YELLOW, SKY, GREEN, NAVY][floor(r() * 5)], -2 + k * 0.3, h + 0.04, -1, 0.18, 0.24, 0.18); }
    }, 90);
    for (const u of [-1.6, 1.6]) put(x, z, s => { const f = frame(s, x + u * 1.4, 0, z - 4.4, 0); f.add('cyl', T.wood, 0xb98f62, 0, 1.06, 0, 0.8, 0.04, 0.8); f.pole(T.metal, DARK, 0, 0, 0, 0.08, 1.06); f.add('cyl', T.metal, DARK, 0, 0, 0, 0.5, 0.03, 0.5); }, 90);
  });
  spots.crates.push([265, 0.1, -452.8], [325, 0.1, -452.8], [295 + 7.5 * 2 + 0.75, rowH(13), -441.6 + rowV(13) - 0.42]); spots.cameras.push([440.28, 8.8, -463.48, PI / 2, 1]);

  // ---- Paddock: asphalt, transporters with an awning, tents, the podium, the control tower; west of it the entrance and the car park ----
  const oak = (s, x, z, size, r) => s.trees.push([x, z, size, 'oak', r]);
  chunk(300, 0, -378, 74, Infinity, () => {
    const s = sheet(); for (const [x, z, w, l] of [[300, -377.9, 144, 24], [194, -386.5, 68, 41], [155, -385, 10.2, 8], [236, -395.2, 7, 10.8]]) { s.add('box', T.asphalt, 0xd2d4d5, x, -0.2, z, w, 0.25, l); s.solid(x, -0.2, z, w, 0.25, l); }
    const line = (x, z, w, l, c = WHITE) => s.mark(T.paint, c, x, 0.05, z, w, 0.01, l);
    for (let x = 164; x <= 224; x += 3) { line(x, -404, 0.1, 5); if (x < 215) line(x, -369, 0.1, 5); } line(194, -401.5, 60, 0.1); for (let x = 160; x < 372; x += 9) line(x, -386, 3, 0.12); for (const x of [258, 274, 290, 306]) { line(x - 2, -377, 0.1, 15, YELLOW); line(x + 7, -377, 0.1, 15, YELLOW); }
    return s;
  });
  // A transporter: hollow, a ramp at the back, a side door to the awning
  const truck = (x, z, i) => {
    const [main, second, third] = TEAMS[i], dark = main === WHITE ? second : main, ad = ADS[(i * 4 + 2) % ADS.length];
    for (const e of [-1, 1]) word(ad[0], main, main === WHITE || main === SKY ? NAVY : second, x + e * 1.3, 2.9 + (e > 0 ? 0.55 : 0), z - 0.6, e > 0 ? 6 : 8, e > 0 ? 0.7 : 1.3, e * PI / 2);
    const lorry = chunk(x + 1.5, 2, z, 11, 200, () => {
      const s = sheet(), f = frame(s, x, 0.05, z), L = 6; // v -6 the back, +6 the front of the trailer
      f.block(T.metal, DARK, 0, 0.8, 0, 2.5, 0.25, L * 2); f.add('box', T.wood, 0x5a5044, 0, 1.05, 0, 2.38, 0.012, L * 2 - 0.1);
      f.wall(GLOSS, main, [-1.22, -L], [-1.22, L], 1.05, 2.85, [], 0.08); f.wall(GLOSS, main, [1.22, -L], [1.22, L], 1.05, 2.85, [[7.6, 8.8, 0, 2.15]], 0.08); f.block(GLOSS, main, 0, 1.05, L - 0.04, 2.5, 2.85, 0.08); f.block(T.paint, WHITE, 0, 3.88, 0, 2.56, 0.1, L * 2 + 0.06); f.add('box', GLOSS, second, -1.268, 1.3, 0, 0.012, 0.22, L * 2); f.add('box', GLOSS, second, 1.268, 1.15, -2.3, 0.012, 0.22, 7.2);
      f.lamp(0, 3.84, 0, 0.25, 10); for (let k = 0; k < 5; k++) f.block(T.metal, GREY, 0, 0, -L - 0.32 - k * 0.6, 2.1, 1.05 - (k + 0.5) * 0.21 + 0.02, 0.62); for (const e of [-1, 1]) f.beam(T.metal, STEEL, [e * 1.07, 2, -L], [e * 1.07, 0.95, -L - 3], 0.045);
      f.block(T.metal, DARK, -0.85, 1.062, -1.6, 0.6, 1.5, 4.2); for (let k = 0; k < 5; k++) f.add('box', T.metal, STEEL, -0.54, 1.25 + k * 0.26, -1.6, 0.02, 0.02, 3.9); tyres(Object.assign(frame(s, x, 1.112, z), {}), -0.8, 2, 4); tyres(frame(s, x, 1.112, z), -0.8, 2.85, 4); f.block(T.wood, 0xb98f62, 0.85, 1.9, -2.4, 0.55, 0.05, 3); for (const v of [-3.7, -1.1]) f.add('box', T.metal, DARK, 0.85, 1.06, v, 0.5, 0.84, 0.05);
      for (const v of [-4.3, -3.2, -2.1]) for (const e of [-1, 1]) { f.add('cyl', T.fabric, 0x1b1c1e, e * 1.05, 0.33, v, 0.95, 0.35, 0.95, 0, 0, PI / 2); f.add('cyl', T.metal, STEEL, e * 1.06, 0.34, v, 0.5, 0.35, 0.5, 0, 0, PI / 2); }
      // The cab
      f.block(GLOSS, main, 0, 0.7, 8, 2.45, 2.35, 2.1); f.add('soft', GLOSS, main, 0, 3.0, 7.6, 2.4, 0.8, 1.5); f.solid(0, 3, 7.6, 2.3, 0.7, 1.4); f.add('box', T.metal, 0x10161b, 0, 1.75, 9.03, 2.2, 1.1, 0.06); for (const e of [-1, 1]) { f.add('box', T.metal, 0x10161b, e * 1.23, 1.8, 8.25, 0.02, 0.95, 1.1); f.add('soft', T.plain, WHITE, e * 0.9, 0.85, 9.05, 0.4, 0.24, 0.1); f.add('soft', T.metal, DARK, e * 1.4, 1.9, 9, 0.12, 0.6, 0.25); }
      f.add('box', T.metal, DARK, 0, 0.45, 9.02, 2.3, 0.3, 0.12); f.block(T.metal, DARK, 0, 0.45, 7, 1, 0.35, 3.4); for (const v of [8.2, 6.5]) for (const e of [-1, 1]) { f.add('cyl', T.fabric, 0x1b1c1e, e * 1.05, 0.33, v, 0.95, 0.35, 0.95, 0, 0, PI / 2); f.add('cyl', T.metal, STEEL, e * 1.06, 0.34, v, 0.5, 0.35, 0.5, 0, 0, PI / 2); }
      // The awning beside it
      f.beam(T.fabric, dark, [1.26, 3.65, 0.8], [6.8, 2.95, 0.8], 0.06, 9); for (let k = 0; k < 3; k++) f.solid(2.2 + k * 1.85, 3.38 - k * 0.23, 0.8, 1.86, 0.12, 9); f.add('box', T.fabric, second, 6.8, 2.55, 0.8, 0.04, 0.4, 9); for (const v of [-3.6, 0.8, 5.2]) f.pole(T.metal, STEEL, 6.75, 0, v, 0.08, 2.95);
      f.add('box', T.fabric, 0x8f979d, 4, 0.002, 0.8, 5.2, 0.012, 8.8); for (let k = 0; k < 4; k++) f.block(T.metal, GREY, 1.45 + k * 0.3, 0, 2.2, 0.32, 1.05 - (k + 0.5) * 0.25, 1.2);
      return s;
    });
    distant(x + 1.5, 2, z, 11, [lorry], () => { const s = sheet(), f = frame(s, x, 0.05, z); f.add('box', GLOSS, main, 0, 0.8, 0, 2.5, 3.1, 12); f.add('box', GLOSS, main, 0, 0.6, 8, 2.45, 3, 2.1); f.beam(T.fabric, dark, [1.26, 3.65, 0.8], [6.8, 2.95, 0.8], 0.06, 9); return s; });
    chunk(x + 4, 1, z, 8, 85, () => { const s = sheet(), f = frame(s, x, 0.064, z); for (const [u, v] of [[4.6, -1.4], [4.6, 1.6], [4.6, 4]]) { table(f, u, v, 0.9); for (let k = 0; k < 3; k++) { const a = k * TAU / 3 + v; chair(f, u + sin(a) * 0.85, v + cos(a) * 0.85, a + PI, k ? dark : 0xb9c2c8); } } f.block(T.paint, dark, 2, 0, -2.4, 0.7, 1.05, 2); f.add('cyl', T.metal, STEEL, 2, 1.05, -2.9, 0.3, 0.42, 0.3); for (let k = 0; k < 4; k++) f.add('cyl', T.paint, WHITE, 1.9 + (k % 2) * 0.16, 1.05, -2.2 + k * 0.14, 0.08, 0.1, 0.08); return s; });
  };
  [258, 274, 290, 306].forEach((x, i) => truck(x, -377, [0, 1, 3, 4][i]));
  spots.crates.push([258, 1.112, -371.9], [290, 1.112, -371.9]);
  // Two marquees: a meal, and last year's winner on a stage
  const marquee = (x, z, w, l, high, colour, stripe, fill) => {
    const near = chunk(x, 3, z, hypot(w, l) / 2 + 2, 190, () => {
      const s = sheet(), f = frame(s, x, 0.05, z);
      for (const e of [-1, 1]) { f.beam(T.fabric, colour, [e * (w / 2 + 0.25), high + 0.02, 0], [0, high + 1.9, 0], 0.05, l); for (let k = 0; k < 3; k++) f.solid(e * w / 2 * (5 - 2 * k) / 6, high + 0.18 + k * 0.62, 0, w / 6, 0.12, l); f.wall(T.fabric, colour, [e * w / 2, -l / 2], [e * w / 2, l / 2], 0, high, [[l * 0.12, l * 0.42, 0.9, 2.2], [l * 0.58, l * 0.88, 0.9, 2.2]], 0.05); f.add('box', T.fabric, stripe, e * (w / 2 + 0.03), high - 0.28, 0, 0.03, 0.3, l + 0.04); }
      for (const v of [-l / 2, 0, l / 2]) { for (const u of [-w / 2, w / 2]) f.pole(T.metal, STEEL, u, 0, v, 0.1, high); f.beam(T.metal, STEEL, [-w / 2, high, v], [w / 2, high, v], 0.08); f.add('box', T.metal, STEEL, 0, high, v, 0.07, 1.85, 0.07); }
      f.add('box', T.wood, 0xb59a78, 0, 0.002, 0, w - 0.1, 0.02, l - 0.1); fill(Object.assign(frame(s, x, 0.072, z), { s, x, y: 0.072, z }), s); return s;
    });
    distant(x, 3, z, hypot(w, l) / 2 + 2, [near], () => { const s = sheet(); s.add('box', T.fabric, colour, x, 0, z, w, high, l); s.add('prism', T.fabric, colour, x, high, z, w + 0.4, 1.9, l); return s; });
  };
  marquee(325, -376.5, 9, 12, 2.9, WHITE, NAVY, f => {
    for (const v of [-3, 0.4, 3.8]) for (const u of [-2.3, 1.6]) { table(f, u, v, 1.1); for (let k = 0; k < 4; k++) { const a = k * PI / 2 + 0.8; chair(f, u + sin(a), v + cos(a), a + PI, k % 2 ? NAVY : YELLOW); } }
    f.block(T.wood, 0xd8d0c0, 3.8, 0, -0.5, 0.8, 0.95, 6); for (let k = 0; k < 6; k++) { f.add('cyl', T.metal, STEEL, 3.8, 0.95, -3 + k, 0.5, 0.12, 0.5); f.add('ball', T.metal, STEEL, 3.8, 0.98, -3 + k, 0.48, 0.3, 0.48); } f.lamp(0, 2.88, 0, 0.2, 8);
  });
  marquee(337, -376.5, 8, 12, 2.9, WHITE, GREEN, (f, s) => {
    f.add('cyl', T.metal, DARK, 0, 0, -0.4, 6, 0.24, 6); f.solid(0, 0, -0.4, 4.6, 0.24, 4.6); f.add('cyl', T.glow, LAMP, 0, 0.09, -0.4, 6.04, 0.05, 6.04); park(s, 1, 337, 0.32, -376.9, 0.7); for (const [u, v] of [[-3, 3.4], [3, 3.4], [-3, -4.4], [3, -4.4]]) f.pole(T.metal, STEEL, u, 0, v, 0.06, 0.95); f.lamp(0, 2.88, -0.4, 3, 0.2);
    f.block(T.paint, NAVY, 2.9, 0, 4.9, 1.5, 1.05, 0.5); f.add('soft', T.paint, YELLOW, 2.9, 1.05, 4.9, 0.4, 0.2, 0.3);
  });
  spots.crates.push([321.6, 0.1, -371.6], [334.2, 0.1, -371.4]);
  { // The podium looks west, over the open middle of the paddock
    const x = 362, z = -377, yaw = -PI / 2; for (const [i, h] of [[0, 3.6], [1, 2.75], [2, 1.9]]) for (const e of [-1, 1]) word(...ADS[(i * 2 + (e > 0 ? 1 : 5)) % ADS.length], x + 1.47 - 0.055, h + 0.05, z + e * 2.05, 3.9, 0.74, yaw);
    chunk(x, 2, z, 8, 260, () => {
      const s = sheet(), f = frame(s, x, 0.05, z, yaw); f.block(T.metal, DARK, 0, 0, 0, 9, 0.6, 3.6); f.add('box', T.fabric, NAVY, 0, 0.6, 0, 8.9, 0.015, 3.5); f.block(T.paint, 0x1d2c44, 0, 0.6, -1.5, 8.6, 3.7, 0.1); f.block(T.metal, WHITE, 0, 4.3, -0.2, 9.2, 0.12, 3.2); for (const e of [-1, 1]) f.pole(T.metal, WHITE, e * 4.4, 0.6, 1.3, 0.12, 3.7);
      for (const [u, h, c] of [[0, 0.75, 0xe0b84a], [1.7, 0.5, 0xc4c9cc], [-1.7, 0.3, 0xa8744c]]) { f.block(T.paint, WHITE, u, 0.6, 0, 1.6, h, 1.1); f.add('box', T.metal, c, u, 0.6 + h * 0.3, 0.555, 0.5, h * 0.4, 0.02); }
      for (let k = 0; k < 3; k++) f.block(T.metal, GREY, 4.66 + k * 0.3, 0, 0.6, 0.32, 0.6 - (k + 1) * 0.14, 1.4); f.block(T.metal, DARK, -3.4, 0.6, 0.6, 0.5, 1, 0.5); f.add('cone', T.metal, 0xe0b84a, -3.4, 1.6, 0.6, 0.18, 0.3, 0.18); f.add('ball', T.metal, 0xe8c45a, -3.4, 1.78, 0.6, 0.36, 0.42, 0.36);
      for (let k = 0; k < 13; k++) { f.pole(T.metal, STEEL, -4.8 + k * 0.8, 0, 3.2, 0.045, 1.05); if (k < 12) f.add('box', T.fabric, NAVY, -4.4 + k * 0.8, 0.95, 3.2, 0.8, 0.06, 0.02); } return s;
    });
    person(x - 0.05, 0.05 + 0.6 + 0.75, z, 'wave', yaw); person(x - 0.05, 0.05 + 0.6 + 0.5, z - 1.7 * sign(-1), 'wave', yaw);
  }
  // ---- The control tower: stairs in the shaft, on top the glass room with a gallery ----
  { const TX = 356, TZ = -400, top = 12.65, well = [354.1, 357.9, -401.9, -397.14], shaft = [353.95, 358.05, -403.4, -396.95];
    insides.push({ x: TX, z: -400.17, w: 2.02, l: 3.2, lo: 0, hi: top - 0.3 }, { x: TX, z: TZ, w: 3.98, l: 3.98, lo: top - 0.1, hi: top + 3.05 });
    word('RACE CONTROL', NAVY, WHITE, TX, 11.5, -396.95 + 0.14, 3.8, 0.7, 0); word('RACE CONTROL', NAVY, WHITE, TX, 11.5, -403.4 - 0.14, 3.8, 0.7, PI);
    const tower = chunk(TX, 8, TZ, 13, 300, () => {
      const s = sheet(), f = world(s), [a, b, c, d] = shaft; f.block(T.plaster, 0xb9bfc0, TX, -0.15, -400.17, 4.3, 0.21, 6.6);
      f.wall(T.plaster, WHITE, [a, c], [a, d], 0.05, top - 0.35, [[0.2, 1.35, 0, 2.25]], 0.2); for (const x of [b]) f.wall(T.plaster, WHITE, [x, c], [x, d], 0.05, top - 0.35, [[0.4, 1.4, 5.4, 7.2]], 0.2);
      f.wall(T.plaster, WHITE, [a - 0.1, c], [b + 0.1, c], 0.05, top - 0.35, [[0.9, 3.3, 9.6, 10.95]], 0.2); f.wall(T.plaster, WHITE, [a - 0.1, d], [b + 0.1, d], 0.05, top - 0.35, [[1.4, 2.9, 3, 10.7]], 0.2); f.glass(TX + 0.05, 3.05, d, 1.5, 7.7, 0.04); for (let h = 4.6; h < 10.6; h += 1.55) f.add('box', T.metal, DARK, TX + 0.05, h, d, 1.5, 0.06, 0.1);
      for (const x of [a - 0.12, b + 0.12]) f.add('box', T.paint, NAVY, x, 0.05, d - 0.6, 0.03, top - 0.35, 0.8);
      for (let k = 0; k < 3; k++) { f.stairs(well[0], well[2], 0.06 + k * 4.2, 4.2 - (k === 2 ? 0.01 : 0), T.plain, 0xc9c8c2); if (k) f.block(T.plaster, PALE, TX, 0.06 + k * 4.2 - 0.2, -402.6, 3.9, 0.2, 1.4); f.lamp(TX, 3.9 + k * 4.2, -402.7, 1); }
      // The room
      f.plate(T.plaster, WHITE, TX - 5.2, TX + 5.2, TZ - 5.2, TZ + 5.2, top - 0.3, 0.29, well); f.plate(T.wood, 0xa98a68, TX - 3.9, TX + 3.9, TZ - 3.9, TZ + 3.9, top - 0.012, 0.014, well); f.block(T.metal, WHITE, TX, top + 3.1, TZ, 9.6, 0.28, 9.6); f.add('box', T.plaster, WHITE, TX, top + 3.04, TZ, 7.8, 0.06, 7.8); f.add('box', T.paint, NAVY, TX, top + 3.1, TZ, 9.68, 0.16, 9.68);
      for (const e of [-1, 1]) for (const g of [-1, 1]) f.block(T.metal, WHITE, TX + e * 4, top, TZ + g * 4, 0.16, 3.1, 0.16);
      for (const [u, v, u1, v1, door] of [[-4, -4, 4, -4], [-4, 4, 4, 4], [4, -4, 4, 4], [-4, -4, -4, 4, 1]]) { f.wall(T.plaster, WHITE, [TX + u, TZ + v], [TX + u1, TZ + v1], top, 0.8, door ? [[5.3, 6.7, 0, 0.8]] : [], 0.12); const along = u !== u1;
        for (let k = 0; k < 4; k++) { const t = -3 + k * 2, x = along ? TX + t : TX + u, z = along ? TZ + v : TZ + t; if (door && k === 2) { f.block(T.metal, DARK, x, top, z - 0.75, 0.1, 3.1, 0.08); f.block(T.metal, DARK, x, top, z + 0.95, 0.1, 3.1, 0.08); continue; } if (!along && !door && k === 1) continue; f.glass(x, top + 0.8, z, along ? 1.9 : 0.04, 2.28, along ? 0.04 : 1.9); f.add('box', T.metal, DARK, along ? x + 1 : x, top + 0.8, along ? z : z + 1, 0.07, 2.3, 0.07); } }
      for (const e of [-1, 1]) { f.rail(T.metal, STEEL, [TX + e * 5.1, TZ - 5.1], [TX + e * 5.1, TZ + 5.1], top, 1.05); f.rail(T.metal, STEEL, [TX - 5.1, TZ + e * 5.1], [TX + 5.1, TZ + e * 5.1], top, 1.05); }
      f.rail(T.metal, STEEL, [well[0], well[3] + 0.03], [well[1], well[3] + 0.03], top, 1); f.rail(T.metal, STEEL, [well[0] - 0.03, well[2]], [well[0] - 0.03, well[3]], top, 1); f.rail(T.metal, STEEL, [well[1] + 0.03, well[2]], [well[1] + 0.03, well[3]], top, 1);
      f.pole(T.metal, WHITE, TX + 2, top + 3.38, TZ - 2, 0.1, 5); f.add('ball', T.glow, 0xf4f8ff, TX + 2, top + 8.35, TZ - 2, 0.22, 0.22, 0.22); f.add('cyl', T.metal, WHITE, TX - 2.2, top + 3.38, TZ + 1.8, 1.4, 0.5, 1.4); f.solid(TX - 2.2, top + 3.38, TZ + 1.8, 1.2, 0.5, 1.2);
      return s;
    });
    chunk(TX, 14, TZ, 7, 80, () => {
      const s = sheet(), f = frame(s, TX, top + 0.002, TZ); f.block(T.wood, 0x4a4f55, 0, 0.72, -3.3, 6.6, 0.05, 0.8); for (const u of [-3.2, 0, 3.2]) f.add('box', T.metal, DARK, u, 0, -3.3, 0.06, 0.72, 0.7);
      for (let k = 0; k < 5; k++) { const u = -2.6 + k * 1.3; f.add('box', T.plain, BLACK, u, 0.86, -3.5, 0.62, 0.38, 0.04); f.add('box', T.glow, [0x9fd0e8, 0xa8e0b0, 0xd8dce8][k % 3], u, 0.89, -3.475, 0.56, 0.32, 0.012); if (k % 2) chair(f, u, -2.55, PI, 0x2f3a48); } f.add('cyl', T.plain, BLACK, 0.7, 0.77, -3.1, 0.05, 0.3, 0.05); f.lamp(-3, 3.02, 0, 0.25, 5); f.lamp(3, 3.02, 0, 0.25, 5);
      f.block(T.metal, GREY, 3.55, 0, 1.6, 0.5, 1.9, 1.4); return s;
    }, true);
    distant(TX, 8, TZ, 13, [tower], () => { const s = sheet(); s.add('box', T.plaster, WHITE, TX, 0, -400.17, 4.3, 12.4, 6.6); s.add('box', T.plaster, WHITE, TX, 12.35, TZ, 10.4, 1.1, 10.4); s.add('box', T.metal, 0x5d7887, TX, 13.4, TZ, 8, 2.4, 8); s.add('box', T.metal, WHITE, TX, 15.75, TZ, 9.6, 0.4, 9.6); s.add('box', T.metal, WHITE, TX + 2, 16, TZ - 2, 0.14, 5, 0.14); return s; });
    person(TX + 1.3, top + 0.005, -402.7, 'stand', PI); spots.crates.push([TX - 3.1, top + 0.005, TZ + 2.4]); spots.cameras.push([TX + 4, top + 3.38, TZ + 4.45, 0]);
  }
  // ---- The entrance: arch, ticket booth, barrier, flags, parked cars ----
  for (const e of [-1, 1]) word(NAME, NAVY, WHITE, 157 + e * 0.38, 6.35, -385, 9.4, 1.3, e * PI / 2);
  const gate = chunk(157, 3, -384, 13, 300, () => {
    const s = sheet(), f = frame(s, 157, 0, -385); for (const v of [-5.2, 5.2]) { f.block(T.paint, NAVY, 0, 0, v, 0.9, 7.4, 0.9); f.add('box', T.paint, YELLOW, 0, 5.3, v, 0.94, 0.25, 0.94); f.block(T.plaster, PALE, 0, 0, v, 1.3, 0.5, 1.3); } f.block(T.paint, NAVY, 0, 5.6, 0, 0.7, 1.5, 9.5);
    // The booth: door at the back, window to the road
    const b = frame(s, 161.5, 0.05, -377.8); b.block(T.wood, 0x8a7458, 0, 0, 0, 3, 0.06, 2.6); b.wall(T.paint, WHITE, [-1.5, -1.3], [1.5, -1.3], 0.06, 2.6, [[0.6, 2.4, 1, 2.1]], 0.1); b.wall(T.paint, WHITE, [-1.5, 1.3], [1.5, 1.3], 0.06, 2.6, [[1.6, 2.7, 0, 2.2]], 0.1); for (const e of [-1, 1]) b.wall(T.paint, WHITE, [e * 1.5, -1.3], [e * 1.5, 1.3], 0.06, 2.6, [[0.6, 2, 1, 2.1]], 0.1); b.glass(-1.5, 1.08, 0, 0.03, 1.08, 1.4); b.block(T.paint, NAVY, 0, 2.66, 0, 3.7, 0.2, 3.3); b.block(T.wood, 0xc4a27a, 0, 0.98, -1.25, 1.9, 0.06, 0.6); b.lamp(0, 2.6, 0); b.add('box', T.plain, BLACK, 0.6, 1.04, -1.1, 0.3, 0.24, 0.05);
    // The barrier is up
    f.block(T.metal, YELLOW, 6.5, 0.05, 4.4, 0.4, 1.05, 0.4); for (let k = 0; k < 6; k++) f.add('box', T.paint, k % 2 ? NAVY : WHITE, 6.5, 1.05 + k * 0.92, 4.25 - k * 0.18, 0.09, 0.92, 0.11, -0.19); f.solid(6.5, 1.05, 3.9, 0.1, 5.4, 0.6);
    return s;
  });
  distant(157, 3, -384, 13, [gate], () => { const s = sheet(); for (const v of [-5.2, 5.2]) s.add('box', T.paint, NAVY, 157, 0, -385 + v, 0.9, 7.4, 0.9); s.add('box', T.paint, NAVY, 157, 5.6, -385, 0.7, 1.5, 9.5); return s; });
  for (let i = 0; i < 8; i++) for (const z of [-392.3]) put(166 + i * 8, z, s => { const x = 166 + i * 8, c = [NAVY, YELLOW, WHITE, GREEN, SKY][i % 5]; s.pole(T.metal, WHITE, x, 0, z, 0.1, 8.5); s.add('ball', T.metal, STEEL, x, 8.45, z, 0.16, 0.16, 0.16); for (let k = 0; k < 4; k++) s.add('box', T.fabric, k % 2 ? c : shadeOf(c), x + 0.3 + k * 0.48, 7.2 - k * 0.03, z + 0.09 * sin(k * 1.7 + i), 0.5, 1.15, 0.03, 0, 0.35 * cos(k * 1.7 + i)); }, 260);
  const PAINTS = [WHITE, 0x2f3438, 0xb9bec2, NAVY, 0x2f7f92, 0x3d6b4a, 0xd9c9a0, 0x7a8790, 0x5b3f8c, SKY]; { const r = rng(77);
    for (let k = 0; k < 20; k++) for (const [z, yaw] of [[-404, 0], [-369, PI]]) { const x = 165.5 + k * 3, c = PAINTS[floor(r() * PAINTS.length)], big = r() < 0.16, turn = r() < 0.3 ? PI : 0; if (r() < 0.3 || x > (z < -400 ? 223 : 212)) continue; put(x, z, s => (big ? van : saloon)(s, x, z, yaw + turn, c), 170); }
    for (const [x, z, k] of [[158, -398, 1.1], [159, -370, 1], [220, -368, 1.15], [230, -404, 0.9], [366, -368, 1.1], [369, -392, 1]]) put(x, z, s => { oak(s, x, z, k, (x * 7 % 10) / 10); }, 110);
  }
  // ---- The infield camp: people who came for the weekend ----
  const FIELD = [[352, -500], [370, -494], [388, -499], [408, -494], [358, -520], [414, -515]], tentColours = [GREEN, SKY, YELLOW, 0x5b3f8c, NAVY, 0x2f7f92];
  FIELD.forEach(([x, z], i) => put(x, z, s => { // small dome tents, closed
    const f = frame(s, x, 0, z, i * 1.3), c = tentColours[i]; f.add('ball', T.fabric, c, 0, -0.95, 0, 2.7, 2.3, 3.1); f.solid(0, 0, 0, 1.9, 1, 2.2); f.add('ball', T.fabric, shadeOf(c), 0, -0.86, 0.75, 1.7, 1.95, 2.2); for (const e of [-1, 1]) for (const g of [-1, 1]) f.add('cyl', T.metal, STEEL, e * 1.5, 0, g * 1.6, 0.03, 0.18, 0.03); f.add('soft', T.fabric, 0x6a7078, 1.9, 0, 0.4, 0.4, 0.5, 0.3);
  }, 130));
  const bigTent = (x, z, yaw, c) => chunk(x, 1.5, z, 6, 170, () => { // open at the front, a gap at the back
    const s = sheet(), f = frame(s, x, 0, z, yaw), W = 3.6, L = 5, HI = 2.6; f.add('box', T.fabric, 0x6a7078, 0, 0.005, 0, W - 0.1, 0.02, L - 0.1);
    for (const e of [-1, 1]) { f.beam(T.fabric, c, [e * (W / 2 + 0.05), 0.85, 0], [0, HI, 0], 0.03, L); f.block(T.fabric, c, e * W / 2, 0, 0, 0.04, 0.9, L); for (let k = 0; k < 3; k++) f.solid(e * W / 2 * (5 - 2 * k) / 6, 0.98 + k * 0.5, 0, W / 6, 0.2, L); f.beam(T.fabric, WHITE, [e * W / 2, 0.9, L / 2 + 0.02], [e * 0.5, 2.15, L / 2 + 0.02], 0.12, 0.05); }
    for (const v of [-L / 2, L / 2]) f.pole(T.metal, STEEL, 0, 0, v, 0.05, HI); for (const e of [-1, 1]) f.block(T.fabric, c, e * 1.2, 0, -L / 2, 1.15, 1.5, 0.04);
    f.block(T.fabric, 0x39527a, -1.1, 0.03, -0.8, 0.75, 0.22, 2); f.add('soft', T.fabric, WHITE, -1.1, 0.25, -1.6, 0.6, 0.12, 0.35); f.block(T.wood, 0x9a7a56, 1.2, 0.03, 1, 0.5, 0.45, 0.8); f.add('cyl', T.glow, LAMP, 1.2, 0.48, 1, 0.12, 0.22, 0.12); return s;
  });
  bigTent(378, -512, 0.5, 0xd8d2c0); bigTent(396, -516, -0.6, GREEN); spots.crates.push([...[378 + 0.2 * cos(0.5) - 1.4 * sin(0.5)], 0.03, -512 - 1.4 * cos(0.5) - 0.2 * sin(0.5)], [396 + 0.2 * cos(-0.6) - 1.4 * sin(-0.6), 0.03, -516 - 1.4 * cos(-0.6) - 0.2 * sin(-0.6)]);
  for (const [x, z, yaw, c] of [[365, -508, 1.2, WHITE], [404, -505, -0.9, 0x2f7f92], [350, -511, 2.2, YELLOW]]) put(x, z, s => { const f = van(s, x, z, yaw, c, 0); f.beam(T.fabric, NAVY, [0.96, 2.05, 0.3], [3.1, 1.85, 0.3], 0.04, 2.8); for (const v of [-1, 1.6]) f.add('cyl', T.metal, STEEL, 3.05, 0, v, 0.04, 1.86, 0.04); f.solid(2, 1.9, 0.3, 2.1, 0.1, 2.8); table(f, 2.1, 0.3, 0.8); chair(f, 2.1, 1.2, PI, GREEN); chair(f, 2.1, -0.6, 0, YELLOW); }, 150);
  put(387, -507, s => { // the fire place with logs, the grill, a string of lamps
    const f = frame(s, 387, 0, -507); for (let k = 0; k < 9; k++) { const a = k * TAU / 9; f.add('ball', T.rock, 0x8a8a86, 0.6 * cos(a), -0.06, 0.6 * sin(a), 0.3, 0.26, 0.3); } f.add('cyl', T.dirt, 0x3a332c, 0, 0.005, 0, 1.1, 0.03, 1.1); for (let k = 0; k < 4; k++) f.add('cyl', T.bark, 0x6a4a30, 0, 0.1, 0, 0.12, 0.8, 0.12, 1.2, k * 0.8);
    for (let k = 0; k < 3; k++) { const a = k * TAU / 3 + 0.4; f.add('cyl', T.bark, 0x8a6a48, 2.1 * cos(a), 0.2 - 0.85, 2.1 * sin(a), 0.42, 1.7, 0.42, PI / 2, -a); f.solid(2.1 * cos(a), 0, 2.1 * sin(a), 0.9, 0.4, 0.9); }
    f.block(T.metal, DARK, 3.6, 0.7, -2, 0.9, 0.2, 0.5); for (const u of [3.25, 3.95]) f.add('box', T.metal, DARK, u, 0, -2, 0.05, 0.7, 0.4); for (const [u, v] of [[-6, -5], [-6, 5], [6, 5], [6, -5]]) f.pole(T.wood, 0x8a6a48, u, 0, v, 0.12, 3.6);
    for (const [a, b] of [[[-6, -5], [-6, 5]], [[-6, 5], [6, 5]], [[6, 5], [6, -5]], [[6, -5], [-6, -5]]]) for (let k = 0, cord = t => [mix(a[0], b[0], t), 3.545 - 2.4 * t * (1 - t), mix(a[1], b[1], t)]; k < 9; k++) { if (k < 6) f.beam(T.fabric, 0x2a2d30, cord(k / 6), cord((k + 1) / 6), 0.02); const t = (k + 0.5) / 9; f.add('ball', T.glow, LAMP, mix(a[0], b[0], t), 3.4 - 2.4 * t * (1 - t), mix(a[1], b[1], t), 0.13, 0.13, 0.13); }
  }, 130);
  person(389.2, 0.4 * 1 + 0.01, -505.9, 'sit', -2.2); person(391.2, 0, -508, 'cook', 0.4);
  for (const [x, z, k] of [[345, -528, 1.3], [398, -478, 1.1], [420, -500, 1.2], [378, -528, 1.15], [340, -484, 1], [300, -470, 1.2], [270, -482, 1.1], [232, -480, 1.25], [240, -440, 1.1]]) put(x, z, s => { oak(s, x, z, k, (x * 3 % 10) / 10); }, 110);
  // Ducks on the grass, walks for the visitors
  spots.ducks.push([372, 0, -503], [402, 0, -484], [330, 0, -478], [285, 0, -474], [255, 0, -449], [230, 0, -447], [340, 0, -505], [412, 0, -486]);
  const loop = (y, points) => spots.walk.push(points.flatMap(([x, z], i) => { const [x1, z1] = points[(i + 1) % points.length], n = ceil(hypot(x1 - x, z1 - z)); return range(n).map(k => [mix(x, x1, k / n), y, mix(z, z1, k / n)]); }));
  loop(0.05, [[232, -388], [368, -388], [368, -386.3], [232, -386.3]]); loop(0.05, [[162, -397.6], [220.6, -397.6], [220.6, -382], [162, -382]]); loop(7.612, [[267, -406.6], [332, -406.6], [332, -397.6], [267, -397.6]]); loop(0, [[252, -458.6], [338, -458.6], [338, -460], [252, -460]]);

  // ---- The race itself, without any drawing: ten racers and three red cars that a duck drives, just as fast, and faster when a drone is near ----
  // A car is { s: metres driven along the middle line, u: metres to the left of it, v: speed, w: sideways speed }
  const FAST = { top: 46, grip: 23, brake: 19 }, HUNTED = { sees: 60, keeps: 4, top: 55, grip: 31, brake: 25 };
  const along = u => range(N).map(i => { const [x, z] = spot(i * STEP, u(i)); return [x, 0, z]; });
  const [racePace, fleePace] = [FAST, HUNTED].map(how => speedsOn(along(i => RACING[i]), how).speeds);
  const LENGTH = 6.2, SIDE = 2.2, EDGE = 4.4, BAYS = range(8).filter(i => typeof LODGERS[i] === 'number'); // LENGTH and SIDE: the room that two cars keep, with a margin
  const apart = (a, b) => { const d = (b.s - a.s) % LONG; return d > LONG / 2 ? d - LONG : d < -LONG / 2 ? d + LONG : d; };
  const need = (a, b) => LENGTH / max(0.55, 1 - max(K[I(round(a.s / STEP))] * a.u, K[I(round(b.s / STEP))] * b.u)); // the inside of a bend is shorter
  const touch = (a, b) => abs(a.u - b.u) < SIDE && abs(apart(a, b)) < need(a, b);
  const pitX = c => START + apart({ s: 0 }, c); // on the start straight: the place along it
  const NAMES = ['MALLARD', 'TEAL', 'PINTAIL', 'EIDER', 'GADWALL', 'WIGEON', 'POCHARD', 'SCAUP', 'GARGANEY', 'SMEW'];
  const newRacer = i => ({ i, team: i % 5, number: i + 1, name: NAMES[i], s: -6.9 - i * 8, u: i % 2 ? 2.6 : -2.6, v: 0, w: 0, acc: 0, pace: 0.995 - (i * 7 % 10) * 0.0065, side: 0, pit: 0, stops: 0, garage: BAYS[i % 5] });
  const newDuckCar = i => ({ i, duck: true, number: i + 1, s: LONG * (i + 0.4) / 3, u: 0, v: 25, w: 0, acc: 0, pace: 0.985, fear: 0, side: 0, pit: 0 });
  const newRace = () => ({ time: 0, cars: range(10).map(newRacer), nextPit: 40, turn: 3 });

  function drive(race, c, dt, drone) {
    const { cars } = race, i = I(round(c.s / STEP)), ahead = I(round((c.s + 2 + c.v * 0.3) / STEP)), inLane = c.pit > 0, x = pitX(c);
    let free = racePace[i] * (c.pace + 0.012 * sin(race.time * 0.06 + c.i * 1.9)), goal = RACING[ahead], quick = 0;
    if (c.duck) {
      const p = at(c.s);
      c.fear = drone && hypot(p.x + cos(p.h) * c.u - drone[0], p.z - sin(p.h) * c.u - drone[2], drone[1] - 1) < HUNTED.sees ? HUNTED.keeps : max(0, c.fear - dt);
      if (c.fear) free = fleePace[i];
    } else {
      if (c.pit === 1) { // on the way in: keep right, slow down
        goal = -3.4; if (x > 60 && x < 246) free = min(free, sqrt(PIT.limit ** 2 + 2 * 14 * max(0, 238 - x))); if (x >= 206 && x < 260) c.pit = 2;
      }
      if (c.pit >= 2) {
        const stop = bay(c.garage) + 3.5, d = abs(x - stop); goal = laneU(x + c.v * 0.28) + (PIT.box - PIT.lane) * ease(17, 5, x < stop ? max(0, d - c.v * 0.28) : d); quick = 1;
        free = min(free, x < PIT.to ? PIT.limit : 30, x < 246 ? sqrt(PIT.limit ** 2 + 2 * 14 * max(0, 238 - x)) : 99);
        if (c.pit === 2) { free = min(free, sqrt(2 * 7 * max(0, stop - x - 0.05))); if (stop - x < 0.4) { c.pit = 3; c.wait = 5 + 3 * (c.stops * 0.37 % 1); c.stops++; } }
        if (c.pit === 3) { free = 0; if ((c.wait -= dt) < 0) c.pit = 4; }
        if (c.pit === 4) { // the light at the end of the lane is green when nobody comes
          const clear = cars.every(o => { const g = apart(c, o); return o === c || o.u < -6 || g > 60 || g < -20 - max(0, (o.v - 14) * 5.5) || g < 0 && o.v < 14 && g < -24; });
          if (x > 340 && x < 366 && !clear) free = min(free, sqrt(2 * 8 * max(0, 366 - x))); else if (x >= 366) c.pit = 5;
        }
        if (c.pit === 5 && x > 416) { c.pit = 0; c.side = 0; }
      }
    }
    // Somebody slower in the way: pass on the side with room
    const others = []; for (const o of cars) if (o !== c) { const g = apart(c, o); if (g > -40 && g < 130) others.push([o, g]); }
    if (!quick) {
      let slow = null, gap = 1e9;
      for (const [o, g] of others) if (g > 0 && g < gap && g < 12 + 2.4 * max(0, c.v - o.v) + (c.side ? 8 : 0) && o.u > -6 && o.v < free - (c.side ? 0 : 0.6) && abs(o.u - goal) < 2.7) { slow = o; gap = g; }
      if (slow) {
        const open = [1, -1].map(e => slow.u + e * 2.75).filter(t => abs(t) <= EDGE && others.every(([o, g]) => o === slow || g < -7 - max(0, o.v - c.v) || g > gap + 10 || abs(o.u - t) > 2.4));
        const best = open.sort((a, b) => abs(a - c.u) + (sign(a - slow.u) === c.side ? -1.5 : 0) - abs(b - c.u) - (sign(b - slow.u) === c.side ? -1.5 : 0))[0];
        if (best === undefined) { goal = c.u; c.side = 0; } else { goal = best; c.side = sign(best - slow.u); }
      } else c.side = 0;
      for (const [o, g] of others) if (g > -7 - 0.9 * max(0, o.v - c.v) && g < 7 + 0.5 * max(0, c.v - o.v) && o.u > -6 && abs(o.u - c.u) > 1.5) goal = c.u > o.u ? max(goal, o.u + 2.5) : min(goal, o.u - 2.5); // leave room for who is beside
      goal = clamp(goal, -EDGE, EDGE);
    }
    for (const [o, g] of others) if (g > 0 && abs(o.u - c.u) < SIDE + 0.15) free = min(free, sqrt(max(0, o.v * o.v + 2 * 13 * (g - need(c, o) - 0.8))));
    // Forwards, sideways
    const pull = c.fear ? 21 * max(0.05, 1 - (c.v / 62) ** 2) : 13 * max(0.05, 1 - (c.v / 52) ** 2), v = clamp(free, c.v - (c.fear ? 32 : 24) * dt, c.v + pull * dt), most = quick ? 7.5 : min(3.4, 0.16 * c.v);
    const w = v < 0.3 ? 0 : c.w + clamp(clamp((goal - c.u) * (quick ? 4 : 1.7), -most, most) - c.w, -(quick ? 40 : 11) * dt, (quick ? 40 : 11) * dt), old = c.s, u = c.u;
    c.acc = mix(c.acc, (v - c.v) / dt, min(1, dt * 6)); c.v = v; c.w = w; c.s += v * dt / max(0.5, 1 - K[i] * c.u); c.u += w * dt;
    // What must never happen: two cars in one place
    if (others.some(([o]) => touch(c, o))) { c.u = u; c.w = 0; if (others.some(([o]) => touch(c, o))) { c.s = old; c.v = max(0, min(c.v, ...others.filter(([o, g]) => g > 0 && abs(o.u - u) < SIDE + 0.15 && g < need(c, o) + 2).map(([o]) => o.v))); } }
  }
  function stepRace(race, dt, drone) {
    race.time += dt;
    if (race.time > race.nextPit && !race.cars.some(c => c.pit)) { const list = race.cars.filter(c => !c.duck), c = list[race.turn % list.length], x = pitX(c); if (!(x > 60 && x < 420)) { c.pit = 1; race.turn += 3; race.nextPit = race.time + 25; } } // the one with a turn drives in at the end of this lap
    for (const c of race.cars) drive(race, c, dt, drone);
  }
  // Red cars, each where the track is free
  const enter = (race, c) => { for (let k = 0; k < 60 && race.cars.some(o => abs(apart(c, o)) < 14 && abs(o.u - c.u) < 2.6); k++) c.s += 5; race.cars.push(c); return c; };
  const redCars = race => { race.cars = race.cars.filter(c => !c.duck); return range(3).map(i => enter(race, newDuckCar(i))); };
  function chase(race, reds, on) { // they are in the race only while somebody looks for them; true: some came in now
    const out = c => !c.duck || on && !c.target?.gone, late = reds.filter(c => out(c) && !race.cars.includes(c));
    race.cars = race.cars.filter(out); for (const c of late) enter(race, c); return late.length > 0;
  }

  // ---- In the page: the words on the signs, the big screens, the cars ----
  function painted({ THREE, scene, renderer }) { // every different word once in one picture, all signs in one mesh
    const cell = [512, 96], wide = 4, rows = 21, canvas = Object.assign(document.createElement('canvas'), { width: 2048, height: 2048 }), g = canvas.getContext('2d'), known = new Map(), css = c => '#' + c.toString(16).padStart(6, '0');
    const position = [], normal = [], uv = [], index = [];
    for (const { text, back, ink, x, y, z, w, h, yaw } of signs) {
      const squeeze = round(clamp(cell[0] / cell[1] / (w / h), 0.5, 3.4) * 4) / 4, key = [text, back, ink, squeeze].join();
      if (!known.has(key)) {
        const n = known.size, cx = n % wide * cell[0], cy = floor(n / wide) * cell[1]; known.set(key, [cx, cy]);
        g.save(); g.beginPath(); g.rect(cx, cy, ...cell); g.clip(); g.fillStyle = css(back); g.fillRect(cx, cy, ...cell); g.fillStyle = css(ink); g.textAlign = 'center'; g.textBaseline = 'middle';
        g.font = `${n % 3 ? 'italic ' : ''}900 74px "Arial Black", Arial, sans-serif`; const fit = min(squeeze, (cell[0] - 36) / g.measureText(text).width);
        g.translate(cx + cell[0] / 2, cy + cell[1] / 2 + 4); g.scale(fit, min(1, fit / squeeze * 1.35)); g.fillText(text, 0, 0); g.restore();
      }
      const [cx, cy] = known.get(key), i = position.length / 3, n = [sin(yaw), 0, cos(yaw)];
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { position.push(x + cos(yaw) * a * w / 2, y + b * h / 2, z - sin(yaw) * a * w / 2); normal.push(...n); uv.push((cx + 2 + (a + 1) / 2 * (cell[0] - 4)) / 2048, 1 - (cy + 2 + (1 - b) / 2 * (cell[1] - 4)) / 2048); }
      index.push(i, i + 1, i + 2, i, i + 2, i + 3);
    }
    if (known.size > wide * rows) console.warn('race: too many different words', known.size);
    const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = min(8, renderer.capabilities.getMaxAnisotropy());
    const shape = new THREE.BufferGeometry(); shape.setAttribute('position', new THREE.Float32BufferAttribute(position, 3)); shape.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3)); shape.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); shape.setIndex(index);
    const all = new THREE.Mesh(shape, new THREE.MeshStandardMaterial({ map, roughness: 0.6 })); all.receiveShadow = true; scene.add(all); return all;
  }
  // One geometry (as view.model makes it) out of a car's bricks and its smooth skins
  function fuse(THREE, base, skins) {
    const old = base.attributes, count = old.position.count + skins.reduce((n, m) => n + m.p.length / 3, 0), pos = new Float32Array(count * 3), nor = new Int8Array(count * 4), spots = new Float32Array(count * 2), tint = new Uint8Array(count * 4).fill(255), info = new Uint8Array(count * 4), index = [...base.index.array];
    pos.set(old.position.array); nor.set(old.normal.array); spots.set(old.spot.array); tint.set(old.tint.array); info.set(old.info.array);
    let v = old.position.count;
    for (const m of skins) {
      for (const i of m.i) index.push(i + v);
      for (let k = 0; k < m.p.length; k += 3, v++) { for (let j = 0; j < 3; j++) { pos[v * 3 + j] = m.p[k + j]; nor[v * 4 + j] = m.n[k + j] * 127; tint[v * 4 + j] = m.c[k + j] * 255; } spots[v * 2] = m.p[k + 2] / 2; spots[v * 2 + 1] = m.p[k + 1] / 2; info[v * 4] = m.layer; }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true)); g.setAttribute('spot', new THREE.BufferAttribute(spots, 2)); g.setAttribute('tint', new THREE.BufferAttribute(tint, 4, true)); g.setAttribute('info', new THREE.BufferAttribute(info, 4)); g.setIndex(index); g.computeBoundingSphere(); return g;
  }
  function bigScreens({ THREE, scene }) { // the order of the race and where everybody is; one picture for both screens
    const canvas = Object.assign(document.createElement('canvas'), { width: 512, height: 288 }), g = canvas.getContext('2d'), map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace; map.generateMipmaps = false; map.minFilter = THREE.LinearFilter;
    const material = new THREE.MeshBasicMaterial({ map }), group = new THREE.Group(), css = c => '#' + c.toString(16).padStart(6, '0'); scene.add(group);
    for (const { x, y, z, w, h, yaw } of screens) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material); m.position.set(x, y, z); m.rotation.y = yaw; group.add(m); }
    const px = x => 300 + (x - 160) * 0.62, pz = z => 262 + (z + 410) * 1.0, road = new Path2D(); line.forEach(([x, z], i) => { if (i % 6 === 0) road.lineTo(px(x), pz(z)); }); road.closePath();
    return { group, draw(race) {
      const order = race.cars.filter(c => !c.duck).sort((a, b) => b.s - a.s); g.fillStyle = '#0b1626'; g.fillRect(0, 0, 512, 288); g.fillStyle = css(YELLOW); g.fillRect(0, 0, 512, 34); g.fillStyle = '#0b1626'; g.font = '900 24px "Arial Black", Arial, sans-serif'; g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillText(NAME, 12, 19); g.textAlign = 'right'; g.fillText('LAP ' + max(1, floor(order[0].s / LONG) + 1), 500, 19);
      order.forEach((c, i) => { const y = 48 + i * 24.4, [main, second] = TEAMS[c.team], gap = (order[0].s - c.s) / 34; if (i % 2 === 0) { g.fillStyle = '#16263c'; g.fillRect(0, y - 11, 288, 24); } g.fillStyle = css(main); g.fillRect(40, y - 8, 9, 18); g.fillStyle = css(second); g.fillRect(49, y - 8, 4, 18); g.fillStyle = '#f4f6f8'; g.font = '700 18px Arial, sans-serif'; g.textAlign = 'right'; g.fillText(i + 1, 30, y + 2); g.fillText(c.pit > 1 ? 'PIT' : i ? '+' + gap.toFixed(1) : '', 282, y + 2); g.textAlign = 'left'; g.fillText(c.name, 62, y + 2); });
      g.strokeStyle = '#56708c'; g.lineWidth = 6; g.stroke(road);
      for (const c of race.cars) { const [x, z] = spot(c.s, c.u); g.fillStyle = css(c.duck ? DUCKRED[0] : TEAMS[c.team][0]); g.strokeStyle = '#ffffff'; g.lineWidth = 1.5; g.beginPath(); g.arc(px(x), pz(z), 5, 0, TAU); g.fill(); g.stroke(); }
      map.needsUpdate = true;
    } };
  }
  const live = view => {
    const { THREE, scene, model, crowd, blob } = view, words = painted(view), show = bigScreens(view), race = newRace(), boxes = race.cars.map(() => ({ p: [0, -50, 0], h: [0.93, 0.45, 2.6], yaw: 0 })), cars = [];
    const dress = (livery, number, duck) => { const { rows, skins } = racer(livery, number, duck), { geometry, material } = model(rows.map(([shape, layer, c, x, y, z, sx, sy, sz, ...turn]) => [shape, layer, c, x, y + sy / 2, z, sx, sy, sz, ...turn])), mesh = new THREE.Mesh(fuse(THREE, geometry, skins), material); mesh.castShadow = mesh.receiveShadow = true; mesh.rotation.order = 'YXZ'; mesh.add(blob(2.1, 5.4, 0.02)); return mesh; };
    for (const c of race.cars) scene.add(c.mesh = dress(TEAMS[c.team], c.number));
    const reds = range(3).map(i => dress(DUCKRED, i + 1, true)); // made once, used again in every hunt
    // All wheels of all cars, 1 m wide here
    const wheels = crowd([['cyl', T.fabric, 0x1b1c1e, 0, 0, 0, TYRE * 2, 1, TYRE * 2, 0, 0, PI / 2], ['cyl', T.metal, STEEL, 0, 0, 0, 0.42, 1.02, 0.42, 0, 0, PI / 2], ...range(3).map(k => ['box', T.metal, DARK, 0, 0, 0, 1.04, 0.38, 0.07, k * PI / 3]), ['box', T.paint, YELLOW, 0, 0.27, 0, 1.01, 0.03, 0.2], ['box', T.paint, YELLOW, 0, -0.27, 0, 1.01, 0.03, 0.2]], 13 * 4);
    const hub = new THREE.Object3D(), whole = new THREE.Matrix4(), none = new THREE.Matrix4().makeScale(0, 0, 0); hub.rotation.order = 'YXZ'; hub.matrixAutoUpdate = false;
    let clock = 0, first = true, ducks = [];
    function place(dt, p) {
      race.cars.forEach((c, n) => {
        const q = at(c.s), x = q.x + cos(q.h) * c.u, z = q.z - sin(q.h) * c.u, d = hypot(x - p[0], z - p[2]), { mesh } = c; mesh.visible = d < 800; mesh.children[0].visible = d < 160;
        mesh.position.set(x, 0.05, z); mesh.rotation.set(clamp(-c.acc * 0.0011, -0.02, 0.02), q.h + atan2(c.w, max(6, c.v)), clamp(c.v * c.v * q.k * 0.0014, -0.03, 0.03)); mesh.updateMatrix();
        c.roll = ((c.roll ?? 0) + c.v * dt / TYRE) % TAU;
        WHEELS.forEach(([a, b, wide], k) => { if (d > 250) return wheels.setMatrixAt(n * 4 + k, none); hub.position.set(a, TYRE, b); hub.rotation.set(c.roll, b > 0 ? clamp(q.k * 3.4 + c.w * 0.02, -0.4, 0.4) : 0, 0); hub.scale.set(wide, 1, 1); hub.updateMatrix(); wheels.setMatrixAt(n * 4 + k, whole.multiplyMatrices(mesh.matrix, hub.matrix)); });
        if (!c.duck) { const box = boxes[c.i]; box.p[0] = x; box.p[1] = 0.55; box.p[2] = z; box.yaw = mesh.rotation.y; }
        const e = cars[n] ??= { p: [0, 0, 0], speed: 0 }; e.p[0] = x; e.p[1] = 0.6; e.p[2] = z; e.speed = c.v;
      });
      for (let n = race.cars.length; n < 13; n++) for (let k = 0; k < 4; k++) wheels.setMatrixAt(n * 4 + k, none);
      cars.length = race.cars.length; wheels.instanceMatrix.needsUpdate = true;
    }
    return {
      boxes, cars, race,
      step(dt, p, hunted) {
        if (chase(race, ducks, hunted)) place(0, p); // the arrow needs their place, however far they are
        const d = hypot(p[0] - 315, p[2] + 482); words.visible = first || d < 700; words.frustumCulled = show.group.children[0].frustumCulled = !first; show.group.visible = first || d < 420; wheels.visible = first || d < 480;
        if (d > 950 && !first) { for (const c of race.cars) c.mesh.visible = false; return; }
        for (let left = min(dt, 0.1); left > 1e-6; left -= 1 / 30) stepRace(race, min(left, 1 / 30), p);
        place(dt, p); if (show.group.visible && (clock -= dt) < 0) { clock = 0.5; show.draw(race); } first = false;
      },
      targets() {
        for (const mesh of reds) scene.remove(mesh);
        return (ducks = redCars(race)).map((c, i) => { c.mesh = reds[i]; scene.add(c.mesh); return c.target = { kind: 'car', mesh: c.mesh, reach: 1.3, color: '#e01b22', gone: false, car: c }; });
      }
    };
  };

  for (const c of cells.values()) { const near = chunk(c.x, 3, c.z, 28, c.near, () => made(c.list), c.indoor); if (c.afar) distant(c.x, 8, c.z, 34, [near], () => made(c.afar)); }
  World.race = { line, H, K, N, STEP, LONG, at, spot, where, RACING, off, apron, laneU, PIT, signs, newRace, stepRace, redCars, chase, racePace };
  World.areas.push({ name: 'race', ...spots, walkers: 8, live });
  if (typeof module !== 'undefined') module.exports = World;
})(typeof module !== 'undefined' ? require('./world.js') : World);
