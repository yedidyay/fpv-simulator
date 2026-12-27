// Every camera hangs on an outer wall or stands on a roof, outdoors, high up, and looks out over something
const assert = require('node:assert');
const S = require('./sim.js'), W = require('./world.js');
for (const name of ['harbour', 'beach', 'north', 'race', 'river', 'forest', 'ski', 'liner']) require(`./${name}.js`);
W.NORTH.plant(); for (const c of W.chunks) if (c.make) W.load(c);

const { sin, cos } = Math, wrong = [];
const touches = (p, r) => { const d = { p, v: [0, 0, 0] }; return W.grid.at(p).find(b => { S.collide(d, b, r); return d.p !== p; }); };
const solid = (p, r) => touches(p, r) || W.floor(p[0], p[2]) > p[1];
const free = ([x, y, z], [i, j, k], far, r = 0.08) => { for (let t = 0; t < far; t += 0.15) if (solid([x + i * t, y + j * t, z + k * t], r)) return t; return far; };
const check = (name, [x, y, z, yaw, wall], view) => {
  const s = sin(yaw), c = cos(yaw), out = wall ? 0.4 : 0, head = [x + out * s, wall ? y : y + 0.45, z + out * c], fault = what => wrong.push(`${name} at ${[x, y, z].map(v => v.toFixed(2))}: ${what}`);
  if (![x, y, z, yaw].every(Number.isFinite)) return fault('no place or no direction');
  if (W.insides.some(r => Math.abs(head[0] - r.x) < r.w && Math.abs(head[2] - r.z) < r.l && head[1] > r.lo && head[1] < r.hi)) fault('indoors');
  if (solid(head, 0.18)) fault('in something solid');
  if (wall) { if (!touches([x, y - 0.1, z], 0.12)) fault('no wall behind it'); } else { if (!touches([x, y, z], 0.14)) fault('in the air'); if (free(head, [0, 1, 0], 4) < 4) fault('something above it'); }
  const drop = free([head[0] + 0.3 * s, head[1], head[2] + 0.3 * c], [0, -1, 0], 2.2); if (wall && drop < 2.2) fault(`only ${drop.toFixed(1)} m above something`);
  if (!wall && y - W.floor(x, z) < 2) fault('on the ground');
  const sees = Math.max(...[-0.4, 0, 0.4].flatMap(a => [0, -0.05].map(down => free([head[0] + 0.35 * s, head[1], head[2] + 0.35 * c], [sin(yaw + a), down, cos(yaw + a)], view)))); if (sees < view) fault(`sees only ${sees.toFixed(1)} m`);
};
const areas = { harbour: W.harbourSpots, beach: W.beachSpots, ...Object.fromEntries(W.areas.map(a => [a.name, a])) };
for (const [name, { cameras }] of Object.entries(areas)) if (cameras?.length) { assert(cameras.length >= 3, `${name}: ${cameras.length} cameras`); for (const p of cameras) check(name, p, 20); }
for (const b of W.buildings) if (b.kind === 'house' || b.kind === 'factory') check(b.kind, W.perch(b), 5);
assert.deepEqual(wrong, []);
