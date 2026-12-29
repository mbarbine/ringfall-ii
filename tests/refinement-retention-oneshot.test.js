// tests/refinement-retention-oneshot.test.js — Consumed one-shot callbacks must not authorize readiness.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createReplayRetentionScheduler } from '../tools/refinement-retention-scheduler.mjs';

function fixture({ fireOnRegistration = [], fireOnClock = false } = {}) {
  let clock = 1000, id = 0, reads = 0, failMaintain = false;
  const jobs = new Map(), failures = [], rows = [1020], delays = [];
  function fire(token) {
    const fn = jobs.get(token);
    if (fn) { jobs.delete(token); fn(); }
  }
  const scheduler = createReplayRetentionScheduler({ maintain(at) {
    if (failMaintain) throw Error('maintenance failed');
    const before = rows.length;
    while (rows.length && rows[0] <= at) rows.shift();
    return { deleted: before - rows.length, nextExpiry: rows[0] ?? null };
  } }, {
    maxPollMs: 60,
    now() { if (++reads === 3 && fireOnClock) fire(1); return clock; },
    setTimer(fn, delay) {
      delays.push(delay);
      const token = ++id;
      jobs.set(token, fn);
      if (fireOnRegistration.includes(token)) fire(token);
      return token;
    },
    clearTimer(token) { jobs.delete(token); },
    onFailure(code) { failures.push(code); },
  });
  return { scheduler, jobs, failures, rows, delays, fire, advance(at) { clock = at; }, fail() { failMaintain = true; } };
}

test('a one-shot consumed during registration is not reported ready and can recover', () => {
  const f = fixture({ fireOnRegistration: [1] });
  assert.equal(f.scheduler.start(), false);
  assert.deepEqual(f.scheduler.status(), { running: true, ready: false, nextAt: null });
  assert.deepEqual([...f.jobs.keys()], [2]);
  assert.deepEqual(f.delays, [20, 1]);
  assert.deepEqual(f.failures, ['retention-maintenance-failed']);
  f.advance(1020); f.fire(2);
  assert.deepEqual(f.rows, []);
  assert.equal(f.scheduler.status().ready, true);
  f.scheduler.stop();
});

test('a one-shot consumed during the post-registration clock check is not reported ready', () => {
  const f = fixture({ fireOnClock: true });
  assert.equal(f.scheduler.start(), false);
  assert.deepEqual(f.scheduler.status(), { running: true, ready: false, nextAt: null });
  assert.deepEqual([...f.jobs.keys()], [2]);
  assert.deepEqual(f.delays, [20, 1]);
  f.advance(1020); f.fire(2);
  assert.deepEqual(f.rows, []);
  assert.equal(f.scheduler.status().ready, true);
  f.scheduler.stop();
});

test('a consumed retry is reported unavailable without recursively arming timers', () => {
  const f = fixture({ fireOnRegistration: [1, 2] });
  assert.equal(f.scheduler.start(), false);
  assert.deepEqual(f.scheduler.status(), { running: true, ready: false, nextAt: null });
  assert.equal(f.jobs.size, 0);
  assert.deepEqual(f.failures, ['retention-maintenance-failed', 'retention-retry-unavailable']);
  f.scheduler.stop();
});


test('a later maintenance failure resets the consumed-timer retry but preserves the known expiry', () => {
  const f = fixture({ fireOnRegistration: [1, 2] });
  assert.equal(f.scheduler.start(), false);
  f.advance(1005);
  f.fail();
  assert.equal(f.scheduler.wake(), false);
  assert.deepEqual(f.delays, [20, 1, 15]);
  assert.deepEqual(f.scheduler.status(), { running: true, ready: false, nextAt: null });
  assert.deepEqual([...f.jobs.keys()], [3]);
  f.scheduler.stop();
});

test('a later failure with no known expiry uses idle polling instead of the consumed-timer retry', () => {
  const f = fixture({ fireOnRegistration: [1, 2] });
  f.rows.length = 0;
  assert.equal(f.scheduler.start(), false);
  f.fail();
  assert.equal(f.scheduler.wake(), false);
  assert.deepEqual(f.delays, [60, 1, 60]);
  assert.deepEqual(f.scheduler.status(), { running: true, ready: false, nextAt: null });
  assert.deepEqual([...f.jobs.keys()], [3]);
  f.scheduler.stop();
});
