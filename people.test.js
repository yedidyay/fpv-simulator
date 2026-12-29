const assert = require('node:assert');
const fs = require('node:fs');
const S = require('./sim.js');
const W = require('./world.js');
for (const f of ['./harbour.js', './beach.js', ...(process.env.AREAS?.split(',') ?? [])]) if (fs.existsSync(__dirname + '/' + f)) require(f);
const People = require('./people.js');

// A view that draws nothing but keeps what would be drawn
const drawn = [], attribute = n => ({ setUsage() {}, array: new Float32Array(n) });
const view = {
  THREE: { Color: class {}, Object3D: class { position = { set(...at) { this.at = at; } }; } }, camera: { matrixWorld: { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 50, 3, 60, 1] } },
  crowd(rows, room) { const mesh = { rows, room, count: 0, instanceMatrix: attribute(16 * room), instanceColor: attribute(3 * room), setColorAt() {} }; drawn.push(mesh); return mesh; },
};
const hull = (x, z) => W.dry?.find(d => Math.abs(x - d.x) < d.w && Math.abs(z - d.z) < d.l);
const crowd = People.create(W, view, { floorAt: (x, z) => hull(x, z)?.lo ?? W.floor(x, z) }), { list, targets } = crowd;
assert(targets.every(t => Math.hypot(t.mesh.position.at[0] - t.person.at[0], t.mesh.position.at[2] - t.person.at[2]) < 0.01), 'every mark is on its person before the first step');
W.chunks.forEach(W.load);

const dist = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]);
const touches = ([x, y, z], up, r) => { const at = [x, y + up, z], d = { p: at, v: [0, 0, 0] }; return W.grid.at(at).find(b => { S.collide(d, b, r); return d.p !== at; }) || W.rock?.(...at) < r; };
const covers = (b, x, z) => { const c = Math.cos(b.yaw), s = Math.sin(b.yaw), dx = x - b.p[0], dz = z - b.p[2]; return Math.abs(c * dx - s * dz) < b.h[0] + 0.01 && Math.abs(s * dx + c * dz) < b.h[2] + 0.01; };
const under = ([x, y, z], up = 0.4) => Math.max(hull(x, z)?.lo ?? W.floor(x, z), ...W.grid.at([x, y + 0.2, z]).filter(b => covers(b, x, z)).map(b => b.p[1] + b.h[1]).filter(top => top < y + up)); // height of what is below somebody
const block = v => Math.floor(v / 20), homes = new Map(); // houses by area
for (const h of W.shelters) if (h.rooms) for (let x = block(h.x - h.w); x <= block(h.x + h.w); x++) for (let z = block(h.z - h.l); z <= block(h.z + h.l); z++) homes.set(x + ',' + z, [...homes.get(x + ',' + z) ?? [], h]);
const inHouse = p => !!homes.get(block(p.at[0]) + ',' + block(p.at[2]))?.some(h => Math.abs(p.at[0] - h.x) < h.w && Math.abs(p.at[2] - h.z) < h.l);
const upright = p => !p.swims && (p.way || !['sit', 'eat', 'type', 'chat', 'lie'].includes(p.act));
const describe = p => `${p.group} ${p.id} (${p.mode}, ${p.way ? 'on the way' : p.act}) at ${p.at.map(v => v.toFixed(2))}`;
const onRoad = ([x, y, z]) => W.ROADS.some(r => { const [t, across] = r.axis === 'x' ? [x, z] : [z, x]; return t > r.from && t < r.to && Math.abs(across - r.at) < W.LANE - 0.1 && Math.abs(y - W.roadHeight(r.axis, r.at, t)) < 1; });

// Is there really a chair, sofa or bed under somebody? In the drawn furniture, as chairs do not collide
const furniture = new Map(), cell = (x, z) => Math.round(x) + ',' + Math.round(z);
for (const c of W.chunks) if (c.indoor) for (const b of c.data.bricks) if (b[6] < 3 && b[8] < 3) { const key = cell(b[3], b[5]); if (!furniture.has(key)) furniture.set(key, []); furniture.get(key).push(b); }
const hasSeat = ({ at: [x, y, z], seat }) => [-1, 0, 1].some(i => [-1, 0, 1].some(k => furniture.get(cell(x + i, z + k))?.some(b => Math.abs(b[4] + b[7] / 2 - y - seat) < 0.07 && Math.min(b[6], b[8]) > 0.3 && covers({ p: [b[3], 0, b[5]], h: [b[6] / 2, 0, b[8] / 2], yaw: b[10] }, x, z))));
const wrong = new Map(), note = (what, p) => { if (!wrong.has(what)) wrong.set(what, []); wrong.get(what).push(describe(p)); };
function check(who = list) {
  for (const p of who) {
    if (!p.at.every(Number.isFinite)) note('nowhere', p);
    if (upright(p)) {
      if (touches(p.at, 1.25, 0.14) || !inHouse(p) && p.group !== 'harbour' && p.v > 0 && p.leg < (p.way?.length ?? 0) - 1 && p.leg > 2 && touches(p.at, 0.7, 0.14)) note('in something solid', p);
      if (Math.abs(under(p.at) - p.at[1]) > 0.32 && !(p.at[1] > 0.2 && inHouse(p) && p.way) && !(p.base && dist(p.at, p.base.at) < 1.6)) note('not on the ground', p); // stairs are a slope for them, and they climb off their loungers
      if (p.then) {
        if (onRoad(p.at) && !crowd.crossing.includes(p.at)) note('flees over the road and the cars do not know', p);
        if (!hull(p.at[0], p.at[2]) && !(p.base?.at[1] < -1.4) && (p.at[1] < -1.55 || p.at[1] < 0.3 && W.inLake(p.at[0], p.at[2], 0) || W.RIVER?.wet(p.at[0], p.at[1] - 0.1, p.at[2]))) note('flees into the water', p);
      }
    }
  }
}

// ---- Who there is ----
assert(list.length >= 500 && list.length < 700, `${list.length} people`);
assert.equal(targets.length, 80);
assert(targets.length / list.length > 0.12 && targets.length / list.length < 0.18, 'about 15% are marked');
const isRed = hex => (hex >> 16) > 150 && (hex >> 8 & 255) < 70 && (hex & 255) < 70;
for (const p of list) assert.equal(isRed(p.wear.top) && isRed(p.wear.hat), !!p.mark, `${describe(p)} wears ${p.wear.top.toString(16)}`);
for (const p of list) if (!p.mark) assert(!Object.values(p.wear).some(isRed), 'nobody else wears red');
check();
assert.equal(wrong.size, 0, 'at the start: ' + [...wrong].map(([k, l]) => `${k}: ${l.length}, ${l.slice(0, 6).join('; ')}`).join(' | '));

// ---- Ten minutes of an ordinary day ----
const DT = 0.1, camera = view.camera.matrixWorld.elements, sure = new Map(), high = { p: [0, 600, 0] }, roadTime = new Map(), did = new Map(), begin = list.map(p => [...p.at]), moved = list.map(() => 0), quick = list.map(() => 0);
let last = list.map(p => [...p.at]), spent = 0;
for (let i = 1; i <= 6000; i++) {
  camera[13] = i % 10 ? 900 : 3; // drawn once a second is enough here
  const t = performance.now(); crowd.step(DT, high, 20); spent += performance.now() - t;
  if (i % 10) continue;
  check();
  list.forEach((p, k) => {
    const d = dist(p.at, last[k]); moved[k] += d; quick[k] = Math.max(quick[k], d); last[k] = [...p.at];
    if (!did.has(p)) did.set(p, new Set()); did.get(p).add(p.way ? 'walk' : p.act);
    const on = onRoad(p.at); roadTime.set(p, on ? (roadTime.get(p) ?? 0) + 1 : 0);
    if (roadTime.get(p) > 12) note('stays on the road', p);
    if (on && !crowd.crossing.includes(p.at)) note('on the road and the cars do not know', p);
    if (p.spot?.room && !p.way && p.seat && sure.get(p.spot) !== p.seat) if (hasSeat(p)) sure.set(p.spot, p.seat); else note('sits on air: ' + p.act + ' ' + (p.spot.room?.kind ?? 'bench'), p);
  });
}
assert.equal(wrong.size, 0, 'during the day: ' + [...wrong].map(([k, l]) => `${k}: ${l.length}, ${l.filter((_, i) => i % Math.ceil(l.length / 5) === 0).join('; ')}`).join(' | '));
assert(Math.max(...quick) < 5.4 && list.every(p => p.v < 3.3), `nobody is faster than a jogger: ${Math.max(...quick)}`); // far away they move every 0.8 s, so one second can hold two moves
const walkers = list.filter(p => !p.base), lazy = walkers.filter((p, k) => did.get(p).size < 2);
assert(lazy.length < walkers.length * 0.05, `${lazy.length} do the same thing all day: ${lazy.slice(0, 3).map(describe)}`);
const everything = new Set([...did.values()].flatMap(s => [...s]));
for (const act of ['walk', 'talk', 'phone', 'wave', 'sit', 'lie', 'cook', 'eat', 'type', 'wait', 'stand']) assert(everything.has(act), `somebody does: ${act}`);

// ---- The drone comes: they look, duck, run, hide where it cannot see them, and get over it ----
let ticks = 0;
const run = (seconds, drone, dt = 0.1) => { for (let t = 0; t < seconds; t += dt) { camera[13] = ++ticks % 10 ? 900 : 3; crowd.step(dt, { p: drone() }, 22); if (ticks % 3 === 0) check(ticks % 60 ? list.filter(p => p.then || p.mode !== 'calm') : list); } };
const through = (b, a, c) => { // does the line from a to c go through the box?
  const co = Math.cos(b.yaw), si = Math.sin(b.yaw), own = v => { const x = v[0] - b.p[0], z = v[2] - b.p[2]; return [co * x - si * z, v[1] - b.p[1], si * x + co * z]; }, p = own(a), q = own(c); let lo = 0, hi = 1;
  for (let i = 0; i < 3; i++) { const d = q[i] - p[i] || 1e-9, u = (-b.h[i] - p[i]) / d, v = (b.h[i] - p[i]) / d; lo = Math.max(lo, Math.min(u, v)); hi = Math.min(hi, Math.max(u, v)); }
  return lo < hi;
};
const sees = (from, [x, y, z]) => { const to = [x, y + 0.7, z], n = Math.ceil(Math.hypot(...to.map((v, i) => v - from[i])) / 2); return !Array.from({ length: n + 1 }, (_, i) => to.map((v, k) => v + (from[k] - v) * i / n)).some(at => W.grid.at(at).some(b => through(b, to, from)) || W.rock?.(...at) < 0); };
const kerb = p => { // the drone comes from the side of the houses: the way out is over the road
  const [axis, off] = W.ROADS.map(r => [r.axis, (r.axis === 'x' ? p.at[2] : p.at[0]) - r.at]).reduce((a, b) => Math.abs(b[1]) < Math.abs(a[1]) ? b : a), d = Math.sign(off) * 2.4;
  return axis === 'x' ? [0, d] : [d, 0];
};
const walks = list.filter(p => !p.home && !p.base && !p.mark && p.role === 'walk'), rest = walks.filter(p => p.group !== 'town');
const outside = [...walks.filter(p => p.group === 'town').slice(0, 14), ...rest.filter((_, i) => i % Math.ceil(rest.length / 8) === 0)], modes = { look: 0, duck: 0, flee: 0, away: 0, hidden: 0, house: 0, road: 0 }, seen = [];
for (const p of outside) {
  const near = (d, up) => () => [p.at[0] + d, p.at[1] + up, p.at[2]]; let road = false;
  for (let i = 0; i < 60 && (p.mode !== 'calm' || p.then); i++) run(2, () => high.p, 0.2);
  run(3, () => high.p, 0.2); p.bored = 0;
  run(0.4, near(14, 3)); modes.look += p.mode === 'look';
  run(0.2, near(3, 2.5)); modes.duck += p.mode === 'duck' || p.mode === 'flee';
  const [dx, dz] = kerb(p), still = [p.at[0] + dx, p.at[1] + 1.8, p.at[2] + dz];
  for (let i = 0; i < 200 && !(p.mode === 'flee' && !p.way && !p.seeks && p.quiet); i++) { run(p.seeks ? 0.1 : 0.3, () => still, p.seeks ? 1 / 60 : 0.1); road ||= p.mode === 'flee' && onRoad(p.at); }
  modes.flee += p.mode === 'flee'; modes.away += dist(p.at, still) > 8 || inHouse(p); if (sees(still, p.at)) seen.push(describe(p)); else modes.hidden++; modes.house += inHouse(p); modes.road += road;
}
assert(modes.look > outside.length * 0.9 && modes.duck > outside.length * 0.9 && modes.flee > outside.length * 0.9 && modes.away > outside.length * 0.75 && modes.hidden > outside.length * 0.85 && modes.house > 5 && modes.road > 2, JSON.stringify(modes) + seen);
for (const p of list.filter((_, i) => i % 4 === 0)) { const still = [p.at[0] + 1, p.at[1] + 1.8, p.at[2] + 1]; run(3, () => still); }
for (const group of ['town', 'house', 'beach', 'harbour']) { // the drone goes after one of them, always a little behind
  const p = list.find(p => p.group === group && !p.swims && p.mode === 'calm' && !p.then), places = new Set(), drone = [p.at[0] + 1, p.at[1] + 1.8, p.at[2] + 1];
  for (let i = 0; i < 200; i++) { run(0.3, () => { const gap = Math.hypot(...drone.map((v, k) => p.at[k] + (k === 1 ? 1.8 : 0) - v)); if (gap > 2) for (let k = 0; k < 3; k++) drone[k] += (p.at[k] + (k === 1 ? 1.8 : 0) - drone[k]) * Math.min(1, 0.4 / gap); return drone; }); if (p.refuge) places.add(p.refuge); }
  assert(places.size > 1, `found, they run on: ${places.size} places, ${describe(p)}`);
}
run(45, () => high.p);
assert(list.every(p => p.mode === 'calm'), 'everybody calms down');
run(120, () => high.p);
const astray = list.filter(p => p.then); assert.equal(astray.length, 0, 'back to their day: ' + astray.slice(0, 5).map(describe));
assert.equal(wrong.size, 0, 'with the drone: ' + [...wrong].map(([k, l]) => `${k}: ${l.length}, ${l.filter((_, i) => i % Math.ceil(l.length / 8) === 0).join('; ')}`).join(' | '));

// ---- Marked ones: caught, gone, back ----
const mark = targets.find(t => t.person.group === 'town'), eye = view.camera.matrixWorld.elements, ring = drawn.find(m => m.name === 'ring');
const lookAt = marks => { [eye[12], eye[13], eye[14]] = [mark.position[0], mark.position[1] + 1, mark.position[2] + 6]; crowd.step(0.01, high, 20, marks); // is there a ring over it? The others come and go
  return Array.from({ length: ring.count }, (_, i) => ring.instanceMatrix.array.subarray(16 * i)).some(m => Math.hypot(m[12] - mark.position[0], m[14] - mark.position[2]) < 0.9); };
assert(lookAt() && mark.kind === 'person' && Math.abs(mark.position[1] - mark.person.at[1] - 1) < 0.5, 'a marked one in view has a ring');
mark.caught(); assert(!lookAt(), 'caught: not drawn');
crowd.reset(); assert(lookAt(), 'back again');
assert(!lookAt(false) && ring.count === 0 && drawn.some(m => m.count) && lookAt(), 'only there while they are looked for, the others stay');
assert(drawn.every(m => m.count <= m.room), 'room for everybody');
assert(drawn.every(m => m.instanceMatrix.array.every(Number.isFinite)), 'every matrix is a number');

// ---- Swimmers go up and down with the waves (waves.js) ----
const swimmer = list.find(p => p.swims), torso = drawn.find(m => m.name === 'torso'), swell = W.swell;
if (swimmer) {
  const at = swimmer.at, high = up => { W.swell = up && (() => up); [eye[12], eye[13], eye[14]] = [at[0], at[1] + 1, at[2] + 6]; crowd.step(0, { p: [at[0], at[1] + 40, at[2]] }, 0); const o = torso.instanceMatrix.array; let best = 0; for (let i = 0; i < torso.count; i++) if (Math.hypot(o[i * 16 + 12] - at[0], o[i * 16 + 14] - at[2]) < Math.hypot(o[best * 16 + 12] - at[0], o[best * 16 + 14] - at[2])) best = i; return o[best * 16 + 13]; };
  const flat = high(undefined); assert(Math.abs(high(1.5) - flat - 1.5) < 0.01, 'a swimmer is lifted by the swell');
  W.swell = swell;
}

// ---- Who runs in a skirt wears it in every frame, near and far, and nobody else gets one ----
const skirts = drawn.find(m => m.name === 'skirt');
for (const skirt of [true, false]) for (const away of [5, 60]) {
  const p = list.find(p => p.skirt === skirt && p.way && p.v > 0 && !p.swims && !p.home && !p.mate && !p.then && p.leg < p.way.length - 4), pace = p.pace; p.pace = 3; crowd.step(0.1, high, 0);
  for (let i = 0; i < 90; i++) {
    [eye[12], eye[13], eye[14]] = [p.at[0], p.at[1] + 1, p.at[2] + away]; [eye[0], eye[2], eye[8], eye[10]] = [1, 0, 0, 1]; crowd.step(1 / 60, high, 0);
    const o = skirts.instanceMatrix.array, worn = Array.from({ length: skirts.count }, (_, k) => k * 16).some(k => Math.hypot(o[k + 12] - p.at[0], o[k + 14] - p.at[2]) < 0.2);
    assert.equal(worn, skirt, `frame ${i}, ${away} m away, v ${p.v.toFixed(1)}: ${describe(p)}`);
  }
  p.pace = pace;
}

// ---- Time per frame and what is drawn, with the drone in the busiest places ----
const COST = { box: 12, cyl: 56, soft: 108, ball: 252, cone: 28 }, size = m => m.rows.reduce((n, r) => n + COST[r[0]], 0), slow = [], most = [];
for (const group of ['town', 'house', 'beach', 'harbour']) {
  const all = list.filter(p => p.group === group); if (!all.length) continue;
  const crowdAt = p => all.filter(q => dist(p.at, q.at) < 60).length, busy = all.reduce((a, b) => crowdAt(b) > crowdAt(a) ? b : a), at = [busy.at[0], busy.at[1] + 6, busy.at[2]];
  let triangles = 0; const quickest = Array(4).fill(Infinity); [eye[12], eye[13], eye[14]] = at; // the quickest: in each of four directions
  for (let i = 0; i < 48; i++) { // the best of twelve short runs each way: a busy computer only ever makes it slower
    const a = i * Math.PI / 2, t = performance.now(); eye[0] = Math.cos(a); eye[2] = -Math.sin(a); eye[8] = Math.sin(a); eye[10] = Math.cos(a);
    for (let k = 0; k < 20; k++) crowd.step(1 / 60, { p: at }, 22);
    quickest[i % 4] = Math.min(quickest[i % 4], (performance.now() - t) / 20); triangles = Math.max(triangles, drawn.reduce((n, m) => n + m.count * size(m), 0));
  }
  const time = Math.max(...quickest);
  slow.push(time); most.push(`${group} ${time.toFixed(2)} ms, ${Math.round(triangles / 1000)}k triangles`);
}
assert(Math.max(...slow) < 2, 'time per frame: ' + most); // the aim is 1 ms; a busy computer gets some room

console.log(`people ok: ${list.length} people, ${targets.length} marked, ${drawn.length} meshes, far away ${(spent / 6000).toFixed(2)} ms per step, among them: ${most.join('; ')}`);
