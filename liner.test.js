// The superyacht: loads, every room can be reached and left, nothing opens into the hollow hull, the spots are usable and the jet skis keep clear
const assert = require('node:assert');
const S = require('./sim.js'), W = require('./world.js'), old = W.chunks.length;
require('./liner.js');
const A = W.areas.find(a => a.name === 'liner'), mine = W.chunks.slice(old).filter(c => c.make), { abs, max, min, floor, ceil, hypot, cos, sin, PI } = Math, CZ = 800, wrong = [];
const shell = mine.find(c => c.near === Infinity); W.load(shell); // once at the start
let slowest = 0; for (const c of mine) if (c !== shell) { W.load(c); slowest = max(slowest, min(...Array.from({ length: 12 }, () => { const t = performance.now(); c.make(); return performance.now() - t; }))); }
const say = p => p.map(v => typeof v === 'number' ? +v.toFixed(2) : v).join(', '), boxes = mine.flatMap(c => c.data.boxes);
for (const c of mine) {
  assert(c.data.bricks.length < 1500, `${c.data.bricks.length} pieces in one chunk at ${c.x}, ${c.y}`);
  for (const row of [...c.data.bricks, ...c.data.glass]) assert(W.LAYERS[row[1]] && row.slice(2).every(Number.isFinite), `bad piece ${row}`);
  for (const b of c.data.boxes) assert(Object.values(b).flat().every(v => typeof v !== 'number' || Number.isFinite(v)), 'bad solid');
  for (const m of c.data.meshes) assert(m.position.every(Number.isFinite) && m.index.every(i => i < m.position.length / 3), 'bad surface');
}
const touches = (p, r) => { const d = { p, v: [0, 0, 0] }; return W.grid.at(p).find(b => { S.collide(d, b, r); return d.p !== p; }); };

// A ball of 0.13 on a grid of 0.3 starts outside. The floors of the hull are 6 cm and thicker, so nothing slips through
const C = 0.3, R = 0.13, [x0, y0, z0] = [-48, -1.6, 778], [nx, ny, nz] = [680, 100, 147], far = new Int32Array(nx * ny * nz).fill(-1), id = (i, j, k) => (k * ny + j) * nx + i, span = (a, b, n) => [max(0, floor(a / C)), min(n - 1, ceil(b / C))];
for (const b of boxes) {
  const c = cos(b.yaw || 0), s = sin(b.yaw || 0), ex = abs(c) * b.h[0] + abs(s) * b.h[2] + R, ez = abs(s) * b.h[0] + abs(c) * b.h[2] + R;
  const [i0, i1] = span(b.p[0] - ex - x0, b.p[0] + ex - x0, nx), [j0, j1] = span(b.p[1] - b.h[1] - R - y0, b.p[1] + b.h[1] + R - y0, ny), [k0, k1] = span(b.p[2] - ez - z0, b.p[2] + ez - z0, nz);
  for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) {
    const dx = x0 + (i + 0.5) * C - b.p[0], dz = z0 + (k + 0.5) * C - b.p[2], q = max(0, abs(c * dx - s * dz) - b.h[0]) ** 2 + max(0, abs(s * dx + c * dz) - b.h[2]) ** 2;
    if (q < R * R) for (let j = j0; j <= j1; j++) if (q + max(0, abs(y0 + (j + 0.5) * C - b.p[1]) - b.h[1]) ** 2 < R * R) far[id(i, j, k)] = -2;
  }
}
const queue = new Int32Array(far.length); let a = 0, e = 0;
const reach = (n, d) => { if (far[n] === -1) { far[n] = d; queue[e++] = n; } };
for (let j = 0; j < ny; j++) { for (let i = 0; i < nx; i++) { reach(id(i, j, 0), 0); reach(id(i, j, nz - 1), 0); } }
while (a < e) { const n = queue[a++], i = n % nx, j = floor(n / nx) % ny, k = floor(n / nx / ny), d = far[n] + 1; if (i) reach(n - 1, d); if (i < nx - 1) reach(n + 1, d); if (j) reach(n - nx, d); if (j < ny - 1) reach(n + nx, d); if (k) reach(n - nx * ny, d); if (k < nz - 1) reach(n + nx * ny, d); }
const out = (x, y, z) => { let best = Infinity; for (const u of [0, 0.3, -0.3]) for (const v of [0, 0.3]) for (const w of [0, 0.3, -0.3]) { const d = far[id(floor((x + u - x0) / C), floor((y + v - y0) / C), floor((z + w - z0) / C))]; if (d >= 0) best = min(best, d * C); } return best; };

const L0 = 0, L1 = 2.9, M = 5.8, D2 = 8.7, D3 = 11.6, SUN = 14.5;
const rooms = {
  'beach club': [-20, L0, 0], 'spa corridor': [3, L0, 0], whirlpool: [0, L0, -3], sauna: [-3, L0, -8], massage: [9, L0, -6], gym: [-1, L0, 7], garage: [28, L0, 0], stairs: [47.5, L0, 0], laundry: [50, L0, -9], 'wine cellar': [50, L0, 9], 'engine room': [70, L0, 0],
  mess: [68, L1, -5], cinema: [66, L1, 3], 'crew corridor': [88, L1, 0], saloon: [26, M, 0], dining: [66, M, -3], galley: [66, M, 4], 'guest corridor': [88, M, 0], 'sports lounge': [107, M, 0],
  club: [32, D2, 0], library: [70, D2, -3], games: [70, D2, 3], 'owner\'s suite': [92, D2, -3], lounge: [68, D3, -3], captain: [63, D3, 4], radio: [71, D3, 5], bridge: [87, D3, 0], 'sun deck': [50, SUN, 6],
};
for (const [name, [x, y, v]] of Object.entries(rooms)) { const d = out(x, y + 1.5, CZ + v); if (!(d < 90)) wrong.push(`${name}: ${d} m to the open`); }
// air inside the hull that is in no room: under the mess, beside the garage, in the bow
for (const [x, y, v] of [[110, 2, 0], [120, 3, 2], [135, 3, 0], [103, 1, 0], [90, 1, 0], [0, 4.2, 8], [-12, 3.6, 8]]) if (out(x, y, CZ + v) < Infinity) wrong.push(`a way into the hollow hull at ${say([x, y, v])}`);

// The solid hull follows the surface that is seen
const hull = shell.data.meshes; let loose = 0, faces = 0;
for (const m of hull) for (let i = 0; i < m.index.length; i += 3) { const p = [0, 1, 2].map(c => (m.position[m.index[i] * 3 + c] + m.position[m.index[i + 1] * 3 + c] + m.position[m.index[i + 2] * 3 + c]) / 3); if (p[1] < -1.2) continue; faces++; if (!touches(p, 0.42)) loose++; }
if (slowest > 8) wrong.push(`a chunk takes ${slowest.toFixed(1)} ms to build`);
assert(faces > 2000); if (loose > faces * 0.01) wrong.push(`${loose} of ${faces} hull faces have nothing solid within 0.42 m`);

// Places for the game
const { crates, cameras, ducks, people, walk } = A; assert(crates.length >= 10 && cameras.length >= 4 && ducks.length >= 6 && people.length >= 20 && people.length + A.walkers <= 32);
const free = (kind, p, balls) => { for (const [h, r] of balls) { const hit = touches([p[0], p[1] + h, p[2]], r); if (hit) return wrong.push(`${kind} at ${say(p)}: stuck in ${say([...hit.p, ...hit.h])}`); } }, on = (kind, p, r = 0.06) => touches(p.slice(0, 3), r) || wrong.push(`${kind} at ${say(p)}: in the air`);
for (const [kind, list, balls] of [['crate', crates, [[0.45, 0.4], [0.9, 0.4], [1.4, 0.4]]], ['duck', ducks, [[0.4, 0.35], [1, 0.35]]]]) for (const p of list) { on(kind, p); free(kind, p, balls); if (out(p[0], p[1] + 0.9, p[2]) === Infinity) wrong.push(`${kind} at ${say(p)}: out of reach`); }
for (const p of people) { if (p[3] === 'swim') continue; const low = ['sit', 'type', 'eat', 'chat', 'lie'].includes(p[3]); on('person', p, low ? 0.14 : 0.06); free('person', p, low ? [[0.45, 0.12], [0.7, 0.12]] : [[0.35, 0.2], [0.8, 0.2], [1.2, 0.2], [1.6, 0.2]]); }
for (const loop of walk) for (const p of loop) { on('walk', p, 0.1); free('walk', p, [[0.35, 0.24], [0.8, 0.24], [1.2, 0.24], [1.6, 0.24]]); }
for (const d of ducks) { const b = { p: [d[0], d[1] + 0.4, d[2]], v: [0, 0, 0] }; for (let t = 0; t < 200; t++) { b.v[1] -= 9.81 / 100; b.p = b.p.map((q, i) => q + b.v[i] / 100); for (const s of W.grid.at(b.p)) S.collide(b, s, 0.3); } if (abs(b.p[1] - d[1] - 0.3) > 0.15) wrong.push(`duck at ${say(d)} ends at ${say(b.p)}`); }

// Jet skis, a whole round of 130 s
const N = 1300, rides = [0, 1, 2, 3, 4].map(i => Array.from({ length: N + 1 }, (_, k) => A.skiAt(i, k / 10))); let near = Infinity, top = 0, high = 0;
rides.forEach((r, i) => {
  let spins = 0, flips = 0, sum = 0, moving = 0; const home = r.filter(p => p[6] < 0.05 && abs(p[0] + 42.9) < 0.5).length;
  for (let k = 0; k < N; k++) {
    const p = r[k], q = r[k + 1], v = hypot(q[0] - p[0], q[2] - p[2]) * 10; top = max(top, v); high = max(high, p[1]); if (v > 0.5) { sum += v; moving++; } if (v > 11) wrong.push(`jet ski ${i} leaps at ${k / 10} s`);
    if (p[7]) { spins += abs(q[3] - p[3]); flips += abs(q[4] - p[4]); }
    for (const [h, r2] of [[0.5, 0.55], [1.3, 0.5]]) if (touches([p[0], -1.6 + p[1] + h, CZ + p[2]], r2)) wrong.push(`jet ski ${i} hits the ship at ${k / 10} s, ${say(p.slice(0, 3))}`);
    for (let j = 0; j < i; j++) near = min(near, hypot(p[0] - rides[j][k][0], p[2] - rides[j][k][2]));
  }
  if (!(home > 50)) wrong.push(`jet ski ${i} is only ${home / 10} s at the dock`); if (!(sum / moving > 6 && sum / moving < 8.5)) wrong.push(`jet ski ${i} goes ${(sum / moving).toFixed(1)} m/s`); if (spins < 2 * PI || flips < 2 * PI) wrong.push(`jet ski ${i} does no tricks`);
});
if (near < 2.5) wrong.push(`two jet skis come within ${near.toFixed(1)} m`); if (top > 10.2) wrong.push(`a jet ski goes ${top.toFixed(1)} m/s`); if (!(high > 1)) wrong.push('the jumps are flat');

// Both shots go through the middle of a ring from above
let shots = 0; for (let t = 0, last = A.ballAt(0); t < 24; t += 0.01) { const b = A.ballAt(t); if (last[1] > 3.05 && b[1] <= 3.05 && hypot(abs(b[0]) - 7.39, b[2]) < 0.1) shots++; if (hypot(...b.map((v, i) => v - last[i])) > 0.16) wrong.push(`the ball jumps at ${t.toFixed(2)} s`); last = b; }
if (shots !== 2) wrong.push(`${shots} shots go in`);
assert(!wrong.length, wrong.slice(0, 40).join('\n'));
console.log(`liner ok: ${mine.length} chunks, slowest ${slowest.toFixed(1)} ms, ${boxes.length} solids, ${loose} of ${faces} hull faces bare, longest way out ${max(...Object.values(rooms).map(([x, y, v]) => out(x, y + 1.5, CZ + v))).toFixed(0)} m, jet skis up to ${top.toFixed(1)} m/s and ${near.toFixed(1)} m apart`);
