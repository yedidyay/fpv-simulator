const assert = require('node:assert');
const S = require('./sim.js'), W = require('./world.js'), N = require('./north.js').NORTH, old = W.chunks.length;
require('./ski.js');
const mine = W.chunks.slice(old), trees = N.plant(), K = W.ski, area = W.areas.find(a => a.name === 'ski'), say = p => p.map(v => +v.toFixed(2)).join(', ');
const lists = [area.people, area.crates, area.cameras, K.tags], sizes = lists.map(l => l.length);
for (const c of W.chunks) if (mine.includes(c) || c.x > 80 && c.x < 820 && c.z < -650) W.load(c);
assert.deepEqual(lists.map(l => l.length), sizes, 'people, targets and signs belong outside the chunks: the game reads them once, before any chunk is built');

// ---- The pieces ----
for (const c of mine) {
  for (const row of [...c.data.bricks, ...c.data.glass, ...c.data.marks]) assert(W.LAYERS[row[1]] && row.slice(2).every(Number.isFinite), `bad piece ${row} at ${c.x},${c.z}`);
  for (const m of c.data.meshes) assert(m.position.every(Number.isFinite) && m.index.every(i => i < m.position.length / 3), `bad mesh at ${c.x},${c.z}`);
  for (const b of c.data.boxes) assert([...b.p, ...b.h, b.yaw].every(Number.isFinite) && b.h.every(v => v > 0), `bad solid at ${c.x},${c.z}`);
  assert(c.data.bricks.length < 1500, `${c.data.bricks.length} pieces at ${c.x},${c.z}`); if (c.far) assert(c.of.length && !c.of.includes(undefined));
}

const touches = (p, r) => { const d = { p, v: [0, 0, 0] }; return W.grid.at(p).find(b => { S.collide(d, b, r); return d.p !== p; }); };
const along = (points, step, look) => { for (let i = 0; i + 1 < points.length; i++) { const [a, b] = [points[i], points[i + 1]], n = Math.max(1, Math.ceil(Math.hypot(...a.map((v, k) => v - b[k])) / step)); for (let j = 0; j <= n; j++) look(a.map((v, k) => v + (b[k] - v) * j / n), i); } };
const faults = new Map(), fault = (what, p) => { if (!faults.has(what)) faults.set(what, []); faults.get(what).push(say(p)); };
const wood = new Map(), key = (x, z) => Math.floor(x / 8) + ',' + Math.floor(z / 8); for (const t of trees) { const k = key(t[0], t[1]); if (!wood.has(k)) wood.set(k, []); wood.get(k).push(t); }
const near = (x, z, r) => [-1, 0, 1].flatMap(i => [-1, 0, 1].flatMap(k => wood.get(key(x + i * 8, z + k * 8)) ?? [])).filter(t => Math.hypot(t[0] - x, t[1] - z) < r);

for (const p of area.crates) if (touches([p[0], p[1] + 0.45, p[2]], 0.25)) fault('crate in something solid', p);
assert(area.crates.length >= 8 && area.cameras.length >= 8);

// ---- The lifts: seats and feet stay clear of the ground, trees, towers and houses ----
for (const [l, low] of [[K.chair, 4.25], [K.drag, 0]]) for (let t = 0, at = [0, 0, 0]; t < l.loop.T; t += 0.4) {
  l.loop.at(t, at); if (!at.every(Number.isFinite)) fault('cable', at);
  if (!low) continue; const [x, y, z] = at, ground = W.floor(x, z), rides = t > l.tOn + 4 && t < l.tOff - 4;
  if (y - (rides ? low : 3.95) < ground) fault('chair in the ground', at);
  for (const [a, b, scale] of near(x, z, 2.4)) if (W.floor(a, b) + 5.5 * scale > y - low) fault('chair in a tree', at);
  if (rides) for (const h of [2.5, 3.1, 3.8]) if (touches([x, y - h, z], 0.7)) fault('chair in something solid', [x, y - h, z]);
}

// ---- The runs, the round of the ski school and the winter trail are free of trees and of anything solid ----
const free = (what, x, z, r, h = 1) => { const y = W.floor(x, z); if (touches([x, y + h, z], r)) fault(what + ': something solid', [x, y + h, z]); if (near(x, z, r + 0.35).length) fault(what + ': a tree', [x, y, z]); };
for (const [i, run] of K.RUNS.entries()) for (let s = 1; s < run.line.length - 3; s += 1) { const mid = s > run.a + 24 && s < run.b - 28 ? run.piste.w / 2 - 2 : s > 3 && s < run.a ? 1.2 : 0.4; for (const u of [-mid, 0, mid]) { const q = K.on(run.line, s, u); if (!run.piste.park || !mid) free('run ' + (i + 1), q.x, q.z, 0.4, i === 2 ? 1.6 : 1.1); /* the moguls of run 3 are solid */ } }
for (let s = 3; s < K.kids.length - 3; s += 1) for (const u of [-8.6, 0]) { const q = K.on(K.kids, s, u); free('ski school', q.x, q.z, 0.35, 0.8); }
for (const [x, z] of K.trail) for (const [a, b] of [[0, 0], [0.8, 0], [-0.8, 0], [0, 0.8], [0, -0.8]]) free('trail', x + a, z + b, 0.35);
for (const [x, z] of [[K.FIGHT[0] - 3.6, K.FIGHT[1]], [K.FIGHT[0] + 3.6, K.FIGHT[1]], K.FIGHT]) for (const b of [-1.6, 0, 1.6]) free('snowball fight', x, z + b, 0.4);
for (let a = 0; a < 6.3; a += 0.4) free('snowman', K.MAN[0] - 4.6 + 2.2 * Math.cos(a), K.MAN[1] - 1.4 + 1.8 * Math.sin(a), 0.4);

// ---- The people: they stand on something, inside nothing, and not in each other ----
const SITS = ['sit', 'eat', 'type', 'chat', 'lie'];
for (const [i, [x, y, z, act]] of area.people.entries()) {
  const sits = SITS.includes(act), foot = y - (sits ? 0.45 : 0);
  if (Math.abs(W.floor(x, z) - y) > 0.14 && !touches([x, foot - (sits ? 0.2 : 0.05), z], sits ? 0.35 : 0.12)) fault('stands on air', [x, y, z]);
  for (const h of sits ? [0.55, 0.85] : [0.5, 1, 1.5]) if (touches([x, y + h, z], 0.18)) fault(`${act} in something solid`, [x, y + h, z]);
  for (const o of area.people.slice(i + 1)) if (Math.hypot(o[0] - x, o[1] - y, o[2] - z) < 0.62) fault('two in one place', [x, y, z]);
}
// Their ways: in at the door, up the stairs, between the tables
for (const p of area.people) for (const way of p[5] ?? []) along([p.slice(0, 3), ...way.map((q, i) => i === way.length - 1 && way.seat ? [q[0], q[1] - way.seat, q[2]] : q)], 0.15, (q, i) => {
  if (way.seat && i >= way.length - 2) return; // the last steps go around the chair
  for (const h of [0.9, 1.5]) if (touches([q[0], q[1] + h, q[2]], 0.16)) fault('way blocked', [q[0], q[1] + h, q[2]]);
});
for (const loop of area.walk) along([...loop, loop[0]], 0.4, q => { for (const h of [0.6, 1.3]) if (touches([q[0], W.floor(q[0], q[2]) + h, q[2]], 0.25)) fault('path blocked', q); if (Math.abs(q[1] - W.floor(q[0], q[2])) > 0.4 && !touches([q[0], q[1] - 0.05, q[2]], 0.12)) fault('path in the air', q); });

// Every place has its people
const hotel = (a, h, b) => [395 - a, W.floor(395, -765) + 0.14 + h, -765 - b], alm = (a, h, b) => [524 + a, W.floor(524, -1076) + 0.14 + h, -1076 + b], within = (at, a0, a1, h0, h1, b0, b1) => area.people.filter(p => { const [x, y, z] = at(0, 0, 0), s = at === hotel ? -1 : 1, a = (p[0] - x) * s, b = (p[2] - z) * s, h = p[1] - y; return a > a0 && a < a1 && b > b0 && b < b1 && h > h0 && h < h1; }).length;
const count = { inn: within(alm, -10, 10, -0.2, 2, -6, 6), terrace: within(alm, -10, 10, -0.2, 2, 6.1, 13), lobby: within(hotel, -17, 17, -0.2, 2, -7, 7), rooms: within(hotel, -17, 17, 3, 12, -7, 7), balconies: within(hotel, -17, 17, 3, 12, -9, 9) - within(hotel, -17, 17, 3, 12, -7, 7) };
assert(count.inn >= 8 && count.terrace >= 6 && count.lobby >= 8 && count.rooms >= 6 && count.balconies >= 5, JSON.stringify(count));

// ---- Flying: a ball of 0.6 m fits from outside through every room and out on another side ----
const fly = (name, at, ...points) => along(points.map(p => at(...p)), 0.08, p => { if (touches(p, 0.3)) fault(`${name} blocked`, p); });
fly('restaurant, terrace to back window', alm, [0, 3, 18], [0, 1.6, 10], [0, 1.6, 2], [-1.6, 1.6, -0.4], [-1.6, 1.7, -9]);
fly('restaurant, window to side door', alm, [-14, 1.7, 2.4], [-7, 1.7, 2.1], [0, 1.6, 2.1], [6, 1.5, 2.1], [8, 1.5, 2.4], [14, 1.4, 2.4]);
fly('restaurant, kitchen door', alm, [6.9, 1.5, 2], [6.9, 1.5, -3], [7.4, 1.4, -4.6], [7.4, 1.4, -9]);
fly('hotel, main door to back door', hotel, [-4, 1.3, 14], [-4, 1.3, 5], [-4, 1.3, 0], [-3.4, 1.3, -4], [-3.4, 1.3, -10]);
fly('hotel, lobby to dining room to window', hotel, [-4, 1.3, 4], [0, 1.6, 3.6], [4, 1.4, 3.8], [7.3, 1.6, 3.8], [7.3, 1.6, 0.9], [10.6, 1.6, 0.9], [10.2, 1.6, -4], [10, 1.7, -10]);
fly('hotel, street door of the dining room', hotel, [7.3, 1.6, 0.9], [11.1, 1.6, 0.9], [11.1, 1.6, 4.4], [13.6, 1.3, 4.6], [13.6, 1.3, 11]);
fly('hotel, back stairs door', hotel, [-4, 1.3, 4.2], [-14, 1.3, 4.2], [-13.9, 1.3, -4], [-14, 1.3, -10]);
[3.3, 6.2, 9.1].forEach((h, n) => {
  const below = n ? 2.9 : 3.3; fly('hotel, stairs to floor ' + (n + 1), hotel, [-13.4, h - below + 1.3, -4.3], [-15.9, h - below + 1.5, -4.3], [-15.9, h - below + 1.6, -2.9], [-15.9, h + 1.3, 2.1], [-15.9, h + 1.3, 3.4], [-13.4, h + 1.3, 3.2], [-13.4, h + 1.3, 0]);
  fly('hotel, corridor ' + (n + 1), hotel, [-13.4, h + 1.3, 0], [0, h + 1.3, 0], [14, h + 1.3, 0], [17, h + 1.4, 0], [22, h + 1.4, 0]);
  for (let i = 0; i < 5; i++) for (const e of [-1, 1]) { const a = -12 + 5.74 * (i + 0.5); fly(`hotel, room ${n + 1}.${i + 1}${e > 0 ? ' south' : ' north'}`, hotel, [a + 0.6, h + 1.3, 0], [a + 0.6, h + 1.2, e * 1.8], [a - 0.3, h + 1.5, e * 3.6], [a - 1.45, h + 1.2, e * 5.6], [a - 1.45, h + 1.3, e * 7.6], [a - 1.45, h + 1.7, e * 12]); }
});

// ---- A few minutes of the day: nobody of the crowd ends up in a wall ----
const attribute = n => ({ array: new Float32Array(n), setUsage() {} }), People = require('./people.js');
const view = { THREE: { Color: class {}, Object3D: class { position = { set() {} }; } }, camera: { matrixWorld: { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 400, 10, -790, 1] } }, crowd: (rows, room) => ({ count: 0, instanceMatrix: attribute(16 * room), instanceColor: attribute(3 * room), setColorAt() {} }) };
const crowd = People.create(W, view), folk = crowd.list.filter(p => p.group === 'ski'), marked = folk.filter(p => p.mark).length, went = new Set(); assert(folk.length >= area.people.length + 10, `${folk.length} in the crowd`);
for (let i = 1; i <= 2400; i++) { // four minutes
  crowd.step(0.1, { p: [400, 300, -790] }, 20); if (i % 5) continue;
  for (const p of folk) { if (p.way) went.add(p); if (p.way && p.goal?.place.seat && p.leg >= p.way.length - 1) continue; const sits = !p.way && SITS.includes(p.act); if (touches([p.at[0], p.at[1] + (sits ? 0.7 : 1.25), p.at[2]], 0.13)) fault(`${p.role} in something solid`, p.at); }
}
assert.equal(faults.size, 0, [...faults].map(([what, list]) => `\n${what}: ${list.length}x, ${list.filter((_, i) => i % Math.ceil(list.length / 4) === 0).join(' | ')}`).join(''));
console.log(`ski: ok; ${mine.length} chunks, ${folk.length} people (${marked} marked, ${went.size} on their way in four minutes), ${JSON.stringify(count)}`);
