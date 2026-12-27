const assert = require('node:assert');
const S = require('./sim.js');
const W = require('./world.js');
W.chunks.forEach(W.load);

// ---- Ducks use the floors ----
const floors = new Set();
for (const h of W.shelters.filter(h => h.rooms).slice(0, 12)) {
  const z = h.z + h.l + 6, d = S.newDuck([h.x, 0, z], [{ act: 'eat', x: h.x, z }, { act: 'sleep', x: h.x, z: h.z, house: h }]);
  const inside = () => Math.abs(d.p[0] - h.x) < h.w && Math.abs(d.p[2] - h.z) < h.l && d.p[1] < h.h, step = from => S.stepDuck(d, from(), 1 / 60, W.grid.at(d.p), W.shelters);
  d.wait = 0;
  for (let t = 0; t < 130 && d.act !== 'sleep'; t += 1 / 60) step(() => [900, 1, 900]);
  assert(inside() && d.act === 'sleep', `duck gets to a room at ${h.x},${h.z}`);
  floors.add(Math.round(d.p[1] / h.rise));
  for (let t = 0; t < 60 && inside(); t += 1 / 60) step(() => [d.p[0] + 1, d.p[1] + 1, d.p[2]]);
  assert(!inside(), `duck gets out at ${h.x},${h.z}`);
}
assert(floors.size > 1, 'some go upstairs');

