// node north.test.js: the land in the north is whole, flat where it must be, and the forest keeps off the roads
const assert = require('assert'), World = require('./world.js');
require('./beach.js'); require('./north.js');
const N = World.NORTH;

for (let x = -470; x <= 470; x += 47) for (let z = -355; z <= 100; z += 35) assert(Math.abs(World.floor(x, z)) < 0.01, `the town is flat at ${x}, ${z}`);
for (let x = 150; x <= 480; x += 30) for (let z = -600; z <= -365; z += 47) assert(Math.abs(World.floor(x, z)) < 0.01, `the race plot is flat at ${x}, ${z}`);
assert(World.floor(...[N.TOP.x, N.TOP.z]) > 150 && World.floor(400, -1310) > 180, 'there are mountains');

for (const [name, way] of Object.entries({ trunk: N.trunk, toRace: N.toRace, toWoods: N.toWoods })) way.forEach(([x, y, z], i) => {
  assert(Math.abs(World.floor(x, z) - y) < 0.6, `${name} lies on the ground at ${x | 0}, ${z | 0}: ${World.floor(x, z)} / ${y}`);
  if (i) assert(Math.abs(y - way[i - 1][1]) / Math.hypot(x - way[i - 1][0], z - way[i - 1][2]) < 0.45, `${name} is not too steep at ${x | 0}, ${z | 0}`);
});

for (const [x, z, kind, what] of [[240, -1140, 3, 'snow'], [-250, 408, 2, 'the beach']]) assert.equal(World.soil(x, z), kind, what);
const kinds = [0, 0, 0, 0], loose = [0, 0, 0, 0];
for (let z = -300; z < 300; z += 0.5) kinds[World.soil(50, z)]++;
for (const [x, , z] of N.toWoods) loose[World.soil(x, z)]++;
assert(kinds[1] > 24 && kinds[1] < 240 && !kinds[2] && !kinds[3], `a town road is dry but for some puddles: ${kinds}`);
assert(loose[2] > loose[1] && !loose[0], `the road to the woods is dust or mud: ${loose}`);
assert.equal(World.puddle(3, 5), World.puddle(3 - 128, 5 + 64), 'the puddles repeat');

const before = World.chunks.length, trees = N.plant();
assert(trees.length > 25000 && trees.length < 60000, `trees: ${trees.length}`);
assert(World.chunks.length > before, 'the forest comes in chunks');
for (const [x, z] of trees) {
  assert(!N.onPath(x, z, 0), `no tree on a road at ${x | 0}, ${z | 0}`);
  assert(!(Math.abs(x) < 480 && z > -360), `no wild tree in the town at ${x | 0}, ${z | 0}`);
}
console.log(`north ok: ${trees.length} trees`);
