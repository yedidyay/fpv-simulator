// The waters of the forest: a stream from a tarn under the summit, over five falls to the forest's lake, on through a wooded gully to a small lake
// at the edge of the town, and as a canal along a street into the town's lake. Two brooks join it.
(World => {
  const { T, sheet, chunk, rng } = World, N = World.NORTH, { sin, cos, min, max, abs, hypot, floor, ceil, round, sqrt, PI, atan2 } = Math;
  const mix = (a, b, t) => a + (b - a) * t, clamp = (n, a, b) => min(b, max(a, n)), smooth = (a, b, n) => { const t = clamp((n - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const FLAT = N.FLAT.z; // south of this the ground is the town's: flat, at 0

  // ---- The courses: reaches of [x, z, height of the water, width]. Where a reach starts lower than the one before it ends, the water falls ----
  const MAIN = [
    [[-158, -1123, 152.8, 4], [-164, -1116, 152.8, 10], [-169, -1109, 152.7, 7], [-171, -1101, 152.5, 5]],
    [[-171, -1101, 130, 13], [-171, -1092, 130, 17], [-172, -1083, 129.9, 10], [-174, -1075, 129.1, 5], [-176, -1066, 125.6, 4.5], [-177, -1057, 124.9, 4.5], [-179, -1045, 123, 4.5]],
    [[-179, -1045, 111, 9], [-180, -1038, 111, 12], [-181, -1030, 110.8, 7], [-180, -1022, 108, 4.5], [-176, -1012, 101.5, 4.5], [-172, -1002, 94.3, 4.5], [-172, -994, 91, 5]],
    [[-172, -994, 75, 11], [-172, -985, 75, 14], [-173, -975, 74.8, 8], [-176, -962, 71.5, 4.5], [-180, -950, 65.5, 4.5], [-182, -943, 62.3, 5]],
    [[-182, -943, 53.3, 8], [-182, -936, 53.3, 11], [-181, -928, 52.8, 6], [-178, -918, 46.2, 4.5], [-172, -910, 40, 5], [-171, -904, 38, 5.5]],
    [[-171, -904, 31, 9], [-170, -898, 31, 12], [-168, -889, 29.4, 6], [-164, -879, 23, 4.5], [-164, -870, 18, 4.5], [-165, -857, 17.3, 4], [-166, -845, 16.5, 4.5], [-180, -834, 13, 5], [-192, -824, 11, 5], [-203, -814, 10, 5.5], [-211, -805, 9.7, 6], [-212, -794, 9.66, 9]],
  ], EAST = [
    [[-108, -972, 56.4, 1.6], [-116, -964, 53.6, 1.8], [-126, -955, 50.6, 2], [-132, -950, 49.9, 2.4]],
    [[-132, -950, 45.6, 4], [-137, -944, 45.6, 5], [-144, -935, 44.9, 2.4], [-152, -925, 43, 2.4], [-162, -916, 40.9, 2.8], [-171, -909, 39.7, 3]],
  ], LOWER = [
    [[-196, -757, 9.63, 10], [-184, -756, 9.6, 5.5], [-170, -754, 9.5, 4], [-156, -750, 9.4, 4], [-144, -738, 9.2, 5], [-138, -722, 9.1, 4], [-142, -704, 9, 5], [-134, -688, 8.9, 4], [-128, -668, 8.8, 5], [-133, -648, 8.6, 4], [-129, -630, 8.4, 4.5], [-129, -612, 8.2, 4], [-122, -600, 8.1, 4], [-113, -596, 8, 4], [-98, -592, 7.8, 4], [-86, -586, 7.6, 4.5], [-74, -576, 7.4, 4.5], [-68, -566, 7.2, 5]],
    [[-68, -566, 4.7, 8], [-66, -558, 4.7, 11], [-66, -546, 4.6, 5], [-68, -530, 4.4, 4], [-66, -514, 4.1, 4.5], [-56, -500, 3.8, 4], [-42, -492, 3.5, 5], [-30, -480, 3.3, 4], [-26, -464, 3.1, 4.5], [-30, -448, 2.8, 4], [-34, -440, 2.6, 4.5]],
    [[-34, -440, 1.3, 6], [-36, -434, 1.3, 7], [-39, -424, 1.1, 4], [-42, -413, 0.9, 4], [-47, -401, 0.7, 5], [-56, -393, 0.55, 9], [-67, -388, 0.5, 17], [-82, -384, 0.48, 24], [-100, -382, 0.48, 28], [-118, -383, 0.48, 25], [-133, -380, 0.48, 18], [-145, -374, 0.48, 9], [-152, -368, 0.47, 5], [-154.2, -362, 0.46, 4.4]],
    [[-154.2, -362, 0.08, 4.2], [-154.2, -350, 0.08, 4], [-154.2, -316, 0.077, 4], [-156.8, -290, 0.075, 4], [-156.8, -200, 0.07, 4], [-156.8, -140, 0.065, 4], [-156.5, -126, 0.063, 4], [-151, -119, 0.06, 4], [-139, -117.5, 0.058, 4], [-128, -114, 0.055, 4.4], [-117, -104, 0.05, 4.6], [-110, -92, 0.045, 5], [-104, -81, 0.04, 7], [-100, -74, 0.035, 9], [-94, -66, 0.03, 13]],
  ], BROOK = [
    [[-40, -640, 19.4, 1.5], [-48, -630, 16.2, 1.7], [-54, -620, 13.8, 1.8], [-57, -614, 13.2, 2.2]],
    [[-57, -614, 10.2, 4], [-60, -607, 10.2, 4.5], [-64, -598, 9.6, 2.2], [-69, -588, 8.4, 2.4], [-73, -578, 7.45, 3]],
  ];
  // Samples 1 m apart: { x, z, y, w, u, v (which way it flows), foam, speed, age (seconds of travel), reach }
  function flow(reaches, seed) {
    let long = 0, age = 0, foam = 0; const all = [];
    reaches.forEach((points, reach) => {
      const at = (i, k) => points[clamp(i, 0, points.length - 1)][k], list = [];
      for (let i = 0; i < points.length - 1; i++) {
        const l = hypot(at(i + 1, 0) - at(i, 0), at(i + 1, 1) - at(i, 1)), n = max(1, round(l)), drop = (at(i, 2) - at(i + 1, 2)) / l, steps = drop > 0.2 ? max(1, round(l / 3.3)) : 0;
        for (let q = 0; q < n + (i === points.length - 2); q++) {
          const t = q / n, [x, z] = [0, 1].map(k => 0.5 * (2 * at(i, k) + (at(i + 1, k) - at(i - 1, k)) * t + (2 * at(i - 1, k) - 5 * at(i, k) + 4 * at(i + 1, k) - at(i + 2, k)) * t * t + (3 * at(i, k) - at(i - 1, k) - 3 * at(i + 1, k) + at(i + 2, k)) * t * t * t));
          const down = steps ? (floor(t * steps) + smooth(0.45, 1, t * steps % 1)) / steps : t; // steep water goes down in stairs, from stone to stone
          list.push({ x, z, y: mix(at(i, 2), at(i + 1, 2), min(1, down)), w: mix(at(i, 3), at(i + 1, 3), smooth(0, 1, t)), steep: max(0, drop), reach });
        }
      }
      const fall = all.length ? all[all.length - 1].y - list[0].y : 0;
      if (fall) foam = min(1, 0.6 + fall / 10);
      list.forEach((p, i) => {
        const a = list[max(0, i - 1)], b = list[min(list.length - 1, i + 1)], l = hypot(b.x - a.x, b.z - a.z), here = (a.y - b.y) / l;
        p.w *= 1 + 0.13 * N.noise(long / 6, seed) * smooth(0, 4, i) * smooth(0, 4, list.length - 1 - i); p.u = (b.x - a.x) / l; p.v = (b.z - a.z) / l;
        foam = max(foam * (p.w > 7 ? 0.84 : 0.9), min(1, here * 1.5 + p.steep * 0.75)); p.foam = foam; p.speed = max(0.5, clamp(4 / p.w, 0.12, 1) * (0.8 + 3.2 * sqrt(p.steep) + here));
        p.age = age += 1 / p.speed; p.long = long++; all.push(p);
      });
    });
    return all;
  }
  const COURSES = [MAIN, EAST, LOWER, BROOK].map((c, i) => flow(c, i * 9.7 + 3.3));
  // The falls: the lip, which way it goes, how far down, and how deep the hollow behind it is
  const FALLS = COURSES.flatMap((list, course) => list.flatMap((p, i) => {
    const q = list[i + 1]; if (!q || q.reach === p.reach) return [];
    const drop = p.y - q.y, deep = drop > 20 ? 5.6 : min(1.3, drop * 0.35);
    return [{ x: p.x, z: p.z, u: p.u, v: p.v, w: p.w, top: p.y, foot: q.y, drop, deep, room: drop > 20 ? 9 : 0, wide: p.w / 2 + min(17, 1.5 + drop * 0.8), course, i, seed: course * 31 + i }];
  }));

  const spot = (f, c, s) => [f.x + s * f.u - c * f.v, f.z + s * f.v + c * f.u]; // c across the fall, s along the water

  // ---- What the others ask ----
  const cells = new Map(), key = (x, z) => floor(x / 16) * 4096 + floor(z / 16);
  for (const list of COURSES) for (const p of list) { const k = key(p.x, p.z); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(p); }
  const some = (x, z, reach, test) => {
    for (let i = floor((x - reach) / 16); i <= (x + reach) / 16; i++) for (let k = floor((z - reach) / 16); k <= (z + reach) / 16; k++) { const list = cells.get(i * 4096 + k); if (list) for (const p of list) if (test(p)) return true; }
    return false;
  };
  const near = (x, z, margin = 0) => some(x, z, margin + 15, p => hypot(p.x - x, p.z - z) < p.w / 2 + margin);
  const surface = (x, z) => { let y = Infinity; some(x, z, 15, p => { if (p.y < y && !p.dry && hypot(p.x - x, p.z - z) < p.w / 2) y = p.y; }); return y; }; // the lower one at a fall, so flying through it is harmless
  const wet = (x, y, z) => { under(); const top = y < 154 ? surface(x, z) : Infinity; return top < Infinity && y < top + 0.05; };

  // ---- The bed. Every road and pad of the other areas shapes the ground again, so it is cut again after each of them ----
  const bed = new Map(); // node of the lattice -> [highest, lowest, under water, metres from the water]
  for (const [c, list] of COURSES.entries()) list.forEach((p, i) => {
    if (i % 2 || p.z > FLAT + 8) return;
    const half = p.w / 2, far = half + (i % 6 ? 9 : 34), falls = FALLS.filter(f => f.course === c && (list[f.i].reach === p.reach || list[f.i].reach === p.reach - 1) && hypot(f.x - p.x, f.z - p.z) < 50);
    for (let k = ceil((p.z - far - N.Z0) / 4); k <= (p.z + far - N.Z0) / 4; k++) for (let j = ceil((p.x - far - N.X0) / 4); j <= (p.x + far - N.X0) / 4; j++) {
      const x = N.X0 + j * 4, z = N.Z0 + k * 4, d = hypot(x - p.x, z - p.z);
      if (d > far || z >= FLAT || falls.some(f => { const s = (x - f.x) * f.u + (z - f.z) * f.v, below = s > -f.deep - 5.7; return below === (list[f.i].reach === p.reach); })) continue;
      const gap = d - half, id = k * N.NX + j, was = bed.get(id); // the water next to a node decides, not the one lower down
      if (gap < 2.4) { if (was?.[2]) was[0] = min(was[0], p.y - 1.5); else bed.set(id, [p.y - 1.5, -Infinity, true, gap]); }
      else if (!was || !was[2] && gap < was[3]) bed.set(id, [p.y + 0.35 + max(0, gap - 3.4) * 1.2, hypot(x + 213, z + 770) < 39 ? -Infinity : p.y + 0.3 - max(0, gap - 6.5) * 0.6, false, gap]); // no rim inside the forest's lake
    }
  });
  for (const f of FALLS) if (f.z < FLAT - 4) for (let c = -max(f.room + 6, f.w / 2 + 3); c <= max(f.room + 6, f.w / 2 + 3); c += 2) for (let s = -f.deep - 5; s <= 1; s += 2) { // and nothing may stand in the hollow
    const [x, z] = spot(f, c, s), id = round((z - N.Z0) / 4) * N.NX + round((x - N.X0) / 4), a = N.X0 + round((x - N.X0) / 4) * 4 - f.x, b = N.Z0 + round((z - N.Z0) / 4) * 4 - f.z; if (a * f.u + b * f.v > -f.deep - 5.7) bed.set(id, [f.foot - 1.5, -Infinity, true]);
  }
  const spare = (way, w) => { for (const [x, , z] of way) for (let k = ceil((z - w - N.Z0) / 4); k <= (z + w - N.Z0) / 4; k++) for (let j = ceil((x - w - N.X0) / 4); j <= (x + w - N.X0) / 4; j++) if (hypot(N.X0 + j * 4 - x, N.Z0 + k * 4 - z) < w) bed.delete(k * N.NX + j); };
  const cut = () => { for (const [i, [cap, low, under]] of bed) N.high[i] = min(under ? cap : max(N.high[i], low), cap); };
  const { road, pad } = N;
  N.road = (points, o = {}) => { const way = road(points, o); if ((o.kind ?? 'dirt') === 'dirt' || o.kind === 'asphalt') spare(way, (o.w ?? 4) / 2 + 5.7); cut(); return way; }; // cars get a dam with a culvert, trails a gap for a bridge
  N.pad = (...a) => { const y = pad(...a); cut(); return y; };
  for (const way of [N.trunk, N.toRace, N.toWoods]) spare(way, 8);
  cut();
  for (const list of COURSES) for (let i = 0; i < list.length - 1; i += 6) {
    const part = list.slice(i, i + 7), w = max(...part.map(p => p.w)), way = part.map(p => [p.x, p.y, p.z]);
    N.clear([[part[0].x, part[0].z], [part[part.length - 1].x, part[part.length - 1].z]], w + 1); N.paths.push({ way, w: w + 1, kind: 'piste' });
  }

  World.RIVER = { near, wet, surface, courses: COURSES.map(list => list.map(p => [p.x, p.y, p.z, p.w])), COURSES, FALLS };

  // ---- The bed that is seen: finer than the lattice, which lies deeper here ----
  // Colours multiply the photo of rock; the first three make it look like the ground beside it, which graphics.js colours by the same masks
  const GRASS = [0.68, 0.86, 0.55], FOREST = [0.6, 0.585, 0.53], STONE = [0.8, 0.87, 0.95], MOSS = [0.45, 0.6, 0.33], GRAVEL = [0.76, 0.79, 0.82], DARK = [0.46, 0.47, 0.42], blend = (a, b, t) => a.map((v, k) => v + (b[k] - v) * t);
  const ground = (x, z) => blend(blend(GRASS, FOREST, 0.85 * smooth(0.25, 0.75, N.woods(x, z))), STONE, smooth(0.15, 0.28, 1 - World.slope(x, z)[1]));
  // A boulder: a ball cut by random planes. Goes into a mesh, x y z is the middle of its foot
  function boulder(m, x, y, z, w, h, l, turn, colour, moss = 0) {
    const r = rng(x * 31 + z * 17), rows = w > 0.8 ? 8 : 5, columns = w > 0.8 ? 12 : 7, first = m.position.length / 3, cs = cos(turn), sn = sin(turn);
    const cuts = Array.from({ length: 11 }, () => { const u = r() * 2 - 1, a = r() * 2 * PI, q = sqrt(1 - u * u); return [q * cos(a), u, q * sin(a), 0.33 + 0.14 * r()]; });
    for (let j = 0; j <= rows; j++) for (let k = 0; k < columns; k++) {
      const t = PI * j / rows, a = 2 * PI * k / columns, d = [sin(t) * cos(a), cos(t), sin(t) * sin(a)]; let out = 0.56;
      for (const [cx, cy, cz, far] of cuts) { const dot = d[0] * cx + d[1] * cy + d[2] * cz; if (dot > 0.1) out = min(out, far / dot); }
      const px = d[0] * out * w * 1.15, pz = d[2] * out * l * 1.15, shade = (0.88 + 0.24 * r()) * (0.82 + 0.18 * d[1]);
      m.position.push(x + px * cs + pz * sn, y + h * (0.5 + d[1] * out * 1.1), z - px * sn + pz * cs); m.tint.push(...blend(colour, MOSS, moss * smooth(0.45, 0.95, d[1])).map(v => min(1, v * shade)));
      if (j) { const a = first + j * columns + k, e = first + j * columns + (k + 1) % columns, b = a - columns, f = e - columns; if (j > 1) m.index.push(b, f, a); if (j < rows) m.index.push(f, e, a); }
    }
  }
  const surfaceOf = (m, layer = T.rock) => ({ position: new Float32Array(m.position), index: new Uint32Array(m.index), tint: m.tint && new Float32Array(m.tint), layer, colour: 0x83974a });
  // How high the ground lies above the water, c metres from the middle
  function bank(p, c) {
    const d = abs(c) - p.w / 2 - 0.3 * N.noise(p.x / 1.9 + (c > 0 ? 40 : 0), p.z / 1.9), n = N.noise((p.x - c * p.v) / 1.3, (p.z + c * p.u) / 1.3), deep = min(1.1, 0.26 + 0.07 * p.w);
    if (d < 0) return -deep * (1 - (1 - min(1, -d / min(3, p.w * 0.4))) ** 2) * (1 + 0.3 * n);
    return (d < 0.6 ? d * 0.4 : mix(0.24, 0.42, min(1, (d - 0.6) / 1.6))) + 0.16 * n * min(1, d);
  }
  const LAKES = p => p.reach === 2 && p.w > 9 && p.z < -370 && p.z > -400; // the new lake
  // 0 just before a fall, where the rock of the fall goes on from the water's edge, 1 where the bed has its whole width
  const open = (p, i, course) => { for (const f of FALLS) if (f.course === course && i <= f.i) return smooth(f.deep + 7, f.deep + 17, hypot(p.x - f.x, p.z - f.z)); return 1; };
  const covered = (course, i) => under().some(([c, a, b]) => c === course && i > a && i < b); // under a road
  const drowned = (x, z) => { const { LAKE: l, WATER: level } = World.FOREST ?? {}; return l && hypot(x - l[0], z - l[1]) < 39 && World.floor(x, z) < level - 0.1; }; // out in the forest's lake
  function trough(list, from, to, course) {
    const position = [], tint = [], kind = [], index = [[], [], []]; let columns = 0; // kind: 0 rock, 1 snow, 2 grass
    for (let i = from; i <= to; i++) {
      const p = list[i], h = p.w / 2, across = [-h - 6.5, -h - 4, -h - 2.4, -h - 1.3, -h - 0.7, -h - 0.2, -h + 0.35, -h * 0.55, 0, h * 0.55, h - 0.35, h + 0.2, h + 0.7, h + 1.3, h + 2.4, h + 4, h + 6.5];
      columns = across.length; const free = open(p, i, course), lip = h + 1.3 + 5.2 * free;
      across.forEach((far, k) => {
        const c = clamp(far, -lip, lip), x = p.x - c * p.v, z = p.z + c * p.u, floor = max(World.floor(x, z), p.y - 1.2), edge = k === 0 || k === columns - 1, y = edge ? mix(floor, min(floor, World.floor(x, z)), free) - 0.35 : max(p.y + bank(p, c), abs(c) > h + 1 ? floor + 0.06 : -Infinity), d = abs(c) - h, n = 0.5 + 0.5 * N.noise(x / 1.7, z / 1.7);
        position.push(x, drowned(x, z) ? min(y, World.FOREST.WATER - 0.15) : y, z);
        const col = d < 0 ? blend(GRAVEL, DARK, smooth(0, 0.6, p.y - y)) : blend(blend(GRAVEL, STONE, n * smooth(0, 1, d)), blend(MOSS, ground(x, z), smooth(0.8, 4.2, d + n)), smooth(0.3, 1.6, d + n) * mix(0.45, 1, max(N.woods(x, z), smooth(2, 5, d))));
        tint.push(...col.map(v => min(1, v * mix(0.88 + 0.24 * n, 1, smooth(2, 5, d))))); kind.push(d > 0.4 && N.snow(x, z, y) + 0.3 * (n - 0.5) > 0.5 ? 1 : d > 1 + 1.2 * n && N.woods(x, z) < 0.4 && World.slope(x, z)[1] > 0.88 ? 2 : 0);
      });
      if (i > from && !covered(course, i) && !covered(course, i - 1)) for (let k = 0; k < columns - 1; k++) { const a = (i - from) * columns + k, b = a - columns; for (const t of [[b, b + 1, a], [a, b + 1, a + 1]]) index[t.every(v => kind[v] === kind[t[0]]) ? kind[t[0]] : 0].push(...t); }
    }
    return [surfaceOf({ position, index: index[0], tint }), ...[[1, T.snow, 0xdce2ea], [2, T.grass, 0x66763f]].filter(([k]) => index[k].length).map(([k, layer, colour]) => ({ ...surfaceOf({ position, index: index[k] }, layer), colour }))];
  }

  // Stones in the water and on its banks; the foam in the water knows them
  const STONES = COURSES.map((list, course) => {
    const r = rng(course * 97 + 5), out = [];
    list.forEach((p, i) => {
      const wild = p.steep > 0.05 || FALLS.some(f => f.course === course && i > f.i && i < f.i + 14), h = p.w / 2;
      if (p.z > -372 && course === 2) return;
      if (r() < (wild ? 0.55 : 0.1) && p.w < 9) { const d = (wild ? 0.5 : 0.35) + 0.8 * r() ** 2; out.push({ i, c: (r() - 0.5) * 1.7 * h, d, h: d * (0.5 + 0.4 * r()), sunk: 0.42, turn: r() * 6 }); }
      for (const side of [-1, 1]) for (let n = 0; n < (wild ? 3 : LAKES(p) ? 1 : 2); n++) if (r() < 0.7) { const d = 0.22 + (wild ? 1.5 : 0.8) * r() ** 3; out.push({ i, c: side * (h + 0.1 + (wild ? 2.8 : 1.9) * r() * mix(0.3, 1, open(p, i, course))), d, h: d * (0.55 + 0.35 * r()), sunk: 0.25, turn: r() * 6 }); }
    });
    return out;
  });
  let trails; const onTrail = (x, z, margin) => (trails ??= N.paths.filter(p => p.kind === 'trail').flatMap(p => p.way).filter(([a, b]) => near(a, b, 8))).some(([a, b]) => hypot(a - x, b - z) < margin);
  const at = (p, c) => [p.x - c * p.v, p.z + c * p.u];

  function banks(s, list, course, from, to) {
    const r = rng(from * 7 + course), stones = { position: [], index: [], tint: [] }, blades = { position: [], index: [] }, blade = (x, y, z, h, lean, w, a) => { const n = blades.position.length / 3, dx = cos(a) * w, dz = sin(a) * w, lx = -sin(a) * lean, lz = cos(a) * lean; blades.position.push(x - dx, y, z - dz, x + dx, y, z + dz, x + lx * 0.4 - dx * 0.7, y + h * 0.6, z + lz * 0.4 - dz * 0.7, x + lx * 0.4 + dx * 0.7, y + h * 0.6, z + lz * 0.4 + dz * 0.7, x + lx, y + h, z + lz); blades.index.push(n, n + 1, n + 2, n + 1, n + 3, n + 2, n + 2, n + 3, n + 4); };
    for (const o of STONES[course]) if (o.i >= from && o.i < to) {
      const p = list[o.i], [x, z] = at(p, o.c); if (onTrail(x, z, 2) || covered(course, o.i) || drowned(x, z)) continue;
      const y = p.y + max(bank(p, o.c), -0.35), wet = abs(o.c) < p.w / 2;
      boulder(stones, x, y - o.h * o.sunk, z, o.d, o.h, o.d * 0.8, o.turn, wet ? [0.6, 0.62, 0.62] : [STONE, GRAVEL, [0.7, 0.74, 0.78]][o.i % 3], !wet && p.z > -900 ? 0.8 : 0.15);
      if (o.d > 0.6) s.solid(x, y - o.h * o.sunk, z, o.d * 0.8, o.h * 0.9, o.d * 0.62, o.turn);
    }
    for (let i = from; i < to; i++) {
      const p = list[i], h = p.w / 2; if (covered(course, i) || drowned(p.x, p.z)) continue;
      for (const side of [-1, 1]) {
        if (i % 2 === 0) { const [x, z] = at(p, side * (h + 1.7)); s.solid(x, p.y - 1.4, z, 2.6, 1.65, 2.1, atan2(p.u, p.v)); } // the lattice lies deeper than the bank that is seen
        const slow = p.steep < 0.03 && p.foam < 0.3 && p.y < 60;
        if (slow && N.noise(p.x / 7 + side * 9, p.z / 7) > (LAKES(p) ? -0.15 : 0.12)) for (let n = 0; n < (LAKES(p) ? 9 : 6); n++) { const c = side * (h - 0.5 + 0.9 * r()), [x, z] = at(p, c), a = r() * 6.3; if (!onTrail(x, z, 1.8)) { blade(x, p.y + max(-0.5, bank(p, c)), z, 0.9 + 1.1 * r(), 0.15 + 0.35 * r(), 0.022, a); if (r() < 0.12) { const y = 1.2 + 0.5 * r(); s.add('cyl', T.grass, 0x7f9a4a, x, p.y - 0.1, z, 0.018, y, 0.018); s.add('cyl', T.bark, 0x5a3a22, x, p.y - 0.1 + y, z, 0.05, 0.2, 0.05); } } }
        for (let n = 0; n < 5; n++) { const c = side * (h + 0.7 + 3 * r() * open(p, i, course)), [x, z] = at(p, c); if (onTrail(x, z, 1.6)) continue; const y = max(p.y + bank(p, c), World.floor(x, z)) - 0.02, tall = 0.18 + 0.3 * r(); for (let q = 0; q < 5; q++) blade(x + 0.2 * (r() - 0.5), y, z + 0.2 * (r() - 0.5), tall, 0.12, 0.014, r() * 6.3); }
      }
      if (p.steep < 0.04 && p.w < 6 && p.y < 9.3 && p.z < -420 && i % 61 === 30) { // a tree that fell over the stream
        const [x, z] = at(p, 0), a = atan2(-p.v, p.u) + 0.5 * (r() - 0.5), l = p.w + 4.5, d = 0.42, tilt = 0.07; if (onTrail(x, z, 7)) continue;
        s.add('cyl', T.bark, 0x7d6248, x, p.y + 0.62 - l / 2, z, d, l, d, PI / 2 - tilt, a); for (const v of [-0.33, 0, 0.33]) s.solid(x + sin(a) * v * l, p.y + 0.4 + tilt * v * l, z + cos(a) * v * l, d * 0.8, d, l / 3, a);
        for (const v of [-0.3, 0.12, 0.34]) s.add('cyl', T.bark, 0x6d5540, x + sin(a) * v * l, p.y + 0.6, z + cos(a) * v * l, 0.07, 0.8, 0.07, 0.5, a + v * 9);
      }
    }
    (s.meshes ??= []).push(surfaceOf(stones), surfaceOf(blades, T.grass));
    return s;
  }

  // ---- The rock of a fall: a slab that the water runs over, a hollow behind it, a ledge to stand on, and sides that go back into the slope ----
  function cliff(f) {
    const s = sheet(), position = [], index = [], tint = [], back = -f.deep - 12, { deep, wide, drop, foot, top, seed } = f, half = f.w / 2, ledge = foot + min(1.1, drop * 0.22);
    const n = ceil(wide * 2 / 0.75), faces = ceil((drop - 1) / 0.6), hollow = c => f.room ? 1 - smooth(f.room, f.room + 5, abs(c)) : 1 - smooth(half - 0.6, half + 1.2, abs(c));
    const edge = c => -((abs(c) / wide) ** 3) * (deep + 7) + 0.7 * N.noise(c / 3.3, seed) * smooth(0, half, abs(c));
    const crest = c => { const natural = World.floor(...spot(f, c, back)); return mix(mix(top - 0.3 + 0.12 * N.noise(c / 0.9, seed), top + 0.5 + 0.35 * N.noise(c / 1.7, seed + 9), smooth(half - 0.3, half + 0.8, abs(c))), min(natural, top + 1), smooth(half + 2.5, wide - 1, abs(c))); };
    const rows = 7 + faces + 1 + 4;
    for (let j = 0; j <= n; j++) {
      const c = -wide + 2 * wide * j / n, e = edge(c), high = crest(c), hol = hollow(c), natural = World.floor(...spot(f, c, back)), front = World.floor(...spot(f, c, edge(clamp(c, 3.5 - wide, wide - 3.5))));
      const put = (a, y, side) => {
        const rough = side * (0.75 * N.noise(c / 2.9 + seed, y / 3.7) + 0.4 * N.noise(c / 1.1, y / 1.2 + seed) + (0.25 + 0.3 * N.noise(c / 4, y / 6 + seed)) * (((y / 2.9 + 1.6 * N.noise(c / 5, seed + 3)) % 1 + 1) % 1)), [x, z] = spot(f, c + side * 0.35 * N.noise(y / 1.6, c / 2 + seed), a + rough * (hol > 0.5 && drop < 5 ? 0.35 : 1));
        position.push(x, mix(y, min(y, (side ? front : World.floor(x, z)) - 0.5), smooth(wide - 3.5, wide - 0.5, abs(c))), z); // the ends sink into the slope
        const damp = 1 - smooth(half - 1, half + 3, abs(c)), g = N.noise(x / 2.1, z / 2.1 + y / 3), band = 0.86 + 0.14 * sin(y * 2.1 + 3 * N.noise(c / 5, y / 4));
        tint.push(...blend(blend(blend(STONE, MOSS, clamp((side ? -0.08 : 0.55) + 0.7 * g + 0.3 * damp, 0, 0.85)), DARK, 0.45 * damp * side + 0.15 * hol * side), ground(x, z), smooth(wide - 4.5, wide - 1.5, abs(c))).map(v => min(1, v * band * (1.06 + 0.25 * g))));
      };
      for (let k = 0; k < 7; k++) { const t = k / 6; put(mix(back, e - 0.25, t), k ? mix(mix(natural, high, smooth(0, 0.35, t)), high, t) + (abs(c) > half + 1 ? 0.25 * N.noise(c / 1.9, t * 5 + seed) * t : 0) : natural - 0.5, 0); }
      for (let k = 0; k <= faces; k++) { const y = mix(high - 0.25, ledge, k / faces), under = high - y; put(e + 0.1 * under * (1 - hol) - hol * deep * smooth(min(1.3, drop * 0.2), min(5, drop * 0.6), under), y, min(1, k / 2)); }
      put(mix(e + 0.1 * drop, -deep * 0.25, hol), ledge - 0.12, 0.4); put(mix(e + 0.1 * drop + 0.3, -deep * 0.2, hol), foot + 0.2, 0.5); put(mix(e + 0.1 * drop + 0.6, 0, hol), foot - 0.6, 0.3); put(1.5, foot - 1.6, 0);
      if (j) for (let k = 0; k < rows - 1; k++) { const a = j * rows + k, b = a - rows; index.push(b, a, b + 1, a, a + 1, b + 1); }
    }
    const yaw = atan2(f.u, f.v), box = (c, a, b, y0, y1, w) => { const [x, z] = spot(f, c, (a + b) / 2); if (y1 - y0 > 0.1) s.solid(x, y0, z, w, y1 - y0, b - a, yaw); };
    for (let c = -wide + 1; c < wide; c += 2) {
      const high = crest(c), e = edge(c);
      if (hollow(c) < 0.5) box(c, back + 2, e, foot - 1, high, 2);
      else { box(c, back + 2, e, high - min(2, drop * 0.3), high, 2); box(c, back + 2, -deep, foot - 1, high - 0.5, 2); box(c, -deep, -deep * 0.25, foot - 1, ledge, 2); if (f.room) box(c, -deep, -deep * 0.55, high - 3.6, high - 1.5, 2); }
    }
    // blocks that broke off, at the sides of the pool
    const r = rng(seed + 3); for (let k = 0; k < 8 + drop; k++) { const side = k % 2 ? 1 : -1, d = 0.6 + min(2.6, drop * 0.13 + 0.4) * r(), c = side * (half + 1 + (wide - half - 4) * r()), [x, z] = spot(f, c, edge(c) + 0.1 * drop + 0.6 + 4 * r()); if (onTrail(x, z, 2.5) || World.slope(x, z)[1] < 0.75 || surface(x, z) < Infinity && r() < 0.6) continue; const y = max(World.floor(x, z), foot - 0.3), turn = r() * 6; boulder({ position, index, tint }, x, y - d * 0.22, z, d * 1.15, d * 0.85, d, turn, STONE, 0.6); s.solid(x, y - d * 0.2, z, d * 0.8, d * 0.65, d * 0.7, turn); }
    s.meshes = [surfaceOf({ position, index, tint })];
    return s;
  }

  // ---- Where a road crosses: a stone wall with a dark opening on each side ----
  function portal(s, x, y, z, yaw, w, top) { // y: the water, yaw: which way one looks out of the opening
    const cap = 0.18, put = (tex, colour, u, h, v, sx, sy, sz, hard = true) => { const a = x + u * cos(yaw) + v * sin(yaw), b = z + v * cos(yaw) - u * sin(yaw); s.add('box', tex, colour, a, h, b, sx, sy, sz, 0, yaw); if (hard) s.solid(a, h, b, sx, sy, sz, yaw); };
    const open = min(y + 1.1, top - 0.3), wing = max(1.2, min(4, (top - y) * 1.5));
    for (const side of [-1, 1]) { put(T.stone, 0xa8a294, side * (w / 2 + wing / 2), y - 1.4, 0, wing, top - y + 1.4, 0.5); put(T.stone, 0xc4beb0, side * (w / 2 + 0.12), y - 0.5, 0.06, 0.24, open - y + 0.5, 0.5, false); }
    put(T.stone, 0xa8a294, 0, open, 0, w, top - open, 0.5); put(T.stone, 0xc4beb0, 0, open - 0.02, 0.05, w + 0.48, min(0.26, top - open), 0.5, false);
    put(T.stone, 0xc4beb0, 0, top, 0, w + wing * 2 + 0.2, cap, 0.66); put(T.plain, 0x0a0c0b, 0, y - 1, -0.18, w, open - y + 1, 0.1, false);
  }
  let crossings; // [course, sample before the road, sample behind it]: known when all files have shaped the ground
  // where the water runs under a road, with the width of its headwalls; in town (dry) the ground over it is flat
  const under = () => crossings ??= COURSES.flatMap((list, course) => {
    const out = []; let start = -1;
    list.forEach((p, i) => {
      const covered = p.z > FLAT ? p.dry = [-3.5, 0, 3.5].some(c => World.onRoad(...at(p, c), 0.5)) : World.floor(p.x, p.z) > p.y - 0.35 && N.paths.some(o => o.kind !== 'trail' && o.kind !== 'piste' && o.way.some(([x, z]) => hypot(x - p.x, z - p.z) < 16));
      if (covered && start < 0) start = i;
      if (!covered && start >= 0) { out.push([course, start - 1, i]); start = -1; }
    });
    return out;
  });

  function canal(s, list, from, to) { // on the town's flat ground: walls along the street, a row of stones in the park
    const r = rng(from + 9), roads = under().filter(([c]) => c === 2);
    for (let i = from; i < to; i += 2) {
      const p = list[i], q = list[min(i + 2, list.length - 1, ...roads.map(([, a]) => a > i ? a : END))], street = p.x < -150; if (p.z < FLAT || roads.some(([, a, b]) => i >= a && i < b)) continue;
      for (const side of [-1, 1]) {
        const [x, z] = at(p, side * (p.w / 2 + 0.18)), [a, b] = at(q, side * (q.w / 2 + 0.18)), l = hypot(a - x, b - z), yaw = atan2(a - x, b - z);
        if (street) { s.block(T.stone, 0xb0a998, (x + a) / 2, -0.1, (z + b) / 2, 0.36, 0.44, l + 0.06, yaw); s.add('box', T.stone, 0xd0c9b8, (x + a) / 2, 0.33, (z + b) / 2, 0.46, 0.09, l - 0.02, 0, yaw); }
        else if (i < list.length - 13) for (let k = 0; k < 4; k++) { const d = 0.55 + 0.5 * r(), t = (k + r() * 0.6) / 4, u = side * (r() * 0.5 - 0.05); s.add('soft', T.rock, [0x9a968a, 0x8d8b80, 0xa39c8c][k % 3], mix(x, a, t) - u * p.v, -0.12, mix(z, b, t) + u * p.u, d, 0.3 + 0.25 * r(), d * 0.8, 0, r() * 6); }
        if (!street && i < list.length - 13 && r() < 0.5) for (let k = 0; k < 7; k++) { const u = side * (0.5 + 0.5 * r()); s.add('cyl', T.grass, 0x7f9a4a, x - u * p.v + r(), 0, z + u * p.u + r(), 0.025, 0.7 + 0.7 * r(), 0.025, 0.1, r() * 6); }
      }
    }
    return s;
  }
  COURSES.forEach((list, course) => {
    const middle = (a, b) => { const p = list[a], q = list[b]; return [(p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2, hypot(p.x - q.x, p.y - q.y, p.z - q.z) / 2 + 12]; };
    const dam = (s, from, to) => { for (const [c, a, b] of under()) if (c === course) for (const [i, turn] of [[a, PI], [b, 0]]) if (i >= from && i < to) { const p = list[i]; portal(s, p.x, p.y, p.z, atan2(p.u, p.v) + turn, p.w + 0.3, p.z > FLAT ? 0.62 : p.y + 1.5); } return s; };
    let from = 0;
    for (const [i, p] of list.entries()) if (i === list.length - 1 || list[i + 1].reach !== p.reach || i - from >= 90 && list.length - i > 20 || p.z < FLAT + 1.5 && list[i + 1].z >= FLAT + 1.5) { // pieces of the bed, cut at the falls
      const a = from, b = i; from = list[i + 1]?.reach === p.reach ? i : i + 1; if (b - a < 2) continue;
      if (p.z > FLAT + 3) { for (let k = a; k < b; k += 60) { const to = min(b, k + 60); chunk(...middle(k, to), 260, () => dam(canal(sheet(), list, k, to), k, to + (to === b))); } continue; }
      chunk(...middle(a, b), 700, () => dam(Object.assign(sheet(), { meshes: trough(list, a, b, course) }), a, b + 1));
      for (let k = a; k < b; k += 34) { const to = min(b, k + 34); chunk(...middle(k, to), 130, () => banks(sheet(), list, course, k, to)); }
    }
  });
  for (const f of FALLS) if (f.drop > 1) chunk(...[f.x, (f.top + f.foot) / 2, f.z], f.wide + 8, 700, () => cliff(f));
  else chunk(f.x, f.top, f.z, 6, 200, () => { const s = sheet(), yaw = atan2(f.u, f.v), [x, z] = spot(f, 0, -0.3); s.block(T.stone, 0xa8a294, x, f.foot - 0.3, z, f.w + 0.4, f.drop + 0.24, 0.5, yaw); for (const side of [-1, 1]) { const [a, b] = spot(f, side * (f.w / 2 + 0.9), -0.3); s.block(T.stone, 0xb0a998, a, -0.3, b, 1.6, f.top + 0.75, 0.8, yaw); } return s; }); // the weir of the new lake

  // ---- The water ----
  // One surface for streams and falls. flow: metres across, seconds of travel, foam, 1 where it falls. deep: depth (or 0 at the edge of a fall), 1 where it hardly flows
  function build(parts) {
    const position = [], normal = [], flow = [], deep = [], index = [];
    const strip = (rows, columns, put) => { const first = position.length / 3; for (let i = 0; i < rows; i++) for (let k = 0; k < columns; k++) { put(i, k / (columns - 1) * 2 - 1); if (i && k) { const a = first + i * columns + k, b = a - columns; index.push(b - 1, b, a - 1, b, a, a - 1); } } };
    for (const [course, from, to] of parts) {
      const list = COURSES[course], falls = FALLS.filter(f => f.course === course && f.i >= from && f.i < to), gaps = under().filter(([c, a]) => c === course && list[a].z > FLAT);
      let start = from; const pieces = []; for (let i = from; i <= to; i++) if (i === to || list[i + 1].reach !== list[i].reach) { pieces.push([start, i]); start = i + 1; }
      for (const [, a, b] of gaps) for (const o of pieces) if (a > o[0] && b < o[1]) { pieces.push([b, o[1]]); o[1] = a; }
      for (const [a, b] of pieces) {
        const town = list[a].z > FLAT, fall = FALLS.find(f => f.course === course && f.i === a - 1), rows = b - a + 1 + (fall ? 1 : 0), stones = STONES[course].filter(o => o.i >= a && o.i <= b + 3);
        strip(rows, 11, (i, t) => {
          const n = a + max(0, i - (rows - (b - a + 1))), p = list[n], c = t * (p.w / 2 + (town ? 0.15 : 0.9)), [x, z] = fall && !i ? spot(fall, c, -max(0.6, fall.deep * 0.25)) : at(p, c); let foam = p.foam * (fall && i < 12 ? mix(1.1 - 0.9 * smooth(p.w * 0.12, p.w * 0.4, abs(c)), 0.75 + 0.5 * abs(t), i / 12) : 0.75 + 0.5 * abs(t)); // white where the fall lands, not along the whole wall
          for (const o of stones) { const along = a + i - o.i; if (along >= -1 && along < 4 && abs(o.c - c) < o.d * 0.9) foam += (along < 1 ? 0.5 : 0.35) * clamp((p.speed - 0.5) / 1.2, 0, 1) * (1 - abs(o.c - c) / o.d / 0.9); }
          const ends = smooth(0, 12, min(n - from, to - n)); // runs out over the lake or the stream it flows into, without a line
          position.push(x, p.y, z); normal.push(0, 1, 0); flow.push(c, p.age, min(1, foam) * ends, 0); deep.push(mix(-0.1, town ? 0.8 : -bank(p, c), ends), smooth(5.5, 10, p.w));
        });
      }
      for (const f of falls) for (const layer of [0, 1]) {
        const time = sqrt(2 * f.drop / 9.81), rows = ceil(f.drop / 0.9) + 5, p = list[f.i], rush = 1.1 + 0.022 * f.drop;
        strip(rows, 17, (i, t) => {
          const s = time * i / (rows - 1), wide = f.w / 2 * (layer ? 0.8 : 1) * (1 + 0.012 * f.drop * s), c = t * wide, [x, z] = spot(f, c, rush * s + layer * 0.3 * s + 0.35 * N.noise(c / 0.8 + layer * 9, s * 1.3) * min(1, s * 2));
          position.push(x, i === rows - 1 ? f.foot - 0.1 : f.top - 4.905 * s * s + 0.02, z); normal.push(f.u * 0.5, 0.85, f.v * 0.5); flow.push(c + layer * 7.7, p.age + s, clamp(0.25 + s * 1.5, 0, 1), 1); deep.push(1 - abs(t), layer);
        });
      }
    }
    return { position, normal, flow, deep, index };
  }
  const LAKE = [COURSES[2].findIndex(LAKES), COURSES[2].findLastIndex(LAKES)], END = COURSES[2].length - 1;
  const ZONES = [[[0, 0, COURSES[0].length - 1], [1, 0, COURSES[1].length - 1]], [[2, 0, LAKE[0] + 12], [3, 0, COURSES[3].length - 1]], [[2, LAKE[1] - 12, END]]];
  World.RIVER.meshes = () => ZONES.map(build); // for the test

  const ducks = [[-98, 0.48, -384], [-118, 0.48, -380], [-80, 0.48, -386], [-66, 4.7, -556], [-170, 30.1, -897]];
  World.areas.push({ name: 'river', ducks, crates: [], cameras: [], people: [], walk: [], walkers: 0, live(view) {
    const { THREE } = view, time = { value: 0 }, zones = [];
    // A small picture of noise that repeats: r soft, g finer
    const SIZE = 128, data = new Uint8Array(SIZE * SIZE * 4);
    for (const [k, first] of [[0, 4], [1, 8], [2, 16]]) {
      const v = new Float32Array(SIZE * SIZE); let lo = 9, hi = -9;
      for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) { let n = 0, a = 1; for (let f = first; f <= 64; f *= 2, a *= 0.55) { const X = x / SIZE * f, Y = y / SIZE * f, i = floor(X), j = floor(Y), u = X - i, w = Y - j, s = u * u * (3 - 2 * u), t = w * w * (3 - 2 * w), g = (p, q) => { let h = Math.imul(p % f + 1 + k * 57, 374761393) + Math.imul(q % f + 1 + f * 131, 668265263); h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; }; n += a * mix(mix(g(i, j), g(i + 1, j), s), mix(g(i, j + 1), g(i + 1, j + 1), s), t); } v[y * SIZE + x] = n; lo = min(lo, n); hi = max(hi, n); }
      v.forEach((n, i) => { data[i * 4 + k] = 255 * smooth(0.12, 0.88, (n - lo) / (hi - lo)); });
    }
    const grain = new THREE.DataTexture(data, SIZE, SIZE); Object.assign(grain, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 8, needsUpdate: true });
    const stream = new THREE.MeshStandardMaterial({ roughness: 0.07, metalness: 0, envMapIntensity: 0.85, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }); // no more: it would shine through the roads
    stream.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, { time, grain: { value: grain } });
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 flow; attribute vec2 deep; varying vec4 vFlow; varying vec2 vDeep; varying vec2 vFlat;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFlow = flow; vDeep = deep; vFlat = position.xz;');
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
        varying vec4 vFlow; varying vec2 vDeep; varying vec2 vFlat; uniform float time; uniform sampler2D grain;
        float foam, shore;
        float rise(vec2 at, vec2 flat_) { // the small waves: carried along where it flows, wandering where it stands
          float run = texture2D(grain, vec2(at.x * .23, at.y * .3)).r * .6 + texture2D(grain, vec2(at.x * .61 + .3, at.y * .7)).g * .4;
          float still = texture2D(grain, flat_ * .11 + time * vec2(.012, .017)).r * .5 + texture2D(grain, flat_.yx * .19 - time * vec2(.021, .011)).g * .35;
          return mix(run, still, vDeep.y); }`)
        .replace('#include <map_fragment>', `
          vec2 at = vec2(vFlow.x, vFlow.y - time);
          if (vFlow.w < .5) {
            float n = mix(texture2D(grain, vec2(at.x * .37, at.y * .55)).g * .55 + texture2D(grain, vec2(at.x * .9 + .4, at.y * 1.1)).b * .45, texture2D(grain, vFlat * .21 + time * vec2(.02, .05)).g * .5 + texture2D(grain, vFlat.yx * .47 - time * vec2(.04, .03)).b * .5, vDeep.y);
            foam = vFlow.z * smoothstep(.95 - vFlow.z * .85, 1.2 - vFlow.z * .75, n);
            shore = smoothstep(-.03, .09, vDeep.x + (n - .5) * .05);
            float d = smoothstep(.05, .85, vDeep.x);
            diffuseColor.rgb = mix(mix(vec3(.15, .16, .10), vec3(.028, .095, .085), d), vec3(.82, .88, .9), foam);
            diffuseColor.a = mix(mix(.3, .86, d), .96, foam);
          } else {
            float far = vDeep.y, n = texture2D(grain, vec2(at.x * .8, at.y * .5 + far * .37)).b * .5 + texture2D(grain, vec2(at.x * .33 + .2, at.y * .85)).g * .5;
            float gap = vFlow.z * (.62 + .2 * far);
            foam = smoothstep(gap - .3, gap + .25, n);
            shore = smoothstep(.0, .35, vDeep.x * 1.6 - (1. - texture2D(grain, vec2(at.x * .5, at.y * .7)).g) * .55 * vFlow.z + .12);
            diffuseColor.rgb = mix(vec3(.2, .3, .3), vec3(.86, .92, .95), clamp(foam * .6 + vFlow.z * .5, 0., 1.));
            diffuseColor.a = mix(.45, mix(.12, .93, foam), vFlow.z) * (1. - .25 * far);
          }`)
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * vFlow.w * .3; // light shines through falling water')
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .75, clamp(foam + vFlow.w * .5, 0., 1.));')
        .replace('#include <normal_fragment_maps>', `
          vec3 up = normalize(vNormal);
          float away = length(vViewPosition);
          if (vFlow.w < .5) {
            vec2 a = vec2(vFlow.x, vFlow.y - time), ax = dFdx(a), ay = dFdy(a), fx = dFdx(vFlat), fy = dFdy(vFlat);
            float h = rise(a, vFlat), power = mix(.10 + .16 * vFlow.z, .12, vDeep.y) / (1. + away * .03);
            vec2 slope = vec2(rise(a + ax, vFlat + fx) - h, rise(a + ay, vFlat + fy) - h) * power;
            vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), r1 = cross(py, up), r2 = cross(up, px);
            float det = dot(px, r1);
            normal = normalize(abs(det) * up - sign(det) * (slope.x * r1 + slope.y * r2));
            diffuseColor.a = mix(diffuseColor.a, 1., pow(1. - abs(dot(normalize(vViewPosition), up)), 3.)) ;
          } else normal = up;
          diffuseColor.a *= shore;`);
    };
    const still = view.scene.children.find(o => o.isMesh && o.material.roughness === 0.06 && o.material.transparent)?.material ?? stream; // the water of the town's lake
    const geometry = (parts, put = build(parts)) => { const g = new THREE.BufferGeometry(); for (const [name, size] of [['position', 3], ['normal', 3], ['flow', 4], ['deep', 2]]) g.setAttribute(name, new THREE.Float32BufferAttribute(put[name], size)); g.setIndex(put.index); g.computeBoundingSphere(); return g; };
    const show = (mesh, far) => { mesh.matrixAutoUpdate = false; view.scene.add(mesh); zones.push([mesh, mesh.geometry.boundingSphere, far]); return mesh; };
    ZONES.forEach((parts, k) => { show(new THREE.Mesh(geometry(parts), stream), k === 2 ? 500 : 900).receiveShadow = true; });
    show(new THREE.Mesh(geometry([[2, LAKE[0], LAKE[1]]]), still), 1200).receiveShadow = true;
    // Mist and drops at the feet of the falls: points that the shader moves
    const mist = new THREE.PointsMaterial({ color: '#dfe8ec', transparent: true, depthWrite: false });
    mist.onBeforeCompile = shader => {
      shader.uniforms.time = time;
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform float time; attribute vec4 born; attribute vec4 way; varying float vLife;')
        .replace('#include <begin_vertex>', `float life = fract(time / born.z + born.x), drop = step(born.y, .5), s = life * born.z;
          vec3 transformed = position + way.xyz * s - vec3(0., drop * 4.9 * s * s, 0.);
          vLife = way.w * smoothstep(0., .2, life) * (1. - smoothstep(.45, 1., life));`)
        .replace('gl_PointSize = size;', 'gl_PointSize = born.y * (1. + (1. - drop) * life) * projectionMatrix[1][1];');
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vLife;')
        .replace('#include <map_particle_fragment>', 'float r = length(gl_PointCoord - .5) * 2.; diffuseColor.a = vLife * pow(max(0., 1. - r), 1.4);');
    };
    ZONES.slice(0, 2).forEach((parts, zone) => {
      const position = [], born = [], way = [], r = rng(zone + 77);
      for (const f of FALLS) if (f.drop > 1 && parts.some(([c, a, b]) => c === f.course && f.i >= a && f.i < b)) {
        const reach = (1.1 + 0.022 * f.drop) * sqrt(2 * f.drop / 9.81), power = sqrt(f.drop);
        for (let k = 0, n = 14 + f.drop * 9; k < n; k++) { const fine = k % 4 > 0, a = r() * 2 * PI, out = (fine ? 0.5 + 0.35 * power * r() : 0.25 * power * (0.3 + r())), [x, z] = spot(f, (r() * 2 - 1) * f.w * 0.55, reach + (r() - 0.4) * 1.2); position.push(x, f.foot + 0.1, z); born.push(r(), fine ? 0.05 + 0.07 * r() : 0.7 + 0.42 * power * (0.6 + r()), fine ? 0.35 + 0.16 * power * r() : 2 + 2 * r(), 0); way.push(cos(a) * out + f.u * 0.3 * power, fine ? 1 + 0.75 * power * r() : 0.12 * power + 0.3 * r(), sin(a) * out + f.v * 0.3 * power, fine ? 0.75 : 0.13); }
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3)); g.setAttribute('born', new THREE.Float32BufferAttribute(born, 4)); g.setAttribute('way', new THREE.Float32BufferAttribute(way, 4)); g.computeBoundingSphere(); g.boundingSphere.radius += 10;
      show(new THREE.Points(g, mist), 260).renderOrder = 1;
    });
    // shortcut: far zones are only hidden, their buffers stay on the card (about 1 MB); free them if the water grows ten times
    let lakes = () => { for (const o of view.scene.children) if (o.material === still && still !== stream) o.renderOrder = -1; }; // still water first, the streams run out over it; at the first step all areas are there
    return { step(dt, p) { lakes?.(); lakes = null; time.value = (time.value + dt) % 3600; for (const [mesh, { center: c, radius }, far] of zones) mesh.visible = hypot(p[0] - c.x, p[1] - c.y, p[2] - c.z) < radius + far; } };
  } });
  if (typeof module !== 'undefined') module.exports = World;
})(typeof module !== 'undefined' ? require('./north.js') : World);
