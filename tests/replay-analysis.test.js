// tests/replay-analysis.test.js — Controlled authority, real telemetry, no native game claim.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createReplayRecorder, REPLAY_RETENTION_MS } from '../src/replay-tape.js';
import { analyzeReplay } from '../tools/replay-analysis.mjs';
import * as telemetry from '../src/match-telemetry.js';
const revision = 'a'.repeat(40), time = 10000;
const options = { rules: 39, ids: ['chad', 'dale'], seed: 7, venue: 'dome', mode: 'singles', cpuPolicy: 'brain-v1', difficulty: 'normal', difficultyTable: 'cpu-diff-v1', format: 'standard' };
const outcome = { tick: 4, method: 'Pinfall', winner: 0 };
function bytes() {
  const a=authority(),m=a.createMatch(options),r=createReplayRecorder(options,m);
  for(let i=0;i<4;i++){const c=i===1?{act:'punch',pressId:1}:{};r.record(i,c);a.step(m,{0:c});}
  return Buffer.from(JSON.stringify(r.finish(m,{id:'analysis-fixture',now:time}))); 
}
function authority() {
  return { currentRules: 39,
    createMatch(options) { return { options, version: 39, tick: 0, serial: 0, phase: 'live', result: null, events: [], players: options.ids.map((id, slot) => ({ id, slot, x: slot, z: 0, hp: 100, stamina: 80 })) }; },
    step(m, c) { m.tick++; if (c[0].act) m.events.push({ n: ++m.serial, t: m.tick, type: 'throw', label: 'Observed beat', attacker: 0, defender: 1, move: 'jab', outcome: 'hit' }); if (m.tick === 4) {m.result = outcome;m.phase='result';} },
  };
}
const highlights = { HighlightDesk: class { rows = []; observe(tick, events, result) { for (const e of events) this.rows.push({ start: 0, tick: e.t, label: e.label }); if (result) this.rows.push({ start: 1, tick, label: result.method }); } }, makeHighlightClip(mark, end) { return { ...mark, end }; } };
const setup = () => ({ revision, authority: authority(), telemetry, highlights, now: () => time + 1 });
const attestation = b => ({ schema: 1, scope: 'replay-refinement', allHumanSeats: true, revision, tapeSha256: createHash('sha256').update(b).digest('hex'), split: 'holdout', context: { input: 'touch', private: 'not-exported' } });
test('reconstructs observed highlight marks and exact result without exporting training data by default', () => {
  const b = bytes(), r = analyzeReplay(b, setup());
  assert.equal(r.boundary, 'complete'); assert.equal(r.endTick, 4); assert.equal(r.eventCount, 1);
  assert.deepEqual(r.clips.map(c => c.tick), [2, 4]); assert.equal(r.training, null); assert.equal(r.expiresAt, time + REPLAY_RETENTION_MS);
  assert.deepEqual(analyzeReplay(b, setup()), r); assert(!JSON.stringify(r).includes('pressId'));
});
test('consent-attested reconstruction emits bounded real match telemetry, not the command tape', () => {
  const b = bytes(), r = analyzeReplay(b, { ...setup(), attestation: attestation(b) });
  assert.equal(r.training.record.fighters[0].stats.attempts.jab, 1); assert.equal(r.training.record.fighters[0].control, 'human');
  assert.equal(r.training.record.fighters[1].control, 'cpu'); assert.equal(r.training.split, 'holdout');
  assert.equal(r.training.context.input, 'touch'); assert.equal(r.training.context.private, undefined);
  assert.equal(r.training.replayEvidence.expiresAt, r.expiresAt); assert.equal(r.promotionAuthorized, false);
  assert(!JSON.stringify(r).includes('pressId'));
});
test('wrong consent, expiration, missing ticks, divergent result or missing events cannot produce evidence', () => {
  const b = bytes(); assert.throws(() => analyzeReplay(b, { ...setup(), attestation: { ...attestation(b), allHumanSeats: false } }), /Consent/);
  assert.throws(() => analyzeReplay(b, { ...setup(), now: () => time + REPLAY_RETENTION_MS }), /expired/);
  const stalled = setup(); stalled.authority.step = () => {}; assert.throws(() => analyzeReplay(b, stalled), /stalled/);
  const changed = setup(), step = changed.authority.step; changed.authority.step = (m, c) => { step(m, c); if (m.result) m.result = { ...m.result, winner: 1 }; }; assert.throws(() => analyzeReplay(b, changed), /terminal state/);
  const missing = setup(); missing.authority.step = m => { m.tick++; m.serial++; }; assert.throws(() => analyzeReplay(b, missing), /incomplete/);
  let calls = 0; assert.throws(() => analyzeReplay(b, { ...setup(), now: () => ++calls === 1 ? time + 1 : time + REPLAY_RETENTION_MS }), /expired/);
});
