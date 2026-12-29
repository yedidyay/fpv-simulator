// Flight physics, duck behaviour and radio mapping. No DOM here, so test.js can run it in Node.
// Axes follow three.js: +x right, +y up, -z forward. Metres, seconds, radians.

const G = 9.81;
const RADIUS = 0.06;
// shortcut: thrust, drag and rates are estimates for a ~35 g whoop, not measured on a Cetus Pro; tune here if it feels off
const THRUST_TO_WEIGHT = 2.5, THRUST_CURVE = 1.15, MOTOR_LAG = 0.05;
const DRAG_LINEAR = 0.35, DRAG_QUADRATIC = 0.08;
// Fast mode (d.fast): the air holds the drone at 3 times the speed, and motors twice as strong take it to about 250 km/h.
// The curve is steeper so that the drone still hovers at the same stick position.
const FAST = 3, FAST_THRUST = 2 * THRUST_TO_WEIGHT, FAST_CURVE = THRUST_CURVE * Math.log(FAST_THRUST) / Math.log(THRUST_TO_WEIGHT);
const RATE_LAG = 0.04, LEVEL_GAIN = 9, MAX_TILT = rad(50);
const RATE_CENTER = rad(120), RATE_MAX = rad(600), RATE_EXPO = 0.4, ANGLE_YAW_RATE = rad(180);

function rad(deg) { return deg * Math.PI / 180; }
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const conj = q => [-q[0], -q[1], -q[2], q[3]];
function rotate(v, q) {
  const t = cross(q, v).map(n => 2 * n), u = cross(q, t);
  return v.map((n, i) => n + q[3] * t[i] + u[i]);
}

const newDrone = () => ({
  p: [0, RADIUS, 0], v: [0, 0, 0], q: [0, 0, 0, 1], w: [0, 0, 0],
  thrust: 0, grounded: true, crashed: false,
  locked: true, // motors stay off until the throttle has been seen at zero
});

// Betaflight "Actual Rates"
function stickRate(x) {
  const a = Math.abs(x);
  return x * RATE_CENTER + (RATE_MAX - RATE_CENTER) * x * (a ** 5 * RATE_EXPO + a * (1 - RATE_EXPO));
}

// sticks: throttle 0..1; yaw, pitch, roll -1..1 (right / forward / right are positive)
// land (optional): floor(x, z) is the height of ground or water, rock(x, y, z) the distance to natural rock
function step(d, sticks, acro, dt, boxes, land) {
  if (sticks.throttle < 0.05) d.locked = false;
  const up = rotate([0, 1, 0], conj(d.q)); // world up, seen from the drone
  d.crashed = d.grounded && up[1] < 0.3;

  let target = [0, 0, 0];
  if (d.grounded) {
    if (!d.crashed) target = cross([0, 1, 0], up).map(n => n * LEVEL_GAIN);
  } else if (acro) {
    target = [-stickRate(sticks.pitch), -stickRate(sticks.yaw), -stickRate(sticks.roll)];
  } else {
    const roll = sticks.roll * MAX_TILT, pitch = sticks.pitch * MAX_TILT;
    const want = [-Math.sin(roll), Math.cos(roll) * Math.cos(pitch), Math.cos(roll) * Math.sin(pitch)];
    let err = cross(want, up);
    if (dot(want, up) < 0) { const l = Math.hypot(...err) || 1; err = err.map(n => n / l); }
    target = err.map((n, i) => n * LEVEL_GAIN - sticks.yaw * ANGLE_YAW_RATE * up[i]);
  }
  d.w = d.w.map((n, i) => n + (target[i] - n) * Math.min(1, dt / RATE_LAG));

  const [x, y, z, w] = d.q, [a, b, c] = d.w.map(n => n * dt / 2);
  const q = [x + w * a + y * c - z * b, y + w * b + z * a - x * c, z + w * c + x * b - y * a, w - x * a - y * b - z * c];
  const len = Math.hypot(...q);
  d.q = q.map(n => n / len);

  const wanted = d.locked || d.crashed ? 0 : G * (d.fast ? FAST_THRUST * sticks.throttle ** FAST_CURVE : THRUST_TO_WEIGHT * sticks.throttle ** THRUST_CURVE);
  d.thrust += (wanted - d.thrust) * Math.min(1, dt / MOTOR_LAG);
  const push = rotate([0, d.thrust, 0], d.q);
  const k = d.fast ? FAST : 1, drag = DRAG_LINEAR / k + DRAG_QUADRATIC / k ** 2 * Math.hypot(...d.v);
  d.v = d.v.map((n, i) => n + (push[i] - (i === 1 ? G : 0) - drag * n) * dt);
  d.p = d.p.map((n, i) => n + d.v[i] * dt);

  d.grounded = false;
  const floor = land?.floor?.(d.p[0], d.p[2]) ?? 0;
  if (d.p[1] < floor + RADIUS) {
    const n = land?.slope?.(d.p[0], d.p[2]) ?? [0, 1, 0]; // on a hill the ground pushes sideways too
    hit(d, n, (floor + RADIUS - d.p[1]) * n[1]);
  }
  for (const box of boxes) collide(d, box);
  if (land?.rock) collideRock(d, land.rock);
}

// The point nearest to p on the way from a to b: a fast drone passes a whole target between two pictures
function nearestOnWay(a, b, p) {
  const way = b.map((n, i) => n - a[i]), t = clamp(dot(p.map((n, i) => n - a[i]), way) / (dot(way, way) || 1), 0, 1);
  return a.map((n, i) => n + way[i] * t);
}

function collideRock(d, rock, radius = RADIUS) {
  const [x, y, z] = d.p, gap = rock(x, y, z), e = 0.03;
  if (gap >= radius) return;
  const n = [rock(x + e, y, z) - rock(x - e, y, z), rock(x, y + e, z) - rock(x, y - e, z), rock(x, y, z + e) - rock(x, y, z - e)], l = Math.hypot(...n) || 1;
  hit(d, n.map(v => v / l), radius - gap);
}

function hit(d, n, depth) {
  d.p = d.p.map((v, i) => v + n[i] * depth);
  const into = dot(d.v, n);
  if (into < 0) {
    const bounce = into < -1 ? 1.35 : 1; // no bounce at resting speeds, or it jitters
    d.v = d.v.map((v, i) => (v - bounce * into * n[i]) * 0.98);
  }
  if (n[1] > 0.7) d.grounded = true;
}

// box: { p: centre, h: half sizes, yaw }
function toLocal(p, box) {
  const c = Math.cos(box.yaw), s = Math.sin(box.yaw), [x, y, z] = p.map((n, i) => n - box.p[i]);
  return [c * x - s * z, y, s * x + c * z];
}

function collide(d, box, radius = RADIUS) {
  const reach = box.h[0] + box.h[1] + box.h[2] + radius;
  if (Math.abs(d.p[0] - box.p[0]) > reach || Math.abs(d.p[2] - box.p[2]) > reach) return; // the world has hundreds of boxes
  const l = toLocal(d.p, box);
  let n = l.map((v, i) => v - clamp(v, -box.h[i], box.h[i])), dist = Math.hypot(...n), depth;
  if (dist >= radius) return;
  if (dist > 0) { n = n.map(v => v / dist); depth = radius - dist; }
  else {
    const gaps = l.map((v, i) => box.h[i] - Math.abs(v)), k = gaps.indexOf(Math.min(...gaps));
    n = l.map((v, i) => i === k ? (v < 0 ? -1 : 1) : 0);
    depth = gaps[k] + radius;
  }
  const c = Math.cos(box.yaw), s = Math.sin(box.yaw);
  hit(d, [c * n[0] + s * n[2], n[1], -s * n[0] + c * n[2]], depth);
}

// gate: { p: centre of the opening, half: half of its width, yaw }
function passedGate(from, to, gate) {
  const a = toLocal(from, gate), b = toLocal(to, gate);
  return a[2] * b[2] <= 0 && a[2] !== b[2] && Math.abs(b[0]) < gate.half && Math.abs(b[1]) < gate.half;
}

// ---- Ducks: follow a daily round until they hear the drone, then take shelter ----
// mode: routine -> alert (freezes, listens) -> shelter (runs to a house) -> hide -> routine, or flee when found or with no house in reach

const DUCK_SPRINT = 8.5, DUCK_TIRED = 4, DUCK_STAMINA = 6, DUCK_EDGE = 300, SHELTER_REACH = 45;

// stops: the daily round, [{ act: 'eat' | 'swim' | 'sleep', x, z, house? }]; the duck starts at the first one
const newDuck = (p, stops = []) => ({
  p, v: [0, 0, 0], home: p, heading: 0, grounded: true, clock: 0, climb: 0, turn: 0, tired: 0,
  mode: 'routine', act: stops[0]?.act ?? 'eat', stops, at: 0, wait: 5 + Math.random() * 25, path: [], giveUp: 0, quiet: 0, left: null, last: null,
});

function alarmDuck(d) {
  if (d.mode !== 'routine') return;
  Object.assign(d, { mode: 'alert', wait: 0.3 + Math.random() * 0.6, path: [] });
}

// Path points are [x, z] or [x, z, height of the floor there].
// house: { x, z, w, l, h }: centre, half width, half length, height; its doors are in the middle of the two z sides.
// Houses with rooms also have: rise (storey height), rooms, climb (the way up one storey) and air (upstairs corridors end in an open balcony door)
function pathIn(x, z, house, hurry) { // round the corner if needed, through the nearer door, into a corner that cannot be seen from the doors
  const s = Math.sign(z - house.z) || 1, front = house.z + s * (house.l + 1.3), side = x - house.x;
  const around = Math.abs(z - house.z) < house.l + 1 ? [[house.x + Math.sign(side) * Math.max(Math.abs(side), house.w + 1.4), front]] : [];
  if (!house.rooms) return [...around, [house.x, front], ...hidingPlace(house)];
  const room = anyRoom(house, k => !hurry || house.air || k === 0), up = hurry ? room.k : 0, y = up * house.rise;
  return [...around, [house.x, front + s * (up ? 1.2 : 0), y], [house.x, house.z + s * (house.l - 1), y], ...stairs(house, up, room.k), ...intoRoom(house, room)];
}
const anyRoom = (house, ok) => { const rooms = house.rooms.filter(r => ok(r.k)); return rooms[Math.floor(Math.random() * rooms.length)]; };
const intoRoom = (house, r) => [[house.x, r.door[1], r.y], [...r.door, r.y], [...r.lane, r.y], [...r.hide, r.y]];
const stairs = (house, from, to) => Array.from({ length: Math.abs(to - from) }, (_, i) => to > from
  ? house.climb.map(([x, z, y]) => [x, z, y + (from + i) * house.rise])
  : house.climb.map(([x, z, y]) => [x, z, y + (from - i - 1) * house.rise]).reverse()).flat();
const roomAt = ([x, y, z], house) => house.rooms?.find(r => x > r.lo[0] && x < r.hi[0] && z > r.lo[1] && z < r.hi[1] && y > r.y - 0.4 && y < r.y + house.rise - 0.4);
function toCorridor(p, house) { // from a room or the stairs
  const [x, y, z] = p, r = roomAt(p, house), k = Math.floor(y / house.rise + 0.1);
  if (r) return { k: r.k, path: [[...r.lane, r.y], [...r.door, r.y], [house.x, r.door[1], r.y]] };
  if (Math.abs(x - house.x) < 1.1 || Math.abs(z - house.z) > 1.3) return { k, path: [] };
  const way = stairs(house, k, k + 1), upper = z > house.z && y > (k + 0.4) * house.rise;
  return upper ? { k: k + 1, path: way.slice(-2) } : { k, path: way.slice(0, x > way[2][0] + 0.2 ? 3 : 2).reverse() };
}
function hidingPlace(house, p) {
  const corner = [house.x + (Math.random() < 0.5 ? 1 : -1) * (house.w - 0.75), house.z + (Math.random() < 0.5 ? 1 : -1) * (house.l - 0.75)];
  if (!house.rooms) return [[house.x, house.z], corner];
  const { k, path } = toCorridor(p, house);
  return [...path, ...intoRoom(house, anyRoom(house, floor => floor === k || k >= house.rooms.at(-1).k))];
}
function pathOut(house, s, p, hurry) {
  if (!house.rooms) return [[house.x, house.z + s * (house.l - 1)], [house.x, house.z + s * (house.l + 2.5)]];
  const { k, path } = toCorridor(p, house), end = hurry && house.air ? k : 0, y = end * house.rise;
  return [...path, ...stairs(house, k, end), [house.x, house.z + s * (house.l - 1), y], [house.x, house.z + s * (house.l + 2.5), y]];
}
const inHouse = ([x, y, z], b) => Math.abs(x - b.x) < b.w && Math.abs(z - b.z) < b.l && y < b.h;

function decideDuck(d, from, gap, houses, indoors) {
  const [x, , z] = d.p, go = (mode, path, giveUp) => Object.assign(d, { mode, path, giveUp: giveUp + path.length / 2 });
  const takeShelter = () => {
    if (indoors && indoors !== d.left) return go('shelter', hidingPlace(indoors, d.p), 12);
    const far = b => Math.hypot(x - b.x, z - b.z);
    const [best] = houses.filter(b => b !== d.left && far(b) < SHELTER_REACH && far(b) < Math.hypot(from[0] - b.x, from[2] - b.z)).sort((a, b) => far(a) - far(b));
    return best ? go('shelter', pathIn(x, z, best, true), 15) : go('flee', [], 0);
  };
  if (d.mode === 'routine') {
    const stop = d.stops[d.at];
    if (d.act === 'travel' && !d.path.length) {
      Object.assign(d, { act: (stop.house ? indoors === stop.house : Math.hypot(stop.x - x, stop.z - z) < 12) ? stop.act : 'eat', home: d.p, wait: 12 + Math.random() * 25 });
    } else if (d.act !== 'travel' && d.wait < 0 && d.stops.length > 1) {
      d.at = (d.at + 1) % d.stops.length;
      d.act = 'travel';
      const next = d.stops[d.at], out = indoors ? pathOut(indoors, Math.sign(next.z - z) || 1, d.p) : [], [ox, oz] = out.at(-1) ?? [x, z];
      go('routine', [...out, ...(next.house ? pathIn(ox, oz, next.house) : [[next.x, next.z]])], 120);
    }
  } else if (d.mode === 'alert') {
    if (d.wait < 0) takeShelter();
  } else if (d.mode === 'shelter') {
    if (!d.path.length) { if (indoors) { d.mode = 'hide'; d.left = null; } else takeShelter(); }
  } else if (d.mode === 'hide') {
    if (gap < 3 || indoors && (indoors.rooms ? roomAt(from, indoors) && roomAt(from, indoors) === roomAt(d.p, indoors) : inHouse(from, indoors))) { // found: out by the door away from the drone
      d.left = indoors;
      go('flee', indoors ? pathOut(indoors, z > from[2] ? 1 : -1, d.p, true) : [], 8);
    } else if (d.quiet > 5) Object.assign(d, { mode: 'routine', act: 'eat', home: d.p, wait: 2 + Math.random() * 6 });
  } else if (!d.path.length) { // flee
    if (d.quiet > 3) Object.assign(d, { mode: 'routine', act: 'eat', home: d.p, wait: 5 + Math.random() * 10, left: null });
    else takeShelter();
  }
}

// hearing: how far away the drone can be heard, in metres
function stepDuck(d, from, dt, boxes, houses = [], hearing = 14) {
  const [x, y, z] = d.p, gap = Math.hypot(x - from[0], y - from[1], z - from[2]), indoors = houses.find(b => inHouse(d.p, b));
  d.clock += dt;
  d.wait -= dt;
  d.quiet = gap < hearing ? 0 : d.quiet + dt;
  const [next] = d.path, near = next && Math.hypot(next[0] - x, next[1] - z), low = next?.[2] ? next[2] - y : 0;
  if (next && near < 0.6 && low < 0.5) { d.path = d.path.slice(1); d.last = next; }
  else if ((d.giveUp -= dt) < 0) d.path = [];
  if (gap < hearing) alarmDuck(d);
  decideDuck(d, from, gap, houses, indoors);

  const goal = d.path[0], far = goal ? Math.hypot(goal[0] - x, goal[1] - z) : 0, cruise = far > 8 && !indoors;
  // on stairs the floor rises evenly between two points
  const [ax, az, ay = 0] = d.last ?? [x, z], leg = goal ? Math.hypot(goal[0] - ax, goal[1] - az) : 0, to = goal?.[2] ?? 0;
  const climbing = indoors && leg > 0 && ay !== to;
  const floor = goal ? (indoors && leg ? to + (ay - to) * clamp(far / leg, 0, 1) : to) : indoors?.rooms ? Math.floor(y / indoors.rise + 0.1) * indoors.rise : 0;
  const running = d.mode === 'shelter' || d.mode === 'flee';
  d.tired = clamp(d.tired + (running ? dt / DUCK_STAMINA : -dt / 8), 0, 1);
  d.turn *= 1 - Math.min(1, dt * 1.5);
  let speed = 0, height = floor;
  if (running) speed = DUCK_SPRINT + (DUCK_TIRED - DUCK_SPRINT) * d.tired;
  if (goal) {
    d.heading = Math.atan2(goal[0] - x, goal[1] - z) + d.turn;
    speed = running ? Math.min(speed, 2.5 + far * 2.5) : 1 + clamp((far - 4) / 2, 0, 4);
    height = floor + (running ? (cruise ? 2.5 : 1) : cruise ? 6 : 0); // 1 m is low enough for a door
    if (low > 0.5 && far < 3) speed = Math.min(speed, far); // climbs in front of the balcony first
  } else if (running) {
    const escape = Math.hypot(x, z) > DUCK_EDGE ? Math.atan2(-x, -z) : Math.atan2(x - from[0], z - from[2]);
    d.heading = escape + 0.7 * Math.sin(d.clock * 2.5); // weaves, so it is not a straight chase
    height = 3 + 2 * Math.sin(d.clock);
  } else if (d.mode === 'alert') {
    d.heading = Math.atan2(from[0] - x, from[2] - z);
    height = y;
  } else if (d.mode === 'routine' && d.act !== 'sleep') {
    speed = 0.6;
    if (Math.random() < dt / 3) {
      const hx = d.home[0] - x, hz = d.home[2] - z;
      d.heading = Math.hypot(hx, hz) > 5 ? Math.atan2(hx, hz) : Math.random() * 2 * Math.PI;
    }
  }
  if (d.climb > 0) { d.climb -= dt; height = y + 5; }
  const want = [Math.sin(d.heading) * speed, clamp((height - y) * (indoors ? 6 : 2), -3, 4), Math.cos(d.heading) * speed];
  d.v = d.v.map((n, i) => n + (want[i] - n) * Math.min(1, dt * (goal ? 6 : 3))); // turns tighter when aiming for a door
  const moved = d.p = d.p.map((n, i) => Math.max(i === 1 ? 0 : -Infinity, n + d.v[i] * dt));
  d.grounded = false;
  d.p = [moved[0], moved[1] + 0.35, moved[2]]; // p is where the feet are, the body is above it
  const body = d.p;
  if (!climbing) for (const box of boxes) collide(d, box, 0.35); // the way up is known to be free, and a round body would catch on the steps
  const bumped = d.p !== body;
  d.p = [d.p[0], Math.max(0, d.p[1] - 0.35), d.p[2]];
  if (bumped && !d.grounded) { // ran into something: fly over it, step round it, or turn back
    if (cruise || running && !goal) d.climb = 0.6;
    else if (goal) d.turn = Math.sin(Math.atan2(d.p[0] - moved[0], d.p[2] - moved[2]) - d.heading) < 0 ? -1.2 : 1.2;
    else d.heading += 2;
  }
}

// ---- Radio calibration: learns which axis is which, so any axis order or direction works ----

const CAL_STEPS = ['range', 'rest', 'throttle', 'yaw', 'pitch', 'roll', 'mode', 'reset', 'speed'];
const SWITCHES = ['mode', 'reset', 'speed']; // optional; a radio that was set up before a new one was added is asked only for that one
const newCal = () => ({ step: 0, min: [], max: [], rest: null, map: {}, hold: 0, base: null, found: null });
const calStep = cal => CAL_STEPS[cal.step];
// 1.2 of the 2.0 range: an idle switch axis jumps from 0 to ±1 on the radio's first report, a stick goes further
const movedAxes = cal => cal.min.filter((v, i) => cal.max[i] - v > 1.2).length;
const isTaken = (cal, kind, i) => Object.values(cal.map).some(m => m && m.kind === kind && m.i === i);

function advance(cal, axes, buttons) {
  cal.step++; cal.hold = 0; cal.found = null;
  cal.base = { axes: [...axes], buttons: [...buttons] };
}

// "Continue" was pressed: confirms the first two steps, skips the optional switch steps
function confirmCal(cal, axes, buttons) {
  const name = calStep(cal);
  if (name === 'range' && movedAxes(cal) < 4) return;
  if (name === 'rest') {
    cal.rest = [...axes];
    // A radio's throttle rests at its end. When everything rests in the middle, this is a console controller that the browser does not know
    cal.sprung = axes.every((v, i) => { const range = cal.max[i] - cal.min[i]; return range < 0.5 || Math.abs(v - (cal.max[i] + cal.min[i]) / 2) < 0.2 * range; });
  }
  if (name === 'range' || name === 'rest' || SWITCHES.includes(name)) advance(cal, axes, buttons);
}

function feedCal(cal, axes, buttons, dt) {
  axes.forEach((v, i) => {
    cal.min[i] = Math.min(cal.min[i] ?? v, v);
    cal.max[i] = Math.max(cal.max[i] ?? v, v);
  });
  const name = calStep(cal);
  if (name === 'throttle' || name === 'yaw' || name === 'pitch' || name === 'roll') {
    let best = -1, bestMove = name === 'throttle' && !cal.sprung ? 0.7 : 0.35;
    axes.forEach((v, i) => {
      const range = cal.max[i] - cal.min[i], move = Math.abs(v - cal.rest[i]) / range;
      if (range > 0.5 && !isTaken(cal, 'axis', i) && move > bestMove) { best = i; bestMove = move; }
    });
    cal.hold = best >= 0 && best === cal.found ? cal.hold + dt : 0;
    cal.found = best;
    if (cal.hold > 0.3) {
      cal.map[name] = { kind: 'axis', i: best, sign: Math.sign(axes[best] - cal.rest[best]) };
      advance(cal, axes, buttons);
    }
  } else if (SWITCHES.includes(name)) {
    if (cal.hold < 0.3) { // where the switches are now; axes are all 0 until the radio's first report
      if (axes.some(v => v)) cal.hold += dt;
      cal.base = { axes: [...axes], buttons: [...buttons] };
      return;
    }
    const changed = [
      ...axes.map((v, i) => ({ kind: 'axis', i, off: cal.base.axes[i], on: Math.abs(v - cal.base.axes[i]) > 0.4 })),
      ...buttons.map((v, i) => ({ kind: 'button', i, off: cal.base.buttons[i], on: v !== cal.base.buttons[i] })),
    ].filter(c => c.on && !isTaken(cal, c.kind, c.i));
    if (!cal.found && changed.length) cal.found = changed[0];
    // Wait for the switch to come back, so its return trip is not read as the next switch
    if (cal.found && !changed.length) {
      const { kind, i, off } = cal.found;
      cal.map[name] = { kind, i, off };
      advance(cal, axes, buttons);
    }
  }
}

function readSticks(cal, axes) {
  const centred = name => {
    const { i, sign } = cal.map[name], move = axes[i] - cal.rest[i];
    const v = sign * move / Math.max(0.1, move > 0 ? cal.max[i] - cal.rest[i] : cal.rest[i] - cal.min[i]);
    return Math.abs(v) < 0.02 ? 0 : clamp(v, -1, 1);
  };
  if (cal.sprung) return padSticks(cal.pad ? axes : [centred('yaw'), -centred('throttle'), centred('roll'), -centred('pitch')]);
  const { i, sign } = cal.map.throttle, travel = (axes[i] - cal.min[i]) / (cal.max[i] - cal.min[i]);
  return { throttle: clamp(sign > 0 ? travel : 1 - travel, 0, 1), yaw: centred('yaw'), pitch: centred('pitch'), roll: centred('roll') };
}

function switchOn(cal, name, axes, buttons) {
  const m = cal.map[name];
  if (!m) return false;
  return m.kind === 'axis' ? Math.abs(axes[m.i] - m.off) > 0.4 : buttons[m.i] !== m.off;
}

// ---- Console controllers: the browser puts the sticks and buttons of all those it knows in one order, so they need no calibration ----
const HOVER = (1 / THRUST_TO_WEIGHT) ** (1 / THRUST_CURVE);
const PAD_DEAD = 0.12, PAD_END = 0.95; // worn springs do not come back to the exact centre, and some sticks stop short of the end
const PAD_SWITCHES = { reset: 0, mode: 3, speed: 5 }; // the bottom and the top one of the four buttons, and the right shoulder
const newPad = () => ({
  pad: true, sprung: true, step: CAL_STEPS.length,
  map: Object.fromEntries(Object.entries(PAD_SWITCHES).map(([name, i]) => [name, { kind: 'button', i, off: false }])),
});
// A spring holds the left stick in the middle, so that is where the drone hovers
function padSticks(axes) {
  const [yaw, down, roll, back] = axes.map(v => Math.sign(v) * clamp((Math.abs(v) - PAD_DEAD) / (PAD_END - PAD_DEAD), 0, 1) || 0);
  return { throttle: down > 0 ? HOVER * (1 - down) : HOVER - (1 - HOVER) * down, yaw, pitch: -back || 0, roll };
}
// A button springs back and a switch stays, so every press turns the button on or off. One held from before does not count
function latch(pad, buttons) {
  pad.on ??= [];
  buttons.forEach((v, i) => { if (v && pad.was && !pad.was[i]) pad.on[i] = !pad.on[i]; });
  pad.was = buttons;
  return buttons.map((v, i) => !!pad.on[i]);
}

// ---- Cars: each drives round a closed route, a list of points [x, y, z] about 1 m apart ----
const newCar = (route, at, pace, duck = false) => ({ route, at, pace, duck, speed: pace, stuck: 0, p: route[0], heading: 0, way: 0, pitch: 0, eyes: [], scared: 0, ran: 0, side: 0, lean: 0 });
function onRoute(route, at) {
  const i = Math.floor(at), f = at - i, a = route[i % route.length], b = route[(i + 1) % route.length];
  return a.map((n, k) => n + (b[k] - n) * f);
}
// How fast one can be at each point of a closed route, with the brakes on in time for every bend. straight: no bend here
function speedsOn(route, { top, grip, brake }) {
  const n = route.length, at = i => route[(i + n) % n], flat = (a, b) => Math.hypot(b[0] - a[0], b[2] - a[2]), way = (a, b) => Math.atan2(b[0] - a[0], b[2] - a[2]);
  const free = route.map((p, i) => { const a = at(i - 2), b = at((i + 2) % n), turn = way(p, b) - way(a, p); return Math.sqrt(grip * flat(a, b) / 2 / Math.max(1e-6, Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))))); });
  const speeds = free.map(v => Math.min(top, v));
  for (let i = 2 * n - 1; i >= 0; i--) speeds[i % n] = Math.min(speeds[i % n], Math.sqrt(speeds[(i + 1) % n] ** 2 + 2 * brake * flat(route[i % n], at((i + 1) % n))));
  return { speeds, straight: free.map(v => v >= top) };
}
// A red car always wants to get past the others, and races away from the drone: long sprints, with slower stretches between them.
// The traffic pulls over for it (aside), so it passes along the middle of the road, which is on its left
const ESCAPE = { sees: 45, keeps: 6, top: 20, sprint: 6, rest: 3, tired: 14, pass: 16, pull: 11, grip: 14, brake: 10, lane: 2.1, aside: -0.9 }, escapes = new WeakMap();
function runAway(car, cars, dt, walkers) {
  if (!escapes.has(car.route)) escapes.set(car.route, speedsOn(car.route, ESCAPE));
  const { speeds, straight } = escapes.get(car.route), n = car.route.length, index = ahead => Math.floor(car.at + ahead) % n;
  const s = Math.sin(car.way), c = Math.cos(car.way), patient = car.stuck < 4, quick = car.scared > 0 ? ESCAPE.top : ESCAPE.pass, seen = [];
  for (const o of cars) { // where the others are, seen from this car's lane: f ahead, l to the left
    const x = o.p[0] - car.p[0], z = o.p[2] - car.p[2], f = x * s + z * c;
    if (o !== car && f > -12 && f < 90 && Math.abs(o.p[1] - car.p[1]) < 4) seen.push({ o, f, l: x * c - z * s + car.side, with: Math.cos(o.heading - car.way) });
  }
  const slow = seen.filter(q => q.with > 0.6 && Math.abs(q.l) < 2 && q.f > -7 && q.f < 30 && q.o.speed < quick - 2);
  const beside = seen.some(q => Math.abs(q.l) < 2 && Math.abs(q.f) < 7), last = slow.reduce((m, q) => Math.max(m, q.f), 0);
  // The whole way past the slow ones has to be straight, and who is near has to have made room; those far away still will
  const pace = Math.max(0, ...slow.map(q => q.o.speed)), more = Math.max(0, car.speed - pace), time = Math.max((last + 9) / (quick - pace), (Math.sqrt(more ** 2 + 2 * ESCAPE.pull * (last + 9)) - more) / ESCAPE.pull), long = pace * time + last + 9;
  const past = slow.length && long < 85 && [0, 5, 10, 15, 20, 30, 40, 50, 60, 70, 80].every(d => d > long + 8 || straight[index(d)])
    && !seen.some(q => Math.abs(q.l - ESCAPE.lane) < 2.3 && q.f > -7 && q.f < Math.min(45, long + 8));
  car.out = past || car.side > 1 && beside;
  const want = car.out ? ESCAPE.lane : car.scared > 0 && straight[index(0)] && straight[index(6)] ? 0.35 * Math.sin(car.at / 5) : 0; // a nervous driver weaves
  const slide = clamp((want - car.side) * 3, -0.3 * car.speed, 0.3 * car.speed), side = car.side + slide * dt;
  // What is in the way, on the line it is going to drive
  const eyes = [], stop = 11 + car.speed ** 2 / 16;
  let goal = Math.min(speeds[index(0)], speeds[index(2)]), blocked = false;
  const breath = car.out ? quick : car.scared > 0 ? car.ran % (ESCAPE.sprint + ESCAPE.rest) < ESCAPE.sprint ? ESCAPE.top : ESCAPE.tired : car.pace;
  goal = Math.min(goal, Math.max(breath, car.speed - 3 * dt));
  for (let ahead = 3.5; ahead < stop; ahead += 2) {
    const p = onRoute(car.route, car.at + ahead), l = want + (side - want) * Math.exp(-ahead / 4);
    eyes.push([p[0] + c * l, p[1], p[2] - s * l]);
  }
  const limit = (gap, speed) => { goal = Math.min(goal, Math.sqrt(speed ** 2 + 2 * ESCAPE.brake * Math.max(0, gap))); if (gap <= 0.3 && speed < 0.5) blocked = true; };
  const hits = (p, d) => eyes.findIndex(e => (e[0] - p[0]) ** 2 + (e[2] - p[2]) ** 2 < d * d && Math.abs(e[1] - p[1]) < 1.5);
  for (const { o, f, with: along } of seen) if (f > 0 && f < 40) {
    const i = hits(o.p, 2.3);
    if (i < 0 || along <= 0.6 && !patient) continue;
    if (along > 0.6) limit(f - 6, f < 5.5 ? 0.6 * o.speed : o.speed); else limit(Math.min(f, 5.5 + 2 * i) - 7, 0);
  }
  if (patient) for (const w of walkers) { const i = hits(w, 1.6); if (i >= 0) limit(2 * i - 0.5, 0); }
  car.eyes = eyes;
  car.side = side;
  return { goal, blocked, steer: Math.atan2(slide, Math.max(4, car.speed)) };
}
// from: the drone. walkers: ducks, which cars stop for. moves: which cars take their step now, the others are only in the way
function stepCars(cars, dt, from, walkers = [], moves = () => true) {
  const near = (a, b, d) => { const x = a[0] - b[0], z = a[2] - b[2]; return x * x + z * z < d * d && Math.abs(a[1] - b[1]) < 1.5; }; // Math.hypot is several times slower
  const isRed = c => c.duck && !c.kind, reds = cars.filter(isRed); // they come fast, so they are seen from further away
  const xs = Float64Array.from(cars, c => c.p[0]), zs = Float64Array.from(cars, c => c.p[2]);
  const close = cars.map(() => []); // most pairs are far apart, so these are found first
  for (let i = 0; i < cars.length; i++) for (let j = 0; j < i; j++) { const d = isRed(cars[i]) || isRed(cars[j]) ? 45 : 24; if (Math.abs(xs[i] - xs[j]) < d && Math.abs(zs[i] - zs[j]) < d) { close[i].push(j); close[j].push(i); } }
  cars.forEach((car, i) => {
    if (!moves(car)) return;
    const red = isRed(car);
    if (red) car.scared = Math.hypot(...car.p.map((n, k) => n - from[k])) < ESCAPE.sees ? ESCAPE.keeps : car.scared - dt;
    car.ran = car.scared > 0 ? car.ran + dt : 0;
    if (red) {
      const { goal, blocked, steer } = runAway(car, cars, dt, walkers), before = car.speed;
      car.stuck = blocked && car.speed < 0.3 || car.stuck >= 4 && car.stuck < 7 ? car.stuck + dt : 0;
      car.speed = Math.max(0, car.speed + clamp(goal - car.speed, -12 * dt, ESCAPE.pull * dt));
      car.lean += (clamp((car.speed - before) / (dt || 1) * 0.004, -0.035, 0.03) - car.lean) * Math.min(1, 5 * dt); // the nose comes up when it accelerates
      return placeCar(car, dt, steer);
    }
    const points = [3.5, 5.5, 7.5, 9.5].map(ahead => onRoute(car.route, car.at + ahead)), [a, , , b] = points;
    const bend = Math.abs(Math.sin(Math.atan2(b[0] - a[0], b[2] - a[2]) - car.way));
    let goal = car.pace * (car.duck && car.kind && Math.hypot(...car.p.map((n, k) => n - from[k])) < 15 ? 1.2 : 1);
    if (car.kind === 'speedboat' ? bend > 0.5 : bend > 0.15) goal = Math.min(goal, 4.5);
    const patient = car.stuck < 4; // two cars that wait for each other: after a while one just goes
    const blocked = close[i].some(j => {
      const o = cars[j];
      if (!near(o.p, car.p, isRed(o) ? 45 : 22)) return false;
      const along = Math.cos(o.heading - car.heading) > 0.6;
      if (points.some(q => near(q, o.p, 2.5))) return along || patient && (j < i || o.speed < 0.5 || isRed(o));
      return patient && (j < i || isRed(o)) && !along && o.eyes.some(e => points.some(q => near(q, e, 2.2))) && !o.eyes.some(e => near(e, car.p, 2.5)); // our ways cross
    })
      || patient && walkers.some(w => points.some(q => near(q, w, 1.6)));
    car.eyes = points;
    car.stuck = blocked && car.speed < 0.3 ? car.stuck + dt : patient ? 0 : car.stuck + dt > 7 ? 0 : car.stuck + dt;
    car.speed = Math.max(0, car.speed + clamp((blocked ? 0 : goal) - car.speed, -12 * dt, 3 * dt));
    // On a straight, pull over for a red car that comes from behind or towards us
    const s = Math.sin(car.way), c = Math.cos(car.way), room = !car.kind && bend < 0.05 && reds.some(o => {
      const x = o.p[0] - car.p[0], z = o.p[2] - car.p[2], same = Math.cos(o.way - car.way), f = (x * s + z * c) * Math.sign(same);
      return f > -60 && f < 8 && Math.abs(same) > 0.6 && Math.abs(x * c - z * s) < 7 && Math.abs(o.p[1] - car.p[1]) < 4;
    });
    const most = Math.min(1.4, 0.3 * car.speed), slide = clamp(((room ? ESCAPE.aside : 0) - car.side) * 3, -most, most);
    car.side += slide * dt;
    car.lean = 0;
    placeCar(car, dt, Math.atan2(slide, Math.max(4, car.speed)));
  });
}
function placeCar(car, dt, steer = 0) {
  car.at = (car.at + car.speed * dt) % car.route.length;
  const back = onRoute(car.route, car.at + car.route.length - 1.3), front = onRoute(car.route, car.at + 1.3), way = front.map((n, k) => n - back[k]);
  car.p = front.map((n, k) => (n + back[k]) / 2);
  car.way = Math.atan2(way[0], way[2]);
  car.p[0] += Math.cos(car.way) * car.side;
  car.p[2] -= Math.sin(car.way) * car.side;
  car.heading = car.way + steer;
  car.pitch = Math.atan2(way[1], Math.hypot(way[0], way[2])) + car.lean;
}

if (typeof module !== 'undefined') module.exports = { newDrone, step, nearestOnWay, newDuck, alarmDuck, stepDuck, collide, collideRock, newCar, stepCars, speedsOn, passedGate, newCal, calStep, confirmCal, feedCal, readSticks, switchOn, newPad, latch, rotate, rad, THRUST_TO_WEIGHT, THRUST_CURVE };
