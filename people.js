// The people: who they are, what they do all day, how they take the drone, and how they are drawn.
// Distances in metres, y is up, the front of a person is -z. Points are [x, y, z].
const People = (() => {
  const { PI, sin, cos, max, min, abs, atan2, floor } = Math; const hypot = (a, b, c = 0) => Math.sqrt(a * a + b * b + c * c); // Math.hypot takes several times as long
  const clamp = (v, lo, hi) => max(lo, min(hi, v)), wrap = a => a - 2 * PI * Math.round(a / (2 * PI));
  const NEAR = 45, CLOSE = 60, SEEN = 250, MARKED = 80, TOTAL = Math.round(MARKED / 0.15), RED = 0xd01818;
  const LINE = 4.98; // where people walk, seen from the middle of the road: between the lamps (4.55) and the benches (5.65)
  const HIP = 0.9, THIGH = 0.42, SHIN = 0.48;

  // ---- Body parts. Rows are relative to the joint (pivot = where that joint is on somebody who stands), white where the own colour comes in ----
  const [PLAIN, GLOW, FABRIC] = [0, 1, 11], W = 0xffffff;
  const ring = Array.from({ length: 8 }, (_, i) => ['box', GLOW, 0xff2010, 0.27 * sin(i * PI / 4), 0, 0.27 * cos(i * PI / 4), 0.17, 0.045, 0.045, 0, i * PI / 4, 0]);
  const MODEL = [
    { name: 'head', pivot: [0, 1.46, 0], rows: [
      ['soft', PLAIN, W, 0, 0.15, -0.005, 0.165, 0.235, 0.2], ['box', PLAIN, 0xf0e8e4, 0, 0.01, 0.01, 0.1, 0.12, 0.1],
      ['box', PLAIN, 0x2a2420, -0.037, 0.168, -0.104, 0.028, 0.015, 0.008], ['box', PLAIN, 0x2a2420, 0.037, 0.168, -0.104, 0.028, 0.015, 0.008],
      ['box', PLAIN, 0xf4e4dc, 0, 0.132, -0.113, 0.028, 0.048, 0.028], ['box', PLAIN, 0xb87a70, 0, 0.083, -0.104, 0.052, 0.011, 0.008],
      ['box', PLAIN, 0xf0dcd4, -0.088, 0.145, 0, 0.02, 0.052, 0.035], ['box', PLAIN, 0xf0dcd4, 0.088, 0.145, 0, 0.02, 0.052, 0.035]] },
    { name: 'hair', pivot: [0, 1.46, 0], rows: [['soft', FABRIC, W, 0, 0.23, 0.012, 0.186, 0.105, 0.216], ['box', FABRIC, W, 0, 0.15, 0.085, 0.168, 0.15, 0.05]] },
    { name: 'long', pivot: [0, 1.46, 0], rows: [['soft', FABRIC, W, 0, 0.23, 0.012, 0.19, 0.105, 0.22], ['box', FABRIC, W, 0, 0.08, 0.08, 0.185, 0.31, 0.065]] },
    { name: 'cap', pivot: [0, 1.46, 0], rows: [['soft', FABRIC, W, 0, 0.24, 0.004, 0.192, 0.095, 0.222], ['box', FABRIC, W, 0, 0.206, -0.15, 0.15, 0.014, 0.1]] },
    { name: 'helmet', pivot: [0, 1.46, 0], rows: [['soft', PLAIN, W, 0, 0.25, 0.004, 0.23, 0.135, 0.265], ['cyl', PLAIN, W, 0, 0.195, -0.012, 0.265, 0.018, 0.31]] },
    { name: 'torso', pivot: [0, 0.94, 0], rows: [['soft', FABRIC, W, 0, 0.25, 0, 0.38, 0.53, 0.215]] },
    { name: 'stripes', pivot: [0, 0.94, 0], rows: [['box', PLAIN, 0xf4f6f0, 0, 0.12, 0, 0.387, 0.04, 0.222], ['box', PLAIN, 0xf4f6f0, 0, 0.3, 0, 0.387, 0.04, 0.222]] },
    { name: 'pack', pivot: [0, 0.94, 0], rows: [['soft', FABRIC, W, 0, 0.27, 0.185, 0.3, 0.46, 0.18], ['soft', FABRIC, 0xd8d0c0, 0, 0.55, 0.18, 0.36, 0.12, 0.13], ['box', PLAIN, 0x383028, -0.11, 0.3, 0, 0.035, 0.44, 0.232], ['box', PLAIN, 0x383028, 0.11, 0.3, 0, 0.035, 0.44, 0.232]] },
    { name: 'pole', pivot: [0.215, 0.835, 0], rows: [['cyl', PLAIN, 0x9aa0a4, 0, -0.36, 0, 0.018, 0.96, 0.018], ['cyl', PLAIN, 0x24262a, 0, 0.03, 0, 0.032, 0.16, 0.032]] },
    { name: 'hips', pivot: [0, HIP, 0], rows: [['box', FABRIC, W, 0, 0.0, 0, 0.32, 0.2, 0.19], ['box', PLAIN, 0x383028, 0, 0.085, 0, 0.326, 0.035, 0.196]] },
    { name: 'skirt', pivot: [0, HIP, 0], rows: [['cone', FABRIC, W, 0, -0.07, 0, 0.58, 0.82, 0.5]] },
    { name: 'upperArm', pivot: [0.215, 1.4, 0], rows: [['cyl', FABRIC, W, 0, -0.125, 0, 0.1, 0.32, 0.105]] },
    { name: 'foreArm', pivot: [0.215, 1.12, 0], rows: [['cyl', PLAIN, W, 0, -0.115, 0, 0.068, 0.27, 0.074], ['box', PLAIN, W, 0, -0.285, -0.006, 0.036, 0.12, 0.075]] },
    { name: 'thigh', pivot: [0.088, HIP, 0], rows: [['cyl', FABRIC, W, 0, -0.2, 0, 0.145, 0.47, 0.165]] },
    { name: 'shin', pivot: [0.088, HIP - THIGH, 0], rows: [['cyl', FABRIC, W, 0, -0.2, 0, 0.108, 0.44, 0.118], ['box', PLAIN, 0x4a4440, 0, -0.438, -0.045, 0.098, 0.084, 0.27]] },
    { name: 'farTop', pivot: [0, 0.94, 0], far: true, rows: [['box', FABRIC, W, 0, 0.24, 0, 0.37, 0.54, 0.2], ['box', FABRIC, W, -0.23, 0.2, 0, 0.085, 0.58, 0.1], ['box', FABRIC, W, 0.23, 0.2, 0, 0.085, 0.58, 0.1]] },
    { name: 'farHead', pivot: [0, 1.46, 0], far: true, rows: [['box', PLAIN, W, 0, 0.12, 0, 0.16, 0.28, 0.19]] },
    { name: 'farHair', pivot: [0, 1.46, 0], far: true, rows: [['box', FABRIC, W, 0, 0.235, 0.012, 0.19, 0.11, 0.22]] },
    { name: 'farLimb', pivot: [0.088, HIP, 0], far: true, rows: [['box', FABRIC, W, 0, -0.22, 0, 0.13, 0.47, 0.14]] },
    { name: 'ring', pivot: [0, 2.1, 0], rows: [...ring, ['cone', GLOW, 0xff2010, 0, -0.02, 0, 0.16, 0.2, 0.16, PI, 0, 0]] },
    { name: 'dog', pivot: [0, 0, 0], rows: [
      ['soft', FABRIC, W, 0, 0.37, 0.02, 0.19, 0.21, 0.54], ['box', FABRIC, W, 0, 0.47, -0.27, 0.11, 0.2, 0.13, 0.5, 0, 0], ['soft', FABRIC, W, 0, 0.57, -0.36, 0.14, 0.14, 0.19],
      ['box', FABRIC, 0xd0c8c0, 0, 0.54, -0.49, 0.075, 0.075, 0.12], ['box', PLAIN, 0x181614, 0, 0.565, -0.553, 0.03, 0.025, 0.015],
      ['box', FABRIC, 0xa09890, -0.07, 0.6, -0.32, 0.025, 0.12, 0.08], ['box', FABRIC, 0xa09890, 0.07, 0.6, -0.32, 0.025, 0.12, 0.08], ['box', FABRIC, W, 0, 0.53, 0.33, 0.035, 0.24, 0.035, 0.6, 0, 0]] },
    { name: 'dogLeg', pivot: [0.06, 0.3, 0.2], rows: [['box', FABRIC, W, 0, -0.14, 0, 0.055, 0.32, 0.06]] },
  ];

  const SKIN = [0xf0c8a8, 0xe8b890, 0xd8a078, 0xb87c54, 0x8a5a3c, 0x5e3d2a], HAIR = [0x1c1714, 0x2c211a, 0x4a3422, 0x6e5034, 0xb8945c, 0x8c8a88, 0xd8d4cc];
  const TOPS = [0x3f6480, 0x4f7f78, 0xd8b050, 0xf0eee8, 0x8a9096, 0x5f7f50, 0x26364e, 0x9a88b8, 0xd0c0a0, 0x70a0c0, 0x2c2e32, 0xa8c090], PANTS = [0x2c3a52, 0x3c3e44, 0x6a6250, 0x8a8272, 0x24262a, 0x4c5a68];
  const DOGS = [0xb88a58, 0x4a3828, 0xe0d8c8, 0x2a2624];
  const linear = hex => [16, 8, 0].map(s => ((hex >> s & 255) / 255) ** 2.2); // instance colours are not converted by the shader

  // ---- Poses: a goal for every joint ----
  const [DROP, TILT, LEAN, TWIST, NOD, TURN, LA, LO, LE, RA, RO, RE, LT, LK, RT, RK, WIDE] = Array(17).keys(), JOINTS = 17, LEGS = [[LT, LK], [RT, RK]];
  const goal = new Float64Array(JOINTS);
  const legs = (g, a, k) => { g[LT] = g[RT] = a; g[LK] = g[RK] = k; };
  const arms = (g, a, o, e) => { g[LA] = g[RA] = a; g[LO] = g[RO] = o; g[LE] = g[RE] = e; };
  function crouch(g, h) { // the hips at height h, the feet flat below them
    const a = Math.acos(clamp((THIGH ** 2 + h * h - SHIN ** 2) / (2 * THIGH * h), -1, 1)), b = Math.acos(clamp((SHIN ** 2 + h * h - THIGH ** 2) / (2 * SHIN * h), -1, 1));
    g[DROP] = h - HIP; legs(g, a, -a - b);
  }
  function seated(g, seat) { // the hips on the seat, the shins upright; on the ground the knees come up
    g[DROP] = seat + 0.1 - HIP;
    const a = PI / 2 - Math.asin(clamp((seat + 0.1 - SHIN) / THIGH, -1, 0.15)); // from a high seat the shins just hang
    legs(g, a, -a);
  }
  const SITS = new Set(['sit', 'type', 'eat', 'chat']);
  const POSES = {
    stand(g, t) { g[TWIST] = 0.06 * sin(t * 0.37); g[LEAN] = 0.012 * sin(t * 1.6); arms(g, 0.04, 0.09, 0.16); g[TURN] = 0.35 * sin(t * 0.23) * sin(t * 0.41); },
    wait(g, t) { POSES.stand(g, t); g[TURN] = 0.9 * sin(t * 1.3); },
    talk(g, t, p) {
      POSES.stand(g, t); g[TURN] = 0; g[NOD] = 0.06 * sin(t * 1.9);
      if (sin(t * 0.45 + p.id) > 0) { g[RA] = 0.45 + 0.25 * sin(t * 2.3); g[RE] = 1.25 + 0.4 * sin(t * 3.1); g[LA] = 0.3 + 0.15 * sin(t * 1.7); g[LE] = 1.1; }
    },
    phone(g, t) { POSES.stand(g, t); g[RA] = 0.75; g[RO] = 0.35; g[RE] = 2.35; g[NOD] = -0.08; },
    wave(g, t) { POSES.stand(g, t); g[RA] = 2.75; g[RO] = 0.25 + 0.35 * sin(t * 8); g[RE] = 0.35; g[TURN] = 0; },
    work(g, t) { g[LEAN] = -0.22; g[LA] = 0.75 + 0.12 * sin(t * 1.4); g[LE] = 0.85; g[RA] = 0.8 + 0.35 * sin(t * 2.6); g[RE] = 0.9 - 0.3 * sin(t * 2.6); g[NOD] = -0.3; g[LO] = g[RO] = 0.1; },
    cook(g, t) { g[LEAN] = -0.08; g[LA] = 0.5; g[LE] = 1.05; g[RA] = 0.55 + 0.08 * sin(t * 4); g[RO] = 0.1 * cos(t * 4); g[RE] = 0.95; g[NOD] = -0.45; },
    sit(g, t, p) { seated(g, p.seat); arms(g, 0.42, 0.06, 0.75); g[LEAN] = 0.06 + 0.01 * sin(t * 1.5); g[TURN] = 0.4 * sin(t * 0.21 + p.id); },
    type(g, t, p) { seated(g, p.seat); arms(g, 0.5, 0.05, 1.05); g[LE] += 0.05 * sin(t * 13); g[RE] += 0.05 * sin(t * 11); g[NOD] = -0.12; },
    eat(g, t, p) { seated(g, p.seat); arms(g, 0.45, 0.08, 1.05); g[RE] = 1.05 + 0.95 * max(0, sin(t * 0.9)); g[LEAN] = -0.08; g[NOD] = -0.15; },
    chat(g, t, p) { POSES.talk(g, t, p); seated(g, p.seat); },
    lie(g, t, p) { g[TILT] = PI / 2; g[DROP] = p.seat + 0.13 - HIP; g[LEAN] = 0.012 * sin(t * 1.1); arms(g, 0.05, 0.2, 0.1); if (p.id % 2) { g[RA] = 2.7; g[RO] = 0.5; g[RE] = 1.7; } g[WIDE] = 0.08; },
    swim(g, t) { g[TILT] = -1.42; g[DROP] = -HIP - 0.08; g[LA] = 1.6 + 1.5 * sin(t * 2.4); g[RA] = 1.6 - 1.5 * sin(t * 2.4); g[LE] = g[RE] = 0.4; g[LT] = 0.22 * sin(t * 9); g[RT] = -g[LT]; g[NOD] = 0.8; },
    play(g, t) { const up = max(0, sin(t * 3.5)); if (up) g[DROP] = 0.3 * up; else crouch(g, 0.82); g[RA] = 1.2 + 1.7 * up; g[LA] = 0.8 + up; g[RE] = 0.5; g[LE] = 0.6; g[LO] = g[RO] = 0.25; g[NOD] = 0.3; },
    look(g, t, p) { // some point at it, some shade their eyes, the others just stare
      POSES.stand(g, t); g[TURN] = 0;
      if (p.id % 3 === 0) { g[RA] = PI / 2 + p.rise; g[RE] = 0.05; g[RO] = 0; } else if (p.id % 3 === 1) { g[RA] = 1.75; g[RO] = 0.35; g[RE] = 1.95; }
    },
    duck(g, t, p) { if (SITS.has(p.act)) { seated(g, p.seat); g[LEAN] = -0.5; } else if (p.act === 'lie') POSES.lie(g, t, p); else { crouch(g, 0.58); g[LEAN] = -0.55; } arms(g, 2.25, 0.2, 1.7); g[NOD] = -0.4; },
    cower(g, t) { crouch(g, 0.34); g[LEAN] = -0.6 + 0.015 * sin(t * 9); arms(g, 2.2, 0.15, 1.75); g[NOD] = -0.5; },
    pant(g, t) { crouch(g, 0.8); g[LEAN] = -0.75 + 0.04 * sin(t * 4); arms(g, 0.95, 0.05, 0.15); g[NOD] = 0.3; },
    peep(g, t) { crouch(g, 0.78); g[LEAN] = -0.2; arms(g, 0.35, 0.1, 0.7); g[TURN] = 1.15 * sin(t * 1.7); },
    walk(g, t, p) {
      const run = clamp((p.v - 1.8) / 1.6, 0, 1), s = sin(p.phase), c = cos(p.phase), a = clamp(0.22 + 0.17 * p.v, 0, 0.8), k = 0.75 + 0.9 * run;
      g[LT] = a * s + 0.12 * run; g[RT] = -a * s + 0.12 * run; g[LK] = -0.1 - 0.25 * run - k * max(0, c); g[RK] = -0.1 - 0.25 * run - k * max(0, -c);
      g[DROP] = -0.02 - 0.45 * a * a * s * s + run * (0.09 * c * c - 0.03); g[LEAN] = -0.03 - 0.16 * run; g[TWIST] = 0.1 * s;
      arms(g, 0, 0.09 + 0.06 * run, 0.22 + 1.25 * run); g[LA] = -0.75 * a * s; g[RA] = 0.75 * a * s;
      if (p.mode === 'flee' && p.wind < 0) { g[LEAN] -= 0.5; g[LO] = g[RO] = 0.8; } // a stumble
    },
  };

  // ---- Small matrices: three columns and a place, written straight into the instance arrays ----
  function turn(o, m, x, y, z, rx, ry, rz) {
    const cx = cos(rx), sx = sin(rx), cy = cos(ry), sy = sin(ry), cz = cos(rz), sz = sin(rz);
    const a = cy * cz + sy * sx * sz, b = cx * sz, c = -sy * cz + cy * sx * sz, d = -cy * sz + sy * sx * cz, e = cx * cz, f = sy * sz + cy * sx * cz, g = sy * cx, h = -sx, i = cy * cx;
    for (let k = 0; k < 3; k++) {
      const p = m[k], q = m[k + 3], r = m[k + 6];
      o[k] = p * a + q * b + r * c; o[k + 3] = p * d + q * e + r * f; o[k + 6] = p * g + q * h + r * i; o[k + 9] = p * x + q * y + r * z + m[k + 9];
    }
    return o;
  }
  const matrix = () => new Float64Array(12);

  // ---- The pavements as a network, once from the map: corners, the stretches between them and the crossings ----
  const between = (a, b, f) => a.map((v, i) => v + (b[i] - v) * f);
  function measure(e) {
    e.cum = [0];
    for (let i = 1; i < e.pts.length; i++) e.cum.push(e.cum[i - 1] + hypot(...[0, 1, 2].map(k => e.pts[i][k] - e.pts[i - 1][k])));
    e.long = e.cum.at(-1);
    return Object.assign(e, { benches: [], homes: [] });
  }
  function onEdge(e, s) {
    let i = 1;
    while (i < e.cum.length - 1 && e.cum[i] < s) i++;
    return between(e.pts[i - 1].slice(0, 3), e.pts[i], clamp((s - e.cum[i - 1]) / (e.cum[i] - e.cum[i - 1]), 0, 1));
  }
  function along(e, from, to) { // the points after `from`, up to and including `to`, both in metres along the stretch
    const up = to >= from, mid = e.pts.filter((_, i) => up ? e.cum[i] > from && e.cum[i] < to : e.cum[i] < from && e.cum[i] > to);
    return [...up ? mid : mid.reverse(), onEdge(e, to)];
  }
  const inBox = (b, x, z, r) => { const c = cos(b.yaw), s = sin(b.yaw), dx = x - b.p[0], dz = z - b.p[2]; return abs(c * dx - s * dz) < b.h[0] + r && abs(s * dx + c * dz) < b.h[2] + r; };
  const blocked = (World, [x, y, z], r = 0.25, low = 0.35) => World.grid.at([x, y + 1, z]).some(b => b.p[1] - b.h[1] < y + 1.7 && b.p[1] + b.h[1] > y + low && inBox(b, x, z, r));
  function nearest(e, at) { // the closest point on a stretch: { s: metres along it, d: distance }
    let best = { s: 0, d: Infinity };
    for (let i = 1; i < e.pts.length; i++) {
      const [ax, ay, az] = e.pts[i - 1], dx = e.pts[i][0] - ax, dz = e.pts[i][2] - az, f = clamp(((at[0] - ax) * dx + (at[2] - az) * dz) / (dx * dx + dz * dz), 0, 1), d = hypot(ax + f * dx - at[0], az + f * dz - at[2]) + max(0, abs(ay + f * (e.pts[i][1] - ay) - at[1]) - 0.1);
      if (d < best.d) best = { s: e.cum[i - 1] + f * (e.cum[i] - e.cum[i - 1]), d };
    }
    return best;
  }

  function network(World) {
    const { ROADS, LANE, EDGE, roadHeight } = World, nodes = new Map(), edges = [];
    const xz = (r, t, across) => r.axis === 'x' ? [t, across] : [across, t];
    const node = p => { const key = p[0].toFixed(1) + ',' + p[2].toFixed(1); if (!nodes.has(key)) nodes.set(key, { p, edges: [] }); return nodes.get(key); };
    const join = e => { measure(e); for (let s = 0; s <= e.long; s += 0.5) if (blocked(World, onEdge(e, s))) return; edges.push(e); e.a.edges.push(e); e.b.edges.push(e); };
    const reaches = (o, v) => v >= o.from && v < o.to;
    for (const r of ROADS) for (const side of [-1, 1]) {
      const line = r.at + side * LINE, up = t => 0.16 + roadHeight(r.axis, r.at, t), point = (t, across = line, y = up(t)) => { const [x, z] = xz(r, t, across); return [x, y, z]; };
      const cuts = ROADS.filter(o => o.axis !== r.axis && o.at >= r.from && o.at <= r.to && r.at >= o.from && r.at <= o.to && reaches(o, r.at + side * (EDGE + 1.3))
        && abs(roadHeight(r.axis, r.at, o.at) - roadHeight(o.axis, o.at, r.at)) < 1).sort((a, b) => a.at - b.at);
      let from = null;
      for (const o of cuts) {
        const before = o.at - LINE, after = o.at + LINE, zebra = r.at + side * (EDGE + 1.3), high = roadHeight(o.axis, o.at, zebra), over = t => point(t, zebra, high + 0.16), road = t => [...point(t, zebra, high + 0.06), 1];
        if (from !== null && before - from > 1) {
          const pts = [];
          for (let t = from; t < before - 1; t += 3) if (t === from || up(t - 3) !== up(t) || up(t + 3) !== up(t)) pts.push(point(t));
          pts.push(point(before));
          join({ a: node(pts[0]), b: node(pts.at(-1)), pts, axis: r.axis, line, from, side });
        }
        if (before > r.from && after < r.to) {
          const pts = [point(before), over(before), over(o.at - LANE - 0.3), road(o.at - LANE), road(o.at + LANE), over(o.at + LANE + 0.3), over(after), point(after)];
          join({ a: node(pts[0]), b: node(pts.at(-1)), pts, cross: true });
        }
        from = after < r.to ? after : null;
      }
    }
    return edges;
  }

  // ---- Homes: the ways through the house and what there is to do in its rooms ----
  const toward = (a, b) => atan2(a[0] - b[0], a[2] - b[2]); // the heading from a to b
  function activities(r) {
    const D = r.deep < 6.5 || r.kind === 'office' || r.kind === 'meeting' ? r.deep : r.deep / 2 + 0.55, L = r.long, list = [], y = r.y + (r.k ? 0.02 : 0.05);
    const at = (u, v) => { const [x, z] = r.spot(u, v); return [x, y, z]; };
    const add = (act, seat, u, v, du, dv, ...via) => list.push({ act, seat, room: r, at: at(u, v), face: toward(at(u, v), at(u + du, v + dv)), out: [...via.map(q => at(...q)), [r.lane[0], y, r.lane[1]], [r.door[0], y, r.door[1]], [r.house.x, y, r.door[1]]], user: null });
    if (r.kind === 'living') for (const du of [-0.43, 0.43]) add('sit', 0.57, D - 1.35 + du, L - 0.5, 0, -1, [D - 1.35 + du, L - 1.23], [0.9, L - 1.23]);
    if (r.kind === 'bedroom') add('lie', 0.58, D - 1.86, L - 1.12, 0, -1, [max(0.9, D - 2.65), L - 1.12]);
    if (r.kind === 'kitchen') { add('cook', 0, D - 0.95, 1.95, 1, 0, [0.9, 1.95]); for (const s of [-1, 1]) add('eat', 0.48, D - 1.75, L - 1.15 + s * 0.62, 0, -s, [D - 2.3, L - 1.15 + s * 0.62], [0.9, L - 1.15 + s * 0.62]); }
    if (r.kind === 'study') add('type', 0.54, D - 1.5, L - 1.14, 0, 1, [0.9, L - 1.14]);
    if (r.kind === 'dining') { const u = max(2.35, D - 1.75), dv = min(1.8, L - 2) / 4; for (const s of [-dv, dv]) add('eat', 0.48, u - 0.62, L / 2 + 0.3 + s, 1, 0, [0.9, L / 2 + 0.3 + s]); }
    if (r.kind === 'office') for (let u = 2.4; u < D - 0.7; u += 2.1) for (let v = 1.35; v < L - 1.1 && u + 0.7 < (v < 1.7 ? D - 1 : D); v += 2.1) add('type', 0.54, u, v + 0.72, 0, -1, [u - 0.6, v + 0.85], [u - 0.6, min(L - 0.3, v + 1.35)], [0.9, min(L - 0.3, v + 1.35)]);
    if (r.kind === 'meeting') { const u = D / 2 + 0.7, long = min(D - 3, 4); for (let i = 0; i < floor(long / 0.8); i++) add('chat', 0.48, u - long / 2 + 0.5 + i * 0.8, L / 2 - 0.6, 0, 1, [u - long / 2 + 0.5 + i * 0.8, L / 2 - 1.05], [0.9, L / 2 - 1.05]); }
    add('phone', 0, 0.7, L - 0.75, 1, 0); // also the place to hide: out of sight of the door
    list.at(-1).hide = true;
    return list;
  }
  function homes(World, edges) {
    const at = new Map(World.shelters.filter(h => h.rooms).map(h => [h.x + ',' + h.z, h]));
    return World.buildings.filter(b => at.has(b.x + ',' + b.z)).map(b => {
      const h = at.get(b.x + ',' + b.z), H = { h, b, spots: null }, dir = b.street;
      if (dir) {
        const gate = b.z + dir * (b.tiers[0].l + b.reach + World.EDGE - LINE), e = edges.find(e => e.axis === 'x' && abs(e.line - gate) < 0.2 && b.x > e.from + 2 && b.x < e.from + e.long - 2);
        if (e) { Object.assign(H, { e, s: b.x - e.from, front: [[b.x, 0.05, b.z + dir * (h.l - 1)], [b.x, 0.05, b.z + dir * (h.l + 0.3)], [b.x, 0.05, b.z + dir * (h.l + 1.3)], [b.x, 0.16, gate]] }); e.homes.push(H); }
      }
      return H;
    });
  }
  const spotsOf = H => H.spots ??= H.h.rooms.flatMap(r => activities(Object.assign(r, { house: H.h })));
  const stairs = (h, from, to) => Array.from({ length: abs(to - from) }, (_, i) => to > from
    ? h.climb.map(([x, z, y]) => [x, y + (from + i) * h.rise + 0.04, z])
    : h.climb.map(([x, z, y]) => [x, y + (from - i - 1) * h.rise + 0.04, z]).reverse()).flat();

  function create(World, view, { floorAt = World.floor } = {}) {
    const r = World.rng(4711), pick = list => list[floor(r() * list.length)], range = (a, b) => a + r() * (b - a);
    // The street furniture has to be there to find the benches and to see which pavements are free
    World.chunks.filter(c => c.y === 2 && !c.far && !c.indoor).forEach(World.load);
    const edges = network(World), houses = homes(World, edges), dwellings = houses.filter(H => H.e), offices = houses.filter(H => !H.b.street);
    const paths = edges.filter(e => !e.cross && e.long > 8), streets = [...paths];
    for (const b of new Set(World.chunks.filter(c => c.data && c.y === 2 && !c.far).flatMap(c => c.data.boxes))) {
      const x = b.h[0] === 0.8 && b.h[2] === 0.25, z = b.h[2] === 0.8 && b.h[0] === 0.25;
      if (!x && !z || abs(b.p[1] - 0.35) > 0.01) continue;
      const [t, across] = x ? [b.p[0], b.p[2]] : [b.p[2], b.p[0]], e = paths.find(e => e.axis === (x ? 'x' : 'z') && abs(across - e.line - e.side * (World.EDGE - 0.55 - LINE)) < 0.1 && t > e.from + 1 && t < e.from + e.long - 1);
      if (e) for (const d of [-0.4, 0.4]) { const v = e.line + e.side * 0.6, at = x ? [t + d, 0.16, v] : [v, 0.16, t + d], line = x ? [t + d, 0.16, e.line] : [e.line, 0.16, t + d]; e.benches.push({ at, seat: 0.42, act: 'sit', face: toward(at, line), out: [line], s: t + d - e.from, user: null }); }
    }

    // ---- Ways. A place is { e, s } on a pavement (perhaps a bench beside it) or { H, spot } in a house ----
    const leave = q => q.H ? { pts: [...q.spot.out, ...stairs(q.H.h, q.spot.room.k, 0), ...q.H.front ?? []], e: q.H.e, s: q.H.s } : { pts: [...q.spot?.out ?? []], e: q.e, s: q.s };
    function go(from, to) { // both in one house, or on or beside the same stretch of pavement
      if (from.H && from.H === to.H) return [...from.spot.out, ...stairs(from.H.h, from.spot.room.k, to.spot.room.k), ...[...to.spot.out].reverse(), to.spot.at];
      const a = leave(from), b = leave(to);
      return [...a.pts, ...along(a.e, a.s, b.s), ...b.pts.reverse(), ...to.spot ? [to.spot.at] : []];
    }
    function send(p, way, place, act, time, face = null) {
      if (p.spot) p.spot.user = null;
      p.spot = place.spot ?? null; if (p.spot) p.spot.user = p;
      p.way = way; p.leg = 0; p.next = null; p.goal = { place, act, time, face };
      if (!way.length) arrive(p);
    }
    const sendTo = (p, to, time) => send(p, go(p.place, to), to, to.spot.act, time, to.spot.face);
    function arrive(p) {
      const { place, act, time, face, den, back } = p.goal;
      p.way = null;
      if (back) { Object.assign(p, p.then); p.then = p.track = p.den = null; return; }
      if (!place) { p.den = den; p.act = act ?? 'cower'; if (den) p.face = den.face; return; }
      p.place = place; p.act = act; p.left = time; p.seat = place.spot?.seat ?? place.seat ?? 0;
      if (face !== null) p.face = face;
      if (place.trail) p.trail = place.trail;
    }
    const ahead = (e, dir) => {
      const node = dir > 0 ? e.b : e.a, o = node.edges.filter(o => o !== e);
      return o.map(o => ({ e: o, dir: o.a === node ? 1 : -1 }));
    };
    const cut = (pts, d) => { // the same way, d metres shorter
      for (let i = pts.length - 1; i > 0; i--) { const l = hypot(pts[i][0] - pts[i - 1][0], pts[i][2] - pts[i - 1][2]); if (l > d) return [...pts.slice(0, i), between(pts[i].slice(0, 3), pts[i - 1], d / l)]; d -= l; }
      return pts.slice(0, 1);
    };

    // ---- What people do next when they have finished something ----
    function stroll(p) {
      const start = leave(p.place), way = start.pts, jog = p.role === 'jog';
      let { e, s } = start, dir = p.dir, left = jog ? 6 + floor(r() * 6) : 1 + floor(r() * 3), waited = p.next;
      for (let guard = 0; guard < 60; guard++) {
        const end = dir > 0 ? e.long : 0, room = abs(end - s);
        if (left <= 0 && !e.cross && room > 7) {
          const bench = !jog && !p.mate && !p.dog && r() < (p.sitter ? 1 : 0.4) && e.benches.find(b => !b.user && (b.s - s) * dir > 1);
          p.dir = dir;
          if (bench) return send(p, [...way, ...along(e, s, bench.s), bench.at], { e, s: bench.s, spot: bench }, 'sit', range(30, 110), bench.face);
          const to = s + dir * range(4, room - 2), act = p.mate ? 'talk' : jog ? 'pant' : pick(['stand', 'phone', 'phone', 'wave', 'stand']);
          return send(p, [...way, ...along(e, s, to)], { e, s: to }, act, act === 'wave' ? 4 : jog ? range(5, 12) : range(8, p.mate ? 60 : 30));
        }
        way.push(...along(e, s, end)); left--;
        const ways = ahead(e, dir), on = waited ?? (ways.length ? pick(ways) : { e, dir: -dir });
        if (on.e.cross && !waited && !jog && r() < 0.35) { p.dir = dir; send(p, way, { e, s: end }, 'wait', range(2, 6)); p.next = on; return; }
        waited = null; ({ e, dir } = on); s = dir > 0 ? 0 : e.long;
      }
      p.left = 5;
    }
    const free = (H, ok = () => true) => spotsOf(H).filter(s => !s.user && !s.hide && ok(s));
    const inside = (p, H, ok) => { const list = free(H, ok), spot = pick(list.length ? list : spotsOf(H)); return { H, spot }; };
    function dwell(p) { // at home, at a neighbour's, or outside on the own stretch of pavement
      const H = p.home, long = range(25, 90);
      if (p.place.H !== H) return sendTo(p, inside(p, H), long);
      if (H.e && r() < 0.35) {
        const near = H.e.homes.filter(o => o !== H && abs(o.s - H.s) < 90), bench = H.e.benches.find(b => !b.user && abs(b.s - H.s) < 60);
        if (near.length && r() < 0.4) return sendTo(p, inside(p, pick(near), s => s.act === 'sit' || s.act === 'eat'), long);
        if (bench && r() < 0.4) return sendTo(p, { e: H.e, s: bench.s, spot: bench }, long);
        const s = clamp(H.s + pick([-1, 1]) * range(2, 45), 3, H.e.long - 3), to = { e: H.e, s };
        return send(p, go(p.place, to), to, pick(['phone', 'stand', 'wave']), range(6, 25));
      }
      sendTo(p, inside(p, H), long);
    }
    // Quay, ship and beach: everybody has a base, and only walks where the straight line there is free
    function line(a, b, rise = 0) { // the points of the straight way over the ground, or null; rise: how high the seat or lounger is that it starts from
      const long = hypot(b[0] - a[0], b[2] - a[2]), mx = (a[0] + b[0]) / 2, mz = (a[2] + b[2]) / 2, pts = [], n = Math.ceil(long / 0.5);
      World.chunks.filter(c => !c.data && hypot(c.x - mx, c.z - mz) < c.r + long / 2 + 1).forEach(World.load);
      for (let i = 1, y = a[1]; i <= n; i++) {
        const [x, , z] = between(a, b, i / n), ground = floorAt(x, z), start = i <= (rise > 0.4 ? 1 : 3) && rise > 0.02;
        if (abs(ground - y) > (start ? 0.7 : 0.3) || blocked(World, [x, ground, z], 0.3, start ? 0.8 : 0.35) || World.rock?.(x, ground + 1.2, z) < 0.5) return null;
        y = ground; if (i % 2 === 0 || i === n) pts.push([x, y, z]);
      }
      return pts;
    }
    function shift(p) {
      if (p.trail.length > 1) return send(p, [...p.trail].reverse().slice(1), { trail: [p.base.at], seat: p.base.seat }, p.base.act, range(15, 60), p.base.face);
      if (p.swims) return send(p, Array.from({ length: 13 }, (_, i) => { const a = i * PI / 6; return [p.base.at[0] + 2.5 * sin(a), p.base.at[1], p.base.at[2] + 2.5 * cos(a) - 2.5]; }), { trail: [p.base.at] }, 'swim', range(1, 9), p.base.face);
      if (!p.rounds?.length) { p.left = 60; return; }
      const way = pick(p.rounds);
      send(p, way, { trail: [p.base.at, ...way], seat: way.seat }, way.act ?? pick(p.group === 'harbour' ? ['work', 'talk', 'stand', 'phone'] : ['stand', 'stand', 'wave']), range(8, 40), way.face ?? null);
    }
    function plan(p) {
      if (p.base) return shift(p);
      if (p.home) return dwell(p);
      if (p.mate?.follows === p) { // the friend walks a metre behind and stops when this one stops
        const m = p.mate, from = [...p.at];
        if (m.way) { p.left = 1; return; }
        stroll(p);
        if (!p.way || p.goal.act === 'wait' && p.way.length < 2) return;
        const { place, act, time } = p.goal, back = m.dir = p.dir;
        send(m, cut([from, ...p.way], 0.95), { e: place.e, s: clamp(place.s - back * 0.95, 0, place.e.long) }, act, Infinity);
        return;
      }
      stroll(p);
    }

    // ---- Hiding. Who flees keeps in `then` what they were doing; `track` is the way they ran, and the way back ----
    const part = p => { if (p.mate) { for (const q of [p, p.mate]) { q.mate = q.follows = null; if (q.left === Infinity) q.left = 2; if (q.goal?.time === Infinity) q.goal.time = 2; } } };
    const CELL = 0.5, SIDE = 128, HALF = SIDE / 2, DX = [1, -1, 0, 0, 1, 1, -1, -1], DZ = [0, 0, 1, -1, 1, -1, 1, -1]; // the search looks at squares of this size, up to 32 m to every side
    const square = (i, k) => (i + 5000) * 10000 + k + 5000, tile = (x, z) => (floor(x / 12) + 500) * 1000 + floor(z / 12) + 500, roofs = new Map(), doorAt = new Map();
    const homeOf = new Map(houses.map(H => [H.h, H]));
    for (const h of World.shelters) {
      const roof = { h, H: homeOf.get(h) };
      for (let x = floor((h.x - h.w) / 12); x <= floor((h.x + h.w) / 12); x++) for (let z = floor((h.z - h.l) / 12); z <= floor((h.z + h.l) / 12); z++) { const t = tile(x * 12, z * 12); if (!roofs.has(t)) roofs.set(t, []); roofs.get(t).push(roof); }
      if (roof.H) for (const dir of [-1, 1]) doorAt.set(square(Math.round(h.x / CELL), Math.round((h.z + dir * (h.l + 1.3)) / CELL)), { H: roof.H, dir });
    }
    function roofOver(x, y, z) { const near = roofs.get(tile(x, z)); if (near) for (const o of near) if (abs(x - o.h.x) < o.h.w && abs(z - o.h.z) < o.h.l && y < o.h.h) return o; return null; }
    const houseAt = at => roofOver(at[0], at[1], at[2])?.H ?? null;
    const porch = (h, dir) => [[h.x, 0.05, h.z + dir * (h.l - 1)], [h.x, 0.05, h.z + dir * (h.l + 0.3)], [h.x, 0.05, h.z + dir * (h.l + 1.3)]]; // out of the house by one of its two doors
    const onLane = ([x, y, z], more = 0) => World.ROADS.some(r => { const t = r.axis === 'x' ? x : z, across = r.axis === 'x' ? z : x; return t > r.from && t < r.to && abs(across - r.at) < World.LANE + more && abs(y - roadHeight(r.axis, r.at, t)) < 1; });
    const { roadHeight } = World, hull = (x, z) => World.dry?.some(d => abs(x - d.x) < d.w && abs(z - d.z) < d.l), wet = (x, y, z) => y < 0.3 && World.inLake(x, z, 0.4) || !!World.RIVER?.wet(x, y - 0.05, z) || !!World.FOREST && y < World.FOREST.WATER + 0.05 && hypot(x - World.FOREST.LAKE[0], z - World.FOREST.LAKE[1]) < 40;
    function stand(x, z, y) { // the height of the ground, deck or step here for somebody who comes from the height y; NaN: a wall, a hole, water, a house (those are entered by the door)
      let top = floorAt(x, z);
      for (const b of World.grid.at([x, y + 0.2, z])) { const t = b.p[1] + b.h[1]; if (t > top && t < y + 0.4 && inBox(b, x, z, 0)) top = t; }
      return abs(top - y) > 0.45 || roofOver(x, top, z)?.H || top < -1.45 && top < y - 0.04 && !hull(x, z) || wet(x, top, z) || blocked(World, [x, top, z], 0.34, 0.25) // out of the sea, but not into it; and round logs and low benches
        || World.rock?.(x, top + 1.2, z) < 0.5 || World.rock?.(x, top + 0.7, z) < 0.3 ? NaN : top;
    }
    const firm = new Map(); let looked = 0;
    function foot(i, k, y) { // the same for a square, remembered
      const key = square(i, k) * 1000 + clamp(Math.round(y * 2) + 20, 0, 999), old = firm.get(key);
      if (old !== undefined) return old;
      if (firm.size > 60000) firm.clear();
      looked++; const now = stand(i * CELL, k * CELL, y); firm.set(key, now); return now;
    }
    // Is somebody who crouches here out of sight of `from`, behind something not further away than `reach`? Posts, lamps and panes hide nobody
    function hidden([x, y, z], from, reach) {
      const X = from[0] - x, Z = from[2] - z;
      for (const up of [0.4, 1]) {
        const y0 = y + up, Y = from[1] - y0, long = hypot(X, Y, Z); let shut = false;
        for (let t = 0; t < min(long, reach) && !shut; t += 3) {
          const f = t / long;
          for (const b of World.grid.at([x + X * f, y0 + Y * f, z + Z * f])) if (max(b.h[0], b.h[2]) > 0.24 && min(b.h[0], b.h[2]) > 0.035 && cuts(b, x, y0, z, X, Y, Z)) { shut = true; break; }
        }
        if (!shut && World.rock) for (let t = 0.6; t < min(long, reach + 3) && !shut; t += 0.6) shut = World.rock(x + X * t / long, y0 + Y * t / long, z + Z * t / long) < 0;
        if (!shut) return false;
      }
      return true;
    }
    function cuts(b, x, y, z, X, Y, Z, thick = 0) { // does the line from x, y, z along X, Y, Z go through the box?
      const c = cos(b.yaw), s = sin(b.yaw), dx = x - b.p[0], dz = z - b.p[2]; let a = 0, e = 1;
      for (let k = 0; k < 3; k++) {
        const o = k === 0 ? c * dx - s * dz : k === 1 ? y - b.p[1] : s * dx + c * dz, v = k === 0 ? c * X - s * Z : k === 1 ? Y : s * X + c * Z, h = b.h[k] + thick;
        if (abs(v) < 1e-6) { if (abs(o) > h) return false; continue; }
        const p = (-h - o) / v, q = (h - o) / v; a = max(a, min(p, q)); e = min(e, max(p, q));
        if (a > e) return false;
      }
      return true;
    }
    const taken = (at, p) => list.some(o => o !== p && o.refuge && hypot(o.refuge[0] - at[0], o.refuge[1] - at[1], o.refuge[2] - at[2]) < 0.65);
    function fly(p, way, den = null) { p.way = way; p.leg = 0; p.goal = { den }; p.refuge = way.at(-1); p.seat = 0; p.quiet = 0; }
    function flee(p, from) { // to another place to hide; does nothing if they first have to come out of a house, or if they are cornered
      const w = p.way, back = w && p.goal.back, H = houseAt(p.at), here = s => H && s?.room?.house === H.h; let way = null, den = null;
      if (p.swims) return;
      if (w && H) { // on the way through a house: back into the room, or on into it
        den = back ? p.den : p.place.spot;
        if (here(den)) way = [...w.slice(0, p.leg).reverse(), den.at]; else if (!back && here(den = p.goal.place.spot)) way = w.slice(p.leg); else return;
      }
      const again = !!p.then;
      if (back) p.track = [...w.slice(p.leg).reverse(), [...p.at]];
      else if (!again) { p.then = { way: w, leg: p.leg, goal: p.goal, act: p.act, seat: p.seat, face: p.face }; p.den = w ? null : p.place.spot ?? null; p.track = [[...p.at]]; }
      p.way = null;
      if (way) return fly(p, way, den);
      const s = p.den; let pre = w ? [] : s?.out ?? [];
      if (H && here(s)) {
        const gap = at => hypot(at[0] - from[0], at[1] + 1 - from[1], at[2] - from[2]), hides = spotsOf(H).filter(o => o.hide && o !== s && abs(o.room.k - s.room.k) < 2 && !taken(o.at, p)), corner = hides.find(o => o.room === s.room);
        if (corner && !s.hide && houseAt(from) !== H) return fly(p, [...s.out.slice(0, -2), corner.at], corner);
        const ways = [...hides.map(o => ({ way: go({ H, spot: s }, { H, spot: o }), den: o, score: gap(o.at) + (o.room.k > s.room.k ? 6 : 0) + r() * 6 })), ...[-1, 1].map(dir => { const out = porch(H.h, dir); return { way: [...s.out, ...stairs(H.h, s.room.k, 0), ...out], score: gap(out[2]) + r() * 8 }; })]
          .filter(o => nearest(measure({ pts: [p.at, ...o.way] }), from).d > min(2, 0.7 * gap(p.at))); // past the drone only if it is at their throat
        if (!ways.length) return; // cornered
        const best = ways.reduce((a, b) => b.score > a.score ? b : a);
        if (best.den) return fly(p, best.way, best.den);
        pre = best.way;
      }
      p.pre = pre; p.again = again && !w; p.seeks = true; queue.push(p);
    }

    // The search: from where they are over the free squares, the nearest first, until nothing better can come. One at a time, a few squares per frame
    const cost = new Float32Array(SIDE * SIDE), high = new Float32Array(SIDE * SIDE), came = new Int32Array(SIDE * SIDE), seen = new Int32Array(SIDE * SIDE), heap = [], queue = [], open = [];
    let hunt = null, round = 0;
    function push(v) { let i = heap.push(v) - 1; for (let u; i > 0 && heap[u = (i - 1) >> 1] > v; i = u) heap[i] = heap[u]; heap[i] = v; }
    function pop() { const top = heap[0], v = heap.pop(); if (heap.length) { let i = 0, c; while ((c = 2 * i + 1) < heap.length) { if (heap[c + 1] < heap[c]) c++; if (heap[c] >= v) break; heap[i] = heap[c]; i = c; } heap[i] = v; } return top; }
    const reach = (j, g, y, i) => { if (seen[j] === round && cost[j] <= g) return; seen[j] = round; cost[j] = g; high[j] = y; came[j] = i; push(floor(g * 64) << 14 | j); };
    function begin(p) {
      const at = p.pre.at(-1) ?? p.at, i0 = Math.round(at[0] / CELL) - HALF, k0 = Math.round(at[2] / CELL) - HALF;
      hunt = { p, at, i0, k0, door: range(6, 12), best: null, far: null }; heap.length = 0; round++;
      World.chunks.filter(c => !c.data && hypot(c.x - at[0], c.z - at[2]) < c.r + HALF * CELL).forEach(World.load);
      const seeds = []; for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) seeds.push([(i0 + HALF + a) * CELL, at[1], (k0 + HALF + b) * CELL, HALF + a + (HALF + b) * SIDE]);
      let n = 0; for (const q of seeds.sort((a, b) => hypot(a[0] - at[0], a[2] - at[2]) - hypot(b[0] - at[0], b[2] - at[2]))) {
        const y = foot(i0 + q[3] % SIDE, k0 + floor(q[3] / SIDE), at[1]);
        if (y === y && !World.grid.at([at[0], y + 1.1, at[2]]).some(b => cuts(b, at[0], y + 1.1, at[2], q[0] - at[0], 0, q[2] - at[2], 0.2))) { reach(q[3], hypot(q[0] - at[0], q[2] - at[2]), y, -1); if (++n > 2) break; }
      }
    }
    function judge(i, g, x, y, z, d) { // is this square a place to hide?
      const h = hunt, p = h.p, door = doorAt.get(square(h.i0 + i % SIDE, h.k0 + floor(i / SIDE)));
      if (door && d > 4 && door.H !== h.foe && door.H.h !== p.den?.room?.house && !(h.best?.score <= g - h.door - 0.3 * min(d, 20))) h.best = { i, score: g - h.door - 0.3 * min(d, 20), door };
      if (!h.far || g * 0.4 - d < h.far.score) { if (!onLane([x, y, z]) && !taken([x, y, z], p)) h.far = { i, score: g * 0.4 - d }; }
      if (d < 5 || hypot(x - p.at[0], z - p.at[2]) < (p.again ? 6 : 2)) return;
      const score = g - 0.3 * min(d, 20) - (roofOver(x, y, z) ? 5 : 0) + (d < 9.5 ? 8 : 0);
      if (!(h.best?.score <= score) && hidden([x, y, z], h.from, 3) && !onLane([x, y, z], 0.5) && !taken([x, y, z], p)) h.best = { i, score };
    }
    function search(from, dt) {
      for (let left = (200 + 50 * min(queue.length, 4)) * clamp(dt * 60, 1, 3); left > 0; left--) { // more when many wait or the frames are long
        if (!hunt) {
          const p = queue.shift(); if (!p) return;
          if (p.mode !== 'flee' || p.mark?.gone) { p.seeks = false; continue; }
          begin(p); hunt.from = [...from]; hunt.foe = houseAt(from); left -= 30;
        }
        const h = hunt;
        if (!heap.length || heap[0] >> 14 > 64 * (h.best ? h.best.score + 18 : 38)) { hunt = null; found(h); left -= 20; continue; }
        const i = pop() & 16383, a = i % SIDE, b = floor(i / SIDE);
        if (seen[i] === -round) continue;
        seen[i] = -round;
        const x = (h.i0 + a) * CELL, z = (h.k0 + b) * CELL, y = high[i], g = cost[i], flat = hypot(x - h.from[0], z - h.from[2]);
        judge(i, g, x, y, z, hypot(flat, y + 1 - h.from[1]));
        if (a < 1 || b < 1 || a > SIDE - 2 || b > SIDE - 2) continue;
        const slow = CELL * (1 + (h.from[1] - y < 8 ? 4 * max(0, 1 - flat / 7) : 0)), was = looked; // round the drone, not under it
        for (let n = 0; n < 8; n++) {
          const j = i + DX[n] + DZ[n] * SIDE; if (n < 4) open[n] = false;
          if (n > 3 && !(open[DX[n] > 0 ? 0 : 1] && open[DZ[n] > 0 ? 2 : 3])) continue;
          const up = foot(h.i0 + a + DX[n], h.k0 + b + DZ[n], y);
          if (!(abs(up - y) < 0.45)) continue;
          if (n < 4) open[n] = true;
          if (seen[j] !== -round) reach(j, g + slow * (n > 3 ? 1.42 : 1), up, i);
        }
        left -= looked - was;
      }
    }
    function straight(a, b) { // the points of the straight way over free squares, or null
      const long = hypot(b[0] - a[0], b[2] - a[2]), n = Math.ceil(long / 0.25), pts = []; let y = a[1];
      for (let i = 1; i <= n; i++) {
        const x = a[0] + (b[0] - a[0]) * i / n, z = a[2] + (b[2] - a[2]) * i / n, up = i < n && i % 2 ? foot(Math.round(x / CELL), Math.round(z / CELL), y) : stand(x, z, y);
        if (!(abs(up - y) < 0.45)) return null;
        y = up; if (i === n || i % 2 === 0) pts.push([x, y, z]);
      }
      return pts;
    }
    function found({ p, i0, k0, best, far }) {
      p.seeks = false; const end = best ?? far, pts = [];
      if (!end) return; // shortcut: hemmed in by things the squares are too coarse for; they cower. A finer grid when that happens often
      for (let i = end.i; i >= 0; i = came[i]) pts.unshift([(i0 + i % SIDE) * CELL, high[i], (k0 + floor(i / SIDE)) * CELL]);
      const way = [...p.pre, pts[0]]; let den = null;
      for (let a = 0, b; a < pts.length - 1; a = b) { let leg = null; for (b = min(a + 16, pts.length - 1); b > a + 1 && !(leg = straight(pts[a], pts[b])); b--); way.push(...leg ?? [pts[b]]); }
      if (best?.door) {
        const { H, dir } = best.door, h = H.h, from = p.at, worth = new Map(spotsOf(H).filter(s => s.hide).map(s => [s, (taken(s.at, p) ? 100 : 0) + s.room.k * 5 + r() * 8]));
        den = [...worth.keys()].reduce((a, b) => worth.get(b) < worth.get(a) ? b : a);
        way.push(...[...den.out, ...stairs(h, den.room.k, 0), ...porch(h, dir)].reverse(), den.at);
      }
      fly(p, way, den);
      if (!best) p.goal.act = 'pant';
    }
    function home(p) { // it has been quiet: back the way they came, and on with what they were doing. shortcut: after a long chase that is a long walk; search a shorter way when it matters
      p.mode = 'calm'; p.fear = 0; p.bored = range(5, 12); p.left = range(0.5, 3); p.refuge = null;
      if (p.then) { p.way = p.track.reverse(); p.leg = 0; p.goal = { back: true }; }
    }
    function react(p, dt, from, noise, d) {
      const loud = noise > 5, heard = d < (houseAt(p.at) ? noise * 0.5 : loud ? noise : noise * 1.5), close = loud && d < 6;
      p.bored = max(0, p.bored - dt); p.heard = heard;
      p.fear = close ? p.fear + dt * (d < 3 ? 2 : 1) : max(0, p.fear - dt * 0.3);
      if (p.mode !== 'flee' && close && (d < 1.6 || p.fear > p.nerve)) { p.mode = 'flee'; p.quiet = 0; p.wind = range(4, 9); part(p); return flee(p, from); }
      if (p.mode === 'calm') {
        if (close) { p.mode = 'duck'; p.quiet = 0; } else if (heard && !p.bored) { p.mode = 'look'; p.gaze = range(3, 8); }
      } else if (p.mode === 'look') {
        p.gaze -= dt;
        if (close) { p.mode = 'duck'; p.quiet = 0; } else if (p.gaze < 0 || !heard && (p.gaze -= dt * 2) < 0) { p.mode = 'calm'; p.bored = range(8, 20); }
      } else if (p.mode === 'duck') {
        p.quiet = d > 8 || !loud ? p.quiet + dt : 0;
        if (p.quiet > 1.2) { p.mode = 'look'; p.gaze = range(2, 5); }
      } else if (p.way) { // running; whoever was in the middle of a house gets to choose when they are out
        p.quiet = 0; if (p.goal.den === undefined) flee(p, from);
      } else if (!p.seeks) {
        p.quiet = d > 22 || !heard ? p.quiet + dt : min(p.quiet, 0) - dt;
        if (p.quiet < -1 && d < 9) { p.quiet = -0.4; if (d < 3.5 || !hidden(p.at, from, 9)) flee(p, from); } // found: on to the next place
        if (p.quiet > p.calm + 2.5) home(p); // they have peeped out before
      }
    }

    // ---- Moving ----
    function recall(track, q) { const k = track.findIndex(o => hypot(o[0] - q[0], o[1] - q[1], o[2] - q[2]) < 0.3); if (k < 0) track.push(q); else track.length = k + 1; } // without the rounds they ran
    function advance(p, dt) {
      const still = p.mode === 'look' && (p.role !== 'jog') || p.mode === 'duck', fleeing = p.mode === 'flee', goal = !p.way || still ? 0 : fleeing ? p.wind < 0 ? 1.5 : p.dash : p.goal.back ? p.pace * 0.8 : p.pace;
      if (fleeing && p.way && (p.wind -= dt) < -1.2) p.wind = range(5, 11); // now and then they stumble
      p.v = goal > p.v ? min(goal, p.v + 5 * dt) : goal === 0 && !p.way ? 0 : max(goal, p.v - 7 * dt);
      if (!p.way) { if (p.mode === 'calm' && (p.left -= dt) <= 0) plan(p); return; }
      let go = p.v * dt;
      p.phase += go / (0.42 + 0.2 * p.v) * PI / 2;
      while (p.way && go > 0) {
        const q = p.way[p.leg], dx = q[0] - p.at[0], dy = q[1] - p.at[1], dz = q[2] - p.at[2], l = hypot(dx, dy, dz);
        if (abs(dx) + abs(dz) > 0.02) p.face = atan2(-dx, -dz);
        if (l <= go) { p.at[0] = q[0]; p.at[1] = q[1]; p.at[2] = q[2]; go -= l; if (fleeing && p.goal.den !== undefined) recall(p.track, q); if (++p.leg >= p.way.length) arrive(p); } else { const f = go / l; p.at[0] += dx * f; p.at[1] += dy * f; p.at[2] += dz * f; go = 0; }
      }
    }

    // ---- Everybody ----
    const list = [], linearOf = new Map(), dye = hex => { if (!linearOf.has(hex)) linearOf.set(hex, linear(hex)); return linearOf.get(hex); };
    function person(group, extra) {
      const id = list.length, woman = r() < 0.5, bare = r() < 0.35, skin = pick(SKIN), legsOf = pick(PANTS), worker = group === 'harbour';
      const p = {
        id, group, role: 'walk', at: [0, 0, 0], face: 0, heading: 0, dir: r() < 0.5 ? 1 : -1, way: null, leg: 0, goal: null, place: null, spot: null, next: null, act: 'stand', left: 0, seat: 0,
        v: 0, pace: range(1.1, 1.55), dash: range(3.8, 5), phase: r() * 6, clock: r() * 100, owed: 0, side: 0, mode: 'calm', fear: 0, quiet: 0, bored: 0, gaze: 0, rise: 0, heard: false, wind: 0, then: null, track: null, den: null, refuge: null, pre: null, again: false, seeks: false, base: null, rounds: null, swims: false, trail: null, home: null, mate: null, follows: null, sitter: null, dog: null, mark: null, dyes: null, pack: false, poles: false, // all of the same shape: twice as quick to go through
        nerve: range(1, 2.4), calm: range(4, 8),
        size: range(0.93, 1.06) * (woman ? 0.96 : 1), girth: range(0.92, 1.1), pose: new Float64Array(JOINTS), chest: [0, 0, 0],
        head: worker ? 'helmet' : woman ? 'long' : r() < 0.15 ? 'cap' : 'hair', skirt: !worker && woman && r() < 0.4, vest: worker,
        wear: { skin, hair: pick(HAIR), hat: worker ? pick([0xf4f4ee, 0xf0c020]) : pick(TOPS), top: worker ? 0xd8e020 : pick(TOPS), legs: legsOf, shin: !worker && (bare || group === 'beach') ? skin : legsOf }, ...extra,
      };
      if (p.skirt) p.wear.shin = skin;
      list.push(p);
      return p;
    }
    const put = (p, place, act, time, face = null) => { p.goal = { place, act, time, face }; const [x, y, z] = place.spot?.at ?? place.trail?.at(-1) ?? onEdge(place.e, place.s); p.at = [x, y, z]; if (place.spot) { p.spot = place.spot; place.spot.user = p; } arrive(p); p.heading = p.face; return p; };
    const spread = () => { const a = pick(streets), b = pick(streets), far = e => hypot(...e.a.p); return r() < 0.5 && far(b) < far(a) ? b : a; }; // a little busier in the middle

    // The quay and the beach, if they are there
    const known = pose => POSES[pose] && pose !== 'walk' ? pose : { drive: 'sit', sleep: 'lie', crouch: 'work', walk: 'stand' }[pose] ?? 'stand';
    const AREAS = [['harbour', World.harbourSpots], ['beach', World.beachSpots], ...(World.areas ?? []).map(a => [a.name, a])].filter(([, a]) => a);
    for (const [group, { people: spots = [] }] of AREAS) for (const [x, y, z, pose, heading = 0, rounds] of spots) { // y is what they stand, sit or lie on, the heading looks to (sin, cos)
      const near = spots.some(o => (o[0] !== x || o[2] !== z) && hypot(o[0] - x, o[1] - y, o[2] - z) < 1.7), kind = known(pose), act = near ? { stand: 'talk', sit: 'chat' }[kind] ?? kind : kind;
      const seat = SITS.has(act) || act === 'lie' ? clamp(y - floorAt(x + 0.5 * sin(heading), z + 0.5 * cos(heading)), 0.02, 0.5) : 0, base = { at: [x, y - seat, z], act, face: heading + PI, seat };
      const p = person(group, { base, rounds, swims: act === 'swim', role: 'base' });
      if (p.swims) p.pace = 0.7;
      put(p, { trail: [base.at], seat }, act, range(5, 60), base.face);
    }
    // Some of them have somewhere to go now and then: to each other on the quay, down to the water on the beach
    const quayside = list.filter(p => p.group === 'harbour' && p.at[1] < 1 && !SITS.has(p.act) && !p.swims);
    for (const p of quayside.filter((_, i) => i % 2)) p.rounds = quayside.filter(o => { const d = hypot(o.at[0] - p.at[0], o.at[2] - p.at[2]); return d > 4 && d < 45; }).slice(0, 8).map(o => line(p.at, cut([p.at, o.at], 1.2)[1])).filter(Boolean);
    for (const p of list.filter((p, i) => p.group === 'beach' && i % 3 === 0 && (p.act === 'lie' || p.seat < 0.4) && p.at[2] > 404 && p.at[2] < 420)) p.rounds = [-2.2, 2.2, 0].map(dx => line(p.at, [p.at[0] + dx, 0, 425], p.seat)).filter(Boolean);
    for (const [group, { walk = [], walkers = 12, hikers }] of AREAS) {
    const beach = [];
    for (const loop of walk) { // closed rounds, cut into stretches like a pavement
      const n = max(2, Math.round(loop.length / 10)), at = i => floor(i * loop.length / n), nodes = Array.from({ length: n }, (_, i) => ({ p: loop[at(i)], edges: [] }));
      nodes.forEach((a, i) => { const b = nodes[(i + 1) % n], e = measure({ a, b, pts: [...loop.slice(at(i), at(i + 1)), b.p] }); a.edges.push(e); b.edges.push(e); beach.push(e); });
    }
    paths.push(...beach);
    if (beach.length && hikers) for (let i = 0; i < walkers; i++) { // two of three go in pairs, a few run
      const e = pick(beach), s = range(1, e.long - 1), jog = i >= walkers * 0.9, a = person(group, { skirt: false, ...jog ? { role: 'jog', pace: range(2.6, 3.1) } : { pace: range(0.9, 1.3) } }), gear = p => { p.wear.pack = pick([0x35604a, 0x2f5a8a, 0x6a5a8a, 0xc8a840, 0x4a4f55]); p.pack = true; p.poles = r() < 0.6; };
      if (!jog) gear(a);
      if (jog || i % 3 || i + 1 >= walkers * 0.9) { put(a, { e, s }, 'stand', r() * 5); continue; }
      const b = person(group, { skirt: false, pace: a.pace, dir: a.dir }); gear(b); i++;
      Object.assign(a, { mate: b }); Object.assign(b, { mate: a, follows: a });
      put(a, { e, s }, 'talk', range(3, 40)); put(b, { e, s: s - a.dir * 0.95 }, 'talk', Infinity);
    } else if (beach.length) for (let i = 0; i < walkers; i++) { const e = pick(beach); put(person(group, i < walkers * 0.75 ? { pace: range(0.9, 1.4) } : { role: 'jog', pace: range(2.6, 3.1) }), { e, s: range(0, e.long) }, 'stand', r() * 5); }
    }

    const rest = max(140, TOTAL - list.length), town = Math.round(rest * 0.56), residents = rest - town;
    const pairs = Math.round(town * 0.1), joggers = Math.round(town * 0.1), dogs = Math.round(town * 0.07), sitters = Math.round(town * 0.1);
    for (let i = 0; i < pairs; i++) {
      const e = spread(), s = range(4, e.long - 4), a = person('town'), b = person('town', { pace: a.pace, dir: a.dir });
      Object.assign(a, { mate: b }); Object.assign(b, { mate: a, follows: a });
      put(a, { e, s }, 'talk', range(3, 40)); put(b, { e, s: s - a.dir * 0.95 }, 'talk', Infinity);
    }
    for (let i = 2 * pairs; i < town; i++) {
      const k = i - 2 * pairs, extra = k < joggers ? { role: 'jog', pace: range(2.6, 3.2) } : k < joggers + dogs ? { dog: pick(DOGS), pace: range(1, 1.3) } : k < joggers + dogs + sitters ? { sitter: true } : {}, e = spread();
      put(person('town', extra), { e, s: range(2, e.long - 2) }, 'stand', r() * 3);
    }
    for (let i = 0; i < residents; i++) {
      const H = i < residents * 0.76 ? i % 3 === 2 && list.at(-1).home?.e ? list.at(-1).home : pick(dwellings) : pick(offices), p = person('house', { home: H }), to = inside(p, H);
      put(p, to, to.spot.act, range(1, 80), to.spot.face);
    }
    for (const p of list) if (!p.home && !p.base && !p.mate) for (let t = r() * 40; t > 0; t -= 0.25) advance(p, 0.25); // not everybody sets off at once

    // ---- The marked ones: red, with a ring above them ----
    const pool = { town: list.filter(p => p.group === 'town' && !p.mate && !p.dog), house: list.filter(p => p.group === 'house' && p.home.e) };
    const share = {}, portion = group => Math.round(MARKED * list.filter(p => p.group === group).length / list.length); // every place gets as many as it has people
    for (const [group] of AREAS) { pool[group] = list.filter(p => p.group === group && !p.swims); share[group] = min(portion(group), pool[group].length); }
    share.town = portion('town'); share.house = MARKED - Object.values(share).reduce((a, b) => a + b, 0);
    const targets = Object.entries(share).flatMap(([group, n]) => Array.from({ length: n }, (_, i) => {
      const p = pool[group][floor((i + 0.5) * pool[group].length / n)];
      p.vest = true; p.head = p.head === 'helmet' ? 'helmet' : 'cap'; Object.assign(p.wear, { top: RED, hat: RED });
      const mesh = new view.THREE.Object3D(); // only a place, so that a target here looks like the other ones
      mesh.position.set(p.at[0], p.at[1] + 1.22, p.at[2]); // right from the start: far people take turns, and until then the mark would stand where the drone starts
      return p.mark = { kind: 'person', person: p, reach: 0.9, color: RED, mesh, position: p.chest, gone: false, caught() { this.gone = true; } };
    }));
    for (const p of list) p.dyes = { ...Object.fromEntries(Object.entries(p.wear).map(([k, hex]) => [k, dye(hex)])), dog: dye(p.dog ?? 0), white: dye(W) };

    // ---- Drawing ----
    const twice = new Set(['upperArm', 'foreArm', 'thigh', 'shin']), dogCount = list.filter(p => p.dog).length, packCount = list.filter(p => p.pack).length;
    const parts = Object.fromEntries(MODEL.map(({ name, rows }) => {
      const room = name === 'ring' ? MARKED : name === 'dog' ? dogCount : name === 'dogLeg' ? dogCount * 4 : name === 'pack' ? packCount : name === 'pole' ? packCount * 2 : list.length * (twice.has(name) ? 2 : name === 'farLimb' ? 4 : 1), mesh = view.crowd(rows, max(1, room));
      mesh.setColorAt(0, new view.THREE.Color()); mesh.instanceColor.setUsage(view.THREE.DynamicDrawUsage); mesh.count = 0; mesh.name = name;
      if (name === 'ring') mesh.castShadow = false;
      return [name, mesh];
    }));
    const meshes = Object.values(parts), [root, body, head, limb, end] = Array.from({ length: 5 }, matrix);
    const draw = (mesh, m, colour) => {
      const o = mesh.instanceMatrix.array, c = mesh.instanceColor.array, n = mesh.count++, i = n * 16, j = n * 3;
      o[i] = m[0]; o[i + 1] = m[1]; o[i + 2] = m[2]; o[i + 3] = 0; o[i + 4] = m[3]; o[i + 5] = m[4]; o[i + 6] = m[5]; o[i + 7] = 0; o[i + 8] = m[6]; o[i + 9] = m[7]; o[i + 10] = m[8]; o[i + 11] = 0; o[i + 12] = m[9]; o[i + 13] = m[10]; o[i + 14] = m[11]; o[i + 15] = 1;
      c[j] = colour[0]; c[j + 1] = colour[1]; c[j + 2] = colour[2];
    };
    const doing = p => p.swims ? 'swim' : p.mode === 'duck' ? 'duck' : p.v > 0.15 ? 'walk' : p.mode === 'flee' && !p.way ? p.quiet > p.calm ? 'peep' : p.act === 'pant' ? 'pant' : SITS.has(p.act) || p.act === 'lie' ? 'duck' : 'cower' : p.mode === 'look' && !SITS.has(p.act) && p.act !== 'lie' ? 'look' : p.act;
    function show(p, dt, d, from) {
      const g = goal.fill(0), act = doing(p), q = p.pose;
      POSES[act](g, p.clock, p);
      if (p.heard && d < CLOSE && act !== 'lie' && act !== 'cower' && act !== 'swim') { // eyes on the drone
        const dx = from[0] - p.at[0], dz = from[2] - p.at[2], up = atan2(from[1] - p.at[1] - 1.6, hypot(dx, dz));
        p.rise = up;
        if (act === 'look') p.face = atan2(-dx, -dz);
        if (act !== 'duck') { g[TURN] = clamp(wrap(atan2(-dx, -dz) - p.heading - g[TWIST]), -1.25, 1.25); g[NOD] = clamp(up, -0.5, 1) - g[LEAN]; }
      }
      const k = 1 - Math.exp(-dt * (act === 'walk' ? 18 : 8));
      for (let i = 0; i < JOINTS; i++) q[i] += (g[i] - q[i]) * k;
      p.heading += clamp(wrap(p.face - p.heading), -7 * dt, 7 * dt);
      p.side += clamp((p.way && p.v > 0.15 ? 0.13 : 0) - p.side, -dt, dt); // everybody keeps right, so that they pass each other
      const c = cos(p.heading), s = sin(p.heading), z = p.size, w = z * p.girth, dyes = p.dyes;
      // root: heading and size, at the feet
      root[0] = c * w; root[1] = 0; root[2] = -s * w; root[3] = 0; root[4] = z; root[5] = 0; root[6] = s * z; root[7] = 0; root[8] = c * z; root[9] = p.at[0] + c * p.side; root[10] = p.at[1] + (p.swims ? World.swell?.(p.at[0], p.at[2]) ?? 0 : 0); root[11] = p.at[2] - s * p.side; // swimmers go up and down with the waves
      if (p.mark) { const top = act === 'lie' ? 0.9 : 2.15 + q[DROP]; turn(limb, root, 0, top, 0, 0, p.clock * 1.2 - p.heading, 0); draw(parts.ring, limb, dyes.white); }
      if (p.dog) {
        const trot = p.v > 0.15 ? sin(p.phase * 1.6) * 0.55 : 0;
        turn(limb, root, 0, p.v > 0.15 ? 0.012 * abs(trot) : 0, -1, 0, 0, 0); draw(parts.dog, limb, dyes.dog);
        for (let i = 0; i < 4; i++) { turn(end, limb, i & 1 ? 0.06 : -0.06, 0.3, i & 2 ? 0.2 : -0.17, i === 0 || i === 3 ? trot : -trot, 0, 0); draw(parts.dogLeg, end, dyes.dog); }
      }
      // On their legs: the hips go up until no shoe is in the ground
      let hip = HIP + q[DROP];
      if (p.act !== 'lie' && act !== 'swim' && !SITS.has(act)) for (const [t, n] of LEGS) hip = max(hip, THIGH * cos(q[t]) + SHIN * cos(q[t] + q[n]) + max(-0.18 * sin(q[t] + q[n]), 0.09 * sin(q[t] + q[n])));
      turn(root, root, 0, hip, 0, q[TILT], 0, 0);
      turn(body, root, 0, 0.04, 0, q[LEAN], q[TWIST], 0);
      turn(head, body, 0, 0.52, 0, q[NOD], q[TURN], 0);
      const near = d < NEAR, hat = p.head === 'cap' || p.head === 'helmet';
      if (near) {
        draw(parts.head, head, dyes.skin); draw(parts[p.head], head, hat ? dyes.hat : dyes.hair);
        draw(parts.torso, body, dyes.top); if (p.vest) draw(parts.stripes, body, dyes.white); if (p.pack) draw(parts.pack, body, dyes.pack);
        draw(parts.hips, root, dyes.legs);
      } else { draw(parts.farHead, head, dyes.skin); draw(parts.farHair, head, hat ? dyes.hat : dyes.hair); draw(parts.farTop, body, dyes.top); }
      if (p.skirt && act !== 'lie' && act !== 'swim' && !SITS.has(act)) { // as deep as the step is long, and never into the ground
        const f = 0.1 + 0.42 * max(0.1, sin(max(q[LT], q[RT]))), b = 0.1 + 0.42 * max(0.1, -sin(min(q[LT], q[RT]))), deep = max(1, 2 * (f + b)), tall = min(1, (hip - 0.05) / 0.48), lean = (f - b) / 0.96;
        for (let k = 0; k < 3; k++) { limb[k] = root[k]; limb[k + 3] = root[k + 3] * tall + root[k + 6] * lean; limb[k + 6] = root[k + 6] * deep; limb[k + 9] = root[k + 9]; }
        draw(parts.skirt, limb, dyes.legs);
      }
      for (const side of [-1, 1]) {
        const l = side < 0;
        if (near) {
          turn(limb, body, side * 0.215, 0.46, 0, q[l ? LA : RA], 0, side * q[l ? LO : RO]); draw(parts.upperArm, limb, dyes.top);
          turn(end, limb, 0, -0.27, 0, q[l ? LE : RE], 0, 0); draw(parts.foreArm, end, dyes.skin);
          if (p.poles && act === 'walk' && p.v < 2) { turn(end, end, 0, -0.285, 0, -q[l ? LA : RA] - q[l ? LE : RE] - 0.3, 0, 0); draw(parts.pole, end, dyes.white); }
        }
        turn(limb, root, side * 0.088, 0, 0, q[l ? LT : RT], 0, side * q[WIDE]); draw(near ? parts.thigh : parts.farLimb, limb, dyes.legs);
        turn(end, limb, 0, -THIGH, 0, q[l ? LK : RK], 0, 0); draw(near ? parts.shin : parts.farLimb, end, dyes.shin);
      }
    }

    const crossing = []; // where people are on the road: the cars wait for them
    let frame = 0;
    function step(dt, drone, noise = 20, marks = true) { // marks: the marked ones are there too
      const from = drone.p ?? drone, eye = view.camera.matrixWorld.elements;
      frame++; crossing.length = 0; search(from, dt);
      for (const m of meshes) m.count = 0;
      for (const p of list) {
        if (p.mark && (p.mark.gone || !marks)) continue;
        const d = hypot(p.at[0] - from[0], p.at[1] + 1.2 - from[1], p.at[2] - from[2]);
        p.owed += dt; p.clock += dt;
        if (d < SEEN || (frame + p.id) % 8 === 0) { // far away people take turns
          if (d < CLOSE || p.mode !== 'calm') react(p, p.owed, from, noise, d); else p.heard = false;
          advance(p, p.owed); p.owed = 0;
          const act = doing(p), h = act === 'lie' ? p.seat + 0.15 : SITS.has(act) ? p.seat + 0.42 : act === 'swim' ? 0 : act === 'duck' || act === 'cower' ? 0.75 : 1.22;
          p.chest[0] = p.at[0]; p.chest[1] = p.at[1] + h; p.chest[2] = p.at[2];
          p.mark?.mesh.position.set(p.chest[0], p.chest[1], p.chest[2]);
        }
        if (p.then ? onLane(p.at, p.way ? 0.6 : 0) : p.way?.[p.leg][3]) crossing.push(p.at);
        const x = p.at[0] - eye[12], y = p.at[1] - eye[13], z = p.at[2] - eye[14], far = hypot(x, y, z), front = -x * eye[8] - y * eye[9] - z * eye[10];
        if (far < SEEN && front > far * 0.25 - 5) show(p, min(dt, 0.1), far, from);
      }
      for (const m of meshes) {
        m.visible = m.count > 0;
        for (const [a, size] of [[m.instanceMatrix, 16], [m.instanceColor, 3]]) { a.clearUpdateRanges?.(); a.addUpdateRange?.(0, m.count * size); a.needsUpdate = m.count > 0; }
      }
    }
    const reset = () => { for (const t of targets) t.gone = false; };
    return { list, step, targets, reset, crossing, edges };
  }

  return { MODEL, create };
})();

if (typeof module !== 'undefined') module.exports = People;
