const assert = require('node:assert');
const S = require('./sim.js'), W = require('./world.js'), old = W.chunks.length, landFloor = W.floor;
require('./beach.js');
W.chunks.forEach(W.load);
const mine = W.chunks.slice(old), rocks = mine.filter(c => !c.far && c.data.meshes.some(m => m.layer === W.T.rock));
const say = p => p.map(v => typeof v === 'number' ? +v.toFixed(2) : v).join(', ');

for (const c of mine) {
  for (const row of [...c.data.bricks, ...c.data.glass, ...c.data.marks]) assert(row[1] < W.LAYERS.length + 2 && row.slice(2).every(Number.isFinite), `bad piece ${row} at ${c.x},${c.z}`);
  for (const m of c.data.meshes) {
    assert(m.index.length && m.index.every(i => i < m.position.length / 3) && m.layer < W.LAYERS.length + 2, `bad mesh at ${c.x},${c.z}`);
    for (const list of [m.position, m.normal, m.tint]) assert(list.length === m.position.length && list.every(Number.isFinite), `bad numbers at ${c.x},${c.z}`);
  }
  for (const b of c.data.boxes) assert(Object.values(b).flat().every(v => typeof v !== 'number' || Number.isFinite(v)), `bad solid at ${c.x},${c.z}`);
  if (c.far) assert(c.of.length && !c.of.includes(undefined) && !c.data.boxes.length);
}

// What you see is what you hit
let worst = 0, triangles = 0;
for (const c of rocks) for (const { position: p, index } of c.data.meshes) {
  triangles += index.length / 3;
  for (let i = 0; i < p.length; i += 3) worst = Math.max(worst, Math.abs(W.rock.body(p[i], p[i + 1], p[i + 2])));
}
assert(worst < 0.14, `the mesh is ${worst.toFixed(3)} m off the rock`);
assert(triangles < 75000, `${triangles} triangles of rock`);

// The triangles face outwards, the way their normals do; small ones fold over in sharp creases, more so in the coarse far version
for (const c of mine) for (const { position: p, normal: n, index } of c.data.meshes) {
  let inward = 0, all = 0;
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, d] = [index[i] * 3, index[i + 1] * 3, index[i + 2] * 3], u = [0, 1, 2].map(k => p[b + k] - p[a + k]), v = [0, 1, 2].map(k => p[d + k] - p[a + k]);
    const g = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], area = Math.hypot(...g);
    all += area; if (g.reduce((sum, w, k) => sum + w * (n[a + k] + n[b + k] + n[d + k]), 0) < 0) inward += area;
  }
  assert(inward < all * (c.far ? 0.06 : 0.02), `${(100 * inward / all).toFixed(1)}% of the surface faces inwards at ${c.x},${c.z}`);
}
for (const c of rocks) for (const { position: p, normal: n } of c.data.meshes) for (let i = 0; i < p.length; i += 300) {
  const at = k => W.rock.body(p[i] + n[i] * k, p[i + 1] + n[i + 1] * k, p[i + 2] + n[i + 2] * k);
  assert(at(0.2) > at(-0.2), `the normal at ${say([p[i], p[i + 1], p[i + 2]])} looks into the rock`);
}

// No gaps between the chunks: an edge with a triangle on one side only may exist under the ground alone
for (const near of [250, 170]) {
  const ids = new Map(), points = [], edges = new Map();
  for (const c of rocks.filter(c => c.near === near)) for (const { position: p, index } of c.data.meshes) {
    const id = Array.from({ length: p.length / 3 }, (_, i) => { const at = [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]], key = at.map(v => v.toFixed(3)).join(); if (!ids.has(key)) { ids.set(key, points.length); points.push(at); } return ids.get(key); });
    for (let i = 0; i < index.length; i += 3) for (let k = 0; k < 3; k++) {
      const a = id[index[i + k]], b = id[index[i + (k + 1) % 3]], key = Math.min(a, b) + '_' + Math.max(a, b);
      if (a !== b) edges.set(key, (edges.get(key) ?? 0) + 1);
    }
  }
  for (const [key, n] of edges) if (n === 1) { const p = points[+key.split('_')[0]]; assert(p[1] < W.floor(p[0], p[2]) - 0.3, `a gap in the rock at ${say(p)}`); }
}

// Flying: a ball of radius r fits all along the line
const touches = (p, r) => { const d = { p, v: [0, 0, 0] }; return W.grid.at(p).find(b => { S.collide(d, b, r); return d.p !== p; }); };
function way(name, points, r = 0.3) {
  for (let i = 0; i + 1 < points.length; i++) {
    const [a, b] = [points[i], points[i + 1]], n = Math.ceil(Math.hypot(...a.map((v, k) => v - b[k])) / 0.1);
    for (let j = 0; j <= n; j++) {
      const p = a.map((v, k) => v + (b[k] - v) * j / n);
      assert(W.rock(...p) > r, `${name}: rock at ${say(p)}`); assert(!touches(p, r), `${name}: blocked at ${say(p)}`);
    }
  }
}
way('through the cave', [[-300, 2.8, 403], [-326, 2.7, 402.5], [-343, 2.7, 401.5], [-353, 2.8, 404.5], [-362, 2.8, 399.5], [-371, 3, 402.5], [-383, 3, 407.5], [-390, 2.6, 415], [-387, 2, 426], [-381.5, 1.2, 437], [-383, 1, 450], [-380, 1, 478], [-380, 6, 500]]);
way('down through the ceiling', [[-387.5, 38, 406.5], [-387.5, 3, 406.5], [-383, 3, 407.5]]);
way('through the arch', [[-331, 3, 440.5], [-345.8, 2.2, 436], [-361, 3, 431.4]]);
way('into the kiosk and out at the back', [[-209.4, 1.6, 413], [-209.35, 1.6, 407], [-209.35, 1.6, 404], [-214.4, 1.6, 404], [-214.4, 1.6, 400]]);
way('through the lifeguard cabin', [[-262, 3.9, 420], [-262, 3.9, 411.5]], 0.3);

// Places
const { people, crates, cameras, ducks, walk } = W.beachSpots, room = { stand: [[0.5, 0.2], [1.5, 0.2]], play: [[0.5, 0.2], [1.5, 0.2]], sit: [[0.45, 0.2], [0.8, 0.2]], lie: [[0.2, 0.12]], swim: [[0.2, 0.3]] };
assert(people.length >= 55 && crates.length === 6 && cameras.length === 3 && ducks.length >= 6 && walk.length >= 3);
const wrong = [], carried = (x, y, z) => Math.abs(W.floor(x, z) - y) < 0.12 || touches([x, y, z], 0.06) || W.rock(x, y, z) < 0.15;
people.forEach(([x, y, z, does, heading], i) => {
  const name = `${does} at ${say([x, y, z])}`;
  if (!Number.isFinite(heading) || !room[does]) wrong.push(`${name}: ${heading}`);
  for (const [h, r] of room[does] ?? []) { const p = [x, y + h, z], hit = touches(p, r); if (hit) wrong.push(`${name}: stuck in ${JSON.stringify(hit)}`); if (W.rock(...p) < r) wrong.push(`${name}: in the rock`); }
  if (does !== 'swim' && !carried(x, y, z)) wrong.push(`${name}: in the air, the ground is at ${W.floor(x, z).toFixed(2)}`);
  if (people.some((q, j) => j < i && Math.hypot(q[0] - x, q[1] - y, q[2] - z) < 0.6)) wrong.push(`${name}: on top of somebody`);
});
for (const [x, y, z] of [...crates, ...ducks]) {
  const name = `target at ${say([x, y, z])}`; if (touches([x, y + 0.4, z], 0.2) || W.rock(x, y + 0.4, z) < 0.2) wrong.push(`${name}: stuck`); if (y !== -1.6 && !carried(x, y, z)) wrong.push(`${name}: in the air`);
}
walk.forEach((loop, n) => loop.forEach((a, i) => {
  const b = loop[(i + 1) % loop.length], steps = Math.ceil(Math.hypot(b[0] - a[0], b[2] - a[2]) / 0.2);
  for (let k = 0; k < steps; k++) {
    const [x, y, z] = a.map((v, j) => v + (b[j] - v) * k / steps);
    if (touches([x, y + 0.9, z], 0.3) || touches([x, y + 0.45, z], 0.2) || W.rock(x, y + 0.9, z) < 0.3) { wrong.push(`walk ${n}: blocked at ${say([x, y, z])}`); return; }
    if (!carried(x, y, z)) { wrong.push(`walk ${n}: in the air at ${say([x, y, z])}, the ground is at ${W.floor(x, z).toFixed(2)}`); return; }
  }
}));
assert(!wrong.length, wrong.join('\n'));

// The ground: no steps on the beach, unchanged elsewhere
for (let x = -330; x < -145; x += 1.7) for (let z = 396; z < 445; z += 0.25) assert(Math.abs(W.floor(x, z + 0.25) - W.floor(x, z)) < 0.12 && Math.abs(W.floor(x + 0.25, z) - W.floor(x, z)) < 0.12, `a step in the sand at ${x},${z}`);
for (const [x, z] of [[0, 0], [-240, 340], [100, 415], [-240, 390], [300, 430]]) assert.equal(W.floor(x, z), landFloor(x, z));
for (const c of W.chunks) for (const [x, z] of c.data.trees ?? []) assert(!(x > -274 && x < -210 && z > 372 && z < 394) && !(x > -245 && x < -234 && z > 312 && z < 400), `a tree in the way at ${x},${z}`);
console.log(`beach ok: ${mine.length} chunks, ${Math.round(triangles)} triangles of rock, ${worst.toFixed(3)} m off at most, ${people.length} people`);
