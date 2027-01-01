// tests/refinement-retention-retry-fallback.test.js — Preserve the last viable wake while correcting a retry.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createReplayRetentionScheduler } from '../tools/refinement-retention-scheduler.mjs';

function fixture(fault) {
  let clock = 1000, failed = false, registrations = 0, scheduler;
  const rows = [1050], jobs = new Map(), failures = [], callbacks = new Map();
  scheduler = createReplayRetentionScheduler({ maintain(at) {
    if (failed) throw Error('private maintenance failure');
    const deleted = Number(rows.length > 0 && rows[0] <= at);
    if (deleted) rows.shift();
    return {deleted, nextExpiry:rows[0] ?? null};
  } }, {
    now: () => clock,
    setTimer(fn, delay) {
      const id = ++registrations;
      callbacks.set(id, fn);
      if (failed) clock += 5;
      if (id === 3) {
        if (fault === 'throw') throw Error('private registration failure');
        if (fault === 'null') return null;
        if (fault === 'synchronous') { fn(); return id; }
        if (fault === 'stop') scheduler.stop();
        if (fault === 'both-consumed') { jobs.delete(2); callbacks.get(2)(); fn(); return id; }
      }
      jobs.set(id, {fn,due:clock+delay});
      return id;
    },
    clearTimer(id) { jobs.delete(id); },
    onFailure(code) { failures.push(code); },
  });
  return {scheduler,rows,jobs,failures,callbacks,
    fail() {clock=1010;failed=true;return scheduler.wake();},
    recover(at) {clock=at;failed=false;for(const [id,job] of [...jobs]) if(job.due<=at){jobs.delete(id);job.fn();}},
  };
}

for (const fault of ['throw','null','synchronous']) test(`failed corrective registration (${fault}) retains the original retry`, () => {
  const f=fixture(fault);
  assert.equal(f.scheduler.start(),true);
  assert.equal(f.fail(),false);
  assert.equal(f.scheduler.status().ready,false);
  assert.deepEqual([...f.jobs.keys()],[2]);
  assert.equal(f.jobs.get(2).due,1055);
  assert.deepEqual(f.failures,['retention-maintenance-failed']);
  f.callbacks.get(3)(); // An invalid replacement must not steal the fallback's authority.
  assert.deepEqual([...f.jobs.keys()],[2]);
  f.recover(1055);
  assert.deepEqual(f.rows,[]);
  assert.equal(f.scheduler.status().ready,true);
  f.scheduler.stop();
  assert.equal(f.jobs.size,0);
});

test('successful correction replaces the old retry and rejects its stale callback', () => {
  const f=fixture('success');
  assert.equal(f.scheduler.start(),true);
  assert.equal(f.fail(),false);
  assert.deepEqual([...f.jobs.keys()],[3]);
  assert.equal(f.jobs.get(3).due,1021);
  f.callbacks.get(2)();
  assert.deepEqual([...f.jobs.keys()],[3]);
  f.recover(1021);
  f.recover(1050);
  assert.deepEqual(f.rows,[]);
  f.scheduler.stop();
});

test('stop during corrective registration cancels both registrations', () => {
  const f=fixture('stop');
  assert.equal(f.scheduler.start(),true);
  assert.equal(f.fail(),false);
  assert.deepEqual(f.scheduler.status(),{running:false,ready:false,nextAt:null});
  assert.equal(f.jobs.size,0);
  f.callbacks.get(2)();f.callbacks.get(3)();
  assert.equal(f.jobs.size,0);
});

test('if both retries are consumed during correction, a single bounded fallback is registered', () => {
  const f=fixture('both-consumed');
  assert.equal(f.scheduler.start(),true);
  assert.equal(f.fail(),false);
  assert.equal(f.scheduler.status().ready,false);
  assert.deepEqual([...f.jobs.keys()],[4]);
  assert.equal(f.jobs.get(4).due,1026);
  f.recover(1026);f.recover(1050);
  assert.deepEqual(f.rows,[]);
  f.scheduler.stop();
});

// A first retry registration can fail before any fallback exists.
function initialRetryFixture(fault, persistent = false) {
  let clock = 1000, failed = false, registrations = 0;
  const rows = [1050], jobs = new Map(), failures = [];
  const scheduler = createReplayRetentionScheduler({maintain(at) {
    if (failed) throw Error('private maintenance failure');
    const deleted = Number(rows.length > 0 && rows[0] <= at);
    if (deleted) rows.shift();
    return {deleted, nextExpiry: rows[0] ?? null};
  }}, {
    now: () => clock,
    setTimer(fn, delay) {
      const id = ++registrations;
      if (failed && (id === 2 || persistent)) {
        clock += 5;
        if (fault === 'throw') throw Error('private registration failure');
        if (fault === 'null') return null;
        if (fault === 'synchronous') { fn(); return id; }
      }
      jobs.set(id, {fn, due: clock + delay});
      return id;
    },
    clearTimer(id) { jobs.delete(id); },
    onFailure(code) { failures.push(code); },
  });
  return {scheduler, rows, jobs, failures, count: () => registrations,
    fail() { clock = 1010; failed = true; return scheduler.wake(); },
    recover(at) { clock = at; failed = false; for (const [id, job] of [...jobs]) if (job.due <= at) { jobs.delete(id); job.fn(); } },
  };
}

for (const fault of ['throw', 'null', 'synchronous']) test(`initial retry failure (${fault}) gets one bounded recovery registration`, () => {
  const f = initialRetryFixture(fault);
  assert.equal(f.scheduler.start(), true);
  assert.equal(f.fail(), false);
  assert.equal(f.scheduler.status().ready, false);
  assert.equal(f.count(), 3);
  assert.deepEqual([...f.jobs.keys()], [3]);
  assert.equal(f.jobs.get(3).due, 1050);
  assert.deepEqual(f.failures, ['retention-maintenance-failed']);
  f.recover(1050);
  assert.deepEqual(f.rows, []);
  assert.equal(f.scheduler.status().ready, true);
  f.scheduler.stop();
});

test('persistent first-retry registration failure remains bounded and fail closed', () => {
  const f = initialRetryFixture('throw', true);
  assert.equal(f.scheduler.start(), true);
  assert.equal(f.fail(), false);
  assert.equal(f.count(), 3);
  assert.equal(f.jobs.size, 0);
  assert.equal(f.scheduler.status().ready, false);
  assert.deepEqual(f.failures, ['retention-maintenance-failed', 'retention-retry-unavailable']);
  f.scheduler.stop();
});

// A failed cancellation is not evidence that the invalidated timer can service a retry.
for (const removed of [false, true]) test(`retry survives cancellation failure (removed=${removed})`, () => {
  let clock = 1000, registrations = 0, failClock = false;
  const rows = [1050], jobs = new Map(), callbacks = new Map(), failures = [];
  const scheduler = createReplayRetentionScheduler({maintain(at) {
    const deleted = Number(rows.length > 0 && rows[0] <= at);
    if (deleted) rows.shift();
    return {deleted, nextExpiry: rows[0] ?? null};
  }}, {
    now() {
      if (failClock) { failClock = false; throw Error('private clock failure'); }
      return clock;
    },
    setTimer(fn, delay) {
      const id = ++registrations;
      callbacks.set(id, fn);
      jobs.set(id, {fn, due: clock + delay});
      if (id === 1) failClock = true;
      return id;
    },
    clearTimer(id) {
      if (id === 1) {
        if (removed) jobs.delete(id);
        throw Error('private cancellation failure');
      }
      jobs.delete(id);
    },
    onFailure(code) { failures.push(code); },
  });
  assert.equal(scheduler.start(), false);
  assert.equal(scheduler.status().ready, false);
  assert.equal(registrations, 2);
  assert.equal(jobs.get(2).due, 1050);
  assert.deepEqual(failures, ['retention-maintenance-failed']);
  // Cancellation may have failed physically, but the stale generation has no authority.
  callbacks.get(1)();
  assert.equal(registrations, 2);
  assert.equal(scheduler.status().ready, false);
  clock = 1050;
  for (const [id, job] of [...jobs]) if (job.due <= clock) { jobs.delete(id); job.fn(); }
  assert.deepEqual(rows, []);
  assert.equal(scheduler.status().ready, true);
  scheduler.stop();
  assert.equal(jobs.size, 0);
});
