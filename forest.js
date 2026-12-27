// The forest north of the town: a cable car from the end of the dirt road to the summit, dirt roads and trails, huts, a camp, a lake and a lookout tower. Loaded after north.js, which plants the trees around all this.
(World => {
  const { T, sheet, chunk, rng } = World, N = World.NORTH, { sin, cos, hypot, atan2, PI, min, max, abs, floor, round, ceil, sqrt } = Math;
  const PLANK = 0xe6cfa4, OLD = 0xb39a78, LOG = 0xe2b37a, DARK = 0x2c3236, STEEL = 0xc8ccd0, WHITE = 0xf4f1e8, YELLOW = 0xf2c93a, GREEN = 0x3f6a4a, BLUE = 0x2f6fb0, GLASS = 0xbfe0ea, LIGHT = 0xfff0d0;
  const cameras = [ // at the edge of a roof, or with a 1 at the end: on an outer wall
    [-193.8, 22.9, -571.59, 1.57], [-209.09, 23.65, -590.66, -1.96], [-268.55, 204.2, -1185.36, 3.14], [-256.91, 204.95, -1163.34, 1.18], // roofs of the stations
    [-197.15, 21.95, -597.3, -3.04, 1], [-194.93, 21.95, -576.81, 1.67, 1], [-268.85, 201.75, -1156.7, 0.1, 1], [-252.33, 201.75, -1158.32, 0.1, 1],
    [-68.73, 27.97, -884.25, -0.7, 1], [-264.94, 15.92, -762.94, 1.57, 1], [-674.48, 40.7, -780.75, 0.7, 1], [-392.97, 125.63, -1035.93, 0, 1], [9.3, 56.29, -1094.78, 2.64, 1], // huts
    [-280.01, 201.35, -1178.33, -3.04, 1], [-448.98, 12.25, -720.42, 0.9, 1], // restaurant, camp shop
  ];
  const crates = [], people = [], mix = (a, b, t) => a + (b - a) * t;

  // Pieces in the axes of a building: u to its side, h above its floor level, v to its front
  function frame(s, x, y, z, yaw = 0) {
    const c = cos(yaw), n = sin(yaw), at = (u, v) => [x + u * c + v * n, z + v * c - u * n];
    const f = {
      yaw, p: (u, h, v) => { const [a, b] = at(u, v); return [a, y + h, b]; },
      sub(u, h, v, turn = 0) { const [a, b] = at(u, v); return frame(s, a, y + h, b, yaw + turn); },
      add(shape, tex, colour, u, h, v, sx, sy, sz, rx = 0, ry = 0, rz = 0) { const [a, b] = at(u, v); s.add(shape, tex, colour, a, y + h, b, sx, sy, sz, rx, yaw + ry, rz); },
      mark(tex, colour, u, h, v, sx, sy, sz) { const [a, b] = at(u, v); s.mark(tex, colour, a, y + h, b, sx, sy, sz, 0, yaw); },
      solid(u, h, v, sx, sy, sz) { const [a, b] = at(u, v); s.solid(a, y + h, b, sx, sy, sz, yaw); },
      block(tex, colour, ...rest) { f.add('box', tex, colour, ...rest); f.solid(...rest); },
      soft(tex, colour, ...rest) { f.add('soft', tex, colour, ...rest); f.solid(...rest); },
      pane(u, h, v, sx, sy, sz) { const [a, b] = at(u, v); s.pane(T.plain, GLASS, a, y + h, b, sx, sy, sz, 0, yaw); f.solid(u, h, v, sx, sy, sz); },
      pole(tex, colour, u, h, v, d, high) { f.add('cyl', tex, colour, u, h, v, d, high, d); f.solid(u, h, v, d * 0.8, high, d * 0.8); },
      beam(tex, colour, [u, h, v], [u1, h1, v1], thick, wide = thick) { const flat = hypot(u1 - u, v1 - v); f.add('box', tex, colour, (u + u1) / 2, (h + h1 - thick) / 2, (v + v1) / 2, wide, thick, hypot(flat, h1 - h), -atan2(h1 - h, flat), atan2(u1 - u, v1 - v)); },
      rod(tex, colour, [u, h, v], [u1, h1, v1], d) { const flat = hypot(u1 - u, v1 - v), long = hypot(flat, h1 - h); f.add('cyl', tex, colour, (u + u1) / 2, (h + h1 - long) / 2, (v + v1) / 2, d, long, d, atan2(flat, h1 - h), atan2(u1 - u, v1 - v)); },
      // A straight wall along u or v, holes [from, to, bottom, top] measured along it. logs: laid from round logs that stick out at the corners
      wall(tex, colour, [u, v], [u1, v1], h, high, holes = [], thick = 0.12, logs = 0) {
        const long = hypot(u1 - u, v1 - v), du = (u1 - u) / long, dv = (v1 - v) / long;
        const part = (a, b, lo, hi) => {
          if (b - a < 0.02 || hi - lo < 0.02) return;
          f.block(tex, colour, u + du * (a + b) / 2, h + lo, v + dv * (a + b) / 2, abs(du) * (b - a) + abs(dv) * thick, hi - lo, abs(dv) * (b - a) + abs(du) * thick);
          if (logs) for (let k = ceil(lo / logs - 0.01); (k + 1) * logs < hi + 0.02; k++) { const p = a ? a : -0.24, q = b < long ? b : long + 0.24, y = h + (k + 0.5 + (du ? 0 : 0.12)) * logs; f.rod(T.bark, k % 2 ? LOG : 0xcfa068, [u + du * p, y, v + dv * p], [u + du * q, y, v + dv * q], logs * 1.06); }
        };
        let from = 0;
        for (const [a, b, lo, hi] of holes) { part(from, a, 0, high); part(a, b, 0, lo); part(a, b, hi, high); from = b; }
        part(from, long, 0, high);
      },
      // Two bars on posts from a to b, along u or v
      rail([u, v], [u1, v1], h = 0, tex = T.wood, colour = OLD, high = 1.05) {
        const long = hypot(u1 - u, v1 - v), n = max(1, round(long / 1.6)), along = abs(u1 - u) > abs(v1 - v);
        for (let i = 0; i <= n; i++) f.block(tex, colour, mix(u, u1, i / n), h, mix(v, v1, i / n), 0.07, high, 0.07);
        for (const y of [high * 0.5, high]) f.block(tex, colour, (u + u1) / 2, h + y - 0.03, (v + v1) / 2, along ? long : 0.06, 0.06, along ? 0.06 : long);
      },
      // A gable roof over half width w, with its ridge along v from v0 to v1; steps stand in for the slope in collisions
      gable(tex, colour, w, h, rise, v0, v1, over = 0.5) {
        const W = w + over, slope = rise / w, low = h - over * slope, long = hypot(W, h + rise - low), v = (v0 + v1) / 2, l = v1 - v0;
        for (const side of [-1, 1]) {
          f.add('box', tex, colour, side * W / 2, (low + h + rise) / 2 + 0.02, v, long + 0.05, 0.13, l, 0, 0, -side * atan2(slope, 1));
          f.add('box', T.wood, 0xe4cda4, side * W / 2, (low + h + rise) / 2 - 0.03, v, long - 0.1, 0.03, l - 0.1, 0, 0, -side * atan2(slope, 1));
          for (let k = 0; k < 5; k++) { const y = h + rise - (k + 1) / 5 * W * slope; f.solid(side * (k + 0.5) / 5 * W, y, v, W / 5, W * slope / 5 + 0.14, l); }
        }
        f.rod(tex, colour, [0, h + rise + 0.13, v0], [0, h + rise + 0.13, v1], 0.16);
      },
      gableEnd(tex, colour, w, h, rise, v) { f.add('prism', tex, colour, 0, h, v, 2 * w, rise, 0.13); for (let k = 0; k < 4; k++) f.solid(0, h + k * rise / 4, v, 2 * w * (1 - (k + 0.5) / 4), rise / 4, 0.13); },
    };
    return f;
  }
  const crate = (f, u, h, v) => crates.push(f.p(u, h, v)), person = (f, u, h, v, pose, heading) => people.push([...f.p(u, h, v), pose, f.yaw + heading]);
  const place = (f, r, near, make, h = 2, indoor = false) => { const [x, y, z] = f.p(0, h, 0); return chunk(x, y, z, r, near, () => { const s = sheet(); make(f.with(s), s); return s; }, indoor); };
  const site = (x, y, z, yaw) => Object.assign(frame(null, x, y, z, yaw), { with: s => frame(s, x, y, z, yaw) });

  // ---- The land: level places first, then the roads, then the trails that start on them ----
  const V = [-204, -582], M = [-262, -1172], LONG = hypot(M[0] - V[0], M[1] - V[1]), UP = atan2(M[0] - V[0], M[1] - V[1]);
  const pad = (x, z, w, l, o) => ({ x, z, yaw: o.yaw ?? 0, y: N.pad(x, z, w, l, o) });
  const ahead = (p, yaw, u, v) => [p[0] + u * cos(yaw) + v * sin(yaw), p[1] + v * cos(yaw) - u * sin(yaw)];
  const low = pad(...ahead(V, UP, 0, 1), 11, 17, { y: 16.2, yaw: UP, soft: 12 }), top = pad(...ahead(M, UP + PI, -8.5, 1.5), 20, 17, { y: 197.5, yaw: UP + PI, soft: 20 });
  const HUTS = [
    { name: 'ranger', x: -66, z: -887, yaw: -0.7, w: 6.6, l: 7.6, kind: 'ranger', roof: 0x4b5a4c },
    { name: 'lake', x: -268, z: -763, yaw: PI / 2, w: 5.4, l: 6, kind: 'cabin', roof: 0x5a4636 },
    { name: 'west', x: -676, z: -784, yaw: 0.7, w: 6, l: 6.8, kind: 'cabin', roof: 0x47525a },
    { name: 'alp', x: -392, z: -1040, yaw: 0, w: 7, l: 8, kind: 'alp', roof: 0x55504a },
    { name: 'meadow', x: 8, z: -1092, yaw: -0.5, w: 5.4, l: 6, kind: 'cabin', roof: 0x4b5a4c },
    { name: 'camp', x: -451, z: -722, yaw: 0.9, w: 5, l: 5, kind: 'shop', roof: 0x3f5a63 },
  ];
  const CAMP = pad(-440, -738, 21, 15, { y: 8.6, soft: 18 });
  for (const o of HUTS) o.y = o.kind === 'shop' ? CAMP.y : N.pad(...ahead([o.x, o.z], o.yaw, 0, 1.2), o.w / 2 + 1.2, o.l / 2 + 2.4, { yaw: o.yaw, soft: 12 });
  const TOWER = pad(-688, -732, 4.5, 4.5, { soft: 12 }), YARD = pad(-560, -826, 11, 9, { yaw: 0.6, soft: 14 });
  const WATER = 9.65, LAKE = [-213, -770]; // its bottom lies just under the surface, so nothing has to stop a drone that dives
  for (const [x, z, w, l, yaw] of [[-219, -767, 15, 9, 0.5], [-202, -759, 8, 6, -0.3], [-227, -779, 6, 7, 0.2], [-211, -794, 1.5, 7, 0.1]]) N.pad(x, z, w, l, { y: WATER - 0.3, yaw, soft: 8 });

  const near = (way, x, z) => { let best = 0; way.forEach((p, i) => { if (hypot(p[0] - x, p[2] - z) < hypot(way[best][0] - x, way[best][2] - z)) best = i; }); return best; };
  const from = (way, x, z) => { const p = way[near(way, x, z)]; return [p[0], p[2]]; };
  const E = from(N.toWoods, -190, -540), dirt = { w: 4.5, kind: 'dirt', soft: 7, even: 32, steep: 0.16 }, trail = { w: 1.6, kind: 'trail', soft: 4, even: 14, steep: 0.34 };
  const west = N.road([E, [-220, -548], [-250, -576], [-288, -598], [-320, -628], [-352, -655], [-390, -698], [-405, -740], [-412, -772], [-440, -786], [-480, -782], [-528, -774], [-568, -794], [-602, -812], [-640, -794]], dirt);
  const south = N.road([from(west, -640, -794), [-650, -756], [-622, -704], [-584, -668], [-536, -644], [-488, -620], [-448, -597], [-408, -580], [-368, -574], [-326, -578], from(west, -288, -598)], dirt);
  const north = N.road([from(N.toWoods, -150, -492), [-122, -520], [-118, -560], [-112, -604], [-104, -660], [-98, -700], [-95, -745], [-94, -785], [-84, -820], [-96, -858]], dirt);
  const link = N.road([from(north, -96, -858), [-140, -862], [-180, -853], [-224, -851], [-264, -836], [-304, -820], [-344, -806], [-384, -798], from(west, -412, -772)], dirt);
  const parking = N.road([[-181, -561], [-155, -561]], { ...dirt, w: 19 }); N.road([E, [-196, -551], ahead(V, UP, 0, -16)], { ...dirt, w: 6 }); N.road([E, [-183, -551], [-172, -558]], { ...dirt, w: 6 });
  N.road([from(north, -96, -858), [-86, -870], ahead([-66, -887], -0.7, 0, 7.5)], { ...dirt, w: 4 });
  const lakeS = N.road([from(west, -250, -576), [-241, -615], [-216, -665], [-198, -702], [-188, -722]], trail), A = [-188, -722], B1 = [-195, -802], B2 = [-227, -802];
  const lakeE = N.road([A, [-172, -740], [-167, -768], [-177, -793], B1], trail), lakeW = N.road([B2, [-248, -794], [-254, -776], [-254, -754], [-242, -734], [-216, -725], A], trail);
  const lakeN = N.road([from(lakeW, -247, -794), [-256, -814], from(link, -264, -836)], trail), toCamp = N.road([from(lakeW, -252, -748), [-276, -744], [-312, -732], [-352, -725], from(west, -400, -722)], trail);
  const climb = N.road([from(link, -304, -820), [-328, -860], [-360, -884], [-408, -900], [-448, -924], [-472, -942], [-498, -948], [-514, -964], [-520, -988], [-530, -1008], [-534, -1026], [-520, -1042], [-496, -1044], [-472, -1044], [-440, -1046], [-414, -1032], [-392, -1026], [-360, -1030], [-320, -1031], [-280, -1030], [-240, -1030], [-214, -1036], [-204, -1050], [-193, -1059], [-180, -1062], [-171, -1063.4], [-162.5, -1064.8], [-152, -1075], [-141, -1090], [-129, -1112], [-138, -1132], [-158, -1145], [-180, -1158], [-195, -1177], [-212, -1192], [-236, -1190], ahead(M, UP + PI, 10, -16)], trail);
  const cross = N.road([ahead(M, UP + PI, -13, -16), [-268, -1205], [-264, -1222], [-250, -1242], [-236, -1250]], trail);
  const meadow = N.road([from(north, -96, -858), [-60, -868], [-32, -892], [0, -900], [22, -926], [16, -964], [16, -996], [8, -1036], [12, -1066], [5, -1080]], trail);
  const lookout = N.road([from(west, -640, -794), [-652, -786], [-674, -768], [-676, -745], [-682, -734]], trail);
  const TRAILS = [lakeS, lakeE, lakeW, lakeN, toCamp, climb, cross, meadow, lookout], DIRT = [west, south, north, link];
  // The streams of river.js, when it is there: nothing stands in them, and a trail leads to the foot of the highest waterfall
  const COURSES = World.RIVER?.courses ?? [], wet = (x, z, margin = 1.5) => World.RIVER?.near(x, z, margin);
  let fall = null, spur = null; for (const c of COURSES) for (let i = 1; i < c.length; i++) { const drop = c[i - 1][1] - c[i][1]; if (drop > 2.5 && drop > (fall?.drop ?? 0)) fall = { drop, x: c[i][0], z: c[i][2], w: c[i][3] }; }
  if (fall) {
    const [way, gap] = [...TRAILS, ...DIRT].map(way => { const p = way[near(way, fall.x, fall.z)]; return [p, hypot(p[0] - fall.x, p[2] - fall.z)]; }).sort((a, b) => a[1] - b[1])[0]; let stop = 0; while (stop < 0.9 && wet(mix(fall.x, way[0], stop), mix(fall.z, way[2], stop), 5)) stop += 0.5 / gap;
    if (gap > 18 && gap < 260) TRAILS.push(spur = N.road([[way[0], way[2]], [mix(way[0], fall.x, 0.5), mix(way[2], fall.z, 0.5)], [mix(fall.x, way[0], stop), mix(fall.z, way[2], stop)]], trail));
  }
  N.clear([ahead(V, UP, 0, 8), ahead(M, UP, 0, 0)], 15); N.clear([[-236, -782], [-190, -756]], 44); N.clear([[-688, -732], [-660, -732]], 16);
  const ground = (x, z) => World.floor(x, z);

  // ---- The cable car ----
  const G = 3.4, SPEED = 5.5, SLOW = 0.7, HANG = 4.1; // half the distance between the two ropes, m/s, floor of a cabin below the rope
  const lift = site(V[0], 0, V[1], UP), MASTS = [[46, 34], [134, 45], [236, 56], [384, 124], [514, 193.5], [558, 203.8]]; // [along the line, height of the rope]
  const KNOTS = [[14, low.y + 0.25 + 4.5], ...MASTS, [LONG - 14, top.y + 0.25 + 4.5]];
  const rope = Array.from({ length: ceil(LONG) + 1 }, (_, v) => { const i = KNOTS.findIndex(k => k[0] > v); if (i < 1) return KNOTS[i ? KNOTS.length - 1 : 0][1]; const [a, h] = KNOTS[i - 1], [b, g] = KNOTS[i], t = (v - a) / (b - a); return mix(h, g, t) - 4 * (b - a) / 30 * t * (1 - t); });
  for (let turn = 0; turn < 2; turn++) rope.splice(0, rope.length, ...rope.map((_, i) => { let sum = 0; for (let k = -3; k < 4; k++) sum += rope[max(0, min(rope.length - 1, i + k))]; return sum / 7; })); // the wheels bend it softly
  const ropeAt = v => { v = max(0, min(LONG, v)); const i = min(rope.length - 2, floor(v)); return mix(rope[i], rope[i + 1], v - i); };
  // Where a cabin is after each quarter of a second of its round: [x, y of the floor, z, yaw]
  const ROUND = []; {
    const arc = PI * G, total = 2 * (LONG + arc);
    for (let s = 0, t = 0; s < total;) {
      if (t++ % 25 === 0) { // steps of 0.01 s
        const q = s % (LONG + arc), back = s >= LONG + arc, turn = max(0, q - LONG) / G, u = -G * cos(turn), v = min(q, LONG) + G * sin(turn), [x, , z] = lift.p(back ? -u : u, 0, back ? LONG - v : v);
        ROUND.push([x, ropeAt(back ? LONG - v : v) - HANG, z, UP + turn + (back ? PI : 0)]);
      }
      const q = s % (LONG + arc), off = q > LONG ? 0 : max(0, min(q, LONG - q) - 1.5);
      s += min(SPEED, sqrt(SLOW * SLOW + 2 * 1.2 * off)) * 0.01;
    }
  }
  const CABINS = 18;
  function cabinAt(t, out = []) { const k = t * 4 % ROUND.length, a = ROUND[floor(k)], b = ROUND[(floor(k) + 1) % ROUND.length], f = k % 1; for (let i = 0; i < 3; i++) out[i] = mix(a[i], b[i], f); let d = b[3] - a[3]; d -= round(d / (2 * PI)) * 2 * PI; out[3] = a[3] + d * f; return out; }
  // [bottom middle and size] of the walls and benches of a cabin; its door is on the left (-x), front +z
  const SHELL = [[0, -0.08, 0, 2, 0.08, 2.5], [0, 2.02, 0, 2.06, 0.1, 2.56], [0.98, 0, 0, 0.05, 0.86, 2.5], ...[-1, 1].flatMap(k => [[-0.98, 0, k * 0.87, 0.05, 0.86, 0.76], [0, 0, k * 1.23, 1.92, 0.86, 0.05], [0, 0.32, k * 0.98, 1.8, 0.1, 0.44], [0.97, 0.86, k * 1.22, 0.07, 1.18, 0.07], [-0.97, 0.86, k * 1.22, 0.07, 1.18, 0.07], [-0.98, 0.86, k * 0.5, 0.05, 1.18, 0.05]])];
  for (const [v, h] of MASTS) {
    const [x, , z] = lift.p(0, 0, v), g = min(...[-1.6, 1.6].flatMap(a => [-1.6, 1.6].map(b => ground(x + a, z + b)))), high = h + 0.75 - g, mast = site(x, g, z, UP), i = MASTS.findIndex(m => m[0] === v) + 1;
    const slope = (a, b) => (b[1] - a[1]) / (b[0] - a[0]), press = slope(KNOTS[i], KNOTS[i + 1]) - slope(KNOTS[i - 1], KNOTS[i]) > 0.13; // here the wheels hold the rope down
    place(mast, high / 2 + 5, 900, f => {
      const half = t => mix(1.55, 0.5, t), n = round(high / 3.2), foot = ground(x, z) - g;
      for (const a of [-1, 1]) for (const b of [-1, 1]) { f.block(T.concrete, 0xffffff, a * 1.55, -1, b * 1.55, 0.9, 1.5 + foot, 0.9); f.beam(T.metal, 0x8e979c, [a * 1.55, 0.2, b * 1.55], [a * 0.5, high, b * 0.5], 0.17); }
      for (let k = 0; k < n; k++) {
        const t0 = k / n, t1 = (k + 1) / n, p = half(t0), q = half(t1), m = (p + q) / 2, y0 = t0 * high, y1 = t1 * high, d = k % 2 ? 1 : -1;
        for (const s of [-1, 1]) {
          f.block(T.metal, 0x9aa3a8, 0, y1 - 0.08, s * q, 2 * q, 0.08, 0.08); f.block(T.metal, 0x9aa3a8, s * q, y1 - 0.08, 0, 0.08, 0.08, 2 * q);
          f.beam(T.metal, 0x9aa3a8, [-d * p, y0, s * p], [d * q, y1, s * q], 0.07); f.beam(T.metal, 0x9aa3a8, [s * p, y0, d * p], [s * q, y1, -d * q], 0.07); // shortcut: the thin diagonals do not stop the drone, add steps of boxes when someone minds
          for (const b of [-1, 1]) f.solid(s * m, y0, b * m, 0.24, y1 - y0, 0.24);
        }
      }
      for (let y = 0.4; y < high; y += 0.4) f.add('box', T.metal, 0x6d757a, 0, y, half(y / high) + 0.1, 0.42, 0.03, 0.03); // ladder
      for (const a of [-0.22, 0.22]) f.beam(T.metal, 0x6d757a, [a, 0.2, 1.65], [a, high, 0.6], 0.04);
      f.block(T.metal, 0x8e979c, 0, high, 0, 2 * G + 1.3, 0.34, 0.5); f.block(T.metal, 0x6d757a, 0, high + 0.34, 0, 2 * G + 1.6, 0.04, 1.1);
      f.rail([-G - 0.75, 0.52], [G + 0.75, 0.52], high + 0.38, T.metal, YELLOW, 0.95); f.rail([-G - 0.75, -0.52], [G + 0.75, -0.52], high + 0.38, T.metal, YELLOW, 0.95);
      const pitch = (ropeAt(v + 2) - ropeAt(v - 2)) / 4, line = ropeAt(v) - g;
      for (const s of [-1, 1]) {
        f.block(T.metal, 0x6d757a, s * (G - 0.32), line - 0.3, 0, 0.12, high - line + 0.35, 0.3); f.beam(T.metal, 0x59636a, [s * (G - 0.2), line + (press ? 0.32 : -0.24) - 1.6 * pitch, -1.6], [s * (G - 0.2), line + (press ? 0.32 : -0.24) + 1.6 * pitch, 1.6], 0.16, 0.1);
        for (let k = -2.5; k < 3; k++) { const y = line + k * 0.58 * pitch + (press ? 0.23 : -0.23); f.add('cyl', T.fabric, 0x26292c, s * G, y - 0.06, k * 0.58, 0.4, 0.12, 0.4, 0, 0, PI / 2); f.add('cyl', T.metal, STEEL, s * G, y - 0.07, k * 0.58, 0.2, 0.14, 0.2, 0, 0, PI / 2); }
      }
    }, high / 2);
  }
  // A station: the middle of the big wheel is its origin, the line leaves to +v
  const stations = [site(V[0], low.y, V[1], UP), site(M[0], top.y, M[1], UP + PI)], FLOOR = 0.25;
  stations.forEach((st, upper) => {
    const wood = upper ? 0xd0b084 : 0xe0c090;
    place(st, 21, 900, f => {
      f.block(T.pavement, 0xe4e2dc, 0, -1.4, 1, 17.6, 1.4 + FLOOR, 28); f.add('box', T.pavement, 0xa8acae, 0, FLOOR, 5.3, 2 * G + 2.3, 0.012, 19.3); // where the cabins pass
      for (const s of [-1, 1]) f.mark(T.paint, YELLOW, s * (G + 1.25), FLOOR, 5.3, 0.12, 0.02, 19.3); f.mark(T.paint, YELLOW, 0, FLOOR, -4.4, 2 * G + 2.6, 0.02, 0.12);
      for (const s of [-1, 1]) for (const v of [-12.6, -4.6, 4.4, 14.4]) f.block(T.metal, 0x4a545a, s * 8.3, FLOOR, v, 0.32, 6.1, 0.32);
      f.block(T.metal, 0x59636a, 0, 6.35, 1.2, 19, 0.35, 31); f.add('box', T.wood, wood, 0, 6.3, 1.2, 18.6, 0.05, 30.6); // roof with a wooden underside
      for (const s of [-1, 1]) { f.block(T.wood, wood, s * 9.5, 6.05, 1.2, 0.12, 0.85, 31.1); f.block(T.wood, wood, 0, 6.05, 1.2 + s * 15.5, 19.1, 0.85, 0.12); }
      f.block(T.metal, 0x4a545a, 0, 6.7, 1.5, 9, 0.75, 20); f.add('box', T.plain, 0x18242c, 0, 7.45, 1.5, 7.6, 0.03, 18); // machines and solar panels on top
      for (let k = 0; k < 9; k++) f.add('box', T.metal, 0x8e979c, 0, 7.47, -6.5 + k * 2, 7.6, 0.02, 0.05);
      for (const v of [-10, -5, 0, 5, 10, 14]) f.block(T.metal, 0x4a545a, 0, 6.02, v, 16.4, 0.28, 0.2);
      // the wheel hangs from the roof; rails carry the cabins through the station
      f.pole(T.metal, 0x59636a, 0, 4.9, 0, 0.7, 1.2); f.soft(T.paint, upper ? 0x3a6a86 : 0x3f6a4a, 0, 5.05, 4.2, 2.6, 0.95, 5.4); f.soft(T.paint, WHITE, 0, 5.15, 9.6, 1.2, 0.8, 3.6);
      for (const s of [-1, 1]) { f.block(T.metal, 0x6d757a, s * G, FLOOR + 4.62, 6.8, 0.14, 0.2, 13.6); for (const v of [1, 5, 9, 13]) f.block(T.metal, 0x59636a, s * G, FLOOR + 4.82, v, 0.1, 1.25, 0.1); }
      for (let k = 0; k < 12; k++) { const a = (k + 0.5) / 12 * PI; f.add('box', T.metal, 0x6d757a, cos(a) * G, FLOOR + 4.62, -sin(a) * G, 0.14, 0.2, 0.92, 0, -a); if (k % 3 === 1) f.block(T.metal, 0x59636a, cos(a) * G, FLOOR + 4.82, -sin(a) * G, 0.1, 1.25, 0.1); }
      for (const s of [-1, 1]) { // side walls: wood below, glass above, a wide door to the outside
        f.wall(T.wood, wood, [s * 8.45, -12.8], [s * 8.45, 5], FLOOR, 5.8, [[1, 6.6, 1, 3.4], [9.4, 11.8, 0, 2.6], [13, 17, 1, 3.4]], 0.14);
        for (const [v, l] of [[-9, 5.6], [2.2, 4]]) { f.pane(s * 8.45, FLOOR + 1, v, 0.04, 2.4, l); for (let k = 1; k < l / 1.4; k++) f.add('box', T.metal, DARK, s * 8.45, FLOOR + 1, v - l / 2 + k * 1.4, 0.08, 2.4, 0.06); }
        f.rail([s * 8.4, 5.2], [s * 8.4, 14.2], FLOOR, T.metal, 0x59636a);
      }
      f.wall(T.wood, wood, [-8.4, -12.8], [8.4, -12.8], FLOOR, 5.8, [[1, 5, 1, 3.4], [6.8, 10, 0, 2.8], [11.8, 15.8, 1, 3.4]], 0.14);
      for (const s of [-1, 1]) f.pane(s * 5.4, FLOOR + 1, -12.8, 4, 2.4, 0.04);
      f.block(T.wood, wood, 0, 3.3, -14.1, 5, 0.16, 2.5); for (const s of [-1, 1]) f.block(T.metal, 0x4a545a, s * 2.3, 0, -15.1, 0.14, 3.3, 0.14); // porch
      f.block(T.concrete, 0xd8d8d4, 0, -0.6, -13.9, 5, 0.6 + FLOOR / 2, 2);
      f.block(T.paint, upper ? 0x2f5f7a : 0x35604a, 0, 3.75, -12.98, 5.6, 1.5, 0.12); // sign: a cabin on a rope over a mountain
      f.add('box', T.paint, WHITE, 0, 4.92, -13.06, 4.8, 0.05, 0.02, 0, 0, 0.1); f.add('box', T.paint, WHITE, 0, 4.72, -13.06, 0.05, 0.24, 0.02); f.add('box', T.paint, WHITE, 0, 4.2, -13.06, 0.8, 0.52, 0.02); f.add('box', T.paint, 0x2c3236, 0, 4.42, -13.075, 0.6, 0.2, 0.02);
      for (const [u, h] of [[-1.7, 0.7], [1.6, 0.85]]) f.add('prism', T.paint, WHITE, u, 3.88, -13.06, 1.5, h, 0.02);
      for (const v of [-9, -2, 3, 8, 13]) for (const s of [-1, 1]) f.add('box', T.glow, LIGHT, s * 6.4, 6.24, v, 0.24, 0.06, 1.5);
    }, 3);
    place(st, 14, 70, f => { // ticket desk, turnstiles and a waiting area
      const g = f.sub(0, FLOOR, 0);
      g.soft(T.wood, 0xc8a878, 5.2, 0, -8.4, 3.4, 1.02, 0.6); g.block(T.plain, DARK, 5.2, 1.02, -8.4, 3.6, 0.05, 0.75); g.pane(5.2, 1.35, -8.55, 3.4, 0.9, 0.02); for (const u of [3.55, 6.85]) g.block(T.metal, DARK, u, 1.07, -8.55, 0.05, 1.2, 0.05);
      for (const u of [4.4, 6]) { g.soft(T.plain, 0x1c1f23, u, 1.12, -8.2, 0.5, 0.32, 0.05); g.add('box', T.glow, 0x9fc4d8, u, 1.15, -8.173, 0.44, 0.26, 0.005); }
      g.block(T.paint, 0x35604a, 5.2, 2.35, -8.55, 3.4, 0.5, 0.08); for (let k = 0; k < 3; k++) g.add('box', T.paint, WHITE, 4.3 + k * 0.9, 2.5, -8.6, 0.6, 0.2, 0.02);
      for (const s of [-1, 1]) for (const v of [-7.6, -9.6]) if (s < 0) bench(g, -6.2, 0, v, v < -8 ? 0 : PI, 2.6);
      g.soft(T.fabric, 0x4a7a4a, -7.7, 0.45, -6.3, 0.5, 0.7, 0.5); g.soft(T.plain, 0x6d6a64, -7.7, 0, -6.3, 0.5, 0.45, 0.5); g.pole(T.metal, DARK, -4.2, 0, -12.2, 0.4, 0.8);
      g.block(T.paint, WHITE, -8.3, 1.1, -7.7, 0.06, 1.5, 2.6); g.add('box', T.paint, 0x9fc08a, -8.26, 1.2, -7.7, 0.02, 1.3, 2.4); g.add('prism', T.paint, 0x6d8a6a, -8.245, 1.3, -7.5, 1.4, 0.9, 0.02, 0, PI / 2); g.add('box', T.paint, YELLOW, -8.235, 1.7, -7.6, 0.02, 0.04, 1.7, 0.4); // map of the trails
      for (const u of [-6.9, -4.1, 4.1, 6.9]) g.rail([u - 1.3, -5.7], [u + 1.3, -5.7], 0, T.metal, STEEL);
      for (const u of [-1.7, 0, 1.7]) { // turnstiles
        g.soft(T.metal, 0xb8bec2, u + 0.62, 0, -5.7, 0.26, 1, 1.1); g.add('box', T.glow, u ? 0x7ad08a : 0x9fc4d8, u + 0.62, 1.0, -6, 0.16, 0.02, 0.22);
        for (let k = 0; k < 3; k++) g.add('box', T.metal, STEEL, u + 0.26 + 0.04 * k, 0.82 - k * 0.17, -5.7, 0.5, 0.035, 0.035, k * 2.1, 0, k ? (k - 1.5) * 0.9 : 0);
      }
      g.soft(T.metal, 0xb8bec2, -2.32, 0, -5.7, 0.26, 1, 1.1);
      const c = g.sub(7.4, 0, -11.4); c.soft(T.metal, upper ? BLUE : 0x3f6a4a, 0, 0, 0, 1, 1.9, 0.75); c.add('box', T.glow, 0xdfeaf0, -0.12, 0.7, 0.38, 0.6, 1, 0.01); for (let k = 0; k < 9; k++) c.add('cyl', T.plain, [YELLOW, BLUE, GREEN][k % 3], -0.3 + k % 3 * 0.18, 0.76 + floor(k / 3) * 0.32, 0.385, 0.07, 0.18, 0.02); // drinks
    }, 1.5);
    person(st, 5.2, FLOOR, -7.7, 'work', PI); person(st, -6.2, FLOOR + 0.46, -9.55, 'sit', 0); person(st, 0.4, FLOOR, -9.8, 'wait', 0); person(st, -6.6, FLOOR, 1.5, upper ? 'look' : 'phone', upper ? 0 : 0.6);
    crate(st, 7.2, FLOOR, -6.6); crate(st, -7.4, FLOOR, 3.6);
    const [x, y, z] = st.p(0, 0, -4.5); (World.insides ??= []).push({ x, z, w: 7.4, l: 7.4, lo: y, hi: y + 5.7 });
  });

  // ---- Furniture and buildings ----
  function bench(f, u, h, v, turn, l = 1.6, back = true) { const g = f.sub(u, h, v, turn); g.block(T.wood, PLANK, 0, 0.4, 0, l, 0.06, 0.42); for (const s of [-1, 1]) g.add('box', T.wood, OLD, s * (l / 2 - 0.18), 0, 0, 0.09, 0.4, 0.36); if (back) { g.block(T.wood, PLANK, 0, 0.62, -0.22, l, 0.26, 0.05); for (const s of [-1, 1]) g.add('box', T.wood, OLD, s * (l / 2 - 0.18), 0.4, -0.26, 0.07, 0.48, 0.05); } }
  function chair(f, u, h, v, turn, colour = PLANK) { const g = f.sub(u, h, v, turn); g.block(T.wood, colour, 0, 0.42, 0, 0.44, 0.05, 0.44); g.add('legs', T.wood, OLD, 0, 0, 0, 0.42, 0.42, 0.42); g.block(T.wood, colour, 0, 0.6, -0.2, 0.42, 0.36, 0.04); for (const s of [-1, 1]) g.add('box', T.wood, OLD, s * 0.18, 0.45, -0.2, 0.04, 0.2, 0.04); }
  function table(f, u, h, v, w, l) { f.block(T.wood, PLANK, u, h + 0.7, v, w, 0.05, l); f.add('legs', T.wood, OLD, u, h, v, w - 0.1, 0.7, l - 0.1); }
  function picnic(f, u, h, v, turn) { const g = f.sub(u, h, v, turn); g.block(T.wood, PLANK, 0, 0.7, 0, 1.8, 0.05, 0.75); for (const s of [-1, 1]) { g.block(T.wood, PLANK, 0, 0.42, s * 0.68, 1.8, 0.05, 0.28); g.add('box', T.wood, OLD, s * 0.65, 0.36, 0, 0.08, 0.07, 1.5); for (const k of [-1, 1]) g.beam(T.wood, OLD, [s * 0.65, 0, k * 0.6], [s * 0.65, 0.7, k * 0.2], 0.08); } }
  function mugs(f, u, h, v, r) { for (let k = 0; k < 4; k++) { const a = k * 1.7 + r; f.add('cyl', T.plain, [WHITE, BLUE, YELLOW, 0x54705c][k], u + 0.3 * sin(a), h, v + 0.25 * cos(a), 0.08, 0.1, 0.08); } f.add('cyl', T.plain, WHITE, u, h, v, 0.26, 0.02, 0.26); f.add('soft', T.fabric, 0xc89a5a, u, h + 0.02, v, 0.16, 0.08, 0.1); }
  function woodpile(f, u, h, v, turn, l, rows, d = 0.16, deep = 0.45) { const g = f.sub(u, h, v, turn), n = floor(l / d); for (let k = 0; k < rows; k++) for (let i = 0; i < n - k % 2; i++) g.rod(T.bark, i * 7 % 3 ? 0xe8bf8c : 0xd4a878, [-l / 2 + (i + 0.5 + k % 2 / 2) * d, (k * 0.87 + 0.5) * d, -deep / 2], [-l / 2 + (i + 0.5 + k % 2 / 2) * d, (k * 0.87 + 0.5) * d, deep / 2], d); g.solid(0, 0, 0, l, rows * d * 0.88, deep); }
  function bunk(f, u, h, v, colour) { // along v, 0.9 x 2
    for (const a of [-1, 1]) for (const b of [-1, 1]) f.block(T.wood, OLD, u + a * 0.43, h, v + b * 0.98, 0.07, 1.75, 0.07);
    for (const y of [0.35, 1.25]) { f.block(T.wood, PLANK, u, h + y, v, 0.86, 0.1, 1.94); f.soft(T.fabric, 0xe9e4d6, u, h + y + 0.1, v, 0.8, 0.14, 1.88); f.add('soft', T.fabric, colour, u, h + y + 0.16, v + 0.3, 0.84, 0.12, 1.3); f.add('soft', T.fabric, WHITE, u, h + y + 0.22, v - 0.72, 0.6, 0.12, 0.36); }
  }
  function stove(f, u, h, v, pipe) { f.block(T.stone, 0x77736c, u, h, v, 0.9, 0.06, 0.9); f.soft(T.metal, 0x24272a, u, h + 0.06, v, 0.6, 0.78, 0.55); f.add('box', T.glow, 0xffb040, u, h + 0.36, v + 0.28, 0.32, 0.22, 0.01); f.pole(T.metal, 0x33383c, u, h + 0.84, v, 0.15, pipe - 0.84); f.add('cyl', T.metal, 0x8e979c, u - 0.1, h + 0.84, v + 0.12, 0.2, 0.16, 0.2); }
  function shelf(f, u, h, v, turn, l = 1.2) { const g = f.sub(u, h, v, turn); for (const s of [-1, 1]) g.block(T.wood, OLD, s * l / 2, 0, 0, 0.05, 1.8, 0.32); for (let k = 0; k < 5; k++) { g.block(T.wood, PLANK, 0, k * 0.44, 0, l, 0.04, 0.32); if (k < 4) for (let i = 0; i < 5; i++) g.add(i % 2 ? 'cyl' : 'soft', T.plain, [BLUE, YELLOW, WHITE, 0x54705c, 0x9a6a4a, 0x6a4a6a][(i * 3 + k) % 6], (i - 2) * l * 0.18, k * 0.44 + 0.04, 0, 0.13, 0.16 + 0.07 * ((i + k) % 3), 0.14); } }
  const hang = (f, u, h, v, from) => { f.add('cyl', T.plain, DARK, u, h, v, 0.02, from - h, 0.02); f.add('cone', T.metal, 0x35604a, u, h - 0.1, v, 0.4, 0.18, 0.4); f.add('ball', T.glow, LIGHT, u, h - 0.17, v, 0.13, 0.13, 0.13); };
  // A window in a wall that runs along u (turn 0) or v (turn 90 degrees)
  function pane(f, u, h, v, w, high, turn = 0, shutters = GREEN) {
    const g = f.sub(u, h, v, turn); g.pane(0, 0, 0, w, high, 0.03);
    for (const s of [-1, 1]) { g.add('box', T.wood, WHITE, s * w / 2, 0, 0, 0.07, high, 0.2); if (shutters) g.block(T.paint, shutters, s * (w / 2 + 0.3), -0.02, 0.19, 0.5, high + 0.04, 0.04); }
    for (const y of [-0.03, high - 0.03]) g.add('box', T.wood, WHITE, 0, y, 0, w + 0.07, 0.06, 0.22); g.add('box', T.wood, WHITE, 0, 0, 0, 0.04, high, 0.07); g.add('box', T.wood, WHITE, 0, high * 0.55, 0, w, 0.04, 0.07);
  }
  const UPON = 0.3, HIGH = 2.5; // floor of a hut above the ground, height of its walls
  for (const o of HUTS) {
    const st = o.site = site(o.x, o.y, o.z, o.yaw), W = o.w / 2, L = o.l / 2, rise = o.w * 0.3, door = -W + 1.35, big = o.w > 6;
    place(st, hypot(W + 0.6, L + 2) + 3, 330, f => {
      const g = f.sub(0, UPON, 0), logs = o.kind === 'shop' ? 0 : 0.25, wall = (a, b, holes) => g.wall(T.wood, o.kind === 'shop' ? 0x5f7f86 : 0xb98a58, a, b, 0, HIGH, holes, 0.12, logs);
      f.block(T.stone, 0x99958c, 0, -1.2, 0, o.w + 0.35, 1.4, o.l + 0.35); g.block(T.floor, 0xc9a878, 0, -0.1, 0, o.w, 0.1, o.l);
      g.block(T.wood, OLD, 0, -0.14, L + 1.1, o.w + 0.2, 0.14, 1.9); for (const u of [-W, 0, W]) f.block(T.stone, 0x99958c, u, -0.8, L + 1.8, 0.3, 0.96, 0.3); f.block(T.wood, PLANK, door, -0.1, L + 2.25, 1.4, 0.24, 0.35);
      wall([-W, L], [W, L], [[0.85, 1.85, 0, 2.1], [o.w - 2.1, o.w - 0.8, 0.85, 1.95]]); wall([-W, -L], [W, -L], [[W - 0.5, W + 0.5, 0.95, 1.95]]);
      for (const s of [-1, 1]) { wall([s * W, -L], [s * W, L], big ? [[1.2, 2.4, 0.9, 1.95], [o.l - 2.4, o.l - 1.2, 0.9, 1.95]] : [[L - 0.6, L + 0.6, 0.9, 1.95]]); for (const v of big ? [-L + 1.8, L - 1.8] : [0]) pane(g, s * W, 0.9, v, 1.2, 1.05, s * PI / 2); }
      pane(g, W - 1.45, 0.85, L, 1.3, 1.1); pane(g, 0, 0.95, -L, 1, 1, PI);
      for (const s of [-0.53, 0.53]) g.add('box', T.wood, WHITE, door + s, 0, L, 0.07, 2.13, 0.3); g.add('box', T.wood, WHITE, door, 2.08, L, 1.1, 0.07, 0.3);
      const leaf = g.sub(door - 0.53, 0.02, L + 0.15, -0.25); leaf.block(T.wood, 0x54705c, 0, 0, 0.5, 0.05, 2.03, 0.94); leaf.add('ball', T.metal, STEEL, 0.05, 0.98, 0.87, 0.06, 0.06, 0.06);
      g.gable(T.roof, o.roof, W, HIGH, rise, -L - 0.5, L + 2.2); for (const s of [-1, 1]) g.gableEnd(T.wood, o.kind === 'shop' ? 0x5f7f86 : 0xc49a68, W, HIGH, rise, s * L);
      for (const [u, h] of [[0, HIGH + rise - 0.2], [-W, HIGH - 0.12], [W, HIGH - 0.12]]) g.rod(T.bark, 0xb98a58, [u, h, -L - 0.4], [u, h, L + 2.1], 0.2); g.block(T.wood, 0xb98a58, 0, HIGH - 0.24, L + 1.95, o.w, 0.16, 0.16);
      for (const s of [-1, 1]) { g.pole(T.bark, 0xb98a58, s * (W - 0.08), 0, L + 1.95, 0.17, HIGH - 0.2); g.rail([s * W, L + 0.2], [s * W, L + 1.85]); } g.rail([door + 0.8, L + 1.95], [W - 0.15, L + 1.95]);
      bench(g, W - 1.4, 0, L + 0.42, 0, 1.5); g.add('box', T.metal, DARK, door + 0.8, 1.95, L + 0.2, 0.12, 0.26, 0.12); g.add('box', T.glow, LIGHT, door + 0.8, 1.98, L + 0.2, 0.13, 0.18, 0.13);
      if (o.kind !== 'shop') woodpile(f, W + 0.5, 0, -L + 1.6, PI / 2, 2.6, 7); f.pole(T.wood, OLD, -W - 0.5, 0, -L + 0.7, 0.62, 0.9); f.add('cyl', T.plain, 0x33505c, -W - 0.5, 0.86, -L + 0.7, 0.54, 0.02, 0.54);
      if (o.kind !== 'shop') { g.pole(T.metal, 0x33383c, W - 0.75, HIGH + 0.2, -L + 0.75, 0.2, rise + 0.5); g.add('cone', T.metal, 0x33383c, W - 0.75, HIGH + rise + 0.72, -L + 0.75, 0.36, 0.16, 0.36); }
      if (o.kind === 'ranger') { f.block(T.paint, 0x35604a, W - 1.45, UPON + HIGH + 0.18, L + 0.09, 2.2, 0.42, 0.04); f.add('ball', T.paint, YELLOW, W - 2.2, UPON + HIGH + 0.27, L + 0.11, 0.26, 0.26, 0.03); for (let k = 0; k < 2; k++) f.add('box', T.paint, WHITE, W - 1.2, UPON + HIGH + 0.29 + k * 0.13, L + 0.115, 1.2 - k * 0.3, 0.06, 0.01); f.pole(T.metal, STEEL, -W - 2, 0, L, 0.09, 6); f.add('box', T.fabric, GREEN, -W - 1.4, 5, L, 1.1, 0.75, 0.02); }
    }, 1.8);
    const room = place(st, hypot(W, L) + 1, 50, f => {
      const g = f.sub(0, UPON, 0);
      for (const v of [-L + 1.6, L - 1.6]) hang(g, 0, 2.1, v, HIGH + rise - 0.3);
      g.add('soft', T.fabric, 0x5f6f86, 0.3, 0.005, 0.4, 1.8, 0.02, 1.6);
      if (o.kind !== 'shop') { stove(g, W - 0.75, 0, -L + 0.75, HIGH + 0.2); shelf(g, -W + 1.6, 0, -L + 0.3, 0); }
      if (o.kind === 'cabin' || o.kind === 'alp') { bunk(g, -W + 0.6, 0, -L + 1.7 + (o.kind === 'alp' ? 0.4 : 0), 0x6d8a6a); table(g, W - 1.2, 0, 0.9, 0.9, 1.5); mugs(g, W - 1.2, 0.75, 0.9, 1); bench(g, W - 0.45, 0, 0.9, -PI / 2, 1.4, false); bench(g, W - 1.95, 0, 0.9, PI / 2, 1.4, false); }
      if (o.kind === 'alp') { bunk(g, -W + 0.6, 0, -L + 4.4, 0x5f7f9a); g.soft(T.wood, PLANK, 0.75, 0, -L + 0.4, 1.9, 0.86, 0.6); g.add('box', T.metal, STEEL, 0.6, 0.86, -L + 0.4, 0.5, 0.012, 0.4); g.add('cyl', T.metal, 0x8e979c, 1.3, 0.86, -L + 0.4, 0.26, 0.16, 0.26); }
      if (o.kind === 'ranger') {
        table(g, W - 0.55, 0, 1.2, 0.8, 1.8); chair(g, W - 1.3, 0, 1.2, PI / 2); g.soft(T.plain, 0x1c1f23, W - 0.35, 0.85, 1.4, 0.05, 0.36, 0.6); g.add('box', T.glow, 0x9fc4b0, W - 0.378, 0.88, 1.4, 0.005, 0.3, 0.54); g.add('box', T.plain, DARK, W - 0.7, 0.75, 1.4, 0.16, 0.02, 0.44);
        g.soft(T.plain, 0x33383c, W - 0.35, 0.75, 0.6, 0.3, 0.22, 0.4); g.add('box', T.glow, 0xf2c93a, W - 0.505, 0.86, 0.6, 0.005, 0.06, 0.16); g.add('cyl', T.metal, DARK, W - 0.3, 0.97, 0.72, 0.015, 0.4, 0.015);
        g.block(T.paint, 0xdfe6cf, -W + 0.1, 0.9, 0, 0.03, 1.2, 1.1); for (const [y, v, c] of [[1.2, -0.2, 0x6d8a6a], [1.6, 0.2, 0x9fb88a], [1.35, 0.25, 0x5f8fb0]]) g.add('soft', T.paint, c, -W + 0.12, y, v, 0.02, 0.3, 0.45);
        bunk(g, -W + 0.6, 0, L - 2.7, 0x7a6a4a); for (let k = 0; k < 3; k++) { g.add('box', T.wood, OLD, 1 + k * 0.3, 1.6, L - 0.16, 0.03, 0.08, 0.14); g.add('soft', T.fabric, [0x54705c, 0x5f6f86, 0x8a7a4a][k], 1 + k * 0.3, 0.8, L - 0.22, 0.26, 0.8, 0.1); }
      }
      if (o.kind === 'shop') { g.soft(T.wood, PLANK, 0.5, 0, -0.5, 2.8, 0.95, 0.6); g.block(T.plain, DARK, 0.5, 0.95, -0.5, 2.9, 0.04, 0.7); g.soft(T.plain, 0x54616a, 1.3, 0.99, -0.5, 0.36, 0.3, 0.3); mugs(g, 0, 0.99, -0.5, 2); shelf(g, -1.4, 0, -L + 0.3, 0, 1.4); shelf(g, 1.4, 0, -L + 0.3, 0, 1.4); g.soft(T.metal, WHITE, W - 0.45, 0, 1, 0.7, 1.8, 0.8); g.add('box', T.glow, 0xdfeaf0, W - 0.805, 0.5, 1, 0.01, 1.1, 0.6); }
    }, 1.5, true);
    room.name = o.name; // for the test
    const turned = abs(sin(2 * o.yaw)) > 0.3 ? 0.72 : 1, q = abs(sin(o.yaw)) > 0.7; // these lamp-lit boxes cannot turn
    (World.insides ??= []).push({ x: o.x, z: o.z, w: (q ? L : W) * turned - 0.05, l: (q ? W : L) * turned - 0.05, lo: o.y, hi: o.y + UPON + HIGH + rise * 0.6 });
    crate(st, W - 0.9, UPON, L - 0.7);
  }
  const hutOf = name => HUTS.find(o => o.name === name).site;
  person(hutOf('ranger'), 2, UPON + 0.44, 1.2, 'type', PI / 2); person(hutOf('camp'), 0.5, UPON, -1.2, 'work', 0); person(hutOf('alp'), 2.1, UPON + 0.46, 4.4, 'sit', 0); person(hutOf('lake'), 1.3, UPON + 0.46, 3.42, 'sit', 0);

  // The restaurant on the summit and its terrace, beside the station
  const inn = site(...[ahead(M, UP + PI, -18.5, -3.6)].flatMap(([x, z]) => [x, top.y, z]), UP + PI), IW = 6, IL = 4.4, IH = 3;
  place(inn, 16, 600, f => {
    const g = f.sub(0, FLOOR, 0), c = 0xd2ad7c;
    f.block(T.stone, 0x99958c, 0, -1.4, 0, 2 * IW + 0.3, 1.4 + FLOOR, 2 * IL + 0.3); f.block(T.stone, 0x8a8780, 0.4, -1.4, 11.3, 14.6, 1.4 + FLOOR - 0.02, 13.6); // the terrace on its stone wall
    f.add('box', T.wood, 0xd8c8a8, 0.4, FLOOR - 0.02, 11.3, 14.4, 0.03, 13.4); for (let k = 1; k < 24; k++) f.mark(T.plain, 0x5a4a38, 0.4 - 7.2 + k * 0.6, FLOOR + 0.01, 11.3, 0.015, 0.004, 13.4);
    g.wall(T.wood, c, [-IW, IL], [IW, IL], 0, IH, [[0.8, 4.4, 0.7, 2.5], [5, 7, 0, 2.4], [7.6, 11.2, 0.7, 2.5]], 0.16); g.wall(T.stone, 0xa39e94, [-IW, -IL], [IW, -IL], 0, IH, [[2, 3.4, 1, 2.1], [8, 9.2, 1, 2.1]], 0.2);
    for (const s of [-1, 1]) { g.wall(T.wood, c, [s * IW, -IL], [s * IW, IL], 0, IH, s > 0 ? [[2.4, 3.4, 0, 2.1], [5, 7.6, 0.7, 2.5]] : [[2, 4, 0.9, 2.4], [5, 7.6, 0.7, 2.5]], 0.16); pane(g, s * IW, 0.7, 1.9, 2.6, 1.8, s * PI / 2, 0); pane(g, s * 3.4, 0.7, IL, 3.6, 1.8, 0, 0); } pane(g, -IW, 0.9, -1.4, 2, 1.5, -PI / 2, 0); pane(g, -3.3, 1, -IL, 1.4, 1.1, PI, 0x35604a); pane(g, 2.6, 1, -IL, 1.2, 1.1, PI, 0x35604a);
    g.gable(T.roof, 0x4a4f52, IW, IH, 2, -IL - 0.8, IL + 1.6, 0.8); for (const s of [-1, 1]) g.gableEnd(T.wood, 0xc49a68, IW, IH, 2, s * IL); g.rod(T.bark, 0xb98a58, [0, IH + 1.8, -IL - 0.7], [0, IH + 1.8, IL + 1.5], 0.24);
    g.block(T.stone, 0x8a8780, -4.6, IH + 0.4, -2.8, 0.8, 2.6, 0.8); g.block(T.paint, 0x2f5f7a, 0, IH + 0.25, IL + 0.14, 3.4, 0.6, 0.06); for (let k = 0; k < 6; k++) g.add('box', T.paint, WHITE, -1.2 + k * 0.48, IH + 0.4, IL + 0.18, 0.3, 0.3, 0.02);
    for (const s of [-1, 1]) { g.rail([s * 7.2 + 0.4, IL + (s > 0 ? 3.4 : 5.6)], [s * 7.2 + 0.4, 18], 0, T.metal, 0x4a545a, 1.1); g.add('box', T.metal, DARK, s * 1.4, 2.2, IL + 0.16, 0.14, 0.3, 0.14); g.add('box', T.glow, LIGHT, s * 1.4, 2.24, IL + 0.16, 0.15, 0.2, 0.15); } g.rail([-6.8, 18], [7.6, 18], 0, T.metal, 0x4a545a, 1.1);
  }, 4);
  const PLACES = [[-4.6, 8.4], [-1.2, 8.4], [5, 8.8], [-4.6, 12.4], [-0.6, 12.6], [4.2, 12.6]];
  place(inn, 14, 75, f => { // the terrace: tables with parasols, telescopes, benches
    const g = f.sub(0, FLOOR + 0.01, 0);
    PLACES.forEach(([u, v], k) => { table(g, u, 0, v, 0.9, 0.9); mugs(g, u, 0.75, v, k); for (const a of [0, 1, 2, 3]) if ((a + k) % 4) chair(g, u - sin(a * PI / 2) * 0.72, 0, v - cos(a * PI / 2) * 0.72, a * PI / 2, k % 2 ? 0x5f7f86 : PLANK); if (k % 2 === 0) { g.pole(T.metal, WHITE, u, 0.75, v, 0.05, 1.75); g.add('cone', T.fabric, k ? 0xe8dcc0 : 0x7fa08a, u, 2.2, v, 2.6, 0.5, 2.6); g.solid(u, 2.2, v, 1.8, 0.3, 1.8); } });
    for (const u of [-5.6, 0.4, 6.4]) { g.pole(T.metal, 0x35604a, u, 0, 17.4, 0.12, 1.15); const t = g.sub(u, 1.15, 17.4, u * -0.05); t.soft(T.metal, 0x5a6a72, 0, 0, 0, 0.2, 0.22, 0.3); t.add('cyl', T.metal, 0x8e979c, 0, -0.17, 0.08, 0.16, 0.62, 0.16, PI / 2 + 0.12); t.add('cyl', T.plain, 0x10161b, 0, 0.08, 0.4, 0.13, 0.02, 0.13, PI / 2 + 0.12); t.solid(0, 0, 0.1, 0.2, 0.22, 0.6); g.add('box', T.stone, 0x77736c, u, 0, 16.9, 0.6, 0.16, 0.4); }
    for (const u of [-2.6, 3.4]) bench(g, u, 0, 16.2, 0, 1.8);
    for (const [u, v] of [[-6, IL + 0.8], [6.9, IL + 0.8 + 3]]) { g.soft(T.wood, OLD, u, 0, v, 0.7, 0.5, 0.7); for (let k = 0; k < 7; k++) g.add('soft', T.grass, 0x5a8a4a, u + 0.2 * sin(k * 2.4), 0.45, v + 0.2 * cos(k * 2.4), 0.24, 0.3, 0.24, 0, k); }
  }, 1);
  place(inn, 9, 55, f => { // inside: a bar with the kitchen behind it, tables
    const g = f.sub(0, FLOOR, 0); g.add('box', T.floor, 0xd8b484, 0, 0, 0, 2 * IW - 0.16, 0.012, 2 * IL - 0.16);
    g.soft(T.wood, 0xc49a68, -1.4, 0, -1.7, 5.6, 1.05, 0.55); g.block(T.stone, 0x3a3d40, -1.4, 1.05, -1.7, 5.8, 0.05, 0.7); g.soft(T.metal, STEEL, -3.2, 1.1, -1.75, 0.8, 0.45, 0.45); g.add('box', T.plain, DARK, -3.2, 1.2, -1.515, 0.6, 0.12, 0.02); g.soft(T.plain, 0x1c1f23, 0.6, 1.1, -1.75, 0.36, 0.3, 0.05); g.pane(-1.4, 1.1, -1.65, 1.2, 0.35, 0.4); for (let k = 0; k < 4; k++) g.add('soft', T.fabric, k % 2 ? 0xc89a5a : 0x6a4a34, -1.8 + k * 0.27, 1.11, -1.65, 0.2, 0.1, 0.2);
    g.soft(T.metal, 0xb8bec2, -2.6, 0, -3.9, 5, 0.9, 0.65); for (const u of [-4.2, -3.8, -1.6]) g.add('cyl', T.metal, 0x59636a, u, 0.9, -3.9, 0.32, 0.22, 0.32); g.block(T.metal, 0x8e979c, -4, 1.95, -3.95, 1.3, 0.5, 0.55); shelf(g, 1, 0, -4.1, 0, 1.4);
    [[-4.4, 0.4], [-4.4, 2.9], [-1.6, 1.8], [3.9, -0.2], [3.4, 2.7]].forEach(([u, v], k) => { table(g, u, 0, v, 0.8, 0.8); mugs(g, u, 0.75, v, k); for (const a of [0, 1, 2, 3]) if ((a + k) % 3) chair(g, u - sin(a * PI / 2) * 0.68, 0, v - cos(a * PI / 2) * 0.68, a * PI / 2); });
    for (const [u, v] of [[-4.4, 1.6], [-1.6, 1.8], [3.6, 1.4], [-2.6, -2.8]]) hang(g, u, 2.35, v, IH + 0.4);
  }, 1.5, true);
  World.insides.push({ x: inn.p(0, 0, 0)[0], z: inn.p(0, 0, 0)[2], w: IW - 0.4, l: IL - 0.4, lo: top.y, hi: top.y + FLOOR + IH + 1.4 });
  person(inn, -1.2, FLOOR, -2.7, 'cook', 0); person(inn, -4.6, FLOOR + 0.47, 9.12, 'eat', PI); person(inn, -4.6 - 0.72, FLOOR + 0.47, 8.4, 'sit', PI / 2); person(inn, 0.4, FLOOR, 16.75, 'look', 0); person(inn, 4.4, FLOOR, 17.2, 'look', 0.2);
  crate(inn, 4.9, FLOOR, 3.4); crate(inn, -6, FLOOR, 16.6);

  // The lookout tower: stairs round an open well, so the drone can fly up inside
  const look = site(TOWER.x, TOWER.y, TOWER.z, 0.35), FLIGHT = 1.7, RISE = 8 * FLIGHT; {
    person(look, 2.5, RISE, 1.2, 'look', PI / 2); crate(look, -2.4, RISE, 1.3); crate(look, 0, 0.12, 0);
    place(look, 11, 800, f => {
      for (const a of [-1, 1]) for (const b of [-1, 1]) { f.block(T.concrete, 0xffffff, a * 2.6, -1, b * 2.6, 0.6, 1.15, 0.6); f.pole(T.bark, 0xd9b184, a * 2.6, 0.1, b * 2.6, 0.32, RISE + 3.2); f.block(T.wood, OLD, a * 1.68, 0.1, b * 1.68, 0.14, RISE - 0.1, 0.14); }
      f.block(T.stone, 0x99958c, 0, -1, 0, 5.8, 1.12, 5.8);
      for (let k = 0; k < 8; k++) { // the k-th flight goes along one side and ends on a corner
        const g = f.sub(0, k * FLIGHT, 0, -k * PI / 2);
        for (let i = 0; i < 9; i++) if (k || i > 0) g.block(T.wood, i % 2 ? PLANK : 0xd8bd92, -1.7 + (i + 0.5) * 0.378, 0.05 + (i + 1) * FLIGHT / 9 - 0.06, 2.15, 0.36, 0.05, 0.86);
        g.block(T.wood, PLANK, 2.13, FLIGHT - 0.06, 2.13, 0.92, 0.06, 0.92);
        for (const v of [1.7, 2.6]) { g.beam(T.wood, OLD, [-1.7, 0.1, v], [1.7, FLIGHT, v], 0.2, 0.06); g.beam(T.wood, OLD, [-1.7, 1.05, v], [1.7, FLIGHT + 0.95, v], 0.07); }
        g.block(T.wood, OLD, 0, FLIGHT - 0.1, 2.6, 5.2, 0.16, 0.12); g.beam(T.wood, 0xc9a878, [-2.55, 0, 2.66], [2.55, FLIGHT - 0.1, 2.66], 0.12, 0.06);
      }
      f.block(T.wood, PLANK, 2.6, RISE - 0.06, 0, 1.8, 0.06, 7); f.block(T.wood, PLANK, 0, RISE - 0.06, -2.6, 3.4, 0.06, 1.8); f.block(T.wood, PLANK, -2.6, RISE - 0.06, 0, 1.8, 0.06, 7); f.block(T.wood, PLANK, 0, RISE - 0.06, 3.05, 3.4, 0.06, 0.9);
      for (const s of [-1, 1]) { f.rail([-3.45, s * 3.45], [3.45, s * 3.45], RISE); f.rail([s * 3.45, -3.45], [s * 3.45, 3.45], RISE); f.rail([s * 1.75, -1.7], [s * 1.75, 1.7], RISE); f.block(T.wood, OLD, s * 2.6, RISE + 3.2, 0, 0.2, 0.2, 7); }
      f.rail([-1.7, -1.75], [1.7, -1.75], RISE); f.gable(T.roof, 0x4b5a4c, 3.1, RISE + 3.4, 1.3, -4, 4, 0.7); f.block(T.paint, 0xdfe6cf, 0, RISE + 1.05, -3.42, 2.6, 0.04, 0.4);
    }, RISE / 2);
  }

  // ---- The lake with its jetty, rowing boats and a long footbridge ----
  const DECK = max(ground(...B1), ground(...B2)) + 0.12;
  chunk(-211, DECK, -802, 20, 420, () => {
    const s = sheet(), f = frame(s, (B1[0] + B2[0]) / 2, DECK, B1[1]), l = B1[0] - B2[0] + 1.6, n = round(l / 0.24);
    for (let i = 0; i < n; i++) f.add('box', T.wood, i % 3 ? PLANK : 0xd8bd92, (i + 0.5) / n * l - l / 2, -0.06, 0, 0.22, 0.06, 1.7); f.solid(0, -0.06, 0, l, 0.06, 1.7);
    for (const v of [-0.62, 0.62]) f.block(T.wood, OLD, 0, -0.3, v, l, 0.24, 0.14); for (const v of [-0.84, 0.84]) f.rail([-l / 2, v], [l / 2, v]);
    for (let k = -3; k <= 3; k++) for (const v of [-0.7, 0.7]) f.pole(T.bark, 0xc9a47a, k * l / 7.5, -3, v, 0.2, 2.8);
    return s;
  });
  let shore = -252; while (ground(shore, -767) > WATER + 0.42) shore += 0.5;
  chunk(shore + 6, WATER, -767, 16, 330, () => {
    const s = sheet(), f = frame(s, shore - 0.6, WATER + 0.42, -767, PI / 2), r = rng(5);
    for (let i = 0; i < 50; i++) f.add('box', T.wood, i % 3 ? PLANK : 0xd0b084, 0, -0.06, (i + 0.5) * 0.24, 1.6, 0.06, 0.22); f.solid(0, -0.06, 6, 1.6, 0.06, 12); f.add('box', T.wood, 0xd0b084, 0, -0.055, 13, 4, 0.06, 2.2); f.solid(0, -0.055, 13, 4, 0.06, 2.2);
    for (const v of [2, 5, 8, 11, 13.8]) for (const u of v > 13 ? [-1.9, 1.9] : [-0.75, 0.75]) f.pole(T.bark, 0xc9a47a, u, -2, v, 0.17, v > 13 ? 2.7 : 1.95); bench(f, 0, 0, 13.7, PI, 1.6);
    for (const [u, v, turn, colour] of [[1.75, 7.5, 0.06, 0x54705c], [-1.8, 9.3, PI - 0.08, 0x5f7f9a]]) { // rowing boats
      const b = f.sub(u, -0.5, v, turn); b.block(T.wood, colour, 0, 0, 0, 1, 0.08, 2.6); for (const k of [-1, 1]) { b.block(T.wood, colour, k * 0.53, 0, 0, 0.06, 0.45, 2.6); b.beam(T.wood, colour, [k * 0.53, 0.45, 1.28], [0, 0.52, 2.0], 0.45, 0.06); b.rod(T.wood, PLANK, [k * 0.3, 0.5, -1], [k * 0.42, 0.5, 1.2], 0.05); } b.block(T.wood, colour, 0, 0, -1.3, 1.1, 0.45, 0.06); for (const k of [-0.7, 0.3]) b.block(T.wood, PLANK, 0, 0.28, k, 1, 0.04, 0.26);
    }
    for (let k = 0; k < 60; k++) { const a = r() * 6.28; let q = 14; while (q < 38 && ground(LAKE[0] + q * cos(a), LAKE[1] + q * sin(a)) < WATER - 0.05) q += 0.4; const x = LAKE[0] + q * cos(a), z = LAKE[1] + q * sin(a); if (N.onPath(x, z, 0.5) && hypot(x + 211, z + 802) < 16) continue; if (k % 3) for (let i = 0; i < 5; i++) s.add('cyl', T.grass, 0x7f9a4a, x + r() - 0.5, WATER - 0.4, z + r() - 0.5, 0.03, 1 + 0.7 * r(), 0.03, r() * 0.2, r() * 6); else { const d = 0.5 + r(); s.add('soft', T.rock, 0x9a958a, x, WATER - 0.35, z, d, 0.7, d * 0.8, 0, a); s.solid(x, WATER - 0.35, z, d * 0.8, 0.62, d * 0.7, a); } } // reeds and stones
    return s;
  });
  { const jetty = site(shore - 0.6, WATER + 0.42, -767, PI / 2); person(jetty, 0.3, 0.46, 13.65, 'sit', 0); crate(jetty, -1.4, 0.005, 12.6); }

  // ---- The camp ----
  const camp = site(CAMP.x, CAMP.y, CAMP.z, 0), FIRES = [camp.p(3, 0, 0), camp.p(-8, 0, 8)];
  const TENTS = [[10.5, -6, -0.9, 0x5f8f9a], [13.5, 0.5, -1.6, 0x7a8f4a], [10.5, 8, -2.4, 0xd9c7a0], [0.5, 10.5, 2.9, 0x4f7a8a], [2.5, -10, 0.2, 0xc9b04a], [-15, 9.5, 1.9, 0x6a7a9a]];
  function tent(f, colour, k) {
    if (k % 3 === 2) { // a dome with a fly sheet
      f.add('ball', T.fabric, colour, 0, -1.25, 0, 2.8, 2.6, 2.8); f.add('ball', T.fabric, 0x33383c, 0, -0.76, 0.32, 1.5, 1.6, 2.26); for (const s of [-1, 1]) f.rod(T.metal, DARK, [s * 1.4, 0, 0], [0, 1.37, 0], 0.03); f.solid(0, 0, 0, 2.2, 0.8, 2.2); f.solid(0, 0.8, 0, 1.4, 0.45, 1.4);
    } else { // a ridge tent, open in front
      for (const s of [-1, 1]) { f.beam(T.fabric, colour, [s * 1.25, 0, 0], [0, 1.62, 0], 0.03, 2.9); for (let i = 0; i < 4; i++) f.solid(s * 1.25 * (1 - (i + 0.5) / 4), i * 0.405, 0, 0.32, 0.405, 2.9); f.rod(T.fabric, WHITE, [0, 1.6, s * 1.45], [0, 0, s * 2.5], 0.012); f.pole(T.metal, STEEL, 0, 0, s * 1.4, 0.03, 1.62); f.add('box', T.fabric, colour, s * 0.95, 0.35, 1.6, 0.02, 0.8, 0.5, 0, s * 0.9, s * 0.5); }
      f.add('prism', T.fabric, colour, 0, 0, -1.42, 2.4, 1.55, 0.03); f.solid(0, 0, -1.42, 1.2, 0.8, 0.05); f.add('box', T.fabric, 0x4a5056, 0, 0.005, 0, 2.3, 0.02, 2.8); for (const u of [-0.45, 0.45]) { f.add('soft', T.fabric, u < 0 ? 0x5f6f86 : 0x54705c, u, 0.03, -0.2, 0.62, 0.14, 1.9); f.add('soft', T.fabric, WHITE, u, 0.12, -0.95, 0.42, 0.1, 0.3); }
    }
    for (const a of [-1, 1]) for (const b of [-1, 1]) f.rod(T.metal, STEEL, [a * 1.5, 0, b * 1.5], [a * 1.42, 0.14, b * 1.42], 0.02);
  }
  const folding = (f, u, v, turn, colour) => { const g = f.sub(u, 0, v, turn); g.block(T.fabric, colour, 0, 0.4, 0, 0.5, 0.04, 0.46); g.add('box', T.fabric, colour, 0, 0.44, -0.27, 0.5, 0.5, 0.03, -0.2); g.solid(0, 0.44, -0.27, 0.5, 0.45, 0.08); for (const s of [-1, 1]) { g.rod(T.metal, STEEL, [s * 0.24, 0, 0.22], [s * 0.24, 0.62, -0.2], 0.025); g.rod(T.metal, STEEL, [s * 0.24, 0, -0.22], [s * 0.24, 0.62, 0.2], 0.025); g.add('soft', T.fabric, DARK, s * 0.27, 0.6, 0, 0.06, 0.03, 0.42); } };
  place(camp, 23, 260, (f, s) => {
    TENTS.forEach(([u, v, turn, colour], k) => tent(f.sub(u, 0, v, turn), colour, k));
    for (const [x, , z] of FIRES) { const g = frame(s, x, CAMP.y, z); for (let i = 0; i < 9; i++) g.add('soft', T.rock, 0x8a857c, sin(i * 0.7) * 0.52, -0.06, cos(i * 0.7) * 0.52, 0.32, 0.24, 0.26, 0, i * 0.7); for (let i = 0; i < 4; i++) g.beam(T.bark, 0x5a4030, [sin(i * 1.6) * 0.38, 0.02, cos(i * 1.6) * 0.38], [-sin(i * 1.6) * 0.06, 0.42, -cos(i * 1.6) * 0.06], 0.09); g.solid(0, 0, 0, 0.9, 0.35, 0.9); }
    for (const [u, v, turn] of [[3, 2.1, 0], [-8, 5.8, 0]]) { const g = f.sub(u, 0, v, turn); g.rod(T.bark, 0xd9b184, [-1.1, 0.24, 0], [1.1, 0.24, 0], 0.44); g.solid(0, 0, 0, 2.2, 0.46, 0.4); }
    folding(f, 1, 0.4, PI / 2 + 0.2, 0x5f7f86); folding(f, 4.9, -0.8, -1.2, 0x7a8f4a); folding(f, 3.3, -2, 0.1, 0x5f7f86); folding(f, -9.8, 8.5, 1.8, 0x54705c); folding(f, -6.4, 9, -2.1, 0x7a8f4a);
    picnic(f, -3.5, 0, -5, 0.4); mugs(f.sub(-3.5, 0, -5), 0, 0.75, 0, 1); picnic(f, 7.5, 0, 12, 1.2); woodpile(f, -5, 0, 1.5, 0.3, 1.6, 5);
    f.soft(T.plain, 0x5f8fb0, 5.5, 0, -2.4, 0.6, 0.4, 0.4); f.add('soft', T.plain, WHITE, 5.5, 0.4, -2.4, 0.62, 0.08, 0.42); for (const [u, v] of [[12, -4], [2.6, 8.8], [-13, 8.8]]) { f.add('soft', T.fabric, 0x54705c, u, 0, v, 0.36, 0.6, 0.28, -0.15); f.add('soft', T.fabric, 0x7a8f4a, u, 0.56, v, 0.4, 0.16, 0.2); }
    f.pole(T.wood, OLD, 13.2, 0, -9, 0.09, 1.9); f.pole(T.wood, OLD, 17.6, 0, -9, 0.09, 1.9); f.rod(T.fabric, WHITE, [13.2, 1.8, -9], [17.6, 1.8, -9], 0.015); for (let k = 0; k < 5; k++) f.add('box', T.fabric, [WHITE, BLUE, 0x7a8f4a, 0xd9c7a0, 0x5f6f86][k], 13.9 + k * 0.75, 1.15, -9, 0.5, 0.65, 0.02);
    f.pole(T.metal, 0x59636a, -5.4, 0, -10.6, 0.1, 1.1); f.block(T.stone, 0x99958c, -5.4, 0, -10.1, 0.7, 0.3, 0.6); f.add('cyl', T.metal, STEEL, -5.4, 0.7, -10.4, 0.05, 0.4, 0.05, PI / 2); // water tap
    const van = f.sub(-16.5, 0, -4.5, 0.25); van.add('van', T.paint, 0xe9e4d6, 0, 0, 0, 1, 1.12, 1.1); van.add('box', T.paint, 0x7fa08a, 0, 0.9, -0.6, 1.93, 0.4, 3.4); for (const s of [-1, 1]) { van.pane(s * 0.955, 1.5, -0.6, 0.02, 0.5, 2.2); for (const v of [-1.5, 1.6]) van.add('cyl', T.fabric, 0x1b1c1e, s * 0.84, 0.24, v, 0.68, 0.22, 0.68, 0, 0, PI / 2); van.add('box', T.plain, WHITE, s * 0.66, 0.8, 2.56, 0.34, 0.18, 0.05); } van.add('box', T.plain, 0x10161b, 0, 1.5, 1.86, 1.5, 0.62, 0.04, -0.6); van.solid(0, 0.3, -0.4, 1.9, 2.05, 4.4); van.solid(0, 0.3, 2.1, 1.9, 0.9, 0.9); van.add('box', T.fabric, 0x7fa08a, 1.95, 2.0, -0.6, 2, 0.04, 2.8, 0, 0, -0.1); for (const v of [-1.9, 0.7]) van.pole(T.metal, STEEL, 2.9, 0, v, 0.04, 1.92);
  }, 1);
  person(camp, 2.6, 0.46, 2.1, 'chat', PI); person(camp, 3.5, 0.46, 2.1, 'eat', PI); person(camp, 1, 0.45, 0.4, 'sit', PI / 2 + 0.2); person(camp, 4.9, 0.45, -0.8, 'chat', -1.2); person(camp, -8.3, 0.46, 5.8, 'sit', 0); person(camp, -9.8, 0.45, 8.5, 'sit', 1.8); person(camp, 15.4, 0, -8.4, 'work', PI);
  crate(camp, 7, 0, -9); crate(camp, -11.5, 0, 0);

  // ---- Machines and timber: the log yard by the road, a tractor at the ranger's ----
  const yard = site(YARD.x, YARD.y, YARD.z, 0.6);
  const wheels = (f, list, d, w) => { for (const [u, v] of list) { f.add('cyl', T.fabric, 0x1f2022, u, d / 2 - w / 2, v, d, w, d, 0, 0, PI / 2); f.add('cyl', T.metal, 0xd8c25a, u * 1.02, d / 2 - w / 2, v, d * 0.5, w, d * 0.5, 0, 0, PI / 2); f.solid(u, 0, v, w, d, d * 0.8); } };
  function tractor(f, colour) {
    wheels(f, [[-0.85, -0.9], [0.85, -0.9]], 1.6, 0.46); wheels(f, [[-0.75, 1.35], [0.75, 1.35]], 1.05, 0.34); f.soft(T.paint, colour, 0, 0.85, 1.05, 0.85, 0.75, 1.9); f.block(T.metal, DARK, 0, 0.5, 0.2, 0.6, 0.45, 3); f.add('box', T.plain, 0x16191c, 0, 0.95, 2.0, 0.7, 0.5, 0.03); for (const s of [-1, 1]) { f.add('box', T.plain, WHITE, s * 0.28, 1.35, 2.01, 0.18, 0.12, 0.03); f.soft(T.paint, colour, s * 0.86, 1.62, -0.85, 0.52, 0.1, 1.4); for (const v of [-1.35, 0.1]) f.block(T.metal, DARK, s * 0.62, 1.3, v, 0.07, 1.25, 0.07); }
    f.block(T.paint, colour, 0, 2.52, -0.62, 1.5, 0.09, 1.7); f.pane(0, 1.65, 0.12, 1.2, 0.85, 0.03); f.soft(T.fabric, DARK, 0, 1.25, -0.85, 0.5, 0.14, 0.5); f.soft(T.fabric, DARK, 0, 1.4, -1.1, 0.5, 0.5, 0.1); f.add('cyl', T.plain, 0x16191c, 0, 1.6, -0.12, 0.38, 0.03, 0.38, 0.9); f.pole(T.metal, 0x33383c, 0.33, 1.55, 1.2, 0.08, 0.95);
  }
  place(yard, 15, 260, f => {
    for (const [u, v, rows, long] of [[-6, 5, 6, 5], [-6, -1.5, 4, 5], [3.5, 6.5, 5, 4]]) woodpile(f, u, 0, v, 0, 5.4, rows, 0.42, long);
    const g = f.sub(3, 0, -2.5, 1.2); tractor(g, 0x3f7a4a); // with a crane and a trailer for logs
    g.block(T.metal, 0x59636a, 0, 0.7, -4.6, 0.3, 0.2, 5); wheels(g, [[-0.85, -5.2], [0.85, -5.2], [-0.85, -6.4], [0.85, -6.4]], 1, 0.4); for (const v of [-3.4, -5, -6.6]) for (const s of [-1, 1]) g.block(T.metal, 0x3f7a4a, s * 1, 0.9, v, 0.08, 1.3, 0.08); g.block(T.metal, 0x3f7a4a, 0, 0.9, -2.7, 2, 1.4, 0.08);
    for (let k = 0; k < 9; k++) g.rod(T.bark, k % 2 ? 0xd9b184 : 0xe6c08f, [-0.7 + k % 4 * 0.45 + (k > 3) * 0.2 * (k < 8), 1.12 + floor(k / 4) * 0.36, -7.2], [-0.7 + k % 4 * 0.45 + (k > 3) * 0.2 * (k < 8), 1.12 + floor(k / 4) * 0.36, -2.9], 0.4); g.solid(0, 0.9, -5, 1.8, 1.1, 4.4);
    g.pole(T.metal, 0x33383c, 0, 0.9, -2.35, 0.24, 2.4); g.beam(T.metal, 0x3f7a4a, [0, 3.2, -2.35], [0.6, 4.3, -5], 0.2); g.beam(T.metal, 0x3f7a4a, [0.6, 4.3, -5], [1.8, 3.5, -7], 0.15); g.rod(T.metal, 0x33383c, [1.8, 3.5, -7], [1.8, 2.7, -7], 0.08); for (const s of [-1, 1]) g.beam(T.metal, 0x33383c, [1.8, 2.7, -7], [1.8 + s * 0.35, 2.2, -7], 0.08);
    for (let k = 0; k < 14; k++) f.add('cyl', T.bark, 0xe6c08f, sin(k * 2.4) * (2 + k * 0.5), 0, cos(k * 2.4) * (2 + k * 0.4) - 1, 0.4, 0.18, 0.4, 0, k);
  });
  person(yard, 0.3, 0, 2, 'work', -1.2); crate(yard, 0, 0, 8);
  const back = hutOf('ranger').sub(7.5, 0, 1, 0.3); chunk(...back.p(0, 1, 0), 5, 200, () => { const s = sheet(), [x, , z] = back.p(0, 0, 0); tractor(frame(s, x, ground(x, z), z, back.yaw), BLUE); return s; });
  // The car park in the valley
  const PAINT = [0xf2f2ee, 0x1c1f23, 0x9aa1a8, 0x2c5288, 0x54705c, 0xd9c7a0, 0x2f7f92];
  chunk(-168, ground(-168, -561), -561, 20, 420, () => {
    const s = sheet();
    for (let i = 0; i < 9; i++) for (const side of [-1, 1]) {
      const x = -181 + i * 3.1, z = -561 + side * 6.2, y = ground(x, z), f = frame(s, x, y, z, side > 0 ? 0 : PI), colour = PAINT[(i * 5 + side + 7) % 7];
      s.block(T.bark, 0xd9b184, x, y - 0.1, -561 + side * 9.3, 2.2, 0.3, 0.24); if ((i * 7 + side * 3 + 9) % 5 > 2 || i < 2 && side > 0) continue;
      f.add('body', T.paint, colour, 0, 0, 0, 1, 1, 1); f.add('cabin', T.metal, 0x10161b, 0, 0, 0, 1, 1, 1); f.add('soft', T.paint, colour, 0, 1.425, -0.43, 1.42, 0.05, 1.3); f.solid(0, 0.15, 0, 1.75, 0.8, 4.3); f.solid(0, 0.95, -0.4, 1.5, 0.5, 2.4);
      for (const v of [-1.32, 1.36]) for (const u of [-1, 1]) { f.add('cyl', T.fabric, 0x1b1c1e, u * 0.81, 0.21, v, 0.66, 0.24, 0.66, 0, 0, PI / 2); f.add('cyl', T.metal, STEEL, u * 0.83, 0.22, v, 0.4, 0.22, 0.4, 0, 0, PI / 2); } for (const u of [-0.62, 0.62]) { f.add('soft', T.plain, WHITE, u, 0.555, 2.17, 0.4, 0.13, 0.1); f.add('soft', T.plain, 0x701818, u, 0.675, -2.17, 0.38, 0.13, 0.08); }
    }
    return s;
  });

  // ---- Along the ways: ruts, steps, marks, signs, benches, ferns, stones and fallen trunks ----
  const leaves = (s, data, layer, colour) => data.index.length && (s.meshes ??= []).push({ position: new Float32Array(data.position), index: new Uint32Array(data.index), normal: data.normal && new Float32Array(data.normal), layer, colour });
  const boulder = (data, x, y, z, w, h, turn, r) => { // an uneven stone, half in the ground
    const n = data.position.length / 3, lumps = Array.from({ length: 24 }, () => 0.8 + 0.4 * r());
    for (let k = 0; k <= 4; k++) for (let i = 0; i < 8; i++) { const a = i * PI / 4 + turn, b = k * PI / 4, q = k % 4 ? lumps[(k - 1) * 8 + i] : 0.9, flat = sin(b) * q * w / 2; data.position.push(x + cos(a) * flat, y - cos(b) * q * h / 2, z + sin(a) * flat * 0.8); }
    for (let k = 0; k < 4; k++) for (let i = 0; i < 8; i++) { const a = n + k * 8 + i, b = n + k * 8 + (i + 1) % 8; if (k) data.index.push(a, a + 8, b); if (k < 3) data.index.push(b, a + 8, b + 8); }
  };
  const blades = () => ({ position: [], index: [] }); // arched leaves in a ring, seen from both sides
  function tuft(to, x, y, z, n, long, high, w, r) {
    for (let k = 0; k < n; k++) {
      const a = (k + r()) / n * 2 * PI, c = cos(a), d = sin(a), l = long * (0.7 + 0.5 * r()), h = high * (0.7 + 0.5 * r()), i = to.position.length / 3;
      for (const [q, up, half] of [[0.04, 0, 0.35], [0.5, 1, 1], [1, 0.62, 0]]) for (const s of half ? [-1, 1] : [0]) { to.position.push(x + c * q * l - d * s * half * w, y + up * h, z + d * q * l + c * s * half * w); (to.normal ??= []).push(c * 0.35, 0.94, d * 0.35); } // both sides take the light from above
      to.index.push(i, i + 1, i + 2, i + 1, i + 3, i + 2, i + 2, i + 3, i + 4, i, i + 2, i + 1, i + 1, i + 2, i + 3, i + 2, i + 4, i + 3);
    }
  }
  const beside = (way, i, off) => { const a = way[max(0, i - 1)], b = way[min(way.length - 1, i + 1)], l = hypot(b[0] - a[0], b[2] - a[2]) || 1, x = way[i][0] - (b[2] - a[2]) / l * off, z = way[i][2] + (b[0] - a[0]) / l * off; return [x, ground(x, z), z, atan2(b[0] - a[0], b[2] - a[2])]; };
  const cut = (way, a, b) => { const i = near(way, ...a), k = near(way, ...b); return i < k ? way.slice(i, k + 1) : way.slice(k, i + 1).reverse(); }, J = [-288, -598], Q = [-150, -492], K = [-412, -772], R = [-96, -858];
  const BRIDGES = [{ x: -211, z: -802, yaw: PI / 2, l: 34, w: 1.8, y: DECK }]; // where people walk above the ground: its middle, length and width
  for (const way of [...DIRT, ...TRAILS]) for (let i = 1; i < way.length; i++) if (wet(way[i][0], way[i][2], 3)) for (const c of COURSES) for (let k = 1; k < c.length; k++) { // a wooden bridge where a stream crosses a way
    const [ax, , az] = way[i - 1], [bx, , bz] = way[i], [cx, cy, cz] = c[k - 1], [dx, , dz, w] = c[k], d = (bx - ax) * (dz - cz) - (bz - az) * (dx - cx); if (abs(ax - cx) > 40 || abs(az - cz) > 40 || abs(d) < 1e-6) continue;
    const s = ((cx - ax) * (dz - cz) - (cz - az) * (dx - cx)) / d, u = ((cx - ax) * (bz - az) - (cz - az) * (bx - ax)) / d; let x = mix(ax, bx, s), z = mix(az, bz, s); if (s < 0 || s > 1 || u < 0 || u > 1 || BRIDGES.some(b => hypot(b.x - x, b.z - z) < 5)) continue;
    const road = DIRT.includes(way), first = (w + 2) / max(0.5, abs(d) / hypot(bx - ax, bz - az) / hypot(dx - cx, dz - cz)), yaw = atan2(bx - ax, bz - az), y = max(...[-0.5, 0, 0.5].map(q => ground(x + sin(yaw) * q * first, z + cos(yaw) * q * first)), cy + 0.1) + (road ? 0.06 : 0.26); if (road && y > cy + 0.6) continue; // the road lies on a dam there
    const [back, front] = [-1, 1].map(e => { let v = first / 2; while (!road && v < 8 && ground(x + e * sin(yaw) * v, z + e * cos(yaw) * v) < y - 0.35) v += 0.25; return v; }), l = back + front; x += sin(yaw) * (front - back) / 2; z += cos(yaw) * (front - back) / 2; // on to where the bank is high enough
    const o = { x, z, yaw, l, w: road ? 5 : 1.7, y, road }; BRIDGES.push(o);
    if (!road) for (const p of way) { const v = (p[0] - x) * sin(yaw) + (p[2] - z) * cos(yaw), q = (p[0] - x) * cos(yaw) - (p[2] - z) * sin(yaw); if (abs(v) < l / 2 + 0.5 && abs(q) < 3) { p[0] -= q * cos(yaw); p[2] += q * sin(yaw); } } // down the middle, not through the railing where the way bends
    chunk(x, y, z, l / 2 + 3, 260, () => {
      const s = sheet(), f = frame(s, x, y, z, yaw), n = round(l / 0.24);
      for (let j = 0; j < n; j++) f.add('box', T.wood, j % 3 ? PLANK : 0xd8bd92, 0, -0.07, ((j + 0.5) / n - 0.5) * l, o.w, 0.07, l / n - 0.02); f.solid(0, -0.16, 0, o.w, 0.16, l);
      for (const e of [-1, 1]) { f.block(T.bark, LOG, e * (o.w / 2 - 0.15), -0.4, 0, 0.26, 0.33, l + 0.6); f.rail([e * o.w / 2, -l / 2], [e * o.w / 2, l / 2]); if (!road) f.block(T.wood, OLD, 0, -0.3, e * (l / 2 + 0.2), o.w, 0.17, 0.4); }
      return s;
    });
  }
  const deck = (x, z) => { for (const b of BRIDGES) { const c = cos(b.yaw), n = sin(b.yaw), u = (x - b.x) * c - (z - b.z) * n, v = abs((x - b.x) * n + (z - b.z) * c); if (abs(u) < b.w / 2 && v < b.l / 2 + 0.4) return v < b.l / 2 ? b.y : b.y - 0.13; } };

  // The marked routes: name, colour in the middle of the white stripes, [way, how far to the right of its middle one walks]
  const lakeWalk = Array.from({ length: 33 }, (_, i) => [B1[0] - i, DECK, B1[1]]), BLACK = 0x24262a;
  const ROUTES = [
    { name: 'סובב אגם', colour: BLUE, loop: true, legs: [[lakeE, 0], [lakeWalk, 0], [lakeW, 0]], more: [lakeS] },
    { name: 'מעגל היער', colour: YELLOW, loop: true, legs: [[toCamp, 0], [cut(west, [-400, -722], K), 2.7], [cut(link, K, [-264, -836]), 2.7], [[...lakeN].reverse(), 0], [cut(lakeW, [-247, -794], [-252, -748]), 0]] },
    { name: 'שביל הפסגה', colour: BLACK, legs: [[climb, 0.4], [cross, 0.4]] },
    { name: 'שביל האחו', colour: 0x4f9a5a, legs: [[meadow, 0.4]] },
    { name: 'שביל התצפית', colour: 0x7a4f9a, legs: [[lookout, 0.4]] },
  ];
  if (spur) ROUTES.push({ name: 'שביל המפל', colour: 0x2fa8a8, legs: [[spur, 0.4]] });
  const BLAZE = new Map(); // point of a way -> colours of the marks there, one every 34 m
  for (const o of ROUTES) {
    const all = [...o.legs.map(l => l[0]), ...o.more ?? []]; o.points = new Set(all.flat());
    o.long = o.legs.reduce((sum, [way]) => sum + way.reduce((s, p, i) => i ? s + hypot(p[0] - way[i - 1][0], p[2] - way[i - 1][2]) : 0, 0), 0);
    for (const run of [o.legs.flatMap(l => l[0]), ...o.more ?? []]) { let since = 24; run.forEach((p, i) => { since += i ? min(6, hypot(p[0] - run[i - 1][0], p[2] - run[i - 1][2])) : 0; if (since < 34 || BLAZE.has(p) || run === lakeWalk || p[1] === DECK) return; BLAZE.set(p, [...BLAZE.get(p) ?? [], o.colour]); since = 0; }); }
  }

  // All ways as one net, for the signs: how far a place is from a junction, and which way leads to it
  const net = new Map(), JOIN = [], ways = [N.toWoods, ...DIRT, ...TRAILS, lakeWalk], tie = (a, b) => { const d = hypot(a[0] - b[0], a[2] - b[2]); for (const [p, q] of [[a, b], [b, a]]) { if (!net.has(p)) net.set(p, []); net.get(p).push([q, d]); } };
  for (const way of ways) way.forEach((p, i) => i && tie(way[i - 1], p));
  for (const way of ways) for (const p of [way[0], way[way.length - 1]]) for (const other of ways) if (other !== way) {
    const q = other[near(other, p[0], p[2])]; if (hypot(p[0] - q[0], p[2] - q[2]) > 7) continue;
    tie(p, q); if (way !== lakeWalk && other !== lakeWalk && !JOIN.some(j => hypot(j[0] - q[0], j[2] - q[2]) < 14)) JOIN.push(q);
  }
  const peak = climb[climb.length - 1], end = way => way[way.length - 1]; tie(peak, cross[0]); JOIN.push(cross[0]);
  const spot = (x, z, way) => { const p = [x, 0, z]; tie(p, way[near(way, x, z)]); return p; };
  const TO = [['הרכבל', spot(...ahead(V, UP, 0, -13), west)], ['הפסגה', peak], ['האגם', lakeE[0]], ['חניון הלילה', spot(-425, -738, west)], ['בית היערן', spot(-72, -880, north)], ['מגדל התצפית', end(lookout)], ['בקתת ההר', spot(-392, -1036, climb)], ['בקתת האחו', end(meadow)], ['ראש הצוק', end(cross)], ['העיר', N.toWoods[0]], ...spur ? [['המפל', end(spur)]] : []].map(([name, goal]) => {
    const far = new Map([[goal, 0]]), next = new Map(), queue = [goal]; for (const p of queue) for (const [q, d] of net.get(p)) if (far.get(p) + d < (far.get(q) ?? 1e9) - 0.01) { far.set(q, far.get(p) + d); next.set(q, p); queue.push(q); }
    return { name, goal, far, next };
  });
  // The nearest free place around a point, off every way and out of the water
  const roadside = ([x, , z], turn, margin) => { for (let r = 2.5; r < 14; r += 0.5) for (let k = 0; k < 12; k++) { const a = turn + k * PI / 6, u = x + r * sin(a), v = z + r * cos(a); if (N.onPath(u, v, margin) || wet(u, v)) continue; N.clear([[u, v]], 2 * margin + 1); return [u, ground(u, v), v]; } };
  const SIGNS = JOIN.map(q => {
    const arms = [];
    for (const { name, far, next } of TO) {
      const m = far.get(q); if (!(m > 60)) continue;
      let p = q; for (let k = 0; k < 6 && next.has(p); k++) p = next.get(p);
      const yaw = atan2(p[0] - q[0], p[2] - q[2]); let arm = arms.find(a => abs(sin((a.yaw - yaw) / 2)) < 0.25); if (!arm) arms.push(arm = { yaw, list: [], colour: ROUTES.find(o => o.points.has(p))?.colour }); arm.list.push([m, name]);
    }
    const boards = arms.flatMap(a => a.list.sort((x, y) => x[0] - y[0]).slice(0, arms.length > 3 ? 2 : 3).map(([m, name]) => ({ name, m, yaw: a.yaw, colour: a.colour }))), [x, y, z] = roadside(q, atan2(q[0] + 230, q[2] + 800), 1.1);
    return { x, y, z, to: q, boards };
  });
  const LOW = 1.95, STEP = 0.27, BOARD = 1.76; // the lowest board, from one to the next, their length
  for (const { x, y, z, boards } of SIGNS) chunk(x, y + 2, z, 3, 260, () => {
    const s = sheet(), f = frame(s, x, y, z); f.block(T.wood, OLD, 0, -0.5, 0, 0.13, LOW + 0.5 + boards.length * STEP, 0.13); f.add('cone', T.wood, OLD, 0, LOW + boards.length * STEP, 0, 0.24, 0.12, 0.24);
    boards.forEach(({ yaw }, k) => { const g = f.sub(0, LOW + k * STEP, 0, yaw); g.block(T.wood, PLANK, 0, 0, BOARD / 2 + 0.06, 0.04, 0.24, BOARD + 0.02); g.add('box', T.paint, YELLOW, 0, 0.0355, BOARD + 0.07, 0.038, 0.169, 0.169, PI / 4); });
    return s;
  });
  // A board with a map where each route starts, by the car park and on the summit
  const EDGE = [-760, -1290, 820], MAPS = [west[0], lakeS[3], end(toCamp), ...spur ? [spur[2]] : [], climb[4], meadow[3], lookout[3], peak].map(q => { const [x, y, z] = roadside(q, atan2(q[0] + 230, q[2] + 800) + 1, 1.3); return { x, y, z, yaw: atan2(q[0] - x, q[2] - z), to: q }; });
  for (const { x, y, z, yaw } of MAPS) chunk(x, y + 1, z, 3, 260, () => {
    const s = sheet(), f = frame(s, x, y, z, yaw); for (const u of [-0.98, 0.98]) f.block(T.wood, OLD, u, -0.5, 0, 0.13, 3.1, 0.13);
    f.block(T.wood, PLANK, 0, 0.7, 0, 1.84, 1.8, 0.06); f.gable(T.wood, 0xb98a58, 1.15, 2.6, 0.42, -0.35, 0.45, 0.15); f.gableEnd(T.wood, PLANK, 1.05, 2.6, 0.36, 0);
    const u = ((x - EDGE[0]) / EDGE[2] - 0.5) * 1.7, h = 2.45 - (z - EDGE[1]) / EDGE[2] * 1.7; for (const [d, colour] of [[0.09, BLACK], [0.066, WHITE], [0.036, BLACK]]) f.add('cyl', T.paint, colour, u, h - 0.005, 0.04 + (0.09 - d) / 20, d, 0.01, d, PI / 2); // you are here
    return s;
  });

  let nearby = null; const square = (x, z) => floor(x / 8) * 4096 + floor(z / 8); // the trees near the marks, by squares of 8 m: 40,000 are too many to search for each mark
  const treesAt = p => {
    if (!nearby) { nearby = new Map(); for (const [q] of BLAZE) for (const a of [-8, 0, 8]) for (const b of [-8, 0, 8]) nearby.set(square(q[0] + a, q[2] + b), []); for (const t of N.plant()) nearby.get(square(t[0], t[1]))?.push(t); }
    return [-8, 0, 8].flatMap(a => [-8, 0, 8].flatMap(b => nearby.get(square(p[0] + a, p[2] + b))));
  };
  // Three stripes, white, the colour, white: round a trunk beside the way, or round a post where there is none
  function blaze(s, way, i, colour, side) {
    const p = way[i], [, , , yaw] = beside(way, i, 0), dx = sin(yaw), dz = cos(yaw); let best = null, least = 99;
    for (const t of treesAt(p)) {
      const a = t[0] - p[0], b = t[1] - p[2]; if (abs(a) > 8 || abs(b) > 8) continue;
      const off = abs(a * dz - b * dx), along = abs(a * dx + b * dz), score = off + along * 0.4 + (t[3] === 'pine' ? 1.5 : 0); if (off < side + 3.6 && along < 6 && score < least && t[2] > (t[3] === 'pine' ? 1.3 : 0.85)) { best = t; least = score; }
    }
    let x, y, z, r = 0.065, h = 1.12;
    if (best) { const [a, b, size, kind, r2] = best, tall = size * (0.88 + r2 * 0.24); [x, y, z] = [a, ground(a, b), b]; h = kind === 'oak' ? 1.45 : min(1.45, 1.2 * tall - 0.25); r = size * (kind === 'oak' ? mix(0.24, 0.16, (h / tall + 0.1) / 2.7) : mix(0.17, 0.02, (h / tall + 0.1) / 7.7)); }
    else { const free = [1, -1].map(k => beside(way, i, k * (side + 0.75))).find(q => !wet(q[0], q[2]) && !N.onPath(q[0], q[2], 0.1)); if (!free) return; [x, y, z] = free; s.pole(T.wood, OLD, x, y - 0.3, z, 0.12, 1.75); }
    for (let k = 0; k < 3; k++) s.add('cyl', T.paint, k === 1 ? colour : WHITE, x, y + h + (k - 1) * 0.1 - 0.05, z, 2 * r + (k === 1 ? 0.034 : 0.03), 0.1, 2 * r + (k === 1 ? 0.034 : 0.03));
  }
  for (const way of [...DIRT, ...TRAILS]) {
    const wide = DIRT.includes(way), side = wide ? 2.9 : 0.8;
    for (let i = 0; i < way.length - 1; i += 18) {
      const part = way.slice(i, i + 19), mid = part[floor(part.length / 2)], reach = max(...part.map(p => hypot(p[0] - mid[0], p[1] - mid[1], p[2] - mid[2]))) + 5;
      if (wide) chunk(...mid, reach, 170, () => { const s = sheet(); for (const u of [-0.8, 0.8]) N.ribbon(s, part, 0.42, T.dirt, 0xe0d8cc, 0.045, u); N.ribbon(s, part, 0.6, T.grass, 0x7f9a52, 0.05); return s; });
      chunk(...mid, reach, 80, () => {
        const s = sheet(), r = rng(mid[0] * 31 + mid[2]), fern = blades(), straw = blades(), stone = blades(), moss = blades(), bush = blades();
        part.forEach((p, k) => {
          if (k === part.length - 1) return;
          const at = i + k, slope = (part[k + 1][1] - p[1]) / 2, [, , , yaw] = beside(way, at, 0);
          if (!wide && abs(slope) > 0.2) { s.add('cyl', T.bark, 0xd9b184, p[0], p[1] - 0.72, p[2], 0.2, 1.5, 0.2, PI / 2, yaw + PI / 2); for (const u of [-0.7, 0.7]) { const [x, y, z] = beside(way, at, u); s.add('cyl', T.bark, 0xb98f66, x, y - 0.1, z, 0.07, 0.3, 0.07); } } // steps of logs
          for (const colour of BLAZE.get(p) ?? []) blaze(s, way, at, colour, side);
          for (let n = 0; n < 3; n++) {
            const [x, y, z] = beside(way, at, (r() < 0.5 ? -1 : 1) * (side + 0.5 + 4 * r() ** 1.5)), wood = N.woods(x, z) > 0.4, bare = y > 150 || N.snow(x, z) > 0.25; let kind = r();
            if (N.onPath(x, z, 0.35) || World.slope(x, z)[1] < 0.75 || wet(x, z, 0.6)) continue;
            if (bare) { if (kind > 0.3) continue; kind = 0.85; } // only stones high up
            if (wood ? kind < 0.62 : kind < 0.12) tuft(fern, x, y - 0.03, z, 8, 0.6 + 0.3 * r(), 0.32, 0.09, r);
            else if (kind < 0.8) { tuft(straw, x, y - 0.03, z, 9, 0.22, 0.42, 0.018, r); if (!wood) for (let q = 0; q < 4; q++) { const a = x + r() - 0.5, b = z + r() - 0.5, h = 0.2 + 0.2 * r(); s.add('box', T.grass, 0x7f9a4a, a, ground(a, b), b, 0.012, h, 0.012); s.add('soft', T.plain, [WHITE, YELLOW, 0x8a7ac0][at % 3], a, ground(a, b) + h, b, 0.07, 0.035, 0.07); } }
            else if (kind < 0.87) { const d = 0.3 + 0.8 * r() ** 2, a = r() * 6; for (const [u, q] of [[0, 1], [0.7, 0.55], [-0.55, 0.4]]) boulder(stone, x + u * d * cos(a), y + 0.1 * d, z + u * d * sin(a), d * q, d * q * 0.8, a + u, r); s.solid(x, y - 0.1, z, d * 0.8, d * 0.5, d * 0.7, a); if (wood && !bare) boulder(moss, x, y + d * 0.22, z, d * 0.8, d * 0.62, a + 0.3, r); }
            else if (kind < 0.92) for (let q = 0; q < 3; q++) tuft(bush, x + (r() - 0.5) * 0.5, y - 0.05, z + (r() - 0.5) * 0.5, 14, 0.35 + 0.2 * q, 1 - 0.28 * q, 0.07, r);
            else if (kind < 0.95 && wood) { const l = 2.5 + 3 * r(), d = 0.28 + 0.2 * r(), a = yaw + (r() - 0.5) * 0.5, dx = sin(a) * l / 2, dz = cos(a) * l / 2; if (N.onPath(x + dx, z + dz, 0.4) || N.onPath(x - dx, z - dz, 0.4)) continue; const f = frame(s, x, 0, z, a), h0 = ground(x - dx, z - dz), h1 = ground(x + dx, z + dz); f.rod(T.bark, 0xc9a47a, [0, h0 + d * 0.35, -l / 2], [0, h1 + d * 0.35, l / 2], d); for (let q = 0; q < 3; q++) { const v = (q - 1) * l / 3; f.solid(0, mix(h0, h1, 0.5 + v / l) - 0.1, v, d * 0.8, d * 0.9 + 0.1, l / 3); } f.beam(T.grass, 0x6d8a3a, [0, h0 + d * 0.88, -l / 4], [0, h1 + d * 0.88 - (h1 - h0) * 0.5, l / 6], 0.04, d * 0.5); }
            else if (wood) { const d = 0.35 + 0.25 * r(); s.pole(T.bark, 0xc9a47a, x, y - 0.1, z, d, 0.5); s.add('cyl', T.wood, 0xc9a878, x, y + 0.4, z, d * 0.9, 0.012, d * 0.9); }
          }
        });
        for (const [data, colour, layer = T.grass] of [[fern, 0x5f8a3a], [bush, 0x55803a], [straw, 0xa0a45a], [moss, 0x6d8a3a], [stone, 0xc4c2b8, T.stone]]) leaves(s, data, layer, colour);
        return s;
      });
    }
  }
  // Resting places: a picnic table or a bench that looks at the way, or away from it to the view
  const STOPS = []; // where hikers rest, read or look: lists of places [x, y, z, pose, heading], the best one first
  for (const [way, i, off, kind] of [[lakeS, 30, 3, 0], [lakeE, 14, 2.4, 1], [lakeE, 26, -3.2, 0], [lakeW, 40, 2.4, 1], [toCamp, 40, 3, 1], [climb, 60, -2.6, 1], [climb, 118, 3, 0], [climb, 190, -2.6, 1], [climb, 300, -2.6, 1], [climb, 380, -2.6, 1], [meadow, 40, 3.2, 0], [meadow, 84, 2.6, 1], [lookout, 12, 2.6, 1], [west, 60, 4.5, 0], [north, 70, -4.5, 0], [south, 110, 4.5, 0], [cross, 38, 2.4, 1]]) {
    if (!way[i]) continue; const [x, y, z, yaw] = beside(way, i, off), f = site(x, y, z, yaw - (off > 0 ? -1 : 1) * PI / 2), at = (u, h, v, pose, turn = 0) => [...f.p(u, h, v), pose, f.yaw + turn]; if (wet(x, z, 2)) continue;
    chunk(x, y, z, 2.5, 120, () => { const s = sheet(), g = f.with(s); if (kind) bench(g, 0, 0, 0, 0, 1.8); else picnic(g, 0, 0, 0, 0); return s; });
    STOPS.push(kind ? [at(-0.6, 0.46, 0.06, 'sit'), at(0, 0.46, 0.06, 'sit'), at(1.4, 0, 0.5, 'stand', -0.7), at(0.6, 0.46, 0.06, 'sit')]
      : [at(-0.5, 0.47, 0.7, 'sit', PI), at(0.5, 0.47, 0.7, 'sit', PI), at(0.5, 0.47, -0.7, 'sit'), at(-1.6, 0, 0.4, 'stand', PI / 2)]);
  }
  for (const { x, z, to } of [...MAPS, ...SIGNS]) { const a = atan2(to[0] - x, to[2] - z); STOPS.push([0, 0.6, -0.6, 1.2].map(k => { const u = x + 1.9 * sin(a + k), v = z + 1.9 * cos(a + k); return [u, deck(u, v) ?? ground(u, v), v, 'stand', a + k + PI]; })); }
  for (const [way, i] of [[climb, 150], [climb, 235], [climb, 340], [climb, 420], [climb, 455], [cross, 24], [meadow, 60], [lakeE, 40]]) { // views: they look down the slope
    const [x, , z, yaw] = beside(way, i, 0), n = World.slope(x, z), out = way === lakeE ? atan2(LAKE[0] - x, LAKE[1] - z) : atan2(n[0], n[2]), side = sin(yaw - out) > 0 ? 1 : -1;
    STOPS.push([0, 1, -1].filter(k => way[i + k]).map(k => { const [u, v, w] = beside(way, i + k, 1.05 * side); return [u, v, w, k ? 'stand' : 'look', out + k * 0.12]; }));
  }
  for (const [way, i, off] of [[west, 95, 5], [south, 60, -5], [link, 60, 5], [north, 120, 5], [south, 160, 5]]) { const [x, y, z, yaw] = beside(way, i, off); if (!N.onPath(x, z, 0.5) && !wet(x, z, 3)) chunk(x, y, z, 5, 170, () => { const s = sheet(); woodpile(frame(s, x, y - 0.1, z, yaw + PI / 2), 0, 0, 0, PI / 2, 5, 4, 0.36, 3); return s; }); }
  { // a heap of stones with a surveyors' mast on the highest rock
    const x = -232, z = -1252, y = ground(x, z), f = site(x, y, z, UP + PI);
    place(f, 5, 500, (g, s) => { const r = rng(9), stone = blades(); for (let k = 0; k < 26; k++) { const h = floor(k / 9), a = k * 0.7 + h, d = 0.8 - h * 0.28; boulder(stone, ...g.p(d * sin(a), h * 0.34 + 0.1, d * cos(a)), 0.7 + 0.25 * r(), 0.5, a, r); } leaves(s, stone, T.stone, 0xc4c2b8); g.solid(0, -0.5, 0, 1.7, 1, 1.7); g.solid(0, 0.5, 0, 1, 0.6, 1);
      for (let k = 0; k < 8; k++) g.block(T.paint, k % 2 ? 0x24262a : WHITE, 0, 0.6 + k * 0.42, 0, 0.13, 0.42, 0.13); for (const y of [0, PI / 2]) g.add('box', T.paint, YELLOW, 0, 3.96, 0, 0.8, 0.5, 0.03, 0, y); g.solid(0, 3.96, 0, 0.6, 0.5, 0.6); }, 2);
  }
  for (const [way, i, off] of [[lakeE, 7, 2], [climb, 150, 2], [meadow, 60, -2], [south, 130, 3.4], [link, 90, -3.4]]) { const [x, y, z] = beside(way, i, off); if (crates.length < 22) crates.push([x, y, z]); }

  // ---- Hikers: round the circular routes, up and down the others. A line has a point every metre, on the ground or on a bridge ----
  for (const o of ROUTES) {
    const there = o.legs.flatMap(([way, off]) => way.map((_, i) => beside(way, i, off))), round = o.loop ? there : [...there, ...[...o.legs].reverse().flatMap(([way, off]) => way.map((_, i) => beside(way, i, -off)).reverse())];
    o.line = []; let left = 0;
    round.forEach((a, i) => { const b = round[(i + 1) % round.length], l = hypot(b[0] - a[0], b[2] - a[2]); for (; left < l; left++) { const x = mix(a[0], b[0], left / l), z = mix(a[2], b[2], left / l); o.line.push([x, deck(x, z) ?? ground(x, z), z]); } left -= l; });
    o.line = o.line.flatMap((p, i, all) => { const q = all[(i + 1) % all.length], x = (p[0] + q[0]) / 2, z = (p[2] + q[2]) / 2, y = deck(x, z) ?? ground(x, z); return abs(y - (p[1] + q[1]) / 2) > 0.06 ? [p, [x, y, z]] : [p]; }); // feet stay on the ground where it dips between two points
  }

  // ---- The writing on the signs and the maps: one picture, one mesh ----
  function writing({ THREE, scene, renderer }) {
    const SIZE = 2048, paper = document.createElement('canvas'), pen = paper.getContext('2d'), cells = new Map(), position = [], normal = [], uv = [], index = [], hex = c => '#' + c.toString(16).padStart(6, '0'), INK = '#2a1c10';
    paper.width = paper.height = SIZE; pen.direction = 'rtl'; pen.textBaseline = 'middle';
    const stripes = (x, y, w, h, colour) => { pen.fillStyle = '#fff'; pen.fillRect(x, y, w, h); pen.fillStyle = hex(colour); pen.fillRect(x, y + h / 3, w, h / 3); pen.strokeStyle = INK; pen.lineWidth = 1.5; pen.strokeRect(x, y, w, h); };
    const write = (text, x, y, font, align = 'right', width) => { pen.font = font + ' Arial, sans-serif'; pen.textAlign = align; pen.fillStyle = INK; pen.fillText(text, x, y, width); };
    const length = m => m < 950 ? max(50, round(m / 50) * 50) + ' מ\'' : (m / 1000).toFixed(1) + ' ק"מ';
    const quad = (x, y, z, yaw, w, h, a, b, c, d) => { // yaw: where it faces
      const n = position.length / 3; for (const [i, k] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { position.push(x + cos(yaw) * i * w / 2, y + k * h / 2, z - sin(yaw) * i * w / 2); normal.push(sin(yaw), 0, cos(yaw)); uv.push((i < 0 ? a : c) / SIZE, 1 - (k < 0 ? d : b) / SIZE); }
      index.push(n, n + 1, n + 2, n, n + 2, n + 3);
    };
    for (const { x, y, z, boards } of SIGNS) boards.forEach(({ name, m, yaw, colour }, k) => {
      const key = name + length(m) + colour; let cell = cells.get(key);
      if (!cell) { // 64 in the upper half, 32 to the right of the map
        const i = cells.size; cells.set(key, cell = i < 64 ? [i % 4 * 512, floor(i / 4) * 64] : [1024 + i % 2 * 512, 1024 + floor((i - 64) / 2) * 64]); const [a, b] = cell;
        pen.fillStyle = '#f0e0b6'; pen.fillRect(a, b, 512, 64); write(name, a + 500, b + 34, 'bold 48px', 'right', 290); write(length(m), a + 14, b + 34, 'bold 42px', 'left', 140); if (colour !== undefined) stripes(a + 160, b + 11, 40, 42, colour);
      }
      const h = y + LOW + k * STEP + 0.12, v = BOARD / 2 + 0.06; for (const s of [-1, 1]) { const u = s * 0.022; quad(x + u * cos(yaw) + v * sin(yaw), h, z + v * cos(yaw) - u * sin(yaw), yaw + s * PI / 2, BOARD, 0.22, cell[0], cell[1], cell[0] + 512, cell[1] + 64); }
    });
    // the map: height and woods as shades, then water, roads, routes and names
    const N1 = 160, small = document.createElement('canvas'), dots = small.getContext('2d'), image = dots.createImageData(N1, N1), at = (x, z) => [(x - EDGE[0]) / EDGE[2] * 1024, 1024 + (z - EDGE[1]) / EDGE[2] * 1024]; small.width = small.height = N1;
    for (let k = 0; k < N1; k++) for (let i = 0; i < N1; i++) {
      const x = EDGE[0] + (i + 0.5) / N1 * EDGE[2], z = EDGE[1] + (k + 0.5) / N1 * EDGE[2], y = ground(x, z), n = World.slope(x, z), light = 0.8 + 0.45 * max(0, -0.5 * n[0] + 0.62 * n[1] - 0.5 * n[2]), pond = y < WATER && hypot(x - LAKE[0], z - LAKE[1]) < 40, tint = pond ? [120, 175, 215] : [0, 1, 2].map(c => mix(mix([238, 236, 200][c], [178, 212, 152][c], N.woods(x, z)), [246, 246, 246][c], N.snow(x, z)));
      image.data.set([...tint.map(c => c * (pond ? 1 : light)), 255], (k * N1 + i) * 4);
    }
    dots.putImageData(image, 0, 0); pen.imageSmoothingQuality = 'high'; pen.drawImage(small, 0, 1024, 1024, 1024); pen.save(); pen.beginPath(); pen.rect(0, 1024, 1024, 1024); pen.clip(); pen.lineJoin = pen.lineCap = 'round';
    const trace = (way, colour, w, dash = []) => { pen.beginPath(); way.forEach(p => pen.lineTo(...at(p[0], p[2]))); pen.strokeStyle = colour; pen.lineWidth = w; pen.setLineDash(dash); pen.stroke(); pen.setLineDash([]); };
    for (const c of COURSES) trace(c, '#6fa8d0', 5); for (const way of [N.toWoods, ...DIRT]) { trace(way, '#7a6040', 9); trace(way, '#f2e2b8', 5.5); }
    for (const o of [...ROUTES].reverse()) for (const way of [...o.legs.map(l => l[0]), ...o.more ?? []]) { trace(way, '#4a463c', 11); trace(way, '#ffffff', 8.5); trace(way, hex(o.colour), 6, [13, 8]); }
    trace([V, M].map(([x, z]) => [x, 0, z]), INK, 2.5); for (const [, h] of MASTS.entries()) { const [x, , z] = lift.p(0, 0, h[0]), [a, b] = at(x, z); pen.fillStyle = INK; pen.fillRect(a - 6, b - 1.5, 12, 3); }
    for (const o of HUTS) { const [a, b] = at(o.x, o.z); pen.fillStyle = INK; pen.fillRect(a - 7, b - 4, 14, 10); pen.beginPath(); pen.moveTo(a - 10, b - 4); pen.lineTo(a, b - 13); pen.lineTo(a + 10, b - 4); pen.fill(); }
    for (const { name, goal: [x, , z] } of TO) if (name !== 'העיר') { const [a, b] = at(x, z); pen.fillStyle = INK; pen.beginPath(); pen.arc(a, b, 5, 0, 7); pen.fill(); pen.font = 'bold 27px Arial, sans-serif'; pen.textAlign = 'center'; pen.strokeStyle = 'rgba(255,255,255,0.85)'; pen.lineWidth = 6; pen.strokeText(name, a, b + 25); write(name, a, b + 25, 'bold 27px', 'center'); }
    pen.fillStyle = 'rgba(250,244,226,0.93)'; pen.fillRect(10, 1034, 420, 92 + ROUTES.length * 34); pen.strokeStyle = INK; pen.lineWidth = 2; pen.strokeRect(10, 1034, 420, 92 + ROUTES.length * 34); write('מפת השבילים', 415, 1060, 'bold 36px');
    ROUTES.forEach((o, i) => { const y = 1100 + i * 34; stripes(378, y - 12, 36, 24, o.colour); write(o.name, 366, y + 1, 'bold 27px'); write(length(o.long) + (o.loop ? ' · מעגלי' : ' · לכל כיוון'), 24, y + 1, '22px', 'left'); });
    { const y = 1106 + ROUTES.length * 34; for (const [r, c] of [[12, INK], [8.5, '#fff'], [4.5, INK]]) { pen.fillStyle = c; pen.beginPath(); pen.arc(396, y, r, 0, 7); pen.fill(); } write('אתם כאן', 366, y + 1, 'bold 27px'); write('צפון ↑', 24, y + 1, 'bold 24px', 'left'); }
    pen.restore(); for (const { x, y, z, yaw } of MAPS) quad(x + 0.036 * sin(yaw), y + 1.6, z + 0.036 * cos(yaw), yaw, 1.7, 1.7, 0, 1024, 1024, 2048);
    const map = new THREE.CanvasTexture(paper); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; renderer?.initTexture(map);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(index);
    const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map, roughness: 0.75 })); mesh.receiveShadow = true; scene.add(mesh);
  }

  // ---- What moves ----
  // The cars' rounds: along the middle of the roads, then a lane to the right
  function lane(ways) {
    const pts = []; for (const p of ways.flat()) if (!pts.length || hypot(p[0] - pts[pts.length - 1][0], p[2] - pts[pts.length - 1][1]) > 1) pts.push([p[0], p[2]]);
    let way = pts; const n = way.length; for (let turn = 0; turn < 3; turn++) way = way.map((_, i) => [0, 1].map(k => [-2, -1, 0, 1, 2].reduce((sum, d) => sum + way[(i + d + n) % n][k], 0) / 5));
    return way.map(([x, z], i) => { const a = way[(i - 1 + n) % n], b = way[(i + 1) % n], l = hypot(b[0] - a[0], b[1] - a[1]); return [x - (b[1] - a[1]) / l * 1.05, z + (b[0] - a[0]) / l * 1.05]; });
  }
  const LANES = [lane([cut(west, J, [-640, -794]), south]), lane([north, link, cut(west, K, E), cut(N.toWoods, E, Q)])];
  const clear = p => !LANES.some(way => way.some(q => hypot(q[0] - p[0], q[1] - p[2]) < 1.75)); // nobody rests where the cars drive
  STOPS.forEach((places, i) => people.push(...places.filter(clear).slice(0, [2, 1, 0, 3, 1, 2, 0, 1, 4, 0, 2][i % 11]).map(([x, y, z, pose, turn]) => [x, pose === 'sit' ? y : deck(x, z) ?? ground(x, z), z, pose, turn])));

  const rounds = ROUTES.flatMap(o => o.loop ? [o.line, o.line] : [o.line]); // walkers go by length: the short rounds in the valley count twice
  World.areas.push({ name: 'forest', crates, cameras, ducks: [], people, walk: rounds, walkers: 54, hikers: true, live(view) {
    const { THREE } = view, m = new THREE.Matrix4(), e = new THREE.Euler(0, 0, 0, 'YXZ'), q = new THREE.Quaternion(), at = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), boxes = [];
    const put = (mesh, i, x, y, z, rx, ry, rz, size = 1) => { mesh.setMatrixAt(i, m.compose(at.set(x, y, z), q.setFromEuler(e.set(rx, ry, rz)), one.setScalar(size))); mesh.instanceMatrix.needsUpdate = true; };
    // the ropes: straight pieces of 6 m, one mesh
    const line = [], strand = frame({ add: (...a) => line.push([...a.slice(0, 4), a[4] + a[7] / 2, ...a.slice(5)]) }, V[0], 0, V[1], UP);
    for (const u of [-G, G]) for (let v = 0; v < LONG; v += 6) { const w = min(LONG, v + 6); strand.beam(T.metal, 0x3a4046, [u, ropeAt(v) + 0.03, v], [u, ropeAt(w) + 0.03, w], 0.06); }
    view.scene.add(view.model(line));
    // the big wheels
    const ring = [['cyl', T.metal, 0x59636a, 0, 0, 0, 0.9, 0.3, 0.9]]; for (let k = 0; k < 30; k++) { const a = k / 30 * 2 * PI; ring.push(['box', T.paint, YELLOW, sin(a) * (G - 0.12), 0, cos(a) * (G - 0.12), 0.7, 0.2, 0.2, 0, a, 0]); if (k % 5 === 0) ring.push(['box', T.paint, YELLOW, sin(a) * G / 2, 0, cos(a) * G / 2, 0.16, 0.14, G - 0.3, 0, a, 0]); }
    const big = view.crowd(ring, 2);
    // cabins, with people in every second one
    const shell = SHELL.map(([x, y, z, sx, sy, sz], i) => [i === 1 || sy < 0.2 || i === 0 ? 'box' : 'soft', i === 1 ? T.metal : T.paint, i === 0 ? 0x4a5056 : i === 1 ? 0xf4f1e8 : sy === 0.1 ? 0x4a5056 : sy > 1 ? DARK : 0xffffff, x, y + sy / 2, z, sx, sy, sz]);
    shell.push(['soft', T.metal, 0x59636a, 0, 2.2, 0, 1.1, 0.14, 1.5], ['box', T.metal, 0x59636a, -0.34, 3.1, 0, 0.12, 1.86, 0.16], ['box', T.metal, 0x59636a, -0.17, 2.24, 0, 0.42, 0.12, 0.16], ['box', T.metal, 0x59636a, -0.14, 4.02, 0, 0.5, 0.14, 0.3], ['soft', T.metal, 0x33383c, 0, 4.1, 0, 0.16, 0.2, 0.7]); // the arm goes round the wheels of the masts
    for (const z of [-0.87, 0.87]) shell.push(['box', T.metal, 0xb8bec2, -1.02, 0.9, z, 0.03, 0.04, 0.76]); shell.push(['box', T.metal, 0xb8bec2, 1.02, 0.9, 0, 0.03, 0.04, 2.5], ['box', T.paint, 0x2f5f7a, 1.012, 0.42, 0, 0.01, 0.16, 2.5]); for (const z of [-0.6, 0, 0.6]) shell.push(['box', T.metal, 0x59636a, 1.05, 0.55, z, 0.05, 0.5, 0.2]);
    const cabins = view.crowd(shell, CABINS), tone = new THREE.Color(); for (let i = 0; i < CABINS; i++) cabins.setColorAt(i, tone.set([0x7fb0a0, 0xf2f2ee, 0x86a8c8, 0xe0c86a][i % 4]));
    const rider = (x, z, face, coat, legs, hair) => { const f = v => z + face * v; return [['soft', T.fabric, coat, x, 0.72, f(0.02), 0.42, 0.58, 0.26], ['soft', T.fabric, legs, x - 0.1, 0.48, f(0.24), 0.16, 0.16, 0.5], ['soft', T.fabric, legs, x + 0.1, 0.48, f(0.24), 0.16, 0.16, 0.5], ['soft', T.fabric, legs, x - 0.1, 0.24, f(0.44), 0.13, 0.42, 0.13], ['soft', T.fabric, legs, x + 0.1, 0.24, f(0.44), 0.13, 0.42, 0.13], ['soft', T.fabric, DARK, x - 0.1, 0.05, f(0.5), 0.11, 0.1, 0.26], ['soft', T.fabric, DARK, x + 0.1, 0.05, f(0.5), 0.11, 0.1, 0.26],
      ['soft', T.fabric, coat, x - 0.25, 0.75, f(0.08), 0.11, 0.42, 0.14, face * -0.5], ['soft', T.fabric, coat, x + 0.25, 0.75, f(0.08), 0.11, 0.42, 0.14, face * -0.5], ['cyl', T.plain, 0xd9a887, x, 1.05, f(0.02), 0.11, 0.12, 0.11], ['ball', T.plain, 0xd9a887, x, 1.2, f(0.04), 0.2, 0.25, 0.22], ['ball', T.fabric, hair, x, 1.25, f(0), 0.225, 0.2, 0.23]]; };
    const riders = view.crowd([...rider(0.4, -0.98, 1, 0x5f7f9a, 0x33383c, 0x4a3424), ...rider(-0.3, -0.98, 1, 0xd9c7a0, 0x2c3f5c, 0x24201c), ...rider(0.2, 0.98, -1, 0x54705c, 0x5a5a5a, 0xb89458)], CABINS / 2);
    // cars: a pickup and an off-roader, nose to +z, ground at 0
    const base = [['soft', T.paint, 0xffffff, 0, 0.78, 0, 1.86, 0.5, 4.9], ['soft', T.paint, 0xffffff, 0, 1.05, 1.62, 1.74, 0.24, 1.5], ['box', T.plain, 0x1b1c1e, 0, 0.5, 0, 1.5, 0.24, 4.2], ['soft', T.plain, 0x24272a, 0, 0.62, 2.44, 1.9, 0.26, 0.24], ['soft', T.plain, 0x24272a, 0, 0.62, -2.44, 1.9, 0.24, 0.24], ['box', T.plain, 0x16191c, 0, 0.94, 2.46, 0.95, 0.2, 0.03], ['box', T.plain, 0xf3d032, 0, 0.62, 2.57, 0.5, 0.11, 0.02], ['box', T.plain, 0xf3d032, 0, 0.64, -2.57, 0.5, 0.11, 0.02]];
    for (const s of [-1, 1]) { base.push(['soft', T.glow, 0xfff6e0, s * 0.7, 0.94, 2.44, 0.34, 0.17, 0.08], ['soft', T.plain, 0x701818, s * 0.84, 0.95, -2.44, 0.16, 0.3, 0.06], ['soft', T.plain, 0x24272a, s * 1.02, 1.32, 0.82, 0.2, 0.16, 0.1], ['box', T.plain, 0x24272a, s * 0.95, 0.46, 0, 0.14, 0.06, 1.9]); for (const z of [-1.55, 1.55]) base.push(['soft', T.plain, 0x24272a, s * 0.9, 0.82, z, 0.14, 0.34, 1.02]); }
    const pickup = [...base, ['cabin', view.MIRROR, 0x10161b, 0, 0, 0.35, 1.08, 1.3, 0.66], ['soft', T.paint, 0xffffff, 0, 1.88, 0.06, 1.5, 0.07, 0.95], ['soft', T.paint, 0xffffff, 0, 1.1, 0.05, 1.82, 0.24, 1.9], ['box', T.plain, 0x24272a, 0, 1.04, -1.66, 1.6, 0.03, 1.55], ['box', T.paint, 0xffffff, 0, 1.18, -2.42, 1.82, 0.36, 0.06], ['box', T.metal, DARK, 0, 1.56, -0.92, 1.6, 0.06, 0.06], ['cyl', T.bark, 0xe6c08f, 0.35, 1.2, -1.7, 0.3, 1.4, 0.3, PI / 2], ['cyl', T.bark, 0xd9b184, 0, 1.2, -1.7, 0.3, 1.4, 0.3, PI / 2], ['soft', T.plain, 0x54705c, -0.45, 1.22, -1.5, 0.4, 0.34, 0.6]];
    for (const s of [-1, 1]) pickup.push(['box', T.paint, 0xffffff, s * 0.88, 1.18, -1.66, 0.07, 0.36, 1.56], ['box', T.metal, DARK, s * 0.76, 1.33, -0.92, 0.06, 0.5, 0.06]);
    const rover = [...base, ['cabin', view.MIRROR, 0x10161b, 0, 0, -0.15, 1.1, 1.32, 1.14], ['soft', T.paint, 0xffffff, 0, 1.92, -0.75, 1.55, 0.08, 2.1], ['soft', T.paint, 0xffffff, 0, 1.1, -0.75, 1.83, 0.26, 3.35], ['cyl', T.fabric, 0x1b1c1e, 0, 1.2, -2.52, 0.68, 0.2, 0.68, PI / 2], ['box', T.metal, DARK, 0, 2.04, -0.75, 1.3, 0.03, 1.9]]; for (const s of [-1, 1]) rover.push(['box', T.metal, DARK, s * 0.66, 2.08, -0.75, 0.04, 0.1, 1.95], ['box', T.paint, 0xffffff, s * 0.79, 1.5, -1.0, 0.05, 0.75, 0.1, 0, 0, s * 0.12]);
    const tyre = [['cyl', T.fabric, 0x1b1c1e, 0, 0, 0, 0.78, 0.26, 0.78, 0, 0, PI / 2], ['cyl', T.metal, 0x8e979c, 0, 0, 0, 0.46, 0.28, 0.46, 0, 0, PI / 2]]; for (let k = 0; k < 3; k++) tyre.push(['box', T.metal, 0x33383c, 0, 0, 0, 0.285, 0.4, 0.07, k * PI / 3]);
    const kinds = [view.crowd(pickup, 2), view.crowd(rover, 2)], tyres = view.crowd(tyre, 16);
    const cars = Array.from({ length: 4 }, (_, i) => { const way = LANES[i >> 1]; kinds[i % 2].setColorAt(i >> 1, tone.set([0x7a8f6a, 0xf2f2ee, 0x3a6a86, 0xc8b88a][i])); return { way, s: (i % 2) * way.length * 0.52 + 30, v: 7, roll: 0, i }; });
    // deer: they graze, and run from the drone
    const legless = [['soft', T.fabric, 0x9a7048, 0, 0.98, 0, 0.36, 0.44, 1.05], ['soft', T.fabric, 0x8a6240, 0, 1.0, -0.4, 0.34, 0.42, 0.34], ['soft', T.fabric, 0xe8dcc8, 0, 1.05, -0.58, 0.2, 0.24, 0.06]], skull = [['soft', T.fabric, 0x9a7048, 0, 0.22, 0.12, 0.17, 0.6, 0.2, 0.5], ['soft', T.fabric, 0x9a7048, 0, 0.55, 0.36, 0.17, 0.18, 0.34, 0.25], ['soft', T.plain, 0x2a2422, 0, 0.5, 0.53, 0.08, 0.07, 0.05]];
    for (const s of [-1, 1]) skull.push(['soft', T.fabric, 0xa87c52, s * 0.14, 0.66, 0.2, 0.16, 0.08, 0.05, 0, 0, s * 0.5], ['cyl', T.wood, 0xc9b08a, s * 0.11, 0.8, 0.2, 0.025, 0.36, 0.025, -0.3, 0, -s * 0.4], ['cyl', T.wood, 0xc9b08a, s * 0.2, 0.92, 0.22, 0.02, 0.2, 0.02, 0.8, 0, -s * 0.2], ['box', T.plain, 0x14100e, s * 0.085, 0.58, 0.4, 0.02, 0.035, 0.035]);
    const HERDS = [[-52, -930], [-130, -700]], DEER = 8, trunks = view.crowd(legless, DEER), heads = view.crowd(skull, DEER), limbs = view.crowd([['soft', T.fabric, 0x8a6240, 0, -0.2, 0, 0.12, 0.42, 0.15], ['soft', T.fabric, 0x7a5636, 0, -0.58, 0.01, 0.075, 0.42, 0.08], ['soft', T.plain, 0x2a2422, 0, -0.79, 0.02, 0.085, 0.07, 0.1]], DEER * 4);
    const rand = rng(77), deer = Array.from({ length: DEER }, (_, i) => { const [x, z] = HERDS[i >> 2]; return { x: x + rand() * 16 - 8, z: z + rand() * 16 - 8, home: HERDS[i >> 2], yaw: rand() * 6, v: 0, fear: 0, t: rand() * 9, down: 0 }; });
    const flames = view.crowd([['cone', T.glow, 0xffb040, 0, 0.31, 0, 0.36, 0.62, 0.36], ['cone', T.glow, 0xffd870, 0.12, 0.21, 0.06, 0.22, 0.42, 0.22], ['cone', T.glow, 0xffe8a0, -0.1, 0.18, -0.08, 0.2, 0.36, 0.2]], 2); flames.castShadow = false;
    // the lake uses the water of the town's lake
    const water = view.water ?? view.scene.children.find(o => o.isMesh && o.material.roughness === 0.06 && o.material.transparent)?.material ?? new THREE.MeshStandardMaterial({ color: '#1c4a55', roughness: 0.06, metalness: 0.1 });
    const pool = new THREE.Mesh(new THREE.CircleGeometry(39, 48).rotateX(-PI / 2), water); pool.position.set(LAKE[0], WATER, LAKE[1]); pool.receiveShadow = true; view.scene.add(pool);
    writing(view); treesAt(BLAZE.keys().next().value); // while the page loads, not in flight
    const p4 = [], parts = SHELL.map(() => ({ p: [0, 0, 0], h: [0, 0, 0], yaw: 0 })), hulls = cars.map(() => [{ p: [0, 0, 0], h: [0.93, 0.5, 2.5], yaw: 0 }, { p: [0, 0, 0], h: [0.8, 0.42, 1.1], yaw: 0 }]);
    let time = 40, first = true;
    return {
      boxes, targets: () => [],
      step(dt, p) {
        time += dt; boxes.length = 0;
        const off = max(0, abs(p[0] + 330) - 440, p[2] + 380, -1540 - p[2]); // how far the drone is from the forest
        if (off > 900 && !first) return;
        const every = ROUND.length / 4 / CABINS;
        for (let i = 0; i < CABINS; i++) {
          const [x, y, z, yaw] = cabinAt(time + i * every, p4), roll = 0.018 * sin(time * 0.9 + i * 2);
          put(cabins, i, x, y, z, 0, yaw, roll); if (i % 2) put(riders, i >> 1, x, y, z, 0, yaw, roll);
          if (hypot(x - p[0], y + 1 - p[1], z - p[2]) < 6) SHELL.forEach(([u, h, v, sx, sy, sz], k) => { const b = parts[k], c = cos(yaw), n = sin(yaw); b.p[0] = x + u * c + v * n; b.p[1] = y + h + sy / 2; b.p[2] = z + v * c - u * n; b.h[0] = sx / 2; b.h[1] = sy / 2; b.h[2] = sz / 2; b.yaw = yaw; boxes.push(b); });
        }
        stations.forEach((st, i) => { const [x, y, z] = st.p(0, FLOOR + 4.5, 0); put(big, i, x, y, z, 0, time * SPEED / G * (i ? -1 : 1) * -1, 0); });
        if (off > 300 && !first) return;
        for (const c of cars) {
          const n = c.way.length, spot = s => { s = (s % n + n) % n; const i = floor(s), a = c.way[i], b = c.way[(i + 1) % n]; return [mix(a[0], b[0], s - i), mix(a[1], b[1], s - i)]; };
          const [x1, z1] = spot(c.s + 0.78), [x0, z0] = spot(c.s - 0.78), [x2, z2] = spot(c.s + 7), bend = abs(sin(atan2(x2 - x1, z2 - z1) - atan2(x1 - x0, z1 - z0)));
          const x = (x0 + x1) / 2, z = (z0 + z1) / 2, yaw = atan2(x1 - x0, z1 - z0), ahead = (p[0] - x) * sin(yaw) + (p[2] - z) * cos(yaw), low = abs(p[1] - ground(x, z) - 1) < 2 && ahead > 0 && ahead < 14 && hypot(p[0] - x, p[2] - z) ** 2 - ahead * ahead < 4; // it brakes for a drone in its way
          c.v += max(-6 * dt, min(1.5 * dt, (low ? 0 : 8.5 - 9 * min(0.6, bend)) - c.v)); c.s += c.v * dt / 2; c.roll += c.v * dt / 0.39;
          if (hypot(x - p[0], z - p[2]) > 700 && !first) continue;
          const g0 = ground(x0, z0), g1 = ground(x1, z1), dx = cos(yaw), dz = -sin(yaw), pitch = -atan2(g1 - g0, hypot(x1 - x0, z1 - z0)), roll = atan2(ground(x + dx * 0.8, z + dz * 0.8) - ground(x - dx * 0.8, z - dz * 0.8), 1.6), y = (g0 + g1) / 2 + 0.04;
          put(kinds[c.i % 2], c.i >> 1, x, y, z, pitch, yaw, roll);
          [[-0.82, -1.55], [0.82, -1.55], [-0.82, 1.55], [0.82, 1.55]].forEach(([u, v], k) => { at.set(u, 0.39, v).applyEuler(e.set(pitch, yaw, roll)); const [a, b, d] = [at.x, at.y, at.z]; put(tyres, c.i * 4 + k, x + a, y + b, z + d, pitch + c.roll, yaw, 0); });
          if (hypot(x - p[0], z - p[2]) < 14) { const [a, b] = hulls[c.i]; a.p = [x, y + 0.75, z]; b.p = [x + sin(yaw) * (c.i % 2 ? -0.7 : 0.1), y + 1.5, z + cos(yaw) * (c.i % 2 ? -0.7 : 0.1)]; b.h[2] = c.i % 2 ? 1.7 : 1; a.yaw = b.yaw = yaw; boxes.push(a, b); }
        }
        deer.forEach((d, i) => {
          const gap = hypot(d.x - p[0], d.z - p[2]); if (gap > 260 && !first) return;
          if (gap < 24 && abs(p[1] - ground(d.x, d.z)) < 16) d.fear = 3 + i % 4 * 0.5; d.fear = max(0, d.fear - dt); d.t += dt;
          const far = hypot(d.x - d.home[0], d.z - d.home[1]) > 45, flee = atan2(d.x - p[0], d.z - p[2]), goal = d.fear ? (far ? atan2(d.home[0] - d.x, d.home[1] - d.z) : flee + 0.5 * sin(i * 3)) : far ? atan2(d.home[0] - d.x, d.home[1] - d.z) : d.yaw + 0.3 * sin(d.t * 0.21 + i), wish = d.fear ? 8.5 : sin(d.t * 0.17 + i * 1.9) > 0.55 ? 0.7 : 0;
          d.v += max(-5 * dt, min(9 * dt, wish - d.v)); d.yaw += max(-3 * dt, min(3 * dt, atan2(sin(goal - d.yaw), cos(goal - d.yaw)))) * (d.v > 0.1 ? 1 : 0); d.x += sin(d.yaw) * d.v * dt; d.z += cos(d.yaw) * d.v * dt; d.run = (d.run ?? 0) + d.v * dt * (d.v > 3 ? 2.4 : 5);
          d.down += ((d.v < 0.2 && !d.fear && sin(d.t * 0.4 + i * 2) > -0.3 ? 1 : 0) - d.down) * min(1, 3 * dt);
          const fast = d.v > 3, hop = fast ? 0.14 * abs(sin(d.run / 2)) : 0, y = ground(d.x, d.z) + hop, s = sin(d.yaw), c = cos(d.yaw), tip = -atan2(ground(d.x + s * 0.5, d.z + c * 0.5) - ground(d.x - s * 0.5, d.z - c * 0.5), 1) + (fast ? 0.12 * sin(d.run) : 0);
          put(trunks, i, d.x, y, d.z, tip, d.yaw, 0); put(heads, i, d.x + s * 0.44, y + 1.1 - 0.44 * sin(tip), d.z + c * 0.44, tip + d.down * 2.0 + 0.06 * sin(d.t), d.yaw, 0);
          for (let k = 0; k < 4; k++) { const u = k % 2 ? 0.11 : -0.11, v = k < 2 ? 0.38 : -0.4, w = (fast ? 0.8 : 0.4 * min(1, d.v)) * sin(d.run + (fast ? (k < 2 ? 0 : 2.4) + k % 2 * 0.4 : (k === 0 || k === 3 ? 0 : PI))); put(limbs, i * 4 + k, d.x + u * c + v * s, y + 0.83 - v * sin(tip), d.z + v * c - u * s, w, d.yaw, 0); }
        });
        FIRES.forEach(([x, y, z], i) => put(flames, i, x, y + 0.04, z, 0.08 * sin(time * 7 + i), time * 2.2 + i, 0.08 * sin(time * 9), 0.9 + 0.13 * sin(time * 11 + i * 2) + 0.07 * sin(time * 23)));
        first = false;
      },
    };
  } });
  World.FOREST = { SHELL, ROUND, CABINS, cabinAt, rope, ropeAt, MASTS, LONG, UP, V, G, HANG, HUTS, stations, inn, look, camp, TRAILS, DIRT, LANES, WATER, LAKE, RISE, FLOOR, UPON, ROUTES, BLAZE, SIGNS, MAPS, STOPS, BRIDGES, TO, deck }; // for forest.test.js
  if (typeof module !== 'undefined') module.exports = World;
})(typeof module !== 'undefined' ? require('./north.js') : World);
