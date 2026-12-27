const assert = require('node:assert');
const { ROWS, GAP, track } = require('./wake.js');
const t = track(2), row = (boat, r) => [...t.data.slice((boat * ROWS + r) * 4, (boat * ROWS + r) * 4 + 4)];
const at = s => [80 + 40 * Math.cos(s / 40), 500 + 40 * Math.sin(s / 40)]; // a boat on a circle, 13.65 m/s, 60 frames a second
for (let i = 1; i < 1200; i++) t.put(1, ...at(i / 60 * 13.65), 5 + i / 60);
assert(row(0, 0).every(v => v === 0), 'the other boat has no track');
for (let r = 1; r < ROWS; r++) {
  const [x, z, when, far] = row(1, r), [, , newer, further] = row(1, r - 1);
  assert(Math.abs(Math.hypot(x - 80, z - 500) - 40) < 0.05, 'the track lies where the boat has been, also in a bend');
  assert(newer > when && further > far && (r === 1 || Math.abs(further - far - GAP) < 0.3), `row ${r} is older and ${GAP} m further back`);
}
t.put(1, -200, 550, 26);
assert(Array.from({ length: ROWS }, (_, r) => row(1, r)).every(([x, z, , far]) => x === -200 && z === 550 && far === 0), 'a boat that appears elsewhere draws no line across the sea');
console.log('wake ok');
