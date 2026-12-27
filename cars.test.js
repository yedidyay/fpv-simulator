const assert = require('node:assert');
const S = require('./sim.js');
const W = require('./world.js');

// ---- Cars ----
const cars = W.routes.flatMap((r, i) => [0.1, 0.4, 0.7].map(at => S.newCar(r, at * r.length, 6.5 + i % 4 / 2)));
const been = cars.map(() => 0);
let touching = 0;
const LONG = 120; // seconds
for (let t = 0; t < LONG; t += 1 / 60) {
  const before = cars.map(c => c.p);
  S.stepCars(cars, 1 / 60, [0, 50, 0]);
  cars.forEach((c, i) => { been[i] += Math.hypot(...c.p.map((n, k) => n - before[i][k])); });
  let hit = false;
  for (let i = 0; i < cars.length; i++) for (let j = 0; j < i; j++) {
    const a = cars[i].p, b = cars[j].p, x = a[0] - b[0], z = a[2] - b[2];
    if (x * x + z * z < 1.9 ** 2 && Math.abs(a[1] - b[1]) < 2) hit = true;
  }
  if (hit) touching += 1 / 60;
}
assert(been.every(m => m > LONG * 3), 'no car gets stuck');
assert(touching < LONG * 0.03, `cars run into each other for ${touching.toFixed(1)} s`);


// ---- Red cars run from the drone ----
const far = [0, 400, 0], above = c => [c.p[0], c.p[1] + 12, c.p[2] + 4];
const alone = S.newCar(W.routes[8], 40, 6.5, true), drive = (list, seconds, from, each = () => {}) => { for (let t = 0; t < seconds; t += 1 / 60) { S.stepCars(list, 1 / 60, from()); each(t); } };
S.stepCars([alone], 0, far); assert(alone.p.concat(alone.pitch, alone.heading).every(Number.isFinite), 'the page puts the cars on the road with a step of no time');
alone.pace = 12; let calm = 0;
drive([alone], 20, () => far, () => { calm = Math.max(calm, alone.speed); });
assert(calm > 11.9 && calm < 12.1, `a red car is calm without a drone: ${calm}`);
drive([alone], 1, () => [alone.p[0], 30, alone.p[2] + 20]);
assert(alone.speed > 16, `36 m away it hits the gas: ${alone.speed} m/s after a second`);
let top = 0, slowest = 99, wide = 0, went = 0;
drive([alone], 60, () => above(alone), () => {
  went += alone.speed / 60; top = Math.max(top, alone.speed); slowest = Math.min(slowest, alone.speed);
  const road = Math.min(...W.ROADS.map(r => { const [t, off] = r.axis === 'x' ? [alone.p[0], alone.p[2] - r.at] : [alone.p[2], alone.p[0] - r.at]; return t > r.from - W.LANE && t < r.to + W.LANE ? Math.abs(off) : 99; }));
  wide = Math.max(wide, road);
});
assert(top > 19 && top <= 20.1, `top speed ${top}`);
assert(went / 60 > 12.5, `it really gets away: ${went / 60} m/s on average`);
assert(slowest > 5 && slowest < 9.5, `it brakes for bends, but takes them faster than others: ${slowest}`);
assert(wide < 3.5, `it stays on the asphalt: ${wide} m from the middle of the road`); // the route itself has 3.3 in its corners
drive([alone], 3, () => far);
assert(alone.scared > 0, 'it keeps running for a few seconds');
drive([alone], 9, () => far);
assert(alone.speed < 12.1 && Math.abs(alone.side) < 0.06, 'and calms down');

// Past a slow car on a straight; when somebody comes the other way, all make room and it goes through the middle
const lane = [], back = []; // two long lanes 4 m apart
for (let i = 0; i < 700; i++) { lane.push(i < 350 ? [i, 0, 0] : [700 - i, 0, -40]); back.push(i < 350 ? [349 - i, 0, -4] : [i - 349, 0, 36]); }
for (const busy of [false, true]) {
  const red = S.newCar(lane, 20, 6.5, true), slow = S.newCar(lane, 45, 3), others = busy ? Array.from({ length: 12 }, (_, i) => S.newCar(back, 60 + i * 24, 7)) : [];
  let nearest = 99, side = 0;
  drive([red, slow, ...others], 12, () => above(red), () => { side = Math.max(side, red.side); for (const o of [slow, ...others]) if (Math.abs(o.p[0] - red.p[0]) < 4.3) nearest = Math.min(nearest, Math.abs(o.p[2] - red.p[2])); });
  assert(nearest > 2.2, `room to the side when it passes: ${nearest}`);
  assert(side > 1.8 && red.at > slow.at + 5, `swerves round a slow car${busy ? ', also between two rows' : ''}`);
}

// In the town's traffic, chased one after the other
const reds = [1, 9, 14, 22, 30, 38].map(i => S.newCar(W.routes[i], W.routes[i].length * 0.3, 6.5, true)), all = [...W.routes.flatMap((r, i) => [0.1, 0.6].map(at => S.newCar(r, at * r.length, 7 + i % 4 * 0.6))), ...reds];
let bumps = 0, gone = 0;
for (const red of reds) drive(all, 25, () => above(red), () => {
  gone += red.speed / 60;
  if (all.some(o => { const x = o.p[0] - red.p[0], z = o.p[2] - red.p[2]; return o !== red && x * x + z * z < 1.9 ** 2 && Math.abs(o.p[1] - red.p[1]) < 2; })) bumps += 1 / 60;
});
assert(gone > 150 * 11, `the traffic does not hold it up: ${(gone / 150).toFixed(1)} m/s on average`);
assert(bumps < 150 * 0.03, `red cars drive through others for ${bumps.toFixed(1)} s`);

console.log(`cars ok: calm traffic overlaps ${touching.toFixed(1)} s of ${LONG}, red cars ${bumps.toFixed(1)} s of 150, ${(gone / 150).toFixed(1)} m/s`);
