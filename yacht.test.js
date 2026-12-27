// The yacht at the quay: loads, can be flown through from end to end, and there is a way out of every corner
const assert = require('node:assert');
const S = require('./sim.js'), W = require('./world.js'), old = W.chunks.length;
require('./harbour.js');
const mine = W.chunks.slice(old), { abs, max, min, floor, ceil, hypot, cos, sin } = Math; mine.forEach(W.load);
const yacht = mine.filter(c => c.x > 104 && c.x < 131 && c.z > 423.5 && c.z < 427.5 && c.y < 12), boxes = mine.flatMap(c => c.data.boxes).filter(b => abs(b.p[0] - 120) < 24 && b.p[2] > 414 && b.p[2] < 434);
const say = p => p.map(v => typeof v === 'number' ? +v.toFixed(2) : v).join(', '), L = -2.2, M = 0.7, U = 3.6, D = 6.5, Z = 425.4;
assert(yacht.filter(c => c.indoor).length === 4 && yacht.length >= 6);
for (const c of yacht) {
  for (const row of [...c.data.bricks, ...c.data.glass]) assert(row[1] < W.LAYERS.length + 2 && row.slice(2).every(Number.isFinite), `bad piece ${row}`);
  for (const b of c.data.boxes) assert(Object.values(b).flat().every(v => typeof v !== 'number' || Number.isFinite(v)), 'bad solid');
  for (const m of c.data.meshes) assert(m.position.every(Number.isFinite) && m.index.every(i => i < m.position.length / 3), 'bad surface');
}
const touches = (p, r) => { const d = { p, v: [0, 0, 0] }; return W.grid.at(p).find(b => { S.collide(d, b, r); return d.p !== p; }); }, wrong = [];
function way(name, points, r = 0.15) {
  for (let i = 0; i + 1 < points.length; i++) {
    const [a, b] = [points[i], points[i + 1]], n = ceil(hypot(...a.map((v, k) => v - b[k])) / 0.1);
    for (let j = 0; j <= n; j++) { const p = a.map((v, k) => v + (b[k] - v) * j / n), hit = touches(p, r); if (hit) { wrong.push(`${name}: blocked at ${say(p)} by ${say([...hit.p, ...hit.h])}`); return; } }
  }
}
way('stern, engine room, corridor, owner\'s cabin, balcony', [[99, -0.4, Z], [104, -0.4, Z], [106, -0.8, Z], [111, -0.9, Z], [114.3, -0.9, Z], [114.3, -0.7, Z + 1.2], [114.3, -0.55, Z + 6]]);
way('corridor, guest cabin, crew cabin, hatch', [[111, -0.9, Z], [117, -0.9, Z], [122.95, -0.9, Z - 0.08], [125, -0.9, Z - 0.08], [127, -0.9, Z], [130.5, -0.9, Z], [130.5, 4, Z]]);
way('cabins on the north side', [[113.4, -0.9, Z], [113.4, -0.9, Z - 2.5], [113.4, -0.9, Z], [118, -0.9, Z], [118, -0.9, Z - 1.2]]);
way('stern, saloon, galley, side deck', [[100, 2.5, Z], [107, 2.5, Z], [111, 1.9, Z], [116, 2.4, Z - 0.6], [119.7, 2.1, Z - 0.3], [122.95, 1.9, Z - 0.4], [125.2, 1.9, Z - 0.6], [125.2, 1.9, Z - 3.6], [125.2, 2.6, Z - 3.8], [125.2, 2.6, Z - 6]]);
way('up all the stairs', [[119, -0.9, Z + 2.26], [121.2, 0.6, Z + 2.26], [122.4, 1.2, Z + 2], [122.4, 1.4, Z + 1.04], [119.2, 2, Z + 1.04]]);
way('upper deck to the wheelhouse and out of its door', [[106, 5, Z + 1.2], [109, 5, Z + 1.4], [113, 4.9, Z], [119.8, 4.9, Z - 0.2], [122.95, 4.8, Z - 0.25], [124.3, 5.2, Z - 0.3], [124.3, 4.8, Z + 6]]);
way('gangway', [[120, 1.5, 418], [120, 1.7, 421.9], [118, 2.2, 421.9], [118, 2.2, Z - 1]]);

// A ball of 0.15 on a grid of 0.2 starts outside; whatever it cannot reach has no way out
const C = 0.2, R = 0.15, [x0, y0, z0] = [100, -3, 419.6], [nx, ny, nz] = [200, 70, 59], id = (i, j, k) => (k * ny + j) * nx + i, far = new Int32Array(nx * ny * nz).fill(-1), span = (a, b, n) => [max(0, floor(a / C)), min(n - 1, ceil(b / C))];
for (const b of boxes) {
  const c = cos(b.yaw || 0), s = sin(b.yaw || 0), ex = abs(c) * b.h[0] + abs(s) * b.h[2] + R, ez = abs(s) * b.h[0] + abs(c) * b.h[2] + R;
  const [i0, i1] = span(b.p[0] - ex - x0, b.p[0] + ex - x0, nx), [j0, j1] = span(b.p[1] - b.h[1] - R - y0, b.p[1] + b.h[1] + R - y0, ny), [k0, k1] = span(b.p[2] - ez - z0, b.p[2] + ez - z0, nz);
  for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) {
    const dx = x0 + (i + 0.5) * C - b.p[0], dz = z0 + (k + 0.5) * C - b.p[2], q = max(0, abs(c * dx - s * dz) - b.h[0]) ** 2 + max(0, abs(s * dx + c * dz) - b.h[2]) ** 2;
    for (let j = j0; j <= j1; j++) if (q + max(0, abs(y0 + (j + 0.5) * C - b.p[1]) - b.h[1]) ** 2 < R * R) far[id(i, j, k)] = -2;
  }
}
for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
  const x = x0 + (i + 0.5) * C, z = z0 + (k + 0.5) * C, d = W.dry.find(d => abs(x - d.x) < d.w && abs(z - d.z) < d.l), low = (d ? d.lo : -1.6) + R;
  for (let j = 0; j < ny && y0 + (j + 0.5) * C < low; j++) far[id(i, j, k)] = -2;
}
const queue = new Int32Array(far.length); let a = 0, e = 0;
const reach = (n, d) => { if (far[n] === -1) { far[n] = d; queue[e++] = n; } }, cell = (x, y, z) => id(floor((x - x0) / C), floor((y - y0) / C), floor((z - z0) / C)), where = n => [x0 + (n % nx + 0.5) * C, y0 + (floor(n / nx) % ny + 0.5) * C, z0 + (floor(n / nx / ny) + 0.5) * C];
for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i += !k || k === nz - 1 || j === ny - 1 ? 1 : nx - 1) reach(id(i, j, k), 0);
while (a < e) { const n = queue[a++], i = n % nx, j = floor(n / nx) % ny, k = floor(n / nx / ny), d = far[n] + 1; if (i) reach(n - 1, d); if (i < nx - 1) reach(n + 1, d); if (j) reach(n - nx, d); if (j < ny - 1) reach(n + nx, d); if (k) reach(n - nx * ny, d); if (k < nz - 1) reach(n + nx * ny, d); }
const out = (x, y, z) => { let best = Infinity; for (const u of [0, 0.2, -0.2]) for (const v of [0, 0.2, 0.4]) for (const w of [0, 0.2, -0.2]) { const d = far[cell(x + u, y + v, z + w)]; if (d >= 0) best = min(best, d * C); } return best; };
const shut = []; far.forEach((d, n) => { const [x, y, z] = where(n); if (d === -1 && !(x > 132 || x > 123 && y < 0.6 && abs(z - Z) > 3.3)) shut.push([x, y, z]); }); // the bow has closed spaces behind the walls of the cabins
if (shut.length) wrong.push(`${shut.length} cells of air without a way out, such as ${shut.filter((_, i) => i % ceil(shut.length / 12) === 0).map(say).join(' | ')}`);
const rooms = { 'engine room': [109, L, Z], corridor: [112.5, L, Z], 'owner\'s cabin': [115, L, Z + 1.3], 'owner\'s bathroom': [112.4, L, Z + 1.6], 'twin cabin': [113, L, Z - 1.8], bathroom: [116, L, Z - 1.6], 'double cabin': [118.6, L, Z - 1.3], pantry: [121.4, L, Z - 2], lobby: [118.5, L, Z + 1.8], 'guest cabin': [124.6, L, Z - 0.4], 'guest bathroom': [124.3, L, Z + 1.7], 'crew cabin': [129.5, L, Z], saloon: [115, M, Z], toilet: [121.6, M, Z - 1.8], galley: [124.6, M, Z - 1], 'sky lounge': [116, U, Z], 'captain\'s cabin': [121.4, U, Z - 1.8], wheelhouse: [124, U, Z], 'sun deck': [118, D, Z] };
for (const [name, [x, y, z]] of Object.entries(rooms)) { const d = out(x, y + 1, z); if (!(d < 25)) wrong.push(`${name}: ${d} m to the open`); }

// Places for the game
const { crates, ducks, people } = W.yachtSpots; assert(crates.length === 2 && ducks.length === 1 && people.length === 4);
for (const [kind, list, balls] of [['crate', crates, [[0.4, 0.3], [0.9, 0.3], [1.55, 0.25]]], ['duck', ducks, [[0.4, 0.34]]], ['person', people, null]]) for (const p of list) {
  const [x, y, z, does] = p; for (const [u, r] of balls ?? (does === 'sit' ? [[0.45, 0.2], [0.8, 0.2]] : [[0.5, 0.2], [1.5, 0.2]])) { const hit = touches([x, y + u, z], r); if (hit) wrong.push(`${kind} at ${say(p)}: stuck in ${say([...hit.p, ...hit.h])}`); }
  if (!touches([x, y, z], 0.06)) wrong.push(`${kind} at ${say(p)}: in the air`); if (!(out(x, y + 0.9, z) < 25)) wrong.push(`${kind} at ${say(p)}: out of reach`);
  assert(W.harbourSpots[{ crate: 'crates', duck: 'ducks', person: 'people' }[kind]].includes(p));
}
assert(!wrong.length, wrong.join('\n'));
console.log(`yacht ok: ${yacht.length} chunks, ${yacht.flatMap(c => c.data.boxes).length} solids, longest way out ${max(...Object.values(rooms).map(([x, y, z]) => out(x, y + 1, z))).toFixed(1)} m`);
