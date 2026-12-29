// Waves: small ones that run up the beach, and a corner with big hollow ones that surfers ride and the drone can fly through.
// One table holds the shape of a breaking wave through time; the drawing (on the graphics card) and the water test read the same table.
const Waves = (() => {
  const { sin, max, min, hypot, atan2, floor, abs, exp, PI } = Math;
  const clamp = (v, lo, hi) => max(lo, min(hi, v)), smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t;
  const SEA = -1.6, ROWS = 120, FROM = -8, TO = 9, LAND = 1.4, EDGE = 16; // seconds before and after the lip starts to fall; when it lands; metres over which a wave dies out sideways

  // ---- The shape. One curve from the back of the wave over the crest, out along the top of the lip, round its tip, back along the underside,
  // down the wall of the tube and out over the flat water in front: forward and up in wave heights, and foam.
  const BACK = 18, OVER = 14, TIP = 5, UNDER = 12, WALL = 15, FRONT = 8, POINTS = BACK + OVER + TIP + UNDER + WALL + FRONT, EDGEPOINT = BACK + OVER + 2, FACE = BACK + OVER + TIP + UNDER + 10.5;
  const curl = (a, b, c, d, t) => b + t / 2 * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a))); // a smooth line through b and c
  const along = (keys, n) => Array.from({ length: n }, (_, k) => { const t = k / (n - 1) * (keys.length - 1), i = min(floor(t), keys.length - 2), at = m => keys[clamp(m, 0, keys.length - 1)]; return keys[0].map((_, v) => curl(at(i - 1)[v], at(i)[v], at(i + 1)[v], at(i + 2)[v], t - i)); });
  const flight = [[-.02, .93, 0]]; // the way the lip flies: straight on, then ever steeper down, with the length so far
  for (let f = .01; f <= 1.2; f += .01) { const u = .93 - .93 * (max(0, f - .15) / 1.05) ** 2.6, [a, b, l] = flight.at(-1); flight.push([f, u, l + hypot(f - a, u - b)]); }
  const REACH = flight.at(-1)[2], hump = (tall, foam) => Array.from({ length: POINTS }, (_, j) => { const f = -4 + 7 * j / (POINTS - 1); return [f, tall * (exp(-((f / (f < 0 ? 1.5 : .75)) ** 2)) - .0008), foam * smooth(-4, -3, f) * smooth(3, 2.2, f)]; });
  function thrown(p) {
    const out = (.08 + .92 * (p / LAND) ** 1.25) * REACH, hollow = smooth(-.2, 1.1, p), landed = smooth(1.1, LAND, p), top = [], under = [];
    const lip = k => { // the middle of the lip at this part of its length, which way is up, and half its thickness
      const l = k * out, i = clamp(flight.findIndex(q => q[2] >= l), 1, flight.length - 1), a = flight[i - 1], b = flight[i], t = (l - a[2]) / (b[2] - a[2]), d = b[2] - a[2];
      return [mix(a[0], b[0], t), mix(a[1], b[1], t), -(b[1] - a[1]) / d, (b[0] - a[0]) / d, .04 + .045 * (1 - k) ** 2.5];
    };
    for (let i = 0; i < OVER; i++) { const k = i / (OVER - 1), [f, u, x, y, thick] = lip(k); top.push([f + x * thick, u + y * thick, mix(.25, .12 + .88 * k ** 3, hollow)]); }
    for (let i = 0; i < UNDER; i++) { const k = 1 - i / (UNDER - 1), [f, u, x, y, thick] = lip(k); under.push([f - x * thick, u - y * thick, hollow * k ** 7]); }
    const [f, u, x, y, thick] = lip(1), tip = Array.from({ length: TIP }, (_, i) => { const a = PI / 2 - PI * (i + 1) / (TIP + 1), c = Math.cos(a), s = sin(a); return [f + (x * s + y * c) * thick, u + (y * s - x * c) * thick, mix(.3, 1, hollow)]; });
    const round = [[-.02, .845], [-.17, .78], [-.27, .64], [-.3, .48], [-.25, .3], [-.12, .15], [.1, .065], [.4, .025], [.85, .02]], steep = [[-.01, .845], [0, .76], [.02, .62], [.05, .48], [.11, .33], [.22, .19], [.4, .09], [.62, .04], [.95, .02]];
    const back = along([[-4, 0], [-3.1, .045], [-2.3, .18], [-1.6, .41], [-1, .69], [-.55, .89], [-.25, .985], [-.06, 1.013]], BACK).map(([f, u]) => [f, u, .15 * hollow * smooth(-1.6, -.4, f)]);
    const wall = along(steep.map((a, i) => a.map((v, n) => mix(v, round[i][n], hollow))), WALL).map(([f, u]) => [f, u, landed * .3 * smooth(.45, .85, f)]);
    const front = [1.02, 1.2, 1.4, 1.62, 1.88, 2.2, 2.6, 3].map(f => [f, .02 * smooth(2.6, 1, f) + .09 * landed * exp(-(((f - 1.5) / .24) ** 2)), landed * smooth(.7, 1.15, f) * smooth(2.8, 1.7, f)]);
    return [...back, ...top, ...tip, ...under, ...wall, ...front];
  }
  const heap = [...along([[-4, 0, 0], [-3.2, .035, .4], [-2.4, .11, .6], [-1.6, .27, .8], [-.9, .46, .95], [-.3, .6, 1]], BACK), ...along([[-.2, .615, 1], [.3, .62, 1], [.8, .56, 1], [1.2, .43, 1], [1.45, .3, 1]], OVER),
    ...along([[1.48, .28, 1], [1.62, .19, 1]], TIP), ...along([[1.64, .175, 1], [1.84, .08, 1]], UNDER), ...along([[1.86, .07, 1], [2.05, .03, .9], [2.3, .012, .7]], WALL), ...along([[2.33, .01, .6], [2.65, 0, .25], [3, 0, 0]], FRONT)];
  const KEYS = [[-8, hump(.35, 0)], [-3, hump(.62, 0)], [0, thrown(0)], [LAND, thrown(LAND)], [2.9, heap], [6, hump(.2, .75)], [9, hump(.02, 0)]];
  // Red, green, blue: the curve. Alpha: how much water the sunlight comes through. The second half holds the length along the curve and what is lip or tube.
  const TABLE = new Float32Array(ROWS * 2 * POINTS * 4), SUNWARD = [-.5, .86];
  for (let r = 0; r < ROWS; r++) {
    const s = FROM + (TO - FROM) * r / (ROWS - 1), k = clamp(KEYS.findIndex(q => q[0] >= s), 1, KEYS.length - 1), [s0, a] = KEYS[k - 1], [s1, b] = KEYS[k], m = (s - s0) / (s1 - s0);
    const soften = list => list.map((v, j) => j && j < POINTS - 1 ? v.map((n, i) => (list[j - 1][i] + 2 * n + list[j + 1][i]) / 4) : v);
    let now = s > 0 && s < LAND ? thrown(s) : a.map((p, i) => p.map((v, n) => mix(v, b[i][n], m)));
    for (let i = 0; i < 2; i++) now = soften(now);
    let length = 0, thick = now.map(([f, u], j) => {
      const p = now[max(j - 1, 0)], q = now[min(j + 1, POINTS - 1)], l = hypot(q[0] - p[0], q[1] - p[1]) || 1, nx = -(q[1] - p[1]) / l, ny = (q[0] - p[0]) / l, [dx, dy] = nx * SUNWARD[0] + ny * SUNWARD[1] < 0 ? SUNWARD : [-nx, -ny];
      let far = 1.6;
      for (let i = 0; i < POINTS - 1; i++) {
        if (abs(i + .5 - j) < 2) continue;
        const [x, y] = now[i], ex = now[i + 1][0] - x, ey = now[i + 1][1] - y, det = ex * dy - ey * dx, t = (ex * (y - u) - ey * (x - f)) / det, v = (dx * (y - u) - dy * (x - f)) / det;
        if (t > 0 && t < far && v >= 0 && v <= 1) far = t;
      }
      return [far];
    });
    for (let i = 0; i < 3; i++) thick = soften(thick);
    now.forEach((v, j) => {
      const at = (r * POINTS + j) * 4, more = at + ROWS * POINTS * 4;
      TABLE.set(v, at); TABLE[at + 3] = thick[j][0];
      if (j) length += hypot(v[0] - now[j - 1][0], v[1] - now[j - 1][1]);
      TABLE[more] = length; TABLE[more + 1] = smooth(-3, -.3, s) * smooth(4, 2.4, s) * smooth(BACK - 3, BACK + 6, j) * smooth(POINTS - 7, POINTS - 13, j);
    });
  }

  // ---- Where a wave is: phase, crest line and height along x. The same lines stand in the shader below.
  // The break runs along the wave; every part of a big one then stays a tube for a while (hold) and falls in. Towards the sides it breaks less and less, so both ends stay open.
  const aside = (w, x) => min(x - w.x0, w.x0 + w.wide - x);
  function phase(w, x) {
    const wobble = w.wobble * (sin(x * .07 + w.seed) + .6 * sin(x * .19 + w.seed * 2)), q = w.s - (w.dir > 0 ? x - w.x0 : w.x0 + w.wide - x) / w.peel + wobble;
    const p = q - clamp(q - LAND + .09 * (1 + sin(x * .5 + w.seed * 3) * sin(x * .23 + w.seed)), 0, w.hold), // the lip does not reach the water everywhere
      side = LAND + (aside(w, x) - w.open) * .17 + max(0, q - LAND - w.hold) * 1.5 + wobble;
    return min(p, side) - max(.5 - abs(p - side), 0) ** 2 * .5;
  }
  const crest = (w, x) => w.z + w.bend * sin(x * .045 + w.seed);
  const tall = (w, x) => w.h * smooth(0, EDGE, aside(w, x)) * (1 + .05 * sin(x * .21 + w.seed));
  const row = (w, x) => clamp((phase(w, x) - FROM) / (TO - FROM), 0, 1) * (ROWS - 1);
  function point(w, x, j, out = []) { // [z, y] of point j (may lie between two) of the wave at x
    const r = row(w, x), r0 = min(floor(r), ROWS - 2), j0 = min(floor(j), POINTS - 2), mr = r - r0, mj = j - j0, h = tall(w, x);
    const at = n => { const a = (r0 * POINTS + j0) * 4 + n, b = a + POINTS * 4; return (TABLE[a] * (1 - mj) + TABLE[a + 4] * mj) * (1 - mr) + (TABLE[b] * (1 - mj) + TABLE[b + 4] * mj) * mr; };
    out[0] = crest(w, x) - at(0) * h; out[1] = SEA - .05 + at(1) * h;
    return out;
  }
  const curve = new Float32Array(POINTS * 2); // z and y of all points of a wave at x
  function cut(w, x, h) {
    const r = row(w, x), r0 = min(floor(r), ROWS - 2), m = r - r0, z = crest(w, x);
    for (let j = 0, a = r0 * POINTS * 4; j < POINTS; j++, a += 4) { curve[2 * j] = z - mix(TABLE[a], TABLE[a + POINTS * 4], m) * h; curve[2 * j + 1] = SEA - .05 + mix(TABLE[a + 1], TABLE[a + 1 + POINTS * 4], m) * h; }
  }

  // Big ones break on four reefs, two beside two, turn by turn. A wave lives longer than two or three gaps, and its white water runs 60 m on: only so far apart does none run into another.
  // The order is a round trip for the surfers: every ride ends where the next reef starts to break. The speeds: coming in, as a tube, as white water.
  const REEF = { wide: 92, speeds: [5, 1.1, 3], breaks: 5, peel: 18, rate: 1, wobble: .1, hold: 12, open: 27, bend: .25, life: 29 };
  const BIG = [[-442, 648, 1], [-346, 618, 1], [-346, 542, -1], [-442, 572, -1]].map(([x0, z, dir]) => ({ ...REEF, x0, z, dir }));
  const SMALL = { x0: -347, wide: 214, z: 453, speeds: [2, 2, 2], breaks: 7, peel: 250, rate: 1.6, wobble: .8, hold: .4, open: -1e4, bend: 1.5, life: 14.5, dir: 1 };
  // From one big wave to the next: 6 to 20 seconds, 10 on average
  const gap = random => 6 + 14 * random() ** 2.5;

  function create(World, random = Math.random) {
    const slot = kind => ({ ...kind, kind, live: false, age: 0, h: 0, z: 0, s: 0, peel: kind.peel / kind.rate, seed: 0 });
    const big = Array.from({ length: 6 }, () => slot(BIG[0])), small = Array.from({ length: 3 }, () => slot(SMALL)), all = [...big, ...small];
    let nextBig = 1, nextSmall = 0, launched = 0;
    function launch(list, kind, size) {
      const w = list.find(v => !v.live);
      if (!w) return;
      return Object.assign(w, kind, { kind, live: true, age: 0, size, seed: random() * 6.28, peel: kind.peel / kind.rate });
    }

    // Is this point in the water of a wave? Count how often the curve passes above it: once is water, twice is the air of the tube.
    // Only well inside counts (DEEP metres), so the lip, the curtain and the spray never do.
    const DEEP = .3;
    function wet(x, y, z) {
      for (const w of all) {
        if (!w.live || x < w.x0 || x > w.x0 + w.wide || y > SEA + w.h * 1.05) continue;
        const h = tall(w, x);
        if (h < .1 || abs(crest(w, x) - z) > 4 * h) continue;
        cut(w, x, h);
        let above = 0, near = 9;
        for (let j = 0; j < 2 * POINTS - 2; j += 2) {
          const pz = curve[j], py = curve[j + 1], dz = curve[j + 2] - pz, dy = curve[j + 3] - py;
          if (pz > z !== pz + dz > z && py + dy * (z - pz) / dz > y) above++;
          const t = clamp(((z - pz) * dz + (y - py) * dy) / (dz * dz + dy * dy + 1e-9), 0, 1);
          near = min(near, hypot(pz + dz * t - z, py + dy * t - y));
        }
        if (above % 2 && near > DEEP) return true;
      }
      return false;
    }
    // How far the water stands above the calm sea, for whatever floats; under a falling lip that is the water below it
    function swell(x, z) {
      let top = 0;
      for (const w of all) {
        if (!w.live || x < w.x0 || x > w.x0 + w.wide) continue;
        const h = tall(w, x);
        if (h < .05 || abs(crest(w, x) - z) > 4 * h) continue;
        cut(w, x, h);
        let low = 9;
        for (let j = 0; j < 2 * POINTS - 2; j += 2) { const a = curve[j], b = curve[j + 2]; if (a > z !== b > z) low = min(low, curve[j + 1] + (curve[j + 3] - curve[j + 1]) * (z - a) / (b - a) - SEA); }
        if (low < 9) top = max(top, low);
      }
      return top;
    }

    // ---- Surfers wait beside the break, paddle for a wave, ride it from end to end through the tube, and paddle to the next reef.
    const IN = 17, OUT = REEF.wide - 15, PACE = 6.6;
    const line = (reef, i) => [BIG[reef].dir < 0 ? BIG[reef].x0 + REEF.wide - i % 6 * 2.6 : BIG[reef].x0 - 4 + i % 6 * 3, BIG[reef].z - 17 + i % 2 * 5 + floor(i / 6) * 2.5];
    const surfers = Array.from({ length: 12 }, (_, i) => ({ reef: i % 4, spot: i, home: line(i % 4, i), p: [0, SEA, 0], yaw: 0, lean: 0, pitch: 0, pose: 'sit', state: 'wait', beat: random() * 6 }));
    for (const s of surfers) { s.p[0] = s.home[0]; s.p[2] = s.home[1]; }
    const beside = (w, u) => w.dir > 0 ? w.x0 + u : w.x0 + w.wide - u; // u metres along the wave from the end where it breaks first
    function send(w) {
      const start = beside(w, IN), free = surfers.filter(s => s.state === 'wait' && BIG[s.reef] === w.kind).sort((a, b) => abs(a.p[0] - start) - abs(b.p[0] - start)).slice(0, 2);
      free.forEach((s, i) => Object.assign(s, { state: 'go', wave: w, off: REEF.breaks + IN / REEF.peel + (i ? 2 : .4), from: [s.p[0], s.p[2]] }));
    }
    const turn = (s, to, dt) => { const d = to - s.yaw; s.yaw += (d - 2 * PI * Math.round(d / (2 * PI))) * min(1, 3 * dt); };
    function surf(s, time, dt) {
      const w = s.wave, at = s.p;
      if (s.state === 'wait') {
        const ease = min(1, 2 * dt); at[0] += (s.home[0] + sin(time * .21 + s.beat) - at[0]) * ease; at[2] += (s.home[1] + .8 * sin(time * .17 + s.beat * 2) - at[2]) * ease;
        at[1] = SEA + swell(at[0], at[2]) + .04 * sin(time * 1.4 + s.beat);
        s.pose = 'sit'; s.lean = .06 * sin(time + s.beat); s.pitch = 0; turn(s, PI + .5 * sin(s.beat * 5), dt); // they look out to sea for the next one
      } else if (s.state === 'go') {
        const k = clamp(w.age / s.off, 0, 1), x = beside(w, IN), end = point(w, x, FACE);
        at[0] = mix(s.from[0], x, k); at[2] = mix(s.from[1], end[0], k * k);
        at[1] = mix(SEA + swell(at[0], at[2]), end[1], smooth(.8, 1, k));
        s.pose = w.age > s.off - .5 ? 'stand' : 'lie'; s.lean = 0; s.pitch = 0; turn(s, k > .85 ? -.9 * w.dir : -.15 * w.dir, dt);
        if (k === 1) { s.state = 'ride'; s.since = w.age; }
      } else if (s.state === 'ride') {
        const t = w.age - s.since, u = IN + PACE * t, x = beside(w, u), j = FACE + 1.2 * sin(t * 1.3), a = point(w, x, j - .5), b = point(w, x, j + .5);
        at[0] = x; at[1] = (a[1] + b[1]) / 2 + .02; at[2] = (a[0] + b[0]) / 2;
        s.pose = 'stand'; s.lean = w.dir * clamp(atan2(a[1] - b[1], a[0] - b[0]), -.2, 1) * .75; s.pitch = 0; turn(s, atan2(-w.dir * PACE, 1.5), dt);
        if (u > OUT) {
          s.reef = (s.reef + 1) % 4; s.home = line(s.reef, s.spot);
          const side = beside(w, w.wide + (w.dir > 0 ? 0 : 5));
          Object.assign(s, { state: 'back', way: [[side, at[2] + 2], [side, s.home[1]], s.home], wave: null });
        }
      } else {
        const [gx, gz] = s.way[0], dx = gx - at[0], dz = gz - at[2], d = hypot(dx, dz), step = min(d, (s.way.length === 3 ? PACE : 4) * dt);
        if (d > .01) { at[0] += dx / d * step; at[2] += dz / d * step; turn(s, atan2(-dx, -dz), dt); }
        at[1] += clamp(SEA + swell(at[0], at[2]) - at[1], -6 * dt, 6 * dt); s.lean *= 1 - min(1, 4 * dt); s.pose = s.way.length === 3 ? 'stand' : 'lie';
        if (d < .3 && !(s.way.shift(), s.way.length)) s.state = 'wait';
      }
    }

    let time = 0;
    function step(dt) {
      time += dt;
      if ((nextBig -= dt) <= 0) { const w = launch(big, BIG[launched % 4], 5.2 + .8 * random()); nextBig += gap(random); if (w) { launched++; send(w); } }
      if ((nextSmall -= dt) <= 0) { launch(small, SMALL, .6 + .3 * random()); nextSmall += 5.5 + 2.5 * random(); }
      for (const w of all) {
        if (!w.live) continue;
        const k = w.kind, falls = k.breaks + (LAND + k.hold) / k.rate + 2;
        w.age += dt; w.live = w.age < k.life;
        w.z -= dt * mix(mix(k.speeds[0], k.speeds[1], smooth(k.breaks - 1, k.breaks + 2, w.age)), k.speeds[2], smooth(falls, falls + 3, w.age));
        w.h = w.size * smooth(0, k.breaks * .9, w.age) * (k === SMALL ? 1 : mix(1, .45, smooth(falls, k.life, w.age))); w.s = (w.age - k.breaks) * k.rate;
      }
      for (const s of surfers) surf(s, time, dt);
    }
    for (let i = 0; i < 400; i++) step(.1); // the sea is already moving when the game starts
    World.swell = swell;
    return { big, small, all, surfers, step, wet, swell, point, get launched() { return launched; }, get time() { return time; } };
  }

  // ---- Drawing: one grid, bent into every wave by the graphics card, and drops of spray. Returns update(), to call once per frame.
  function draw(view, waves) {
    const { THREE, scene, camera } = view, N = waves.all.length, COLS = 150, vectors = () => waves.all.map(() => new THREE.Vector4());
    const A = vectors(), B = vectors(), C = vectors(), time = { value: 0 }; // height, x0, width, wobble; crest z, phase, peel, seed; hold, open, direction, bend
    const table = new THREE.DataTexture(TABLE, POINTS, ROWS * 2, THREE.RGBAFormat, THREE.FloatType);
    table.needsUpdate = true;
    const uniforms = { waveA: { value: A }, waveB: { value: B }, waveC: { value: C }, table: { value: table }, time };
    const WAVE = `uniform vec4 waveA[${N}], waveB[${N}], waveC[${N}]; uniform highp sampler2D table; uniform float time;
      float aside(vec4 a, float x) { return min(x - a.y, a.y + a.z - x); }
      float phaseOf(int i, float x) { vec4 a = waveA[i], b = waveB[i], c = waveC[i]; float wobble = a.w * (sin(x * .07 + b.w) + .6 * sin(x * .19 + b.w * 2.)), q = b.y - (c.z > 0. ? x - a.y : a.y + a.z - x) / b.z + wobble;
        float p = q - clamp(q - ${LAND} + .09 * (1. + sin(x * .5 + b.w * 3.) * sin(x * .23 + b.w)), 0., c.x), side = ${LAND} + (aside(a, x) - c.y) * .17 + max(0., q - ${LAND} - c.x) * 1.5 + wobble, k = max(.5 - abs(p - side), 0.); return min(p, side) - k * k * .5; }
      vec4 look(float s, int j, int half_) { float r = clamp((s - ${FROM}.) / ${TO - FROM}., 0., 1.) * ${ROWS - 1}.; int r0 = min(int(r), ${ROWS - 2}); return mix(texelFetch(table, ivec2(j, r0 + half_), 0), texelFetch(table, ivec2(j, r0 + 1 + half_), 0), r - float(r0)); }
      float tallOf(int i, float x) { return waveA[i].x * smoothstep(0., ${EDGE}., aside(waveA[i], x)) * (1. + .05 * sin(x * .21 + waveB[i].w)); }
      vec3 place(int i, float x, float h, vec4 p) { p.y += p.z * p.z * .036 * (1.4 + sin(x * 1.3 + p.x * 5. + time * 1.6 + waveB[i].w) * sin(x * .7 - p.x * 8. - time * 1.1) + .5 * sin(x * 2.6 - p.x * 13. + time * 2.3)); return vec3(x, ${SEA - .05} + p.y * h, waveB[i].x + waveC[i].w * sin(x * .045 + waveB[i].w) - p.x * h); }
      vec3 waveAt(int i, float x, int j) { return place(i, x, tallOf(i, x), look(phaseOf(i, x), j, 0)); }`;
    const NOISE = `float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }`;
    const g = new THREE.InstancedBufferGeometry(), at = [], idx = [];
    for (let i = 0; i <= COLS; i++) for (let j = 0; j < POINTS; j++) at.push(i / COLS, j, 0);
    const net = (across, along) => { for (let i = 0; i < COLS; i += across) for (let j = 0; j < POINTS - 1; j += along) { const v = i * POINTS + j, up = Math.min(along, POINTS - 1 - j), w = v + across * POINTS; idx.push(v, w, v + up, v + up, w, w + up); } return idx.length; };
    const fine = net(1, 1), wide = net(3, 2) - fine; // the same points twice: all of them, and a sixth of them for waves far away
    g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(at.map((_, i) => +(i % 3 === 1)), 3)); g.setIndex(idx);
    g.instanceCount = N;
    const material = new THREE.MeshStandardMaterial({ color: '#1c4a55', roughness: .06, metalness: .1, envMapIntensity: 1.3, transparent: true, side: THREE.DoubleSide, forceSinglePass: true, polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: -16 });
    material.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\n${WAVE}\nvarying vec3 vSea; varying vec4 vWave; varying vec3 vMore;`)
        .replace('#include <beginnormal_vertex>', `
          int w = gl_InstanceID, j = int(position.y + .5); float x = waveA[w].y + waveA[w].z * position.x, s = phaseOf(w, x), h = tallOf(w, x);
          vec4 form = vec4(0.), more = vec4(0.); vec3 here = vec3(0., -30., 0.), objectNormal = vec3(0., 1., 0.);
          if (waveA[w].x >= .01) { form = look(s, j, 0); more = look(s, j, ${ROWS}); here = place(w, x, h, form); vec3 along = waveAt(w, x + .4, j) - waveAt(w, x - .4, j), over = place(w, x, h, look(s, min(j + 1, ${POINTS - 1}), 0)) - place(w, x, h, look(s, max(j - 1, 0), 0));
          objectNormal = normalize(cross(along, over) + vec3(0., 1e-5, 0.)); }`)
        .replace('#include <begin_vertex>', 'vec3 transformed = here; vSea = here; vWave = vec4(form.y, form.z, (more.x - 4.) * h - waveB[w].x, form.w * h); vMore = vec3(more.y, h, waveC[w].z);'); // up, foam, metres along the curve (it stays with the water), metres of water in front of the sun; lip or tube, height, direction
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vSea; varying vec4 vWave; varying vec3 vMore; uniform float time; ${NOISE}
          float swell(vec2 p) { return noise(p * .9 + time * .35) * .5 + noise(p.yx * 2.3 - time * .5) * .26 + noise(p * 5.1 + time * .8) * .12; } // the ripples of the sea, so that the two join
          float lumps(vec2 q) { return noise(q + time * vec2(-.15, .25)) * .5 + noise(q * 3.7 + time * .2) * .2; }
          float foamy, streak, inner, glow, puff;`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          inner = vMore.x * smoothstep(.8, 3., vMore.y); vec2 run = vec2(vSea.x * 1.9 + vWave.z * .3 * vMore.z, vWave.z * .16 + time * .5);
          streak = noise(run) * .6 + noise(run * vec2(3.1, 2.2)) * .4;
          foamy = puff = 0.; if (vWave.y > 0.) { float lace = noise(vec2(vSea.x * 1.3, vWave.z * 1.3 + time * .3)) * .5 + noise(vec2(vSea.x * 3.9 + time * .2, vWave.z * 3.7)) * .32 + noise(vec2(vSea.x * 10., vWave.z * 10.)) * .18;
          foamy = smoothstep(1. - vWave.y, 1.22 - vWave.y, lace + .1) * smoothstep(0., .15, vWave.y); puff = lumps(vec2(vSea.x, vWave.z)) + lace * .35; }
          foamy = max(foamy, inner * smoothstep(.62, .85, streak) * .22);
          glow = exp(-vWave.w * .5) * smoothstep(.5, 3., vMore.y);
          diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.004, .075, .10), vec3(.02, .34, .33), glow), max(inner, smoothstep(.15, .8, vWave.x) * .7));
          diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.30, .47, .50), vec3(.90, .93, .93), smoothstep(.22, .62, puff)), foamy);
          diffuseColor.a = clamp(smoothstep(.0, .22, vSea.y - ${SEA}) + foamy, 0., 1.);`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor + inner * .12, .9, foamy);')
        .replace('float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;', 'float faceDirection = 1.;')
        .replace('#include <normal_fragment_maps>', `{ // ripples outside, and the lines that the water draws up the face
          float fade = 1. / (1. + length(vViewPosition) * .035); vec3 tilt = vec3(0.);
          if (inner < .99) { float h = swell(vSea.xz); tilt = vec3(h - swell(vSea.xz + vec2(.12, 0.)), 0., h - swell(vSea.xz + vec2(0., .12))) * 1.5 * fade * (1. - inner); }
          vec2 run = vec2((vSea.x + .1) * 1.9 + vWave.z * .3 * vMore.z, vWave.z * .16 + time * .5);
          tilt.x += (streak - noise(run) * .6 - noise(run * vec2(3.1, 2.2)) * .4) * 1.1 * inner * fade;
          normal = normalize(normal + (viewMatrix * vec4(tilt, 0.)).xyz);
          if (foamy > .01) { vec3 X = (viewMatrix * vec4(1., 0., 0., 0.)).xyz; vec2 q = vec2(vSea.x, vWave.z); float b = lumps(q); // the foam is lumpy
            normal = normalize(normal + 3. * foamy * fade * ((b - lumps(q + vec2(.12, 0.))) * X + (b - lumps(q + vec2(0., .12))) * cross(normal, X))); } }`)
        .replace('#include <aomap_fragment>', `#include <aomap_fragment>
          reflectedLight.indirectSpecular *= mix(1., .3, inner * (1. - smoothstep(.5, 1.2, vWave.x))); // in the tube the water mirrors the tube, not the sky`)
        .replace('#include <emissivemap_fragment>', `{ // the sun shines through the thin upper part
          vec3 way = normalize((vec4(vViewPosition, 0.) * viewMatrix).xyz); float into = .45 + .55 * smoothstep(-.2, 1., dot(-way, vec3(.587, .7, .406)));
          totalEmissiveRadiance += (mix(vec3(.0, .20, .21), vec3(.16, .62, .50), glow * glow) * glow * (.55 + .7 * streak) * into + vec3(.0, .018, .022) * inner) * (1. - foamy) + vec3(.07, .10, .11) * foamy; }`);
    };
    const mesh = new THREE.Mesh(g, material);
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(-340, 0, 550), 330); mesh.receiveShadow = true; mesh.renderOrder = 1; // 190,000 triangles: not when one looks the other way
    mesh.onBeforeRender = () => { const { x, y, z } = camera.position, close = A.some((a, i) => Math.hypot(Math.max(a.y - x, 0, x - a.y - a.z), y, z - B[i].x) < 70); g.setDrawRange(close ? 0 : fine, close ? fine : wide); };
    scene.add(mesh);

    // Spray of the big waves: blown back off the crest, and thrown up where the lip lands
    const DROPS = 420, big = waves.big.length, seeds = Float32Array.from({ length: DROPS * big * 4 }, (_, i) => i % 4 === 3 ? floor(i / 4 / DROPS) : Math.random()), spray = new THREE.BufferGeometry();
    spray.setAttribute('position', new THREE.BufferAttribute(new Float32Array(DROPS * big * 3), 3)); spray.setAttribute('drop', new THREE.BufferAttribute(seeds, 4));
    const mist = new THREE.Points(spray, new THREE.ShaderMaterial({
      uniforms: { ...uniforms, pixels: { value: 900 } }, transparent: true, depthWrite: false,
      vertexShader: `${WAVE} attribute vec4 drop; uniform float pixels; varying float vShow;
        void main() { int w = int(drop.w + .5); vec4 a = waveA[w]; bool crest = drop.x < .3; float beat = time * (.55 + drop.y * .5) + drop.y * 7., age = fract(beat), x = a.y + a.z * fract(drop.z + floor(beat) * .618), s = phaseOf(w, x), high = fract(drop.z * 37.); vec3 p;
          if (crest) p = waveAt(w, x, ${BACK + 4}) + vec3(0., .2 + age * 1.5 - age * age * .9, age * 4.5) * (.5 + high);
          else { p = waveAt(w, x, ${EDGEPOINT}); p.y = max(p.y, ${SEA + .1}); float up = 2.4 + 4.4 * high; p += vec3(sin(drop.y * 40.) * age, up * age - 4.9 * age * age * .7, -.3 - age * (.6 + 1.6 * drop.y)); }
          vShow = step(.5, a.x) * step(6., aside(a, x)) * (1. - age) * smoothstep(0., .12, age) * (crest ? .34 * smoothstep(-.6, .4, s) * (1. - smoothstep(2., 3.5, s)) : .5 * smoothstep(1.05, 1.35, s) * (1. - smoothstep(3., 5.5, s)));
          vec4 v = viewMatrix * vec4(p, 1.); gl_Position = vShow > 0. ? projectionMatrix * v : vec4(2., 2., 2., 1.); gl_PointSize = min(pixels * (.4 + age * (crest ? 1.8 : 2.4)) / max(-v.z, .3), 260.); vShow *= smoothstep(1., 4., -v.z); }`,
      fragmentShader: `varying float vShow; void main() { float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vec3(.82, .87, .88), vShow * (1. - smoothstep(.1, 1., d)) * .7);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}`,
    }));
    mist.frustumCulled = false; mist.renderOrder = 2;
    scene.add(mist);

    // Surfers: a board and somebody on it; the middle of the deck is the origin, the front is -z
    const PLAIN = 0, CLOTH = 11, SUITS = [0x15181c, 0x1b2a44, 0x7a1f2b, 0x1f5a4a], SKINS = [0xd9a07a, 0x8d5a3c, 0xc98a62, 0x5f3b28], BOARDS = [0xf4f1e6, 0xffc83d, 0x3fb7c4, 0xff7a59, 0xe9e9ee], HAIR = [0x2a1a12, 0xc9a25a, 0x111111];
    const stick = (layer, colour, [x0, y0, z0], [x1, y1, z1], thick) => { const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0; return ['soft', layer, colour, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, thick, thick, hypot(dx, dy, dz) + thick * .6, -atan2(dy, hypot(dx, dz)), atan2(dx, dz), 0]; };
    function body(pose, i) {
      const suit = SUITS[i % 4], skin = SKINS[(i * 3) % 4], hair = HAIR[i % 3], deck = BOARDS[i % 5], rows = [
        ['soft', PLAIN, deck, 0, -.03, 0, .52, .07, 1.5], ['soft', PLAIN, deck, 0, -.02, -.86, .4, .06, .5, .1], ['soft', PLAIN, deck, 0, 0, -1.12, .22, .05, .3, .22], ['soft', PLAIN, deck, 0, -.03, .82, .38, .06, .4], ['box', PLAIN, 0xd01f3a, 0, .008, 0, .05, .006, 1.7],
        ['box', PLAIN, 0x222222, 0, -.13, .82, .015, .16, .12], ['box', PLAIN, 0x222222, .14, -.12, .68, .015, .13, .1], ['box', PLAIN, 0x222222, -.14, -.12, .68, .015, .13, .1]];
      const limb = (a, b, c, thick, end) => { rows.push(stick(CLOTH, suit, a, b, thick), stick(CLOTH, suit, b, c, thick * .8)); if (end) rows.push(['ball', PLAIN, skin, ...c, end, end, end * 1.2]); };
      const head = (x, y, z) => rows.push(['ball', PLAIN, skin, x, y, z, .19, .23, .21], ['ball', PLAIN, hair, x, y + .035, z + .02, .21, .22, .22]);
      if (pose === 'stand') { // sideways on the board, knees bent, arms out
        limb([0, .5, .1], [.1, .36, .42], [0, .06, .46], .15, .1); limb([0, .5, -.04], [.12, .36, -.32], [0, .06, -.4], .15, .1);
        rows.push(stick(CLOTH, suit, [-.02, .52, .03], [.14, .95, -.1], .27)); limb([.14, .97, -.22], [.16, .86, -.52], [.1, .92, -.78], .09, .09); limb([.14, .97, .04], [.2, .9, .34], [.1, 1.05, .56], .09, .09); head(.18, 1.18, -.13);
      } else if (pose === 'lie') { // paddling
        rows.push(stick(CLOTH, suit, [0, .12, .3], [0, .2, -.28], .28)); limb([.09, .1, .35], [.1, .08, .75], [.1, .14, 1.12], .13, .09); limb([-.09, .1, .35], [-.1, .08, .75], [-.1, .1, 1.12], .13, .09);
        limb([.18, .22, -.3], [.36, .12, -.5], [.34, -.06, -.78], .09, .08); limb([-.18, .22, -.3], [-.38, .1, -.16], [-.36, -.08, .1], .09, .08); head(0, .38, -.44);
      } else { // sitting astride
        limb([.1, .1, .1], [.32, .06, -.18], [.36, -.36, -.12], .14); limb([-.1, .1, .1], [-.32, .06, -.18], [-.36, -.36, -.12], .14);
        rows.push(stick(CLOTH, suit, [0, .1, .12], [0, .56, .06], .28)); limb([.18, .56, .05], [.26, .32, -.08], [.16, .12, -.28], .09, .08); limb([-.18, .56, .05], [-.26, .32, -.08], [-.16, .12, -.28], .09, .08); head(0, .8, .04);
      }
      return rows;
    }
    const riders = waves.surfers.map((s, i) => { const group = new THREE.Group(); group.rotation.order = 'YXZ'; for (const pose of ['stand', 'lie', 'sit']) { const m = view.model(body(pose, i)); m.name = pose; m.castShadow = true; group.add(m); } scene.add(group); return group; });

    return () => {
      const far = hypot(camera.position.x + 340, camera.position.z - 550);
      time.value = waves.time;
      mesh.visible = far < 750; mist.visible = far < 350; mist.material.uniforms.pixels.value = view.renderer.domElement.height * camera.projectionMatrix.elements[5] / 2;
      waves.all.forEach((w, i) => { A[i].set(w.live ? w.h : 0, w.x0, w.wide, w.wobble); B[i].set(w.z, w.s, w.peel, w.seed); C[i].set(w.hold, w.open, w.dir, w.bend); });
      waves.surfers.forEach((s, i) => {
        const r = riders[i];
        r.visible = far < 420;
        r.position.set(...s.p); r.rotation.set(s.pitch, s.yaw, s.lean);
        for (const m of r.children) m.visible = m.name === s.pose;
      });
    };
  }
  return { create, draw, gap, BIG, SEA };
})();

if (typeof module !== 'undefined') module.exports = Waves;
