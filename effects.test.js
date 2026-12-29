// The steps of quality: node effects.test.js
const assert = require('assert'), { ladder, LAST } = require('./effects.js');
const run = (step, dt, seconds) => { let level; for (let t = 0; t < seconds; t += dt) level = step(dt); return level; };

{ const step = ladder(LAST); assert.equal(run(step, 1 / 60, 60), 0, 'a fast computer keeps the best picture'); }
{ const step = ladder(LAST); assert.equal(run(step, 0.0195, 2.1), 1, 'one step down within about two seconds'); assert.ok(run(step, 0.03, 2.1) > 2, 'faster when it is much too slow'); assert.equal(run(step, 0.03, 60), LAST, 'and no further than the last one'); }
{ const step = ladder(LAST); run(step, 0.0195, 2.1); for (let i = 0; i < 3600; i++) step(i % 12 ? 1 / 60 : 1 / 30); assert.equal(step(1 / 60), 1, 'between the two limits nothing changes'); assert.equal(run(step, 1 / 60, 24), 0, 'back up when there is room'); }
{ const step = ladder(LAST); run(step, 1 / 60, 10); for (let i = 0; i < 15; i++) step(0.4); assert.equal(run(step, 1 / 60, 3), 0, 'hitches do not count'); }
{ const step = ladder(LAST, 3); assert.equal(run(step, 1 / 56, 80), 0, 'a screen of 56 a second gets the best picture too'); }
{ const step = ladder(LAST, 5); assert.equal(run(step, 1 / 60, 1), 5, 'starts at the step it is given'); }
{ const step = ladder(LAST); assert.equal(run(step, 0.1, 60), LAST, 'a very slow computer gets the simplest picture'); }
{ const step = ladder(LAST, 3); run(step, 1 / 60, 5); let t = 0, i = 0; while (step(i++ % 5 < 2 ? 1 / 30 : 1 / 60) < 6) t += 0.023; assert.ok(t < 0.6, `a heavy place is answered in ${t.toFixed(2)} s`); }
{ const step = ladder(LAST, 3); const at = (busy, s) => { let l; for (let t = 0; t < s; t += 1 / 60) l = step(1 / 60, busy); return l; };
  assert.equal(at(0.0125, 60), 3, 'no better step when it would not fit'); assert.equal(at(0.0155, 1.5), 4, 'one step down before a picture is late'); assert.equal(at(0.009, 40), 2, 'better when there is room'); }
{ // step 2 is what this computer can do: it tries a better one less and less often
  const step = ladder(LAST); let level = 0, ups = 0, late = 0, t = 0;
  while (t < 1200) { const dt = level < 2 ? 0.0195 : 1 / 60, next = step(dt); if (next < level) { ups++; if (t > 600) late++; } level = next; t += dt; }
  assert.ok(ups > 2 && ups < 9 && late < 3, `it does not swing: ${ups} tries, ${late} in the last ten minutes`);
}
console.log('effects: ok');
