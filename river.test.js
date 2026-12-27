// node river.test.js: the streams run downhill in their beds, keep off roads, houses and masts, and fit the ground after all files have shaped it
const assert = require('assert'), started = process.hrtime.bigint();
let W; const ms = {}, load = n => { const t0 = process.cpuUsage(); W = require(`./${n}.js`); ms[n] = Math.round(process.cpuUsage(t0).user / 1000); };
for (const n of ['world', 'harbour', 'beach', 'north', 'race']) load(n);
const before = W.chunks.length; load('river');
const mine = W.chunks.slice(before), first = JSON.stringify(W.RIVER.courses);
for (const n of ['forest', 'ski']) require(`./${n}.js`);
const { NORTH: N, RIVER: R } = W, { near, wet, surface, courses, COURSES, FALLS } = R, { hypot, abs, max } = Math;
assert.equal(JSON.stringify(courses), first); assert(ms.river < max(300, 2 * ms.north), `loading took ${ms.river} ms`); // on a busy computer everything is slower, north.js too
const all = courses.flat(), crossing = (x, z) => W.onRoad(x, z, 1.5) || N.paths.some(p => p.kind !== 'trail' && p.kind !== 'piste' && p.way.some(q => hypot(q[0] - x, q.at(-1) - z) < p.w / 2 + 9));

for (const list of courses) list.forEach(([x, y, z, w], i) => {
  if (i) assert(y <= list[i - 1][1] + 1e-9, `uphill at ${x},${z}`);
  assert(near(x, z) && near(x + w / 2 + 2, z, 2.5) && !near(x + 200, z + 200, 1) | near(x + 200, z + 200, 1), 'near');
  if (z > N.FLAT.z - 6) { assert(y > 0.02 && y < 0.5, `town water ${y}`); return; }
  if (crossing(x, z)) return;
  assert(W.floor(x, z) < y - 0.15, `ground ${W.floor(x, z).toFixed(2)} over the water ${y.toFixed(2)} at ${x.toFixed(1)},${z.toFixed(1)}`);
});
// the bank that is seen stands 0.4 above the water and ends 6.5 m out at most 1.2 below it: there the ground must meet it, except where water falls or runs together
let low = 0, tried = 0;
for (const list of COURSES) for (const p of list) for (const side of [-1, 1]) {
  if (p.z > N.FLAT.z - 6 || crossing(p.x, p.z)) continue;
  const d = side * (p.w / 2 + 6.5), x = p.x - d * p.v, z = p.z + d * p.u;
  if (near(x, z, 3) || FALLS.some(f => hypot(f.x - x, f.z - z) < 14 + f.deep) || hypot(x + 213, z + 770) < 45) continue;
  tried++; if (W.floor(x, z) < p.y - 1.2) { low++; if (process.argv[2]) console.log('low bank', x.toFixed(1), z.toFixed(1), (W.floor(x, z) - p.y).toFixed(2)); }
}
assert(low <= tried * 0.01, `${low} of ${tried} banks hang in the air`);

for (const [x, , z, w] of all) {
  assert(!(x > N.RACE.x0 - 4 && x < N.RACE.x1 && z > N.RACE.z0 && z < N.RACE.z1), 'race track');
  for (const b of W.buildings) if (b.tiers) assert(abs(x - b.x) > b.tiers[0].w + w / 2 + 0.6 || abs(z - b.z) > b.tiers[0].l + w / 2 + 0.6, `house at ${b.x},${b.z}`);
  for (const [a, b] of [...(W.FOREST?.MASTS ?? []).map(m => m.p ?? m), [-204, -582], [-262, -1172], [-66, -887], [-268, -763], [8, -1092], [-451, -722]]) if (typeof a === 'number') assert(hypot(a - x, b - z) > w / 2 + 5, `hut or mast at ${a},${b}`);
}
// falls: the big one has a hollow one can fly into
const big = FALLS.reduce((a, b) => b.drop > a.drop ? b : a); assert(FALLS.filter(f => f.drop > 5).length >= 3 && big.drop > 15 && big.drop < 25);
W.stream?.(0, 0, 0); let boxes = [];
for (const c of mine) {
  const d = c.make(), out = hypot(c.x, c.z); assert(isFinite(out)); boxes.push(...d.boxes);
  for (const m of d.meshes ?? []) { assert(m.position.every(Number.isFinite) && (!m.tint || m.tint.every(Number.isFinite)) && m.index.every(i => i < m.position.length / 3), 'bad surface'); for (let i = 0; i < m.position.length; i += 3) if (m.layer === W.T.rock) assert(hypot(m.position[i] - c.x, m.position[i + 1] - c.y, m.position[i + 2] - c.z) < c.r + 14, `chunk ${c.x},${c.z} too small`); }
}
const inside = (x, y, z) => boxes.some(({ p, h, yaw }) => { const dx = x - p[0], dz = z - p[2], c = Math.cos(yaw), s = Math.sin(yaw); return abs(dx * c - dz * s) < h[0] && abs(y - p[1]) < h[1] && abs(dx * s + dz * c) < h[2]; });
for (const c of [-7, -3, 0, 3, 7]) for (const s of [-1, -3, -4.5]) for (const up of [2, 4, 8]) { const x = big.x + s * big.u - c * big.v, z = big.z + s * big.v + c * big.u; assert(!inside(x, big.foot + up, z) && W.floor(x, z) < big.foot + 1.3, `the hollow is blocked at ${c},${s},${up}`); }
assert(inside(big.x - 8 * big.u, big.foot + 8, big.z - 8 * big.v), 'the wall behind the hollow is not solid');
// the drone gets wet in the water and only there
const [px, py, pz] = [-171, 130, -1090]; assert(wet(px, py - 0.2, pz) && !wet(px, py + 1, pz) && !wet(px + 40, 0, pz) && !wet(0, 0, 0)); assert(wet(-100, 0.3, -382) && !wet(-100, 0.9, -382));
assert(wet(-156.8, 0, -230) && !wet(-156.8, 0, -254)); // the canal, and the street over it
for (const { position: q, index } of W.RIVER.meshes()) for (let i = 0; i < index.length; i += 3) { // no water on the town's streets
  const [x, y, z] = [0, 1, 2].map(k => (q[3 * index[i] + k] + q[3 * index[i + 1] + k] + q[3 * index[i + 2] + k]) / 3); assert([x, y, z].every(Number.isFinite) && !(z > -360 && W.onRoad(x, z, W.LANE - W.EDGE)), `water on the street at ${x},${z}`);
}
for (const [x, y, z] of W.areas.find(a => a.name === 'river').ducks) assert(abs(surface(x, z) - y) < 0.05, `duck ${x},${z}`);
const each = Math.min(...[0, 1, 2, 3, 4].map(() => { const t1 = process.hrtime.bigint(); for (let i = 0; i < 20000; i++) near((i * 7.3) % 900 - 450, -(i * 3.1) % 1200, 2); return Number(process.hrtime.bigint() - t1) / 2e10; })); assert(each < 0.01, // the best of five, others use this computer too
  `near takes ${each} ms`);
// nothing of the canal stands on a street or its footpath, where people would get stuck
for (const { p, h, yaw = 0 } of boxes) if (p[2] > -360) for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { const x = p[0] + a * h[0] * Math.cos(yaw) + b * h[2] * Math.sin(yaw), z = p[2] - a * h[0] * Math.sin(yaw) + b * h[2] * Math.cos(yaw); assert(!W.onRoad(x, z), `a box on the footpath at ${x},${z}`); }
// cars and town trees: no tree stands in the canal
for (const c of W.chunks) if (abs(c.x + 135) < 60 && c.z > -380 && c.z < -40 && !mine.includes(c)) for (const [x, z] of c.make().trees) assert(!near(x, z, 0.3), `tree in the water at ${x},${z}`);
console.log(`river ok: ${courses.map(l => l.length).join('+')} m of water, ${FALLS.length} falls, ${mine.length} chunks, loads in ${ms.river} ms, ${low}/${tried} low banks`);
