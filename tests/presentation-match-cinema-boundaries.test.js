// tests/presentation-match-cinema-boundaries.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { createMatchCinema, INTRO_TOTAL, FINISH_TOTAL } from '../src/match-cinema.js';

function advance(cinema, count, dt) {
  let state;
  for (let frame = 0; frame < count; frame++) state = cinema.update(dt);
  return state;
}

for (const fps of [20, 30, 60, 120, 144]) {
  test(`match cinema finishes on the authored frame at ${fps} Hz`, () => {
    for (const [start, total] of [['startIntro', INTRO_TOTAL], ['startFinish', FINISH_TOTAL]]) {
      const cinema = createMatchCinema();
      assert.equal(cinema[start](), true);
      const frames = Math.ceil(total * fps - 1e-10);
      const prior = advance(cinema, frames - 1, 1 / fps);
      assert.equal(prior.done, false);
      assert.equal(cinema.active, true);
      const last = cinema.update(1 / fps);
      assert.equal(last.shot, 'release');
      assert.equal(last.local, 1);
      assert.equal(last.letterbox, 0);
      assert.equal(last.done, true);
      assert.equal(cinema.active, false);
      assert.equal(cinema.update(1 / fps), null);
    }
  });
}

test('authored shot transitions occur at their exact 60 Hz boundaries', () => {
  const cinema = createMatchCinema();
  cinema.startIntro();
  const first = advance(cinema, 63, 1 / 60);
  assert.equal(first.shot, 'ots-a');
  assert.equal(first.local, 0);
  const second = advance(cinema, 69, 1 / 60);
  assert.equal(second.shot, 'ots-b');
  assert.equal(second.local, 0);
  const third = advance(cinema, 69, 1 / 60);
  assert.equal(third.shot, 'release');
  assert.equal(third.local, 0);
  cinema.startFinish();
  const dip = advance(cinema, 54, 1 / 60);
  assert.equal(dip.shot, 'push');
  assert.equal(dip.rate, 1);
  assert.equal(dip.local, 0);
  const push = advance(cinema, 72, 1 / 60);
  assert.equal(push.shot, 'release');
  assert.equal(push.local, 0);
});

test('non-boundary progression, capped stalls, invalid samples and skip stay intact', () => {
  const cinema = createMatchCinema();
  cinema.startIntro();
  const first = cinema.update(1);
  assert.equal(first.shot, 'sweep');
  assert.equal(first.local, .12 / 1.05);
  for (const dt of [0, -1, Infinity, NaN]) assert.deepEqual(cinema.update(dt), first);
  const next = cinema.update(.03);
  assert.equal(next.local, .15 / 1.05);
  cinema.skip();
  assert.equal(cinema.active, false);
  assert.equal(cinema.letterbox(), 0);
});
