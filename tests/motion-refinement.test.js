// tests/motion-refinement.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import * as authority from '../src/simulation.js';
import * as telemetry from '../src/match-telemetry.js';
import * as highlights from '../src/highlight-desk.js';
import { createReplayRecorder, MAX_REPLAY_TICKS, REPLAY_RETENTION_MS } from '../src/replay-tape.js';
import { analyzeReplay } from '../tools/replay-analysis.mjs';
import { produceLocalReplay, consentMessage } from '../tools/refinement-replay-producer.mjs';
import { analyzeAdmittedRefinement, sealReplayObservation, verifyReplayObservation } from '../tools/refinement-replay-admission.mjs';

const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const revision = 'a'.repeat(40), createdAt = 100000, expiresAt = createdAt + REPLAY_RETENTION_MS;
const consent = generateKeyPairSync('ed25519'), producer = generateKeyPairSync('ed25519');
const identity = { revision, rules: 39, tableVersion: 'cpu-diff-v1' };
const analysis = { revision, authority, telemetry, highlights, now: () => createdAt + 1 };
const verify = envelope => verifyReplayObservation(envelope, {
  ...identity, publicKey: producer.publicKey, now: createdAt + 2,
});

test('a genuine out-of-range jab and a completed CPU throw enter signed development counters only', async () => {
  const options = { rules: 39, mode: 'singles', format: 'sprint', ids: ['chad', 'dale'],
    seed: 17, venue: 'dome', closeStart: false, difficulty: 'normal', difficultyTable: identity.tableVersion };
  const game = authority.createMatch(options), recorder = createReplayRecorder(options, game);
  while (game.phase === 'live' && game.tick < MAX_REPLAY_TICKS) {
    const command = game.tick === 0 ? { act: 'punch', pressId: 1 } : {};
    assert.ok(recorder.record(game.tick, command));
    authority.step(game, { 0: command });
  }
  const tape = recorder.finish(game, { id: 'motion-refinement', now: createdAt });
  const bytes = Buffer.from(JSON.stringify(tape)), tapeSha256 = hash(bytes);
  const payload = { schema: 1, scope: 'local-replay-refinement', origin: 'authenticated-local',
    revision, tapeSha256, createdAt, expiresAt, split: 'development', consentId: hash('consent'),
    humanSeats: [0], issuedAt: createdAt, context: {} };
  const receipt = { payload, signature: sign(null, consentMessage(payload), consent.privateKey).toString('base64url') };
  const envelope = await produceLocalReplay(bytes, { ...analysis, receipt, consentPublicKey: consent.publicKey,
    producerPrivateKey: producer.privateKey, consentStatus: async () => 'active' });
  const { motion } = verify(envelope);
  assert.equal(motion.exchanges, 2);
  assert.equal(motion.short, 1);
  assert.ok(motion.starts > 0 && motion.startToResolutionTicks > 0);
  assert.ok(motion.recoveries > 0 && motion.resolutionToReadyTicks > 0);
  assert.doesNotMatch(JSON.stringify(envelope), /pressId|rangeM|closingMps|recoveryTick|serial|chad|dale/);
  assert.equal(analyzeReplay(bytes, analysis).training, null);
  const holdout = analyzeReplay(bytes, { ...analysis, attestation: { schema: 1, scope: 'replay-refinement',
    allHumanSeats: true, revision, tapeSha256, split: 'holdout' } });
  assert.ok(!Object.hasOwn(holdout.training, 'motion'));
});

// Independent controlled envelopes exercise the cohort threshold without
// reusing a single native tape as evidence for multiple participants.
function row(index) {
  const tapeSha256 = hash(String(index));
  return { source: 'player', consent: true, sampleId: hash(revision + ':' + tapeSha256), split: 'development',
    replayEvidence: { revision, tapeSha256, expiresAt, origin: 'reconstructed-local' },
    record: { schema: 'frwf2.match-telemetry', v: 1, rules: 39, difficultyTable: identity.tableVersion,
      difficulty: 'normal', venue: 'dome', mode: 'singles', lengthTicks: 120, result: { winner: 1 },
      fighters: ['human', 'cpu'].map((control, slot) => ({ slot, control, stats: { attempts: { jab: 1 } } })) },
    motion: { v: 1, exchanges: 2, short: 1, starts: 2, startToResolutionTicks: 23,
      recoveries: 1, resolutionToReadyTicks: 16 } };
}
const seal = input => sealReplayObservation(input, { privateKey: producer.privateKey, allHumanSeats: true,
  issuedAt: createdAt + 1, consentReceiptSha256: hash('receipt') });
const analyze = (rows, at = createdAt + 2) => analyzeAdmittedRefinement({ ...identity, schema: 1, rows },
  { publicKey: producer.publicKey, now: () => at }).report;

test('signed motion projection rejects impossible counters, scope changes and altered totals', () => {
  const input = row(1);
  input.motion.private = 'never-store';
  const envelope = seal(input);
  assert.ok(!Object.hasOwn(verify(envelope).motion, 'private'));
  envelope.payload.observation.motion.startToResolutionTicks++;
  assert.throws(() => verify(envelope), /signature/);
  for (const bad of [{ v: 2 }, { exchanges: 0 }, { starts: 3 }, { short: -1 }, { recoveries: 0 },
    { resolutionToReadyTicks: 121 }, { startToResolutionTicks: 4.5 }])
    assert.throws(() => seal({ ...input, motion: { ...input.motion, ...bad } }), /motion/);
  assert.throws(() => seal({ ...input, split: 'holdout' }), /motion/);
  assert.throws(() => seal({ ...input, record: { ...input.record, mode: 'online' } }), /motion/);
  const twoHumans = row(2);
  twoHumans.record.fighters[1].control = 'human';
  assert.throws(() => seal(twoHumans), /motion/);
  const legacy = row(1);
  delete legacy.motion;
  assert.ok(!Object.hasOwn(verify(seal(legacy)), 'motion'));
  assert.throws(() => analyze([seal(legacy), seal(input)]), /Conflicting duplicate/);
});

test('motion timings require 20 distinct signed contributors per metric, without holdout or policy effects', () => {
  const rows = Array.from({ length: 19 }, (_, i) => seal(row(i)));
  const legacy = row(20), holdout = row(21);
  delete legacy.motion;
  delete holdout.motion;
  holdout.split = 'holdout';
  const noise = [seal(legacy), seal(holdout)];
  assert.deepEqual(analyze([...rows, rows[0], row(99), ...noise]).player.development.motion, { suppressed: true });
  const interrupted = row(22);
  interrupted.motion.recoveries = interrupted.motion.resolutionToReadyTicks = 0;
  rows.push(seal(interrupted));
  const report = analyze([...rows, rows[0]]);
  assert.deepEqual(report.player.development.motion, { suppressed: false, hz: 60, matches: 20, exchanges: 40,
    outOfReachShare: .5, startToResolution: { suppressed: false, matches: 20, samples: 40, meanTicks: 11.5 },
    resolutionToAttackerReady: { suppressed: true } });
  assert.ok(!Object.hasOwn(report.player.holdout, 'motion'));
  assert.equal(report.promotionAuthorized, false);
  assert.equal(report.proposal, null);
  assert.doesNotMatch(JSON.stringify(report), /sampleId|tapeSha256|consentReceiptSha256/);
  rows.push(seal(row(23)));
  assert.deepEqual(analyze(rows).player.development.motion.resolutionToAttackerReady,
    { suppressed: false, matches: 20, samples: 20, meanTicks: 16 });
  assert.deepEqual(analyze(rows, expiresAt).player.development.motion, { suppressed: true });
});
