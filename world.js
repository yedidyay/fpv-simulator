// The world as plain data: buildings, rooms, furniture, streets. No DOM and no three.js, so test.js can check it in Node.
// Nothing is built up front: each chunk has a make() that runs when the drone comes near, and always gives the same result.
const World = (() => {
  const LAYERS = ['plain', 'glow', 'metal', 'plaster', 'paint', 'brick', 'concrete', 'roof', 'floor', 'wood', 'tile', 'fabric', 'asphalt', 'pavement', 'grass', 'stone', 'bark', 'sand', 'rock', 'snow', 'dirt', 'forest'];
  const T = Object.fromEntries(LAYERS.map((name, i) => [name, i]));
  const SHAPES = ['box', 'soft', 'cyl', 'ball', 'cone', 'prism', 'legs', 'frame'];

  const H = 2.9, SLAB = 0.16, HALL = 1.1, WELL = 1.3; // storey height, slab, half corridor, half stairwell
  const STEP = 0.3, STAIR = HALL + 0.15, TURN = STAIR + 8 * STEP;
  const rng = seed => { let s = Math.abs(Math.floor(seed) * 48271 + 11) % 2147483647 || 1; const next = () => (s = (s * 16807) % 2147483647) / 2147483647; next(); next(); return next; };
  const pick = (r, list) => list[Math.floor(r() * list.length)];

  // ---- Collects one chunk. y is always the bottom of the piece, x and z its centre, sizes are full sizes ----
  function sheet() {
    const out = { bricks: [], glass: [], marks: [], boxes: [], trees: [] };
    const row = (shape, tex, colour, x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0) => [shape, tex, colour, x, y + sy / 2, z, sx, sy, sz, rx, ry, rz];
    out.add = (...a) => { out.bricks.push(row(...a)); };
    out.pane = (...a) => { out.glass.push(row('box', ...a)); };
    out.mark = (...a) => { out.marks.push(row('box', ...a)); };
    out.solid = (x, y, z, sx, sy, sz, yaw = 0) => { out.boxes.push({ p: [x, y + sy / 2, z], h: [sx / 2, sy / 2, sz / 2], yaw }); };
    out.block = (tex, colour, x, y, z, sx, sy, sz, yaw = 0) => { out.add('box', tex, colour, x, y, z, sx, sy, sz, 0, yaw); out.solid(x, y, z, sx, sy, sz, yaw); };
    out.pole = (tex, colour, x, y, z, d, h) => { out.add('cyl', tex, colour, x, y, z, d, h, d); out.solid(x, y, z, d * 0.8, h, d * 0.8); };
    return out;
  }
  // The solid pieces of a wall from a to b with holes [{ at, half, lo, hi }]
  function pieces(a, b, height, holes, put) {
    const piece = (from, to, lo, hi) => { if (to - from > 0.02 && hi - lo > 0.02) put((from + to) / 2, lo, to - from, hi - lo); };
    const list = [...holes].sort((p, q) => p.at - q.at), [first] = list;
    const even = list.length > 1 && list.every(o => o.lo === first.lo && o.hi === first.hi);
    if (even) { piece(a, b, 0, first.lo); piece(a, b, first.hi, height); }
    let from = a;
    for (const { at, half, lo, hi } of list) {
      piece(from, at - half, even ? first.lo : 0, even ? first.hi : height);
      if (!even) { piece(at - half, at + half, 0, lo); piece(at - half, at + half, hi, height); }
      from = at + half;
    }
    piece(from, b, even ? first.lo : 0, even ? first.hi : height);
  }
  const wall = (s, alongX, fixed, a, b, y, height, holes, thick, tex, colour, solid = true) => pieces(a, b, height, holes, (c, lo, len, h) => {
    const place = alongX ? [c, y + lo, fixed, len, h, thick] : [fixed, y + lo, c, thick, h, len];
    if (solid) s.block(tex, colour, ...place); else s.add('box', tex, colour, ...place);
  });

  // ---- Buildings ----
  // b: { x, z, floors, tiers: [{ w, l, floors }], kind, roof, wall, colour, seed }; doors are in the middle of the two z sides
  const height = b => b.floors * H;
  const size = (b, k) => { let left = k; for (const t of b.tiers) { if (left < t.floors) return t; left -= t.floors; } return b.tiers.at(-1); };
  const wellEnd = w => w < 6.5 ? w - 0.15 : 5;
  const KINDS = {
    house: [['living', 'kitchen', 'bath', 'study'], ['bedroom', 'kids', 'bath', 'bedroom'], ['study', 'living', 'kids', 'bedroom']],
    flats: [['living', 'office', 'kitchen', 'study', 'lounge', 'bath', 'dining'], ['living', 'bedroom', 'kitchen', 'kids', 'dining', 'bath', 'bedroom'], ['bedroom', 'living', 'dining', 'study', 'kids', 'kitchen', 'bath']],
    tower: [['lounge', 'lounge', 'dining', 'office', 'office', 'meeting', 'office'], ['office', 'meeting', 'office', 'office', 'lounge', 'office', 'study'], ['office', 'office', 'study', 'meeting', 'office', 'lounge', 'office']],
  };
  function roomsOn(b, k) {
    const { w, l } = size(b, k), split = (a, c) => { const n = Math.max(1, Math.round((c - a) / 5)); return Array.from({ length: n }, (_, i) => [a + (c - a) * i / n, a + (c - a) * (i + 1) / n]); };
    const kinds = KINDS[b.kind][k < 1 ? 0 : 1 + (k + b.seed) % 2];
    return [[-1, split(-l, l)], [1, [...split(-l, -WELL), ...split(WELL, l)]]].flatMap(([side, spans]) => spans.map(([z0, z1]) => ({ side, z0, z1 }))).map((r, i) => {
      const flip = r.z0 + r.z1 < 0, deep = w - 0.15 - HALL - 0.06, long = r.z1 - r.z0 - 0.12;
      const spot = (u, v) => [b.x + r.side * (HALL + 0.06 + u), b.z + (flip ? r.z1 - 0.06 - v : r.z0 + 0.06 + v)];
      const [x0, z0] = spot(0, 0), [x1, z1] = spot(deep, long);
      return { ...r, k, y: k * H, flip, deep, long, spot, kind: kinds[i % kinds.length], corner: Math.max(Math.abs(r.z0), Math.abs(r.z1)) > l - 0.01,
        lo: [Math.min(x0, x1), Math.min(z0, z1)], hi: [Math.max(x0, x1), Math.max(z0, z1)],
        door: spot(-0.06, 0.95), lane: spot(0.7, 0.95), hide: spot(0.7, long - 0.75), crate: spot(deep - 0.6, 0.65) };
    });
  }
  // Openings in the outer walls of a floor. side: 'x' or 'z' and s: which of the two; at: world coordinate along the wall
  function openings(b, k) {
    if (b.holes?.[k]) return b.holes[k];
    const { w, l } = size(b, k), r = rng(b.seed * 97 + k * 13 + 5), list = [], tower = b.kind === 'tower';
    const add = (axis, s, at, half, lo, hi, open, more) => list.push({ axis, s, at, half, lo, hi, open, ...more });
    for (const s of [-1, 1]) {
      const air = b.kind !== 'tower' || b.bridge?.k === k && b.bridge.s === s;
      if (k === 0) add('z', s, b.x, 0.9, 0, 2.2, true, { door: true });
      else if (air) add('z', s, b.x, 0.7, 0, 2.15, true, { door: true, balcony: !tower });
      else add('z', s, b.x, 0.7, 0.5, 2.6, false);
    }
    if (tower) {
      for (const s of [-1, 1]) {
        const n = Math.round(2 * l / 3), step = 2 * l / n;
        for (let i = 0; i < n; i++) {
          const at = (i + 0.5) * step - l;
          if (s < 0 || Math.abs(at) > WELL + 1.2) add('x', s, b.z + at, 1.2, 0.5, 2.6, false);
        }
        for (const side of [-1, 1]) for (let x = HALL + 1.6; x < w - 1.2; x += 2.7) add('z', s, b.x + side * x, 1.15, 0.5, 2.6, false);
      }
      // Ways out: one open window on two to four of the sides, never where the floor below has one, and not behind a wall between two rooms
      const below = k ? openings(b, k - 1).filter(o => o.open) : [], rooms = roomsOn(b, k);
      const roomOf = o => rooms.find(q => o.axis === 'x' ? q.side === o.s && Math.min(o.at + o.half, q.hi[1]) - Math.max(o.at - o.half, q.lo[1]) > 1.5 : q.corner && q.side === Math.sign(o.at - b.x) && q.flip === o.s < 0);
      for (const o of list) o.room = roomOf(o); // none: the end of the corridor
      const sides = [['x', -1], ['x', 1], ['z', -1], ['z', 1]].map(side => [r(), side]).sort((p, q) => p[0] - q[0]).slice(0, 2 + Math.floor(r() * 3));
      for (const [, [axis, s]] of sides) {
        const free = onWall(list, axis, s).filter(o => !o.open && (o.room || o.at === b.x && o.axis === 'z') && !onWall(below, axis, s).some(q => Math.abs(q.at - o.at) < 2));
        if (free.length) pick(r, free).open = true;
      }
      (b.holes ??= [])[k] = list;
      return list;
    }
    const chance = b.kind === 'house' ? 0.4 : 0.35;
    for (const room of roomsOn(b, k)) {
      add('x', room.side, b.z + (room.z0 + room.z1) / 2, Math.min(1.1, room.long / 2 - 0.6), 0.9, 2.3, r() < chance);
      if (room.corner) for (let u = 2.1; u < room.deep - 0.9; u += 2.9) add('z', room.flip ? -1 : 1, b.x + room.side * (HALL + 0.06 + u), 0.8, 0.9, 2.3, r() < chance);
    }
    if (w < 6.5) add('x', 1, b.z, 0.4, 1.7, 2.6, false);
    return list;
  }
  const onWall = (list, axis, s) => list.filter(o => o.axis === axis && o.s === s);
  // The four parts of a floor around the stairwell
  function aroundWell(b, w, l, put) {
    const end = wellEnd(w), a = STAIR, half = 1.2;
    put(b.x + (a - w) / 2, b.z, a + w, 2 * l);
    if (w - end > 0.2) put(b.x + (end + w) / 2, b.z, w - end, 2 * l); else put(b.x + (end + w) / 2, b.z, w - end, 2 * half);
    for (const s of [-1, 1]) put(b.x + (a + (w - end > 0.2 ? end : w)) / 2, b.z + s * (half + l) / 2, (w - end > 0.2 ? end : w) - a, l - half);
  }

  function shell(b, from, to) {
    const s = sheet(), tower = b.kind === 'tower', trim = b.trim ?? 0xf2efe8, frame = tower ? 0xc4cbd0 : b.kind === 'flats' ? 0x3a3f45 : 0xf4f2ec;
    for (let k = from; k < to; k++) {
      const { w, l } = size(b, k), y = k * H, holes = openings(b, k);
      if (k === 0) s.add('box', T.concrete, 0xb8b4ab, b.x, -0.1, b.z, 2 * w + 0.5, 0.14, 2 * l + 0.5);
      else {
        const below = size(b, k - 1);
        aroundWell(b, below.w, below.l, (x, z, sx, sz) => s.block(T.concrete, 0xd8d5cd, x, y - SLAB, z, sx, SLAB, sz));
        if (below.w !== w) ledge(s, b, below, y);
      }
      for (const side of [-1, 1]) {
        wall(s, true, b.z + side * (l - 0.06), b.x - w, b.x + w, y, H, onWall(holes, 'z', side), 0.12, b.wall, b.colour);
        wall(s, false, b.x + side * (w - 0.06), b.z - l + 0.12, b.z + l - 0.12, y, H, onWall(holes, 'x', side), 0.12, b.wall, b.colour);
      }
      if (!tower && k > 0) for (const side of [-1, 1]) { // a band between the floors
        s.add('box', T.plaster, trim, b.x, y - 0.14, b.z + side * (l + 0.03), 2 * w + 0.12, 0.2, 0.06);
        s.add('box', T.plaster, trim, b.x + side * (w + 0.03), y - 0.14, b.z, 0.06, 0.2, 2 * l);
      }
      const tint = tower ? 0x24384a : 0xbfd4dc;
      for (const o of holes) {
        const alongX = o.axis === 'z', out = o.s * (alongX ? l : w), high = o.hi - o.lo;
        const place = (off, bottom, len, h, thick) => alongX ? [o.at, y + bottom, b.z + out + o.s * off, len, h, thick] : [b.x + out + o.s * off, y + bottom, o.at, thick, h, len];
        const turn = alongX ? 0 : Math.PI / 2;
        if (!tower || o.open && !o.door) { // in a tower only the open windows have a frame, which tells them from the glass
          const [x, by, z] = place(-0.05, o.lo, 1, 1, 1);
          s.add('frame', o.door ? T.wood : T.plain, o.door ? 0x5b4030 : frame, x, by, z, 2 * o.half + 0.12, high + (o.door ? 0.06 : 0.1), tower ? 0.3 : 0.18, 0, turn);
          if (!o.door && !tower) s.add('box', T.plaster, trim, ...place(0.06, o.lo - 0.1, 2 * o.half + 0.3, 0.08, 0.2));
        }
        if (!o.open && !tower) { s.pane(T.plain, tint, ...place(-0.06, o.lo, 2 * o.half, high, 0.03)); s.solid(...place(-0.06, o.lo, 2 * o.half, high, 0.06)); }
        if (o.balcony) {
          s.block(T.concrete, 0xcfcbc2, ...place(0.65, -SLAB, 2.4, SLAB, 1.3));
          for (const [dx, sx, dz, sz] of [[0, 2.4, 1.26, 0.04], [-1.18, 0.04, 0.65, 1.26], [1.18, 0.04, 0.65, 1.26]]) {
            s.pane(T.plain, tint, o.at + dx, y, b.z + o.s * (l + dz), sx, 0.88, sz);
            s.solid(o.at + dx, y, b.z + o.s * (l + dz), sx, 0.9, sz);
            s.add('box', T.metal, 0x50565c, o.at + dx, y + 0.87, b.z + o.s * (l + dz), sx + 0.03, 0.04, sz + 0.03);
          }
        }
        if (o.door && k === 0) s.add('box', T.concrete, 0x8d8a84, ...place(0.55, 2.35, 2.6, 0.1, 1.1));
      }
      if (tower) for (const axis of ['x', 'z']) for (const side of [-1, 1]) { // neighbouring closed panes are one sheet of glass
        let run = null;
        const flush = () => {
          if (!run) return;
          const c = (run[0] + run[1]) / 2, len = run[1] - run[0], at = axis === 'z' ? [c, y + 0.5, b.z + side * (l - 0.05), len, 2.1, 0.03] : [b.x + side * (w - 0.05), y + 0.5, c, 0.03, 2.1, len];
          s.pane(T.plain, tint, ...at); s.solid(...at); run = null;
        };
        for (const o of onWall(holes, axis, side).sort((p, q) => p.at - q.at)) {
          if (o.open || run && o.at - o.half - run[1] > 1.2) flush();
          if (!o.open) run = run ? [run[0], o.at + o.half] : [o.at - o.half, o.at + o.half];
        }
        flush();
      }
    }
    if (tower) for (let k = from; k < to;) { // thin fins run up the whole front
      const t = size(b, k); let end = k; while (end < to && size(b, end) === t) end++;
      const y = k * H + (k ? 0 : 0.1), h = end * H - y, n = Math.round(2 * t.l / 3);
      for (const side of [-1, 1]) {
        for (let i = 0; i <= n; i++) s.add('box', T.metal, 0x8d979f, b.x + side * (t.w + 0.08), y, b.z - t.l + i * 2 * t.l / n, 0.2, h, 0.08);
        for (const c of [-1, 1]) for (let x = HALL + 0.25; x < t.w + 0.1; x += 2.7) s.add('box', T.metal, 0x8d979f, b.x + c * x, y, b.z + side * (t.l + 0.08), 0.08, h, 0.2);
      }
      k = end;
    }
    if (to === b.floors) (b.roof === 'gable' ? gable : flat)(s, b);
    return s;
  }
  // What a building looks like from far away: a few pieces, a little smaller than the real ones so they can stand inside them
  function far(b) {
    const s = sheet(), IN = 0.3, DARK = 0x46525a, plant = b.kind === 'factory', gabled = b.roof === 'gable';
    let k = 0;
    for (const { w, l, floors } of b.tiers) {
      const x = w - IN, z = l - IN, y = k * H, top = plant ? HALLWAY + 0.25 : y + floors * H, through = (at, bottom, half, high, colour) => s.add('box', T.plain, colour, at, bottom, b.z, 2 * half, high, 2 * z + 0.04);
      s.add('box', b.wall, b.colour, b.x, y, b.z, 2 * x, top - y + (gabled ? -0.06 : 0.55), 2 * z);
      if (!gabled) s.add('box', T.concrete, 0xaaa69c, b.x, top + 0.5, b.z, 2 * x - 0.4, 0.08, 2 * z - 0.4);
      if (plant) {
        for (let i = 0; i < 7; i++) s.add('box', b.wall, b.colour, b.x, 0, b.z - l + 0.3 + i * (2 * l - 0.6) / 6, 2 * w, HALLWAY, 0.6);
        for (const o of factoryHoles(b, 'x', 1)) s.add('box', T.plain, DARK, b.x, o.lo, o.at, 2 * x + 0.04, o.hi - o.lo, 2 * o.half);
        for (const o of factoryHoles(b, 'z', 1)) through(o.at, o.lo, o.half, o.hi - o.lo, DARK);
      }
      if (b.kind === 'tower') { // the fins run up the whole front
        const n = Math.round(2 * l / 3), high = top - y;
        for (let i = 0; i <= n; i++) s.add('box', T.metal, 0x8d979f, b.x, y, b.z - z + i * 2 * z / n, 2 * x + 0.3, high, 0.12);
        for (const c of [-1, 1]) for (let u = HALL + 0.25; u < x; u += 2.7) s.add('box', T.metal, 0x8d979f, b.x + c * u, y, b.z, 0.12, high, 2 * z + 0.3);
      }
      if (!plant) for (const end = k + floors; k < end; k++) {
        const y = k * H;
        if (b.kind === 'tower') { s.add('box', T.plain, 0x24384a, b.x, y + 0.5, b.z, 2 * x + 0.04, 2.1, 2 * z + 0.04); continue; }
        if (k) s.add('box', T.plaster, b.trim ?? 0xf2efe8, b.x, y - 0.14, b.z, 2 * x + 0.06, 0.2, 2 * z + 0.06);
        for (const o of openings(b, k)) { // those in the two z sides stand opposite each other, so one piece shows both
          if (o.axis === 'x') s.add('box', T.plain, DARK, b.x + o.s * x, y + o.lo, o.at, 0.04, o.hi - o.lo, 2 * o.half);
          else if (o.s > 0) through(o.at, y + o.lo, o.half, o.hi - o.lo, o.door ? 0x4a3a30 : DARK);
        }
      }
    }
    if (plant) {
      s.add('cyl', T.metal, 0xb8bcbe, b.x - b.tiers[0].w - 2, 0, b.z - b.tiers[0].l * 0.5, 2.4, 7.2, 2.4);
      for (const stack of b.stacks) {
        const { x, z, top } = stack, [tex, colour] = coat(b, stack);
        s.add('box', tex, shade(colour, 0.85), x, HALLWAY + 0.25, z, 2.2, 0.95, 2.2); s.add('cyl', T.concrete, 0x35312d, x, top - 0.26, z, 1.36, 0.26, 1.36);
        for (const [tex, colour, y, h] of courses(b, stack)) { const d = 2.04 * (bore(stack, y + h / 2) + THICK); s.add('cyl', tex, colour, x, y, z, d, h, d); }
      }
      return s;
    }
    const { w, l } = b.tiers.at(-1), y = height(b), rise = w * 0.62, slope = Math.atan2(rise, w), half = (w + 0.45) / 2, end = wellEnd(w), r = rng(b.seed + 3);
    if (gabled) {
      s.add('prism', b.wall, b.colour, b.x, y - IN, b.z, 2 * w, rise, 2 * (l - IN));
      for (const side of [-1, 1]) s.add('box', T.roof, b.tiles, b.x + side * half, y + rise - half * Math.tan(slope) - 0.06, b.z, 2 * half / Math.cos(slope), 0.14, 2 * l + 0.9, 0, 0, -side * slope);
      if (b.flue) { s.add('box', T.brick, 0xd8c8c0, b.flue.x, y, b.flue.z, 1.3, rise + 0.85, 1.3); s.add('box', T.concrete, 0x9c9890, b.flue.x, y + rise + 0.8, b.flue.z, 1.5, 0.14, 1.5); }
      return s;
    }
    s.add('box', b.wall, b.colour, b.x + (HALL + end) / 2, y, b.z, end - HALL, 2.4, 2.5); s.add('box', T.concrete, 0x8f8c85, b.x + (HALL + end) / 2, y + 2.4, b.z, end - HALL + 0.5, 0.1, 2.8);
    for (let i = 0; i < (b.kind === 'house' ? 1 : 3); i++) s.add('box', T.metal, 0xc4c8ca, b.x - w + 1.8 + i * 2.6, y + 0.1, b.z + (r() < 0.5 ? -1 : 1) * (l - 2), 1.45, 1.1, 1.15);
    if (b.kind === 'flats') { s.add('box', T.wood, 0x9a7a58, b.x - w + 2.5, y + 1.3, b.z, 1.9, 2.4, 1.9); s.add('prism', T.metal, 0x6a6f73, b.x - w + 2.5, y + 3.7, b.z, 2.3, 0.9, 2.3); }
    if (b.kind === 'tower') s.add('box', T.metal, 0xd8dadb, b.x - w / 2, y, b.z, 0.3, 12, 0.3);
    return s;
  }
  function ledge(s, b, { w, l }, y) { // low wall round a flat roof or terrace
    for (const side of [-1, 1]) {
      s.block(b.wall, b.colour, b.x, y, b.z + side * (l - 0.1), 2 * w, 0.7, 0.2);
      s.block(b.wall, b.colour, b.x + side * (w - 0.1), y, b.z, 0.2, 0.7, 2 * l - 0.4);
      s.add('box', T.metal, 0x9aa0a4, b.x, y + 0.7, b.z + side * (l - 0.1), 2 * w + 0.06, 0.05, 0.26);
      s.add('box', T.metal, 0x9aa0a4, b.x + side * (w - 0.1), y + 0.7, b.z, 0.26, 0.05, 2 * l);
    }
  }
  // What is left of a rectangle around a square hole, as [x0, x1, z0, z1]
  const roundHole = (x0, x1, z0, z1, hole) => {
    if (!hole) return [[x0, x1, z0, z1]];
    const a = Math.min(x1, Math.max(x0, hole.x - hole.half)), c = Math.min(x1, Math.max(x0, hole.x + hole.half)), lo = hole.z - hole.half, hi = hole.z + hole.half;
    return [[x0, a, z0, z1], [c, x1, z0, z1], [a, c, z0, lo], [a, c, hi, z1]].filter(([p, q, m, n]) => q - p > 0.001 && n - m > 0.001);
  };
  const FLUE = 0.5; // half the width inside a house chimney
  function tube(s, { x, z }, y, h, thick, tex, colour, half = FLUE) {
    for (const side of [-1, 1]) {
      s.block(tex, colour, x + side * (half + thick / 2), y, z, thick, h, 2 * (half + thick));
      s.block(tex, colour, x, y, z + side * (half + thick / 2), 2 * half, h, thick);
    }
  }
  function gable(s, b) {
    const { w, l } = size(b, b.floors - 1), y = height(b), rise = w * 0.62, over = 0.45, slope = Math.atan2(rise, w);
    const hole = b.flue && { ...b.flue, half: FLUE + 0.05 };
    for (const [x0, x1, z0, z1] of roundHole(b.x - w, b.x + w, b.z - l, b.z + l, hole)) s.block(T.concrete, 0xd8d5cd, (x0 + x1) / 2, y - SLAB, (z0 + z1) / 2, x1 - x0, SLAB, z1 - z0);
    for (const [z0, z1] of hole ? [[-l + 0.01, hole.z - hole.half - b.z], [hole.z + hole.half - b.z, l - 0.01]] : [[-l + 0.01, l - 0.01]]) s.add('prism', b.wall, b.colour, b.x, y, b.z + (z0 + z1) / 2, 2 * w, rise, z1 - z0);
    for (const side of [-1, 1]) {
      for (const [x0, x1, z0, z1] of roundHole(Math.min(b.x, b.x + side * (w + over)), Math.max(b.x, b.x + side * (w + over)), b.z - l - 0.45, b.z + l + 0.45, hole))
        s.add('box', T.roof, b.tiles, (x0 + x1) / 2, y + rise - Math.abs((x0 + x1) / 2 - b.x) * Math.tan(slope) - 0.01, (z0 + z1) / 2, (x1 - x0) / Math.cos(slope), 0.14, z1 - z0, 0, 0, -side * slope);
      s.add('box', T.wood, 0xe8e4da, b.x + side * (w + over), y - over * Math.tan(slope) - 0.06, b.z, 0.12, 0.14, 2 * l + 0.92); // gutter
    }
    s.add('cyl', T.roof, b.tiles, b.x, y + rise - 0.42 + 0.09 - l, b.z, 0.26, 2 * l + 0.9, 0.26, Math.PI / 2);
    for (let i = 0; i < 5; i++) { // shortcut: steps stand in for the slope
      const half = (w + 0.3) * (1 - (i + 0.35) / 5);
      for (const [x0, x1, z0, z1] of roundHole(b.x - half, b.x + half, b.z - l - 0.4, b.z + l + 0.4, hole)) s.solid((x0 + x1) / 2, y + rise * i / 5, (z0 + z1) / 2, x1 - x0, rise / 5, z1 - z0);
    }
    if (hole) { // hollow: it comes out above the fireplace on the top floor
      tube(s, b.flue, y - SLAB, SLAB + rise + 0.9, 0.16, T.brick, 0xd8c8c0);
      tube(s, b.flue, y + rise + 0.8, 0.14, 0.26, T.concrete, 0x9c9890);
    }
    b.perches = [-1, 1].map(side => [b.x, y + rise + 0.12, b.z + side * (l - 0.4), Math.atan2(0, side)]);
  }
  function flat(s, b) {
    const { w, l } = size(b, b.floors - 1), y = height(b), end = wellEnd(w), r = rng(b.seed + 3);
    aroundWell(b, w, l, (x, z, sx, sz) => s.block(T.concrete, 0xaaa69c, x, y - SLAB, z, sx, SLAB, sz));
    ledge(s, b, { w, l }, y);
    for (const side of [-1, 1]) s.block(b.wall, b.colour, b.x + (HALL + end) / 2, y, b.z + side * 1.26, end - HALL + 0.1, 2.4, 0.12); // hut over the stairs, open towards the middle
    s.block(b.wall, b.colour, b.x + end + 0.06, y, b.z, 0.12, 2.4, 2.64);
    s.block(T.concrete, 0x8f8c85, b.x + (HALL + end) / 2, y + 2.4, b.z, end - HALL + 0.6, 0.12, 2.9);
    for (let i = 0; i < (b.kind === 'house' ? 1 : 3); i++) {
      const x = b.x - w + 1.8 + i * 2.6, z = b.z + (r() < 0.5 ? -1 : 1) * (l - 2);
      s.block(T.metal, 0xc4c8ca, x, y + 0.12, z, 1.5, 1.1, 1.2);
      s.add('cyl', T.plain, 0x23272a, x, y + 1.2, z, 0.95, 0.06, 0.95);
    }
    if (b.kind === 'flats') { s.pole(T.wood, 0x9a7a58, b.x - w + 2.5, y + 1.3, b.z, 2.2, 2.4); s.add('cone', T.metal, 0x6a6f73, b.x - w + 2.5, y + 3.7, b.z, 2.5, 0.9, 2.5); s.add('legs', T.metal, 0x4a4f53, b.x - w + 2.5, y, b.z, 1.7, 1.3, 1.7); }
    if (b.kind === 'tower') { s.pole(T.metal, 0xd8dadb, b.x - w / 2, y, b.z, 0.35, 12); s.add('ball', T.glow, 0xff3020, b.x - w / 2, y + 12, b.z, 0.5, 0.5, 0.5); }
    b.perches = [-1, 1].flatMap(sx => [-1, 1].map(sz => [b.x + sx * (w - 0.12), y + 0.75, b.z + sz * (l - 0.12), Math.atan2(sx, sz)]));
  }

  // ---- Inside of one floor ----
  const PAINTS = [0xf1ece0, 0xe6ebe6, 0xe9e2d6, 0xdfe6ec, 0xf0e4d8], ACCENTS = [0x7f9a8c, 0xb98a6a, 0x5f7f98, 0xc2a878, 0x9a6f6a, 0x6d7466];
  const COVER = { living: [T.floor, 0xffffff], bedroom: [T.floor, 0xf0dcc4], kids: [T.fabric, 0x8fa8b8], study: [T.floor, 0xd8b898], kitchen: [T.tile, 0xffffff], bath: [T.tile, 0xe8f0f2], dining: [T.floor, 0xffffff], office: [T.fabric, 0x7c8288], meeting: [T.fabric, 0x59636e], lounge: [T.floor, 0xe8d0b4] };
  function inside(b, k) {
    const s = sheet(), { w, l } = size(b, k), y = k * H, holes = openings(b, k), rooms = roomsOn(b, k), end = wellEnd(w), r = rng(b.seed * 31 + k * 7 + 1), tower = b.kind === 'tower';
    const paint = pick(r, PAINTS), up = k < b.floors - 1 || b.roof !== 'gable', inner = 0.17;
    const ceiling = (x, z, sx, sz) => s.add('box', T.paint, 0xf6f4ef, x, y + H - SLAB - 0.02, z, sx, 0.02, sz);
    if (up) aroundWell(b, w - 0.13, l - 0.13, ceiling);
    else for (const [x0, x1, z0, z1] of roundHole(b.x - w + 0.13, b.x + w - 0.13, b.z - l + 0.13, b.z + l - 0.13, b.flue && { ...b.flue, half: FLUE })) ceiling((x0 + x1) / 2, (z0 + z1) / 2, x1 - x0, z1 - z0);
    if (b.flue && !up) { // open fireplace below a hood
      const { x, z } = b.flue;
      tube(s, b.flue, y + 1.75, H - SLAB - 1.75, 0.1, T.plaster, 0xf2eee6);
      tube(s, b.flue, y + 1.72, 0.09, 0.13, T.wood, 0x8a6242);
      s.add('box', T.stone, 0x8c8880, x, y + 0.01, z, 1.2, 0.05, 1.2);
      s.add('cyl', T.concrete, 0x2c2826, x, y + 0.05, z, 0.8, 0.02, 0.8);
      for (const [dx, ry] of [[-0.12, 0.3], [0.12, -0.2]]) s.add('box', T.bark, 0xffffff, x + dx, y + 0.06, z, 0.11, 0.11, 0.55, 0, ry);
    }
    s.add('box', T.floor, 0xe0c8a8, b.x, y + 0.004 + (k ? 0 : 0.04), b.z, 2 * HALL, 0.012, 2 * l - 0.24);
    for (const side of [-1, 1]) { // corridor walls with a door to each room; the stairs side is open in the middle
      const doors = rooms.filter(q => q.side === side).map(q => tower ? { at: q.spot(0, 1.05)[1], half: 0.75, lo: 0, hi: 2.4 } : { at: q.door[1], half: 0.6, lo: 0, hi: 2.1 });
      const spans = side < 0 ? [[-l + 0.12, l - 0.12]] : [[-l + 0.12, -WELL + 0.06], [WELL - 0.06, l - 0.12]];
      for (const [a, c] of spans) wall(s, false, b.x + side * HALL, b.z + a, b.z + c, y, H - SLAB, doors.filter(o => o.at > b.z + a && o.at < b.z + c), 0.12, T.paint, paint);
      for (const q of rooms.filter(q => q.side === side && q.z0 > -l + 0.01 && q.z0 !== WELL)) s.block(T.paint, paint, b.x + side * (HALL + w) / 2, y, b.z + q.z0, w - HALL - 0.2, H - SLAB, 0.12);
      for (const face of onWall(holes, 'z', side)) if (face.at === b.x) wall(s, true, b.z + side * (l - inner + 0.03), b.x - HALL, b.x + HALL, y, H - SLAB, [face], 0.03, T.paint, paint, false);
      s.block(T.paint, paint, b.x + (HALL + w) / 2, y, b.z + side * WELL, w - HALL - 0.2, H - SLAB, 0.12);
      s.add('cyl', T.glow, 0xfff0d0, b.x, y + H - SLAB - 0.07, b.z + side * l / 2, 0.36, 0.05, 0.36);
    }
    if (tower) for (const o of holes.filter(o => o.open)) { // green signs in the corridor: over its open end, or over the way into a room with an open window
      if (!o.room) s.add('box', T.glow, 0x20d060, b.x, y + 2.61, b.z + o.s * (l - 0.24), 0.5, 0.11, 0.04);
      else s.add('box', T.glow, 0x20d060, b.x + o.room.side * (HALL - 0.08), y + 2.48, o.room.spot(0, 1.05)[1], 0.04, 0.16, 0.5);
    }
    if (w - end > 0.2) s.block(T.concrete, 0xc9c6bf, b.x + (end + w - 0.13) / 2 + 0.03, y, b.z, w - end - 0.19, H - SLAB, 2.5); // lifts
    if (up) stairs(s, b, y); else {
      s.add('box', T.wood, 0x8a6444, b.x + HALL + 0.1, y + 0.9, b.z - 0.62, 0.06, 0.06, 1.2);
      for (let i = 0; i < 7; i++) s.add('box', T.metal, 0x3c4044, b.x + HALL + 0.1, y, b.z - 1.16 + i * 0.18, 0.025, 0.9, 0.025);
      s.solid(b.x + HALL + 0.1, y, b.z - 0.62, 0.06, 0.95, 1.2);
    }
    if (k === 0 || !up) s.add('box', T.floor, 0xe0c8a8, b.x + (HALL + end) / 2, y + (k ? -5 : 0.044), b.z, end - HALL, 0.012, 2.4);
    for (const q of rooms) furnishRoom(s, b, q, holes, r);
    return s;
  }
  function stairs(s, b, y) {
    const rise = H / 16, end = wellEnd(size(b, Math.floor(y / H)).w), slope = Math.atan2(H / 2, 8 * STEP), long = Math.hypot(H / 2, 8 * STEP);
    for (let i = 0; i < 8; i++) {
      s.block(T.wood, 0xb08a64, b.x + STAIR + (i + 0.5) * STEP, y + i * rise - 0.05, b.z - 0.65, STEP + 0.02, rise + 0.05, 1.1);
      s.block(T.wood, 0xb08a64, b.x + TURN - (i + 0.5) * STEP, y + H / 2 + i * rise - 0.05, b.z + 0.65, STEP + 0.02, rise + 0.05, 1.1);
    }
    s.block(T.wood, 0xa07c58, b.x + (TURN + end) / 2, y + H / 2 - 0.12, b.z, end - TURN, 0.12, 2.4);
    for (const [side, mid] of [[-1, H / 4], [1, 3 * H / 4]]) s.add('box', T.metal, 0x3c4044, b.x + (STAIR + TURN) / 2, y + mid + 0.9, b.z + side * 0.07, long, 0.05, 0.05, 0, 0, -side * slope);
    for (let i = 0; i < 9; i += 2) for (const side of [-1, 1]) s.add('box', T.metal, 0x3c4044, b.x + STAIR + i * STEP, y + (side < 0 ? i * rise : H - i * rise), b.z + side * 0.07, 0.025, 0.92, 0.025);
  }
  function furnishRoom(s, b, q, holes, r) {
    const lift = q.k ? 0 : 0.04, turn = q.side * (q.flip ? -1 : 1), paint = pick(r, PAINTS), accent = pick(r, ACCENTS);
    // f places a piece by its distance from the corridor wall (u) and from the wall beside the door (v)
    const f = (shape, tex, colour, u, y, v, su, sy, sv, solid = false, ry = 0) => {
      const [x, z] = q.spot(u, v);
      s.add(shape, tex, colour, x, q.y + lift + y, z, su, sy, sv, 0, ry * turn);
      if (solid) s.solid(x, q.y + lift + y, z, su, sy, sv);
    };
    const lining = (alongX, fixed, a, c, list) => wall(s, alongX, fixed, a, c, q.y, H - SLAB, list, 0.03, q.kind === 'bath' ? T.tile : T.paint, paint, false);
    const [xo] = q.spot(q.deep, 0), wide = onWall(holes, 'x', q.side).filter(o => o.at > q.lo[1] && o.at < q.hi[1]);
    lining(false, xo + q.side * 0.015, q.lo[1], q.hi[1], wide);
    if (q.corner) lining(true, q.spot(0, q.long + 0.015)[1], q.lo[0], q.hi[0], onWall(holes, 'z', q.flip ? -1 : 1).filter(o => o.at > q.lo[0] && o.at < q.hi[0]));
    f('box', T.paint, accent, q.deep / 2 + 0.7, 0, 0.012, q.deep - 1.4, H - SLAB, 0.024);
    f('box', ...COVER[q.kind], q.deep / 2, 0.004, q.long / 2, q.deep, 0.012, q.long);
    if (b.kind !== 'tower') { // the door stands open against the side wall; towers have wide openings without doors
      f('box', T.wood, 0x9a7048, 0.62, 0, 0.3, 1.14, 2.06, 0.045);
      f('ball', T.metal, 0xd0c8b0, 1.08, 1, 0.35, 0.06, 0.06, 0.06);
    }
    for (const u of q.deep > 6.5 ? [q.deep * 0.3, q.deep * 0.75] : [q.deep * 0.55]) f('cyl', T.glow, 0xfff0d0, u, H - SLAB - 0.09, q.long / 2, 0.5, 0.06, 0.5);
    if (b.flue?.room !== `${q.k} ${q.door}`) {
    f('box', T.wood, 0x3a2c22, 0.02, 1.25, q.long - 1.5, 0.03, 0.62, 0.86);
    f('box', T.paint, pick(r, [0xc8683c, 0x3f7f8f, 0xd8b04a, 0x7a8f5a, 0xb8566a]), 0.036, 1.31, q.long - 1.5, 0.01, 0.5, 0.74);
    }
    if (!['bath', 'kitchen', 'office', 'meeting'].includes(q.kind)) for (const o of wide) {
      const colour = pick(r, [0xd8cfc0, 0x8f9fa8, 0xc09a80]);
      for (const side of [-1, 1]) s.add('soft', T.fabric, colour, xo - q.side * 0.08, q.y + 0.15, o.at + side * (o.half + 0.1), 0.12, 2.3, 0.36);
    }
    const second = { living: 'dining', kitchen: 'dining', dining: 'lounge', bedroom: 'study', kids: 'study', study: 'living', bath: 'bath2', lounge: 'dining' };
    if (['office', 'meeting'].includes(q.kind) || q.deep < 6.5) return SETS[q.kind](f, q.deep, q.long, r);
    const half = q.deep / 2 + 0.55; // a deep room holds two sets behind each other
    SETS[q.kind](f, half, q.long, r, q.deep);
    SETS[second[q.kind]]((shape, tex, colour, u, ...rest) => f(shape, tex, colour, u + q.deep - half, ...rest), half, q.long, r);
  }

  // Furniture keeps to u > 1.5, so the strip along the corridor wall stays free, and leaves the corner at (D - 0.6, 0.65) for a crate
  const SOFAS = [0x4f6d7a, 0x8a5a44, 0x6f7d5c, 0x5a5560, 0xa08660, 0x7a3f45], WOODS = [0xffffff, 0xc89a70, 0x8a6242, 0xe8d8c0];
  const chair = (f, u, v, wood, back) => { // back: [du, dv], where the backrest is
    f('legs', T.wood, wood, u, 0, v, 0.4, 0.44, 0.4);
    f('soft', T.wood, wood, u, 0.42, v, 0.44, 0.06, 0.44);
    f('soft', T.wood, wood, u + back[0] * 0.2, 0.46, v + back[1] * 0.2, back[0] ? 0.05 : 0.42, 0.46, back[0] ? 0.42 : 0.05);
  };
  const table = (f, u, v, su, sv, wood) => { f('legs', T.wood, wood, u, 0, v, su - 0.1, 0.72, sv - 0.1); f('soft', T.wood, wood, u, 0.71, v, su, 0.05, sv); f('box', T.wood, wood, u, 0.63, v, su - 0.12, 0.08, sv - 0.12, true); };
  const plant = (f, u, v, r) => {
    f('cyl', T.plaster, pick(r, [0xd8d0c4, 0x9a5a3c, 0x4a5258]), u, 0, v, 0.3, 0.32, 0.3);
    for (const [du, y, dv, d] of [[0, 0.5, 0, 0.5], [0.12, 0.75, 0.06, 0.38], [-0.1, 0.8, -0.08, 0.4], [0.02, 1.02, 0.03, 0.3]]) f('ball', T.grass, 0x6fa050, u + du, y - 0.12, v + dv, d, d * 0.8, d);
  };
  const screen = (f, u, y, v, wide) => { f('box', T.plain, 0x15171a, u, y, v, wide, wide * 0.58, 0.05); f('box', T.glow, 0x4f86a8, u, y + 0.03, v + 0.028, wide - 0.06, wide * 0.58 - 0.06, 0.006); };
  const desk = (f, u, v, back, wood) => { // back: which way (along v) the person's back is
    table(f, u, v, 1.4, 0.68, wood);
    f('box', T.plain, 0x17191c, u, 0.9, v - back * 0.2, 0.62, 0.36, 0.03);
    f('box', T.glow, 0x6f9fb8, u, 0.92, v - back * 0.18, 0.57, 0.31, 0.012);
    f('box', T.metal, 0x5a5f63, u, 0.75, v - back * 0.21, 0.08, 0.2, 0.05);
    f('box', T.plain, 0x2a2d30, u, 0.76, v + back * 0.1, 0.44, 0.02, 0.14);
    f('cyl', T.plain, 0x2b2e31, u, 0.02, v + back * 0.72, 0.5, 0.05, 0.5);
    f('cyl', T.metal, 0x8a8f93, u, 0.05, v + back * 0.72, 0.07, 0.4, 0.07);
    f('soft', T.fabric, 0x3a4048, u, 0.44, v + back * 0.72, 0.5, 0.1, 0.48, true);
    f('soft', T.fabric, 0x3a4048, u, 0.6, v + back * 0.94, 0.46, 0.58, 0.08);
  };
  const shelf = (f, u, v, wide, high, r) => {
    f('box', T.wood, 0xa8845c, u, 0, v - 0.14, wide, high, 0.02);
    for (const side of [-1, 1]) f('box', T.wood, 0xa8845c, u + side * (wide / 2 - 0.015), 0, v, 0.03, high, 0.3);
    for (let y = 0; y <= high; y += (high - 0.03) / 5) f('box', T.wood, 0xa8845c, u, y, v, wide, 0.03, 0.3);
    for (let i = 0; i < 5; i++) for (let at = -wide / 2 + 0.06; at < wide / 2 - 0.2;) {
      const run = 0.12 + r() * 0.28, tall = 0.2 + r() * 0.09;
      if (r() < 0.8) f('box', T.fabric, pick(r, [0xa8443a, 0x3f6480, 0xd0b060, 0x4f7050, 0xe8e0d0, 0x6a4a70]), u + at + Math.min(run, wide / 2 - at - 0.04) / 2, 0.03 + i * (high - 0.03) / 5, v, Math.min(run, wide / 2 - at - 0.04) - 0.02, Math.min(tall, high / 5 - 0.06), 0.2);
      at += run;
    }
    f('box', T.plain, 0, u, 0, v, 0.001, 0.001, 0.001, false);
  };
  const lampOn = (f, u, y, v) => { f('cyl', T.metal, 0xb8a070, u, y, v, 0.05, 0.22, 0.05); f('cone', T.glow, 0xffe0a8, u, y + 0.2, v, 0.28, 0.22, 0.28); };
  const SETS = {
    living(f, D, L, r) {
      const sofa = pick(r, SOFAS), wood = pick(r, WOODS), u = D - 1.35, v = L - 0.55;
      f('box', T.fabric, pick(r, [0xb8a890, 0x8a5048, 0x5f7488, 0xc8b89c]), u - 0.1, 0.016, L - 1.8, 2.3, 0.012, 1.7);
      f('soft', T.fabric, sofa, u, 0.1, v, 2, 0.34, 0.9, true);
      f('soft', T.fabric, sofa, u, 0.38, L - 0.17, 2, 0.48, 0.26);
      for (const side of [-1, 1]) { f('soft', T.fabric, sofa, u + side * 0.96, 0.1, v, 0.22, 0.54, 0.9); f('soft', T.fabric, sofa, u + side * 0.43, 0.42, v - 0.05, 0.84, 0.15, 0.68); }
      f('soft', T.fabric, pick(r, [0xe0b050, 0xd0d8d0, 0xb85a48]), u - 0.6, 0.55, v + 0.12, 0.42, 0.4, 0.16, false, 0.3);
      f('legs', T.wood, wood, u, 0, L - 1.75, 0.9, 0.36, 0.48);
      f('soft', T.wood, wood, u, 0.35, L - 1.75, 1.05, 0.05, 0.58, true);
      f('box', T.fabric, 0x3f6480, u + 0.2, 0.4, L - 1.7, 0.24, 0.03, 0.17, false, 0.4);
      f('soft', T.wood, wood, 2.25, 0, 0.27, 1.45, 0.42, 0.4, true);
      screen(f, 2.25, 0.62, 0.1, 1.25);
      f('cyl', T.metal, 0x8a7a58, D - 0.22, 0, L - 0.25, 0.04, 1.5, 0.04);
      f('cone', T.glow, 0xffe0a8, D - 0.22, 1.45, L - 0.25, 0.38, 0.28, 0.38);
      plant(f, 1.6, L - 0.28, r);
      if (L > 4.4) { f('soft', T.fabric, sofa, D - 0.6, 0.1, 1.75, 0.8, 0.34, 0.8, true); f('soft', T.fabric, sofa, D - 0.28, 0.38, 1.75, 0.2, 0.5, 0.8); }
    },
    bedroom(f, D, L, r) {
      const wood = pick(r, WOODS), u = D - 1.45, cover = pick(r, [0x5f7f98, 0xb8a088, 0x8a9a80, 0xa86a60, 0xe0dcd4]);
      f('box', T.fabric, 0xc8bca8, u, 0.016, L - 1.9, 2.5, 0.012, 1.8);
      f('soft', T.wood, wood, u, 0.06, L - 1.08, 1.72, 0.26, 2.08, true);
      f('soft', T.fabric, 0xf0ece4, u, 0.3, L - 1.08, 1.64, 0.24, 2.0, true);
      f('soft', T.fabric, cover, u, 0.44, L - 1.36, 1.74, 0.14, 1.42);
      for (const side of [-1, 1]) f('soft', T.fabric, 0xf8f6f0, u + side * 0.41, 0.52, L - 0.36, 0.66, 0.15, 0.42);
      f('soft', T.wood, wood, u, 0, L - 0.05, 1.78, 0.98, 0.09);
      f('soft', T.wood, wood, u - 1.16, 0, L - 0.26, 0.44, 0.46, 0.4, true);
      lampOn(f, u - 1.16, 0.46, L - 0.26);
      f('box', T.wood, wood, 2.25, 0, 0.32, 1.45, 2.12, 0.58, true);
      for (const du of [-0.36, 0.36]) f('box', T.wood, wood, 2.25 + du, 0.05, 0.62, 0.69, 2.02, 0.025);
      for (const du of [-0.06, 0.06]) f('box', T.metal, 0x8a8578, 2.25 + du, 0.95, 0.645, 0.02, 0.22, 0.02);
      if (L > 4.4) { f('soft', T.wood, wood, D - 0.26, 0, 2, 0.44, 0.78, 1, true); f('ball', T.plaster, 0xc8d4d0, D - 0.26, 0.78, 2.2, 0.18, 0.26, 0.18); }
    },
    kids(f, D, L, r) {
      const wood = pick(r, WOODS), cover = pick(r, [0xe0a040, 0x5a98b0, 0xc86a78, 0x78a860]);
      f('soft', T.wood, wood, D - 0.62, 0.06, L - 1.02, 1.02, 0.26, 2, true);
      f('soft', T.fabric, 0xf4f0e8, D - 0.62, 0.28, L - 1.02, 0.94, 0.2, 1.92, true);
      f('soft', T.fabric, cover, D - 0.62, 0.4, L - 1.28, 1.02, 0.12, 1.36);
      f('soft', T.fabric, 0xffffff, D - 0.62, 0.46, L - 0.3, 0.6, 0.14, 0.36);
      desk(f, 2.25, 0.4, 1, wood);
      f('cyl', T.fabric, cover, 2, 0.016, L - 1.1, 1.5, 0.012, 1.5);
      for (let i = 0; i < 6; i++) { const d = 0.12 + r() * 0.12; f(i % 2 ? 'ball' : 'box', T.plain, pick(r, [0xd84038, 0x3878c0, 0xf0c030, 0x48a058]), 1.6 + r() * 0.9, 0.02, L - 0.6 - r() * 1, d, d, d, false, r() * 3); }
      f('soft', T.fabric, 0x9a6a44, 1.75, 0.02, L - 0.25, 0.3, 0.32, 0.24); f('ball', T.fabric, 0x9a6a44, 1.75, 0.3, L - 0.26, 0.26, 0.26, 0.24); // a teddy bear
    },
    study(f, D, L, r) {
      const wood = pick(r, WOODS);
      desk(f, D - 1.5, L - 0.42, -1, wood);
      shelf(f, 2.2, 0.2, 1.4, 2.1, r); f('box', T.wood, 0xa8845c, 2.2, 0, 0.05, 1.4, 0.05, 0.02);
      f('box', T.fabric, pick(r, [0x7a4a44, 0x4f6478, 0xa89878]), D - 1.5, 0.016, L - 1.5, 2, 0.012, 1.4);
      plant(f, D - 0.35, L - 0.35, r);
      if (L > 4.4) { f('soft', T.fabric, pick(r, SOFAS), D - 0.55, 0.1, 1.9, 0.78, 0.34, 0.78, true); f('soft', T.fabric, 0x5a5560, D - 0.24, 0.38, 1.9, 0.2, 0.55, 0.78); }
    },
    kitchen(f, D, L, r) {
      const front = pick(r, [0xf2f0ea, 0x6f8478, 0x4f6478, 0xd8c8a8]), run = L - 1.45, mid = 1.45 + run / 2;
      f('box', T.paint, front, D - 0.31, 0.08, mid, 0.58, 0.8, run, true);
      f('box', T.stone, 0xd8d8d4, D - 0.32, 0.88, mid, 0.64, 0.04, run + 0.02);
      for (let v = 1.45 + run / 6; v < L; v += run / 3) f('box', T.metal, 0x9a9890, D - 0.61, 0.76, v, 0.02, 0.02, run / 5);
      f('box', T.metal, 0xb8bcbe, D - 0.32, 0.915, mid, 0.42, 0.012, 0.6);
      f('cyl', T.metal, 0xc8ccce, D - 0.12, 0.92, mid, 0.035, 0.28, 0.035); f('box', T.metal, 0xc8ccce, D - 0.21, 1.18, mid, 0.2, 0.03, 0.03);
      f('soft', T.metal, 0xd4d8da, 1.88, 0.02, 0.36, 0.7, 1.86, 0.66, true); f('box', T.metal, 0x70767a, 1.88, 1.2, 0.7, 0.68, 0.012, 0.012); f('box', T.metal, 0x8a9094, 1.62, 1.3, 0.71, 0.025, 0.4, 0.03);
      f('box', T.metal, 0x9aa0a4, 2.58, 0, 0.34, 0.6, 0.9, 0.6, true); f('box', T.plain, 0x101214, 2.58, 0.25, 0.65, 0.5, 0.42, 0.02); f('box', T.plain, 0x141618, 2.58, 0.9, 0.34, 0.56, 0.012, 0.52);
      f('prism', T.metal, 0xb0b6ba, 2.58, 1.7, 0.3, 0.7, 0.35, 0.5); f('box', T.metal, 0xb0b6ba, 2.58, 1.95, 0.2, 0.22, 0.75, 0.22);
      f('cyl', T.metal, 0xa83c34, 2.45, 0.92, 0.42, 0.24, 0.16, 0.24);
      table(f, D - 1.75, L - 1.15, 0.85, 0.85, 0xc89a70);
      for (const side of [-1, 1]) chair(f, D - 1.75, L - 1.15 + side * 0.62, 0xc89a70, [0, side]);
      for (let i = 0; i < 3; i++) f('ball', T.plain, pick(r, [0xd84838, 0xe8a030, 0x90b040]), D - 1.85 + i * 0.09, 0.76, L - 1.1 + (i % 2) * 0.08, 0.09, 0.09, 0.09);
    },
    bath(f, D, L, r, deep = D) { // deep: to the outer wall, also when this is only the near half
      f('soft', T.plain, 0xfafafa, D - 1.05, 0, L - 0.42, 1.75, 0.56, 0.78, true); f('soft', T.plain, 0x9ccad8, D - 1.05, 0.5, L - 0.42, 1.5, 0.075, 0.54);
      f('cyl', T.metal, 0xc8ccce, D - 0.28, 0.56, L - 0.42, 0.04, 0.22, 0.04);
      f('soft', T.plain, 0xfafafa, 1.85, 0.36, 0.16, 0.4, 0.4, 0.2); f('cyl', T.plain, 0xf4f4f4, 1.85, 0, 0.45, 0.3, 0.38, 0.36, true); f('cyl', T.plain, 0xffffff, 1.85, 0.38, 0.5, 0.4, 0.05, 0.48);
      f('box', T.wood, 0xc89a70, 2.75, 0.2, 0.26, 0.8, 0.6, 0.46, true); f('soft', T.plain, 0xffffff, 2.75, 0.78, 0.28, 0.84, 0.12, 0.5); f('cyl', T.metal, 0xc8ccce, 2.75, 0.88, 0.12, 0.03, 0.2, 0.03);
      f('box', T.metal, 0xe8eef2, 2.75, 1.15, 0.04, 0.7, 0.85, 0.02);
      f('soft', T.fabric, pick(r, [0x5f8f98, 0xc87860, 0xd8c060]), D - 1.2, 0.016, L - 1.15, 0.9, 0.03, 0.55);
      f('box', T.metal, 0xf2f2f2, deep - 0.32, 0, L / 2, 0.6, 0.85, 0.6, true); f('cyl', T.plain, 0x2a3238, deep - 0.33, 0.25, L / 2, 0.62, 0.36, 0.36);
      f('soft', T.fabric, pick(r, [0xe8e4dc, 0x7898a0]), 1.6, 1.1, L - 0.04, 0.4, 0.7, 0.05);
    },
    bath2(f, D, L, r) { // the far half of a big bathroom: a shower corner, towels and a bench
      const cloth = pick(r, [0x7898a0, 0xc87860, 0xe8e4dc]);
      f('soft', T.plain, 0xfafafa, D - 0.6, 0, L - 0.6, 1.1, 0.12, 1.1); f('cyl', T.metal, 0xc8ccce, D - 0.12, 0.1, L - 0.6, 0.04, 2.05, 0.04); f('cyl', T.metal, 0xc8ccce, D - 0.32, 2.08, L - 0.6, 0.26, 0.03, 0.26);
      f('box', T.metal, 0xc8ccce, D - 1.14, 2.1, L - 0.6, 0.03, 0.03, 1.15); f('soft', T.fabric, cloth, D - 1.14, 0.15, L - 0.28, 0.06, 1.95, 0.5); f('box', T.tile, 0xe8f0f2, D - 0.6, 0, L - 1.18, 1.1, 1.1, 0.08, true);
      shelf(f, 2.4, 0.18, 0.9, 1.7, r);
      f('legs', T.wood, 0xc89a70, 1.9, 0, L - 0.32, 1.1, 0.42, 0.36); f('soft', T.wood, 0xc89a70, 1.9, 0.42, L - 0.32, 1.2, 0.06, 0.42, true); f('soft', T.fabric, cloth, 1.7, 0.48, L - 0.32, 0.4, 0.14, 0.32);
      f('cyl', T.fabric, 0xc8b088, 2.75, 0, L - 0.35, 0.42, 0.55, 0.42);
    },
    dining(f, D, L, r) {
      const wood = pick(r, WOODS), u = Math.max(2.35, D - 1.75), long = Math.min(1.8, L - 2);
      table(f, u, L / 2 + 0.3, 0.95, long, wood);
      for (const side of [-1, 1]) for (const dv of [-long / 4, long / 4]) chair(f, u + side * 0.62, L / 2 + 0.3 + dv, wood, [side, 0]);
      f('cyl', T.metal, 0x303438, u, 1.95, L / 2 + 0.3, 0.02, 0.8, 0.02); f('cone', T.glow, 0xffd890, u, 1.75, L / 2 + 0.3, 0.5, 0.24, 0.5);
      f('ball', T.plaster, 0xc8d8d8, u, 0.76, L / 2 + 0.3, 0.2, 0.24, 0.2); f('ball', T.grass, 0xe07868, u, 0.96, L / 2 + 0.3, 0.3, 0.24, 0.3);
      f('soft', T.wood, wood, 2.2, 0, 0.26, 1.3, 0.85, 0.42, true); lampOn(f, 1.75, 0.85, 0.26);
      plant(f, D - 0.35, L - 0.35, r);
    },
    office(f, D, L, r) {
      for (let u = 2.4; u < D - 0.7; u += 2.1) for (let v = 1.35, i = 0; v < L - 1.1 && u + 0.7 < (v < 1.7 ? D - 1 : D); v += 2.1, i++) desk(f, u, v, 1, 0xe8e0d4);
      shelf(f, 2.2, 0.2, 1.2, 1.5, r);
      plant(f, D - 0.35, L - 0.35, r);
    },
    meeting(f, D, L, r) {
      const u = D / 2 + 0.7, long = Math.min(D - 3, 4);
      table(f, u, L / 2 + 0.2, long, 1.2, 0x8a6242);
      for (const side of [-1, 1]) for (let i = 0; i < Math.floor(long / 0.8); i++) chair(f, u - long / 2 + 0.5 + i * 0.8, L / 2 + 0.2 + side * 0.8, 0x4a4f55, [0, side]);
      f('box', T.metal, 0xb8bcc0, u, 0.85, 0.05, 2.2, 1.15, 0.03); f('box', T.paint, 0xffffff, u, 0.89, 0.07, 2.12, 1.07, 0.01);
      plant(f, D - 0.35, L - 0.35, r);
    },
    lounge(f, D, L, r) {
      const sofa = pick(r, SOFAS);
      for (const v of [1.9, L - 0.8]) if (v < L - 1.6 || v === L - 0.8) {
        f('cyl', T.wood, 0xc89a70, D - 1.4, 0.7, v, 0.8, 0.04, 0.8, true); f('cyl', T.metal, 0x303438, D - 1.4, 0, v, 0.08, 0.7, 0.08); f('cyl', T.metal, 0x303438, D - 1.4, 0, v, 0.45, 0.03, 0.45);
        for (const side of [-1, 1]) { f('soft', T.fabric, sofa, D - 1.4 + side * 0.85, 0.1, v, 0.6, 0.36, 0.62, true); f('soft', T.fabric, sofa, D - 1.4 + side * 1.1, 0.4, v, 0.14, 0.42, 0.62); }
        f('cyl', T.plain, 0xf4f0e8, D - 1.25, 0.74, v + 0.1, 0.08, 0.09, 0.08);
      }
      plant(f, 1.65, 0.35, r); shelf(f, 2.6, 0.2, 1, 1.9, r);
    },
  };

  // ---- Factories: one tall hall, and a row of thin hollow stacks, just wide enough to dive down ----
  const HALLWAY = 8, SIDES = 12, THICK = 0.18;
  const shade = (colour, f) => [16, 8, 0].reduce((n, k) => n | Math.min(255, (colour >> k & 255) * f) << k, 0);
  const bore = ({ top }, y) => 0.55 - 0.2 * (y - HALLWAY) / (top - HALLWAY); // half the inner width at height y
  // stack: { x, z, top: height of the mouth, look: 'brick' | 'concrete' | 'striped', cage, lamp }
  const coat = (b, { look }) => look === 'brick' ? [T.brick, b.colour] : [T.concrete, 0xb4aea2];
  function courses(b, stack) { // the lengths a stack is built of: [layer, colour, bottom, height], darker towards the mouth
    const n = stack.look === 'striped' ? 10 : 6, y = HALLWAY + 0.25, h = (stack.top - 0.02 - y) / n, [tex, colour] = coat(b, stack);
    return Array.from({ length: n }, (_, i) => {
      const soot = i === n - 1 ? 0.5 : i === n - 2 ? 0.78 : 1, stripe = n === 10 && i > 4;
      return [stripe ? T.paint : tex, shade(stripe ? (i % 2 ? 0xc23a2c : 0xeae6dc) : colour, soot * (stripe ? 1 : 0.92 + i * 7 % 5 * 0.035)), y + i * h, h];
    });
  }
  function chimney(s, b, stack, r) {
    const { x, z, top, look, cage, lamp } = stack, [tex, colour] = coat(b, stack), brick = look === 'brick', roof = HALLWAY + 0.25, foot = roof + 0.95, lean = 0.2 / (top - HALLWAY), out = y => bore(stack, y) + THICK;
    // twelve flat pieces round the axis. half: from the axis to the inner face, in the middle of the height
    const ring = (half, thick, y, h, tex, colour, { solid, tilt = 0, vary = 0 } = {}) => {
      for (let i = 0; i < SIDES; i++) {
        const a = i * 2 * Math.PI / SIDES, d = half + thick / 2, wide = 2 * (half + thick + tilt * h / 2) * Math.tan(Math.PI / SIDES), px = x + Math.sin(a) * d, pz = z + Math.cos(a) * d;
        s.add('box', tex, vary ? shade(colour, 1 + (r() - 0.5) * vary) : colour, px, y, pz, wide, h, thick, -tilt, a);
        if (solid) s.solid(px, y, pz, wide, h, thick, a);
      }
    };
    ring(0.55, 0.42, HALLWAY - 0.1, 0.4, T.concrete, 0x6c6862, { solid: true }); // closes the corners of the square hole in the roof
    for (const [half, h, ...paint] of [[1.1, 0.95, tex, shade(colour, 0.85)], [1.22, 0.07, T.metal, 0x6e7678]]) // plinth and the flashing round it
      for (const [x0, x1, z0, z1] of roundHole(x - half, x + half, z - half, z + half, { x, z, half: 0.7 })) s.block(...paint, (x0 + x1) / 2, roof, (z0 + z1) / 2, x1 - x0, h, z1 - z0);
    ring(0.7, 0.34, foot - 0.02, 0.1, T.metal, 0x6e7678);
    courses(b, stack).forEach(([tex, colour, y, h], i) => {
      ring(bore(stack, y + h / 2), THICK, y, h, tex, colour, { solid: true, tilt: lean, vary: 0.08 });
      if (i && (brick || i % 2)) ring(out(y) - 0.02, 0.05, y - 0.06, 0.12, T.metal, 0x3c4042);
    });
    ring(bore(stack, (top + HALLWAY) / 2) - 0.015, 0.03, HALLWAY + 0.1, top - 0.03 - HALLWAY - 0.1, T.concrete, 0x1e1a17, { tilt: lean }); // soot inside
    ring(0.36, 0.24, top - 0.55, 0.3, tex, shade(colour, 0.45)); // the rim stands out in two steps
    ring(0.36, 0.32, top - 0.26, 0.26, T.concrete, brick ? 0x4a4641 : 0x5c5852, { solid: true });
    // the ladder is on the outer side
    const a = Math.sign(x - b.x) * Math.PI / 2, side = Math.sin(a), end = top - 0.7, tall = end - foot, mid = (foot + end) / 2;
    for (let y = foot + 0.3; y < end; y += 0.4) s.add('box', T.metal, 0x55595c, x + side * (out(y) + 0.16), y, z, 0.03, 0.03, 0.42);
    for (const dz of [-0.21, 0.21]) s.add('box', T.metal, 0x55595c, x + side * (out(mid) + 0.16), foot, z + dz, 0.04, tall, 0.04, -lean, a);
    if (cage) {
      const hoop = (y, i) => { const f = a + (i - 2) * Math.PI / 4; return [x + side * (out(y) + 0.22) + Math.sin(f) * 0.36, z + Math.cos(f) * 0.36, f]; };
      for (let y = foot + 2.2; y < end; y += 1.4) for (let i = 0; i < 5; i++) { const [px, pz, f] = hoop(y, i); s.add('box', T.metal, 0x8a8f92, px, y, pz, 0.31, 0.05, 0.02, 0, f); }
      for (const i of [1, 2, 3]) { const [px, pz] = hoop((foot + 2.2 + end) / 2, i); s.add('box', T.metal, 0x8a8f92, px, foot + 2.2, pz, 0.03, tall - 2.2, 0.03, -lean, a); }
      s.solid(x + side * (out(mid) + 0.3), foot + 2.2, z, 0.55, tall - 2.2, 0.6);
    }
    if (lamp) for (const dz of [-0.53, 0.53]) { s.add('cyl', T.metal, 0x33373a, x, top, z + dz, 0.05, 0.22, 0.05); s.add('ball', T.glow, 0xff3020, x, top + 0.2, z + dz, 0.16, 0.18, 0.16); }
  }
  function factory(b) {
    const s = sheet(), { w, l } = b.tiers[0], r = rng(b.seed);
    s.add('box', T.concrete, 0xa8a49a, b.x, -0.1, b.z, 2 * w + 7, 0.14, 2 * l + 5);
    for (const side of [-1, 1]) {
      wall(s, true, b.z + side * (l - 0.15), b.x - w, b.x + w, 0, HALLWAY, factoryHoles(b, 'z', side), 0.3, T.brick, b.colour);
      wall(s, false, b.x + side * (w - 0.15), b.z - l + 0.3, b.z + l - 0.3, 0, HALLWAY, factoryHoles(b, 'x', side), 0.3, T.brick, b.colour);
      s.block(T.concrete, 0xb0aca2, b.x, HALLWAY + 0.25, b.z + side * (l - 0.1), 2 * w + 0.2, 0.6, 0.4);
      s.block(T.concrete, 0xb0aca2, b.x + side * (w - 0.1), HALLWAY + 0.25, b.z, 0.4, 0.6, 2 * l + 0.2);
      for (let z = -l; z <= l + 0.1; z += 2 * l / 6) s.block(T.brick, b.colour, b.x + side * (w + 0.1), 0, b.z + z, 0.25, HALLWAY + 0.25, 0.6);
      for (const axis of ['x', 'z']) for (const o of factoryHoles(b, axis, side)) if (o.lo) {
        const alongX = axis === 'z', at = alongX ? [o.at, o.lo, b.z + side * (l - 0.15)] : [b.x + side * (w - 0.15), o.lo, o.at];
        s.add('frame', T.metal, 0x3b4a48, ...at, 2 * o.half, o.hi - o.lo, 0.2, 0, alongX ? 0 : Math.PI / 2);
        if (!o.open) { const pane = alongX ? [2 * o.half, o.hi - o.lo, 0.04] : [0.04, o.hi - o.lo, 2 * o.half]; s.pane(T.plain, 0xa8b8b0, ...at, ...pane); s.solid(...at, ...pane); }
      }
    }
    b.stacks.forEach((stack, i, all) => { // each stack stands in its own strip of the roof. They are in order of z
      const from = i ? (all[i - 1].z + stack.z) / 2 : b.z - l, to = i < all.length - 1 ? (stack.z + all[i + 1].z) / 2 : b.z + l;
      for (const [x0, x1, z0, z1] of roundHole(b.x - w, b.x + w, from, to, { ...stack, half: 0.63 })) s.block(T.concrete, 0x8d8a83, (x0 + x1) / 2, HALLWAY, (z0 + z1) / 2, x1 - x0, 0.25, z1 - z0);
      chimney(s, b, stack, r);
    });
    s.pole(T.metal, 0xb8bcbe, b.x - w - 2, 0, b.z - l * 0.5, 2.4, 6.5); s.add('ball', T.metal, 0xb8bcbe, b.x - w - 2, 5.7, b.z - l * 0.5, 2.4, 1.6, 2.4);
    for (let i = 0; i < 3; i++) s.block(T.metal, pick(r, [0xb8683c, 0x4a7088, 0x5f7a5a]), b.x + w + 2.1, 0, b.z - 6 + i * 4.5, 1.6, 1.4, 2.4);
    b.perches = [1, -1].map(e => [b.x + e * (w - 0.3), HALLWAY + 0.9, b.z + e * (l - 0.3), Math.atan2(e, e)]);
    return s;
  }
  function factoryHoles(b, axis, s) {
    const { w, l } = b.tiers[0], r = rng(b.seed * 5 + (axis === 'x' ? 2 : 0) + s), out = [];
    if (axis === 'z') {
      out.push({ at: b.x, half: 1.9, lo: 0, hi: 4, open: true });
      for (const side of [-1, 1]) out.push({ at: b.x + side * (w - 2.6), half: 1.3, lo: 4.4, hi: 7, open: r() < 0.5 });
    } else for (let i = 0; i < 6; i++) out.push({ at: b.z - l + (i + 0.5) * l / 3, half: 1.2, lo: 3.6, hi: 6.8, open: i === 1 || i === 4 || r() < 0.25 });
    return out;
  }
  function machines(b) {
    const s = sheet(), { w, l } = b.tiers[0], r = rng(b.seed + 9), far = -Math.sign(b.stacks[0].x - b.x);
    for (const side of [-1, 1]) {
      wall(s, true, b.z + side * (l - 0.32), b.x - w + 0.3, b.x + w - 0.3, 0, HALLWAY, factoryHoles(b, 'z', side), 0.03, T.plaster, 0xc8c4b8, false);
      wall(s, false, b.x + side * (w - 0.32), b.z - l + 0.3, b.z + l - 0.3, 0, HALLWAY, factoryHoles(b, 'x', side), 0.03, T.plaster, 0xc8c4b8, false);
    }
    for (let z = -l + 3; z < l; z += 3.8) { // roof beams and lamps, between the stacks
      s.block(T.metal, 0x59605f, b.x, HALLWAY - 0.45, b.z + z, 2 * w - 0.6, 0.4, 0.2);
      for (const x of [-w / 2, w / 2]) { s.add('cone', T.metal, 0x3f5a50, b.x + x, HALLWAY - 1.1, b.z + z, 0.7, 0.4, 0.7); s.add('ball', T.glow, 0xfff0c8, b.x + x, HALLWAY - 1.2, b.z + z, 0.3, 0.2, 0.3); }
    }
    for (const { x, z } of b.stacks) { s.add('cyl', T.concrete, 0x4a4642, x, 0.045, z, 1.9, 0.04, 1.9); s.add('cyl', T.glow, 0xd05818, x, 0.08, z, 0.7, 0.02, 0.7); } // soot below the stacks, which are open at the bottom
    for (const [z, d, h] of [[-l + 3, 2.4, 4.2], [-l + 6.2, 2.4, 4.8], [l - 4, 2.8, 3.6]]) { // tanks with pipes
      const x = b.x + far * (w - 2);
      s.pole(T.metal, 0xa8b0b2, x, 0.3, b.z + z, d, h); s.add('ball', T.metal, 0xa8b0b2, x, h - 0.3, b.z + z, d, 1.2, d);
      s.add('cyl', T.metal, 0xc07838, x, h - 0.2, b.z + z, 0.25, HALLWAY - h - 0.2, 0.25);
    }
    s.block(T.metal, 0x4c5a62, b.x + far * 2.6, 0.7, b.z, 1.1, 0.16, 11); s.add('legs', T.metal, 0x3a4044, b.x + far * 2.6, 0, b.z, 0.9, 0.7, 10.4); // conveyor belt
    for (let i = 0; i < 6; i++) s.add('box', T.wood, 0xc09a68, b.x + far * 2.6, 0.86, b.z - 4.8 + i * 1.9, 0.6, 0.45, 0.6, 0, r() * 0.4);
    for (let i = 0; i < 3; i++) { s.block(T.paint, pick(r, [0x4f7a68, 0x3f6480, 0xc8a040]), b.x - far * (w - 1.4), 0, b.z - 3.2 + i * 3, 1.6, 1.9, 1.8); s.add('box', T.glow, 0x70d090, b.x - far * (w - 2.22), 1.3, b.z - 3.2 + i * 3, 0.02, 0.25, 0.4); }
    // a gallery along one long wall, with stairs up to it
    const gx = b.x - far * (w - 1);
    s.block(T.metal, 0x6a7276, gx, 3, b.z, 1.4, 0.1, 2 * l - 1.2);
    s.add('box', T.metal, 0xd0a030, gx + far * 0.68, 4, b.z, 0.05, 0.05, 2 * l - 1.2);
    for (let z = -l + 0.8; z < l; z += 2.4) { s.add('box', T.metal, 0xd0a030, gx + far * 0.68, 3.1, b.z + z, 0.05, 0.9, 0.05); s.block(T.metal, 0x59605f, gx + far * 0.6, 0, b.z + z, 0.12, 3, 0.12); }
    for (let i = 0; i < 12; i++) s.block(T.metal, 0x6a7276, gx + far * 1.3, i * 0.25, b.z + far * (-l + 1.6 + i * 0.32), 1, 0.25, 0.34);
    return s;
  }

  // ---- Streets ----
  const LANE = 4, WALK = 2.2, EDGE = LANE + WALK; // half road, footpath
  const LAKE = { x: -75, z: -55, rx: 42, rz: 28 };
  const inLake = (x, z, margin = 0) => ((x - LAKE.x) / (LAKE.rx + margin)) ** 2 + ((z - LAKE.z) / (LAKE.rz + margin)) ** 2 < 1;
  const EXTENT = 306; // the outermost streets
  // The harbour itself is in harbour.js and the beach in beach.js; nothing here is built on them. South of COAST is open sea.
  // The gate road goes south from the crossing at x = 50, the path to the beach at x = -240.
  const COAST = 420, HARBOUR = { x0: -140, x1: 180, z0: 332, z1: 420 }, floor = (x, z) => z > COAST ? -1.6 : 0;
  const BEACH = { x0: -430, x1: -143, z0: 368, z1: 420 };
  const atCoast = (x, z, margin) => z + margin > COAST - 6 || z + margin > 312 && (Math.abs(x - 50) < 14 + margin || Math.abs(x + 240) < 7 + margin)
    || [HARBOUR, BEACH].some(q => x > q.x0 - 3 - margin && x < q.x1 + 3 + margin && z > q.z0 - 3 - margin && z < q.z1 + 3 + margin);
  const ROADS = [...[-300, -145, 50, 170, 300].map(at => ['z', at, -EXTENT, EXTENT]), ['z', 110, -48, 72],
    ...[-306, -254, -202, -150, -48, 72, 150, 202, 254, 306].map(at => ['x', at, -300, 300]), ['x', 20, -300, -45], ['x', 20, 50, 300], ['x', -98, -300, -145], ['x', -98, 170, 300]]
    .map(([axis, at, from, to]) => ({ axis, at, from, to }));
  const HUMPS = [{ axis: 'x', at: -48, t: [-130, -100, -50, -20], h: 5 }, { axis: 'z', at: 110, t: [-26, 8, 32, 66], h: 5.5 }]; // bridge over the lake, flyover
  function roadHeight(axis, at, t) {
    const hump = HUMPS.find(q => q.axis === axis && q.at === at);
    if (!hump) return 0;
    const [a, b, c, d] = hump.t;
    return hump.h * Math.max(0, Math.min(1, (t - a) / (b - a), (d - t) / (d - c)));
  }
  // Closed routes for cars, both ways round some blocks: [west, north, east, south]. Cars keep right.
  const routes = [[-145, -48, 170, 72], [50, -48, 110, 72], [50, 20, 170, 72], [50, -48, 170, 20], [-300, -306, 300, 306],
    [-145, -306, 50, -202], [-300, -254, -145, -150], [50, -254, 170, -150], [170, -306, 300, -202], [-145, -150, 50, -48], [-300, -98, -145, 20], [170, -98, 300, 20], [-300, 20, -145, 72], [170, 20, 300, 72],
    [-300, 72, -145, 150], [-145, 72, 50, 202], [170, 72, 300, 202], [-145, 150, 50, 254], [-300, 202, -145, 306], [50, 202, 170, 306], [170, 254, 300, 306]].flatMap(([x0, z0, x1, z1]) => [1, -1].map(dir => {
    const o = 2 * dir, bend = 5, c = [[x0 + o, z0 + o], [x1 - o, z0 + o], [x1 - o, z1 - o], [x0 + o, z1 - o]], line = [];
    if (dir < 0) c.reverse();
    c.forEach(([x, z], i) => { // a straight, then a rounded corner
      const [px, pz] = c[(i + 3) % 4], [nx, nz] = c[(i + 1) % 4], unit = (a, b) => { const l = Math.hypot(a, b); return [a / l, b / l]; }, [ax, az] = unit(x - px, z - pz), [bx, bz] = unit(nx - x, nz - z);
      const long = Math.abs(x - px) + Math.abs(z - pz) - 2 * bend, n = Math.round(long);
      const axis = ax ? 'x' : 'z', at = axis === 'x' ? (z < (z0 + z1) / 2 ? z0 : z1) : (x < (x0 + x1) / 2 ? x0 : x1);
      for (let j = 0; j < n; j++) { const d = bend + long * j / n, qx = px + ax * d, qz = pz + az * d; line.push([qx, 0.05 + roadHeight(axis, at, axis === 'x' ? qx : qz), qz]); }
      for (let j = 0; j < 8; j++) { const t = j / 8, u = (1 - t) ** 2, v = t * t; line.push([x - ax * bend * u + bx * bend * v, 0.05, z - az * bend * u + bz * bend * v]); }
    });
    return line;
  }));
  const onRoad = (x, z, margin = 0) => ROADS.some(r => { const [t, off] = r.axis === 'x' ? [x, z - r.at] : [z, x - r.at]; return Math.abs(off) < EDGE + margin && t > r.from - EDGE - margin && t < r.to + EDGE + margin; });
  const crossings = r => ROADS.filter(o => o.axis !== r.axis && o.at >= r.from && o.at <= r.to && r.at >= o.from && r.at <= o.to
    && Math.abs(roadHeight(r.axis, r.at, o.at) - roadHeight(o.axis, o.at, r.at)) < 1);

  function street(road, from, to) {
    const s = sheet(), { axis, at } = road, cross = crossings(road), up = t => roadHeight(axis, at, t), alongX = axis === 'x';
    const spot = (t, across) => alongX ? [t, at + across] : [at + across, t];
    const strip = (put, tex, colour, t0, t1, across, top, wide, thick) => { // follows the slope
      const h0 = up(t0), h1 = up(t1), a = Math.atan2(h1 - h0, t1 - t0), long = Math.hypot(h1 - h0, t1 - t0), [x, z] = spot((t0 + t1) / 2, across);
      put(tex, colour, x, (h0 + h1) / 2 + top - thick, z, alongX ? long : wide, thick, alongX ? wide : long, alongX ? 0 : -a, 0, alongX ? a : 0);
    };
    const box = (...a) => s.add('box', ...a);
    const hump = HUMPS.find(q => q.axis === axis && q.at === at)?.t ?? [], cuts = (list, a, b) => [a, ...list.filter(t => t > a + 0.01 && t < b - 0.01).sort((p, q) => p - q), b];
    const first = from === road.from, last = to === road.to, stops = cuts(hump, first ? from - LANE : from, last ? to + LANE : to);
    for (let i = 0; i + 1 < stops.length; i++) {
      const [a, b] = [stops[i], stops[i + 1]], high = Math.max(up(a), up(b)) > 0.01;
      strip(box, T.asphalt, 0xffffff, a, b, 0, 0.05, 2 * LANE, high ? 0.5 : 0.1);
      if (!high) continue;
      const n = up(a) === up(b) ? 1 : Math.ceil((b - a) / 1.5);
      for (let j = 0; j < n; j++) {
        const t = a + (b - a) * (j + 0.5) / n, len = (b - a) / n, [x, z] = spot(t, 0), put = (across, y, wide, h) => { const [px, pz] = spot(t, across); s.solid(px, up(t) + y, pz, alongX ? len : wide, h, alongX ? wide : len); };
        put(0, -0.45, 2 * EDGE, 0.5);
        for (const side of [-1, 1]) put(side * EDGE, 0, 0.25, 1);
        if (up(t) < 2.8 && up(t) > 0.3) box(T.concrete, 0xb4b0a6, x, 0, z, alongX ? len : 2 * EDGE - 0.4, up(t) - 0.3, alongX ? 2 * EDGE - 0.4 : len);
      }
      for (const side of [-1, 1]) {
        strip(box, T.concrete, 0xc4c0b6, a, b, side * EDGE, 0.55, 0.25, 1);
        strip(box, T.metal, 0x5a6a70, a, b, side * EDGE, 1.05, 0.08, 0.08);
      }
      for (let t = a + 2; t < b; t += 3) for (const side of [-1, 1]) { const [x, z] = spot(t, side * EDGE); box(T.metal, 0x5a6a70, x, up(t) + 0.5, z, 0.07, 0.5, 0.07); }
      for (let t = a + 5; t < b; t += 14) if (up(t) > 2.8 && !(axis === 'z' && Math.abs(t - 20) < 7)) for (const side of [-1, 1]) {
        const [x, z] = spot(t, side * 3.6);
        s.pole(T.concrete, 0xbab6ac, x, -1, z, 0.9, up(t) + 0.6);
      }
    }
    for (const side of [-1, 1]) { // footpaths, open where another road joins on this side
      const gaps = cross.filter(o => at + side * EDGE > o.from - 1 && at + side * EDGE < o.to + 1).map(o => o.at);
      const ends = cuts([...hump, ...gaps.flatMap(g => [g - LANE, g + LANE])], first ? from - EDGE : from, last ? to + EDGE : to);
      for (let i = 0; i + 1 < ends.length; i++) {
        const [a, b] = [ends[i], ends[i + 1]];
        if (gaps.some(g => Math.abs((a + b) / 2 - g) < LANE)) continue;
        strip(box, T.pavement, 0xffffff, a, b, side * (LANE + WALK / 2 + 0.07), 0.16, WALK - 0.14, 0.2);
        strip(box, T.concrete, 0xd8d4ca, a, b, side * (LANE + 0.07), 0.17, 0.14, 0.2);
      }
    }
    const nearCross = (t, d) => cross.some(o => Math.abs(o.at - t) < d);
    const mark = (...a) => s.mark(...a);
    for (let t = Math.ceil(from / 6) * 6; t < to; t += 6) if (!nearCross(t, 9.5)) strip(mark, T.paint, 0xf4f2ea, t - 1.2, t + 1.2, 0, 0.056, 0.14, 0.004);
    for (const o of cross) for (const dir of [-1, 1]) {
      const t = o.at + dir * (EDGE + 1.3);
      if (t < from || t >= to) continue;
      for (let i = -3; i <= 3; i++) strip(mark, T.paint, 0xf4f2ea, t - 1.1, t + 1.1, i * 1.1, 0.056, 0.5, 0.004);
      const [x, z] = spot(o.at + dir * (EDGE + 0.2), -dir * (alongX ? -1 : 1) * (LANE + 0.5)); // traffic light, on the right of the cars that stop here
      s.pole(T.metal, 0x2c3134, x, 0.1, z, 0.12, 3); s.add('soft', T.plain, 0x1c2022, x, 2.5, z, 0.3, 0.9, 0.3);
      for (const [y, c] of [[3.12, 0xff3020], [2.86, 0x503808], [2.6, 0x0c4018]]) s.add('ball', c === 0xff3020 ? T.glow : T.plain, c, x, y, z, 0.36, 0.18, 0.36);
    }
    const r = rng(at * 7 + from * 3 + 900);
    for (let t = from + 12, i = Math.round(from / 24); t < to; t += 24, i++) {
      const side = i % 2 ? 1 : -1, y = up(t) + 0.1;
      const under = ROADS.some(o => o.axis !== axis && Math.abs(o.at - t) < EDGE + 2 && at >= o.from && at <= o.to); // another road may run above
      if (!nearCross(t, 7) && !under) {
        const [x, z] = spot(t, side * (LANE + 0.55)), [hx, hz] = spot(t, side * (LANE - 1.1)), [mx, mz] = spot(t, side * (LANE - 0.2));
        s.pole(T.metal, 0x2f3538, x, y, z, 0.16, 6.6); s.add('cyl', T.metal, 0x2f3538, x, y, z, 0.32, 0.8, 0.32);
        s.add('box', T.metal, 0x2f3538, mx, y + 6.5, mz, alongX ? 0.09 : 1.7, 0.09, alongX ? 1.7 : 0.09);
        s.add('soft', T.metal, 0x2f3538, hx, y + 6.42, hz, alongX ? 0.34 : 0.85, 0.16, alongX ? 0.85 : 0.34); s.add('box', T.glow, 0xfff2cc, hx, y + 6.4, hz, alongX ? 0.24 : 0.66, 0.03, alongX ? 0.66 : 0.24);
      }
      if (up(t) || up(t + 12) || up(t - 12) || nearCross(t + 12, 9)) continue;
      const [x, z] = spot(t + 12, side * (EDGE + 1.1));
      if (free(x, z, 1)) s.trees.push([x, z, 0.8 + r() * 0.35, 'oak', r()]);
      const [bx, bz] = spot(t + 7, side * (EDGE - 0.55)), kind = r();
      if (kind < 0.4) { // bench
        const long = (a, c) => alongX ? [a, c] : [c, a];
        for (const [off, h] of [[0, 0.42], [0.18, 0.42]]) { const [px, pz] = spot(t + 7, side * (EDGE - 0.6 + off)), [sx, sz] = long(1.6, 0.15); s.add('box', T.wood, 0xa87848, px, 0.1 + h, pz, sx, 0.05, sz); }
        const [px, pz] = spot(t + 7, side * (EDGE - 0.32)), [sx, sz] = long(1.6, 0.05); s.add('box', T.wood, 0xa87848, px, 0.65, pz, sx, 0.35, sz);
        s.add('legs', T.metal, 0x2f3538, bx, 0.1, bz, ...(alongX ? [1.4, 0.42, 0.35] : [0.35, 0.42, 1.4])); s.solid(bx, 0.1, bz, ...(alongX ? [1.6, 0.5, 0.5] : [0.5, 0.5, 1.6]));
      } else if (kind < 0.65) { s.pole(T.metal, 0x3f5a48, bx, 0.1, bz, 0.5, 0.85); s.add('cyl', T.plain, 0x1c2022, bx, 0.93, bz, 0.42, 0.04, 0.42); }
      else if (kind < 0.8) { s.pole(T.metal, 0xc83028, bx, 0.1, bz, 0.26, 0.6); s.add('ball', T.metal, 0xc83028, bx, 0.58, bz, 0.26, 0.24, 0.26); }
    }
    return s;
  }

  // ---- Everything else, one chunk each ----
  function footbridge() { // over the village street
    const s = sheet(), x = -7, y = 5, steps = 24;
    s.block(T.concrete, 0xc0bcb2, x, y - 0.3, 72, 2.2, 0.3, 17);
    for (const side of [-1, 1]) {
      s.add('box', T.metal, 0x3f6a78, x + side * 1.08, y + 1, 72, 0.07, 0.07, 17); s.solid(x + side * 1.08, y, 72, 0.08, 1.05, 17);
      for (let z = 64; z <= 80; z += 1) s.add('box', T.metal, 0x3f6a78, x + side * 1.08, y, z, 0.04, 1, 0.04);
      for (const z of [65, 79]) s.pole(T.concrete, 0xb0aca2, x + side * 0.7, 0, z, 0.45, y - 0.3);
      for (let i = 0; i < steps; i++) s.block(T.concrete, 0xc0bcb2, x, y - (i + 1) * y / steps, 72 + side * (8.5 + (i + 0.5) * 0.3), 2, y / steps, 0.3);
      s.add('box', T.concrete, 0xa8a49a, x, y / 2 - 0.4, 72 + side * (8.5 + steps * 0.15), 1.6, 0.2, Math.hypot(steps * 0.3, y), side * Math.atan2(y, steps * 0.3));
      for (const dx of [-1, 1]) s.add('box', T.metal, 0x3f6a78, x + dx * 1.02, y / 2 + 0.95, 72 + side * (8.5 + steps * 0.15), 0.06, 0.06, Math.hypot(steps * 0.3, y), side * Math.atan2(y, steps * 0.3));
    }
    return s;
  }
  function skybridge([a, b]) { // a glass tube between two towers
    const s = sheet(), y = a.bridge.k * H, z0 = a.z + size(a, a.bridge.k).l, z1 = b.z - size(b, b.bridge.k).l, mid = (z0 + z1) / 2, long = z1 - z0;
    s.block(T.concrete, 0xb8bcbe, a.x, y - 0.3, mid, 2.8, 0.3, long); s.block(T.metal, 0x8d979f, a.x, y + 2.6, mid, 2.8, 0.15, long);
    for (const side of [-1, 1]) { s.pane(T.plain, 0x4a6878, a.x + side * 1.3, y, mid, 0.04, 2.6, long); s.solid(a.x + side * 1.3, y, mid, 0.06, 2.6, long); }
    for (let z = z0; z <= z1 + 0.01; z += long / 8) { for (const side of [-1, 1]) s.add('box', T.metal, 0x59636a, a.x + side * 1.34, y - 0.3, z, 0.12, 3, 0.12); s.add('box', T.glow, 0xfff0d0, a.x, y + 2.57, z, 1.2, 0.03, 0.1); }
    return s;
  }
  function park(x, z) {
    const s = sheet();
    s.add('cyl', T.pavement, 0xffffff, x, -0.05, z, 14, 0.09, 14);
    for (const turn of [0, 1]) s.add('box', T.pavement, 0xffffff, x, -0.05, z, turn ? 24 : 2.4, 0.085, turn ? 2.4 : 34);
    s.add('cyl', T.stone, 0xe8e4da, x, 0, z, 6, 0.5, 6); s.solid(x, 0, z, 4.8, 0.5, 4.8); s.add('cyl', T.plain, 0x5f9ab0, x, 0.42, z, 5.4, 0.1, 5.4);
    s.pole(T.stone, 0xe8e4da, x, 0, z, 0.6, 1.8); s.add('cyl', T.stone, 0xe8e4da, x, 1.7, z, 2, 0.18, 2); s.add('ball', T.stone, 0xe8e4da, x, 1.9, z, 0.6, 0.6, 0.6);
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + 0.39; s.trees.push([x + Math.sin(a) * 10, z + Math.cos(a) * 14, 0.9, 'oak', i / 8]); s.block(T.grass, 0x78a058, x + Math.sin(a) * 8, 0, z + Math.cos(a) * 8, 2, 0.7, 0.6, a); }
    return s;
  }
  function yard(b) { // hedges, a path to the street and a few garden things round a house
    const s = sheet(), { w, l } = b.tiers[0], r = rng(b.seed + 70), dir = b.street, gz = b.z + dir * (l + 0.9), reach = b.reach - 0.15;
    s.add('box', T.pavement, 0xf0ece4, b.x, -0.04, b.z + dir * (l + reach / 2), 1.6, 0.08, reach);
    for (const side of [-1, 1]) {
      s.add('soft', T.grass, 0x6f9850, b.x + side * (w + 1.6), 0, b.z, 0.6, 1, 2 * l + 2.4); s.solid(b.x + side * (w + 1.6), 0, b.z, 0.6, 1, 2 * l + 2.4);
      s.add('soft', T.grass, 0x6f9850, b.x + side * (w * 0.6 + 0.6), 0, gz, w * 0.7, 0.55, 0.5);
      for (let i = 0; i < 5; i++) s.add('ball', T.plain, pick(r, [0xe0567a, 0xf4d03f, 0xffffff, 0x9b6fd0]), b.x + side * (w * 0.6 + 0.6 + (r() - 0.5) * w * 0.6), 0.5, gz + (r() - 0.5) * 0.3, 0.12, 0.1, 0.12);
    }
    const back = b.z - dir * (l + 3), x = b.x + (r() < 0.5 ? -1 : 1) * (1.9 + r() * 1.6); // garden table with a sunshade, clear of the back door
    if (!atCoast(x, back, 1.4)) { s.add('cyl', T.wood, 0xc89a70, x, 0.7, back, 1, 0.05, 1); s.pole(T.metal, 0xe0e0dc, x, 0, back, 0.06, 2.3); s.add('cone', T.fabric, pick(r, [0xc85a48, 0xe8d8b0, 0x4a8098]), x, 2, back, 2.6, 0.5, 2.6); for (const side of [-1, 1]) s.add('soft', T.wood, 0xc89a70, x + side * 0.85, 0.05, back, 0.45, 0.42, 0.45); }
    s.pole(T.wood, 0x8a6242, b.x + 1.4, 0, b.z + dir * (l + reach - 0.5), 0.09, 1); s.add('soft', T.metal, 0x3f6480, b.x + 1.4, 0.95, b.z + dir * (l + reach - 0.5), 0.26, 0.24, 0.42);
    return s;
  }
  function hut(b) { // one room with a door on both z sides
    const s = sheet(), { x, z } = b, { w, l } = b.tiers[0], h = 2.7;
    s.add('box', T.wood, 0x9a7048, x, -0.04, z, 2 * w, 0.08, 2 * l);
    for (const side of [-1, 1]) {
      wall(s, true, z + side * l, x - w, x + w, 0, h, [{ at: x, half: 0.9, lo: 0, hi: 2.2 }], 0.14, T.wood, b.colour);
      wall(s, false, x + side * w, z - l, z + l, 0, h, [{ at: z, half: 0.8, lo: 0.9, hi: 2.1 }], 0.14, T.wood, b.colour);
    }
    gable(s, Object.assign(b, { floors: h / H, wall: T.wood }));
    const u = w - 0.55;
    s.block(T.wood, 0xa8845c, x + u, 0.66, z, 0.8, 0.06, 1.3); s.add('legs', T.wood, 0xa8845c, x + u, 0, z, 0.7, 0.66, 1.2);
    s.add('soft', T.fabric, 0x4f6d7a, x - u, 0.1, z, 0.85, 0.4, 1.8); s.solid(x - u, 0, z, 0.85, 0.5, 1.8); s.add('soft', T.fabric, 0xf0ece4, x - u, 0.42, z + 0.65, 0.6, 0.14, 0.4);
    return s;
  }
  function farm() {
    const s = sheet(), x = -75, z = 92;
    for (const side of [-1, 1]) s.block(T.wood, 0xb85040, x + side * 3.6, 0, z, 0.16, 4.4, 14);
    gable(s, { x, z, floors: 4.4 / H, tiers: [{ w: 3.7, l: 7, floors: 9 }], wall: T.wood, colour: 0xb85040, tiles: 0x9a8c84 });
    s.add('box', T.sand, 0xe0d0a0, x, -0.04, z, 7.1, 0.08, 14);
    for (const [hx, hz] of [[-62, 86], [-60, 97], [-54, 82], [-86, 88], [-88, 100]]) { s.add('cyl', T.sand, 0xffe08a, hx, 0.15, hz, 1.8, 1.5, 1.8, 0, 0, Math.PI / 2); s.solid(hx, 0, hz, 1.5, 1.7, 1.6); }
    for (let i = 0; i < 12; i++) { s.add('box', T.wood, 0xb09070, -68 + i * 4, 0, 95.5, 0.12, 1.1, 0.12); if (i < 11) for (const y of [0.4, 0.8]) s.add('box', T.wood, 0xb09070, -66 + i * 4, y, 95.5, 4, 0.1, 0.05); }
    return s;
  }
  function windmill() {
    const s = sheet(), x = -98, z = 50;
    for (let i = 0; i < 6; i++) s.add('cyl', T.plaster, 0xf2ece0, x, i * 2, z, 4.8 - i * 0.42, 2, 4.8 - i * 0.42);
    s.solid(x, 0, z, 4, 6, 4); s.solid(x, 6, z, 2.8, 6, 2.8);
    s.add('cone', T.roof, 0xffffff, x, 12, z, 3.4, 2, 3.4); s.solid(x, 12, z, 2, 1.4, 2); s.add('cyl', T.wood, 0x6d4c41, x, 10.6, z - 1.5, 0.4, 0.9, 0.4, Math.PI / 2);
    s.add('box', T.wood, 0x6d4c41, x, 0, z - 2.35, 1.1, 2.1, 0.2);
    for (const y of [3.5, 7]) s.add('box', T.plain, 0x22303a, x, y, z - 2.2 + y * 0.1, 0.7, 1, 0.3);
    return s;
  }
  function castle() {
    const s = sheet(), x = 95, z = -99, c = 0xe8e4da;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        s.pole(T.stone, c, x + sx * 15, 0, z + 4 + sz * 15, 5, 10); s.add('cyl', T.stone, c, x + sx * 15, 9.4, z + 4 + sz * 15, 5.6, 0.8, 5.6);
        s.add('cone', T.roof, 0xffffff, x + sx * 15, 10.2, z + 4 + sz * 15, 6, 4.4, 6); s.solid(x + sx * 15, 10, z + 4 + sz * 15, 3, 2.5, 3);
      }
      s.block(T.stone, c, x + sx * 15, 0, z + 4, 1.2, 6, 26); s.block(T.stone, c, x + sx * 8, 0, z + 19, 10, 6, 1.2);
      for (let i = -12; i <= 12; i += 1.6) s.block(T.stone, c, x + sx * 15.3, 6, z + 4 + i, 0.5, 0.7, 0.9);
    }
    s.block(T.stone, c, x, 0, z - 11, 26, 6, 1.2); s.block(T.stone, c, x, 4.4, z + 19, 6.2, 1.6, 1.2);
    for (let i = -12; i <= 12; i += 1.6) for (const dz of [-11.3, 19.3]) s.block(T.stone, c, x + i, 6, z + dz, 0.9, 0.7, 0.5);
    s.add('box', T.pavement, 0xe0dcd0, x, -0.05, z + 14, 5, 0.09, 20);
    return s;
  }
  function containers() {
    const s = sheet();
    s.add('box', T.concrete, 0xb0aca2, 6, -0.05, -83, 34, 0.09, 24);
    for (const [x, y, z, deg, colour] of [[-4, 0, -82, 0, 0xc0562f], [-1, 0, -82, 0, 0x2f6f8f], [-4, 2.6, -82, 0, 0x3f8a5a], [9, 0, -90, 90, 0xd0a030], [9, 0, -76, 60, 0x8a3f5f], [18, 0, -84, 0, 0x2f6f8f], [18, 2.6, -84, 0, 0xc0562f]]) {
      const yaw = deg * Math.PI / 180, c = Math.cos(yaw), n = Math.sin(yaw);
      for (const side of [-1, 1]) {
        s.block(T.metal, colour, x + side * 1.25 * c, y, z - side * 1.25 * n, 0.08, 2.55, 8, yaw);
        for (let i = -3.8; i <= 3.9; i += 0.38) s.add('box', T.metal, colour, x + side * 1.3 * c + i * n, y + 0.1, z - side * 1.3 * n + i * c, 0.06, 2.3, 0.18, 0, yaw);
      }
      s.block(T.metal, colour, x, y + 2.5, z, 2.6, 0.1, 8, yaw); s.block(T.wood, 0x8a7258, x, y, z, 2.5, 0.08, 8, yaw);
    }
    for (let i = 0; i < 6; i++) s.add('cyl', T.metal, i % 2 ? 0xf2f2f2 : 0xd0342c, 38, i * 5, -62, 0.6, 5, 0.6);
    s.solid(38, 0, -62, 0.54, 30, 0.54); s.add('ball', T.glow, 0xff3020, 38, 30, -62, 0.7, 0.7, 0.7);
    return s;
  }
  function pier() { // the old wooden bridge, low over the water
    const s = sheet(), { x, z } = LAKE;
    s.solid(x, 1.4, z, 3.2, 0.2, 66);
    for (let i = -33; i < 33; i += 0.5) s.add('box', T.wood, i % 1 ? 0xa88460 : 0x98764f, x, 1.42, z + i + 0.25, 3.2, 0.16, 0.46);
    for (const side of [-1, 1]) {
      s.add('box', T.wood, 0x8a6a48, x + side * 1.55, 2.5, z, 0.12, 0.1, 66); s.solid(x + side * 1.55, 1.5, z, 0.12, 1.1, 66);
      for (let i = -33; i <= 33; i += 3) s.add('box', T.wood, 0x8a6a48, x + side * 1.55, -1, z + i, 0.2, 3.6, 0.2);
    }
    return s;
  }

  // ---- Where everything stands ----
  const ROOFS = [0xffffff, 0xe8a088, 0x9aa8b0], HOMES = [[T.plaster, 0xf6eedc], [T.brick, 0xffffff], [T.plaster, 0xdce8ee], [T.plaster, 0xf2d8c0], [T.brick, 0xf0d8c8], [T.plaster, 0xe4ecd8], [T.plaster, 0xf4e6b8], [T.stone, 0xf4efe4], [T.plaster, 0xe8d4d0], [T.brick, 0xe0c0a8]];
  const buildings = [];
  const build = (kind, x, z, tiers, more = {}) => { buildings.push({ kind, x, z, tiers, floors: tiers.reduce((n, t) => n + t.floors, 0), seed: buildings.length + 1, ...more }); return buildings.at(-1); };
  const home = (x, z, floors, street, reach, l = 5) => {
    const n = buildings.length, [wall, colour] = HOMES[n % HOMES.length];
    build('house', x, z, [{ w: 5.5, l, floors }], { wall, colour, tiles: ROOFS[n % 3], roof: n % 4 === 3 ? 'flat' : 'gable', street, reach });
    const b = buildings[n];
    if (b.roof === 'gable' && n % 3) { // some houses have a chimney
      const rooms = roomsOn(b, floors - 1), q = rooms[n % rooms.length], [fx, fz] = q.spot(0.72, q.long - 0.75);
      b.flue = { x: fx, z: fz, room: `${q.k} ${q.door}`, lane: q.lane, floor: q.y };
    }
  };
  for (const x of [-40, -18, 4, 26]) { home(x, 58, 2 + (x === -18 || x === 26), 1, 2.8); home(x, 86, 2 + (x === 4), -1, 2.8); }
  home(-16, -14, 2, 1, 6); home(-14, 12, 3, 1, 6); home(37, -12, 3, 1, 6, 8);
  for (const [z, floors] of [[-25, 2], [-5, 3], [45, 2]]) home(-131, z, floors, 1, 5);
  build('house', 95, -99, [{ w: 5.5, l: 5.5, floors: 4 }], { wall: T.stone, colour: 0xe8e4da, tiles: 0xffffff, roof: 'flat', trim: 0xd8d2c4 });
  const STEEL = [0x3c4a56, 0x59636c, 0x46525a, 0x6a6058, 0x39454f];
  const tower = (x, z, tiers, more) => build('tower', x, z, tiers, { wall: T.metal, colour: STEEL[buildings.length % 5], roof: 'flat', ...more });
  const linked = [tower(68, 1, [{ w: 10, l: 11, floors: 14 }, { w: 8, l: 9, floors: 7 }], { bridge: { k: 8, s: 1 } }), tower(68, 46, [{ w: 10, l: 11, floors: 16 }], { bridge: { k: 8, s: -1 } })];
  tower(92, -26, [{ w: 9, l: 11, floors: 10 }, { w: 7.5, l: 9, floors: 8 }, { w: 6.5, l: 7, floors: 6 }]);
  tower(128, -26, [{ w: 10, l: 11, floors: 13 }]);
  tower(152, 46, [{ w: 10, l: 11, floors: 18 }, { w: 7.5, l: 8.5, floors: 9 }]);
  const flats = (x, z, floors) => { const [wall, colour] = HOMES[(buildings.length * 3 + 1) % HOMES.length]; build('flats', x, z, [{ w: 9, l: 11, floors }], { wall, colour, roof: 'flat' }); };
  flats(68, -26, 5); flats(92, 1, 6); flats(128, 1, 7); flats(152, -26, 5); flats(152, 1, 6); flats(128, 46, 8);
  const stacks = (x, z, list) => list.map(([dx, dz, top, look, more]) => ({ x: x + dx, z: z + dz, top, look, ...more })); // dz: half way between two roof beams
  const factories = [[-100, 0, 0xf0d0c4, [[2.6, -6.1, 30, 'brick', { cage: true }], [3.3, -2.3, 36, 'striped', { cage: true, lamp: true }], [2.6, 1.5, 26, 'concrete']]],
    [-62, 41, 0xd8c8c0, [[-2.6, -6.1, 27, 'brick'], [-3.3, -2.3, 33, 'brick', { cage: true, lamp: true }], [-2.6, 1.5, 24.5, 'concrete'], [-3.3, 5.3, 29, 'brick', { cage: true }]]]]
    .map(([x, z, colour, list]) => build('factory', x, z, [{ w: 8, l: 11, floors: 1 }], { stacks: stacks(x, z, list), wall: T.brick, colour, flat: true }));
  const huts = [[14, -8, 0xe0c8a8], [-60, -17, 0xc8a078], [-95, -93, 0xc8a078]].map(([x, z, colour]) => ({ x, z, tiers: [{ w: 2.5, l: 2.8, floors: 1 }], colour, tiles: 0xb8a8a0, seed: 60 }));
  const PARK = [92, 46], FIELD = { x: -45, z: 112, w: 22, l: 13 };
  { // the newer half of the centre
    const r = rng(404);
    [193, 222, 251, 280].forEach((x, i) => [-73, -14, 46].forEach((z, j) => {
      if ((i + j) % 3 === 2) return flats(x, z, 5 + Math.floor(r() * 4));
      const floors = 10 + Math.floor(r() * 10);
      tower(x, z, [{ w: 10, l: 11, floors }, ...(r() < 0.7 ? [{ w: 8, l: 9, floors: 4 + Math.floor(r() * 6) }] : []), ...(r() < 0.35 ? [{ w: 6.5, l: 7, floors: 3 + Math.floor(r() * 5) }] : [])].filter((t, k, all) => k < 2 || all.length > 2));
    }));
  }

  // Free ground, for trees, ducks and the like
  const round = [[-98, 50, 5], [95, -95, 26], [6, -83, 20], [38, -62, 2], [-75, 92, 24], [-7, 72, 18], [...PARK, 19], [0, 0, 6], [14, -8, 21], [-60, -17, 6], [-95, -93, 6]];
  const free = (x, z, margin = 0) => !onRoad(x, z, margin) && !inLake(x, z, 3 + margin) && !atCoast(x, z, margin)
    && buildings.every(b => Math.abs(x - b.x) > b.tiers[0].w + (b.kind === 'factory' ? 4 : 2) + margin || Math.abs(z - b.z) > b.tiers[0].l + 2.5 + margin)
    && round.every(([a, c, d]) => Math.hypot(x - a, z - c) > d + margin) && !(Math.abs(x - FIELD.x) < FIELD.w + 1 + margin && Math.abs(z - FIELD.z) < FIELD.l + 1 + margin);

  { // Neighbourhoods: a row of houses on both sides of every street that runs along x
    const r = rng(2026), centre = (x, z) => x > 44 && z > -104 && z < 78, start = (x, z) => Math.hypot(x - 8, z + 6) < 36;
    for (const { axis, at, from, to } of ROADS) if (axis === 'x') for (const side of [-1, 1]) for (let x = from; x < to;) {
      const l = 5 + Math.floor(r() * 4) / 2, reach = 2.8 + r() * 1.2, z = at + side * (EDGE + reach + l);
      if (centre(x, z) || start(x, z) || roadHeight(axis, at, x - 8) || roadHeight(axis, at, x + 8) || !free(x, z, 7.5)) { x += 3; continue; }
      home(x, z, r() < 0.55 ? 2 : 3, -side, reach, l);
      x += 21 + r() * 3;
    }
  }

  // chunk: { x, y, z, r: size for choosing what to load first, near: load within this distance, make }
  // A far chunk also has of: the chunks it stands in for. It is shown while any of those is not.
  const chunks = [], chunk = (x, y, z, r, near, make, indoor = false) => { const c = { x, y, z, r, near, make, indoor }; chunks.push(c); return c; };
  for (const b of buildings) {
    const { w, l } = b.tiers[0], r = Math.hypot(w, l), house = b.kind === 'house', plant = b.kind === 'factory', step = b.kind === 'tower' ? 6 : b.floors;
    const top = plant ? Math.max(...b.stacks.map(q => q.top)) : height(b), near = house ? 110 : Math.max(130, top + 20);
    b.shells = [];
    if (plant) { b.shells.push(chunk(b.x, top / 2, b.z, Math.hypot(r + 3, top / 2), near, () => factory(b))); chunk(b.x, 4, b.z, r, 70, () => machines(b), true); }
    else for (let k = 0; k < b.floors; k += step) { const to = Math.min(b.floors, k + step); b.shells.push(chunk(b.x, (k + to) / 2 * H, b.z, r + 6, near, () => shell(b, k, to))); }
    if (!plant) for (let k = 0; k < b.floors; k++) chunk(b.x, (k + 0.5) * H, b.z, r, house ? 38 : 28, () => inside(b, k), true);
    if (b.street) chunk(b.x, 0, b.z, r + 5, 75, () => yard(b));
    Object.assign(chunk(b.x, top / 2, b.z, r + top / 2, Infinity, () => far(b)), { far: true, of: b.shells });
  }
  for (const road of ROADS) for (let t = road.from; t < road.to;) {
    const from = t, rest = road.to - t, to = rest < 160 ? road.to : t + 100, mid = (from + to) / 2, hump = HUMPS.some(q => q.axis === road.axis && q.at === road.at && q.t[0] < to && q.t[3] > from);
    chunk(road.axis === 'x' ? mid : road.at, 2, road.axis === 'x' ? road.at : mid, (to - from) / 2 + 6, hump ? Infinity : 320, () => street(road, from, to));
    t = to;
  }
  for (const b of huts) chunk(b.x, 1.5, b.z, 5, 220, () => hut(b));
  chunk(-7, 3, 72, 18, Infinity, footbridge); chunk(68, 24, 24, 14, Infinity, () => skybridge(linked)); chunk(...[PARK[0], 1, PARK[1]], 18, 200, () => park(...PARK));
  chunk(-75, 3, 92, 20, Infinity, farm); chunk(-98, 6, 50, 9, Infinity, windmill); chunk(95, 5, -95, 24, Infinity, castle); chunk(10, 4, -80, 34, Infinity, containers); chunk(LAKE.x, 1, LAKE.z, 34, 200, pier);
  for (let x = -480; x < 480; x += 60) for (let z = -360; z < 480; z += 60) chunk(x + 30, 3, z + 30, 42, 330, () => { // woods, thicker away from the houses
    const s = sheet(), r = rng((x + 480) * 7 + (z + 480) * 3), wild = Math.max(Math.abs(x + 30), Math.abs(z + 30)) > EXTENT;
    for (let i = 0; i < (wild ? 22 : 9); i++) { const tx = x + r() * 60, tz = z + r() * 60; if (free(tx, tz, 2.5) && !World.NORTH?.onPath(tx, tz, 2.5)) s.trees.push([tx, tz, 0.8 + r() * 0.9, r() < 0.6 ? 'pine' : 'oak', r()]); }
    return s;
  });
  // Trees stop the drone: a thin trunk and a soft-looking but solid crown
  const treeBoxes = ([x, z, s, kind]) => kind === 'pine' ? [{ p: [x, s, z], h: [0.16 * s, s, 0.16 * s], yaw: 0 }, { p: [x, 3.6 * s, z], h: [0.7 * s, 1.9 * s, 0.7 * s], yaw: 0 }]
    : [{ p: [x, 1.2 * s, z], h: [0.18 * s, 1.2 * s, 0.18 * s], yaw: 0 }, { p: [x, 3.7 * s, z], h: [1.2 * s, 1.1 * s, 1.2 * s], yaw: 0 }];
  function load(c) {
    if (!c.data) { c.data = c.make(); c.data.meshes ??= []; for (const t of c.data.trees) { const y = World.floor(t[0], t[1]); for (const b of treeBoxes(t)) { b.p[1] += y; c.data.boxes.push(b); } } c.data.boxes.forEach(grid.add); }
    return c.data;
  }

  // Finds the few boxes near a point, instead of testing all of them
  const CELL = 6, EMPTY = [], cells = new Map(), key = (i, j, k) => (i + 500) * 1e6 + (j + 500) * 1e3 + k;
  const grid = {
    add(box) {
      const c = Math.abs(Math.cos(box.yaw)), n = Math.abs(Math.sin(box.yaw)), m = 0.6, [x, y, z] = box.p, ex = c * box.h[0] + n * box.h[2] + m, ez = n * box.h[0] + c * box.h[2] + m, f = v => Math.floor(v / CELL);
      for (let i = f(x - ex); i <= f(x + ex); i++) for (let j = f(z - ez); j <= f(z + ez); j++) for (let k = Math.max(0, f(y - box.h[1] - m)); k <= Math.max(0, f(y + box.h[1] + m)); k++) {
        const at = key(i, j, k), cell = cells.get(at);
        if (cell) cell.push(box); else cells.set(at, [box]);
      }
    },
    at: ([x, y, z]) => cells.get(key(Math.floor(x / CELL), Math.floor(z / CELL), Math.max(0, Math.floor(y / CELL)))) ?? EMPTY,
  };

  // What the ducks know: houses they can hide in, with rooms and stairs where there are any
  const climb = [[0.4, -0.65, 0], [STAIR, -0.65, 0], [TURN + 0.05, -0.65, 0.5], [4.3, -0.5, 0.5], [4.3, 0.5, 0.5], [TURN + 0.05, 0.65, 0.5], [STAIR, 0.65, 1], [0.4, 0.65, 1]];
  const shelters = [
    ...buildings.filter(b => b.kind !== 'factory').map(b => {
      const { w, l } = b.tiers[0], levels = Math.min(b.floors, 4);
      return { x: b.x, z: b.z, w, l, h: levels * H, rise: H, air: b.kind !== 'tower', home: b.kind === 'house', climb: climb.map(([x, z, y]) => [b.x + x, b.z + z, y * H]), rooms: Array.from({ length: levels }, (_, k) => roomsOn(b, k)).flat() };
    }),
    ...factories.map(b => ({ x: b.x, z: b.z, w: b.tiers[0].w, l: b.tiers[0].l, h: HALLWAY })),
    ...huts.map(b => ({ x: b.x, z: b.z, w: 2.5, l: 2.8, h: 2.7 })), { x: -75, z: 92, w: 3.6, l: 7, h: 4.4 },
  ];
  // A free place on the roof of a house or factory, and the way a camera there looks: [x, y, z, yaw]. In the lists of the areas a 1 behind it means: on a wall.
  // Roofs only exist once the shell is made.
  const perch = b => { load(b.shells.at(-1)); return b.perches[b.seed % b.perches.length]; };

  // Puddles after the rain: a field of soft hills that repeats every POOL.size metres, with water where it is above 128. The shader reads the same numbers.
  const POOL = { n: 256, size: 64 };
  POOL.data = (() => {
    const { n } = POOL, r = rng(7), hills = [[6, 0.55], [14, 0.3], [32, 0.15]].map(([k, strong]) => [k, strong, Float32Array.from({ length: k * k }, r)]), ease = t => t * t * (3 - 2 * t);
    const field = Float32Array.from({ length: n * n }, (_, i) => hills.reduce((sum, [k, strong, h]) => {
      const x = (i % n) / n * k, z = Math.floor(i / n) / n * k, a = x | 0, b = z | 0, c = (a + 1) % k, d = (b + 1) % k, u = ease(x - a), v = ease(z - b);
      return sum + strong * ((h[b * k + a] * (1 - u) + h[b * k + c] * u) * (1 - v) + (h[d * k + a] * (1 - u) + h[d * k + c] * u) * v);
    }, 0)), edge = [...field].sort((a, b) => a - b)[Math.floor(field.length * 0.92)];
    return Uint8Array.from(field, v => Math.max(0, Math.min(255, 128 + (v - edge) * 900)));
  })();
  const puddle = (x, z) => { const at = v => Math.floor((v / POOL.size - Math.floor(v / POOL.size)) * POOL.n) % POOL.n; return POOL.data[at(z) * POOL.n + at(x)] > 128; };

  return { POOL, puddle, SAILS: [-98, 11, 47.9], LAYERS, T, SHAPES, H, LAKE, FIELD, ROADS, LANE, EDGE, inLake, onRoad, free, roadHeight, routes, buildings, factories, HALLWAY, chunks, load, grid, shelters, perch, openings, EXTENT, HARBOUR, BEACH, COAST, floor, sheet, chunk, insides: [], areas: [], rng, pick };
})();

if (typeof module !== 'undefined') module.exports = World;
