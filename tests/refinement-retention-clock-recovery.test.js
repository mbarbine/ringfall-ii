// tests/refinement-retention-clock-recovery.test.js — Preserve a reachable cutoff during a transient clock outage.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createReplayRetentionScheduler } from '../tools/refinement-retention-scheduler.mjs';
function fixture(expiry = 1050) {
  let wall = 1000, unavailable = false, id = 0;
  const rows = expiry === null ? [] : [expiry], jobs = new Map(), failures = [];
  const scheduler = createReplayRetentionScheduler({ maintain(at) {
    const before = rows.length;
    while (rows.length && rows[0] <= at) rows.shift();
    return { deleted: before - rows.length, nextExpiry: rows[0] ?? null };
  } }, {
    now() { if (unavailable) throw Error('private clock failure'); return wall; },
    setTimer(fn, delay) { const token = ++id; jobs.set(token, {fn, due: wall + delay}); return token; },
    clearTimer(token) { jobs.delete(token); },
    onFailure: code => failures.push(code),
  });
  return {scheduler, rows, failures, set(at, fail) { wall = at; unavailable = fail; },
    due() { assert.equal(jobs.size, 1); return [...jobs.values()][0].due; },
    advance(at, fail) { wall = at; unavailable = fail; for (const [id, j] of [...jobs]) if (j.due <= at) { jobs.delete(id); j.fn(); } }};
}

test('transient clock outage just before a known cutoff gets one prompt recovery attempt', () => {
  const f = fixture();
  assert.equal(f.scheduler.start(), true);
  f.set(1049, true);
  assert.equal(f.scheduler.wake(), false);
  assert.equal(f.scheduler.status().ready, false);
  assert.equal(f.due(), 1050);
  f.advance(1050, false);
  assert.deepEqual(f.rows, []);
  assert.equal(f.scheduler.status().ready, true);
  f.scheduler.stop();
});

test('persistent clock outage backs off after the single prompt retry and can recover', () => {
  const f = fixture(); f.scheduler.start();
  f.set(1048, true); f.scheduler.wake();
  assert.equal(f.due(), 1049);
  f.advance(1049, true);
  assert.equal(f.due(), 2049);
  assert.equal(f.scheduler.status().ready, false);
  f.advance(2049, false);
  assert.deepEqual(f.rows, []);
  assert.equal(f.scheduler.status().ready, true);
  f.scheduler.stop();
});

test('unknown cutoff retains ordinary idle polling during clock outage', () => {
  const f = fixture(null); f.scheduler.start();
  f.set(1049, true); f.scheduler.wake();
  assert.equal(f.due(), 61049);
  assert.equal(f.scheduler.status().ready, false);
  f.scheduler.stop();
});
