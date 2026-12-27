// The harbour on the south edge of the world: quay, container yard, cranes, a container ship and a yacht.
// Loaded after world.js and before graphics.js; adds its pieces to World.chunks and its extras to World.
(() => {
  const W = typeof World !== 'undefined' ? World : require('./world.js');
  const { T, H, HARBOUR, COAST, sheet, chunk, rng, pick } = W;
  const SLAB = 0.16, ROOM = H - SLAB, QUARTER = Math.PI / 2;
  const WHITE = 0xf4f2ec, WOOD = 0xb08a64, DARK = 0x5a4030, STEEL = 0xb9bec2, GREY = 0x6b7075, BLACK = 0x1c1e21, YELLOW = 0xe8b21c, LAMP = 0xfff0d0, GLASS = 0xbfd4dc;
  const dim = (c, k) => [16, 8, 0].reduce((n, b) => n | Math.min(255, (c >> b & 255) * k) << b, 0);
  const far = (x, y, z, r, of, make, extra) => Object.assign(chunk(x, y, z, r, Infinity, make), { far: true, of, ...extra });
  const indoors = (x0, x1, z0, z1, lo, hi) => W.insides.push({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: (x1 - x0) / 2, l: (z1 - z0) / 2, lo, hi });

  // ---- Tools ----
  // Places pieces by their distance along (u) and away from (v) a wall. q: which way the front looks, 0 +z, 1 +x, 2 -z, 3 -x
  function at(s, x, y, z, q = 0) {
    const c = [1, 0, -1, 0][q], n = [0, 1, 0, -1][q], to = (u, v) => [x + c * u + n * v, z - n * u + c * v];
    const f = (shape, tex, colour, u, h, v, su, sh, sv, solid = false, rx = 0, rz = 0) => {
      const [px, pz] = to(u, v);
      s.add(shape, tex, colour, px, y + h, pz, su, sh, sv, rx, q * QUARTER, rz);
      if (solid) f.solid(u, h, v, su, sh, sv);
    };
    f.solid = (u, h, v, su, sh, sv) => { const [px, pz] = to(u, v); s.solid(px, y + h, pz, q % 2 ? sv : su, sh, q % 2 ? su : sv); };
    f.pane = (colour, u, h, v, su, sh, sv) => { const [px, pz] = to(u, v); s.pane(T.plain, colour, px, y + h, pz, su, sh, sv, 0, q * QUARTER); f.solid(u, h, v, su, sh, Math.max(sv, 0.05)); };
    f.sub = (u, v, turn = 0, h = 0) => { const [px, pz] = to(u, v); return at(s, px, y + h, pz, (q + turn) % 4); };
    return f;
  }
  // A straight bar between two points
  function beam(s, tex, colour, a, b, wide, solid = true, high = wide) {
    const [dx, dy, dz] = b.map((v, i) => v - a[i]), flat = Math.hypot(dx, dz), yaw = Math.atan2(dx, dz), n = Math.abs(dy) < 0.1 || flat < 0.1 ? 1 : Math.ceil(Math.max(Math.abs(dy), flat) / 1.2);
    s.bricks.push(['box', tex, colour, ...a.map((v, i) => (v + b[i]) / 2), wide, high, Math.hypot(flat, dy), -Math.atan2(dy, flat), yaw, 0]);
    if (solid) for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, tall = Math.abs(dy) / n + (flat < 0.1 ? 0 : high); s.solid(a[0] + dx * t, a[1] + dy * t - tall / 2, a[2] + dz * t, wide, tall, flat / n + (flat < 0.1 ? high : 0), yaw); }
  }
  function rail(s, x0, z0, x1, z1, y, colour = 0xe6e6e0, high = 1.05) {
    const long = Math.hypot(x1 - x0, z1 - z0), yaw = Math.atan2(z0 - z1, x1 - x0), n = Math.max(1, Math.round(long / 2.2));
    for (const k of [0.5, 1]) s.block(T.metal, colour, (x0 + x1) / 2, y + high * k - 0.05, (z0 + z1) / 2, long, 0.05, 0.05, yaw);
    for (let i = 0; i <= n; i++) s.add('box', T.metal, colour, x0 + (x1 - x0) * i / n, y, z0 + (z1 - z0) * i / n, 0.05, high, 0.05);
  }
  // Walls with holes { at, half, lo, hi, glass?, open? }
  const door = (at, half = 0.6, hi = 2.1) => ({ at, half, lo: 0, hi }), win = (at, half = 0.55, open = false, lo = 0.95, hi = 2) => ({ at, half, lo, hi, glass: true, open });
  function wall(s, alongX, fixed, a, b, y, high, holes, thick, tex, colour) {
    const list = [...holes].sort((p, q) => p.at - q.at), [first] = list, even = list.length > 1 && list.every(o => o.lo === first.lo && o.hi === first.hi);
    const piece = (from, to, lo, hi) => { if (to - from > 0.02 && hi - lo > 0.02) s.block(tex, colour, ...(alongX ? [(from + to) / 2, y + lo, fixed, to - from, hi - lo, thick] : [fixed, y + lo, (from + to) / 2, thick, hi - lo, to - from])); };
    if (even) { piece(a, b, 0, first.lo); piece(a, b, first.hi, high); }
    let from = a;
    for (const o of list) {
      piece(from, o.at - o.half, even ? first.lo : 0, even ? first.hi : high);
      if (!even) { piece(o.at - o.half, o.at + o.half, 0, o.lo); piece(o.at - o.half, o.at + o.half, o.hi, high); }
      from = o.at + o.half;
      if (!o.glass) continue;
      const [x, z] = alongX ? [o.at, fixed] : [fixed, o.at], f = at(s, x, y, z, alongX ? 0 : 1);
      f('frame', T.plain, WHITE, 0, o.lo - 0.05, 0, 2 * o.half + 0.12, o.hi - o.lo + 0.1, thick + 0.06);
      if (!o.open) f.pane(GLASS, 0, o.lo, 0, 2 * o.half, o.hi - o.lo, 0.03);
    }
    piece(from, b, even ? first.lo : 0, even ? first.hi : high);
  }
  // A floor [x0, x1, z0, z1] with its top at y, cut around holes of the same form; with a white ceiling below it
  const cut = (rects, [a0, a1, b0, b1]) => rects.flatMap(([x0, x1, z0, z1]) => a1 <= x0 || a0 >= x1 || b1 <= z0 || b0 >= z1 ? [[x0, x1, z0, z1]]
    : [[x0, a0, z0, z1], [a1, x1, z0, z1], [Math.max(x0, a0), Math.min(x1, a1), z0, b0], [Math.max(x0, a0), Math.min(x1, a1), b1, z1]].filter(([a, b, c, d]) => b - a > 0.02 && d - c > 0.02));
  function floor(s, tex, colour, rect, y, holes = [], { ceiling = true, thick = SLAB } = {}) {
    for (const [x0, x1, z0, z1] of holes.reduce(cut, [rect])) {
      const x = (x0 + x1) / 2, z = (z0 + z1) / 2;
      s.block(tex, colour, x, y - thick, z, x1 - x0, thick, z1 - z0);
      if (ceiling) s.add('box', T.plain, 0xeeece6, x, y - thick - 0.02, z, x1 - x0, 0.02, z1 - z0);
    }
  }
  // Two flights around a landing, one storey up. f stands in the middle of the open end; you go up on the left (u < 0) and arrive on the right
  const RUN = 0.28, WELL = 3.3;
  function stairs(f, tex = T.metal, colour = 0x8d959b) {
    const rise = H / 16, slope = Math.atan2(rise, RUN), long = 8 * Math.hypot(rise, RUN);
    for (let i = 0; i < 8; i++) {
      f('box', tex, colour, -0.61, i * rise - 0.04, (i + 0.5) * RUN, 1.14, rise + 0.04, RUN + 0.02, true);
      f('box', tex, colour, 0.61, H / 2 + i * rise - 0.04, (7.5 - i) * RUN, 1.14, rise + 0.04, RUN + 0.02, true);
    }
    f('box', tex, colour, 0, H / 2 - 0.12, (8 * RUN + WELL) / 2, 2.4, 0.12, WELL - 8 * RUN, true);
    for (const [u, mid, tilt] of [[-0.05, H / 4, -slope], [0.05, 3 * H / 4, slope]]) {
      f('box', T.metal, YELLOW, u, mid + 0.9, 4 * RUN, 0.05, 0.05, long, false, tilt);
      for (const k of [0.5, 4, 7.5]) f('box', T.metal, YELLOW, u, mid + (tilt < 0 ? k - 4 : 4 - k) * rise, k * RUN, 0.04, 0.95, 0.04);
    }
  }
  const lamp = (s, x, y, z, w = 0.6, l = 0.6) => s.add('box', T.glow, LAMP, x, y + ROOM - 0.06, z, w, 0.05, l);

  // ---- Furniture. f stands with its back against a wall ----
  const kit = {
    chair(f, colour = 0x3b4654) { f('box', T.fabric, colour, 0, 0.42, 0.25, 0.46, 0.08, 0.46); f('box', T.fabric, colour, 0, 0.55, 0.03, 0.44, 0.45, 0.06); f('box', T.metal, BLACK, 0, 0, 0.25, 0.4, 0.42, 0.05); f('box', T.metal, BLACK, 0, 0, 0.25, 0.05, 0.42, 0.4); f.solid(0, 0, 0.25, 0.4, 0.5, 0.4); },
    helm(f, colour = 0x22262b) { f('soft', T.fabric, colour, 0, 0.6, 0.32, 0.6, 0.16, 0.56); f('soft', T.fabric, colour, 0, 0.72, 0.06, 0.56, 0.75, 0.14); f('box', T.metal, STEEL, 0, 0, 0.32, 0.14, 0.6, 0.14); f('box', T.metal, BLACK, 0, 0, 0.32, 0.6, 0.05, 0.6); for (const u of [-0.32, 0.32]) f('box', T.fabric, colour, u, 0.86, 0.3, 0.08, 0.06, 0.4); f.solid(0, 0, 0.3, 0.6, 0.85, 0.56); },
    screen(f, wide, h, colour = 0x4f86a8) { f('box', T.plain, 0x15171a, 0, h, 0.03, wide, wide * 0.58, 0.05); f('box', T.glow, colour, 0, h + 0.03, 0.06, wide - 0.06, wide * 0.58 - 0.06, 0.01); },
    desk(f, wide = 1.3, wood = WOOD) {
      f('box', T.wood, wood, 0, 0.71, 0.32, wide, 0.04, 0.62); for (const u of [-1, 1]) f('box', T.wood, dim(wood, 0.8), u * (wide / 2 - 0.03), 0, 0.32, 0.05, 0.71, 0.58);
      kit.screen(f.sub(-0.1, 0.08, 0), 0.6, 0.84); f('box', T.plain, 0x2a2d31, -0.1, 0.75, 0.42, 0.42, 0.02, 0.15); f('box', T.glow, LAMP, wide / 2 - 0.16, 0.98, 0.16, 0.14, 0.1, 0.14); f('box', T.metal, GREY, wide / 2 - 0.16, 0.75, 0.16, 0.03, 0.24, 0.03); f('box', T.plain, 0xfbfaf4, wide / 2 - 0.35, 0.75, 0.42, 0.22, 0.015, 0.3);
      f.solid(0, 0.6, 0.32, wide, 0.15, 0.62); kit.chair(f.sub(-0.1, 1.15, 2));
    },
    table(f, su, sv, seats = 2, wood = WOOD, colour) { // f stands in the middle; chairs on both long sides
      f('box', T.wood, wood, 0, 0.71, 0, su, 0.05, sv); for (const u of [-1, 1]) f('box', T.wood, dim(wood, 0.75), u * (su / 2 - 0.3), 0, 0, 0.1, 0.71, sv * 0.6); f.solid(0, 0.62, 0, su, 0.14, sv);
      for (let i = 0; i < seats; i++) for (const side of [0, 2]) { const u = (i + 0.5) / seats * su - su / 2; kit.chair(f.sub(u, side ? sv / 2 + 0.42 : -sv / 2 - 0.42, side), colour); f('cyl', T.plain, 0xffffff, u, 0.76, side ? sv / 2 - 0.2 : 0.2 - sv / 2, 0.22, 0.02, 0.22); }
    },
    sofa(f, wide, colour) {
      f('box', T.fabric, dim(colour, 0.8), 0, 0.06, 0.45, wide, 0.24, 0.86); f('soft', T.fabric, colour, 0, 0.2, 0.12, wide, 0.62, 0.24);
      const n = Math.max(1, Math.round(wide / 0.85)), w = (wide - 0.36) / n; for (let i = 0; i < n; i++) f('soft', T.fabric, colour, (i + 0.5) * w - wide / 2 + 0.18, 0.28, 0.52, w - 0.02, 0.18, 0.7);
      for (const u of [-1, 1]) f('soft', T.fabric, colour, u * (wide / 2 - 0.09), 0.1, 0.45, 0.18, 0.5, 0.86); f.solid(0, 0, 0.45, wide, 0.45, 0.86); f.solid(0, 0, 0.12, wide, 0.82, 0.24);
    },
    low(f, su, sv, wood = DARK) { f('box', T.wood, wood, 0, 0.36, 0, su, 0.05, sv); f('box', T.wood, dim(wood, 0.8), 0, 0, 0, su - 0.3, 0.36, sv - 0.3); f('box', T.plain, 0xb0483c, su / 5, 0.41, 0, 0.22, 0.03, 0.3); f('cyl', T.plain, 0x7fa08a, -su / 4, 0.41, 0, 0.16, 0.14, 0.16); f.solid(0, 0, 0, su, 0.41, sv); },
    bed(f, wide, colour) {
      f('box', T.wood, DARK, 0, 0, 1.05, wide, 0.28, 2.1); f('soft', T.fabric, 0xf7f5ef, 0, 0.26, 1.05, wide - 0.04, 0.24, 2.06); f('soft', T.fabric, colour, 0, 0.39, 1.4, wide + 0.05, 0.14, 1.42); f('box', T.wood, DARK, 0, 0, 0.03, wide + 0.2, 1.1, 0.06);
      for (const u of wide > 1.3 ? [-wide / 4, wide / 4] : [0]) f('soft', T.fabric, 0xffffff, u, 0.48, 0.32, 0.6, 0.14, 0.4); f.solid(0, 0, 1.05, wide, 0.5, 2.1);
      for (const u of wide > 1.3 ? [-1, 1] : []) { f('box', T.wood, WOOD, u * (wide / 2 + 0.32), 0, 0.24, 0.42, 0.48, 0.4, true); f('box', T.glow, LAMP, u * (wide / 2 + 0.32), 0.62, 0.24, 0.18, 0.18, 0.18); f('box', T.metal, GREY, u * (wide / 2 + 0.32), 0.48, 0.24, 0.05, 0.14, 0.05); }
    },
    bunk(f, colour) { // the long side is at the wall
      for (const h of [0.35, 1.5]) { f('box', T.wood, WOOD, 0, h - 0.12, 0.47, 2.06, 0.14, 0.94, true); f('soft', T.fabric, 0xf7f5ef, 0, h, 0.47, 2, 0.16, 0.86); f('box', T.fabric, colour, 0.3, h + 0.12, 0.47, 1.38, 0.08, 0.9); f('box', T.fabric, 0xffffff, -0.74, h + 0.14, 0.47, 0.4, 0.1, 0.6); }
      for (const u of [-1.02, 1.02]) f('box', T.wood, dim(WOOD, 0.8), u, 0, 0.47, 0.06, 1.95, 0.94); for (const h of [0.5, 0.85, 1.2]) f('box', T.metal, STEEL, 0.75, h, 0.97, 0.4, 0.04, 0.04); f('box', T.glow, LAMP, -0.9, 1.2, 0.06, 0.12, 0.08, 0.08);
    },
    closet(f, wide, wood = WOOD, high = 2.1) { f('box', T.wood, wood, 0, 0, 0.3, wide, high, 0.6, true); const n = Math.round(wide / 0.5); for (let i = 1; i < n; i++) f('box', T.wood, dim(wood, 0.55), i * wide / n - wide / 2, 0.06, 0.301, 0.012, high - 0.12, 0.602); for (let i = 0; i < n; i++) f('box', T.metal, STEEL, (i + 0.85) * wide / n - wide / 2, 0.95, 0.62, 0.02, 0.18, 0.03); },
    shelf(f, wide, high, r, goods = [0xa8483c, 0x3f6a8c, 0x4f7a56, 0xd8c9a0, 0x6d5476]) {
      for (const u of [-1, 1]) f('box', T.wood, WOOD, u * (wide / 2 - 0.02), 0, 0.16, 0.04, high, 0.32); f.solid(0, 0, 0.16, wide, high, 0.32);
      for (let h = 0.08; h < high; h += 0.42) { f('box', T.wood, WOOD, 0, h - 0.03, 0.16, wide, 0.03, 0.32); if (h + 0.36 < high) for (let u = -wide / 2 + 0.08; u < wide / 2 - 0.3;) { const w = 0.14 + r() * 0.3; f('box', T.plain, pick(r, goods), u + w / 2, h, 0.17, w, 0.2 + r() * 0.12, 0.22); u += w + 0.04 + (r() < 0.25 ? 0.2 : 0); } }
    },
    kitchen(f, wide, colour = 0xdfe3e2) {
      f('box', T.plain, colour, 0, 0.08, 0.3, wide, 0.78, 0.58); f('box', T.metal, STEEL, 0, 0.86, 0.31, wide + 0.02, 0.04, 0.64); f.solid(0, 0, 0.31, wide, 0.9, 0.62); f('box', T.plain, colour, 0, 1.45, 0.18, wide, 0.6, 0.34, true);
      f('box', T.metal, 0x30353a, -wide / 4, 0.9, 0.31, 0.8, 0.02, 0.52); for (const u of [-0.18, 0.18]) for (const v of [0.2, 0.44]) f('cyl', T.glow, 0xc0452a, u - wide / 4, 0.915, v, 0.2, 0.01, 0.2); f('box', T.metal, 0x4a5055, wide / 4, 0.875, 0.32, 0.55, 0.03, 0.4); f('box', T.metal, STEEL, wide / 4, 0.9, 0.08, 0.04, 0.26, 0.04); f('box', T.metal, STEEL, wide / 4, 1.13, 0.16, 0.04, 0.03, 0.2);
      f('box', T.plain, 0x22262a, -wide / 4, 0.22, 0.595, 0.62, 0.46, 0.02); f('cyl', T.metal, 0x8a4a3a, -wide / 4 - 0.18, 0.92, 0.2, 0.24, 0.16, 0.24); for (let i = 1; i < wide / 0.6; i++) f('box', T.plain, dim(colour, 0.6), i * 0.6 - wide / 2, 0.12, 0.595, 0.012, 0.7, 0.012);
    },
    fridge(f, colour = 0xdadfe2) { f('box', T.metal, colour, 0, 0, 0.34, 0.75, 1.95, 0.68, true); f('box', T.plain, dim(colour, 0.5), 0, 1.2, 0.685, 0.75, 0.015, 0.012); f('box', T.metal, GREY, -0.3, 0.7, 0.71, 0.03, 0.4, 0.04); f('box', T.metal, GREY, -0.3, 1.3, 0.71, 0.03, 0.4, 0.04); },
    wc(f) { f('box', T.plain, 0xffffff, 0, 0.38, 0.1, 0.42, 0.44, 0.2); f('box', T.plain, 0xffffff, 0, 0, 0.38, 0.26, 0.36, 0.42); f('cyl', T.plain, 0xffffff, 0, 0.34, 0.42, 0.4, 0.07, 0.5); f.solid(0, 0, 0.32, 0.4, 0.42, 0.6); },
    basin(f, wide = 0.7) { f('box', T.wood, 0x8c6f52, 0, 0.35, 0.24, wide, 0.42, 0.44); f('box', T.plain, 0xffffff, 0, 0.77, 0.25, wide + 0.04, 0.1, 0.48); f.solid(0, 0.35, 0.24, wide, 0.52, 0.46); f('box', T.metal, STEEL, 0, 0.87, 0.08, 0.04, 0.16, 0.04); f('box', T.metal, 0xcfe0e6, 0, 1.15, 0.02, wide, 0.75, 0.03); f('box', T.glow, LAMP, 0, 1.94, 0.05, wide * 0.7, 0.05, 0.08); },
    shower(f, wide = 0.95) { f('box', T.plain, 0xffffff, 0, 0, 0.45, wide, 0.08, 0.9); f.pane(GLASS, 0, 0.08, 0.9, wide * 0.5, 1.9, 0.02); f('box', T.metal, STEEL, 0, 1, 0.05, 0.03, 1.1, 0.03); f('cyl', T.metal, STEEL, 0, 2.05, 0.25, 0.24, 0.03, 0.24); f('box', T.metal, STEEL, 0, 2.08, 0.14, 0.03, 0.03, 0.24); },
    tub(f) { f('soft', T.plain, 0xfafafa, 0, 0, 0.4, 1.75, 0.55, 0.8); f('box', T.glow, 0x5d9db8, 0, 0.552, 0.4, 1.45, 0.012, 0.52); f.solid(0, 0, 0.4, 1.75, 0.55, 0.8); f('box', T.metal, STEEL, 0.7, 0.55, 0.12, 0.05, 0.22, 0.05); },
    washer(f) { f('box', T.plain, 0xf1f2f2, 0, 0, 0.32, 0.64, 0.88, 0.62, true); f('cyl', T.metal, 0x3c4348, 0, 0.23, 0.63, 0.42, 0.04, 0.42, false, QUARTER); f('box', T.glow, 0x59c08a, 0.18, 0.78, 0.635, 0.16, 0.04, 0.01); },
    plant(f, r) { f('cyl', T.plain, 0xd9d2c4, 0, 0, 0.3, 0.4, 0.42, 0.4, true); for (let i = 0; i < 5; i++) f('box', T.fabric, pick(r, [0x3f7a45, 0x56914f, 0x2f6239]), Math.cos(i * 1.3) * 0.13, 0.5, 0.3 + Math.sin(i * 1.3) * 0.13, 0.12, 0.75, 0.03, false, 0.35 * Math.sin(i * 1.3), -0.35 * Math.cos(i * 1.3)); },
    picture(f, wide, colour, h = 1.35) { f('box', T.wood, DARK, 0, h, 0.02, wide, wide * 0.66, 0.03); f('box', T.plain, colour, 0, h + 0.04, 0.037, wide - 0.08, wide * 0.66 - 0.08, 0.01); f('box', T.plain, dim(colour, 0.6), 0, h + 0.04, 0.042, wide - 0.08, wide * 0.24, 0.01); },
    rug(f, su, sv, colour) { f('box', T.fabric, colour, 0, 0, 0, su, 0.015, sv); f('box', T.fabric, dim(colour, 1.35), 0, 0.004, 0, su - 0.3, 0.015, sv - 0.3); },
    curtain(f, half, colour) { for (const u of [-1, 1]) f('box', T.fabric, colour, u * (half + 0.12), 0.6, 0.06, 0.28, 1.65, 0.08); },
    panel(f, wide, r) { // a control desk with sloping instruments, as on a bridge
      f('box', T.metal, 0x59636b, 0, 0, 0.4, wide, 0.8, 0.7); f('box', T.metal, 0x3c454c, 0, 0.76, 0.42, wide, 0.06, 0.82, false, 0.18); f('box', T.metal, 0x59636b, 0, 0.8, 0.12, wide, 0.32, 0.2); f.solid(0, 0, 0.42, wide, 0.9, 0.8);
      for (let u = -wide / 2 + 0.45; u < wide / 2 - 0.3; u += 0.8) { f('box', T.plain, 0x111417, u, 0.98, 0.1, 0.66, 0.42, 0.06); f('box', T.glow, pick(r, [0x2f8f6a, 0x3f7fb0, 0x2f6f8f, 0x9a8a3a]), u, 1.01, 0.135, 0.6, 0.36, 0.01); for (let k = 0; k < 3; k++) f('box', T.glow, pick(r, [0xe05038, 0x59c07a, 0xe0b040, 0x70a8d0]), u + (k - 1) * 0.16, 0.845, 0.5, 0.06, 0.02, 0.06, false, 0.18); }
    },
    bar(f, wide, r) { // counter in front, bottles on the wall
      f('box', T.wood, DARK, 0, 0, 1.5, wide, 1.02, 0.5, true); f('box', T.stone, 0xe9e5dc, 0, 1.02, 1.5, wide + 0.12, 0.05, 0.66); f('box', T.glow, 0xffc070, 0, 0.94, 1.77, wide - 0.1, 0.03, 0.02); f('box', T.wood, DARK, 0, 0, 0.2, wide, 0.9, 0.4, true);
      for (const h of [1.25, 1.62]) { f('box', T.wood, DARK, 0, h - 0.03, 0.12, wide, 0.03, 0.24); for (let u = -wide / 2 + 0.12; u < wide / 2 - 0.05; u += 0.16) f('box', T.plain, pick(r, [0x7a2f2a, 0x2f6a45, 0xc89a3a, 0x9fc0cc, 0x3a2f55]), u, h, 0.12, 0.07, 0.24 + r() * 0.07, 0.07); }
      for (let u = -wide / 2 + 0.4; u < wide / 2; u += 0.75) { f('cyl', T.fabric, 0x7a4632, u, 0.72, 2.2, 0.36, 0.08, 0.36); f('box', T.metal, STEEL, u, 0, 2.2, 0.06, 0.72, 0.06); f.solid(u, 0, 2.2, 0.3, 0.8, 0.3); }
    },
    treadmill(f) { f('box', T.plain, BLACK, 0, 0.05, 0.95, 0.75, 0.16, 1.7, true); f('box', T.fabric, 0x33373b, 0, 0.21, 0.95, 0.52, 0.01, 1.5); for (const u of [-0.36, 0.36]) f('box', T.metal, STEEL, u, 0.2, 0.2, 0.06, 1.1, 0.06); f('box', T.plain, BLACK, 0, 1.2, 0.2, 0.78, 0.3, 0.1); f('box', T.glow, 0x5fb0d0, 0, 1.26, 0.255, 0.4, 0.18, 0.01); },
    weights(f, r) { for (const h of [0.35, 0.75, 1.1]) { f('box', T.metal, 0x3a3f44, 0, h, 0.25, 1.8, 0.05, 0.4); for (let u = -0.75; u < 0.8; u += 0.3) { f('box', T.metal, BLACK, u, h + 0.05, 0.25, 0.16, 0.16, 0.3); } } for (const u of [-0.88, 0.88]) f('box', T.metal, 0x3a3f44, u, 0, 0.25, 0.06, 1.2, 0.4); f.solid(0, 0, 0.25, 1.8, 1.2, 0.4); },
    bench(f, wide = 1.4, colour = 0x9a3b30) { f('soft', T.fabric, colour, 0, 0.38, 0.25, wide, 0.12, 0.4); for (const u of [-0.4, 0.4]) f('box', T.metal, BLACK, u * wide, 0, 0.25, 0.06, 0.38, 0.36); f.solid(0, 0.3, 0.25, wide, 0.2, 0.4); },
    lounger(f, colour = 0xe9e2d2) { f('soft', T.fabric, colour, 0, 0.24, 1.25, 0.68, 0.12, 1.3); f('soft', T.fabric, colour, 0, 0.42, 0.36, 0.68, 0.12, 0.8, false, 0.75); f('box', T.wood, WOOD, 0, 0.14, 1, 0.66, 0.08, 1.8); for (const v of [0.3, 1.7]) f('box', T.wood, WOOD, 0, 0, v, 0.6, 0.14, 0.08); f.solid(0, 0.1, 1.05, 0.66, 0.28, 1.7); },
    crates(f, r, n = 3, size = 0.7) { for (let i = 0; i < n; i++) { const w = size * (0.8 + r() * 0.4), u = (i - (n - 1) / 2) * (size * 1.25), h = size * (0.7 + r() * 0.5); f('box', T.wood, pick(r, [0xb7905c, 0xa88458, 0xc6a26e]), u, 0, size * 0.65, w, h, w, true); f('box', T.wood, 0x8a6a42, u, h * 0.45, size * 0.65, w + 0.03, h * 0.12, w + 0.03); } },
    lockers(f, n, colour = 0x7f95a3) { f('box', T.metal, colour, 0, 0, 0.25, n * 0.42, 1.9, 0.5, true); for (let i = 0; i < n; i++) { const u = (i + 0.5 - n / 2) * 0.42; f('box', T.metal, dim(colour, 1.12), u, 0.08, 0.505, 0.38, 1.76, 0.012); f('box', T.metal, BLACK, u + 0.13, 0.95, 0.52, 0.03, 0.12, 0.02); } },
  };

  // ---- Moving things. The front looks to +z like the cars; the origin is on the ground, for a boat on the water line ----
  const GLOSS = W.LAYERS.length, MIRROR = GLOSS + 1; // the two materials that graphics.js adds after those of World
  function driver(f, h, v, shirt, hat) {
    f('box', T.fabric, shirt, 0, h, v, 0.42, 0.55, 0.24); f('ball', T.plain, 0xd9a27c, 0, h + 0.58, v, 0.22, 0.26, 0.24); f('cyl', T.plain, hat, 0, h + 0.76, v, 0.27, 0.1, 0.29);
    for (const u of [-1, 1]) { f('box', T.fabric, shirt, u * 0.24, h + 0.24, v + 0.2, 0.1, 0.1, 0.45); f('box', T.fabric, 0x2d3a4c, u * 0.12, h - 0.06, v + 0.24, 0.15, 0.14, 0.5); }
  }
  function forklift(colour = 0xf0a81c, manned = true) {
    const s = sheet(), f = at(s, 0, 0, 0);
    f('box', GLOSS, colour, 0, 0.28, -0.2, 1.04, 0.42, 1.5); f('box', GLOSS, colour, 0, 0.7, -0.66, 1, 0.26, 0.62); f('box', T.metal, BLACK, 0, 0.3, -1.08, 1.08, 0.72, 0.36); f('box', T.metal, BLACK, 0, 0.62, 0.15, 0.96, 0.05, 0.8);
    for (const u of [-0.47, 0.47]) {
      f('cyl', T.plain, 0x17181a, u, 0.2, 0.5, 0.62, 0.24, 0.62, false, 0, QUARTER); f('cyl', T.metal, 0xd5d8da, u * 1.08, 0.21, 0.5, 0.3, 0.22, 0.3, false, 0, QUARTER); f('cyl', T.plain, 0x17181a, u, 0.14, -0.86, 0.48, 0.2, 0.48, false, 0, QUARTER);
      f('box', T.metal, BLACK, u, 0.7, 0.42, 0.07, 1.42, 0.07, false, -0.12); f('box', T.metal, BLACK, u, 0.94, -0.88, 0.07, 1.2, 0.07);
      f('box', T.metal, 0x33383c, u * 0.7, 0.12, 0.84, 0.1, 2.15, 0.16); f('box', T.metal, 0x8a9096, u * 0.52, 0.2, 0.86, 0.06, 1.95, 0.1); f('box', T.metal, 0x55595d, u * 0.62, 0.07, 1.5, 0.13, 0.05, 1.1); f('box', T.glow, 0xfff3c4, u * 0.86, 1.75, 0.56, 0.12, 0.1, 0.07);
    }
    for (const h of [0.2, 1.2, 2.2]) f('box', T.metal, 0x33383c, 0, h, 0.84, 0.76, 0.09, 0.08); f('frame', T.metal, 0x55595d, 0, 0.12, 0.97, 0.98, 0.95, 0.06); for (const u of [-0.24, 0, 0.24]) f('box', T.metal, 0x55595d, u, 0.12, 0.97, 0.04, 0.92, 0.04);
    for (let v = -0.88; v < 0.4; v += 0.24) f('box', T.metal, BLACK, 0, 2.12, v, 0.98, 0.04, 0.07); for (const u of [-0.47, 0.47]) f('box', T.metal, BLACK, u, 2.1, -0.26, 0.07, 0.07, 1.3);
    f('box', T.fabric, 0x26282b, 0, 0.94, -0.42, 0.5, 0.12, 0.48); f('box', T.fabric, 0x26282b, 0, 1, -0.66, 0.48, 0.5, 0.1); f('box', T.metal, BLACK, 0, 0.66, 0.24, 0.06, 0.6, 0.06, false, -0.4); f('cyl', T.plain, BLACK, 0, 1.2, 0.08, 0.36, 0.03, 0.36, false, 0.5);
    f('cyl', T.glow, 0xff8a1c, 0.3, 2.17, -0.7, 0.12, 0.14, 0.12); if (manned) driver(f, 1.08, -0.44, 0xe0622a, 0xf5d13a);
    return s.bricks;
  }
  // Hull plating between two outlines [[x, z], ...] at the heights lo and hi; inner is any point inside
  function plates(s, tex, colour, low, high, lo, hi, inner, thick = 0.25, solid = true) {
    for (let i = 0; i + 1 < low.length; i++) {
      const [a, b, c, d] = [low[i], low[i + 1], high[i], high[i + 1]], mid = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], under = mid(a, b), over = mid(c, d), centre = mid(under, over);
      const dx = (b[0] - a[0] + d[0] - c[0]) / 2, dz = (b[1] - a[1] + d[1] - c[1]) / 2, long = Math.max(Math.hypot(b[0] - a[0], b[1] - a[1]), Math.hypot(d[0] - c[0], d[1] - c[1])), yaw = Math.atan2(-dz, dx), out = [Math.sin(yaw), Math.cos(yaw)];
      const lean = (over[0] - under[0]) * out[0] + (over[1] - under[1]) * out[1], sign = (centre[0] - inner[0]) * out[0] + (centre[1] - inner[1]) * out[1] > 0 ? 1 : -1, back = -sign * thick / 2, high1 = Math.hypot(hi - lo, lean) + 0.05;
      s.bricks.push(['box', tex, colour, centre[0] + out[0] * back, (lo + hi) / 2, centre[1] + out[1] * back, long + thick * 1.2, high1, thick, Math.atan2(lean, hi - lo), yaw, 0]);
      if (!solid) continue;
      const n = Math.max(1, Math.ceil(Math.abs(lean) / 0.35));
      for (let k = 0; k < n; k++) { const t = (k + 0.5) / n; s.solid(under[0] + (over[0] - under[0]) * t + out[0] * back, lo + (hi - lo) * k / n, under[1] + (over[1] - under[1]) * t + out[1] * back, long + thick, (hi - lo) / n, thick, yaw); }
    }
  }
  function speedboat(colour = 0xe9edf0, manned = true) {
    const s = sheet(), f = at(s, 0, 0, 0), TRIM = 0xf3efe6, z = [-3.3, 0.4, 1.9, 2.9, 3.7], deck = [1.2, 1.24, 1.04, 0.62, 0.06], chine = [1.02, 1.04, 0.8, 0.4, 0.03], line = (w, side, pull = 0) => w.map((v, i) => [side * v, z[i] - (i > 1 ? pull * (i - 1) / 3 : 0)]);
    for (const side of [-1, 1]) {
      plates(s, GLOSS, colour, line(chine, side, 0.35), line(deck, side), 0, 0.72, [0, 0], 0.05, false); plates(s, GLOSS, 0xf2f2ee, line([0, 0, 0, 0, 0], side, 0.7), line(chine, side, 0.35), -0.42, 0.02, [0, 0], 0.05, false);
      plates(s, T.metal, STEEL, line(deck.map(v => v + 0.03), side), line(deck.map(v => v + 0.03), side), 0.68, 0.76, [0, 0], 0.05, false);
      const top = [[1.1, 0.9], [0.92, 2], [0.5, 3], [0.05, 3.65]]; for (let i = 0; i < 3; i++) beam(s, T.metal, 0xe2e6e8, [side * top[i][0], 1.12, top[i][1]], [side * top[i + 1][0], 1.12, top[i + 1][1]], 0.035, false); for (const [w, v] of top) f('box', T.metal, 0xe2e6e8, side * w, 0.74, v, 0.03, 0.4, 0.03);
      f('box', MIRROR, 0x18242b, side * 0.76, 0.9, 1.55, 0.03, 0.2, 1); f('box', MIRROR, 0x86a5b0, side * 0.98, 0.78, 0.52, 0.03, 0.42, 0.9, false, 0); f('box', T.fabric, 0xe8dcc4, side * 1.1, 0.42, -1.4, 0.14, 0.3, 3.4);
      f('box', T.metal, STEEL, side * 1.12, 0.76, -2.6, 0.05, 0.06, 0.24); f('box', T.glow, side < 0 ? 0x40d060 : 0xe03028, side * 0.42, 0.84, 3.02, 0.08, 0.07, 0.12); f('cyl', T.fabric, 0x2d3a4c, side * 1.24, 0.12, -1.2, 0.16, 0.5, 0.16);
      f('box', GLOSS, 0x23282d, side * 0.45, 0.5, -3.62, 0.46, 0.62, 0.6); f('box', GLOSS, colour, side * 0.45, 0.86, -3.62, 0.48, 0.1, 0.62); f('box', T.metal, 0x8f979d, side * 0.45, -0.62, -3.6, 0.16, 1.15, 0.3); f('cyl', T.metal, 0xc9a24a, side * 0.45, -0.62, -3.82, 0.36, 0.05, 0.36, false, QUARTER);
      const u = side * 0.52; f('soft', T.fabric, TRIM, u, 0.44, -0.62, 0.58, 0.16, 0.56); f('soft', T.fabric, TRIM, u, 0.54, -0.92, 0.56, 0.62, 0.14); f('box', T.fabric, colour, u, 0.7, -0.84, 0.3, 0.36, 0.02); f('cyl', T.metal, STEEL, u, 0.06, -0.62, 0.14, 0.4, 0.14);
      f('box', T.fabric, TRIM, side * 0.42, 0.36, 1.6, 0.8, 0.14, 1.7); f('box', T.fabric, 0x7fa3b8, side * 0.36, 0.5, 2.2, 0.5, 0.12, 0.3);
    }
    f('box', T.wood, 0xb98d5c, 0, 0.02, -1.2, 2.1, 0.05, 4.2); f('box', T.wood, 0xb98d5c, 0, 0.18, 1.6, 1.5, 0.05, 1.9); f('box', GLOSS, colour, 0, 0.04, -3.28, 2.3, 0.7, 0.08); f('box', T.wood, 0xb98d5c, 0, 0.05, -3.85, 0.3, 0.06, 0.5);
    for (const [v, w] of [[1.15, 2.1], [1.65, 1.95], [2.15, 1.65], [2.65, 1.3], [3.1, 0.85], [3.4, 0.45]]) f('box', GLOSS, 0xf2f2ee, 0, 0.7, v, w, 0.06, 0.55); f('box', GLOSS, 0xf2f2ee, 0, 0.74, 1.55, 1.5, 0.42, 1.2); f('box', GLOSS, 0xf2f2ee, 0, 0.74, 2.3, 1.3, 0.2, 0.7); f('box', MIRROR, 0x18242b, 0, 1.165, 1.6, 0.55, 0.02, 0.55); f('box', T.plain, 0x15171a, 0.3, 0.1, 0.92, 0.75, 0.95, 0.03);
    f('box', GLOSS, 0xf2f2ee, -0.5, 0.06, 0.55, 0.85, 0.86, 0.5); f('box', T.plain, 0x1b1e22, -0.5, 0.88, 0.36, 0.8, 0.22, 0.12, false, -0.5); for (const u of [-0.72, -0.5, -0.28]) f('box', T.glow, 0x5fc0d8, u, 0.95, 0.3, 0.14, 0.12, 0.02, false, -0.5); f('cyl', T.plain, 0x1b1e22, -0.5, 0.86, 0.14, 0.38, 0.035, 0.38, false, 1.1); f('box', T.metal, 0xd8443a, -0.02, 0.92, 0.3, 0.05, 0.22, 0.05);
    f('box', MIRROR, 0x86a5b0, 0, 0.98, 0.9, 1.75, 0.52, 0.03, false, -0.55); f('frame', T.metal, 0xe2e6e8, 0, 0.97, 0.9, 1.82, 0.56, 0.05, false, -0.55);
    f('soft', T.fabric, TRIM, 0, 0.08, -2.72, 2, 0.4, 0.66); f('soft', T.fabric, TRIM, 0, 0.4, -3.06, 2, 0.45, 0.16); f('box', T.metal, STEEL, 0, 0.76, 3.5, 0.12, 0.05, 0.5); f('box', T.metal, STEEL, 0.62, 0.8, -3.2, 0.03, 0.9, 0.03); f('box', T.fabric, 0xffffff, 0.62, 1.45, -3.42, 0.02, 0.24, 0.4);
    if (manned) driver(f.sub(-0.52, 0), 0.66, -0.68, 0x2b6cb0, 0xf4f4f4);
    return s.bricks;
  }
  const stand = (s, rows, x, y, z, yaw) => { const c = Math.cos(yaw), n = Math.sin(yaw); for (const [shape, tex, colour, a, h, b, sx, sy, sz, rx, ry, rz] of rows) s.bricks.push([shape, tex, colour, x + a * c + b * n, y + h, z - a * n + b * c, sx, sy, sz, rx, ry + yaw, rz]); };

  // ---- Containers. f stands in the middle of the floor, the long side runs along u ----
  const CW = 2.44, CH = 2.59, LONG = 12.19, SHORT = 6.06, STEP = 2.6, PAINT = [0xb5382c, 0x2c5f8f, 0x3a7a4c, 0xd9822b, 0xdedacb, 0x74352e, 0x1f7f86, 0x8d9499];
  function container(f, long, colour, ribbed = true, doors = 0) {
    const shade = dim(colour, 0.8), n = Math.round(long / 1.5);
    f('box', T.metal, colour, 0, 0.01, 0, long - 0.02, CH - 0.03, CW);
    if (ribbed) { for (let i = 1; i < n; i++) f('box', T.metal, shade, i * long / n - long / 2, 0.14, 0, 0.55, CH - 0.13, CW + 0.05); for (const u of [-1, 1]) f('box', T.metal, colour, u * (long / 2 - 0.08), 0, 0, 0.17, CH, CW + 0.07); }
    if (doors) { for (const v of [-0.85, -0.35, 0.35, 0.85]) f('box', T.metal, 0xc9cdd0, doors * (long / 2 + 0.02), 0.1, v, 0.05, CH - 0.2, 0.05); f('box', T.metal, BLACK, doors * long / 2, 0.08, 0, 0.03, CH - 0.16, 0.04); }
  }
  function open(f, long, colour, ends = [true, true], doors = true, loaded = 0, r = rng(1)) {
    const shade = dim(colour, 0.8), n = Math.round(long / 1.5);
    f('box', T.wood, 0x8a6a48, 0, 0, 0, long, 0.14, CW, true); f('box', T.metal, colour, 0, CH - 0.1, 0, long, 0.1, CW, true);
    for (const v of [-1, 1]) { f('box', T.metal, colour, 0, 0.14, v * (CW / 2 - 0.03), long, CH - 0.24, 0.06, true); for (let i = 1; i < n; i++) f('box', T.metal, shade, i * long / n - long / 2, 0.14, v * (CW / 2 + 0.01), 0.55, CH - 0.24, 0.04); }
    [-1, 1].forEach((u, i) => {
      f('box', T.metal, colour, u * (long / 2 - 0.06), CH - 0.22, 0, 0.13, 0.22, CW + 0.05); for (const v of [-1, 1]) f('box', T.metal, colour, u * (long / 2 - 0.06), 0, v * (CW / 2 - 0.02), 0.13, CH, 0.11);
      if (!ends[i]) f('box', T.metal, colour, u * (long / 2 - 0.03), 0.14, 0, 0.06, CH - 0.24, CW, true);
      else if (doors) for (const v of [-1, 1]) { f('box', T.metal, shade, u * (long / 2 - 0.6), 0.1, v * (CW / 2 + 0.09), 1.2, CH - 0.2, 0.06, true); f('box', T.metal, 0xc9cdd0, u * (long / 2 - 0.8), 0.1, v * (CW / 2 + 0.14), 0.05, CH - 0.2, 0.04); }
    });
    for (let i = 0; i < loaded; i++) { const w = 0.7 + r() * 0.35, h = 0.6 + r() * 0.9, u = -long / 2 + 0.7 + i * 1.15, side = i % 2 ? 1 : -1; f('box', T.wood, pick(r, [0xb7905c, 0xa88458, 0xc6a26e]), u, 0.14, side * 0.62, w, h, w, true); f('box', T.wood, 0x7c5d3a, u, 0.14 + h * 0.42, side * 0.62, w + 0.03, 0.1, w + 0.03); }
  }
  // A block of stacks: columns[i][j] = { n: how many high, paint: [...], short }, along x and along z. free: { 'i,j': [ends, loaded] } leaves an open container at the bottom
  function plan(seed, nx, nz, high) { const r = rng(seed); return Array.from({ length: nx }, () => Array.from({ length: nz }, () => ({ n: high(r), short: r() < 0.3, paint: Array.from({ length: 5 }, () => pick(r, PAINT)) }))); }
  const slot = (i, x0) => x0 + LONG / 2 + i * (LONG + 0.5);
  function stack(s, cols, x0, y, z0, free = {}, ribbed = true) {
    cols.forEach((line, i) => line.forEach((c, j) => {
      const x = slot(i, x0), z = z0 + CW / 2 + j * STEP, hole = free[`${i},${j}`], first = hole ? 1 : 0, beside = Math.min(line[j - 1]?.n ?? 0, line[j + 1]?.n ?? 0);
      if (hole) open(at(s, x, y, z), LONG, c.paint[0], hole[0], false, hole[1], rng(i * 7 + j + 3));
      if (c.n > first) s.solid(x, y + first * CH, z, LONG, (c.n - first) * CH, CW + 0.05);
      for (let k = first; k < c.n; k++) {
        const seen = ribbed && (k >= beside || k === c.n - 1), doors = (cols[i + 1]?.[j].n ?? 0) <= k ? 1 : (cols[i - 1]?.[j].n ?? 0) <= k ? -1 : 0;
        if (c.short) for (const u of [-1, 1]) container(at(s, x + u * (LONG - SHORT) / 2, y + k * CH, z), SHORT, c.paint[(k + u + 5) % 5], seen, doors === u ? u : 0);
        else container(at(s, x, y + k * CH, z), LONG, c.paint[k], seen, doors);
      }
    }));
  }
  const stackFar = (s, cols, x0, y, z0) => cols.forEach((line, i) => line.forEach((c, j) => { if (c.n) s.add('box', T.metal, c.paint[c.n - 1], slot(i, x0), y + 0.1, z0 + CW / 2 + j * STEP, LONG - 0.4, c.n * CH - 0.35, CW - 0.2); }));

  // ---- Quay and yard ----
  const { x0: WEST, x1: EAST, z0: NORTH } = HARBOUR, TOP = 0.05, RAILS = [399, 417], CRANES = [-45, 0];
  const between = (x0, x1, y0, y1, z0, z1, near, make, indoor) => chunk((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2, near, make, indoor);
  for (let x0 = WEST; x0 < EAST; x0 += 80) {
    const x1 = x0 + 80, mid = x0 + 40, inside = x => x > x0 && x <= x1;
    between(x0, x1, -4, 1, NORTH, COAST, Infinity, () => {
      const s = sheet(), white = 0xeeeae0;
      s.add('box', T.asphalt, 0xc9c7c2, mid, TOP - 0.25, (NORTH + 394) / 2, 80, 0.25, 394 - NORTH); s.add('box', T.concrete, 0xb9b5ab, mid, TOP - 0.25, (394 + COAST) / 2, 80, 0.25, COAST - 394);
      s.block(T.concrete, 0x9c978c, mid, -4, COAST - 0.4, 80, 4.03, 0.8); if (x0 === WEST) s.block(T.concrete, 0x9c978c, WEST - 0.2, -4, 407, 0.4, 4.3, 26);
      for (const z of RAILS) { s.mark(T.metal, 0x6d6a66, mid, TOP, z, 80, 0.03, 0.14); for (const d of [-0.5, 0.5]) s.mark(T.paint, 0xd8b32a, mid, TOP, z + d, 80, 0.01, 0.08); }
      for (const z of [394.5, 408]) s.mark(T.paint, white, mid, TOP, z, 80, 0.01, 0.15);
      for (const [a, b] of [[WEST + 4, 44], [56, EAST - 4]]) for (let x = Math.max(a, x0); x + 3 <= Math.min(b, x1); x += 6) for (const z of x < 44 ? [362, 388] : [388]) s.mark(T.paint, white, x + 1.5, TOP, z, 3, 0.01, 0.12);
      if (inside(50)) {
        s.add('box', T.asphalt, 0xffffff, 50, TOP - 0.2, 322, 7, 0.2, 20.2); for (const x of [46.7, 53.3]) s.mark(T.paint, white, x, TOP, 353, 0.12, 0.01, 82); for (let z = 314; z < 392; z += 6) s.mark(T.paint, white, 50, TOP, z, 0.12, 0.01, 3);
        s.mark(T.paint, white, 50, TOP, 335.6, 6.4, 0.01, 0.4);
      }
      return s;
    });
    between(x0, x1, -2, 25, NORTH, COAST, 170, () => {
      const s = sheet();
      for (let x = Math.ceil(x0 / 12) * 12; x < x1; x += 12) { s.pole(T.metal, 0x2f3336, x, TOP, 418.9, 0.42, 0.55); s.add('cyl', T.metal, YELLOW, x, TOP + 0.5, 418.9, 0.62, 0.14, 0.62); }
      for (let x = x0 + 5; x < x1; x += 10) { s.block(T.plain, 0x1b1c1e, x, -2.2, COAST + 0.22, 1.1, 2, 0.45); for (const d of [-0.62, 0.62]) s.add('box', T.metal, GREY, x + d, -2.3, COAST + 0.12, 0.08, 2.2, 0.2); }
      for (let x = x0 + 2; x < x1; x += 4) if (Math.abs(x - 56) > 2.5 && Math.abs(x - 120) > 2.5) { s.block(T.concrete, YELLOW, x, TOP, 419.75, 2, 0.22, 0.3); s.block(T.concrete, 0x2a2c2e, x + 2, TOP, 419.75, 2, 0.22, 0.3); }
      const net = (a, b, z, alongX) => { const mid = (a + b) / 2, long = b - a; for (let h = 0.3; h < 2.4; h += 0.4) s.add('box', T.metal, 0x8f979b, alongX ? mid : z, h, alongX ? z : mid, alongX ? long : 0.03, 0.03, alongX ? 0.03 : long); s.solid(alongX ? mid : z, 0, alongX ? z : mid, alongX ? long : 0.08, 2.4, alongX ? 0.08 : long); for (let v = a; v <= b + 0.1; v += (b - a) / Math.round((b - a) / 5)) s.add('box', T.metal, 0x70777b, alongX ? v : z, 0, alongX ? z : v, 0.09, 2.5, 0.09); };
      for (const [a, b] of [[WEST, 43], [60, EAST]]) if (Math.min(b, x1) > Math.max(a, x0)) net(Math.max(a, x0), Math.min(b, x1), NORTH + 0.2, true);
      if (x0 === WEST) net(NORTH, 394, WEST + 0.2, false); if (x1 === EAST) net(NORTH, 414, EAST - 0.2, false);
      for (const x of [-111, -67, -23, 21, 88, 150]) if (inside(x)) {
        s.block(T.concrete, 0x9c978c, x, 0, 396.6, 1.2, 0.8, 1.2); s.pole(T.metal, 0xaeb4b8, x, 0.8, 396.6, 0.42, 24); s.add('box', T.metal, GREY, x, 24.4, 396.6, 3.4, 0.16, 1.4);
        for (const u of [-1.3, 0, 1.3]) for (const v of [-0.9, 0.9]) { s.add('box', T.metal, GREY, x + u, 24.3, 396.6 + v, 0.8, 0.5, 0.25, v > 0 ? 0.7 : -0.7); s.add('box', T.glow, 0xfff4d8, x + u, 24.32, 396.6 + v * 1.13, 0.68, 0.4, 0.05, v > 0 ? 0.7 : -0.7); }
      }
      return s;
    });
  }
  // The gate, the guard's booth and the small office
  const gate = between(43, 77, 0, 5, 326, 346, 170, () => {
    const s = sheet(), f = at(s, 50, 0, NORTH);
    for (const u of [-7, 10]) f('box', T.brick, 0xb9a48c, u, 0, 0.2, 0.7, 2.8, 0.7, true);
    f('box', T.metal, 0x274c77, 1.5, 5, 0.2, 17.6, 1, 0.3, true); for (const u of [-7, 10]) f('box', T.metal, GREY, u, 2.8, 0.2, 0.25, 2.4, 0.25, true); for (let i = 0; i < 9; i++) f('box', T.plain, 0xf2f2ee, i * 1.1 - 2.9, 5.3, 0.36, 0.7, 0.42, 0.03);
    for (const [u, side, up] of [[-3.9, 1, 1.25], [3.9, -1, 0]]) { f('box', T.metal, YELLOW, u, 0, 1, 0.4, 1.15, 0.4, true); const n = 6, c = Math.cos(up), v = Math.sin(up); for (let i = 0; i < n; i++) { const d = 0.35 + i * 0.6; f('box', T.plain, i % 2 ? 0xf6f3ea : 0xc92f25, u + side * d * c, 0.92 + d * v, 1.3, 0.6, 0.1, 0.07, false, 0, side * up); if (!up) f.solid(u + side * d, 0.92, 1.3, 0.6, 0.1, 0.07); } }
    // booth
    const x = 57, z = 330; floor(s, T.tile, 0xcfcac0, [x - 1.4, x + 1.4, z - 1.4, z + 1.4], 0.16, [], { ceiling: false });
    for (const [a, side] of [[true, -1], [true, 1], [false, -1], [false, 1]]) wall(s, a, (a ? z : x) + side * 1.3, a ? x - 1.4 : z - 1.3, a ? x + 1.4 : z + 1.3, 0.16, 2.4, [!a && side > 0 ? door(z, 0.5, 2.05) : win(a ? x : z, 0.9, !a && side < 0, 0.95, 2)], 0.12, T.paint, 0xf0ede4);
    s.block(T.metal, 0x274c77, x, 2.56, z, 3.4, 0.16, 3.4); const b = at(s, x - 1.22, 0.16, z, 1); b('box', T.wood, WOOD, 0, 0.72, 0.3, 2.2, 0.05, 0.6, true); kit.screen(b.sub(0.5, 0.1), 0.5, 0.8); b('box', T.plain, 0xfbfaf4, -0.3, 0.77, 0.3, 0.3, 0.02, 0.22); kit.chair(b.sub(0, 1.1, 2)); lamp(s, x, 0.1, z, 0.5, 0.5);
    // office shell, 64..76 x 336..344
    floor(s, T.tile, 0xc8c2b6, [64, 76, 336, 344], 0.12, [], { ceiling: false });
    wall(s, true, 336.1, 64, 76, 0.12, 2.9, [win(66), win(69), win(72), win(74.6)], 0.2, T.plaster, 0xe9e4d8); wall(s, true, 343.9, 64, 76, 0.12, 2.9, [win(66, 0.7, true), door(69.2, 0.7, 2.15), win(72), win(74.4)], 0.2, T.plaster, 0xe9e4d8);
    wall(s, false, 64.1, 336.2, 343.8, 0.12, 2.9, [door(340, 0.6)], 0.2, T.plaster, 0xe9e4d8); wall(s, false, 75.9, 336.2, 343.8, 0.12, 2.9, [win(338), win(342, 0.55, true)], 0.2, T.plaster, 0xe9e4d8);
    s.block(T.roof, 0x6d5a50, 70, 3.02, 340, 12.8, 0.2, 8.8); s.add('box', T.plain, 0xeeece6, 70, 3, 340, 11.7, 0.02, 7.7); s.add('box', T.metal, 0x274c77, 70, 3.22, 344.1, 6, 0.8, 0.12); for (let i = 0; i < 5; i++) s.add('box', T.glow, 0xffffff, 68.2 + i * 0.9, 3.42, 344.18, 0.5, 0.4, 0.02); s.block(T.metal, 0xc7cccf, 73.5, 3.22, 338, 1.4, 1, 1);
    return s;
  });
  indoors(64, 76, 336, 344, 0, 3); indoors(55.7, 58.3, 328.7, 331.3, 0.1, 2.56);
  between(64, 76, 0, 3, 336, 344, 45, () => {
    const s = sheet(), r = rng(71), y = 0.12, n = x => at(s, x, y, 336.2, 0), b = x => at(s, x, y, 343.8, 2);
    wall(s, false, 71, 336.2, 343.8, y, 2.88, [door(341.4)], 0.12, T.plaster, 0xf1eee6);
    kit.desk(n(66)); kit.desk(n(68.6), 1.5); kit.closet(b(65).sub(0, 0), 1.2, 0x8a9aa5); kit.sofa(at(s, 70.9, y, 337.6, 3), 1.8, 0x5d7f8f); kit.low(at(s, 69.3, y, 339.9), 0.9, 0.5); kit.plant(at(s, 70.5, y, 343.7, 2), r); kit.picture(at(s, 70.94, y, 339.4, 3), 1, 0x7ea3b5); kit.shelf(at(s, 64.2, y, 337.4, 1), 1.4, 2, r);
    kit.table(at(s, 73.4, y, 338.6), 2.2, 1, 3, WOOD, 0x4d6b57); kit.kitchen(b(73.2).sub(0, 0), 2, 0xdfe3e2); kit.fridge(b(75.2)); kit.screen(at(s, 71.06, y, 338.4, 1), 1.2, 1.2); kit.plant(n(75.3), r);
    for (const x of [66, 69, 73.5]) lamp(s, x, 0.18, 340, 1.2, 0.3);
    return s;
  }, true);

  // The warehouse, 95..135 x 340..366: open doors to the south and west, two holes in the roof
  const HALL = { x0: 95, x1: 135, z0: 340, z1: 366, h: 9 }, hall = between(95, 135, 0, 10, 340, 366, 170, () => {
    const s = sheet(), { x0, x1, z0, z1, h } = HALL, gap = (at, half, hi = 5.2) => ({ at, half, lo: 0, hi }), high = at => ({ at, half: 1.6, lo: 6.2, hi: 7.4, glass: true }), blue = 0x8fa9b8;
    floor(s, T.concrete, 0xb3aea4, [x0, x1, z0, z1], 0.07, [], { ceiling: false, thick: 0.1 });
    wall(s, true, z1, x0, x1, 0.07, h, [gap(104, 2.6), high(110), high(115), high(120), gap(126, 2.6)], 0.2, T.metal, blue); wall(s, true, z0, x0, x1, 0.07, h, [door(97.4), ...[101, 107, 113, 119, 125, 131].map(high)], 0.2, T.metal, blue);
    wall(s, false, x0, z0, z1, 0.07, h, [high(344), high(350), gap(361, 2.6)], 0.2, T.metal, blue); wall(s, false, x1, z0, z1, 0.07, h, [high(346), high(353), high(360)], 0.2, T.metal, blue);
    floor(s, T.metal, 0x75838c, [x0 - 0.4, x1 + 0.4, z0 - 0.4, z1 + 0.4], h + 0.3, [[107, 110, 359, 362], [120, 123, 359, 362]], { ceiling: false, thick: 0.23 }); for (const x of [108.5, 121.5]) for (const [a, b, w, l] of [[0, 1.6, 3.4, 0.2], [0, -1.6, 3.4, 0.2], [1.6, 0, 0.2, 3.4], [-1.6, 0, 0.2, 3.4]]) s.block(T.metal, 0xdfe3e5, x + a, h + 0.3, 360.5 + b, w, 0.5, l);
    for (let x = x0 + 2; x < x1; x += 2.5) if (Math.abs(x - 104) > 3 && Math.abs(x - 126) > 3) { s.add('box', T.metal, dim(blue, 0.85), x, 0.07, z1 + 0.12, 0.3, h, 0.06); s.add('box', T.metal, dim(blue, 0.85), x, 0.07, z0 - 0.12, 0.3, h, 0.06); }
    for (const [x, z, w, l] of [[104, z1 + 0.14, 5.4, 0.08], [126, z1 + 0.14, 5.4, 0.08], [x0 - 0.14, 361, 0.08, 5.4]]) s.add('box', T.metal, YELLOW, x, 5.25, z, w, 0.35, l);
    for (const x of [x0 + 8, x0 + 16, x0 + 24, x0 + 32]) { s.block(T.metal, 0x5b666d, x, h - 0.45, (z0 + z1) / 2, 0.25, 0.45, z1 - z0 - 0.2); for (const z of [z0 + 0.25, z1 - 0.25]) s.block(T.metal, 0x5b666d, x, 0.07, z, 0.3, h - 0.5, 0.3); }
    return s;
  });
  indoors(HALL.x0, HALL.x1, HALL.z0, HALL.z1, 0, HALL.h + 0.15);
  const RACKS = [343.5, 348.6, 353.7];
  between(95, 135, 0, 9, 340, 366, 60, () => {
    const s = sheet(), r = rng(402), y = 0.07, wrap = [0xc6a26e, 0xb7905c, 0x5f86a3, 0xd9d4c6, 0x9a4b3c, 0x6f8f62];
    for (const z of RACKS) {
      for (let i = 0; i <= 10; i++) for (const d of [-0.5, 0.5]) s.block(T.metal, 0x2c5f8f, 101 + i * 2.8, y, z + d, 0.1, 7.4, 0.1);
      for (let k = 1; k < 4; k++) for (const d of [-0.5, 0.5]) s.block(T.metal, 0xd9742a, 115, y + k * 2 - 0.12, z + d, 28, 0.12, 0.06);
      for (let i = 0; i < 10; i++) for (let k = 0; k < 4; k++) for (const d of [-0.68, 0.68]) {
        if (r() < 0.38) continue; // room to fly through
        const x = 102.4 + i * 2.8 + d, h = 0.7 + r() * 0.8, p = y + k * 2; s.add('box', T.wood, 0xa88458, x, p, z, 1.2, 0.13, 1); s.add('box', T.plain, pick(r, wrap), x, p + 0.13, z, 1.1, h, 0.94); s.solid(x, p, z, 1.2, h + 0.13, 1);
      }
    }
    kit.crates(at(s, 131.5, y, 340.2), r, 3, 0.9); kit.crates(at(s, 134.8, y, 357.5, 3), r, 3, 1); kit.desk(at(s, 134.8, y, 363.6, 3), 1.5); kit.lockers(at(s, 95.2, y, 345, 1), 6); kit.bench(at(s, 96.4, y, 345, 1), 2);
    stand(s, forklift(0xf0a81c, false), 118.5, y, 362.5, 2.2); for (let i = 0; i < 3; i++) { s.block(T.wood, 0xa88458, 113.5, y + i * 0.15, 363.6, 1.2, 0.13, 1); }
    for (let x = 100; x < 134; x += 8) for (const z of [346, 351.2, 360]) { s.add('box', T.glow, LAMP, x + 1, HALL.h - 0.9, z, 1.6, 0.08, 0.3); }
    return s;
  }, true);

  // Stacks: eight blocks of 3 x 6, with lanes between them
  const XS = [-130, -86, -42, 2], ZS = [342.2, 366.2], HOLES = { 0: { '0,1': [[true, false], 5], '2,4': [[false, true], 0] }, 3: { '0,2': [[true, true], 0], '1,2': [[true, true], 0], '2,2': [[true, true], 3] }, 5: { '0,3': [[true, true], 0], '1,3': [[true, true], 0], '2,3': [[true, true], 0] }, 6: { '0,0': [[true, false], 6], '2,5': [[false, true], 4] } };
  const blocks = XS.flatMap((x, i) => ZS.map((z, j) => ({ x, z, id: i * 2 + j, cols: plan(500 + i * 2 + j, 3, 6, r => 1 + Math.floor(r() * 3.9)), free: HOLES[i * 2 + j] ?? {} })));
  for (const b of blocks) {
    for (const k in b.free) { const [i, j] = k.split(','), c = b.cols[i][j]; c.n = Math.max(2, c.n); c.short = false; }
    if (b.id === 4) for (const line of b.cols) line[2].n = 0; // an empty row to fly through
    const near = between(b.x, b.x + 37.6, 0, 10.4, b.z, b.z + 15.5, 150, () => { const s = sheet(); stack(s, b.cols, b.x, TOP, b.z, b.free); return s; });
    far(b.x + 18.8, 5, b.z + 7.7, 22, [near], () => { const s = sheet(); stackFar(s, b.cols, b.x, TOP, b.z); return s; });
  }

  // The east side: trucks, a reach stacker, single containers with open doors, parked forklifts
  function truck(s, x, z, q, colour, load) {
    const f = at(s, x, TOP, z, q), wheel = (v, wide = 1.02) => { for (const u of [-wide, wide]) { f('cyl', T.plain, 0x17181a, u, 0.36, v, 1, 0.3, 1, false, 0, QUARTER); f('cyl', T.metal, 0xb9bec2, u * 1.1, 0.4, v, 0.5, 0.2, 0.5, false, 0, QUARTER); } };
    f('box', T.metal, 0x2b2f33, 0, 0.6, 4.7, 0.9, 0.3, 6.6); f('box', T.paint, colour, 0, 0.75, 7.1, 2.44, 1.2, 2.1); f('box', T.paint, colour, 0, 1.95, 6.95, 2.4, 1.2, 1.8); f('box', T.paint, colour, 0, 3.1, 6.75, 2.2, 0.5, 1.4, false, -0.2); f.solid(0, 0.4, 7, 2.44, 3.1, 2.2);
    f('box', T.plain, 0x1c262d, 0, 1.98, 7.87, 2.1, 0.85, 0.05); for (const u of [-1, 1]) { f('box', T.plain, 0x1c262d, u * 1.21, 2, 7.1, 0.04, 0.75, 1); f('box', T.glow, 0xfff6dc, u * 0.9, 0.85, 8.17, 0.36, 0.2, 0.04); f('box', T.metal, 0xb9bec2, u * 1.05, 0.55, 5.2, 0.5, 0.6, 1.1); f('box', T.plain, BLACK, u * 1.36, 2.1, 7.95, 0.16, 0.5, 0.1); }
    f('box', T.plain, BLACK, 0, 0.5, 8.16, 2.3, 0.3, 0.12); for (let h = 1; h < 1.8; h += 0.2) f('box', T.metal, STEEL, 0, h, 8.17, 1.4, 0.06, 0.04);
    wheel(7.1); wheel(3.9); wheel(2.7); wheel(-3); wheel(-4.3); wheel(-5.6); f('box', T.metal, 0x2b2f33, 0, 1.05, -0.9, 2.4, 0.22, 12.3, true); for (const u of [-1, 1]) f('box', T.glow, 0xc02018, u * 0.95, 0.9, -7.07, 0.3, 0.14, 0.04); f('box', T.plain, 0xe0b030, 0, 0.6, -7.05, 2.2, 0.12, 0.05);
    if (load !== null) { container(f.sub(0, -0.95, 1, 1.27), LONG, load, true, -1); f.solid(0, 1.27, -0.95, CW, CH, LONG); }
  }
  between(56, 178, 0, 12, 345, 394, 170, () => {
    const s = sheet(), r = rng(88);
    truck(s, 74, 376, 1, 0xc23b2e, PAINT[1]); truck(s, 74, 371, 1, 0x2f6b4f, null);
    { // reach stacker: a big machine that holds a container above its cabin
      const f = at(s, 150, TOP, 352, 0); f('box', T.paint, YELLOW, 0, 0.9, -1, 2.6, 1, 6.4, true); f('box', T.paint, YELLOW, 0, 1.9, -3.4, 2.6, 0.8, 1.6, true); for (const [u, v, d] of [[-1.7, 1.8, 1.7], [1.7, 1.8, 1.7], [-1.4, -3.2, 1.5], [1.4, -3.2, 1.5]]) { f('cyl', T.plain, 0x17181a, u, d / 2 - 0.35, v, d, 0.7, d, false, 0, QUARTER); f('cyl', T.metal, 0xd5d8da, u * 1.12, d / 2 - 0.32, v, d * 0.5, 0.64, d * 0.5, false, 0, QUARTER); f.solid(u, 0, v, 0.7, d, d * 0.8); }
      f('box', T.paint, YELLOW, 0, 1.9, 0, 1.3, 0.12, 1.6); f('frame', T.metal, BLACK, 0, 2, 0.8, 1.3, 1.6, 0.08); f('frame', T.metal, BLACK, 0, 2, -0.8, 1.3, 1.6, 0.08); f('box', T.paint, YELLOW, 0, 3.6, 0, 1.4, 0.1, 1.8); f.solid(0, 1.9, 0, 1.3, 1.8, 1.6); kit.chair(f.sub(0, -0.5, 0, 2), 0x26282b);
      const base = [150, 3.4, 348.6], tip = [150, 7.4, 357]; beam(s, T.paint, YELLOW, base, tip, 0.75); beam(s, T.metal, STEEL, [150, 2.4, 353], [150, 5.6, 354.4], 0.24, false); f('box', T.metal, 0x33383c, 0, 6.4, 5, 0.8, 1.1, 0.8, true); f('box', T.metal, YELLOW, 0, 6.2, 5, 12, 0.3, 0.5, true); container(f.sub(0, 5, 0, 3.55), LONG, PAINT[0], true, 1); f.solid(0, 3.55, 5, LONG, CH, CW);
    }
    const free = [[86, 385, SHORT, 4, [true, true], 0], [150, 372, LONG, 2, [true, true], 4], [150, 376, LONG, 5, [true, false], 7], [166, 384, SHORT, 6, [false, true], 2], [172, 346, SHORT, 1, [true, true], 0], [118, 386, LONG, 0, [true, true], 0]];
    for (const [x, z, long, c, ends, n] of free) open(at(s, x, TOP, z, x === 172 ? 1 : 0), long, PAINT[c], ends, true, n, r);
    for (const [x, z, long, c, h] of [[150, 372, LONG, 7, 1], [118, 386, LONG, 3, 1], [118, 389, LONG, 1, 0], [118, 389, LONG, 6, 1], [166, 389, SHORT, 3, 0], [166, 389, SHORT, 0, 1], [172, 356, SHORT, 2, 0]]) { container(at(s, x, TOP + h * (CH + 0.01), z), long, PAINT[c], true, 1); s.solid(x, TOP + h * CH, z, long, CH, CW); }
    for (const [x, z, c, yaw] of [[88, 347, 0xf0a81c, 0.2], [88, 350, 0xd9462b, 0.1], [88, 353, 0xf0a81c, 0], [139, 358, 0x2f7fae, -1.2]]) { stand(s, forklift(c, false), x, TOP, z, yaw); s.solid(x, 0, z, 1, 2.1, 1.7, yaw); }
    for (const x of [92, 95.5, 99]) { s.block(T.metal, pick(r, PAINT), x, TOP, 391, 1.7, 1.3, 3.2); s.add('box', T.metal, BLACK, x, 1.35, 391, 1.75, 0.08, 3.25); } // skips
    return s;
  });

  between(-31, -13, 0, 4.2, 406, 409, 160, () => { const s = sheet(); truck(s, -22, 407.6, 3, 0xe8e6df, PAINT[3]); return s; });

  // ---- Cranes ----
  // A lattice girder from a to b; up is the direction of its height
  function lattice(s, colour, a, b, up, high, wide, step) {
    const d = b.map((v, i) => v - a[i]), long = Math.hypot(...d), n = Math.max(1, Math.round(long / step)), p = (t, h, u) => a.map((v, i) => v + d[i] * t + up[i] * h + (i ? 0 : u));
    for (const u of [-wide / 2, wide / 2]) {
      beam(s, T.metal, colour, p(0, 0, u), p(1, 0, u), 0.6, true, 0.9); beam(s, T.metal, colour, p(0, high, u), p(1, high, u), 0.35);
      for (let i = 0; i < n; i++) { const [k, m] = i % 2 ? [0, high] : [high, 0]; beam(s, T.metal, colour, p(i / n, k, u), p((i + 1) / n, m, u), 0.2, false); }
    }
    for (let i = 0; i <= n; i += 2) { beam(s, T.metal, colour, p(i / n, 0, -wide / 2), p(i / n, 0, wide / 2), 0.35); beam(s, T.metal, colour, p(i / n, high, -wide / 2), p(i / n, high, wide / 2), 0.2, false); }
  }
  function hanging(s, x, top, z, y, colour, load) { // spreader on four cables, with a container under it
    s.block(T.metal, YELLOW, x, y + CH, z, 12, 0.35, 0.7); s.block(T.metal, YELLOW, x, y + CH + 0.35, z, 2.6, 0.5, 1.4); for (const u of [-6, 6]) s.block(T.metal, YELLOW, x + u, y + CH, z, 0.3, 0.3, 2.4);
    for (const u of [-1.1, 1.1]) for (const v of [-0.6, 0.6]) s.add('box', T.metal, BLACK, x + u, y + CH + 0.8, z + v, 0.05, top - y - CH - 0.8, 0.05);
    if (load) { container(at(s, x, y, z), LONG, colour, true, 1); s.solid(x, y, z, LONG, CH, CW); }
  }
  // shortcut: thin braces, cables and rails of the cranes do not stop the drone, give them boxes when that matters
  function crane(x, colour, { raised = false, trolley = 435, hang = 21, load = true, seed }) {
    const [z0, z1] = RAILS, Y = 35, W2 = 9, make = () => {
      const s = sheet(), b = (a, c, w, solid = true, h = w) => beam(s, T.metal, colour, a, c, w, solid, h), white = 0xe9ebe6;
      for (const z of [z0, z1]) {
        for (const u of [-W2, W2]) { s.block(T.metal, 0x3a4046, x + u, 0.5, z, 5, 0.9, 0.9); for (const k of [-1.8, -0.7, 0.7, 1.8]) s.add('cyl', T.metal, 0x222528, x + u + k, -0.01, z, 0.75, 0.35, 0.75, QUARTER); s.block(T.metal, colour, x + u, 1.4, z, 1.5, Y - 1.4, 1.3); s.add('box', T.glow, 0xff8a1c, x + u * 1.3, 1.45, z, 0.25, 0.25, 0.25); }
        b([x - W2, 2, z], [x + W2, 2, z], 0.9, true, 1.1); b([x - W2, Y - 0.6, z], [x + W2, Y - 0.6, z], 1, true, 1.3);
      }
      for (const u of [-W2, W2]) { b([x + u, 13, z0], [x + u, 13, z1], 1.1, true, 1.5); b([x + u, Y - 1, z0], [x + u, Y - 1, z1], 0.9, true, 1.1); b([x + u, 13.6, z0], [x + u, Y - 2, z1], 0.45); b([x + u, 13.6, z1], [x + u, Y - 2, z0], 0.45, false); }
      for (const u of [-1, 1]) b([x + u * W2, 14, z0], [x, Y - 1, z0], 0.4, false);
      lattice(s, colour, [x, Y + 0.6, 382], [x, Y + 0.6, z1 + 4], [0, 1, 0], 2.6, 5.4, 3.9); // back part, over the quay
      const hinge = [x, Y + 0.6, z1 + 4.3], tip = raised ? [x, Y + 34, z1 + 11] : [x, Y + 0.6, 454], len = Math.hypot(tip[1] - hinge[1], tip[2] - hinge[2]), up = [0, (tip[2] - hinge[2]) / len, -(tip[1] - hinge[1]) / len];
      lattice(s, colour, hinge, tip, up, 2.6, 5.4, 3.9);
      const apex = [x, Y + 17, z1 - 3]; for (const u of [-1, 1]) { b([x + u * 2.7, Y + 1, z1], [x + u * 1, apex[1], apex[2]], 0.7); b([x + u * 2.7, Y + 1, z0], [x + u, apex[1], apex[2]], 0.45); beam(s, T.metal, BLACK, [x + u, apex[1], apex[2]], [x + u * 2.7, Y + 3, 384], 0.12, false); for (const t of raised ? [0.6] : [0.5, 0.94]) beam(s, T.metal, BLACK, [x + u, apex[1], apex[2]], hinge.map((v, i) => v + (tip[i] - v) * t + up[i] * 2.6 + (i ? 0 : u * 2.7)), 0.12, false); }
      s.block(T.metal, colour, x, apex[1], apex[2], 3, 0.8, 1); s.add('box', T.glow, 0xff3020, x, apex[1] + 0.8, apex[2], 0.35, 0.35, 0.35); s.add('box', T.glow, 0xff3020, tip[0], tip[1] + 3, tip[2], 0.35, 0.35, 0.35);
      // machinery house, walkway, stairs in the leg
      s.block(T.metal, white, x, Y + 3.6, 390, 6, 3.6, 9); s.add('box', T.metal, colour, x, Y + 7.2, 390, 6.4, 0.2, 9.4); for (const v of [387, 390, 393]) for (const u of [-3.02, 3.02]) s.add('box', T.plain, 0x26343d, x + u, Y + 5, v, 0.04, 1, 1.4);
      s.block(T.metal, GREY, x + 3.6, Y + 0.7, (382 + z1 + 4) / 2, 1, 0.08, z1 + 4 - 382); rail(s, x + 4.1, 382, x + 4.1, z1 + 4, Y + 0.78, YELLOW); if (!raised) { s.block(T.metal, GREY, x + 3.6, Y + 0.7, 438, 1, 0.08, 32); rail(s, x + 4.1, 422, x + 4.1, 454, Y + 0.78, YELLOW); }
      for (let h = 1; h < 13; h += 0.5) s.add('box', T.metal, YELLOW, x + W2 + 0.85, h, z0, 0.05, 0.04, 0.5); for (const v of [-0.27, 0.27]) s.add('box', T.metal, YELLOW, x + W2 + 0.85, 1, z0 + v, 0.05, 13.5, 0.05);
      for (let i = 0; i < 7; i++) { const h = 14 + i * 3, a = z0 + (i % 2 ? 5.4 : 0.6), c = z0 + (i % 2 ? 0.6 : 5.4); beam(s, T.metal, GREY, [x + W2 + 1.2, h, a], [x + W2 + 1.2, h + 3, c], 0.8, true, 0.1); beam(s, T.metal, YELLOW, [x + W2 + 1.6, h + 1, a], [x + W2 + 1.6, h + 4, c], 0.05, false); s.block(T.metal, GREY, x + W2 + 1.2, h + 2.92, c + (i % 2 ? -0.6 : 0.6), 0.9, 0.08, 1.2); }
      for (const z of [z0 + 4, z1 - 4]) for (const u of [-6, 6]) { s.add('box', T.metal, GREY, x + u, Y - 1.6, z, 0.7, 0.3, 0.7); s.add('box', T.glow, 0xfff4d8, x + u, Y - 1.64, z, 0.6, 0.05, 0.6); }
      // trolley with the operator's cabin
      const t = raised ? 408 : trolley; s.block(T.metal, 0x3a4046, x, Y - 0.35, t, 6.2, 0.5, 4); for (const v of [-1.2, 1.2]) s.add('cyl', T.metal, GREY, x, Y - 0.2, t + v, 1, 2.4, 1, 0, 0, QUARTER);
      hanging(s, x, Y - 0.3, t, raised ? 27 : hang, PAINT[seed % 8], load);
      { const c = at(s, x - 4.6, Y - 3.1, t + 0.4, 0); c('box', T.metal, white, 0, -0.1, 0, 2, 0.1, 2.6, true); c('box', T.metal, white, 0, 2.2, 0, 2.1, 0.12, 2.7, true); c.pane(GLASS, 0, 0.2, 1.28, 1.9, 2, 0.03); for (const u of [-1, 1]) { c('box', T.metal, white, u * 0.97, 0, 0, 0.06, 0.9, 2.6, true); for (const v of [-1.26, 1.26]) c('box', T.metal, white, u * 0.96, 0, v, 0.09, 2.2, 0.09); } c('box', T.metal, white, 0, 2.3, -0.4, 0.4, 0.6, 0.4); kit.helm(c.sub(0, -0.5)); c('box', T.metal, BLACK, 0.55, 0, 0.2, 0.25, 0.9, 0.5); c('box', T.glow, 0x5fc08a, 0.55, 0.9, 0.2, 0.2, 0.03, 0.3); }
      return s;
    };
    const near = chunk(x, 28, 417, 44, 170, make);
    far(x, 28, 417, 44, [near], () => {
      const s = sheet(), box = (u, y, z, w, h, l, rx = 0) => s.add('box', T.metal, colour, x + u, y, z, w, h, l, rx);
      for (const u of [-W2, W2]) { for (const z of [z0, z1]) box(u, 0.5, z, 1.2, Y - 1, 1); box(u, 12.4, 408, 0.8, 1.2, 17); } for (const z of [z0, z1]) box(0, Y - 1.1, z, 18, 1, 0.8);
      for (const u of [-2.7, 2.7]) { box(u, Y + 0.4, raised ? 401.5 : 418, 0.5, 2.6, raised ? 39 : 71); if (raised) box(u, Y + 0.6, z1 + 7.6, 0.5, 33, 2.2, 0.2); }
      box(0, Y + 3.8, 390, 5.6, 3.2, 8.6); box(0, Y + 1, z1 - 1.5, 2, 16, 0.7, -0.18); s.add('box', T.metal, PAINT[seed % 8], x, raised ? 27 : hang, raised ? 408 : trolley, 11.8, 2.4, 2.2);
      return s;
    });
  }
  crane(CRANES[0], 0x2f6ea5, { hang: 21.5, seed: 3 }); crane(CRANES[1], 0x2f6ea5, { trolley: 429, hang: 26, seed: 0, load: false }); crane(-108, 0xc9532b, { raised: true, seed: 6 });
  { // the yard gantry over the second row of blocks
    const x = -67, z0 = 340.6, z1 = 360, Y = 17, near = between(x - 6, x + 6, 0, 20, 338, 362, 170, () => {
      const s = sheet(), c = 0xe3a51f, b = (a, d, w, solid = true, h = w) => beam(s, T.metal, c, a, d, w, solid, h);
      for (const z of [z0, z1]) { for (const u of [-3.4, 3.4]) { b([x + u, 1, z], [x + u, Y, z], 0.6); for (const k of [-0.5, 0.5]) s.add('cyl', T.plain, 0x17181a, x + u + k * 1.3, 0.35, z, 1.1, 0.4, 1.1, QUARTER); s.solid(x + u, 0, z, 2.2, 1.1, 0.5); } b([x - 3.4, 1.4, z], [x + 3.4, 1.4, z], 0.5, true, 0.7); b([x - 3.4, Y - 0.4, z], [x + 3.4, Y - 0.4, z], 0.5); b([x - 3.4, 2, z], [x + 3.4, 9, z], 0.2, false); }
      for (const u of [-3.4, 3.4]) b([x + u, Y + 0.3, 338.4], [x + u, Y + 0.3, 361.8], 0.7, true, 1.1); rail(s, x + 4, 338.4, x + 4, 361.8, Y + 0.85, 0xe6e6e0);
      s.block(T.metal, 0x3a4046, x, Y + 0.85, 349, 7.4, 0.5, 3); s.block(T.metal, 0xe9ebe6, x, Y + 1.35, 349, 3, 1.4, 2); hanging(s, x, Y + 0.9, 349, 12, PAINT[2], true);
      { const f = at(s, x - 2.3, Y - 2.2, 353, 0); f('box', T.metal, 0xe9ebe6, 0, -0.1, 0, 1.6, 0.1, 1.8, true); f('box', T.metal, 0xe9ebe6, 0, 2, 0, 1.6, 0.1, 1.8, true); f.pane(GLASS, 0, 0, -0.88, 1.5, 2, 0.03); for (const u of [-0.77, 0.77]) f('box', T.metal, 0xe9ebe6, u, 0, 0, 0.06, 0.9, 1.8, true); kit.helm(f.sub(0, 0.6, 2)); }
      for (let h = 1; h < Y; h += 0.5) s.add('box', T.metal, 0xe6e6e0, x + 3.75, h, z0, 0.04, 0.04, 0.45); s.add('box', T.glow, 0xff8a1c, x, Y + 2.8, 349, 0.25, 0.25, 0.25); s.block(T.metal, 0x3f7a4c, x, 1.75, z1 + 0.1, 3, 1.4, 1);
      return s;
    });
    far(x, 10, 350, 16, [near], () => { const s = sheet(); for (const u of [-3.4, 3.4]) { for (const z of [z0, z1]) s.add('box', T.metal, 0xe3a51f, x + u, 0.5, z, 0.5, Y - 0.6, 0.5); s.add('box', T.metal, 0xe3a51f, x + u, Y - 0.1, 350, 0.6, 0.9, 23); } s.add('box', T.metal, PAINT[2], x, 12, 349, 11.8, 2.4, 2.2); return s; });
  }

  // ---- Container ship "ATLAS": bow at x -80, stern at x 62, main deck 5.8 (two storeys up), hold floors -5.8 ----
  const SHIP = 435, KEEL = -6.4, LINE = -1.3, DECK = 2 * H, HOLD = -2 * H, RED = 0x8f2f28, NAVY = 0x1f3350, PLATE = 0x8a5044, SHORE = 424.12, OFF = 445.88, BULK = [-50, -30.5, -11, 8.5, 28];
  const STROKES = { A: [[0, 0, 0.3, 1], [0.3, 1, 0.6, 0], [0.13, 0.36, 0.47, 0.36]], T: [[0, 0.93, 0.6, 0.93], [0.3, 0, 0.3, 0.93]], L: [[0.06, 0, 0.06, 1], [0.06, 0.07, 0.55, 0.07]], I: [[0.3, 0, 0.3, 1]], S: [[0.55, 0.93, 0.05, 0.93], [0.07, 0.93, 0.07, 0.5], [0.05, 0.5, 0.55, 0.5], [0.53, 0.5, 0.53, 0.07], [0.55, 0.07, 0.05, 0.07]] };
  function text(f, word, size, colour, v = 0.03) { [...word].forEach((c, i) => { for (const [a, b, d, e] of STROKES[c]) f('box', T.paint, colour, (i * 0.82 - word.length * 0.41 + (a + d) / 2 + 0.1) * size, ((b + e) / 2 - 0.07) * size, v, (Math.hypot(d - a, e - b) + 0.06) * size, 0.14 * size, 0.04, false, 0, Math.atan2(e - b, d - a)); }); }
  const room = (s, x0, x1, z0, z1, y) => ({ N: p => at(s, x0 + p, y, z0, 0), S: p => at(s, x0 + p, y, z1, 2), W: p => at(s, x0, y, z0 + p, 1), E: p => at(s, x1, y, z0 + p, 3), C: (p, q, turn = 0) => at(s, x0 + p, y, z0 + q, turn) });
  function winch(f, colour = 0x3f6b57) { // drum along u
    f('box', T.metal, colour, 0, 0, 0, 3.2, 0.25, 1.6, true); f('cyl', T.metal, 0x8a7a5a, 0, 0.35, 0, 1, 1.8, 1, false, 0, QUARTER); for (const u of [-1, 1]) f('box', T.metal, colour, u, 0.25, 0, 0.14, 1.35, 1.35, true); f('box', T.metal, colour, 1.4, 0.25, 0, 0.6, 0.8, 0.8, true); f('cyl', T.metal, STEEL, -1.45, 0.35, 0, 0.55, 0.7, 0.55, false, 0, QUARTER); f.solid(0, 0.3, 0, 1.9, 1, 1);
  }
  const bitts = (s, x, z) => { for (const d of [-0.4, 0.4]) { s.pole(T.metal, BLACK, x + d, DECK, z, 0.34, 0.75); s.add('cyl', T.metal, BLACK, x + d, DECK + 0.68, z, 0.46, 0.09, 0.46); } };

  // Bow
  const BOW = [0, 0.3, 0.55, 0.75, 0.9, 1], curve = (long, k, side) => BOW.map(t => [-50 - t * long, SHIP + side * 11 * (1 - t ** k)]), bowHalf = x => 11 * (1 - ((-50 - x) / 30) ** 2.2);
  const ship = [between(-80, -50, -6, 14, 424, 446, 160, () => {
    const s = sheet(), green = 0x3f6b57;
    for (const side of [-1, 1]) {
      const keel = curve(24, 1.5, side), line = curve(27, 1.7, side), deck = curve(30, 2.2, side), top = curve(30.6, 2.3, side), inner = [-52, SHIP];
      plates(s, T.metal, RED, keel, line, KEEL, LINE, inner); plates(s, T.metal, NAVY, line, deck, LINE, DECK, inner); plates(s, T.metal, NAVY, deck, top, DECK, 7.2, inner, 0.18);
      const f = at(s, -59, 3.4, SHIP + side * 11.02, side < 0 ? 2 : 0), a = at(s, -70.4, 2, SHIP + side * 7.3, side < 0 ? 2 : 0); a('box', T.metal, BLACK, 0, 0, 0.1, 0.3, 2, 0.3); a('box', T.metal, BLACK, 0, 0, 0.2, 1.7, 0.35, 0.35); a('cyl', T.metal, BLACK, 0, 1.9, 0, 0.9, 0.3, 0.9, false, QUARTER); void f;
      winch(at(s, -65, DECK, SHIP + side * 3.6, 1)); beam(s, T.metal, BLACK, [-65.9, DECK + 0.9, SHIP + side * 3.6], [-70.4, DECK + 0.1, SHIP + side * 4.6], 0.2, false); s.block(T.metal, green, -70.5, DECK, SHIP + side * 4.6, 0.9, 0.35, 0.9);
      bitts(s, -56, SHIP + side * 8.6); bitts(s, -68, SHIP + side * 6.6); s.pole(T.metal, green, -59.5, DECK, SHIP + side * 5.8, 0.6, 1); s.add('cyl', T.metal, green, -59.5, DECK + 0.9, SHIP + side * 5.8, 1, 0.25, 1);
    }
    for (let i = 0; i < 20; i++) { const x = -50.75 - i * 1.5, half = bowHalf(x) - 0.12; s.block(T.metal, PLATE, x, DECK - 0.2, SHIP, 1.5, 0.2, 2 * half); }
    s.add('box', T.metal, RED, -74.6, KEEL, SHIP, 0.5, 5, 0.5); s.add('ball', T.metal, RED, -75.5, KEEL, SHIP, 7, 3.2, 3.4); beam(s, T.metal, NAVY, [-77, LINE, SHIP], [-80.4, 7.2, SHIP], 0.35, true, 0.3);
    for (const side of [-1, 1]) s.block(T.metal, NAVY, -53.6 - 0.9, DECK, SHIP + side * 4.2, 0.18, 1.7, 8.6, side * 0.22);
    s.pole(T.metal, 0xe9e5da, -73, DECK, SHIP, 0.4, 9); s.add('box', T.metal, 0xe9e5da, -73, DECK + 7, SHIP, 0.12, 0.12, 2.6); s.add('box', T.glow, 0xfff4d8, -73, DECK + 9, SHIP, 0.3, 0.3, 0.3); for (const u of [-1.2, 1.2]) s.add('box', T.glow, 0xfff4d8, -72.8, DECK + 6.7, SHIP + u, 0.2, 0.3, 0.4);
    s.block(T.metal, 0xe9e5da, -61, DECK, SHIP, 2.2, 1.3, 1.6); s.block(T.metal, green, -57.5, DECK, SHIP + 1.5, 1.2, 0.9, 1.2);
    return s;
  })];
  // The straight part with four holds; the second and the fourth are open
  const load = plan(77, 4, 7, r => 2 + Math.floor(r() * 2.9)), HOLDS = { 1: { rows: [3, 2, 0, 0, 1, 3], paint: 4, free: 1 }, 3: { rows: [2, 0, 1, 3, 0, 2], paint: 2, free: 2 } };
  function hull(s, x0, x1) {
    const x = (x0 + x1) / 2, long = x1 - x0;
    s.block(T.metal, 0x6a3a34, x, KEEL, SHIP, long, HOLD - KEEL, 21.6);
    for (const z of [SHORE, OFF]) { s.block(T.metal, RED, x, KEEL, z, long, LINE - KEEL, 0.25); s.block(T.metal, NAVY, x, LINE, z, long, DECK - LINE, 0.25); s.add('box', T.metal, 0xe9e5da, x, LINE, z, long, 0.12, 0.29); s.add('box', T.metal, dim(NAVY, 1.5), x, DECK - 0.35, z, long, 0.3, 0.4); }
  }
  const bulkhead = (s, x, holes = []) => wall(s, false, x, SHORE + 0.13, OFF - 0.13, HOLD, DECK - 0.2 - HOLD, holes, 0.25, T.metal, 0x9a8f80);
  for (const first of [0, 2]) ship.push(between(BULK[first], BULK[first + 2], -6, 18, 424, 446, 160, () => {
    const s = sheet(); hull(s, BULK[first], BULK[first + 2]);
    for (const h of [first, first + 1]) {
      const x0 = BULK[h], x1 = BULK[h + 1], x = (x0 + x1) / 2, a = 8.2, b = 8.5, spot = HOLDS[h];
      bulkhead(s, x0); floor(s, T.metal, PLATE, [x0, x1, SHORE + 0.13, OFF - 0.13], DECK, spot ? [[x - a, x + a, SHIP - b, SHIP + b]] : [], { ceiling: false, thick: 0.2 });
      for (const side of [-1, 1]) { s.block(T.metal, 0x3f6b57, x, DECK, SHIP + side * (b + 0.1), 2 * a + 0.4, 1.2, 0.2); s.block(T.metal, 0x3f6b57, x + side * (a + 0.1), DECK, SHIP, 0.2, 1.2, 2 * b); for (let i = -3; i <= 3; i++) s.add('box', T.metal, dim(0x3f6b57, 0.8), x + i * 2.5, DECK, SHIP + side * (b + 0.28), 0.12, 1.1, 0.2); }
      if (spot) {
        spot.rows.forEach((n, j) => { const z = SHIP - 7.8 + CW / 2 + j * STEP; if (j === spot.free) { open(at(s, x, HOLD, z), LONG, PAINT[spot.paint], [true, true], false, 3, rng(j + h)); s.solid(x, HOLD + CH, z, LONG, (n - 1) * CH, n > 1 ? CW : 0.01); } else if (n) s.solid(x, HOLD, z, LONG, n * CH, CW); for (let k = j === spot.free ? 1 : 0; k < n; k++) container(at(s, x, HOLD + k * CH, z), LONG, PAINT[(j * 3 + k + h) % 8], k === n - 1 || k >= Math.min(spot.rows[j - 1] ?? 0, spot.rows[j + 1] ?? 0), 1); });
        for (const side of [-1, 1]) { for (let i = 0; i < 6; i++) s.add('box', T.metal, 0x84594f, x0 + 1.8 + i * 3.2, HOLD, SHIP + side * 10.6, 0.25, 11.2, 0.35); s.add('box', T.glow, LAMP, x, DECK - 0.35, SHIP + side * 9.6, 3, 0.1, 0.25); for (let y = HOLD + 0.4; y < DECK + 1; y += 0.5) s.add('box', T.metal, YELLOW, x1 - 0.35, y, SHIP + side * 8.2 - 0.2, 0.05, 0.05, 0.5); }
        for (const u of [-1, 1]) s.block(T.metal, 0x4b7a66, x + u * (a + 0.75), DECK + 0.9, SHIP, 0.9, 1.8, 16.4); // folded hatch covers
      } else {
        s.block(T.metal, 0x4b7a66, x, DECK + 1.2 - 0.25, SHIP, 2 * a + 0.6, 0.25, 2 * b + 0.8); const rows = load[h];
        rows.forEach((c, j) => { const z = SHIP - 9.1 + CW / 2 + j * STEP, y = DECK + 1.2; for (const [cx, long, n] of [[x - 3.2, LONG, c.n], [x + 6.24, SHORT, Math.max(1, (c.n + j) % 4)]]) { s.solid(cx, y, z, long, n * CH, CW + 0.05); for (let k = 0; k < n; k++) container(at(s, cx, y + k * CH, z), long, c.paint[(k + (long === LONG ? 0 : 2)) % 5], k === n - 1 || j === 0 || j === 6 || k >= Math.min(rows[j - 1].n, rows[j + 1].n), long === LONG ? -1 : 1); } });
      }
    }
    if (first) bulkhead(s, 28);
    rail(s, BULK[first], SHORE + 0.05, BULK[first + 2], SHORE + 0.05, DECK); rail(s, BULK[first], OFF - 0.05, BULK[first + 2], OFF - 0.05, DECK);
    if (!first) { text(at(s, -40, 1.4, SHORE - 0.12, 2), 'ATLAS', 3, 0xf4f2ec); text(at(s, -40, 1.4, OFF + 0.12, 0), 'ATLAS', 3, 0xf4f2ec); }
    return s;
  }));
  // After part: hull, deck, hollow funnel, lifeboats, gangway
  const FUNNEL = [47, 51.6, 432.5, 437.5];
  ship.push(between(28, 62, -6, 25, 421, 446, 160, () => {
    const s = sheet(), white = 0xeceae4; hull(s, 28, 52);
    for (const side of [-1, 1]) {
      const ring = (xs, w) => xs.map((x, i) => [x, SHIP + side * w[i]]), line = ring([52, 57, 62], [11, 10.2, 8.5]), deck = ring([52, 57, 62], [11, 10.7, 9.8]);
      plates(s, T.metal, RED, ring([52, 56, 60], [11, 8.5, 5]), line, KEEL, LINE, [50, SHIP]); plates(s, T.metal, NAVY, line, deck, LINE, DECK, [50, SHIP]);
      winch(at(s, 57, DECK, SHIP + side * 4.5, 1)); bitts(s, 59.5, SHIP + side * 7.6); bitts(s, 54.5, SHIP + side * 9.6);
      // lifeboat on its davits
      const z = SHIP + side * 9.4, orange = 0xe8641c; s.add('soft', T.paint, orange, 53, 8.4, z, 6.6, 1.5, 2.3); s.add('soft', T.paint, orange, 53, 9.4, z, 5.2, 1.3, 2); s.add('box', T.paint, 0xf2f2ee, 53, 9.25, z, 6.4, 0.14, 2.34); s.solid(53, 8.4, z, 6.2, 2.3, 2.2); for (const u of [-1.6, 0, 1.6]) s.add('box', T.plain, 0x22303a, 53 + u, 9.85, z, 0.7, 0.32, 2.04);
      for (const x of [50.6, 55.4]) { s.block(T.metal, white, x, DECK, SHIP + side * 7.4, 0.3, 5.4, 0.3); beam(s, T.metal, white, [x, 11.1, SHIP + side * 7.4], [x, 11.6, z], 0.26, true); s.add('box', T.metal, BLACK, x < 53 ? x + 0.2 : x - 0.2, 10.4, z, 0.05, 1.2, 0.05); }
    }
    plates(s, T.metal, RED, [[60, SHIP - 5], [60, SHIP + 5]], [[62, SHIP - 8.5], [62, SHIP + 8.5]], KEEL, LINE, [50, SHIP]); plates(s, T.metal, NAVY, [[62, SHIP - 8.5], [62, SHIP + 8.5]], [[62, SHIP - 9.8], [62, SHIP + 9.8]], LINE, DECK, [50, SHIP]); text(at(s, 62.1, 2.4, SHIP, 1), 'ATLAS', 1.8, 0xf4f2ec);
    floor(s, T.metal, PLATE, [28, 52, SHORE + 0.13, OFF - 0.13], DECK, [[38.9, 42.2, 433.8, 436.2], [FUNNEL[0] + 0.15, FUNNEL[1] - 0.15, FUNNEL[2] + 0.15, FUNNEL[3] - 0.15]], { ceiling: false, thick: 0.2 }); s.block(T.metal, PLATE, 54.5, DECK - 0.2, SHIP, 5, 0.2, 21.5); s.block(T.metal, PLATE, 59.45, DECK - 0.2, SHIP, 4.9, 0.2, 20); bulkhead(s, 52);
    rail(s, 28, SHORE + 0.05, 42.4, SHORE + 0.05, DECK); rail(s, 44.6, SHORE + 0.05, 52, SHORE + 0.05, DECK); rail(s, 28, OFF - 0.05, 52, OFF - 0.05, DECK); for (const side of [-1, 1]) rail(s, 52, SHIP + side * 10.8, 61.8, SHIP + side * 9.7, DECK); rail(s, 61.8, SHIP - 9.7, 61.8, SHIP + 9.7, DECK);
    // funnel: four walls with a free shaft down to the engine room, exhaust pipes on one side only
    const [a, b, c, d] = FUNNEL; for (const [y, h, colour] of [[DECK, 12.2, NAVY], [18, 3.4, white], [21.4, 3.6, NAVY]]) { for (const z of [c + 0.08, d - 0.08]) s.block(T.metal, colour, (a + b) / 2, y, z, b - a, h, 0.16); for (const x of [a + 0.08, b - 0.08]) s.block(T.metal, colour, x, y, (c + d) / 2, 0.16, h, d - c); }
    for (const [z, e] of [[c, 2], [d, 0]]) text(at(s, (a + b) / 2, 18.7, z + (e ? -0.02 : 0.02), e), 'A', 2, RED); for (const z of [433.6, 436.4]) s.pole(T.metal, 0x4a4a4c, 50.7, -1, z, 0.9, 27.4); for (const z of [c - 0.06, d + 0.06]) for (let y = 7; y < 17; y += 0.3) if (y < 9.5) s.add('box', T.metal, BLACK, 49.3, y, z, 2.6, 0.12, 0.06);
    for (let y = 6.4; y < 25; y += 0.5) s.add('box', T.metal, YELLOW, b + 0.12, y, SHIP, 0.05, 0.05, 0.5);
    // gangway from the quay: platform, sloping ladder along the hull, opening in the railing
    s.block(T.metal, STEEL, 56.3, 0.02, 421.2, 2, 0.1, 4); beam(s, T.metal, STEEL, [55.6, 0.05, 422.7], [44.4, DECK - 0.05, 422.7], 0.95, true, 0.12); s.block(T.metal, STEEL, 43.4, DECK - 0.1, 423.05, 2.1, 0.1, 1.95); for (const d of [-0.47, 0.47]) { for (const h of [0.55, 1.05]) beam(s, T.metal, h > 1 ? YELLOW : STEEL, [55.6, h, 422.7 + d], [44.4, DECK + h - 0.1, 422.7 + d], 0.05, false); for (let i = 0; i <= 8; i++) s.add('box', T.metal, STEEL, 55.6 - i * 1.4, 0.05 + i * 0.7125, 422.7 + d, 0.05, 1.05, 0.05); }
    for (let i = 1; i < 24; i++) s.add('box', T.metal, GREY, 55.6 - i * 0.467, 0.08 + i * 0.237, 422.7, 0.1, 0.05, 0.9); s.add('box', T.metal, YELLOW, 43.4, DECK + 1, 422.1, 2.1, 0.05, 0.05); for (const x of [42.4, 43.4]) s.add('box', T.metal, YELLOW, x, DECK, 422.1, 0.05, 1.05, 0.05); beam(s, T.metal, BLACK, [43.4, DECK + 5.4, 424.4], [46.4, DECK + 1, 422.2], 0.05, false); s.block(T.metal, white, 43.4, DECK, 425.6, 0.22, 5.5, 0.22);
    s.pole(T.metal, white, 61.3, DECK, SHIP, 0.12, 5); s.add('box', T.fabric, 0x2d6cb5, 61.3, DECK + 3.5, SHIP + 1, 0.04, 1.2, 1.8); s.add('cyl', T.metal, 0xc9a24a, 60.7, -5.6, SHIP, 3.6, 0.3, 3.6, 0, 0, QUARTER); s.add('box', T.metal, RED, 62.2, KEEL, SHIP, 1.8, 4.6, 0.35);
    s.block(T.metal, white, 54, DECK, SHIP, 2.4, 2.4, 3); s.block(T.metal, white, 54, DECK + 2.4, SHIP, 0.6, 3.6, 0.6); beam(s, T.metal, white, [54, DECK + 6, SHIP], [60.4, DECK + 7.2, SHIP], 0.35, true);
    return s;
  }));

  // Accommodation: x 30..46, z 426..444, six decks. A corridor across the ship at x 38, stairs behind it, three rooms in front and three behind
  const BLOCK = [30, 46, 426, 444], LEVELS = [0, 1, 2, 3, 4, 5].map(k => DECK + k * H), STAIR = [38.9, 42.2, 433.8, 436.2], IVORY = 0xf3f0e8, big = at => win(at, 1.05, false, 0.9, 2.3);
  const lidded = (list, k) => list.map((p, i) => win(p, 0.5, (i * 7 + k * 3) % 5 === 0));
  function shell(s, k) {
    const y = LEVELS[k], [x0, x1, z0, z1] = BLOCK, bridge = k === 5;
    if (k) floor(s, T.floor, [0xb8b2a4, 0x8fa3a8, 0xa9946f][k % 3], bridge ? [x0, x1, z0, z1] : [x0, x1, z0, z1], y, [STAIR]);
    if (bridge) for (const [a, b] of [[SHORE - 0.1, z0], [z1, OFF + 0.1]]) floor(s, T.floor, 0xb8b2a4, [x0, 35, a, b], y);
    const side = (z, f) => wall(s, true, z, bridge ? 35 : x0, x1, y, ROOM, bridge ? [door(38), big(42.5)] : [...lidded([32, 35], k + f), door(38), ...lidded([41, 44], k + f + 2)], 0.2, T.metal, IVORY);
    side(z0 + 0.1, 0); side(z1 - 0.1, 1); wall(s, false, x1 - 0.1, z0 + 0.2, z1 - 0.2, y, ROOM, lidded([428, 431.5, 435, 438.5, 442], k + 1), 0.2, T.metal, IVORY);
    if (!bridge) wall(s, false, x0 + 0.1, z0 + 0.2, z1 - 0.2, y, ROOM, lidded([427.6, 430.4, 433.6, 436.4, 439.6, 442.4].slice(k ? 0 : 2), k + 2), 0.2, T.metal, IVORY); // none in the galley, where cupboards hang
    if (bridge) {
      wall(s, false, x0 + 0.1, SHORE, OFF, y, ROOM, [425.6, 428, 430.4, 432.8, 435.2, 437.6, 440, 442.4, 444.6].map((z, i) => win(z, 1, i === 2 || i === 6, 0.95, 2.35)), 0.2, T.metal, IVORY);
      for (const z of [SHORE, OFF]) wall(s, true, z, x0 + 0.2, 35, y, ROOM, [win(32.5, 1.6, z === OFF, 0.95, 2.35)], 0.2, T.metal, IVORY); for (const [a, b] of [[SHORE + 0.1, z0], [z1, OFF - 0.1]]) wall(s, false, 34.9, a, b, y, ROOM, [win((a + b) / 2, 0.6, false, 0.95, 2.35)], 0.2, T.metal, IVORY);
      const top = y + H; for (const r of [[x0 - 0.3, x1, z0, z1], [x0 - 0.3, 35, SHORE - 0.2, z0], [x0 - 0.3, 35, z1, OFF + 0.2]]) floor(s, T.metal, 0x9fb0a6, r, top);
      rail(s, 35.2, z0 + 0.1, x1, z0 + 0.1, top); rail(s, 35.2, z1 - 0.1, x1, z1 - 0.1, top); rail(s, x1 - 0.1, z0 + 0.1, x1 - 0.1, z1 - 0.1, top);
      for (const d of [-0.8, 0.8]) beam(s, T.metal, IVORY, [40 + d, top, SHIP + d], [40 + d * 0.3, top + 8, SHIP + d * 0.3], 0.25); s.block(T.metal, IVORY, 40, top + 4, SHIP, 0.3, 0.2, 6); s.block(T.metal, IVORY, 40, top + 6.4, SHIP, 0.3, 0.2, 4); s.block(T.metal, 0xf4f4f4, 39.2, top + 4.5, SHIP, 0.35, 0.3, 3.6); s.block(T.metal, 0xf4f4f4, 39.3, top + 6.9, SHIP, 0.3, 0.25, 2.2); s.add('box', T.glow, 0xff4030, 40, top + 8, SHIP, 0.25, 0.3, 0.25);
      for (const [px, z, d] of [[34, 429.5, 1.8], [34, 440.5, 1.4], [43.5, 429, 1.1]]) { s.pole(T.metal, IVORY, px, top, z, 0.3, 0.8); s.add('ball', T.plain, 0xf6f6f4, px, top + 0.7, z, d, d, d); s.solid(px, top + 0.8, z, d * 0.8, d * 0.8, d * 0.8); } for (const z of [427, 443]) s.pole(T.metal, WHITE, 45, top, z, 0.06, 5); s.block(T.metal, 0xb9bec2, 43, top, 440.5, 2.4, 1.1, 1.8);
    } else if (k) for (const [a, b, z] of [[z0 - 1.5, z0, z0 - 1.45], [z1, z1 + 1.5, z1 + 1.45]]) { floor(s, T.metal, 0x9fb0a6, [36, 40, a, b], y); rail(s, 36, z, 40, z, y); for (const x of [36.03, 39.97]) rail(s, x, a, x, b, y); }
    for (const [z, d] of [[z0 - 0.03, 2], [z1 + 0.03, 0]]) { const f = at(s, 38, y, z, d); f('box', T.glow, LAMP, 0, 2.25, 0.04, 0.4, 0.12, 0.08); }
  }
  for (const [a, b] of [[0, 3], [3, 6]]) ship.push(between(30, 46, LEVELS[a], LEVELS[b - 1] + H, 424, 446, 160, () => { const s = sheet(); for (let k = a; k < b; k++) shell(s, k); return s; }));
  indoors(30, 46, 426, 444, DECK, LEVELS[5] + H); indoors(30, 35, 424, 426, LEVELS[5], LEVELS[5] + H); indoors(30, 35, 444, 446, LEVELS[5], LEVELS[5] + H); indoors(28, 52, 424.2, 445.8, KEEL, DECK);

  const bathroom = (s, x0, x1, z0, z1, y) => { const q = room(s, x0, x1, z0, z1, y); s.add('box', T.tile, 0xc9d6da, (x0 + x1) / 2, y, (z0 + z1) / 2, x1 - x0, 0.02, z1 - z0); kit.shower(q.S(x1 - x0 - 0.55)); kit.wc(q.S(0.5)); kit.basin(q.W(0.75), 0.6); lamp(s, (x0 + x1) / 2, y, (z0 + z1) / 2, 0.3, 0.3); };
  // Rooms in front (6.9 x 5.8, door in the east wall 1 m from the north) and behind the corridor (6.9 x 7.4, door in the west wall)
  function cabin(s, x0, x1, z0, z1, y, { bunks = false, colour = 0x3f6a8c, r }) {
    const q = room(s, x0, x1, z0, z1, y), bx = x1 - 2.25, bz = z1 - 2.1, INNER = 0xf6f3ec;
    wall(s, false, bx, bz, z1, y, ROOM, [], 0.08, T.plaster, INNER); wall(s, true, bz, bx, x1, y, ROOM, [door(x1 - 1.15, 0.5, 2.05)], 0.08, T.plaster, INNER); bathroom(s, bx + 0.04, x1, bz + 0.04, z1, y);
    if (bunks) { kit.bunk(q.N(1.4), colour); kit.bunk(q.S(1.4), dim(colour, 0.8)); kit.desk(q.W(2.9), 1.2); kit.lockers(q.N(3.7), 4); kit.chair(q.C(3.6, 3.2, 1), colour); kit.low(q.C(2.9, 3.4), 0.6, 0.6); }
    else { kit.rug(q.C(2.6, 2.6), 2.4, 1.8, dim(colour, 1.2)); kit.bed(q.S(2.1), 1.5, colour); kit.desk(q.W(2.6), 1.3); kit.sofa(q.N(1.8), 1.9, dim(colour, 0.9)); kit.low(q.C(1.9, 1.45), 0.9, 0.5); kit.closet(q.N(4), 1.4); kit.screen(q.E(2.4), 1, 1.25); }
    kit.picture(q.W(2.6), 0.7, pick(r, [0x7ea3b5, 0xb58f6a, 0x7f9a72]), 1.7); kit.plant(q.S(3.9), r); for (const [p, v] of [[1.8, 2.9], [4.6, 1.2]]) lamp(s, x0 + p, y, z0 + v, 0.5, 0.5);
  }
  const DECKS = [
    { front: [ // A: galley, laundry, office, mess, changing room, pantry
      (s, q, r) => { kit.kitchen(q.N(2), 3.6, 0xcfd6d8); kit.kitchen(q.W(3), 3, 0xcfd6d8); kit.fridge(q.S(0.6)); kit.fridge(q.S(1.45)); kit.fridge(q.S(2.3), 0xc9cfd2); const f = q.C(3.6, 3, 1); f('box', T.metal, STEEL, 0, 0.86, 0, 2.6, 0.05, 1); f('box', T.metal, GREY, 0, 0.2, 0, 2.4, 0.05, 0.9); for (const u of [-1.2, 1.2]) f('box', T.metal, GREY, u, 0, 0, 0.06, 0.86, 0.9); f.solid(0, 0.1, 0, 2.6, 0.8, 1); for (let i = 0; i < 5; i++) f('cyl', T.metal, pick(r, [0x9aa0a4, 0x8a4a3a, 0xd9d9d6]), i * 0.45 - 0.9, 0.91, (i % 2 - 0.5) * 0.4, 0.3, 0.2, 0.3); f('box', T.metal, STEEL, 0, 1.95, 0, 2.2, 0.3, 0.9, true); kit.shelf(q.S(4.8), 1.8, 2, r, [0xd9b24a, 0xb0483c, 0xe8e2d2, 0x6f8f62]); },
      (s, q, r) => { for (let i = 0; i < 4; i++) { kit.washer(q.N(0.6 + i * 0.75)); } for (let i = 0; i < 3; i++) { kit.washer(q.S(0.6 + i * 0.75)); q.S(0.6 + i * 0.75)('box', T.plain, 0xe4e6e6, 0, 0.9, 0.32, 0.64, 0.84, 0.6, true); } kit.shelf(q.S(4), 2, 2, r, [0xffffff, 0xcfdbe4, 0xe8e2d2]); const f = q.C(2.4, 2.8); f('box', T.wood, WOOD, 0, 0.8, 0, 2, 0.05, 0.9); f.solid(0, 0.7, 0, 2, 0.15, 0.9); for (const u of [-0.9, 0.9]) f('box', T.wood, DARK, u, 0, 0, 0.08, 0.8, 0.8); for (let i = 0; i < 4; i++) f('box', T.fabric, pick(r, [0xffffff, 0x8fb0c8, 0xe0c9a0]), i * 0.45 - 0.7, 0.85, 0, 0.4, 0.1 + r() * 0.16, 0.5); beam(s, T.metal, STEEL, ...[[31, 435.6], [36, 435.6]].map(([x, z]) => [x, DECK + 2.3, z]), 0.04, false); for (let i = 0; i < 6; i++) s.add('box', T.fabric, pick(r, [0xe0622a, 0x2d5f8a, 0xf0f0ec]), 33.6 + i * 0.4, DECK + 1.45, 435.6, 0.06, 0.85, 0.5); },
      (s, q, r) => { kit.desk(q.W(1.6), 1.5); kit.desk(q.W(4.2), 1.5); kit.desk(q.S(3.4), 1.5); kit.shelf(q.N(2), 2.4, 2.1, r); kit.closet(q.N(4.3), 1.2, 0x8a9aa5); kit.sofa(q.S(5.6), 1.7, 0x4d6b57); q.E(3)('box', T.plain, 0xbcd0da, 0, 1.1, 0.03, 1.8, 1, 0.03); }],
      north: (s, q, r) => { for (const z of [1.7, 5.4]) kit.table(q.C(4, z), 3.6, 0.9, 5, WOOD, 0x9a4b3c); const f = q.W(6.2); f('box', T.metal, STEEL, 0, 0, 0.35, 1.7, 0.9, 0.65, true); f('box', T.plain, 0x30353a, 0, 0.9, 0.35, 1.5, 0.05, 0.5); f('box', T.glow, LAMP, 0, 1.6, 0.35, 1.5, 0.05, 0.1); kit.screen(q.E(3.7), 1.5, 1.2); kit.plant(q.N(6.4), r); kit.picture(q.N(2.3), 0.6, 0xb58f6a, 1.4); q.S(2.5)('box', T.glow, 0xc04a3a, 0, 1.6, 0.02, 1.2, 0.3, 0.02); },
      south: (s, q, r) => { kit.lockers(q.S(1.6), 7); kit.lockers(q.S(5), 7, 0xc9784a); kit.lockers(q.E(2.4), 8); kit.bench(q.C(3.2, 4.3), 2.4); kit.bench(q.C(3.2, 2.6), 2.4); for (let i = 0; i < 6; i++) { const f = q.N(1 + i * 0.5); f('box', T.fabric, [0xe0622a, 0xf0c030][i % 2], 0, 0.85, 0.14, 0.4, 0.95, 0.14); f('ball', T.plain, 0xf5d13a, 0, 1.9, 0.14, 0.26, 0.2, 0.3); } kit.crates(q.N(5.2), r, 2, 0.7); },
      small: (s, q, r) => { kit.shelf(q.E(1.3), 2.2, 2.2, r, [0xd9b24a, 0xb0483c, 0xe8e2d2, 0x6f8f62, 0x3f6a8c]); kit.fridge(q.S(2)); } },
    { cabin: { bunks: true, colour: 0x3f6a8c }, // B: crew cabins, gym, sauna, lounge
      north: (s, q, r) => { s.add('box', T.fabric, 0x33383d, 42.35, LEVELS[1], 429.9, 6.7, 0.02, 7.2); kit.treadmill(q.E(1.4)); kit.treadmill(q.E(2.6)); kit.weights(q.E(5)); const f = q.C(3.4, 5.6, 1); f('box', T.fabric, 0x9a3b30, 0, 0.42, 0, 0.4, 0.1, 1.3, true); f('box', T.metal, BLACK, 0, 0, 0, 0.3, 0.42, 1); for (const u of [-0.55, 0.55]) f('box', T.metal, STEEL, u, 0, -0.55, 0.07, 1.2, 0.07); f('cyl', T.metal, STEEL, 0, 0.65, -0.55, 0.05, 1.9, 0.05, false, 0, QUARTER); for (const u of [-0.8, 0.8]) f('cyl', T.metal, BLACK, u, 1.1, -0.55, 0.46, 0.1, 0.46, false, 0, QUARTER); q.N(3.4)('box', T.metal, 0xcfe0e6, 0, 0.4, 0.02, 1.4, 1.7, 0.03); { const b = q.C(1.4, 1.6); b('cyl', T.fabric, 0x9a3b30, 0, 0.8, 0, 0.4, 1.2, 0.4, true); b('box', T.metal, STEEL, 0, 2, 0, 0.03, 0.7, 0.03); } for (let i = 0; i < 3; i++) q.S(1 + i * 0.7)('box', T.fabric, [0x3f7fb0, 0x59a06a, 0xc06a3a][i], 0, 0, 0.6, 0.6, 0.03, 1.1); kit.bench(q.N(5.6), 1.4); },
      south: (s, q, r) => { kit.rug(q.C(3.4, 5), 3.6, 2.6, 0x7a4632); kit.sofa(q.S(3.4), 2.8, 0x8a5a44); kit.sofa(q.E(4.6), 2.2, 0x8a5a44); kit.low(q.C(3.4, 5.1), 1.2, 0.6); kit.screen(q.N(3.6), 1.9, 1); q.N(3.6)('box', T.wood, DARK, 0, 0, 0.22, 2.4, 0.5, 0.42, true); kit.table(q.C(1.9, 2.1, 1).sub(0, 0), 0.9, 0.9, 1); kit.shelf(q.W(5.7), 1.6, 2, r); kit.plant(q.N(6.3), r); const f = q.C(5, 2.4); f('box', T.wood, DARK, 0, 0.7, 0, 1.9, 0.2, 1.05, true); f('box', T.fabric, 0x2f7a4c, 0, 0.9, 0, 1.7, 0.01, 0.85); for (const u of [-0.8, 0.8]) f('box', T.wood, DARK, u, 0, 0, 0.12, 0.7, 0.8); },
      small: (s, q) => { q.S(1.7)('box', T.wood, 0xc89a64, 0, 0.42, 0.35, 3.2, 0.06, 0.7, true); q.E(1)('box', T.wood, 0xc89a64, 0, 0.42, 0.3, 1.6, 0.06, 0.6); const f = q.N(3); f('box', T.metal, BLACK, 0, 0, 0.3, 0.6, 0.7, 0.5, true); f('box', T.glow, 0xff6a2a, 0, 0.7, 0.3, 0.5, 0.06, 0.4); } },
    { cabin: { bunks: true, colour: 0x4f7a56 }, // C: crew cabins, sick bay, school room
      north: (s, q, r) => { for (const p of [1.4, 3.4]) { const f = q.N(p); f('box', T.metal, STEEL, 0, 0.3, 1.05, 0.9, 0.1, 2); f('soft', T.fabric, 0xffffff, 0, 0.4, 1.05, 0.9, 0.18, 2); f('box', T.fabric, 0x9fd0c4, 0, 0.52, 1.4, 0.94, 0.08, 1.2); for (const v of [0.15, 1.95]) f('box', T.metal, STEEL, 0, 0, v, 0.8, 0.9, 0.04); f.solid(0, 0.2, 1.05, 0.9, 0.42, 2); f('box', T.metal, STEEL, 0.65, 0, 0.3, 0.03, 1.8, 0.03); f('box', T.glow, 0x59c08a, 0.6, 1.2, 0.08, 0.3, 0.24, 0.05); } kit.closet(q.E(2), 1.5, 0xf0f2f2); kit.desk(q.E(5), 1.4); kit.basin(q.S(1.6), 0.8); kit.shelf(q.S(3), 1.4, 2, r, [0xffffff, 0xcfe4e0, 0xd8443a]); q.W(1.6)('box', T.glow, 0xd8443a, 0, 1.6, 0.02, 0.5, 0.16, 0.02); q.W(1.6)('box', T.glow, 0xd8443a, 0, 1.43, 0.02, 0.16, 0.5, 0.02); },
      south: (s, q, r) => { for (const z of [2.2, 4.2]) kit.table(q.C(3.8, z), 3, 0.7, 3, WOOD, 0x3f6a8c); kit.screen(q.S(3.6), 2.2, 0.95, 0xdfe8ea); kit.shelf(q.E(1.4), 2, 2.1, r); kit.desk(q.S(5.8), 1.2); q.E(4.4)('box', T.plain, 0x8fc0d8, 0, 1, 0.03, 1.8, 1.1, 0.03); kit.plant(q.S(1), r); },
      small: (s, q, r) => { kit.crates(q.S(1.7), r, 3, 0.75); kit.shelf(q.E(1), 1.6, 2, r); } },
    { cabin: { colour: 0x6d5476 }, // D: officers' cabins, cinema, library
      north: (s, q, r) => { const f = q.N(3.4); f('box', T.plain, 0x15171a, 0, 0.6, 0.04, 4.4, 1.9, 0.05); f('box', T.glow, 0x8fb8d0, 0, 0.68, 0.075, 4.2, 1.74, 0.01); s.add('box', T.fabric, 0x5a2f33, 42.35, LEVELS[3], 429.9, 6.7, 0.02, 7.2); for (const z of [3.6, 5.3]) for (const u of [2.2, 3.7, 5.2]) kit.sofa(q.C(u, z + 0.9, 2), 1.3, 0x7a2f35); for (const u of [0.35, 6.5]) f.sub(u - 3.4, 0.4)('box', T.plain, BLACK, 0, 0, 0, 0.4, 1.2, 0.4, true); void r; },
      south: (s, q, r) => { for (const p of [1.4, 3.6, 5.8]) kit.shelf(q.S(p), 2, 2.2, r); kit.shelf(q.E(4.4), 2.4, 2.2, r); kit.rug(q.C(3.6, 3.6), 3.4, 2.4, 0x3f5a4c); kit.table(q.C(3.6, 3.6), 2.2, 1, 2, DARK, 0x7a4632); kit.sofa(q.N(4.4), 2.2, 0x4d6b57); q.N(1.4)('box', T.wood, DARK, 0, 0, 0.35, 1.5, 1.15, 0.6, true); q.N(1.4)('box', T.plain, 0xfafafa, 0, 0.72, 0.72, 1.3, 0.04, 0.16); kit.chair(q.N(1.4).sub(0, 1.5, 2)); },
      small: (s, q, r) => { kit.desk(q.E(1.3), 1.3); kit.shelf(q.S(1), 1.4, 2, r); } },
    { front: [ // E: captain's day room and bedroom, chief engineer; conference room, pilot
      (s, q, r) => { kit.rug(q.C(2.8, 2.8), 3.6, 2.6, 0x7a2f35); kit.sofa(q.N(2.4), 2.6, 0x2f4a66); kit.sofa(q.W(3.2), 1.8, 0x2f4a66); kit.low(q.C(2.6, 2.2), 1.1, 0.6); kit.desk(q.S(4.8).sub(0, 0), 1.7, DARK); kit.shelf(q.S(2.6), 1.6, 2.1, r); kit.screen(q.E(3.4), 1.2, 1.2); kit.plant(q.N(0.5), r); kit.picture(q.N(4.8), 1, 0x5f86a3, 1.4); { const f = q.E(4.6); f('ball', T.plain, 0x3f7fa8, 0, 0.75, 0.5, 0.5, 0.5, 0.5); f('box', T.wood, DARK, 0, 0, 0.5, 0.3, 0.76, 0.3, true); } },
      (s, q, r) => cabin(s, 30.2, 37.1, 432.05, 437.95, LEVELS[4], { colour: 0x7a2f35, r }), (s, q, r) => cabin(s, 30.2, 37.1, 438.05, 443.8, LEVELS[4], { colour: 0x3f6b57, r })],
      north: (s, q, r) => { kit.table(q.C(3.7, 3.8, 1), 4.6, 1.3, 5, DARK, 0x2b3138); kit.screen(q.N(3.6), 1.9, 1.1); kit.plant(q.N(6.3), r); kit.plant(q.S(0.6), r); kit.closet(q.S(4.6), 1.8, DARK, 1); kit.picture(q.S(2.2), 1.1, 0x5f86a3, 1.4); },
      south: (s, q, r) => { kit.bed(q.S(2), 1.5, 0x9a7a3a); kit.desk(q.E(5.4), 1.3); kit.sofa(q.E(2.8), 2, 0x8a7a5a); kit.low(q.C(4.8, 2.8, 1), 0.9, 0.5); kit.closet(q.N(1.6), 1.6); kit.basin(q.N(3.6), 0.8); kit.tub(q.N(5.5)); kit.plant(q.S(4), r); },
      small: (s, q) => { kit.wc(q.E(0.7)); kit.basin(q.E(1.8), 0.7); } },
  ];
  LEVELS.slice(0, 5).forEach((y, k) => between(30, 46, y, y + H, 426, 444, 42, () => {
    const s = sheet(), r = rng(900 + k), d = DECKS[k], paint = [0xf4f1e8, 0xe8edee, 0xeef0e6, 0xf0ebe0, 0xefe6d8][k], w = (alongX, fixed, a, b, holes) => wall(s, alongX, fixed, a, b, y, ROOM, holes, 0.1, T.plaster, paint);
    w(false, 37.15, 426.2, 443.8, [door(427.2, 0.55), door(433, 0.55), door(439, 0.55)]); w(false, 38.85, 426.2, 433.75, [door(430, 0.55)]); w(false, 38.85, 436.25, 443.8, [door(440, 0.55)]);
    w(true, 432, 30.2, 37.1, k === 4 ? [door(34, 0.55)] : []); w(true, 438, 30.2, 37.1, []); w(true, 433.72, 38.9, 45.8, [door(44, 0.55)]); w(true, 436.28, 38.9, 45.8, []); w(false, 42.3, 433.77, 436.23, []);
    [[426.2, 431.95], [432.05, 437.95], [438.05, 443.8]].forEach(([a, b], i) => { if (d.cabin) cabin(s, 30.2, 37.1, a, b, y, { ...d.cabin, colour: dim(d.cabin.colour, 1 + i * 0.15), r }); else { d.front[i](s, room(s, 30.2, 37.1, a, b, y), r); if (k < 4 || !i) for (const x of [32, 35]) lamp(s, x, y, (a + b) / 2, 1.2, 0.3); } });
    d.north(s, room(s, 38.9, 45.8, 426.2, 433.67, y), r); d.south(s, room(s, 38.9, 45.8, 436.33, 443.8, y), r); d.small(s, room(s, 42.35, 45.8, 433.77, 436.23, y), r);
    for (const z of [428.4, 431.8, 438.4, 441.8]) lamp(s, 42.4, y, z, 1.4, 0.3); lamp(s, 44, y, 435, 0.4, 0.4); for (const z of [428.5, 432, 438, 441.5]) lamp(s, 38, y, z, 0.25, 1.2); stairs(at(s, 38.9, y, SHIP, 1), T.metal, 0x8d959b);
    s.add('box', T.fabric, [0x5f7a86, 0x7a5a4a, 0x4f6a56, 0x6a5a78, 0x7a3a3a][k], 38, y, SHIP, 1.3, 0.015, 17.4); for (const z of [429, 436.9, 442.3]) { s.add('box', T.wood, WOOD, 37.24, y + 0.92, z, 0.05, 0.07, 1.6); } { const f = at(s, 38.8, y, 432.6, 3); f('cyl', T.metal, 0xd02a22, 0, 0.7, 0.12, 0.17, 0.5, 0.17); f('box', T.glow, 0x40c070, 0, 2, 0.02, 0.5, 0.2, 0.03); }
    return s;
  }, true));
  // The bridge
  between(30, 46, LEVELS[5], LEVELS[5] + H, 424, 446, 45, () => {
    const s = sheet(), r = rng(950), y = LEVELS[5], paint = 0xe6e8e4, w = (alongX, fixed, a, b, holes) => wall(s, alongX, fixed, a, b, y, ROOM, holes, 0.1, T.plaster, paint), front = room(s, 30.2, 37.1, 426.2, 443.8, y);
    w(false, 37.15, 426.2, 443.8, [door(430, 0.7), door(440, 0.7), { at: 435, half: 1.6, lo: 0.95, hi: 2.1, glass: true }]); w(false, 38.85, 426.2, 433.75, [door(430, 0.55)]); w(false, 38.85, 436.25, 443.8, [door(438, 0.55)]); w(true, 433.72, 38.9, 45.8, [door(44, 0.55)]); w(true, 436.28, 38.9, 45.8, []); w(false, 42.3, 433.77, 436.23, []); w(false, 42.6, 436.33, 443.8, [door(440.5, 0.5)]);
    for (const p of [3, 8.8, 14.6]) kit.panel(front.W(p).sub(0, 0.7), 4.4, r); for (const p of [2.4, 7.6, 10, 15.2]) kit.helm(front.C(3.4, p, 3).sub(0, 0)); { const f = front.C(2.6, 8.8, 1); f('box', T.metal, 0x3c454c, 0, 0, 0.1, 0.5, 1, 0.4, true); f('cyl', T.wood, DARK, 0, 1.1, 0.36, 0.6, 0.06, 0.6, false, QUARTER - 0.3); }
    for (let i = 0; i < 6; i++) { const f = at(s, 30.35, y, 427.5 + i * 3, 1); f('box', T.plain, 0x15171a, 0, 2.38, 0.2, 1.5, 0.28, 0.16); f('box', T.glow, [0x59c08a, 0x4f86a8, 0xe0b040][i % 3], 0, 2.41, 0.285, 1.4, 0.22, 0.01); }
    kit.sofa(front.E(8.8), 2.6, 0x2f4a66); kit.table(front.C(5.2, 2.2, 1).sub(0, 0), 1.4, 0.9, 1, DARK, 0x2b3138); kit.low(front.C(5.1, 8.8, 1), 1.2, 0.5); for (const z of [424.6, 445.4]) { const f = at(s, 32.4, y, z, z < SHIP ? 0 : 2); kit.panel(f.sub(0, 0), 2.2, r); } for (const x of [32.5, 35.5]) for (const z of [428, 432, 438, 442]) lamp(s, x, y, z, 0.4, 0.4);
    const chart = room(s, 38.9, 45.8, 426.2, 433.67, y), rest = room(s, 38.9, 42.55, 436.33, 443.8, y), wash = room(s, 42.65, 45.8, 436.33, 443.8, y);
    { const f = chart.C(3.6, 4); f('box', T.wood, DARK, 0, 0, 0, 2.4, 0.88, 1.3, true); f('box', T.plain, 0xe6eef0, 0, 0.88, 0, 2, 0.01, 1); f('box', T.plain, 0x9fc4d4, 0.3, 0.885, 0.1, 1, 0.01, 0.7); f('box', T.glow, LAMP, -1, 1.3, 0.4, 0.2, 0.1, 0.2); f('box', T.metal, BLACK, -1, 0.88, 0.4, 0.03, 0.42, 0.03); } kit.shelf(chart.E(3.8), 2.6, 2.1, r); kit.desk(chart.N(2.2), 1.5); kit.closet(chart.N(5.6), 1.6, 0x8a9aa5); kit.screen(chart.S(2.2), 1.4, 1.1, 0x5fae9a); kit.sofa(chart.E(6.3), 1.6, 0x2f4a66);
    kit.kitchen(rest.E(5.6).sub(0, 0), 2.2); kit.table(rest.C(1.6, 5.2, 1), 1.4, 0.8, 2); kit.sofa(rest.S(1.8), 1.8, 0x7a4632); kit.wc(wash.N(0.8)); kit.basin(wash.N(2), 0.8); kit.shower(wash.E(3)); kit.lockers(wash.S(1.5), 6); lamp(s, 42.4, y, 430, 1.4, 0.3); lamp(s, 40.7, y, 440, 0.4, 1.2); lamp(s, 44.2, y, 440, 0.4, 0.4);
    rail(s, 38.95, 433.9, 38.95, 434.95, y, YELLOW); rail(s, 42, 435.1, 42, 433.9, y, YELLOW); // the stairs end here
    return s;
  }, true);

  // The engine room: main engine, generators, catwalks around the stairs, a control room; the funnel ends in its ceiling
  between(28, 52, HOLD, DECK, 424.3, 445.7, 45, () => {
    const s = sheet(), r = rng(980), green = 0x4f7a68, cream = 0xe6e2d2, y = HOLD;
    for (let k = 0; k < 4; k++) stairs(at(s, 38.9, y + k * H, SHIP, 1), T.metal, 0x8d959b);
    const walk = (x0, x1, z0, z1, k, sides) => { const h = y + k * H; floor(s, T.metal, 0x7d858a, [x0, x1, z0, z1], h, [], { ceiling: false, thick: 0.08 }); if (sides.includes('n')) rail(s, x0, z0, x1, z0, h, YELLOW); if (sides.includes('s')) rail(s, x0, z1, x1, z1, h, YELLOW); if (sides.includes('w')) rail(s, x0, z0, x0, z1, h, YELLOW); if (sides.includes('e')) rail(s, x1, z0, x1, z1, h, YELLOW); };
    walk(36, 38.9, 433.7, 436.3, 1, 'ws'); walk(36, 46.5, 432.4, 433.7, 1, 'nwe'); walk(36, 38.9, 433.7, 436.3, 2, 'wn'); walk(36, 44, 436.3, 437.9, 2, 'w'); walk(42.4, 44, 437.9, 440.4, 2, 'ws'); walk(36, 38.9, 433.7, 436.3, 3, 's'); walk(30, 36, 433.7, 436.3, 3, 'swn'); walk(36, 38.9, 432.4, 433.7, 3, 'e'); walk(34.6, 36, 426, 433.7, 3, 'wn'); walk(36, 47, 425.4, 426.7, 3, 'nse');
    for (const x of [30.5, 36.2, 43.6]) for (const z of [433.9, 436.4]) if (x !== 36.2 || z < 435) s.add('box', T.metal, GREY, x, y, z, 0.16, x < 36 ? 3 * H : H, 0.16);
    // main engine
    const f = at(s, 42, y, 429.4, 0); f('box', T.metal, GREY, 0, 0, 0, 12.6, 0.5, 4, true); f('box', T.metal, green, 0, 0.5, 0, 12, 2.6, 3.4, true); f('box', T.metal, dim(green, 0.85), 0, 3.1, 0, 11.6, 2, 2.6, true); f('box', T.metal, GREY, 0, 5.1, 0, 11.4, 0.15, 2.9, true);
    for (let i = 0; i < 7; i++) { const u = i * 1.6 - 4.8; f('cyl', T.metal, cream, u, 5.25, 0, 1.1, 0.7, 1.1, true); f('box', T.metal, STEEL, u, 5.95, 0, 0.4, 0.3, 0.4); f('box', T.metal, 0xb0483c, u, 5.6, -0.8, 0.14, 0.14, 0.9); for (const v of [-1.72, 1.72]) { f('box', T.metal, dim(green, 1.2), u, 1, v, 1.2, 1.5, 0.05); f('cyl', T.metal, STEEL, u + 0.45, 1.65, v, 0.12, 0.12, 0.12, false, QUARTER); } f('box', T.metal, 0xc9a24a, u + 0.6, 3.2, 1.36, 0.09, 1.8, 0.09); }
    f('cyl', T.metal, 0xb9b3a4, 0, -0.9, -1.75, 0.95, 11.4, 0.95, false, 0, QUARTER); f.solid(0, 4.3, -1.75, 11.4, 0.95, 0.95); f('cyl', T.metal, YELLOW, 6.4, 0.3, 0, 3, 0.35, 3, false, 0, QUARTER); f('cyl', T.metal, STEEL, 8, 0.3, 0, 0.6, 3.6, 0.6, false, 0, QUARTER); f.solid(6.4, 0.5, 0, 0.4, 2.6, 2.6); f.solid(8.2, 0.7, 0, 3.2, 0.6, 0.6); for (const u of [-3.4, 3.4]) f('cyl', T.metal, 0x59636b, u, 4.1, 1.9, 1.3, 1.3, 1.3);
    beam(s, T.metal, 0xb9b3a4, [47.4, -1, 427.7], [50.7, -0.6, 433.5], 0.8); beam(s, T.metal, 0xb9b3a4, [50.7, -0.7, 433.2], [50.7, -0.7, 436.8], 0.8);
    for (let i = 0; i < 3; i++) { const g = at(s, 31.6 + i * 4.6, y, 442.4, 0), c = [0x3f6a8c, 0x3f6a8c, 0xc9784a][i]; g('box', T.metal, GREY, 0, 0, 0, 3.8, 0.3, 1.9, true); g('box', T.metal, c, -0.7, 0.3, 0, 2.2, 1.5, 1.3, true); g('cyl', T.metal, dim(c, 0.8), 1.1, 0.35, 0, 1.4, 1.3, 1.4, false, 0, QUARTER); g.solid(1.1, 0.3, 0, 1.3, 1.4, 1.3); for (let k = 0; k < 4; k++) g('box', T.metal, cream, -1.5 + k * 0.5, 1.8, 0, 0.35, 0.3, 0.7); g('box', T.metal, 0xb9b3a4, -0.7, 2.1, 0.45, 2.2, 0.25, 0.25); g('box', T.plain, 0x20262b, 0.4, 1, -0.95, 0.6, 0.8, 0.2, true); g('box', T.glow, 0x59c07a, 0.4, 1.5, -1.06, 0.4, 0.2, 0.01); beam(s, T.metal, 0xb9b3a4, [30.9 + i * 4.6, y + 2.2, 442.85], [30.9 + i * 4.6, 5.3, 445.2], 0.25, false); }
    for (const [x, z, h, c] of [[30, 426.2, 5, cream], [32.4, 426.2, 5, 0xc9a24a], [30, 429, 3.6, 0x9ab0bc]]) { s.add('cyl', T.metal, c, x, y, z, 1.9, h, 1.9); s.solid(x, y, z, 1.6, h, 1.6); s.add('cyl', T.metal, GREY, x, y + h, z, 1.2, 0.2, 1.2); s.add('box', T.metal, GREY, x, y + h, z, 0.2, 5.4 - h - y - 0.4 + HOLD + 0.4, 0.2); }
    for (const [z, h, c, w] of [[424.9, 4.6, 0x3f7a4c, 0.3], [425.4, 4.9, 0xb0483c, 0.2], [445.1, 4.6, 0x3f6a8c, 0.3], [444.6, 5, 0xc9a24a, 0.2], [438.6, 5, 0x9aa0a4, 0.25], [432, 5.1, 0x9aa0a4, 0.4]]) s.add('box', T.metal, c, 40, h, z, 23.4, w, w); for (const x of [29, 34, 46, 51]) for (const [z, c] of [[424.7, 0x3f7a4c], [445.3, 0x3f6a8c]]) { s.add('box', T.metal, c, x, y, z, 0.2, 10.6, 0.2); s.add('cyl', T.metal, 0xc03028, x, y + 1.2, z + (z < SHIP ? 0.25 : -0.25), 0.4, 0.06, 0.4, QUARTER); }
    { const w = at(s, 28.2, y, 439, 1); w('box', T.wood, WOOD, 0, 0.82, 0.4, 2.6, 0.08, 0.8, true); w('box', T.metal, 0x3f6a8c, 0, 0, 0.4, 2.4, 0.82, 0.7); w('box', T.wood, 0xb98d5c, 0, 1.2, 0.03, 2.6, 1.1, 0.04); for (let i = 0; i < 9; i++) w('box', T.metal, [STEEL, 0xb0483c, BLACK][i % 3], i * 0.27 - 1.1, 1.35 + i % 2 * 0.35, 0.07, 0.07, 0.35, 0.04); w('box', T.metal, 0x3f6a8c, 0.8, 0.9, 0.4, 0.25, 0.25, 0.4); } kit.crates(at(s, 28.2, y, 433.4, 1), r, 3, 0.8); kit.lockers(at(s, 51.8, y, 441, 3), 6);
    // control room at level 0
    { const x0 = 44, x1 = 51.8, z0 = 438, z1 = 445.6, pale = 0xe4e8e6; floor(s, T.tile, 0xb9c4c8, [x0, x1, z0, z1], 0, [], { ceiling: false }); wall(s, false, x0 + 0.05, z0, z1, 0, 2.5, [door(439.3, 0.6), win(442.6, 1.5, false, 0.95, 2)], 0.1, T.metal, pale); wall(s, true, z0 + 0.05, x0 + 0.1, x1, 0, 2.5, [win(46.2, 1.4, false, 0.95, 2), win(49.6, 1.4, true, 0.95, 2)], 0.1, T.metal, pale); s.block(T.metal, pale, (x0 + x1) / 2, 2.5, (z0 + z1) / 2, x1 - x0, 0.1, z1 - z0); for (const [x, z] of [[44.1, 438.1], [51.6, 438.1]]) s.add('box', T.metal, GREY, x, y, z, 0.2, 5.6, 0.2); const q = room(s, x0 + 0.1, x1, z0 + 0.1, z1, 0); kit.panel(q.S(3.6), 5.2, r); kit.helm(q.S(2.4).sub(0, 1.9, 2)); kit.helm(q.S(4.8).sub(0, 1.9, 2)); kit.desk(q.E(3), 1.4); kit.sofa(q.N(3.4), 1.8, 0x3f6a8c); for (const x of [46, 49.6]) s.add('box', T.glow, LAMP, x, 2.42, 441.8, 1.4, 0.06, 0.3); }
    for (const x of [31, 35, 45.5, 50]) for (const z of [429.4, 440.6]) if (x < 44 || z < 435) { s.add('box', T.glow, LAMP, x, 5.42, z, 1.6, 0.1, 0.35); } for (const x of [33, 46]) s.add('box', T.glow, LAMP, x, 5.42, 435, 1.4, 0.1, 0.35);
    return s;
  }, true);
  W.dry = [{ x: 1.05, z: SHIP, w: 50.6, l: 10.7, lo: HOLD }];
  far(-9, 6, SHIP, 74, ship, () => {
    const s = sheet(), b = (c, x, y, z, w, h, l) => s.add('box', T.metal, c, x, y, z, w, h, l), prism = (c, lo, hi, long, wide) => s.bricks.push(['prism', T.metal, c, -50 - long / 2, (lo + hi) / 2, SHIP, wide, long, hi - lo, QUARTER, -QUARTER, 0]);
    b(NAVY, 1, LINE, SHIP, 101.6, 6.7, 21.4); b(RED, 1, KEEL + 0.3, SHIP, 101.6, 4.9, 21.4); b(NAVY, 56.7, LINE + 0.2, SHIP, 10, 6.5, 18.6); prism(NAVY, LINE, 5.5, 28.5, 21.4); prism(NAVY, 5.4, 6.9, 29, 21.4); prism(RED, KEEL + 0.4, LINE, 24, 20.6); s.add('prism', T.metal, NAVY, -56, 0, SHIP, 0.01, 0.01, 0.01);
    for (const h of [0, 2]) { const x = (BULK[h] + BULK[h + 1]) / 2; load[h].forEach((c, j) => { const z = SHIP - 9.1 + CW / 2 + j * STEP; b(c.paint[c.n - 1], x - 3.2, DECK + 1, z, LONG - 0.4, c.n * CH - 0.2, CW - 0.1); }); }
    b(IVORY, 38, DECK, SHIP, 15.6, 17.1, 17.6); b(0x33434c, 32.4, LEVELS[5] + 0.9, SHIP, 4.6, 1.4, 21.2); b(IVORY, 32.4, LEVELS[5] + 2.3, SHIP, 4.8, 0.7, 21.6); b(NAVY, 49.3, DECK, SHIP, 4.3, 18.8, 4.7); for (const d of [-9.4, 9.4]) b(0xe8641c, 53, 8.6, SHIP + d, 6, 2, 1.9);
    return s;
  });

  // ---- Motor yacht "ATLIT" alongside the quay: stern at x 101.6, bow at x 138; decks one storey apart, the same stair well through all of them ----
  {
    const CZ = 425.4, L = -2.2, M = L + H, U = M + H, S = U + H, HALF = 4.1, INNER = 3.94, WAIST = 123, KEEL = -3.4, WATER = -1.6, HOUSE = 3, WALLS = 2.94;
    const HULL = 0xf7f7f4, TEAK = 0xb98d5e, SMOKE = 0x20262c, TINT = 0x6d8794, CREAM = 0xe4dac8, SAND = 0xcbb89a, WALNUT = 0x6b4a34, BLUE = 0x2b4a6b, MAPLE = 0xd2b48c;
    const WELLS = [119.6, 122.9, CZ + 0.45, CZ + 2.85], HATCH = [130, 131, CZ - 0.5, CZ + 0.5], CABIN = [[127, 3], [128.5, 2.6], [130, 2.05], [131.2, 1.5], [132.2, 0.95]];
    // Half width of the hull. Straight up to WAIST, then a bow that leans forward and opens upwards
    const line = (list, y) => { let i = 1; while (i < list.length - 1 && y > list[i][0]) i++; const [a, b] = [list[i - 1], list[i]], t = Math.min(1, Math.max(0, (y - a[0]) / (b[0] - a[0]))); return a[1] + (b[1] - a[1]) * t; };
    const tip = y => line([[KEEL, 131], [L, 134], [WATER, 134.8], [M, 137], [2.6, 138.2]], y), beam0 = y => line([[KEEL, 0.3], [-2.8, 3.3], [L, 3.98], [WATER, HALF]], y), power = y => line([[KEEL, 1.9], [WATER, 2.1], [M, 2.4], [2.6, 2.6]], y);
    const wide = (x, y) => { const s = Math.max(0, x - WAIST) / (tip(y) - WAIST); return Math.max(0.03, beam0(y) * (1 - Math.min(1, s) ** power(y))); };
    const STATIONS = [0, 0.12, 0.25, 0.37, 0.48, 0.58, 0.67, 0.75, 0.82, 0.88, 0.93, 0.97, 1], rimOf = s => 1.3 + 1.1 * s ** 1.6, along = (s, y) => WAIST + s * (tip(y) - WAIST);
    // A surface through rows of points; seen from the side where x runs to the right and the rows go up (flip: from behind)
    function skin(s, rows, colour, flip = false, layer = T.plain) {
      const n = rows[0].length, index = [];
      for (let i = 0; i + 1 < rows.length; i++) for (let j = 0; j + 1 < n; j++) { const a = i * n + j, c = a + n; index.push(...(flip ? [a, c, a + 1, a + 1, c, c + 1] : [a, a + 1, c, a + 1, c + 1, c])); }
      (s.meshes ??= []).push({ position: new Float32Array(rows.flat(2)), index: new Uint32Array(index), layer, colour });
    }
    // A wall in three bands: white, dark with the windows, white. Doors have no glass
    function band(s, alongX, fixed, a, b, y, hs, holes, colours = [HULL, SMOKE, HULL], thick = 0.12) {
      for (let i = 0; i < 3; i++) wall(s, alongX, fixed, a, b, y + hs[i], hs[i + 1] - hs[i], holes.filter(o => o.lo < hs[i + 1] && o.hi > hs[i]).map(o => ({ at: o.at, half: o.half, lo: Math.max(0, o.lo - hs[i]), hi: Math.min(hs[i + 1], o.hi) - hs[i] })), thick, T.plain, colours[i]);
      for (const o of holes.filter(o => o.glass)) {
        const f = at(s, alongX ? o.at : fixed, y, alongX ? fixed : o.at, alongX ? 0 : 1); f('frame', T.metal, 0x3a4148, 0, o.lo - 0.03, 0, 2 * o.half + 0.08, o.hi - o.lo + 0.06, thick + 0.05);
        if (!o.open) f.pane(TINT, 0, o.lo, 0, 2 * o.half, o.hi - o.lo, 0.03);
      }
    }
    const pane = (at, half, open = false) => win(at, half, open, 0.75, 2.2), port = (at, half, open = false) => win(at, half, open, 0.75, 1.55);
    // A white edge along points [[x, z], ...] with a steel rail on it
    function edge(s, points, lo, hi, high = 0.55) {
      for (let i = 0; i + 1 < points.length; i++) { const [[a, b], [c, d]] = [points[i], points[i + 1]]; s.block(T.plain, HULL, (a + c) / 2, lo, (b + d) / 2, Math.hypot(c - a, d - b) + 0.06, hi - lo, 0.09, Math.atan2(b - d, c - a)); if (high) rail(s, a, b, c, d, hi, STEEL, high); }
    }
    // A deck from a to b, half as wide as w, with rounded ends [[distance beyond, half width], ...]
    function deck(s, y, a, b, w, tail, nose, holes, { thick = SLAB, top = TEAK, high = 0.55, rim = 0.32 } = {}) {
      floor(s, top === TEAK ? T.wood : T.plain, top, [a, b, CZ - w, CZ + w], y, holes, { thick });
      const ends = [[a, w], ...tail.map(([d, h]) => [a - d, h])].reverse(), front = [[b, w], ...nose.map(([d, h]) => [b + d, h])];
      for (const list of [ends, front]) {
        for (const [h, colour, flip, layer] of [[y, top, true, top === TEAK ? T.wood : T.plain], [y - thick, HULL, false, T.plain]]) skin(s, [-1, 1].map(side => list.map(([x, half]) => [x, h, CZ + side * half])), colour, flip, layer);
        for (let i = 0; i + 1 < list.length; i++) s.solid((list[i][0] + list[i + 1][0]) / 2, y - thick, CZ, list[i + 1][0] - list[i][0], thick, 2 * Math.min(list[i][1], list[i + 1][1]));
      }
      const ring = [...ends, ...front]; for (const side of [-1, 1]) edge(s, ring.map(([x, half]) => [x, CZ + side * half]), y - thick - 0.06, y + rim, high);
      for (const [x, half] of [ends[0], front.at(-1)]) edge(s, [[x, CZ - half], [x, CZ + half]], y - thick - 0.06, y + rim, high);
    }
    // Windscreen that leans back; its foot at x 127. open: which of the five panes is missing
    function screen(s, y, open) {
      const foot = 127, back = 0.9, tall = 1.3, lean = Math.atan2(back, tall), long = Math.hypot(back, tall), x = foot - back / 2, step = 2 * HOUSE / 5;
      s.block(T.plain, HULL, foot - 0.06, y, CZ, 0.12, 0.9, 2 * HOUSE); s.block(T.plain, HULL, foot - back, y + 2.2, CZ, 0.2, ROOM - 2.2, 2 * HOUSE);
      for (let i = 0; i <= 5; i++) s.add('box', T.plain, SMOKE, x, y + 1.55 - long / 2, CZ - HOUSE + i * step, 0.1, long, 0.14, 0, 0, lean);
      for (let i = 0; i < 5; i++) {
        const z = CZ - HOUSE + (i + 0.5) * step; if (i === open) continue;
        s.pane(T.plain, TINT, x, y + 1.55 - long / 2, z, step - 0.14, long, 0.03, -lean, QUARTER);
        for (let k = 0; k < 3; k++) s.solid(foot - back * (k + 0.5) / 3, y + 0.9 + tall * k / 3, z, 0.3, tall / 3, step);
      }
      for (const side of [-1, 1]) {
        const z = CZ + side * HOUSE, corner = [[[foot - back, y + 0.9, z], [foot, y + 0.9, z]], [[foot - back, y + 2.2, z], [foot - back, y + 2.2, z]]];
        s.block(T.plain, HULL, x, y, z, back, 0.9, 0.12); s.solid(foot - 0.65, y + 0.9, z, 0.5, 0.9, 0.1); for (const flip of [false, true]) skin(s, corner, SMOKE, flip);
      }
    }
    const BANDS = [0, 0.65, 2.3, ROOM], yacht = [];

    // Hull, open decks, stern and foredeck
    yacht.push(between(98, 139, -3.5, 4, 419.5, 430.5, 160, () => {
      const s = sheet(), deckEnds = [123, 125, 127, 128.5, 130, 131, 132, 133, 134, 135, 136, 136.7];
      for (const side of [-1, 1]) {
        const flip = side < 0, z = CZ + side * (HALF - 0.08), rows = (ys, colour, inset = 0, f = flip, cols = STATIONS) => skin(s, ys.map(y => cols.map(k => { const h = typeof y === 'function' ? y(k) : y, x = along(k, h); return [x, h, CZ + side * Math.max(0.02, wide(x, h) - inset)]; })), colour, f, colour === HULL ? GLOSS : T.plain);
        rows([WATER, -1.3], BLUE); rows([-1.3, -0.6, 0, M, ...[0.35, 0.7, 1].map(t => k => M + (rimOf(k) - M) * t)], HULL);
        rows([k => Math.min(0.05, 2.1 * k - 0.95), 0.05], SMOKE, -0.02, flip, STATIONS.slice(0, 5)); // the dark band runs out in a point
        rows([M - 0.05, k => (M + rimOf(k)) / 2, rimOf], HULL, 0.12, !flip, STATIONS.slice(0, -1));
        skin(s, [KEEL, -2.8, L, WATER].map(y => [[104.4, y, CZ + side * beam0(y)], ...STATIONS.map(k => [along(k, y), y, CZ + side * wide(along(k, y), y)])]), 0x7c2f2c, flip);
        skin(s, [0.15, -0.03].map(inset => STATIONS.map(k => { const y = rimOf(k), x = along(k, y); return [x, y + 0.02, CZ + side * Math.max(0.02, wide(x, y) - inset)]; })), TEAK, !flip, T.wood);
        // what the drone can hit
        for (const [lo, hi] of [[KEEL, -2.8], [-2.8, L], [L, WATER], [WATER, -0.6], [-0.6, M], [M, 1.4], [1.4, 2.3]]) {
          const y = (lo + hi) / 2, spot = k => [along(k, y), CZ + side * (wide(along(k, y), y) - 0.08)];
          if (hi <= WATER) s.solid((104.4 + WAIST) / 2, lo, CZ + side * (beam0(lo) - 0.1), WAIST - 104.4, hi - lo, 0.2);
          for (let i = 0; i + 1 < STATIONS.length; i++) { const top = Math.min(hi, rimOf(STATIONS[i + 1])); if (top <= lo) continue; const [[a, b], [c, d]] = [spot(STATIONS[i]), spot(STATIONS[i + 1])]; s.solid((a + c) / 2, lo, (b + d) / 2, Math.hypot(c - a, d - b) + 0.05, top - lo, 0.16, Math.atan2(b - d, c - a)); }
        }
        band(s, true, z, 104.4, WAIST, WATER, [0, 0.65, 1.65, 2.9], side < 0 ? [port(106.2, 0.6), port(109.2, 0.6), port(113, 0.45), port(115.95, 0.35), port(118.7, 0.8), port(121.6, 0.5), { at: 120, half: 0.6, lo: M - WATER, hi: 2.9 }]
          : [port(106.2, 0.6), port(109.2, 0.6), port(112.1, 0.35), { at: 114.3, half: 0.85, lo: 0.4, hi: 1.95, glass: true, open: true }, port(116.4, 0.5), port(118.5, 0.7)], undefined, 0.16);
        s.add('box', T.plain, BLUE, 113.7, WATER, CZ + side * HALF, 18.6, 0.3, 0.02); text(at(s, 107.2, 0.36, CZ + side * HALF, side < 0 ? 2 : 0), 'ATLIT', 0.5, BLUE, 0.02);
        for (const [a, b] of side < 0 ? [[104.4, 119.4], [120.6, WAIST]] : [[104.4, WAIST]]) { s.add('box', T.wood, TEAK, (a + b) / 2, 1.3, z, b - a, 0.05, 0.2); rail(s, a + 0.1, z, b, z, 1.34, STEEL, 0.45); }
        for (let i = 0; i + 1 < STATIONS.length - 1; i++) { const [a, b] = [i, i + 1].map(j => { const k = STATIONS[j], y = rimOf(k), x = along(k, y); return [x, y, CZ + side * Math.max(0.05, wide(x, y) - 0.1)]; }); for (const h of [0.24, 0.48]) beam(s, T.metal, STEEL, [a[0], a[1] + h, a[2]], [b[0], b[1] + h, b[2]], 0.045); s.add('box', T.metal, STEEL, b[0], b[1], b[2], 0.04, 0.5, 0.04); }
        // steps from the swimming platform to the deck
        for (let i = 0; i < 7; i++) s.block(T.plain, HULL, 102.65 + i * 0.27, -1.2, CZ + side * 3.2, 0.28, 0.271 * (i + 1), 1.1), s.add('box', T.wood, TEAK, 102.65 + i * 0.27, -1.2 + 0.271 * (i + 1), CZ + side * 3.2, 0.24, 0.015, 1);
        rail(s, 104.5, CZ + side * 2.6, 104.5, CZ + side * 1.95, M, STEEL, 0.95); edge(s, [[102.5, CZ + side * 3.8], [104.4, CZ + side * 3.8]], -1.2, -0.6, 0);
        for (const x of [105.3, 122]) { for (const d of [-0.16, 0.16]) s.pole(T.metal, STEEL, x + d, 1.33, z, 0.1, 0.24); }
        // The deck above stands on posts, and lamps shine under it
        s.pole(T.metal, STEEL, 107.6, M, CZ + side * 3.3, 0.12, ROOM); for (let x = 108.5; x < 127; x += 3) s.add('box', T.glow, LAMP, x, U - SLAB - 0.05, CZ + side * 3.4, 0.25, 0.03, 0.25);
      }
      // Stern: platform, door to the engine room (lifted), tender crane
      s.block(T.plain, HULL, 103, -1.5, CZ, 2.8, 0.3, 7.8); s.add('box', T.wood, TEAK, 103, -1.21, CZ, 2.6, 0.02, 7.6); s.block(T.plain, HULL, 104.48, L, CZ, 0.16, 0.6, 7.6); s.block(T.plain, 0x7c2f2c, 104.6, -2.8, CZ, 0.4, 0.6, 6.4);
      wall(s, false, 104.48, CZ - INNER, CZ + INNER, WATER, 2.14, [{ at: CZ, half: 1, lo: 0.42, hi: 2.0 }], 0.16, T.plain, HULL); at(s, 104.48, WATER, CZ, 1)('frame', T.metal, STEEL, 0, 0.36, 0, 2.14, 1.72, 0.2);
      s.block(T.plain, HULL, 103.65, 0.46, CZ, 1.4, 0.08, 2); for (const d of [-0.95, 0.95]) beam(s, T.metal, STEEL, [104.35, -0.1, CZ + d], [103.2, 0.46, CZ + d], 0.04, false); for (const d of [-2, 2]) s.add('box', T.glow, 0xbfe4ff, 101.6, -1.42, CZ + d, 0.02, 0.1, 0.5);
      { // rubber tender behind the platform
        const x = 99.9, z = CZ + 2.9, y = WATER, RUBBER = 0xc9ced0; for (const d of [-0.6, 0.6]) { s.add('cyl', T.plain, RUBBER, x, y - 1, z + d, 0.4, 2.4, 0.4, 0, 0, QUARTER); s.add('ball', T.plain, RUBBER, x - 1.2, y, z + d, 0.4, 0.4, 0.4); }
        s.add('cyl', T.plain, RUBBER, x - 1.2, y - 0.4, z, 0.4, 1.2, 0.4, QUARTER); s.block(T.plain, HULL, x, WATER, z, 2.3, 0.1, 1); s.block(T.wood, TEAK, x + 0.1, y + 0.28, z, 0.3, 0.06, 1.1); s.block(T.plain, HULL, x + 1.1, WATER, z, 0.08, 0.4, 0.9); s.block(T.plain, 0x25292d, x + 1.25, y + 0.1, z, 0.3, 0.6, 0.3);
        s.solid(x - 0.05, WATER, z, 2.8, 0.42, 1.6);
        beam(s, T.fabric, 0x2f4f6f, [x + 1.1, -1.25, z], [101.75, -1.18, z], 0.03, false);
      }
      // Main deck aft with sofa and table
      floor(s, T.wood, TEAK, [104.4, WAIST, CZ - INNER, CZ + INNER], M, [WELLS]);
      s.block(T.plain, HULL, 104.62, M, CZ, 0.3, 0.8, 3.9); kit.sofa(at(s, 104.8, M, CZ, 1), 3.7, CREAM); { const f = at(s, 106.75, M, CZ, 1); f('box', T.wood, WALNUT, 0, 0.68, 0, 2.6, 0.06, 1); for (const u of [-0.8, 0.8]) f('box', T.metal, STEEL, u, 0, 0, 0.12, 0.68, 0.5); f.solid(0, 0.6, 0, 2.6, 0.14, 1); f('cyl', T.plain, 0xdfe8ea, 0, 0.74, 0, 0.3, 0.12, 0.3); for (const u of [-0.8, 0, 0.8]) kit.chair(f.sub(u, 0.95, 2), WALNUT); }
      for (const d of [-2.5, 2.5]) kit.plant(at(s, 110.4, M, CZ + d, 3), rng(5)); for (const d of [-1.5, 1.5]) s.add('box', T.glow, LAMP, 108.7, U - SLAB - 0.05, CZ + d, 0.5, 0.03, 0.5);
      // Foredeck with its open hatch
      for (const [cols, a, b] of [[deckEnds, -9, -0.5], [deckEnds.slice(0, 5), -0.5, 0.5], [deckEnds.slice(5), -0.5, 0.5], [deckEnds, 0.5, 9]]) skin(s, [a, b].map(d => cols.map(x => { const h = wide(x, M) - 0.08; return [x, M, CZ + Math.max(-h, Math.min(h, d))]; })), TEAK, true, T.wood);
      deckEnds.slice(1).forEach((x1, i) => { const x0 = deckEnds[i], h = wide(x1, M) - 0.06; for (const [a, b, c, d] of cut([[x0, x1, CZ - h, CZ + h]], HATCH)) s.block(T.plain, 0xeeece6, (a + b) / 2, M - SLAB, (c + d) / 2, b - a, SLAB - 0.01, d - c); });
      for (const [x, z, w, l] of [[129.97, CZ, 0.06, 1.12], [131.03, CZ, 0.06, 1.12], [130.5, CZ - 0.53, 1, 0.06], [130.5, CZ + 0.53, 1, 0.06]]) s.block(T.plain, HULL, x, M, z, w, 0.14, l);
      s.bricks.push(['box', T.plain, HULL, 131.36, M + 0.55, CZ, 0.06, 1, 1.1, 0, 0, -0.62]); s.solid(131.3, M + 0.1, CZ, 0.3, 0.8, 1.05);
      s.add('soft', T.fabric, CREAM, 128.35, M + 0.1, CZ, 1.9, 0.3, 3); s.solid(128.35, M, CZ, 1.9, 0.38, 3); s.block(T.plain, HULL, 128.35, M, CZ, 2, 0.14, 3.1); for (const d of [-1, 0, 1]) s.add('soft', T.fabric, BLUE, 127.65, M + 0.38, CZ + d, 0.4, 0.14, 0.7);
      s.block(T.metal, STEEL, 133.6, M, CZ, 0.7, 0.35, 0.6); for (const d of [-0.42, 0.42]) s.add('cyl', T.metal, STEEL, 133.6, M + 0.2, CZ + d, 0.4, 0.24, 0.4, QUARTER); beam(s, T.metal, GREY, [133.9, M + 0.3, CZ], [137.4, 2.2, CZ], 0.07, false); s.block(T.metal, STEEL, 137.5, 2.2, CZ, 1.1, 0.12, 0.3); s.add('box', T.metal, STEEL, 137.95, 2.12, CZ, 0.34, 0.08, 0.5, 0, 0, 0.9);
      s.pole(T.metal, STEEL, 136.6, M, CZ, 0.05, 3); s.add('box', T.fabric, BLUE, 136.2, 3, CZ, 0.7, 0.45, 0.02); for (const d of [-1.3, 1.3]) for (const u of [-0.16, 0.16]) s.pole(T.metal, STEEL, 134 + u, M, CZ + d * 0.8, 0.1, 0.26);
      // Balcony of the owner's cabin, let down from the hull
      s.block(T.plain, HULL, 114.3, -1.34, CZ + HALF + 0.55, 1.7, 0.12, 1.1); s.add('box', T.wood, TEAK, 114.3, -1.22, CZ + HALF + 0.55, 1.6, 0.02, 1); for (const u of [-0.8, 0.8]) { rail(s, 114.3 + u, CZ + HALF + 0.05, 114.3 + u, CZ + HALF + 1.05, -1.2, STEEL, 0.9); }
      // Ropes, fenders and the gangway to the quay
      for (const [a, b] of [[[96, 0.5, 418.9], [105.3, 1.45, CZ - 4]], [[108, 0.5, 418.9], [105.5, 1.45, CZ - 4]], [[132, 0.5, 418.9], [122, 1.45, CZ - 4]], [[144, 0.5, 418.9], [134, M + 0.2, CZ - 1.04]]]) beam(s, T.fabric, 0xe6dfcc, a, b, 0.05);
      for (const x of [107.5, 112.5, 117.5, 123.5, 126]) { s.add('cyl', T.plain, 0x24344a, x, -1.5, CZ - HALF - 0.32, 0.55, 1.6, 0.55); s.add('ball', T.plain, 0x24344a, x, -0.15, CZ - HALF - 0.32, 0.55, 0.5, 0.55); s.solid(x, -1.5, CZ - HALF - 0.32, 0.5, 1.7, 0.5); s.add('box', T.fabric, 0xe6dfcc, x, 0.25, CZ - HALF - 0.1, 0.04, 1.05, 0.04); }
      beam(s, T.wood, TEAK, [120, 0.12, 419.4], [120, M - 0.05, CZ - INNER], 1, true, 0.07); for (const d of [-0.5, 0.5]) { beam(s, T.metal, STEEL, [120 + d, 1.05, 419.4], [120 + d, M + 0.95, CZ - HALF], 0.04); for (const t of [0, 0.5, 1]) s.add('box', T.metal, STEEL, 120 + d, 0.12 + t * 0.53, 419.4 + t * 1.85, 0.04, 0.97, 0.04); }
      return s;
    }));

    // Houses and the decks above: walls and windows, sun deck, hardtop with mast
    yacht.push(between(105, 129, M, 12, 420.5, 430.5, 160, () => {
      const s = sheet(), r = rng(71), front = 126.1;
      band(s, true, CZ - HOUSE, 110.5, front, M, BANDS, [pane(118, 0.95, true), pane(121.5, 0.3), door(125.2, 0.5, 2.2)]); band(s, true, CZ + HOUSE, 110.5, front, M, BANDS, [pane(112.2, 0.9), pane(114.3, 0.9), pane(116.4, 0.9), door(118.4, 0.55, 2.2), pane(121.3, 0.9), pane(125, 0.7)]);
      band(s, false, 110.5, CZ - WALLS, CZ + WALLS, M, BANDS, [pane(CZ - 2.15, 0.55), { at: CZ, half: 1.35, lo: 0, hi: 2.25 }, pane(CZ + 2.15, 0.55)]); screen(s, M, 3);
      band(s, true, CZ - HOUSE, 113, front, U, BANDS, [pane(114.4, 0.9), pane(116.6, 0.9), pane(118.6, 0.75, true), pane(121, 0.7), door(124.3, 0.5, 2.2), pane(125.5, 0.42)]); band(s, true, CZ + HOUSE, 113, front, U, BANDS, [pane(114.4, 0.9), pane(116.6, 0.9), pane(118.6, 0.75), pane(121.3, 0.9), door(124.3, 0.5, 2.2), pane(125.5, 0.42)]);
      band(s, false, 113, CZ - WALLS, CZ + WALLS, U, BANDS, [pane(CZ - 2.1, 0.55), { at: CZ, half: 1.25, lo: 0, hi: 2.25 }, pane(CZ + 2.1, 0.55)]); screen(s, U, 1);
      deck(s, U, 107.6, 125.6, 3.85, [[0.5, 3.6], [0.9, 2.9]], [[1.2, 3.5], [2.1, 2.6], [2.6, 1.2]], [WELLS]);
      deck(s, S, 109.8, 124.6, 3.55, [[0.5, 3.3], [0.9, 2.6]], [[1.3, 3.15], [2.3, 2.3], [2.8, 1]], [WELLS]);
      for (const side of [-1, 1]) { // side wings that join the decks, and wipers
        const z = CZ + side * 3.8; for (const [x, y] of [[107.9, M], [110, U]]) { const a = [[[x + 0.1, y + 0.5, z], [x + 1.1, y + 0.5, z]], [[x + 1.4, U + y - M - 0.2, z], [x + 3.4, U + y - M - 0.2, z]]]; for (const flip of [false, true]) skin(s, a.map(q => q.map(([u, h, w]) => [u, h, w - (y === U ? side * 0.28 : 0)])), HULL, flip); }
      }
      // Upper deck aft: dining table, two loungers, life rafts
      kit.table(at(s, 110.9, U, CZ, 1), 2, 1, 3, TEAK, CREAM); for (const d of [-2.4, 2.4]) kit.lounger(at(s, 107.6, U, CZ + d, 1), CREAM); for (const side of [-1, 1]) { s.add('cyl', T.plain, 0xf4f4f0, 111.9, U + 0.16, CZ + side * 3.35, 0.55, 1.2, 0.55, 0, 0, QUARTER); s.solid(111.9, U + 0.5, CZ + side * 3.35, 1.2, 0.5, 0.5); }
      // Sun deck: loungers, bar under the hardtop, sofas, bath with sunbeds
      for (const d of [-2.2, -0.75, 0.75, 2.2]) kit.lounger(at(s, 110, S, CZ + d, 1), CREAM); for (const d of [-1.45, 1.45]) s.block(T.wood, TEAK, 110.6, S, CZ + d, 0.4, 0.4, 0.4);
      kit.bar(at(s, 117.2, S, CZ - 3.45, 0), 2.8, r); kit.sofa(at(s, 116.2, S, CZ + 3.4, 2), 3, CREAM); kit.low(at(s, 116.2, S, CZ + 1.9, 0), 1.4, 0.7, TEAK);
      rail(s, 120.4, CZ + 0.4, 122.95, CZ + 0.4, S, STEEL); rail(s, 122.95, CZ + 0.4, 122.95, CZ + 2.9, S, STEEL); rail(s, 119.6, CZ + 2.9, 122.95, CZ + 2.9, S, STEEL);
      s.add('cyl', T.plain, HULL, 125, S, CZ, 2.5, 0.62, 2.5); s.add('cyl', T.wood, TEAK, 125, S + 0.62, CZ, 2.6, 0.05, 2.6); s.add('cyl', T.glow, 0x3fb4cc, 125, S + 0.63, CZ, 2, 0.055, 2); s.solid(125, S, CZ, 1.8, 0.67, 2.5); s.solid(125, S, CZ, 2.5, 0.67, 1.8); for (let i = 0; i < 9; i++) { const a = i * 2.4, q = 0.25 + 0.075 * i; s.add('ball', T.plain, 0xf2fbff, 125 + q * Math.cos(a), S + 0.64, CZ + q * Math.sin(a), 0.2, 0.09, 0.2); }
      for (const side of [-1, 1]) { s.add('soft', T.fabric, CREAM, 125, S + 0.12, CZ + side * 2.15, 1.7, 0.3, 1.35); s.solid(125, S, CZ + side * 2.15, 1.7, 0.4, 1.35); }
      // Hardtop on raked legs, arch, domes, radar, aerials
      deck(s, S + 2.5, 115, 122.6, 2.9, [[0.5, 2.6], [0.8, 2]], [[0.8, 2.6], [1.3, 1.8]], [], { thick: 0.14, top: HULL, high: 0, rim: 0.03 });
      for (const side of [-1, 1]) { beam(s, T.plain, HULL, [113.4, S + 0.3, CZ + side * 3.45], [115.4, S + 2.4, CZ + side * 2.75], 0.14, true, 0.7); beam(s, T.plain, HULL, [124, S + 0.3, CZ + side * 3.35], [122.6, S + 2.4, CZ + side * 2.75], 0.1, true, 0.3); }
      for (const x of [116.4, 119, 121.4]) s.add('box', T.glow, LAMP, x, S + 2.3, CZ - 1.6, 0.4, 0.04, 0.4);
      const top = S + 2.5; for (const side of [-1, 1]) { beam(s, T.plain, HULL, [117.6, top, CZ + side * 1.5], [116.7, top + 1.3, CZ + side * 1.1], 0.14, true, 0.5); s.pole(T.plain, HULL, 119, top, CZ + side * 1.9, 0.4, 0.2); s.add('ball', T.plain, 0xfbfbf8, 119, top + 0.15, CZ + side * 1.9, 0.95, 1, 0.95); s.solid(119, top + 0.2, CZ + side * 1.9, 0.75, 0.85, 0.75); s.pole(T.metal, 0xe9ebec, 116.6, top + 1.4, CZ + side * 1, 0.03, 2.2); s.add('box', T.glow, side < 0 ? 0xe03028 : 0x40d060, 122.9, top + 0.03, CZ + side * 2.4, 0.2, 0.12, 0.08); }
      s.block(T.plain, HULL, 116.7, top + 1.3, CZ, 0.6, 0.14, 2.6); s.pole(T.plain, HULL, 116.7, top + 1.44, CZ, 0.3, 0.3); s.block(T.plain, 0xfbfbf8, 116.7, top + 1.74, CZ, 0.16, 0.14, 1.5, 0.5); s.pole(T.metal, 0xe9ebec, 116.4, top + 1.44, CZ + 0.45, 0.07, 1); s.add('box', T.glow, 0xfff4d8, 116.4, top + 2.44, CZ + 0.45, 0.12, 0.14, 0.12);
      beam(s, T.metal, STEEL, [107, U + 0.35, CZ], [106.2, U + 1.9, CZ], 0.05); s.add('box', T.fabric, 0xf2f2ee, 105.75, U + 1.25, CZ, 0.95, 0.6, 0.02); for (const h of [1.3, 1.73]) s.add('box', T.fabric, 0x2f5fb0, 105.75, U + h, CZ, 0.95, 0.09, 0.024);
      return s;
    }));

    // Below deck, aft: engine room, corridor, owner's cabin, twin cabin
    const inside = (s, alongX, fixed, a, b, y, holes = [], colour = 0xefe8dc) => wall(s, alongX, fixed, a, b, y, ROOM, holes, 0.08, T.plain, colour);
    const wash = (s, x0, x1, z0, z1, y, south) => { const q = room(s, x0, x1, z0, z1, y), w = x1 - x0, side = south ? q.S : q.N; s.add('box', T.tile, 0xc9d6da, (x0 + x1) / 2, y, (z0 + z1) / 2, w, 0.02, z1 - z0); kit.shower(side(w - 0.5), 0.9); kit.wc(side(0.4)); kit.basin(q.W((z1 - z0) * 0.55), 0.7); lamp(s, (x0 + x1) / 2, y, (z0 + z1) / 2, 0.3, 0.3); };
    function engine(f) { // along u, the gearbox at u < 0
      f('box', T.metal, 0x3c4348, 0, 0, 0, 3, 0.2, 1.2, true); f('box', T.metal, 0xe8eae8, 0.1, 0.2, 0, 2.3, 0.65, 0.8); f.solid(0, 0.2, 0, 2.8, 1.25, 1); for (const v of [-0.26, 0.26]) { f('box', T.metal, 0xd8dad8, 0.1, 0.8, v, 2.1, 0.4, 0.32, false, v * 1.6); for (let u = -0.75; u < 1.1; u += 0.34) f('box', T.metal, STEEL, u, 1.12, v * 1.2, 0.24, 0.12, 0.26, false, v * 1.6); }
      f('cyl', T.metal, 0x8a7a5a, 1.05, 1.15, 0, 0.42, 0.36, 0.42); f('cyl', T.metal, 0x9a9ea0, 0.2, 1.05, 0, 0.24, 1.5, 0.24, false, 0, QUARTER); f('cyl', T.metal, 0xb9bec2, 1.05, 1.45, 0, 0.3, ROOM - 1.45, 0.3); f('box', T.metal, 0x3f7a55, -1.25, 0.2, 0, 0.45, 0.7, 0.75); f('cyl', T.metal, STEEL, -1.85, 0.35, 0, 0.18, 1, 0.18, false, 0, QUARTER); f('box', T.metal, RED, 0.1, 0.3, 0.42, 1.7, 0.1, 0.06); f('box', T.glow, 0x59c08a, 0.6, 0.62, 0.41, 0.22, 0.14, 0.02);
    }
    yacht.push(between(104.4, 117.4, L, 0.7, CZ - 4, CZ + 4, 45, () => {
      const s = sheet(), r = rng(72), e = room(s, 104.6, 111, CZ - INNER, CZ + INNER, L), o = room(s, 113.2, 117.4, CZ + 0.54, CZ + INNER, L), t = room(s, 111.1, 114.9, CZ - INNER, CZ - 0.6, L);
      floor(s, T.metal, 0x9aa0a4, [104.5, 111, CZ - INNER, CZ + INNER], L, [], { ceiling: false }); floor(s, T.fabric, SAND, [111, 117.4, CZ - INNER, CZ + INNER], L, [], { ceiling: false });
      inside(s, false, 111, CZ - INNER, CZ + INNER, L, [door(CZ, 0.42, 2.05)], 0xe6e8e6);
      // engine room
      for (const d of [-1.95, 1.95]) engine(at(s, 107.6, L, CZ + d, 0)); s.block(T.metal, 0x59636b, 104.95, L, CZ, 0.7, 0.5, 1.6); s.block(T.metal, YELLOW, 105.36, L, CZ, 0.16, 0.25, 1.6);
      kit.lockers(e.E(1.3), 3); kit.lockers(e.E(6.6), 3, 0x8a9096); for (const [u, k] of [[0.6, 0x59c07a], [1.3, 0xe0b040], [2, 0x59c07a]]) s.add('box', T.glow, k, 110.46, L + 1.5, CZ - INNER + u, 0.02, 0.08, 0.12);
      { const g = e.N(5.1); g('soft', T.metal, 0x3f7a55, 0, 0.05, 0.4, 1.2, 0.9, 0.65, true); g('cyl', T.metal, GREY, 0.35, 0.9, 0.4, 0.14, 1.75, 0.14); } for (const d of [-0.9, -0.55]) s.add('cyl', T.metal, 0x3f6a8c, 104.8 + 3, ROOM + L - 0.3, CZ + d, 0.12, 6.2, 0.12, 0, 0, QUARTER); { const g = e.S(5.1); g('cyl', T.metal, 0xf0f0ec, 0, 0, 0.42, 0.7, 1.5, 0.7, true); g('cyl', T.metal, 0xa8483c, 0.7, 0, 0.3, 0.22, 0.6, 0.22, true); }
      for (const x of [106, 109.4]) lamp(s, x, L, CZ, 1.4, 0.25); for (const d of [-3.3, 3.3]) lamp(s, 107.6, L, CZ + d, 1.6, 0.2);
      // corridor
      inside(s, true, CZ - 0.56, 111, 117.4, L, [door(113.4, 0.42), door(116.1, 0.38)], MAPLE); inside(s, true, CZ + 0.5, 111, 117.4, L, [door(114.3, 0.45)], MAPLE); for (const x of [112.3, 115.2]) lamp(s, x, L, CZ, 0.3, 0.3); kit.picture(at(s, 112.4, L, CZ + 0.46, 2), 0.7, 0x5f8fa8);
      // owner's cabin with bath and the way out to the balcony
      inside(s, false, 113.16, CZ + 0.54, CZ + INNER, L, [door(CZ + 1.15, 0.4)]); wash(s, 111.04, 113.12, CZ + 0.54, CZ + INNER - 0.05, L, true); inside(s, false, 117.4, CZ + 0.54, CZ + INNER, L, [], WALNUT);
      kit.bed(at(s, 117.35, L, CZ + 2.25, 3), 1.8, BLUE); kit.closet(o.N(2.85), 1.2, WALNUT); kit.rug(at(s, 114.3, L, CZ + 1.9, 0), 1.6, 1.8, 0xb7a68a); kit.picture(at(s, 117.35, L, CZ + 2.25, 3), 1.2, 0x7fa3b8, 1.5); [0.33, 0.66, 0.98].forEach((h, i) => s.block(T.wood, WALNUT, 114.3, L, CZ + 3.02 + i * 0.32, 1.4, h, 0.32)); lamp(s, 114.4, L, CZ + 1.6); s.add('box', T.glow, 0xffd8a0, 115.4, L + ROOM - 0.03, CZ + 3.6, 3.6, 0.02, 0.06);
      // twin cabin and bathroom
      inside(s, false, 114.96, CZ - INNER, CZ - 0.6, L); for (const u of [0.95, 2.85]) kit.bed(t.N(u), 0.95, u < 2 ? 0x4f7a8c : 0x4f7a8c); kit.closet(t.W(2.75), 0.9, MAPLE); kit.picture(t.E(2.6), 0.7, 0xc89a5a); s.block(T.wood, WALNUT, 113, L, CZ - 3.7, 0.6, 0.5, 0.42); s.add('box', T.glow, LAMP, 113, L + 0.5, CZ - 3.7, 0.16, 0.2, 0.16); lamp(s, 113, L, CZ - 1.6);
      wash(s, 115, 116.9, CZ - INNER, CZ - 0.6, L, false); inside(s, false, 116.95, CZ - INNER, CZ - 0.6, L); for (const [x, z, l] of [[108, 0, 6.8], [114.2, 0, 6.2]]) for (const side of [-1, 1]) s.block(T.plain, 0xe6e0d4, x, L, CZ + side * (INNER - 0.07), l, 0.62, 0.14); void r;
      return s;
    }, true));

    // Below deck, forward: lobby and stairs, guest cabins, crew cabin under the hatch
    yacht.push(between(117.4, 132.4, L, 0.7, CZ - 4, CZ + 4, 45, () => {
      const s = sheet(), r = rng(73), b = room(s, 117, 120.4, CZ - INNER, CZ - 0.6, L), v = room(s, 123, 127, CZ - 3.25, CZ + 3.25, L);
      floor(s, T.fabric, SAND, [117.4, WAIST, CZ - INNER, CZ + INNER], L, [], { ceiling: false }); floor(s, T.fabric, SAND, [WAIST, 127, CZ - 3.3, CZ + 3.3], L, [], { ceiling: false });
      stairs(at(s, 119.6, L, CZ + 1.65, 1), T.wood, WALNUT); inside(s, true, CZ + 2.9, 119.6, 122.95, L); s.solid(121.3, L, CZ + 3.4, 3.3, ROOM, 0.9); inside(s, false, 119.6, CZ + 2.86, CZ + INNER, L);
      inside(s, true, CZ - 0.56, 117.4, 122.95, L, [door(118, 0.42), door(121.6, 0.42)], MAPLE); inside(s, false, 120.4, CZ - INNER, CZ - 0.6, L); inside(s, false, 122.95, CZ - INNER, CZ + INNER, L, [door(CZ - 0.08, 0.42)], MAPLE);
      for (const u of [0.45, 1.15]) kit.washer(at(s, 117.4 + u, L, CZ + INNER - 0.05, 2)); kit.plant(at(s, 119.3, L, CZ + 3.85, 2), r); lamp(s, 118.5, L, CZ + 1.6); lamp(s, 119.4, L, CZ, 0.3, 0.3); lamp(s, 121.8, L, CZ, 0.3, 0.3);
      // guest cabin, pantry
      kit.bed(at(s, 118.7, L, CZ - INNER + 0.05, 0), 1.5, 0x8c5a4f); kit.closet(b.E(2.7), 0.9, MAPLE); kit.rug(at(s, 118.6, L, CZ - 1.2, 0), 1.6, 0.8, 0xb7a68a); lamp(s, 118.7, L, CZ - 1.7);
      kit.fridge(at(s, 120.9, L, CZ - INNER + 0.05, 0)); kit.shelf(at(s, 122.2, L, CZ - INNER + 0.05, 0), 1.3, 2.1, r); kit.crates(at(s, 122.88, L, CZ - 1.7, 3), r, 2, 0.45); lamp(s, 121.6, L, CZ - 2);
      // cabin across the full width, with bathroom
      for (const side of [-1, 1]) inside(s, true, CZ + side * 3.3, WAIST, 127, L); kit.bed(v.N(2.3), 1.7, 0x3f6a5c); kit.closet(v.S(3.1), 1.5, WALNUT); kit.desk(v.E(4.6), 1.1, WALNUT); kit.rug(at(s, 125, L, CZ - 0.1, 0), 2.6, 1.1, 0x9fb0a8); lamp(s, 125.2, L, CZ - 0.6); kit.picture(v.E(1.2), 0.9, 0x5f8fa8);
      inside(s, true, CZ + 1.06, 123, 124.96, L, [door(124.4, 0.4)]); inside(s, false, 125, CZ + 1.02, CZ + 3.25, L); wash(s, 123, 124.96, CZ + 1.1, CZ + 3.25, L, true); inside(s, false, 127, CZ - 3.3, CZ + 3.3, L, [door(CZ, 0.42)], MAPLE);
      // crew cabin: the walls follow the bow
      CABIN.slice(1).forEach(([x1, h1], i) => { const [x0, h0] = CABIN[i]; s.block(T.wood, 0xa98a62, (x0 + x1) / 2, L - 0.1, CZ, x1 - x0, 0.1, 2 * h0); for (const side of [-1, 1]) s.block(T.plain, 0xefe8dc, (x0 + x1) / 2, L, CZ + side * ((h0 + h1) / 2 + 0.05), Math.hypot(x1 - x0, h1 - h0) + 0.08, ROOM, 0.08, side * Math.atan2(h0 - h1, x1 - x0)); }); s.block(T.wood, 0xa98a62, 132.24, L, CZ, 0.08, ROOM, 2);
      for (const side of [-1, 1]) kit.bed(at(s, 127.1, L, CZ + side * 1.6, 1), 0.85, 0x3f5f8c); for (const h of [0.45, 0.85, 1.25, 1.65, 2.05, 2.45]) s.add('box', T.metal, STEEL, 131.45, L + h, CZ, 0.05, 0.04, 0.5); for (const d of [-0.27, 0.27]) s.block(T.metal, STEEL, 131.45, L, CZ + d, 0.05, ROOM, 0.05);
      kit.lockers(at(s, 129.9, L, CZ - 2.1, 0), 1); kit.lockers(at(s, 129.9, L, CZ + 2.1, 2), 1); lamp(s, 128.6, L, CZ); for (const side of [-1, 1]) s.block(T.plain, 0xe6e0d4, 120.2, L, CZ + side * (INNER - 0.07), 5.6, 0.62, 0.14);
      return s;
    }, true));

    // Main deck inside: saloon with bar, dining table, day toilet, galley
    yacht.push(between(110.5, 127, M, U, CZ - 3.1, CZ + 3.1, 45, () => {
      const s = sheet(), r = rng(74), q = room(s, 110.6, 122.9, CZ - WALLS, CZ + WALLS, M), g = room(s, 123, 127, CZ - WALLS, CZ + WALLS, M);
      s.add('box', T.fabric, 0xd9cfbe, 113.6, M, CZ, 6, 0.012, 2 * WALLS); s.add('box', T.wood, MAPLE, 118.1, M, CZ, 2.98, 0.012, 2 * WALLS); s.add('box', T.wood, MAPLE, 121.25, M, CZ - 1.25, 3.3, 0.012, 3.36); s.add('box', T.tile, 0xd5dadb, 125, M, CZ, 3.9, 0.012, 2 * WALLS);
      kit.sofa(q.S(2.5), 3.2, CREAM); for (const [x, colour] of [[112.1, BLUE], [114, BLUE]]) kit.sofa(at(s, x, M, CZ - 0.95, 0), 0.95, colour); kit.low(at(s, 113.1, M, CZ + 1.15, 0), 1.5, 0.7, WALNUT); kit.rug(at(s, 113.1, M, CZ + 0.8, 0), 3.4, 2.4, 0x8fa0aa);
      { const f = q.N(1.8); f('box', T.wood, WALNUT, 0, 0, 0.22, 2.2, 0.5, 0.42, true); f('box', T.wood, WALNUT, 0, 0.5, 0.03, 2.2, 1.7, 0.05); kit.screen(f.sub(0, 0.04), 1.6, 0.85); } kit.bar(q.N(4.7), 2.1, r); kit.shelf(at(s, 116.55, M, CZ - 2.4, 1), 0.9, 2.1, r);
      kit.table(at(s, 117.9, M, CZ + 0.1, 0), 2, 1, 3, WALNUT, CREAM); s.add('box', T.glow, 0xffe2b0, 117.9, M + 1.9, CZ + 0.1, 1.4, 0.06, 0.12); for (const u of [-0.6, 0.6]) s.add('box', T.metal, STEEL, 117.9 + u, M + 1.96, CZ + 0.1, 0.015, ROOM - 1.96, 0.015);
      for (const [x, d] of [[112, -0.6], [112, 1.4], [114.6, -0.6], [114.6, 1.4], [117.9, 2.1]]) lamp(s, x, M, CZ + d, 0.35, 0.35); s.add('box', T.glow, 0xffd8a0, 113.5, M + ROOM - 0.03, CZ - 2.85, 5.6, 0.02, 0.06); for (const x of [111, 116.2]) kit.plant(at(s, x, M, CZ + 2.85, 2), r);
      stairs(at(s, 119.6, M, CZ + 1.65, 1), T.wood, WALNUT); rail(s, 120.5, CZ + 0.4, 122.9, CZ + 0.4, M, STEEL);
      inside(s, false, 120.66, CZ - WALLS, CZ - 1.2, M, [], MAPLE); inside(s, true, CZ - 1.2, 120.66, 122.95, M, [door(121.3, 0.4)], MAPLE); wash(s, 120.7, 122.9, CZ - WALLS, CZ - 1.24, M, false); lamp(s, 121.4, M, CZ - 0.4, 0.3, 0.3);
      inside(s, false, 122.95, CZ - WALLS, CZ + WALLS, M, [door(CZ - 0.4, 0.55)], MAPLE); kit.kitchen(g.W(4.55), 2.6, 0xf0efe9); kit.fridge(g.N(0.55)); s.block(T.plain, 0xf0efe9, 126.55, M, CZ - 0.2, 0.7, 0.88, 2.6); s.add('box', T.stone, 0x4a5055, 126.52, M + 0.88, CZ - 0.2, 0.76, 0.04, 2.7);
      { const f = at(s, 125.2, M, CZ + 1.75, 0); f('box', T.wood, WALNUT, 0, 0.7, 0, 0.9, 0.05, 1.1); f('box', T.metal, STEEL, 0, 0, 0, 0.1, 0.7, 0.1); f.solid(0, 0.6, 0, 0.9, 0.16, 1.1); f('cyl', T.plain, 0xc89a3a, 0, 0.75, 0.1, 0.3, 0.1, 0.3); kit.chair(f.sub(0, -0.9, 0), WALNUT); } for (const d of [-1.4, 1.2]) lamp(s, 124.8, M, CZ + d, 0.9, 0.3);
      return s;
    }, true));

    // Upper deck inside: sky lounge, captain's cabin, wheelhouse
    yacht.push(between(113, 127, U, S, CZ - 3.1, CZ + 3.1, 45, () => {
      const s = sheet(), r = rng(75), q = room(s, 113.1, 122.9, CZ - WALLS, CZ + WALLS, U);
      s.add('box', T.plain, 0xeeece6, 125.35, S - SLAB - 0.02, CZ, 1.5, 0.02, 2 * WALLS); s.add('box', T.plain, 0xeeece6, 125.85, U - SLAB - 0.02, CZ, 0.5, 0.02, 2 * WALLS); // over the round noses of the decks
      s.add('box', T.fabric, 0xcfc6b8, 116.35, U, CZ, 6.5, 0.012, 2 * WALLS); s.add('box', T.fabric, 0xcfc6b8, 121.25, U, CZ - 1.25, 3.3, 0.012, 3.36); s.add('box', T.wood, 0x8a6a4c, 125, U, CZ, 3.9, 0.012, 2 * WALLS);
      kit.sofa(q.S(2.4), 3.2, 0x8c9aa4); kit.sofa(at(s, 113.12, U, CZ + 1.9, 1), 1.1, 0x8c9aa4); kit.low(at(s, 115.6, U, CZ + 1.2, 0), 1.3, 0.7, WALNUT); kit.rug(at(s, 115.6, U, CZ + 0.9, 0), 3.2, 2.2, 0x4f6272); for (const u of [1.7, 3.1]) kit.sofa(q.N(u), 0.95, CREAM); { const f = q.N(2.4); f('cyl', T.wood, WALNUT, 0, 0, 0.45, 0.4, 0.5, 0.4, true); f('box', T.glow, LAMP, 0, 0.62, 0.45, 0.2, 0.24, 0.2); f('box', T.metal, STEEL, 0, 0.5, 0.45, 0.04, 0.14, 0.04); }
      { const f = at(s, 119.62, U, CZ - 1.9, 3); f('box', T.wood, WALNUT, 0, 0, 0.2, 1.5, 0.5, 0.4, true); kit.screen(f, 1.4, 0.85); } kit.plant(q.S(5.7), r); for (const [x, d] of [[114.6, -1.4], [117, -1.4], [114.6, 1], [117, 1]]) lamp(s, x, U, CZ + d, 0.35, 0.35);
      stairs(at(s, 119.6, U, CZ + 1.65, 1), T.wood, WALNUT); rail(s, 120.5, CZ + 0.4, 122.9, CZ + 0.4, U, STEEL);
      inside(s, false, 119.66, CZ - WALLS, CZ - 0.85, U, [], MAPLE); inside(s, true, CZ - 0.85, 119.66, 122.95, U, [door(121.6, 0.42)], MAPLE); kit.bed(at(s, 119.72, U, CZ - 2.3, 1), 1, 0x2f4f6f); kit.closet(at(s, 122.9, U, CZ - 2.5, 3), 0.8, MAPLE); lamp(s, 121.2, U, CZ - 1.6, 0.4, 0.4); lamp(s, 121.4, U, CZ - 0.2, 0.3, 0.3);
      inside(s, false, 122.95, CZ - WALLS, CZ + WALLS, U, [door(CZ - 0.25, 0.5)], MAPLE); kit.panel(at(s, 126.55, U, CZ, 3), 4.2, r); for (const d of [-0.9, 0.9]) kit.helm(at(s, 124.65, U, CZ + d, 1), 0xd9cfbd); { const f = at(s, 125.75, U, CZ - 0.9, 3); f('cyl', T.metal, STEEL, 0, 0.98, 0.12, 0.42, 0.04, 0.42, false, QUARTER); f('cyl', T.plain, BLACK, 0, 0.98, 0.13, 0.3, 0.04, 0.3, false, QUARTER); }
      kit.sofa(at(s, 123.02, U, CZ + 1.5, 1), 1.6, CREAM); { const f = at(s, 123.02, U, CZ - 1.7, 1); f('box', T.wood, WALNUT, 0, 0, 0.3, 1.5, 0.92, 0.6, true); f('box', T.plain, 0xe8e2cc, 0, 0.92, 0.32, 0.9, 0.01, 0.45); f('box', T.glow, 0xffd8a0, 0.6, 1.1, 0.15, 0.1, 0.06, 0.1); f('box', T.metal, GREY, 0.6, 0.92, 0.15, 0.03, 0.2, 0.03); } s.add('box', T.glow, 0xffb070, 124.6, U + ROOM - 0.05, CZ, 0.5, 0.04, 1.4);
      return s;
    }, true));

    // Light inside, and no sea inside the hull
    // the slabs are wider than the rooms: thin layers that give the ceilings the light of the lamps
    indoors(101, 137, CZ - 4.06, CZ + 4.06, 0.5, 0.56); for (const y of [U, S]) indoors(104, 130, CZ - 4, CZ + 4, y - SLAB - 0.05, y - SLAB + 0.005);
    indoors(104.56, WAIST, CZ - INNER, CZ + INNER, L - 0.1, 0.56); indoors(WAIST, 127, CZ - 3.3, CZ + 3.3, L - 0.1, 0.56); indoors(127, 132.3, CZ - 3.05, CZ + 3.05, L - 0.1, 0.52); indoors(110.55, 126.9, CZ - WALLS - 0.02, CZ + WALLS + 0.02, M + 0.005, U - SLAB); indoors(113.05, 126.9, CZ - WALLS - 0.02, CZ + WALLS + 0.02, U + 0.005, S - SLAB);
    const sealed = (a, b, half) => W.dry.push({ x: (a + b) / 2, z: CZ, w: (b - a) / 2, l: half, lo: L });
    sealed(104.42, WAIST, 4.02); [WAIST, ...CABIN.map(c => c[0])].slice(1).forEach((x, i, all) => sealed(i ? all[i - 1] : WAIST, x, wide(x, WATER) - 0.08));
    // Things for the game: boxes [x, y, z], ducks [x, y, z], people [x, y, z, pose, heading]
    W.yachtSpots = {
      crates: [[109.6, L, CZ], [116.2, S + 0.41, CZ + 1.9]], ducks: [[132.4, M, CZ + 0.9]],
      people: [[105.35, M + 0.46, CZ + 0.9, 'sit', QUARTER], [112.6, M + 0.46, CZ + 2.35, 'sit', Math.PI], [125.05, U, CZ - 2.1, 'stand', QUARTER], [117.1, S + 0.46, CZ + 2.95, 'sit', Math.PI]],
    };
    far(119.5, 3, CZ, 21, yacht, () => {
      const s = sheet(), b = (c, x, y, w, h, l) => s.add('box', T.plain, c, x, y, CZ, w, h, l), bow = (c, x, long, lo, hi, w) => s.bricks.push(['prism', T.plain, c, x + long / 2, (lo + hi) / 2, CZ, w, long, hi - lo, QUARTER, QUARTER, 0]);
      b(BLUE, 113.7, KEEL, 18.6, WATER + 0.3 - KEEL, 8); b(HULL, 113.7, WATER + 0.3, 18.6, 2.6, 8.2); b(SMOKE, 113.7, -0.95, 18.5, 1, 8.24); bow(BLUE, WAIST, 11.8, KEEL, WATER + 0.3, 8); bow(HULL, WAIST, 14.4, WATER + 0.3, 1.8, 8.2); b(HULL, 103, -1.5, 2.8, 0.3, 7.8);
      b(HULL, 118.6, M, 16.2, ROOM, 6); b(SMOKE, 118.5, M + 0.65, 16.2, 1.65, 6.06); b(HULL, 117.4, U - 0.2, 20.6, 0.5, 7.6); b(HULL, 119.9, U, 13.6, ROOM, 6); b(SMOKE, 119.7, U + 0.65, 13.7, 1.65, 6.06); b(HULL, 117.9, S - 0.2, 17.6, 0.5, 7); b(HULL, 118.9, S + 2.36, 9, 0.16, 5.8); for (const d of [-2.9, 2.9]) s.add('box', T.plain, HULL, 114.4, S, CZ + d, 0.7, 2.4, 0.16); b(HULL, 116.8, S + 2.5, 0.6, 1.4, 2.6); b(HULL, 125, S, 2.4, 0.6, 2.4);
      return s;
    });
  }

  // ---- Routes (points about 1 m apart, closed) and models for the moving things ----
  function loop(y, corners, d) {
    const fine = [], n = corners.length, toward = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [a[0] + (b[0] - a[0]) * d / l, a[1] + (b[1] - a[1]) * d / l]; };
    corners.forEach((c, i) => { const a = toward(c, corners[(i + n - 1) % n]), b = toward(c, corners[(i + 1) % n]); for (let k = 0; k <= 24; k++) { const t = k / 24, u = 1 - t; fine.push([0, 1].map(j => u * u * a[j] + 2 * u * t * c[j] + t * t * b[j])); } });
    const out = []; let left = 0; fine.forEach((a, i) => { const b = fine[(i + 1) % fine.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); for (; left < l; left++) out.push([a[0] + (b[0] - a[0]) * left / l, y, a[1] + (b[1] - a[1]) * left / l]); left -= l; });
    return out;
  }
  const ringRoad = (y, x0, x1, z0, z1, d) => loop(y, [[x0, z0], [x1, z0], [x1, z1], [x0, z1]], d);
  W.quayRoutes = [ringRoad(TOP, -89, -45, 363, 386, 3), ringRoad(TOP, -1, 43.5, 338, 386, 3), ringRoad(TOP, -130, 60, 403, 413, 3), ringRoad(TOP, 104.4, 125.6, 357.5, 374, 3)]; // the last one through the hall
  W.seaRoutes = [[-245, 275, 466, 634], [-232, -140, 480, 524], [-128, -20, 480, 524], [-8, 100, 480, 524], [112, 262, 480, 524], [-232, -75, 538, 618], [-60, 90, 538, 618], [105, 262, 538, 618]].map(r => ringRoad(-1.6, ...r, 20));
  // ---- Places for targets and people: [x, floor, z], people also [pose, heading (looks to sin, cos)]; who sits is as high as the seat ----
  const [A, B, , D, E, BRIDGE] = LEVELS, IN = TOP + 0.14, [NN, EE, SS, WW] = [0, QUARTER, Math.PI, -QUARTER];
  W.harbourSpots = {
    crates: [
      [99.4, 0.07, 348.6], [130.6, 0.07, 353.7], [134.2, 0.07, 348], // hall
      [86.8, IN, 385.6], [120.8, IN, 386.6], [172.6, IN, 344.4], [-64, IN, 373.2], [-26, IN, 375.8], // open containers
      [-25, HOLD, 436.5], [-18, HOLD + 0.14, 431.6], [22, HOLD, 438.3], [20, HOLD + 0.14, 434.2], // holds
      [48.4, HOLD, 432.9], [40, B, 432.8], [36.3, BRIDGE, 443], [59.6, DECK, 432.5], [-70.5, DECK, 438], // engine room, gym, bridge, decks
    ],
    cameras: [
      [57, 6, 332.2, 0.6], [57.97, 2.72, 331.4, 0.6], [63.9, 3.22, 341.1, -1.8], [73.4, 4.22, 338.2, -0.4], [97, 9.3, 366.15, 0], [135.1, 9.3, 344.1, 0.8], // gate, booth, office, hall
      [-42.3, 42.2, 390.5, 1.4], [2.65, 42.2, 390, 1.57], [-105.3, 42.2, 390.5, 1.4], [-67, 19.75, 349.7, 0], // cranes
      [30, LEVELS[5] + H, 434.8, -1.77], [32, LEVELS[5] + H, 424.3, 2.95], // ship
    ],
    // not below the sea, a duck's feet never go under 0
    ducks: [
      [-10, TOP, 398], [24, TOP, 409], [70, TOP, 350], [-20, TOP, 390], [-23, TOP, 362], [92, TOP, 380], [150, TOP, 366], [48, TOP, 336], // quay
      [107, 0.07, 364], [132, 0.07, 351], [115, IN, 386], [-70, IN, 372.6], // hall, containers
      [-66, DECK, 429.5], [60.8, DECK, 429], [38, A, 429], [44.5, B, 442], [34, BRIDGE, 441.5], // ship
    ],
    people: [
      [56.63, 0.66, 330, 'type', WW], [80.8, TOP, 373.5, 'work', WW], [82.3, TOP, 373.8, 'stand', WW], // gate, trucks
      [65.9, 0.62, 337.1, 'type', SS], [68.5, 0.62, 337.1, 'type', SS], [70.4, 0.58, 337.6, 'phone', WW], [72.67, 0.62, 337.93, 'eat', NN], [73.4, 0.62, 339.27, 'eat', SS], // office
      [133.9, 0.57, 363.6, 'type', EE], [96.65, 0.57, 345.3, 'sit', EE], [113.5, 0.07, 362.4, 'work', NN], [120.8, 0.07, 351.1, 'stand', EE], [122, 0.07, 351.2, 'stand', WW], [99.5, 0.07, 344.6, 'phone', EE], // hall
      [-49, TOP, 408.2, 'stand', EE], [-47.8, TOP, 408, 'stand', WW], [-4, TOP, 408, 'phone', NN], [30, TOP, 418.1, 'work', NN], [60, TOP, 418.4, 'phone', WW], [-20, TOP, 362, 'stand', EE], [-18.8, TOP, 362.2, 'stand', WW], [90.5, TOP, 351.6, 'work', WW], // quay
      [41.2, DECK, 425.2, 'stand', EE], [-70, DECK, 431.4, 'work', EE], [-60.6, DECK, 430.4, 'stand', SS], [58.4, DECK, 442, 'phone', NN], // decks
      [12.6, HOLD, 431, 'stand', EE], [13.8, HOLD, 431.2, 'stand', WW], [-16, HOLD, 433.6, 'work', EE], [30.1, HOLD, 439, 'work', WW], [33.9, HOLD, 440.4, 'work', NN], [43, HOLD + H, 433.1, 'phone', SS], [46.5, 0.76, 444.05, 'type', NN], [48.9, 0.76, 444.05, 'type', NN], // holds, engine room
      [32.2, A, 427.3, 'cook', SS], [42.18, A + 0.5, 427.28, 'eat', NN], [42.9, A + 0.5, 428.52, 'eat', SS], [43.62, A + 0.5, 430.98, 'eat', NN], [31.1, A + 0.5, 439.65, 'type', WW], // galley, mess, office
      [41.6, B + 0.46, 443.3, 'sit', SS], [42.9, B + 0.46, 443.3, 'sit', SS], [42.6, D + 0.46, 430.2, 'sit', SS], [43.3, D + 0.46, 436.83, 'sit', NN], // lounge, cinema, library
      [41.78, E + 0.5, 430, 'sit', EE], [43.42, E + 0.5, 429.1, 'sit', WW], [33.25, BRIDGE + 0.76, 428.6, 'type', WW], [33.25, BRIDGE + 0.76, 433.8, 'type', WW], [35.2, BRIDGE, 436.8, 'phone', WW], [42.5, BRIDGE, 431.3, 'work', SS], // conference, bridge
    ],
  };
  W.MODELS = { forklift, speedboat }; // front is +z, like the cars
  for (const k in W.yachtSpots) ((W.harbourSpots ??= {})[k] ??= []).push(...W.yachtSpots[k]); // the yacht's places join those of the harbour
})();
if (typeof module !== 'undefined') module.exports = typeof World !== 'undefined' ? World : require('./world.js');
