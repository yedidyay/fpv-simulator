const assert = require('node:assert');
const S = require('./sim.js'), W = require('./world.js'), old = W.chunks.length;
require('./harbour.js');
W.chunks.filter(c => c.z > 300).forEach(W.load);
const mine = W.chunks.slice(old), boxes = mine.flatMap(c => c.data.boxes), { cos, sin, abs, max, min, floor, hypot, ceil } = Math;
const say = p => p.map(v => typeof v === 'number' ? +v.toFixed(2) : v).join(', ');

for (const c of mine) {
  for (const row of [...c.data.bricks, ...c.data.glass, ...c.data.marks]) assert(row[1] < W.LAYERS.length + 2 && row.slice(2).every(Number.isFinite), `bad piece ${row} at ${c.x},${c.z}`);
  for (const b of c.data.boxes) assert(Object.values(b).flat().every(v => typeof v !== 'number' || Number.isFinite(v)), `bad solid at ${c.x},${c.z}`);
}

// Flying: a ball of radius r fits all along the line
const touches = (p, r) => { const d = { p, v: [0, 0, 0] }; return W.grid.at(p).find(b => { S.collide(d, b, r); return d.p !== p; }); };
function way(name, points, r = 0.25) {
  for (let i = 0; i + 1 < points.length; i++) {
    const [a, b] = [points[i], points[i + 1]], n = ceil(hypot(...a.map((v, k) => v - b[k])) / 0.1);
    for (let j = 0; j <= n; j++) { const p = a.map((v, k) => v + (b[k] - v) * j / n), hit = touches(p, r); assert(!hit, `${name}: blocked at ${say(p)} by ${hit && say([...hit.p, ...hit.h])}`); }
  }
}
way('up the gangway, across the ship and out', [[55.6, 1.7, 422.7], [44.4, 7.4, 422.7], [43.4, 7.3, 423.2], [43.4, 7.2, 425.2], [38, 7.1, 425.2], [38, 7.1, 446.5]]);
way('through the windows of the bridge', [[25, 21.9, 430.4], [36.2, 21.9, 430.2], [38, 21.9, 430], [38, 21.9, 440], [36.2, 21.9, 440], [25, 21.9, 440]]);
way('down the funnel into the engine room', [[48.7, 28, 435], [48.7, -4.5, 435]]);
way('along the hall', [[90, 3, 361], [126, 3, 361], [126, 3, 372]]);
way('across the hall', [[97.4, 1.4, 337], [97.4, 1.4, 346], [99, 2, 361], [104, 2, 361], [104, 2, 372]]);
way('through the roof of the hall', [[121.5, 13, 360.5], [121.5, 2, 360.5]]);
way('through the office', [[69.2, 1.3, 346], [69.2, 1.3, 340], [62, 1.3, 340]]);
way('through the containers', [[80, 1.7, 385], [92, 1.7, 385]]);
way('through the container across', [[172, 1.7, 340], [172, 1.7, 352]]);

// Everywhere: from each spot in the air there is a way out, for a ball of 0.15 on a grid of 1/3 (walls are thicker than 1/3 - 2 x 0.15)
const C = 1 / 3, R = 0.15;
function flood([x0, x1, y0, y1, z0, z1], seeds) {
  const nx = ceil((x1 - x0) / C), ny = ceil((y1 - y0) / C), nz = ceil((z1 - z0) / C), far = new Int32Array(nx * ny * nz).fill(-1), id = (i, j, k) => (k * ny + j) * nx + i, span = (a, b, n) => [max(0, floor(a / C)), min(n - 1, ceil(b / C))];
  for (const b of boxes) {
    const c = cos(b.yaw || 0), s = sin(b.yaw || 0), ex = abs(c) * b.h[0] + abs(s) * b.h[2] + R, ez = abs(s) * b.h[0] + abs(c) * b.h[2] + R;
    const [i0, i1] = span(b.p[0] - ex - x0, b.p[0] + ex - x0, nx), [j0, j1] = span(b.p[1] - b.h[1] - R - y0, b.p[1] + b.h[1] + R - y0, ny), [k0, k1] = span(b.p[2] - ez - z0, b.p[2] + ez - z0, nz);
    for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) {
      const dx = x0 + (i + 0.5) * C - b.p[0], dz = z0 + (k + 0.5) * C - b.p[2], q = max(0, abs(c * dx - s * dz) - b.h[0]) ** 2 + max(0, abs(s * dx + c * dz) - b.h[2]) ** 2;
      if (q < R * R) for (let j = j0; j <= j1; j++) if (q + max(0, abs(y0 + (j + 0.5) * C - b.p[1]) - b.h[1]) ** 2 < R * R) far[id(i, j, k)] = -2;
    }
  }
  for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
    const x = x0 + (i + 0.5) * C, z = z0 + (k + 0.5) * C, d = W.dry.find(d => abs(x - d.x) < d.w && abs(z - d.z) < d.l), low = (d ? d.lo : z < 424 ? 0.05 : -1.6) + R;
    for (let j = 0; j < ny && y0 + (j + 0.5) * C < low; j++) far[id(i, j, k)] = -2;
  }
  const queue = new Int32Array(far.length), at = (x, y, z) => id(floor((x - x0) / C), floor((y - y0) / C), floor((z - z0) / C)); let a = 0, e = 0;
  const seed = n => { if (far[n] === -1) { far[n] = 0; queue[e++] = n; } };
  if (seeds) seeds.forEach(p => seed(at(...p))); else for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i += !k || k === nz - 1 || j === ny - 1 ? 1 : nx - 1) seed(id(i, j, k)); // from outside
  const go = (n, o) => { if (far[o] === -1) { far[o] = far[n] + 1; queue[e++] = o; } };
  while (a < e) {
    const n = queue[a++], i = n % nx, m = n / nx | 0, j = m % ny, k = m / ny | 0;
    if (i) go(n, n - 1); if (i < nx - 1) go(n, n + 1); if (j) go(n, n - nx); if (j < ny - 1) go(n, n + nx); if (k) go(n, n - nx * ny); if (k < nz - 1) go(n, n + nx * ny);
  }
  const where = n => [x0 + (n % nx + 0.5) * C, y0 + (floor(n / nx) % ny + 0.5) * C, z0 + (floor(n / nx / ny) + 0.5) * C];
  // the shortest way out from about (x, y, z), in metres; Infinity when there is none
  const out = (x, y, z) => { let best = Infinity; for (const u of [0, 0.25, -0.25]) for (const v of [0, 0.25, 0.5]) for (const w of [0, 0.25, -0.25]) { const d = far[at(x + u, y + v, z + w)]; if (d >= 0) best = min(best, d * C); } return best; };
  return { far, where, out, inside: ([x, y, z]) => x > x0 + 1 && x < x1 - 1 && y < y1 - 2 && z > z0 + 1 && z < z1 - 1 };
}
const inHull = x => x > -30 && x < -11.5 || x > 9 && x < 27.5 || x > 29 && x < 51, regions = [];
for (const [name, size, longest] of [['the ship', [-82, 66, -6, 28, 420, 450], 50], ['the hall, the office, the gate', [40, 192, 0, 10, 325, 396], 45], ['the containers', [-134, 42, 0, 12, 338, 396], 30]]) {
  const f = flood(size); regions.push(f);
  for (let n = 0; n < f.far.length; n++) { const d = f.far[n]; if (d === -1 || d * C > longest) { const p = f.where(n); assert(name === 'the ship' && p[1] < 7 && !inHull(p[0]), `${name}: ${d < 0 ? 'no way' : d * C + ' m'} out from ${say(p)}`); } } // the ends of the hull and the holds under the hatches are closed
}
// The stairs join all six decks: here the windows do not count
const block = flood([30.25, 45.75, 5.8, 23, 426.25, 443.75], [[38, 7, 435]]);
for (let k = 0; k < 6; k++) for (const [x, z] of [[38, 430], [38, 440], [33.6, 430.4]]) assert(block.out(x, 7.2 + 2.9 * k, z) < 60, `deck ${k}: ${x},${z} not reached by the stairs`);

// Places for targets and people
const { people, crates, cameras, ducks } = W.harbourSpots, SITS = ['sit', 'type', 'eat'], wrong = [], carried = (x, y, z) => z < 420 && abs(y - 0.05) < 0.02 || touches([x, y, z], 0.06);
const check = (name, [x, y, z], balls) => {
  for (const [u, r, a = 0] of balls) for (const [i, k] of a ? [[-a, -a], [-a, a], [a, -a], [a, a]] : [[0, 0]]) { const hit = touches([x + i, y + u, z + k], r); if (hit) wrong.push(`${name}: stuck in ${say([...hit.p, ...hit.h])}`); }
  if (!carried(x, y, z)) wrong.push(`${name}: in the air`);
  for (const f of regions) if (f.inside([x, y, z]) && !(f.out(x, y + 0.9, z) < 50)) wrong.push(`${name}: out of reach`);
};
assert(people.length >= 30 && crates.length >= 12 && cameras.length >= 12 && ducks.length >= 12);
people.forEach(([x, y, z, does, heading], i) => {
  const name = `${does} at ${say([x, y, z])}`, sits = SITS.includes(does);
  if (!Number.isFinite(heading) || !sits && !['stand', 'work', 'phone', 'cook'].includes(does)) wrong.push(`${name}: ${heading}`);
  check(name, [x, y, z], sits ? [[0.45, 0.2], [0.8, 0.2]] : [[0.5, 0.2], [1.5, 0.2]]);
  if (people.some((q, j) => j < i && hypot(q[0] - x, q[1] - y, q[2] - z) < 0.6)) wrong.push(`${name}: on top of somebody`);
});
for (const p of crates) check(`crate at ${say(p)}`, p, [[0.4, 0.23, 0.12], [0.9, 0.23, 0.12], [1.55, 0.23, 0.12]]);
for (const p of ducks) { check(`duck at ${say(p)}`, p, [[0.4, 0.34]]); if (p[1] < 0) wrong.push(`duck at ${say(p)}: below the sea`); }

// Forklifts and speedboats: nothing on their way, nobody through anybody
const HALF = { forklift: [0.6, 1.3], speedboat: [1.1, 3.2] }, ROUTES = { forklift: W.quayRoutes, speedboat: W.seaRoutes };
const corners = (p, h, [w, l]) => [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([a, b]) => [p[0] + cos(h) * a * w + sin(h) * b * l, p[2] - sin(h) * a * w + cos(h) * b * l]);
const over = (a, b) => [a, b].every(q => [0, 1].every(i => { const n = [q[i + 1][1] - q[i][1], q[i][0] - q[i + 1][0]], [e, f] = [a, b].map(s => s.map(p => p[0] * n[0] + p[1] * n[1])); return max(...e) > min(...f) && max(...f) > min(...e); }));
assert(W.quayRoutes.length === 4);
for (const [kind, routes] of Object.entries(ROUTES)) for (const route of routes) route.forEach((a, i) => {
  const b = route[(i + 3) % route.length], me = corners(a, Math.atan2(b[0] - a[0], b[2] - a[2]), HALF[kind].map(v => v + 0.15));
  for (const o of boxes) if (abs(o.p[0] - a[0]) < o.h[0] + o.h[2] + 4 && abs(o.p[2] - a[2]) < o.h[0] + o.h[2] + 4 && o.p[1] + o.h[1] > a[1] + 0.12 && o.p[1] - o.h[1] < a[1] + 2.1 && over(me, corners(o.p, o.yaw || 0, [o.h[0], o.h[2]]))) wrong.push(`${kind} at ${say(a)} runs into ${say([...o.p, ...o.h])}`);
  if (kind === 'forklift') for (const p of [...people, ...crates, ...ducks]) if (abs(p[1] - a[1]) < 2 && hypot(p[0] - a[0], p[2] - a[2]) < 1.2) wrong.push(`${say(p)} stands on a forklift's way`);
});
// The outer walls of the ship's deckhouse have no gaps on any deck, in the picture and in the solids (the one to the beach, x 30, was missing): only windows, which have a frame, and the doors at x 38
const outside = mine.filter(c => !c.far && !c.indoor), [bricks, panes, solids] = ['bricks', 'glass', 'boxes'].map(k => outside.flatMap(c => c.data[k])), spans = (v, b, i) => abs(v - b[i]) < b[i + 3] / 2 + 1e-3;
const frames = bricks.filter(b => b[0] === 'frame').map(([, , , x, y, z, w, h, l, , yaw]) => abs(sin(yaw)) > 0.5 ? [x, y, z, l, h, w] : [x, y, z, w, h, l]), plates = [...bricks.filter(b => b[0] === 'box'), ...panes].map(b => b.slice(3, 9)), walls = solids.map(b => [...b.p, ...b.h.map(v => v * 2)]);
for (const [side, axis, at, a, b] of [['beach', 0, 30.1, 426.3, 443.7], ['stern', 0, 45.9, 426.3, 443.7], ['north', 2, 426.1, 30.3, 45.7], ['south', 2, 443.9, 30.3, 45.7]]) {
  const along = 2 - axis, [open, seen, felt] = [frames, plates, walls].map(l => l.filter(b => spans(at, b, axis)));
  for (let k = 0; k < 6; k++) {
    const gaps = []; for (let v = k === 5 && axis ? 35.1 : a; v < b; v += 0.2) for (let up = 0.1; up < 2.7; up += 0.2) {
      const y = 5.8 + k * 2.9 + up, there = l => l.some(b => spans(v, b, along) && spans(y, b, 1));
      if (!(axis && abs(v - 38) < 0.62 && up < 2.12) && !there(open) && !(there(seen) && there(felt))) gaps.push(axis ? [v, y, at] : [at, y, v]);
    }
    if (gaps.length) wrong.push(`deckhouse, ${side} wall, deck ${k}: ${gaps.length} gaps, such as ${say(gaps[0])}`);
  }
}
// as index.html puts them on their routes
const cars = [], drive = (kind, route, at, pace, red = false) => cars.push(Object.assign(S.newCar(route, route.length * at, pace, red), { kind }));
W.quayRoutes.forEach((route, i) => drive('forklift', route, 0.3, 2.6 + i % 3 * 0.4));
W.seaRoutes.forEach((route, i) => { if (i % 2) for (const at of [0.1, 0.6]) drive('speedboat', route, at, 5 + (i >> 1) % 3 * 0.75); else drive('speedboat', route, i / 8, 7, true); });
const stopped = cars.map(() => 0);
for (let t = 0; t < 240; t += 0.05) {
  S.stepCars(cars, 0.05, [0, 0, 0], []);
  cars.forEach((a, i) => { stopped[i] = a.speed < 0.2 ? stopped[i] + 0.05 : 0; if (stopped[i] > 20) wrong.push(`${a.kind} ${i} is stuck at ${say(a.p)}`); for (const b of cars.slice(0, i)) if (a.kind === b.kind && hypot(a.p[0] - b.p[0], a.p[2] - b.p[2]) < 7 && over(corners(a.p, a.heading, HALF[a.kind]), corners(b.p, b.heading, HALF[b.kind]))) wrong.push(`${a.kind}s ${i} through each other at ${say(a.p)}`); });
}
assert(!wrong.length, [...new Set(wrong)].slice(0, 30).join('\n'));
console.log(`harbour ok: ${mine.length} chunks, ${boxes.length} solids, ${people.length} people, ${crates.length} crates, ${cameras.length} cameras, ${ducks.length} ducks`);
