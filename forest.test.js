// The forest: cable car, trails, huts, tower. Runs twice: without the river (RIVER=0) and with it
const assert = require('node:assert'), fs = require('node:fs'), S = require('./sim.js'), W = require('./world.js');
require('./harbour.js'); require('./beach.js'); require('./north.js');
const river = process.env.RIVER !== '0' && fs.existsSync(__dirname + '/river.js'); if (river) require('./river.js');
const old = W.chunks.length; require('./forest.js');
const mine = W.chunks.slice(old), F = W.FOREST, N = W.NORTH, area = W.areas.find(a => a.name === 'forest'), { abs, max, min, floor, ceil, hypot, cos, sin, atan2, PI } = Math, wrong = [], ground = W.floor;
const say = p => p.map(v => typeof v === 'number' ? +v.toFixed(2) : v).join(', '), flat = (a, b) => hypot(a[0] - b[0], a[2] - b[2]);
N.plant(); const took = f => { const t = process.hrtime.bigint(); f(); return Number(process.hrtime.bigint() - t) / 1e6; };
mine.forEach(c => W.load(c)); const slowest = max(...mine.map(c => { let best = 99; for (let i = 0; i < 12 && best > 6; i++) best = min(best, took(c.make)); return best; })); // the computer may be busy with other things
assert(slowest < 20, `a chunk takes ${slowest} ms`); // in the page, warm and alone: below 6 ms
for (const c of mine) {
  for (const row of [...c.data.bricks, ...c.data.glass]) assert(W.LAYERS[row[1]] && row.slice(2).every(Number.isFinite), `bad piece ${row}`);
  for (const b of c.data.boxes) assert([...b.p, ...b.h, b.yaw ?? 0].every(Number.isFinite), 'bad solid');
  for (const m of c.data.meshes ?? []) assert(m.position.every(Number.isFinite) && m.index.every(i => i < m.position.length / 3), 'bad surface');
  assert(c.x < 80 && c.z < -370, `outside of the region: ${say([c.x, c.y, c.z])}`);
}
const touches = (p, r) => { const d = { p, v: [0, 0, 0] }; return W.grid.at(p).find(b => { S.collide(d, b, r); return d.p !== p; }); };
const free = (name, p, balls) => { for (const [u, r] of balls) { const at = [p[0], p[1] + u, p[2]], hit = touches(at, r); if (hit) return wrong.push(`${name} at ${say(p)}: stuck in ${say([...hit.p, ...hit.h])}`); } };
const wet = (x, z, m) => river && W.RIVER.near(x, z, m);

// The cable car: a cabin with its arm clears the ground, the trees, the masts and the stations on its whole round
const trees = new Map(), cell = (x, z) => floor(x / 8) + ',' + floor(z / 8); for (const t of N.plant()) if (abs(t[0] + 230) < 80 && t[1] < -540 && t[1] > -1220) { const k = cell(t[0], t[1]); if (!trees.has(k)) trees.set(k, []); trees.get(k).push(t); }
let lowest = 99, nearTree = 99; const walked = [...F.ROUTES.flatMap(o => o.line), ...area.people];
F.ROUND.forEach(([x, y, z, yaw], i) => {
  const free = y - ground(x, z), inside = F.stations.some(s => hypot(x - s.p(0, 0, 0)[0], z - s.p(0, 0, 0)[2]) < 36); if (!inside) lowest = min(lowest, free);
  if (free < 0.05) wrong.push(`cabin ${i} at ${say([x, y, z])}: ${free} above the ground`);
  for (const [u, h, v, r] of [[0, 0.95, 0.9, 1], [0, 0.95, -0.9, 1], [0, 3.2, 0, 0.35]]) { const hit = touches([x + u * cos(yaw) + v * sin(yaw), y + h, z + v * cos(yaw) - u * sin(yaw)], r); if (hit) wrong.push(`cabin ${i} at ${say([x, y, z])} runs into ${say([...hit.p, ...hit.h])}`); }
  for (const a of [-8, 0, 8]) for (const b of [-8, 0, 8]) for (const [tx, tz, size] of trees.get(cell(x + a, z + b)) ?? []) { const d = hypot(tx - x, tz - z); if (d < 4.5) nearTree = min(nearTree, hypot(max(0, d - 2.6 * size), max(0, y - ground(tx, tz) - 11 * size))); }
  const under = i % 2 ? null : walked.find(p => abs(p[0] - x) < 1.8 && abs(p[2] - z) < 1.8 && y - p[1] < 2.2); if (under) wrong.push(`cabin ${i} at ${say([x, y, z])} runs over people on the way at ${say(under)}`);
  const n = F.ROUND[(i + 1) % F.ROUND.length]; if (flat(n, F.ROUND[i]) > 1.6 || abs(n[1] - y) > 1.2) wrong.push(`the cabins jump at step ${i}`);
});
assert(lowest > 4, `cabins only ${lowest} m above the ground`); assert(nearTree > 0.3, `a tree reaches a cabin: ${nearTree}`);
{ const every = F.ROUND.length / F.CABINS; for (let t = 0; t < every; t += 4) { const at = Array.from({ length: F.CABINS }, (_, i) => F.cabinAt((t + i * every) / 4)); at.forEach((p, i) => { const q = at[(i + 1) % at.length]; if (hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < 2.6) wrong.push(`cabins ${i} and ${i + 1} touch`); }); } }
for (let j = -20; j <= 20; j++) for (const [u, h, v, sx, sy, sz] of F.SHELL) { const d = { p: [j / 10, 1.35, 0], v: [0, 0, 0] }, p = d.p; if (abs(j) < 9) continue; S.collide(d, { p: [u, h + sy / 2, v], h: [sx / 2, sy / 2, sz / 2], yaw: 0 }, 0.15); if (d.p !== p) wrong.push(`no way through a cabin at ${j / 10}`); }

// Rooms: a ball of 0.15 on a grid of 0.2 comes from outside; every place of the game in there has to be within its reach
const spots = [...area.crates.map(p => ['crate', p]), ...area.people.map(p => ['person', p])], C = 0.2, R = 0.15, solid = mine.flatMap(c => c.data.boxes), seen = new Set();
function rooms(name, [cx, cy, cz], r, high, must) {
  const [x0, y0, z0] = [cx - r, cy - 1, cz - r], nx = ceil(2 * r / C), ny = ceil((high + 1) / C), id = (i, j, k) => (k * ny + j) * nx + i, far = new Int8Array(nx * nx * ny), span = (a, b, n) => [max(0, floor(a / C)), min(n - 1, ceil(b / C))];
  for (const b of solid) {
    const c = cos(b.yaw || 0), s = sin(b.yaw || 0), ex = abs(c) * b.h[0] + abs(s) * b.h[2] + R, ez = abs(s) * b.h[0] + abs(c) * b.h[2] + R; if (abs(b.p[0] - cx) > r + ex || abs(b.p[2] - cz) > r + ez) continue;
    const [i0, i1] = span(b.p[0] - ex - x0, b.p[0] + ex - x0, nx), [j0, j1] = span(b.p[1] - b.h[1] - R - y0, b.p[1] + b.h[1] + R - y0, ny), [k0, k1] = span(b.p[2] - ez - z0, b.p[2] + ez - z0, nx);
    for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) {
      const dx = x0 + (i + 0.5) * C - b.p[0], dz = z0 + (k + 0.5) * C - b.p[2], q = max(0, abs(c * dx - s * dz) - b.h[0]) ** 2 + max(0, abs(s * dx + c * dz) - b.h[2]) ** 2; if (q >= R * R) continue;
      for (let j = j0; j <= j1; j++) if (q + max(0, abs(y0 + (j + 0.5) * C - b.p[1]) - b.h[1]) ** 2 < R * R) far[id(i, j, k)] = 2;
    }
  }
  for (let k = 0; k < nx; k++) for (let i = 0; i < nx; i++) { const g = ground(x0 + (i + 0.5) * C, z0 + (k + 0.5) * C) + R; for (let j = 0; j < ny && y0 + (j + 0.5) * C < g; j++) far[id(i, j, k)] = 2; }
  const queue = new Int32Array(far.length); let a = 0, e = 0; const reach = n => { if (!far[n]) { far[n] = 1; queue[e++] = n; } };
  const flood = () => { const from = a; while (a < e) { const n = queue[a++], i = n % nx, j = floor(n / nx) % ny, k = floor(n / nx / ny); if (i) reach(n - 1); if (i < nx - 1) reach(n + 1); if (j) reach(n - nx); if (j < ny - 1) reach(n + nx); if (k) reach(n - nx * ny); if (k < nx - 1) reach(n + nx * ny); } return a - from; };
  for (let k = 0; k < nx; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i += !k || k === nx - 1 || j === ny - 1 ? 1 : nx - 1) reach(id(i, j, k)); flood();
  const open = (x, y, z) => { for (const u of [0, 0.2, -0.2]) for (const v of [0, 0.2, 0.4]) for (const w of [0, 0.2, -0.2]) if (far[id(floor((x + u - x0) / C), floor((y + v - y0) / C), floor((z + w - z0) / C))] === 1) return true; };
  for (const p of must) if (!open(...p)) wrong.push(`${name}: no way out at ${say(p)}`);
  for (const [kind, p] of spots) if (abs(p[0] - cx) < r - 1 && abs(p[2] - cz) < r - 1 && p[1] > cy - 1 && p[1] < cy + high - 2) { seen.add(p); if (!open(p[0], p[1] + 0.9, p[2])) wrong.push(`${name}: ${kind} at ${say(p)} out of reach`); }
  for (let n = 0; n < far.length; n++) if (!far[n]) { const at = [x0 + (n % nx + 0.5) * C, y0 + (floor(n / nx) % ny + 0.5) * C, z0 + (floor(n / nx / ny) + 0.5) * C]; reach(n); const size = flood() * C ** 3; if (size > 0.8) wrong.push(`${name}: ${size.toFixed(1)} m3 of air without a way out at ${say(at)}`); }
}
for (const o of F.HUTS) rooms('hut ' + o.name, o.site.p(0, 0, 0), 8.5, 8, [o.site.p(0, F.UPON + 1.4, 0)]);
F.stations.forEach((s, i) => rooms(['valley', 'mountain'][i] + ' station', s.p(0, 0, 0), 22, 13, [s.p(0, F.FLOOR + 1.5, 6), s.p(0, F.FLOOR + 1.5, -4.5)]));
rooms('restaurant', F.inn.p(0, 0, 0), 12, 7, [F.inn.p(0, F.FLOOR + 1.5, 0)]);
rooms('tower', F.look.p(0, 0, 0), 7, F.RISE + 8, [F.look.p(0, 5, 0), F.look.p(0, F.RISE + 1.5, 0)]);
rooms('camp', F.camp.p(0, 0, 0), 24, 7, []);
for (let y = 1; y < F.RISE + 2; y += 0.1) { const hit = touches(F.look.p(0, y, 0), 0.5); if (hit && y > 2.6) { wrong.push(`the middle of the tower is not open at ${y}`); break; } }

// Places for the game: on something, free, not on a way of the cars, not in the water
assert(area.crates.length >= 16 && area.cameras.length >= 12 && !area.ducks.length && area.people.length > 50 && area.people.length < 110, say([area.crates.length, area.cameras.length, area.people.length]));
for (const [kind, p] of spots) {
  const [x, y, z, pose] = p, sits = pose === 'sit' || pose === 'eat' || pose === 'type', rests = sits || pose === 'lie';
  free(kind + ' ' + (pose ?? ''), p, kind === 'crate' ? [[0.4, 0.3], [0.9, 0.3], [1.55, 0.25]] : sits ? [[0.5, 0.12], [0.85, 0.12]] : pose === 'lie' ? [[0.35, 0.2]] : [[0.5, 0.2], [1.5, 0.2]]);
  if (!touches([x, y, z], 0.07) && abs(y - ground(x, z)) > (kind === 'person' && !rests ? 0.12 : 0.15)) wrong.push(`${kind} ${pose ?? ''} at ${say(p)}: in the air or in the ground, floor ${ground(x, z).toFixed(2)}`);
  if (wet(x, z, 0.3) && F.deck(x, z) === undefined) wrong.push(`${kind} at ${say(p)}: in the water`);
  for (const way of F.LANES) if (way.some(q => hypot(q[0] - x, q[1] - z) < 1.6)) wrong.push(`${kind} at ${say(p)}: on the way of the cars`);
}
area.people.forEach((p, i) => area.people.forEach((q, j) => { if (j > i && hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < 0.45) wrong.push(`two people in one place: ${say(p)}`); }));

// Ways: not too steep, free for people and cars; bridges carry them over the water
for (const [name, list, most] of [['dirt road', F.DIRT, 0.26], ['trail', F.TRAILS, 0.66]]) list.forEach((way, k) => { for (let i = 4; i < way.length; i++) { const grade = abs(way[i][1] - way[i - 4][1]) / flat(way[i], way[i - 4]); if (grade > most && !wet(way[i][0], way[i][2], 9)) { wrong.push(`${name} ${k}: grade ${grade.toFixed(2)} at ${say(way[i])}`); break; } } });
assert(F.DIRT.length >= 3 && F.TRAILS.length >= 5 && area.walk.length >= F.ROUTES.length && area.walkers >= 40);
for (const { name, line } of F.ROUTES) {
  let bad = 0; line.forEach((p, i) => {
    const q = line[(i + 1) % line.length]; if (flat(p, q) > 1.5) wrong.push(`${name}: a gap of ${flat(p, q).toFixed(1)} m at ${say(p)}`);
    const hit = touches([p[0], p[1] + 0.8, p[2]], 0.25) || touches([p[0], p[1] + 1.5, p[2]], 0.2); if (hit && !bad++) wrong.push(`${name}: blocked at ${say(p)} by ${say([...hit.p, ...hit.h])}`);
    if (wet(p[0], p[2], 0) && F.deck(p[0], p[2]) === undefined && !bad++) wrong.push(`${name}: through the water at ${say(p)}`);
  });
}
for (const way of F.LANES) for (const [x, z] of way) { if (!N.onPath(x, z, 0.3)) wrong.push(`a car leaves the road at ${say([x, z])}`); const y = ground(x, z), hit = touches([x, y + 1.2, z], 0.9); if (hit) wrong.push(`a car runs into ${say([...hit.p, ...hit.h])} at ${say([x, y, z])}`); }
for (const b of F.BRIDGES) for (const v of [-0.4, 0, 0.4]) { const x = b.x + sin(b.yaw) * v * b.l, z = b.z + cos(b.yaw) * v * b.l; if (!touches([x, b.y, z], 0.05)) wrong.push(`nothing to stand on on the bridge at ${say([x, b.y, z])}`); }

// Marks, signs, maps
for (const o of F.ROUTES) {
  let since = 0, worst = 0; for (const leg of o.legs) for (let i = 1; i < leg[0].length; i++) { since += flat(leg[0][i], leg[0][i - 1]); if (F.BLAZE.get(leg[0][i])?.includes(o.colour)) since = 0; worst = max(worst, since); }
  if (worst > (o.legs.some(l => l[0].length === 33) ? 100 : 48)) wrong.push(`${o.name}: ${worst.toFixed(0)} m without a mark`); // there are none on the long bridge
  if (!F.MAPS.some(m => [...o.points].some(p => flat(p, m.to) < 12))) wrong.push(`${o.name}: no map at its start`);
}
assert(F.SIGNS.length >= 10 && F.MAPS.length >= 5);
const cells = new Set(); for (const s of F.SIGNS) { assert(s.boards.length >= 2, `an empty signpost at ${say([s.x, s.z])}`); for (const b of s.boards) { assert(/[א-ת]/.test(b.name) && b.m > 40 && b.m < 4000 && Number.isFinite(b.yaw), say([b.name, b.m])); cells.add(b.name + Math.round(b.m / 50)); } }
[...F.SIGNS, ...F.MAPS].forEach((s, i, all) => all.forEach((q, j) => { if (j > i && hypot(s.x - q.x, s.z - q.z) < 2.4) wrong.push(`two signs in one place at ${say([s.x, s.z])}`); }));
for (const s of [...F.SIGNS, ...F.MAPS]) { if (flat([s.x, 0, s.z], s.to) > 15) wrong.push(`a sign far from its way at ${say([s.x, s.z])}`); if (wet(s.x, s.z, 0.4)) wrong.push(`a sign in the water at ${say([s.x, s.z])}`); }
for (const c of mine) for (const b of c.data.boxes) if (b.h[1] > 0.5 && b.h[0] < 3 && b.h[2] < 3 && wet(b.p[0], b.p[2], -0.3) && !F.BRIDGES.some(o => hypot(o.x - b.p[0], o.z - b.p[2]) < o.l / 2 + 2) && b.p[1] - b.h[1] < W.floor(b.p[0], b.p[2]) + 0.5) wrong.push(`something in the river at ${say(b.p)}`);
if (process.env.SAY) console.log(say(['river', river, 'chunks', mine.length, 'slowest', slowest, 'boxes', solid.length, 'lowest cabin', lowest, 'tree', nearTree, 'crates', area.crates.length, 'cameras', area.cameras.length, 'people', area.people.length, 'bridges', F.BRIDGES.length, 'marks', F.BLAZE.size, 'signs', F.SIGNS.length, 'not in a room check', spots.filter(s => !seen.has(s[1])).length]));
assert(!wrong.length, `${river ? 'with' : 'without'} the river: ${wrong.length}\n` + wrong.slice(0, 40).join('\n'));
if (river) require('node:child_process').execFileSync(process.execPath, [__filename], { env: { ...process.env, RIVER: '0' }, stdio: 'inherit' });
console.log(`forest ${river ? 'with' : 'without'} the river: ok`);
