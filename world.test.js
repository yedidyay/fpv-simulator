const assert = require('node:assert');
const S = require('./sim.js');
// ---- The world: what should be open is open ----
const W = require('./world.js');
W.chunks.forEach(W.load);
const touches = (p, r) => { const d = { p, v: [0, 0, 0] }; return W.grid.at(p).find(b => { S.collide(d, b, r); return d.p !== p; }); };
const clear = new Set(); // stretches that many paths share are checked once
function way(name, points, r) { // a ball of radius r fits all along the line
  for (let i = 0; i + 1 < points.length; i++) {
    const [a, b] = [points[i], points[i + 1]], n = Math.ceil(Math.hypot(...a.map((v, k) => v - b[k])) / 0.1), key = `${a}|${b}|${r}`;
    if (clear.has(key)) continue;
    for (let j = 0; j <= n; j++) { const p = a.map((v, k) => v + (b[k] - v) * j / n); assert(!touches(p, r), `${name}: blocked at ${p.map(v => v.toFixed(1))}`); }
    clear.add(key);
  }
}
const homes = W.buildings.filter(b => b.kind === 'house');
assert(homes.length >= 200, `only ${homes.length} houses`);
W.buildings.forEach((a, i) => {
  const { w, l } = a.tiers[0], hit = W.buildings.find((b, j) => j < i && Math.abs(a.x - b.x) < w + b.tiers[0].w + 1 && Math.abs(a.z - b.z) < l + b.tiers[0].l + 1);
  assert(!hit, `${a.kind} at ${a.x},${a.z} overlaps ${hit?.kind} at ${hit?.x},${hit?.z}`);
  for (let x = -w; x <= w; x += w / 4) for (let z = -l; z <= l; z += l / 4) assert(!W.onRoad(a.x + x, a.z + z, 0), `${a.kind} on a road at ${a.x},${a.z}`);
});
const stands = new Set(W.chunks.filter(c => c.far).flatMap(c => c.of));
assert(W.chunks.filter(c => c.far).every(c => c.of.length && !c.of.includes(undefined) && !W.load(c).boxes.length), 'far versions stand for something and stop nothing');
for (const c of W.chunks) for (const row of [...c.data.bricks, ...c.data.glass, ...c.data.marks]) {
  assert(W.LAYERS[row[1]] && row.slice(2).every(Number.isFinite), `bad piece ${row} in the chunk at ${c.x},${c.z}`);
}
for (const c of W.chunks) if (c.far) assert(c.data.bricks.length <= (c.of[0].near === 110 ? 40 : 120) && !c.data.glass.length, `${c.data.bricks.length} pieces in a far version`);
assert(W.buildings.every(b => b.shells.every(c => stands.has(c))), 'every building shows from far away');
assert.deepEqual(W.factories.map(f => f.stacks.length), [3, 4]);
for (const f of W.factories) {
  const { w, l } = f.tiers[0];
  for (const { x, z, top } of f.stacks) {
    assert(top >= 24 && top <= 36 && f.stacks.every(o => o.x === x && o.z === z || Math.hypot(o.x - x, o.z - z) > 3), 'tall stacks, side by side');
    way('down the stack', [[x, top + 4, z], [x, 1.5, z]], 0.32); // the drone's own radius is 0.06
    for (let y = W.HALLWAY + 0.5; y < top; y += 0.2) for (let a = 0; a < 6.28; a += 0.5) assert(touches([x + Math.sin(a) * 0.6, y, z + Math.cos(a) * 0.6], 0.06), `closed all round at ${y}`);
    for (let y = 1.5; y < W.HALLWAY - 1; y += 0.25) assert(!touches([x, y, z], 0.95), 'nothing under it');
    way('out by the gate', [[x, 1.5, z], [f.x, 1.5, z], [f.x, 1.5, f.z + l + 4]], 0.5);
  }
  const hall = [f.x, 5.2, f.z];
  const windows = [-1, 1].flatMap(s => Array.from({ length: 200 }, (_, i) => [f.x + s * w, 5.2, f.z - l + 1 + i * (2 * l - 2) / 199]));
  assert(windows.some(p => [-1, 0, 1].every(o => !touches([p[0] + o, p[1], p[2]], 0.4))), 'an open window');
}
const flues = W.buildings.filter(b => b.flue);
assert(flues.length > homes.length * 0.2 && flues.length < homes.length * 0.8, 'some houses have a chimney, not all');
// The full paths take long, so: everything in the centre and one in SAMPLE of the rest.
const SAMPLE = 5, checked = (b, i) => Math.abs(b.x) < 175 && Math.abs(b.z) < 105 || i % SAMPLE === 0;
for (const { flue: { x, z, floor, lane }, floors } of flues.filter(checked)) way(`down the house chimney at ${x},${z}`, [[x, floors * W.H + 8, z], [x, floor + 0.9, z], [lane[0], floor + 0.9, lane[1]]], 0.35);
for (const h of W.shelters.filter(h => h.rooms).filter(checked)) for (const r of h.rooms) {
  const up = Array.from({ length: r.k }, (_, k) => h.climb.map(([x, z, y]) => [x, y + k * h.rise + 1.2, z])).flat(), y = r.y + 1.2;
  way(`${r.kind} on floor ${r.k} at ${h.x},${h.z}`, [[h.x, 1.2, h.z + h.l + 3], [h.x, 1.2, h.climb[0][1]], ...up, [h.x, y, r.door[1]], [r.door[0], y, r.door[1]], [r.lane[0], y, r.lane[1]], [r.hide[0], y, r.hide[1]]], 0.35);
  assert(!touches([r.crate[0], r.y + 0.95, r.crate[1]], 0.3), 'room for a box');
}
for (const p of [...homes, ...W.factories].map(W.perch)) assert(!touches([p[0], p[1] + 0.3, p[2]], 0.15), `room for a camera at ${p}`);

for (const r of W.routes) for (const [x, y, z] of r) assert(!touches([x, y + 1, z], 0.8), `road is clear at ${x},${z}`);

// ---- Towers: every floor has a way out, and the open windows are spread over the building ----
for (const b of W.buildings.filter(b => b.kind === 'tower')) {
  const used = new Set(), climb = [[0.4, -0.65, 0], [1.25, -0.65, 0], [3.7, -0.65, 0.5], [4.3, -0.5, 0.5], [4.3, 0.5, 0.5], [3.7, 0.65, 0.5], [1.25, 0.65, 1], [0.4, 0.65, 1]];
  let below = [], floor = 0;
  for (const { w, l, floors } of b.tiers) for (let i = 0; i < floors; i++, floor++) {
    const name = `tower at ${b.x},${b.z}, floor ${floor}`, y = floor * W.H + 1.6, open = W.openings(b, floor).filter(o => o.open && !o.door);
    assert(open.length, `${name}: no way out`);
    if (i < 2 || i === floors - 1) way(`${name}, stairs`, climb.map(([x, z, up]) => [b.x + x, (floor + up) * W.H + 1.2, b.z + z]), 0.35);
    for (const o of open) {
      const q = o.room, across = o.axis === 'x', at = q && across ? (Math.max(o.at - o.half, q.lo[1]) + Math.min(o.at + o.half, q.hi[1])) / 2 : o.at;
      const [inner, outer] = [-0.8, 0.8].map(d => across ? [b.x + o.s * (w + d), y, at] : [at, y, b.z + o.s * (l + d)]);
      way(`${name}, window`, [[b.x, y, b.z], ...q ? [[b.x, y, q.door[1]], [q.door[0], y, q.door[1]], [q.lane[0], y, q.lane[1]]] : [], inner, outer], 0.35);
      assert(!below.some(u => u.axis === o.axis && u.s === o.s && Math.abs(u.at - o.at) < 2), `${name}: right above another one`);
      used.add(o.axis + o.s);
    }
    below = open;
  }
  assert(used.size >= 3, `tower at ${b.x},${b.z}: ways out on ${used.size} sides`);
}
