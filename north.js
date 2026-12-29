// The land around the town: hills in the east and west, and in the north a forest, mountains and a ski slope. Heights live on a lattice of 4 m,
// and the mesh that is drawn uses the same triangles, so the ground is exactly where it looks to be.
(World => {
  const { T, COAST, EDGE, EXTENT, sheet, chunk, rng } = World;
  const X0 = -960, Z0 = -1800, X1 = 960, Z1 = 360, CELL = 4, NX = (X1 - X0) / CELL + 1, NZ = (Z1 - Z0) / CELL + 1;
  const FLAT = { x: 480, z: -360 }; // the town's own flat ground: |x| < 480 and z > -360
  const RACE = { x0: 135, x1: 495, z0: -615, z1: -350 }; // flat, for the race track
  const TOP = { x: -260, z: -1180 }, SLOPE = { x: 400, z: -1310, r: 520, h: 205 }; // the highest summit of the forest side, and the ski mountain
  const { min, max, abs, hypot, floor, round } = Math, clamp = (n, a, b) => min(b, max(a, n)), smooth = (a, b, n) => { const t = clamp((n - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t;

  const hash = (i, j) => { let h = Math.imul(i, 374761393) + Math.imul(j, 668265263); h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296 * 2 - 1; };
  const noise = (x, z) => { const i = floor(x), j = floor(z), f = x - i, g = z - j, u = f * f * f * (f * (f * 6 - 15) + 10), v = g * g * g * (g * (g * 6 - 15) + 10); return mix(mix(hash(i, j), hash(i + 1, j), u), mix(hash(i, j + 1), hash(i + 1, j + 1), u), v); };
  const waves = (x, z, long, octaves) => { let n = 0, a = 1; for (let i = 0; i < octaves; i++) { n += a * noise(x / long + i * 17.3, z / long - i * 9.1); [x, z] = [x * 0.8 - z * 0.6, x * 0.6 + z * 0.8]; long /= 2.1; a *= 0.48; } return n; };
  const ridges = (x, z, long) => { let n = 0, a = 1, w = 1; for (let i = 0; i < 4; i++) { const r = (1 - abs(noise(x / long + i * 5.7, z / long + i * 3.3))) ** 2; n += a * w * r; w = r; a *= 0.45; long /= 2.05; } return n; }; // sharp crests, smooth valleys

  function shape(x, z) {
    const town = abs(x) < FLAT.x ? FLAT.z - z : hypot(max(0, FLAT.z - z), abs(x) - FLAT.x), out = min(town, hypot(max(RACE.x0 - x, 0, x - RACE.x1), max(RACE.z0 - z, 0, z - RACE.z1)));
    if (out <= 0) return 0;
    const south = 1 - smooth(170, 340, z), rise = smooth(0, 150, out), sides = smooth(500, 860, abs(x)), far = smooth(-800, -1180, z), ski = hypot(x - SLOPE.x, z - SLOPE.z) / SLOPE.r;
    const wild = max(far, sides * 0.45) * (1 - 0.9 * smooth(1.15, 0.75, ski));
    let h = rise * max(0.5, 13 + 15 * waves(x, z, 230, 2) + 4 * waves(x + 90, z, 70, 2)) + 0.5 * smooth(0, 40, out) * waves(x, z, 23, 2);
    h += rise * wild * (20 + 108 * ridges(x, z, 330));
    h += 105 * max(0, 1 - hypot(x - TOP.x, z - TOP.z) / 330) ** 1.4 + SLOPE.h * max(0, 1 - ski) ** 1.18;
    h += rise * (smooth(780, 950, abs(x)) * 45 + smooth(-1530, -1760, z) * 70);
    return max(0, h * south);
  }
  const high = new Float32Array(NX * NZ);
  for (let k = 0, i = 0; k < NZ; k++) for (let j = 0; j < NX; j++, i++) high[i] = shape(X0 + j * CELL, Z0 + k * CELL);

  const inside = (x, z) => z < Z1 && z > Z0 && x > X0 && x < X1 && !(abs(x) < FLAT.x && z > FLAT.z);
  // Every square is cut from its (0, 0) corner to its (1, 1) corner, here and in the mesh
  const height = (x, z) => {
    const u = clamp((x - X0) / CELL, 0, NX - 1.001), v = clamp((z - Z0) / CELL, 0, NZ - 1.001), j = floor(u), k = floor(v), f = u - j, g = v - k, i = k * NX + j;
    const a = high[i], d = high[i + NX + 1];
    return f > g ? a + (high[i + 1] - a) * f + (d - high[i + 1]) * g : a + (high[i + NX] - a) * g + (d - high[i + NX]) * f;
  };
  const before = World.floor;
  World.floor = (x, z) => inside(x, z) ? height(x, z) : before(x, z);
  World.slope = (x, z) => { // which way the ground pushes
    if (!inside(x, z)) return [0, 1, 0];
    const a = height(x + 1, z) - height(x - 1, z), b = height(x, z + 1) - height(x, z - 1), l = hypot(a, 2, b);
    return [-a / l, 2 / l, -b / l];
  };

  // ---- For the areas on this land: level a place, or lay a road. Call these while the files load, before anything asks for the height there ----
  const around = (x, z, r, change) => {
    for (let k = max(0, Math.ceil((z - r - Z0) / CELL)); k <= min(NZ - 1, (z + r - Z0) / CELL); k++) for (let j = max(0, Math.ceil((x - r - X0) / CELL)); j <= min(NX - 1, (x + r - X0) / CELL); j++) change(k * NX + j, X0 + j * CELL, Z0 + k * CELL);
  };
  // A level place of half sizes w, l (turned by yaw like a box). Returns its height
  function pad(x, z, w, l, { y = height(x, z), yaw = 0, soft = 16 } = {}) {
    const c = Math.cos(yaw), s = Math.sin(yaw), room = CELL * 1.42;
    around(x, z, hypot(w, l) + room + soft, (i, a, b) => {
      const dx = a - x, dz = b - z, off = hypot(max(0, abs(dx * c - dz * s) - w - room), max(0, abs(dx * s + dz * c) - l - room));
      high[i] = mix(y, high[i], smooth(0, soft, off));
    });
    clear([[x - (w > l ? (w - l) * c : 0) - (l > w ? (l - w) * s : 0), z + (w > l ? (w - l) * s : 0) - (l > w ? (l - w) * c : 0)], [x + (w > l ? (w - l) * c : 0) + (l > w ? (l - w) * s : 0), z - (w > l ? (w - l) * s : 0) + (l > w ? (l - w) * c : 0)]], min(w, l) * 2.4);
    settle();
    return y;
  }
  // Whatever changes the ground later moves the points of the earlier roads along with it
  const roads = [], settle = () => { for (const way of roads) for (const p of way) p[1] = World.floor(p[0], p[2]); };
  const paths = [], cells = new Map(), cellOf = (x, z) => floor(x / 16) * 4096 + floor(z / 16);
  // A road along points [x, z], smooth and level from side to side. kind: 'dirt', 'trail', 'asphalt' (painted on the ground) or 'piste' (only the ground).
  // Returns points [x, y, z] about 2 m apart
  function road(points, { w = 4, kind = 'dirt', soft = 7, even = 24, steep = 0.3 } = {}) {
    const at = (i, k) => points[clamp(i, 0, points.length - 1)][k], way = [];
    for (let i = 0; i < points.length - 1; i++) {
      const n = max(1, round(hypot(at(i + 1, 0) - at(i, 0), at(i + 1, 1) - at(i, 1)) / 2));
      for (let q = 0; q < n; q++) { const t = q / n; way.push([0, 1].map(k => 0.5 * (2 * at(i, k) + (at(i + 1, k) - at(i - 1, k)) * t + (2 * at(i - 1, k) - 5 * at(i, k) + 4 * at(i + 1, k) - at(i + 2, k)) * t * t + (3 * at(i, k) - at(i - 1, k) - 3 * at(i + 1, k) + at(i + 2, k)) * t * t * t))); }
    }
    way.push([...points[points.length - 1]]);
    let up = way.map(([x, z]) => World.floor(x, z));
    const n = way.length, half = round(even / 4), first = up[0], last = up[n - 1];
    for (let turn = 0; turn < 3; turn++) { // the ends stay where they are, so roads meet
      const sum = [0]; for (const h of up) sum.push(sum[sum.length - 1] + h);
      up = up.map((_, i) => { const r = min(half, i, n - 1 - i); return (sum[i + r + 1] - sum[i - r]) / (2 * r + 1); });
    }
    way.forEach(([x, z], i) => { if (!inside(x, z)) up[i] = World.floor(x, z); }); // the town stays flat
    up[0] = first;
    for (let i = 1; i < n; i++) up[i] = clamp(up[i], up[i - 1] - steep * 2, up[i - 1] + steep * 2);
    up[n - 1] = last;
    for (let i = n - 2; i > 0; i--) up[i] = clamp(up[i], up[i + 1] - steep * 2, up[i + 1] + steep * 2);
    const nearest = new Map(), reach = w / 2 + CELL * 1.42;
    way.forEach(([x, z], s) => around(x, z, reach + soft, (i, a, b) => { const d = hypot(a - x, b - z); if (d < (nearest.get(i)?.[0] ?? 1e9)) nearest.set(i, [d, up[s]]); }));
    for (const [i, [d, h]] of nearest) if (inside(X0 + i % NX * CELL, Z0 + floor(i / NX) * CELL)) high[i] = mix(h, high[i], smooth(reach, reach + soft, d));
    for (const [x, z] of way) { const key = cellOf(x, z); if (!cells.has(key)) cells.set(key, []); cells.get(key).push([x, z, w / 2, kind === 'dirt' || kind === 'trail']); }
    paths.push({ way, w, kind });
    const laid = way.map(([x, z]) => [x, 0, z]);
    roads.push(laid); settle();
    return laid;
  }
  // No trees along this line (under a cable, a view), the ground stays as it is
  function clear(points, w) {
    points.forEach(([x, z], i) => {
      const [a, b] = points[max(0, i - 1)], n = max(1, Math.ceil(hypot(x - a, z - b) / 4));
      for (let q = 1; q <= n; q++) { // wide lines take several rows, so that onPath needs to look only at its neighbours
        const px = mix(a, x, q / n), pz = mix(b, z, q / n), l = hypot(x - a, z - b) || 1, rows = Math.ceil(w / 14);
        for (let k = 0; k < rows; k++) for (let m = 0; m < (l === 1 ? rows : 1); m++) {
          const o = w * ((k + 0.5) / rows - 0.5), e = l === 1 ? w * ((m + 0.5) / rows - 0.5) : 0, u = px - (z - b) / l * o + (l === 1 ? o : 0), v = pz + (x - a) / l * o + e, key = cellOf(u, v);
          if (!cells.has(key)) cells.set(key, []);
          cells.get(key).push([u, v, min(w, 14) / 2 + 1]);
        }
      }
    });
  }
  // Is there a road or trail within this distance? For trees and everything else that must keep off
  const onPath = (x, z, margin = 1) => {
    for (let i = -1; i < 2; i++) for (let k = -1; k < 2; k++) for (const [a, b, r] of cells.get(cellOf(x + i * 16, z + k * 16)) ?? []) if (hypot(a - x, b - z) < r + margin) return true;
    return false;
  };
  // A strip that lies on the ground along points [x, ...] (a road surface, a line): goes into data.meshes
  function ribbon(data, way, w, layer, colour, lift = 0.05, shift = 0) {
    const across = max(1, Math.ceil(w / 2)), position = [], index = [];
    way.forEach((p, i) => {
      const a = way[max(0, i - 1)], b = way[min(way.length - 1, i + 1)], z = p.length - 1, l = hypot(b[0] - a[0], b[z] - a[z]) || 1, nx = -(b[z] - a[z]) / l, nz = (b[0] - a[0]) / l;
      for (let q = 0; q <= across; q++) { const o = shift + w * (q / across - 0.5), x = p[0] + nx * o, y = p[z] + nz * o; position.push(x, World.floor(x, y) + lift, y); }
      if (i) for (let q = 0; q < across; q++) { const c = i * (across + 1) + q, d = c - across - 1; index.push(d, d + 1, c, c, d + 1, c + 1); }
    });
    (data.meshes ??= []).push({ position: new Float32Array(position), index: new Uint32Array(index), layer, colour, flat: true });
  }

  const snow = (x, z, h = height(x, z)) => max(smooth(60, 190, x + 45 * noise(x / 40, z / 40)) * smooth(-655, -760, z), smooth(118, 150, h + 9 * noise(x / 30, z / 30))); // 0..1
  // What flies up from the ground when the air of the rotors or a wheel gets there: 0 nothing, 1 water, 2 dust, 3 snow (the kinds of puff in effects.js)
  const level = (x, z) => hypot(World.floor(x + 1, z) - World.floor(x - 1, z), World.floor(x, z + 1) - World.floor(x, z - 1)) < 0.28; // no water stands on a slope
  World.soil = (x, z) => {
    if (snow(x, z) > 0.5) return 3;
    if (World.sandy?.(x, z)) return 2;
    for (let i = -1; i < 2; i++) for (let k = -1; k < 2; k++) for (const [a, b, r, loose] of cells.get(cellOf(x + i * 16, z + k * 16)) ?? []) if (hypot(a - x, b - z) < r) return World.puddle(x, z) && level(x, z) ? 1 : loose ? 2 : 0;
    return World.onRoad(x, z, -2.2) && World.puddle(x, z) ? 1 : 0;
  };
  const woods = (x, z) => inside(x, z) ? smooth(4, 60, min(FLAT.z - z, 1e9) > 0 || abs(x) > FLAT.x ? hypot(max(0, FLAT.z - z), max(0, abs(x) - FLAT.x)) : 0) * smooth(-0.42, -0.12, waves(x + 400, z, 150, 2)) * (1 - smooth(200, 320, z)) * (hypot(max(RACE.x0 - x, 0, x - RACE.x1), max(RACE.z0 - z, 0, z - RACE.z1)) > 6 ? 1 : 0) : 0; // 0..1, open meadows between the trees

  // ---- The roads that join the areas ----
  const trunk = road([[50, -EXTENT], [50, -340], [50, -385], [46, -450], [40, -540], [52, -620], [95, -690], [170, -738], [250, -770], [300, -790]], { w: 7, kind: 'asphalt', soft: 14, even: 60, steep: 0.12 });
  const toRace = road([[50, -385], [100, -387], [150, -385]], { w: 7, kind: 'asphalt' });
  const toWoods = road([[50, -385], [0, -398], [-60, -420], [-130, -470], [-190, -540]], { w: 4.5, kind: 'dirt', soft: 9, even: 40, steep: 0.14 });
  for (const way of [trunk, toRace]) for (let i = 0; i < way.length - 1; i += 25) {
    const part = way.slice(i, i + 26), [x, y, z] = part[floor(part.length / 2)];
    chunk(x, y, z, 32, 260, () => {
      const s = sheet(), r = rng(x * 7 + z);
      ribbon(s, part, 7, T.asphalt, 0xffffff, 0.06);
      for (const side of [-1, 1]) ribbon(s, part, 0.14, T.paint, 0xe8e6de, 0.075, side * 3.2);
      for (let k = 0; k < part.length - 2; k += 4) ribbon(s, part.slice(k, k + 2 + (k + 2 < part.length)), 0.13, T.paint, 0xe8e6de, 0.075);
      for (let k = 2; k < part.length; k += 9) for (const side of [-1, 1]) { // posts with reflectors
        const [a, , b] = part[k], [c, , d] = part[k - 1], l = hypot(a - c, b - d) || 1, px = a - (b - d) / l * side * 4.3, pz = b + (a - c) / l * side * 4.3;
        if (z > -EXTENT - 14 || onPath(px, pz, 0.4)) continue;
        s.block(T.paint, 0xf0efe8, px, World.floor(px, pz) - 0.1, pz, 0.11, 1.05, 0.06, Math.atan2(a - c, b - d)); s.add('box', T.fabric, 0x24262a, px, World.floor(px, pz) + 0.72, pz, 0.115, 0.14, 0.065, 0, Math.atan2(a - c, b - d));
      }
      return s;
    });
  }

  // ---- The trees, once every area has its roads and places (graphics.js calls this) ----
  const trees = []; // [x, z, scale, kind, random]
  function plant() {
    if (trees.length) return trees;
    const plots = new Map(), step = 6.4;
    for (let k = 0, z = Z0 + 6; z < 330; z += step, k++) for (let j = 0, x = X0 + 6; x < X1 - 6; x += step, j++) {
      const r = hash(j * 3 + 1, k * 3) / 2 + 0.5, r2 = hash(j * 3, k * 3 + 1) / 2 + 0.5, r3 = hash(j * 3 + 2, k * 3 + 2) / 2 + 0.5, a = x + (r - 0.5) * step * 0.9, b = z + (r2 - 0.5) * step * 0.9;
      if (!inside(a, b) || b > -368 && abs(a) < 488 || a > RACE.x0 && a < RACE.x1 && b > RACE.z0 && b < RACE.z1) continue; // the race plot has its own trees
      const h = height(a, b), white = snow(a, b, h), green = woods(a, b), up = World.slope(a, b)[1];
      const wish = up < 0.78 ? 0 : max(green * (1 - smooth(105, 160, h)) * 0.92 + 0.03 * (1 - white), white * smooth(-0.1, 0.35, waves(a, b - 500, 110, 2)) * 0.42 * (1 - smooth(130, 185, h)));
      if (r3 > wish || onPath(a, b, 2.2)) continue;
      const t = [a, b, 0.75 + r * r2 * 1.5, h + 60 * r3 / wish > 80 || white > 0.4 || noise(a / 60, b / 60) > 0.25 ? 'pine' : 'oak', r2], key = floor(a / 48) * 4096 + floor(b / 48);
      trees.push(t);
      if (!plots.has(key)) plots.set(key, []);
      plots.get(key).push(t);
    }
    for (const list of plots.values()) {
      const x = (floor(list[0][0] / 48) + 0.5) * 48, z = (floor(list[0][1] / 48) + 0.5) * 48;
      chunk(x, height(x, z), z, 36, 115, () => Object.assign(sheet(), { trees: list })).wild = true;
    }
    return trees;
  }

  World.NORTH = { X0, Z0, X1, Z1, CELL, NX, NZ, high, FLAT, RACE, TOP, SLOPE, trunk, toRace, toWoods, paths, inside, height, noise, waves, pad, road, clear, plant, trees, ribbon, onPath, snow, woods };
  if (typeof module !== 'undefined') module.exports = World;
})(typeof module !== 'undefined' ? require('./world.js') : World);
