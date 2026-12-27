const test = require('node:test'), assert = require('node:assert');
const Waves = require('./waves.js');
const seeded = (s = 7) => () => (s = (s * 16807) % 2147483647) / 2147483647;

test('a big wave every 10 seconds on average, 20 at most', () => {
  const random = seeded(), gaps = Array.from({ length: 20000 }, () => Waves.gap(random)), mean = gaps.reduce((a, b) => a + b) / gaps.length;
  assert.ok(Math.abs(mean - 10) < 0.3, `mean ${mean}`);
  assert.ok(Math.max(...gaps) <= 20 && Math.min(...gaps) >= 6);
  const w = Waves.create({}, seeded(3)), before = w.launched;
  for (let i = 0; i < 6000; i++) w.step(0.1);
  assert.ok(Math.abs((w.launched - before) - 60) < 12, `${w.launched - before} waves in 10 minutes`);
});

test('two big waves never run into each other: 20 minutes, real surfaces, with open water between them', () => {
  const w = Waves.create({}, seeded(4)), at = [], before = w.launched;
  const span = (v, x) => { // where it stands more than 0.4 m above the sea, and its highest point
    let lo = Infinity, hi = -Infinity, top = 0, crest = 0;
    for (let j = 0; j < 75; j += 1.5) { const [z, y] = w.point(v, x, j, at), h = y - Waves.SEA; if (h > 0.4) { lo = Math.min(lo, z); hi = Math.max(hi, z); } if (h > top) { top = h; crest = z; } }
    return { lo, hi, top, crest };
  };
  let pairs = 0;
  for (let i = 0; i < 4800; i++) {
    w.step(0.25);
    const live = w.big.filter(v => v.live);
    live.forEach((a, n) => live.slice(n + 1).forEach(b => {
      for (let x = Math.max(a.x0, b.x0) + 10; x < Math.min(a.x0, b.x0) + a.wide; x += 12) {
        const p = span(a, x), q = span(b, x);
        if (p.top < 0.4 || q.top < 0.4) continue;
        pairs++;
        const open = Math.max(p.lo - q.hi, q.lo - p.hi), apart = Math.abs(p.crest - q.crest);
        assert.ok(open > 12, `${open.toFixed(1)} m of open water, ages ${a.age.toFixed(1)} and ${b.age.toFixed(1)}`);
        if (Math.min(p.top, q.top) > 1.5) assert.ok(apart > 30, `crests ${apart.toFixed(1)} m apart, ages ${a.age.toFixed(1)} and ${b.age.toFixed(1)}`);
      }
    }));
  }
  assert.ok(pairs > 5000, `${pairs} pairs`);
  assert.ok(Math.abs(1200 / (w.launched - before) - 10) < 1, `one every ${(1200 / (w.launched - before)).toFixed(1)} s`);
});

// The middle line of the tube, 42 % of the wave's height up: straight, like somebody who lines up from far away
const TUBE = { from: 4, to: 88 }, middle = (v, x) => v.z + v.bend * Math.sin(x * 0.045 + v.seed) - 0.53 * v.h;

test('a straight flight goes in at one end of the tube and out at the other and stays dry, without luck', () => {
  const w = Waves.create({}, seeded(5)), seen = new Set(), dt = 1 / 40;
  let flights = [], flown = 0, under = 0;
  for (let n = 0; n < 40 * 150; n++) {
    w.step(dt);
    for (const v of w.big) {
      if (!v.live || v.s > 0 || seen.has(v.seed)) continue;
      seen.add(v.seed);
      for (const speed of [8, 12]) for (const way of [1, -1]) for (const late of [0, 0.5, 1]) for (const [ey, ez] of [[0, 0], [0.6, 0.6], [0.6, -0.6], [-0.6, 0.6], [-0.6, -0.6]]) {
        const last = 14 - (TUBE.to - TUBE.from) / speed + (way === v.dir ? 1.5 : 0); // the tube falls in from the end where it broke first
        flights.push({ v, start: 3.4 + late * (last - 3.4), speed, way, ey, ez });
      }
    }
    flights = flights.filter(f => {
      const { v } = f;
      if (v.s < f.start) return true;
      f.x ??= v.x0 + (f.way > 0 ? TUBE.from : TUBE.to); f.y ??= Waves.SEA + 0.42 * v.h + f.ey; f.z ??= middle(v, v.x0 + v.wide / 2) + f.ez; // the pilot only follows the slow drift of the wave
      f.x += f.way * f.speed * dt; f.z -= v.kind.speeds[1] * dt;
      assert.ok(!w.wet(f.x, f.y, f.z), `wet at ${(f.x - v.x0).toFixed(1)} m, ${f.speed} m/s, s ${v.s.toFixed(1)}, off by ${f.ey} ${f.ez}`);
      if (Math.abs(f.x - v.x0 - v.wide / 2) < 14) { assert.ok(w.wet(f.x, Waves.SEA + 0.5 * v.h, middle(v, f.x) + 1.18 * v.h), 'the wave stands beside it'); assert.ok(w.point(v, f.x, 24)[1] > f.y + 1, 'and the lip hangs over it'); under++; }
      if (f.way > 0 ? f.x < v.x0 + TUBE.to : f.x > v.x0 + TUBE.from) return true;
      flown++;
    });
  }
  assert.ok(seen.size >= 10 && flown >= 500 && under > 1000, `${seen.size} waves, ${flown} flights`);
});

test('the lip, its curtain and the spray wet nobody, thick water does', () => {
  const w = Waves.create({}, seeded(9));
  let v;
  while (!(v = w.big.find(b => b.live && Math.abs(b.s - 6) < 0.03))) w.step(1 / 40);
  for (let x = v.x0 + 24; x < v.x0 + v.wide - 24; x += 3) {
    const mid = middle(v, x), y = Waves.SEA + 0.35 * v.h;
    for (let z = mid; z > mid - 2 * v.h; z -= 0.1) assert.ok(!w.wet(x, y, z), 'out sideways through the curtain');
    for (let up = 0; up < 8; up += 0.1) assert.ok(!w.wet(x, y + up, mid - 0.37 * v.h), 'and up through the lip');
    assert.ok(w.wet(x, y, mid + 1.28 * v.h) && w.wet(x, Waves.SEA + 0.7 * v.h, mid + 1.18 * v.h), 'the wave itself is water');
    assert.ok(!w.wet(x, Waves.SEA + 1.1 * v.h, mid + 0.5 * v.h), 'with air above');
  }
});

test('surfers: nearly every wave is ridden, in the tube, and they come back', () => {
  const world = {}, w = Waves.create(world, seeded(11)), ridden = new Set(), before = w.launched;
  let inside = 0, middle = 0;
  for (let i = 0; i < 20 * 600; i++) {
    const was = w.surfers.map(s => [...s.p]);
    w.step(1 / 20);
    w.surfers.forEach((s, k) => {
      assert.ok(s.p.every(Number.isFinite));
      assert.ok(Math.hypot(...s.p.map((v, n) => v - was[k][n])) < 1.3, `${s.state} jumped ${Math.hypot(...s.p.map((v, n) => v - was[k][n]))}`);
      if (s.state !== 'ride') return;
      ridden.add(s.wave.seed);
      if (Math.abs(s.p[0] - s.wave.x0 - s.wave.wide / 2) > 12) return;
      middle++; if (!w.wet(s.p[0], s.p[1] + 1, s.p[2] - 0.3) && w.point(s.wave, s.p[0], 26)[1] > s.p[1] + 2) inside++;
    });
  }
  assert.ok(ridden.size >= 0.9 * (w.launched - before), `${ridden.size} of ${w.launched - before} waves`);
  assert.ok(inside > 0.85 * middle, `${inside} of ${middle}`);
  assert.ok(w.surfers.some(s => s.state === 'wait'));
  assert.strictEqual(typeof world.swell(-250, 440), 'number');
});

test('calm water and dry land stay dry; the shore waves reach the sand', () => {
  const w = Waves.create({}, seeded(2));
  let reach = 999;
  for (let i = 0; i < 1200; i++) {
    w.step(0.05);
    for (const p of [[0, -1.5, 500], [-250, 0, 420], [-300, 4.5, 500]]) assert.ok(!w.wet(...p));
    for (let z = 440; z > 424; z -= 0.5) if (w.swell(-250, z) > 0.05) reach = Math.min(reach, z);
  }
  assert.ok(reach < 429.5 && reach > 424, `reach ${reach}`);
});
