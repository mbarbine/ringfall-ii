// tests/refinement-retention-consumed-retry.test.js — Recover consumed fallback even when its cancellation throws.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createReplayRetentionScheduler } from '../tools/refinement-retention-scheduler.mjs';

for (const phase of ['post-registration-clock', 'corrective-registration']) test(`consumed retry cancellation failure (${phase}) cannot prevent recovery`, () => {
  let clock = 1000, failed = false, registrations = 0, consumeOnClock = false;
  const jobs = new Map(), callbacks = new Map(), rows = [1050], failures = [];
  function consume(id) { jobs.delete(id); callbacks.get(id)(); }
  const scheduler = createReplayRetentionScheduler({ maintain(at) {
    if (failed) throw Error('private maintenance failure');
    const deleted = Number(rows.length > 0 && rows[0] <= at);
    if (deleted) rows.shift();
    return {deleted, nextExpiry: rows[0] ?? null};
  } }, {
    now() {
      if (consumeOnClock) { consumeOnClock = false; consume(2); }
      return clock;
    },
    setTimer(fn, delay) {
      const id = ++registrations;
      callbacks.set(id, fn);
      if (failed) clock += 5;
      if (id === 2 && phase === 'post-registration-clock') consumeOnClock = true;
      if (id === 3 && phase === 'corrective-registration') { consume(2); fn(); return id; }
      jobs.set(id, {fn, due: clock + delay});
      return id;
    },
    clearTimer(id) {
      if (id === 2) throw Error('private cancellation failure');
      jobs.delete(id);
    },
    onFailure(code) { failures.push(code); },
  });
  assert.equal(scheduler.start(), true);
  clock = 1010; failed = true;
  assert.equal(scheduler.wake(), false);
  assert.equal(scheduler.status().ready, false);
  const recoveryId = phase === 'post-registration-clock' ? 3 : 4;
  assert.equal(registrations, recoveryId);
  assert.deepEqual([...jobs.keys()], [recoveryId]);
  assert.deepEqual(failures, ['retention-maintenance-failed']);
  callbacks.get(2)();
  assert.deepEqual([...jobs.keys()], [recoveryId]);
  failed = false;
  clock = jobs.get(recoveryId).due;
  consume(recoveryId);
  assert.equal(scheduler.status().ready, true);
  clock = 1050;
  for (const [id, job] of [...jobs]) if (job.due <= clock) consume(id);
  assert.deepEqual(rows, []);
  scheduler.stop();
  assert.equal(jobs.size, 0);
});
