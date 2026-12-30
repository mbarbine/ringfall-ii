// tests/refinement-retention-retry-registration.test.js — Account for retry registration latency without authorizing access.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createReplayRetentionScheduler } from '../tools/refinement-retention-scheduler.mjs';

function fixture(cost) {
  let clock = 1000, failed = false, token = 0;
  const rows = [1050], jobs = new Map(), failures = [];
  const scheduler = createReplayRetentionScheduler({maintain(at) {
    if (failed) throw Error('private fixture failure');
    const deleted = Number(rows.length > 0 && rows[0] <= at);
    if (deleted) rows.shift();
    return {deleted, nextExpiry: rows[0] ?? null};
  }}, {
    now: () => clock,
    setTimer(fn, delay) {
      const id = ++token;
      if (failed) clock += cost;
      jobs.set(id, {fn, due: clock + delay});
      return id;
    },
    clearTimer(id) { jobs.delete(id); },
    onFailure(code) { failures.push(code); },
  });
  return {scheduler, rows, jobs, failures,
    failAt(at) {clock = at; failed = true;},
    recoverAt(at) {clock = at; failed = false; for (const [id, job] of [...jobs]) if (job.due <= at) {jobs.delete(id); job.fn();}},
  };
}

test('retry registration latency does not silently schedule past a reachable known cutoff', () => {
  const f = fixture(5);
  assert.equal(f.scheduler.start(), true);
  f.failAt(1010);
  assert.equal(f.scheduler.wake(), false);
  assert.equal(f.scheduler.status().ready, false);
  assert.equal(f.jobs.size, 1);
  assert.ok([...f.jobs.values()][0].due <= 1050);
  f.recoverAt(1050);
  assert.deepEqual(f.rows, []);
  f.scheduler.stop();
});

test('unavoidable registration overrun retains the earlier retry and denies readiness', () => {
  const f = fixture(25);
  assert.equal(f.scheduler.start(), true);
  f.failAt(1040);
  assert.equal(f.scheduler.wake(), false);
  assert.equal(f.scheduler.status().ready, false);
  assert.equal(f.jobs.size, 1);
  assert.equal([...f.jobs.values()][0].due, 1075);
  assert.deepEqual(f.failures, ['retention-maintenance-failed']);
  f.recoverAt(1075);
  assert.deepEqual(f.rows, []);
  f.scheduler.stop();
});
