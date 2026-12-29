const assert = require('node:assert');
const S = require('./sim.js'), W = require('./world.js'); require('./north.js');
const old = W.chunks.length; require('./race.js');
const mine = W.chunks.slice(old), R = W.race, area = W.areas.at(-1), { cos, sin, abs, max, min, floor, ceil, hypot, atan2 } = Math;
const say = p => p.map(v => typeof v === 'number' ? +v.toFixed(2) : v).join(', ');
W.chunks.filter(c => c.x > 100 && c.x < 530 && c.z < -330 && c.z > -640).forEach(W.load);
const boxes = mine.flatMap(c => c.data.boxes);

// ---- The pieces: finite, inside the plot, small enough to be built between two frames ----
const inside = (x, z, m = 0) => x > 150 - m && x < 480 + m && z > -600 - m && z < -365 + m;
for (const c of mine) {
  const where = `at ${c.x.toFixed()},${c.z.toFixed()}`, { bricks, glass, marks, meshes } = c.data;
  for (const row of [...bricks, ...glass, ...marks]) assert(row[1] < W.LAYERS.length + 2 && row.slice(2).every(Number.isFinite) && inside(row[3], row[5], 1), `bad piece ${row} ${where}`);
  assert(bricks.length <= (c.far ? 120 : 1500), `${bricks.length} bricks ${where}`);
  assert(!c.far || c.of.length && !c.of.includes(undefined) && !c.data.boxes.length && !glass.length);
  for (const m of meshes) {
    assert(m.index.length && m.index.every(i => i < m.position.length / 3) && m.layer < W.LAYERS.length + 2, `bad mesh ${where}`);
    for (const list of [m.position, m.normal, m.tint]) assert(list.length === m.position.length && list.every(Number.isFinite), `bad numbers ${where}`);
    let inward = 0, all = 0; const p = m.position, n = m.normal;
    for (let i = 0; i < m.index.length; i += 3) {
      const [a, b, d] = [m.index[i] * 3, m.index[i + 1] * 3, m.index[i + 2] * 3], u = [0, 1, 2].map(k => p[b + k] - p[a + k]), v = [0, 1, 2].map(k => p[d + k] - p[a + k]);
      const g = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], size = hypot(...g);
      all += size; if (g[0] * (n[a] + n[b] + n[d]) + g[1] * (n[a + 1] + n[b + 1] + n[d + 1]) + g[2] * (n[a + 2] + n[b + 2] + n[d + 2]) < 0) inward += size;
    }
    assert(inward <= all * 0.02, `${(100 * inward / all).toFixed(1)}% of a surface faces inwards ${where}`);
  }
}
for (const b of boxes) assert(Object.values(b).flat().every(v => typeof v !== 'number' || Number.isFinite(v)) && inside(b.p[0], b.p[2], 1), `bad solid at ${say(b.p)}`);
assert(new Set(R.signs.map(s => [s.text, s.back, s.ink].join())).size <= 84, 'too many different words for the sign sheet');

// ---- Flying ----
const touches = (p, r) => { const d = { p, v: [0, 0, 0] }; return W.grid.at(p).find(b => { S.collide(d, b, r); return d.p !== p; }); };
function way(name, points, r = 0.25) {
  for (let i = 0; i + 1 < points.length; i++) {
    const [a, b] = [points[i], points[i + 1]], n = ceil(hypot(...a.map((v, k) => v - b[k])) / 0.1);
    for (let j = 0; j <= n; j++) { const p = a.map((v, k) => v + (b[k] - v) * j / n), hit = touches(p, r); assert(!hit, `${name}: blocked at ${say(p)} by ${hit && say([...hit.p, ...hit.h])}`); }
  }
}
const track = (s, u, y) => { const p = R.at(s); return [p.x + cos(p.h) * u, y, p.z - sin(p.h) * u]; };
assert(R.LONG > 900 && R.LONG < 1100, `the lap is ${R.LONG} m`);
for (const u of [-5, 0, 5]) for (const y of [0.6, 2.5]) way(`along the track, ${u} m left`, Array.from({ length: ceil(R.LONG) + 1 }, (_, s) => track(s, u, y)), 0.45);
way('in by the road, through the arch to the paddock', [[151, 2, -385.8], [170, 2, -387], [230, 2, -387], [362, 2, -387]]);
way('through a garage and out behind', [[281.5, 1.8, -412], [281.5, 1.8, -408.5]]);

// Every room has a way out for a ball of 0.15, on a grid of 1/3 (walls are thicker than 1/3 - 2 x 0.15 only where they are doubled: the rooms are what counts)
const C = 1 / 3, B = 0.15;
function flood([x0, x1, y0, y1, z0, z1]) {
  const nx = ceil((x1 - x0) / C), ny = ceil((y1 - y0) / C), nz = ceil((z1 - z0) / C), far = new Int32Array(nx * ny * nz).fill(-1), id = (i, j, k) => (k * ny + j) * nx + i, span = (a, b, n) => [max(0, floor(a / C)), min(n - 1, ceil(b / C))];
  for (const b of boxes) {
    const c = cos(b.yaw || 0), s = sin(b.yaw || 0), ex = abs(c) * b.h[0] + abs(s) * b.h[2] + B, ez = abs(s) * b.h[0] + abs(c) * b.h[2] + B;
    const [i0, i1] = span(b.p[0] - ex - x0, b.p[0] + ex - x0, nx), [j0, j1] = span(b.p[1] - b.h[1] - B - y0, b.p[1] + b.h[1] + B - y0, ny), [k0, k1] = span(b.p[2] - ez - z0, b.p[2] + ez - z0, nz);
    for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) {
      const dx = x0 + (i + 0.5) * C - b.p[0], dz = z0 + (k + 0.5) * C - b.p[2], q = max(0, abs(c * dx - s * dz) - b.h[0]) ** 2 + max(0, abs(s * dx + c * dz) - b.h[2]) ** 2;
      if (q < B * B) for (let j = j0; j <= j1; j++) if (q + max(0, abs(y0 + (j + 0.5) * C - b.p[1]) - b.h[1]) ** 2 < B * B) far[id(i, j, k)] = -2;
    }
  }
  const queue = new Int32Array(far.length), at = (x, y, z) => id(floor((x - x0) / C), floor((y - y0) / C), floor((z - z0) / C)); let a = 0, e = 0;
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i += !k || k === nz - 1 || j === ny - 1 ? 1 : nx - 1) { const n = id(i, j, k); if (far[n] === -1) { far[n] = 0; queue[e++] = n; } }
  const go = (n, o) => { if (far[o] === -1) { far[o] = far[n] + 1; queue[e++] = o; } };
  while (a < e) {
    const n = queue[a++], i = n % nx, m = n / nx | 0, j = m % ny, k = m / ny | 0;
    if (i) go(n, n - 1); if (i < nx - 1) go(n, n + 1); if (j) go(n, n - nx); if (j < ny - 1) go(n, n + nx); if (k) go(n, n - nx * ny); if (k < nz - 1) go(n, n + nx * ny);
  }
  const where = n => [x0 + (n % nx + 0.5) * C, y0 + (floor(n / nx) % ny + 0.5) * C, z0 + (floor(n / nx / ny) + 0.5) * C];
  const out = (x, y, z) => { let best = Infinity; for (const u of [0, 0.25, -0.25]) for (const v of [0, 0.25, 0.5]) for (const w of [0, 0.25, -0.25]) { const d = far[at(x + u, y + v, z + w)]; if (d >= 0) best = min(best, d * C); } return best; };
  return { far, where, out, inside: ([x, y, z]) => x > x0 + 1 && x < x1 - 1 && y < y1 - 2 && z > z0 + 1 && z < z1 - 1 };
}
const regions = [];
for (const [name, size, longest] of [['pits and paddock', [246, 386, 0, 22, -424, -365.5], 40], ['stands', [225, 385, 0, 20, -478, -440], 40], ['camp', [365, 412, 0, 9, -530, -486], 15]]) {
  const f = flood(size); regions.push(f);
  for (let n = 0; n < f.far.length; n++) { const d = f.far[n]; if (d === -1 || d * C > longest) assert.fail(`${name}: ${d < 0 ? 'no way' : d * C + ' m'} out from ${say(f.where(n))}`); }
}

// ---- Places for targets and people ----
const { people, crates, cameras, ducks, walk, walkers } = area, SITS = ['sit', 'type', 'eat', 'chat'], wrong = [];
const tops = mine.flatMap(c => c.data.bricks.map(b => [b[3], b[4] + b[7] / 2, b[5]])), seat = p => tops.some(t => abs(t[0] - p[0]) < 0.3 && abs(t[1] - p[1]) < 0.1 && abs(t[2] - p[2]) < 0.3); // stools have no solid
const check = (name, [x, y, z], balls) => {
  for (const [up, r, a = 0] of balls) for (const [i, k] of a ? [[-a, -a], [-a, a], [a, -a], [a, a]] : [[0, 0]]) { const hit = touches([x + i, y + up, z + k], r); if (hit) wrong.push(`${name}: stuck in ${say([...hit.p, ...hit.h])}`); }
  if (y > 0.12 && !touches([x, y, z], 0.08) && !seat([x, y, z])) wrong.push(`${name}: in the air`);
  if (!inside(x, z)) wrong.push(`${name}: outside the plot`);
  for (const f of regions) if (f.inside([x, y, z]) && !(f.out(x, y + 0.9, z) < 50)) wrong.push(`${name}: out of reach`);
};
assert(people.length + walkers >= 20 && people.length + walkers <= 30 && crates.length >= 8 && cameras.length >= 6 && ducks.length >= 6);
people.forEach(([x, y, z, does, heading], i) => {
  const name = `${does} at ${say([x, y, z])}`, sits = SITS.includes(does);
  if (!Number.isFinite(heading)) wrong.push(`${name}: ${heading}`);
  check(name, [x, y, z], sits ? [[0.45, 0.2], [0.8, 0.2]] : [[0.5, 0.2], [1.5, 0.2]]);
  if (people.some((q, j) => j < i && hypot(q[0] - x, q[1] - y, q[2] - z) < 0.6)) wrong.push(`${name}: on top of somebody`);
});
for (const p of crates) check(`crate at ${say(p)}`, p, [[0.4, 0.23, 0.12], [0.9, 0.23, 0.12], [1.55, 0.23, 0.12]]);
for (const p of ducks) check(`duck at ${say(p)}`, p, [[0.4, 0.34]]);
const drives = (x, z) => { const w = R.where(x, z); return w.d < 6.5; };
for (const [kind, list] of Object.entries({ people, crates, cameras, ducks })) for (const [x, y, z] of list) if (y < 4 && drives(x, z)) wrong.push(`${kind} at ${say([x, y, z])}: on the track`);
walk.forEach((loop, n) => loop.forEach((p, i) => {
  const q = loop[(i + 1) % loop.length], y = p.length > 2 ? p[1] : 0, [x, z] = [p[0], p.at(-1)];
  if (hypot(q[0] - x, q.at(-1) - z) > 2.1) wrong.push(`walk ${n}: a jump at ${say(p)}`);
  for (const up of [0.6, 1.5]) { const hit = touches([x, y + up, z], 0.2); if (hit) wrong.push(`walk ${n} at ${say(p)}: through ${say([...hit.p, ...hit.h])}`); }
  if (drives(x, z)) wrong.push(`walk ${n}: on the track at ${say(p)}`);
}));
assert(!wrong.length, `${wrong.length} faults\n` + [...new Set(wrong)].slice(0, 30).join('\n'));

// ---- Racing: five minutes, nobody through anybody, everybody goes round, the pits are used ----
const rect = c => { const p = R.at(c.s), yaw = p.h + atan2(c.w, max(4, c.v)); return { x: p.x + cos(p.h) * c.u, z: p.z - sin(p.h) * c.u, c: cos(yaw), s: sin(yaw), y: yaw }; };
const over = (a, b, w = 0.95, l = 2.63) => hypot(a.x - b.x, a.z - b.z) < 6 && [[a.c, -a.s], [a.s, a.c], [b.c, -b.s], [b.s, b.c]].every(([x, z]) => { const r = q => w * abs(q.c * x - q.s * z) + l * abs(q.s * x + q.c * z); return abs((a.x - b.x) * x + (a.z - b.z) * z) < r(a) + r(b); });
const race = R.newRace(), reds = R.redCars(race), fast = race.cars.filter(c => !c.duck), dt = 1 / 60, began = race.cars.map(c => c.s);
assert(fast.length === 10 && reds.length === 3);
let through = 0, top = 0, slow = 0; const garages = new Set(), hits = new Set();
for (let t = 0; t < 300; t += dt) {
  R.stepRace(race, dt, null); const q = race.cars.map(rect);
  race.cars.forEach((c, i) => {
    assert(Number.isFinite(c.s + c.u + c.v + c.w)); if (!c.duck) top = max(top, c.v);
    if (!c.duck && !c.pit && t > 10 && c.v < 8) slow += dt;
    if (c.pit && c.v < 0.01 && !garages.has(i)) { garages.add(i); assert(q[i].x > 262 && q[i].x < 342 && q[i].z > -424 && q[i].z < -407, `car ${i} stops at ${say([q[i].x, q[i].z])}, not in front of a garage`); }
    for (let j = 0; j < i; j++) if (over(q[i], q[j])) through += dt;
    if (Math.round(t / dt) % 6 === i % 6) for (const y of [0.35, 0.8]) { const b = touches([q[i].x, y, q[i].z], 0.8); if (b) hits.add(`${c.pit ? 'in the pits' : 'on the track'}: ${say([...b.p, ...b.h])}`); }
  });
}
assert(through < 0.2, `cars overlap for ${through.toFixed(1)} s`); assert(!hits.size, `cars drive through\n${[...hits].slice(0, 12).join('\n')}`);
assert(top > 40 && top < 50 && slow < 1, `top speed ${top}, ${slow} s nearly standing`); assert(garages.size >= 5, `${garages.size} cars used the pits`);
const pace = race.cars.map((c, i) => (c.s - began[i]) / 300);
fast.forEach((c, i) => assert(pace[race.cars.indexOf(c)] > 25, `car ${i} makes ${pace[i]} m/s`)); const calm = reds.map(c => pace[race.cars.indexOf(c)]); calm.forEach(v => assert(v > 25, `a red car keeps up with the race: ${v} m/s`));

// They leave the track when nobody looks for them, and come back where it is free, without the one that was hit
reds[0].target = { gone: true };
assert(!R.chase(race, reds, false) && race.cars.length === 10 && race.cars.every(c => !c.duck), 'no red cars');
for (let t = 0; t < 5; t += dt) R.stepRace(race, dt, null);
assert(R.chase(race, reds, true) && !R.chase(race, reds, true) && race.cars.length === 12 && !race.cars.includes(reds[0]), 'two of three are back, once');
{ const q = race.cars.map(rect); assert(!q.some((a, i) => q.some((b, j) => j < i && over(a, b))), 'not inside another car'); }
reds[0].target.gone = false; assert(R.chase(race, reds, true) && race.cars.length === 13);

// A drone that stays 5 m beside a red car: it goes faster than anybody in the race, and still hits nobody
const chased = reds.map((c, i) => {
  const from = c.s; let sprint = 0, bumps = 0;
  for (let t = 0; t < 40; t += dt) { const p = R.at(c.s); R.stepRace(race, dt, [p.x + 5, 6, p.z]); sprint = max(sprint, c.v); const me = rect(c); if (race.cars.some(o => o !== c && over(me, rect(o)))) bumps += dt; }
  const v = (c.s - from) / 40; assert(sprint > top && v > calm[i] * 1.06 && bumps < 0.1, `fleeing red car: ${v} m/s (calm ${calm[i]}), sprints of ${sprint}, in others for ${bumps} s`);
  return v;
});
console.log(`race ok: ${mine.length} chunks, ${boxes.length} solids, lap ${R.LONG.toFixed()} m, top ${top.toFixed(1)} m/s, pace ${min(...fast.map(c => pace[race.cars.indexOf(c)])).toFixed(1)}-${max(...pace).toFixed(1)} m/s, ${garages.size} cars in the pits, red cars ${min(...calm).toFixed(1)} m/s, chased ${min(...chased).toFixed(1)}, ${people.length + walkers} people, ${crates.length} crates, ${cameras.length} cameras, ${ducks.length} ducks`);
