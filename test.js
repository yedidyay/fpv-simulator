// Run all the tests side by side: node --test
const assert = require('node:assert');
const S = require('./sim.js');
const DT = 1 / 240, HOVER = (1 / S.THRUST_TO_WEIGHT) ** (1 / S.THRUST_CURVE);

function fly(sticks, { acro = false, seconds = 1, boxes = [], from = [0, 20, 0], drone } = {}) {
  const d = drone ?? Object.assign(S.newDrone(), { p: from, locked: false, grounded: false, thrust: 9.81 });
  for (let t = 0; t < seconds; t += DT) S.step(d, { throttle: HOVER, yaw: 0, pitch: 0, roll: 0, ...sticks }, acro, DT, boxes);
  return d;
}
const near = (a, b, tol, msg) => assert(Math.abs(a - b) < tol, `${msg}: got ${a}, wanted ${b}`);

near(fly({}, { seconds: 3 }).p[1], 20, 0.1, 'hover throttle holds height');
assert(fly({ throttle: 1 }).p[1] > 23, 'full throttle climbs');
assert(fly({ roll: 0.5 }).p[0] > 0.5, 'roll right moves right');
assert(fly({ pitch: 0.5 }).p[2] < -0.5, 'pitch forward moves forward');
assert(S.rotate([0, 0, -1], fly({ yaw: 0.5 }).q)[0] > 0.5, 'yaw right turns right');
assert(S.rotate([0, 0, -1], fly({ yaw: 0.5 }, { acro: true, seconds: 0.5 }).q)[0] > 0.1, 'acro yaw right turns right');

const levelled = fly({}, { drone: fly({ roll: 1, pitch: 1 }), seconds: 2 });
near(S.rotate([0, 1, 0], levelled.q)[1], 1, 0.01, 'angle mode levels when released');
const tilted = fly({ roll: 0.5 }, { acro: true, seconds: 0.3 });
const before = S.rotate([0, 1, 0], tilted.q)[1];
assert(before < 0.95, 'acro roll tilts');
fly({}, { acro: true, drone: tilted, seconds: 0.2 });
const held = S.rotate([0, 1, 0], tilted.q)[1];
near(S.rotate([0, 1, 0], fly({}, { acro: true, drone: tilted }).q)[1], held, 0.02, 'acro keeps its angle when released');

near(fly({ throttle: 0 }, { seconds: 5 }).p[1], 0.06, 0.001, 'rests on the ground');
{ // fast mode: the same hover, 3 times the cruising speed, about 250 km/h at most
  const fast = () => Object.assign(S.newDrone(), { p: [0, 20, 0], locked: false, thrust: 9.81, grounded: false, fast: true });
  near(fly({}, { seconds: 3, drone: fast() }).p[1], 20, 0.1, 'fast mode hovers at the same throttle');
  const cruise = d => { d.q = [Math.sin(-S.rad(25)), 0, 0, Math.cos(S.rad(25))]; for (let i = 0; i < 6000; i++) { d.p[1] = 20; d.v[1] = 0; d.thrust = 9.81 / Math.cos(S.rad(50)); const v = d.v; S.step(d, { throttle: (1.5557 / (d.fast ? 5 : 2.5)) ** (1 / (d.fast ? 2.0197 : 1.15)), yaw: 0, pitch: 1, roll: 0 }, false, DT, []); } return -d.v[2]; };
  near(cruise(fast()) / cruise(Object.assign(fast(), { fast: false })), 3, 0.05, 'three times as fast');
  assert.deepStrictEqual(S.nearestOnWay([0, 0, 0], [4, 0, 0], [1, 2, 0]), [1, 0, 0]);
  assert.deepStrictEqual(S.nearestOnWay([3, 0, 0], [3, 0, 0], [1, 2, 0]), [3, 0, 0]);
}
const wall = { p: [0, 20, -3], h: [5, 25, 0.1], yaw: 0 };
assert(fly({ pitch: 1 }, { boxes: [wall], seconds: 3 }).p[2] > -2.9, 'wall stops the drone');
const locked = S.newDrone();
fly({ throttle: 0.9 }, { drone: locked });
near(locked.p[1], 0.06, 0.001, 'motors stay off until throttle was at zero');
fly({ throttle: 0 }, { drone: locked, seconds: 0.1 });
assert(fly({ throttle: 0.9 }, { drone: locked }).p[1] > 1, 'takes off after throttle was at zero');

const gate = { p: [5, 1, 0], half: 0.8, yaw: Math.PI / 2 };
assert(S.passedGate([4.9, 1, 0], [5.1, 1, 0], gate), 'through the gate');
assert(!S.passedGate([4.9, 1, 1], [5.1, 1, 1], gate), 'beside the gate');

// Ducks
const apart = (a, b) => Math.hypot(...a.map((n, i) => n - b[i]));
const calm = S.newDuck([0, 0, 0]);
for (let i = 0; i < 600; i++) S.stepDuck(calm, [50, 1, 0], 1 / 60, []);
assert(calm.mode === 'routine' && calm.p[1] === 0 && apart(calm.p, [0, 0, 0]) < 12, 'a duck far from the drone stays near home, on the ground');
const chased = S.newDuck([0, 0, 0]);
for (let i = 0; i < 120; i++) S.stepDuck(chased, [5, 1, 0], 1 / 60, []);
assert(chased.mode === 'flee' && apart(chased.p, [5, 1, 0]) > 7 && chased.p[1] > 0.5, 'a duck near the drone takes off and flees');
const hunter = [5, 1, 0];
let caughtAfter = null;
for (let i = 0; i < 60 * 30 && caughtAfter === null; i++) {
  const gap = apart(chased.p, hunter);
  if (gap < 0.8) caughtAfter = i / 60;
  chased.p.forEach((n, k) => { hunter[k] += (n - hunter[k]) / gap * 9 / 60; });
  S.stepDuck(chased, [...hunter], 1 / 60, []);
}
assert(caughtAfter > 1.5 && caughtAfter < 15, `a 9 m/s drone catches it, but not at once: ${caughtAfter}`);
const fence = { p: [-6, 2, 0], h: [0.5, 2, 30], yaw: 0 }, blocked = S.newDuck([0, 0, 0]);
for (let i = 0; i < 60 * 4; i++) {
  S.stepDuck(blocked, [4, 1, 0], 1 / 60, [fence]);
  assert(Math.abs(blocked.p[0] + 6) > 0.5 || blocked.p[1] > 4, 'a duck never enters a wall');
}
assert(blocked.p[0] < -7, 'a fleeing duck flies over a wall');

// Ducks and houses: two side walls and two ends with a 2 m door
const house = { x: 0, z: 0, w: 3, l: 3, h: 4 }, walls = [];
for (const s of [-1, 1]) {
  walls.push({ p: [s * 3, 2, 0], h: [0.12, 2, 3], yaw: 0 }, { p: [0, 3.15, s * 3], h: [1, 0.85, 0.12], yaw: 0 });
  for (const t of [-1, 1]) walls.push({ p: [t * 2, 2, s * 3], h: [1, 2, 0.12], yaw: 0 });
}
walls.push({ p: [0, 4, 0], h: [3, 0.06, 3], yaw: 0 });
const isIn = d => Math.abs(d.p[0]) < 3 && Math.abs(d.p[2]) < 3;
const run = (duck, seconds, drone, each = () => {}) => {
  for (let i = 0; i < 60 * seconds; i++) { S.stepDuck(duck, drone, 1 / 60, walls, [house]); each(duck); }
  return duck;
};
const farAway = [200, 1, 0], seen = new Set();
const resident = S.newDuck([0, 0, 0], [{ act: 'sleep', x: 0, z: 0, house }, { act: 'eat', x: 9, z: 12 }, { act: 'swim', x: -40, z: 5 }]);
run(resident, 300, farAway, k => seen.add(k.act + (isIn(k) ? ' in' : ' out')));
for (const act of ['sleep in', 'eat out', 'swim out', 'travel in', 'travel out']) assert(seen.has(act), `the daily round includes: ${act}`);

const alarmed = S.newDuck([0, 0, 12]);
run(alarmed, 0.2, [0, 1, 24]);
assert(alarmed.mode === 'alert' && apart(alarmed.p, [0, 0, 12]) < 0.5, 'first it freezes and listens');
run(alarmed, 4, [0, 1, 24]);
assert(alarmed.mode === 'hide' && isIn(alarmed) && Math.abs(alarmed.p[0]) > 1.5, 'then it hides in the house, off the line between the doors');
run(alarmed, 3, [0, 1, 1.5]);
assert(!isIn(alarmed) && alarmed.mode === 'flee', 'when the drone comes in, it flees outside');
run(alarmed, 60, farAway);
assert.equal(alarmed.mode, 'routine', 'when it is quiet again it goes back to its day');

// A radio with a shuffled axis order, two reversed axes and partial travel
const AXES = { throttle: [3, -0.8], yaw: [0, 0.9], pitch: [2, -0.7], roll: [1, 0.8] };
const radio = (s, sw = -1, btn = false) => {
  const axes = [0, 0, 0, 0, sw, 0];
  for (const n in AXES) axes[AXES[n][0]] = AXES[n][1] * (s[n] ?? (n === 'throttle' ? -1 : 0));
  return [axes, [false, btn]];
};
const cal = S.newCal(), feed = (...a) => { for (let i = 0; i < 60; i++) S.feedCal(cal, ...radio(...a), 1 / 60); };
S.confirmCal(cal, ...radio({}));
assert.equal(S.calStep(cal), 'range', 'cannot continue before the sticks moved');
for (const n in AXES) { feed({ [n]: 1 }); feed({ [n]: -1 }); }
S.confirmCal(cal, ...radio({}));
S.confirmCal(cal, ...radio({}));
for (const n of ['throttle', 'yaw', 'pitch', 'roll']) { assert.equal(S.calStep(cal), n); feed({ [n]: 1 }); feed({}); }
assert.equal(S.calStep(cal), 'mode');
feed({}); feed({}, 1); feed({});
assert.equal(S.calStep(cal), 'reset');
feed({}); feed({}, -1, true); feed({});
assert.equal(S.calStep(cal), 'speed');
const saved = JSON.parse(JSON.stringify(cal));
const speed = (axes, n = 60) => { for (let i = 0; i < n; i++) S.feedCal(cal, axes, [false, false], 1 / 60); }, set = at => [...radio({})[0].slice(0, 5), at];
cal.hold = 0; // as it was saved
speed([0, 0, 0, 0, 0, 0]); speed(set(1)); // before and after the radio's first report
assert.equal(S.calStep(cal), 'speed', 'a switch that rests at its end was not moved');
speed(set(-1)); speed(set(1));
assert.equal(S.calStep(cal), undefined, 'calibration finished');
assert(S.switchOn(cal, 'speed', set(-1), []) && !S.switchOn(cal, 'speed', set(1), []) && !S.switchOn(saved, 'speed', set(-1), []));
assert.deepEqual(S.readSticks(saved, radio({ throttle: 1, yaw: 1, pitch: -1, roll: 1 })[0]), { throttle: 1, yaw: 1, pitch: -1, roll: 1 });
assert.deepEqual(S.readSticks(saved, radio({})[0]), { throttle: 0, yaw: 0, pitch: 0, roll: 0 });
assert(S.switchOn(saved, 'mode', ...radio({}, 1)) && !S.switchOn(saved, 'mode', ...radio({})));
assert(S.switchOn(saved, 'reset', ...radio({}, -1, true)) && !S.switchOn(saved, 'reset', ...radio({})));

// The ground may lie lower than 0, and a rock is a distance function: here a ball lying in the sea
{
  const land = { floor: () => -1.6, rock: (x, y, z) => Math.hypot(x, y - 1, z) - 2 }, d = Object.assign(S.newDrone(), { p: [0.02, 6, 0], locked: false, grounded: false });
  const still = { throttle: 0, yaw: 0, pitch: 0, roll: 0 };
  let lowest = 9;
  for (let t = 0; t < 1.5; t += DT) { S.step(d, still, false, DT, [], land); lowest = Math.min(lowest, land.rock(...d.p)); }
  assert(lowest > 0 && d.p[1] > 2.5, `stays outside the rock: ${lowest}`);
  Object.assign(d, { p: [9, 0, 0], v: [0, 0, 0] });
  for (let t = 0; t < 2; t += DT) S.step(d, still, false, DT, [], land);
  near(d.p[1], -1.6, 0.15, 'rests on the low ground');
}

// A console controller flies at once: hover in the middle, a worn stick does not drift, and a press works like a switch
const pad = S.newPad(), sticks = (...axes) => S.readSticks(pad, axes);
assert.equal(S.calStep(pad), undefined, 'a console controller needs no calibration');
assert.deepEqual(sticks(0.1, -0.1, 0.08, 0.11), { throttle: HOVER, yaw: 0, pitch: 0, roll: 0 });
assert.deepEqual(sticks(1, -1, 1, -1), { throttle: 1, yaw: 1, pitch: 1, roll: 1 });
assert.deepEqual(sticks(-0.96, 0.96, -0.96, 0.96), { throttle: 0, yaw: -1, pitch: -1, roll: -1 });
const press = (...down) => { const b = S.latch(pad, Array.from({ length: 17 }, (_, i) => down.includes(i))); return ['reset', 'mode', 'speed'].map(n => S.switchOn(pad, n, [], b)); };
assert.deepEqual(press(0), [false, false, false], 'the press that wakes the controller does nothing');
press();
assert.deepEqual(press(3), [false, true, false]);
assert.deepEqual(press(3), [false, true, false], 'holding a button is one press');
assert.deepEqual(press(), [false, true, false], 'it stays on after the button springs back');
assert.deepEqual(press(3, 5), [false, false, true]);

// A console controller that the browser does not know goes through the wizard, though its throttle rests in the middle
{
  const cal = S.newCal(), feed = (axes, buttons = [false, false, false]) => { for (let i = 0; i < 60; i++) S.feedCal(cal, axes, buttons, 1 / 60); }, rest = [0.01, 0.01, 0, 0.01, 0];
  for (const end of [-1, 1]) for (const i of [0, 1, 2, 4]) feed(rest.map((v, k) => k === i ? end : v));
  for (const name of ['range', 'rest']) { feed(rest); assert.equal(S.calStep(cal), name); S.confirmCal(cal, rest, [false, false, false]); }
  for (const [i, end] of [[1, -1], [0, 1], [4, -1], [2, 1]]) { feed(rest.map((v, k) => k === i ? end : v)); feed(rest); }
  for (const i of [0, 1, 2]) { feed(rest); feed(rest, [0, 1, 2].map(k => k === i)); feed(rest); }
  assert.equal(S.calStep(cal), undefined, 'every step was passed');
  assert.deepEqual(S.readSticks(cal, rest), { throttle: HOVER, yaw: 0, pitch: 0, roll: 0 });
  assert.deepEqual(S.readSticks(cal, [1, -1, 1, 0, -1]), { throttle: 1, yaw: 1, pitch: 1, roll: 1 });
  near(S.readSticks(cal, [0, 1, 0, 0, 0]).throttle, 0, 1e-9, 'all the way down stops the motors');
}
