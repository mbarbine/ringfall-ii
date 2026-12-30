// tools/replay-analysis.mjs — Reconstruct a retained local replay, never promote a policy.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { openSync, closeSync, readFileSync, writeFileSync, statSync, realpathSync } from 'node:fs';
import { resolve, dirname, basename, relative, isAbsolute } from 'node:path';
import { parseArgs } from 'node:util';
import { pathToFileURL } from 'node:url';
import { validateReplayTape, createReplayCursor, verifyReplayStart, verifyReplayStep, replayAvailable, MAX_REPLAY_BYTES } from '../src/replay-tape.js';
import { createMotionObserver } from '../src/motion-observer.js';

const hash = value => createHash('sha256').update(value).digest('hex');
const revisionId = x => typeof x === 'string' && /^[a-f0-9]{40}$/.test(x);
const fresh = replayAvailable;
const outside = (root, file) => { const r = relative(root, file); return r === '..' || r.startsWith('../') || r.startsWith('..\\') || isAbsolute(r); };
const contextAxes = {
  input: ['keyboard', 'touch', 'gamepad', 'mixed'], device: ['desktop', 'phone', 'tablet'],
  motion: ['standard', 'reduced'], network: ['local', 'low', 'medium', 'high'],
  skill: ['new', 'returning', 'experienced'], region: ['africa', 'asia', 'europe', 'north-america', 'oceania', 'south-america'],
  accessibility: ['standard', 'adapted', 'unknown'],
};
function trainingContext(context) {
  return Object.fromEntries(Object.entries(contextAxes).map(([key, allowed]) => [key, allowed.includes(context?.[key]) ? context[key] : 'unknown']));
}
function consentValid(attestation, digest, revision) {
  return attestation?.schema === 1 && attestation.scope === 'replay-refinement' && attestation.allHumanSeats === true &&
    attestation.tapeSha256 === digest && attestation.revision === revision && ['development', 'holdout'].includes(attestation.split);
}
// Collapse the verified authority run to counters. No per-tick features, player
// identifiers, poses or display times enter the replay refinement envelope.
function motionTotals(observer) {
  if (!observer) return {};
  const motion = { v: 1, exchanges: 0, short: 0, starts: 0, startToResolutionTicks: 0,
    recoveries: 0, resolutionToReadyTicks: 0 };
  for (const row of observer.rows()) {
    if (!['punch', 'kick', 'throw', 'reversal'].includes(row.family)) continue;
    motion.exchanges++;
    if (row.outcome === 'short') motion.short++;
    if (row.startTick != null) {
      motion.starts++;
      motion.startToResolutionTicks += row.tick - row.startTick;
    }
    if (row.recoveryTick != null) {
      motion.recoveries++;
      motion.resolutionToReadyTicks += row.recoveryTick - row.tick;
    }
  }
  return motion.exchanges ? { motion } : {};
}
export function analyzeReplay(bytes, { revision, authority, telemetry, highlights, attestation = null, now = Date.now }) {
  if (!(bytes instanceof Uint8Array) || bytes.length > MAX_REPLAY_BYTES || !revisionId(revision)) throw Error('Invalid bounded replay input');
  const tape = validateReplayTape(JSON.parse(Buffer.from(bytes).toString('utf8')), authority.currentRules);
  if (tape.kind !== 'command-replay' || !fresh(tape, now())) throw Error('Replay is expired or has no recorded outcome');
  const digest = hash(bytes), consent = consentValid(attestation, digest, revision);
  if (attestation !== null && !consent) throw Error('Consent attestation does not match replay and revision');
  const cursor = createReplayCursor(tape), game = authority.createMatch({ ...tape.options, rules: tape.v });
  if (game.tick !== 0 || game.version !== tape.v || game.result || JSON.stringify(game.options?.ids) !== JSON.stringify(tape.options.ids)) throw Error('Replay authority identity mismatch');
  verifyReplayStart(tape,game);
  // No uploaded state, damage, outcome, training labels or highlight timestamps enter the authority.
  const record = consent ? telemetry.createMatchTelemetry() : null, desk = new highlights.HighlightDesk();
  const motion = consent && attestation.split === 'development' && game.version === 39 &&
    game.options.mode === 'singles' && game.players.length === 2 ? createMotionObserver(game) : null;
  const events = createHash('sha256');
  let seen = 0, boundary = 'playing';
  while (boundary === 'playing') {
    const tick = game.tick;
    if (tick >= tape.through) throw Error('Recorded replay did not finish');
    authority.step(game, { 0: cursor(tick) });
    if (game.tick !== tick + 1 || game.version !== tape.v || !game.players.every(p => [p.x, p.z, p.hp, p.stamina].every(Number.isFinite))) throw Error('Replay authority stalled or returned invalid state');
    const delta = game.events.filter(e => e.n > seen);
    for (const e of delta) {
      if (e.n !== seen + 1) throw Error('Replay event history is incomplete');
      seen = e.n; events.update(JSON.stringify(e) + '\n');
    }
    if (game.serial !== seen) throw Error('Replay event history is incomplete');
    motion?.observe(game);
    if (record) telemetry.observeMatch(record, game);
    if (delta.length || game.result) desk.observe(game.tick, delta, game.result);
    boundary = verifyReplayStep(tape,game,tick) ? 'complete' : 'playing';
  }
  if (boundary !== 'complete' || !fresh(tape, now())) throw Error('Replay expired before analysis completed');
  const clips = desk.rows.map(mark => highlights.makeHighlightClip(mark, game.tick)).filter(Boolean);
  const report = { schema: 1, kind: 'frwf2.reconstructed-replay', revision, rules: tape.v, tapeSha256: digest,
    expiresAt: tape.expiresAt, endTick: game.tick, eventCount: seen, eventSha256: events.digest('hex'),
    boundary, clips, training: null, promotionAuthorized: false,
    sourceBoundary: 'Reconstructed local command tape; matching result is not proof of an authenticated original match or consent. Replay-derived rows require independently verified producer attestation.' };
  if (consent) {
    const matchRecord = telemetry.finishMatchRecord(record, game, game.players.map(p => p.slot === 0 ? 'human' : 'cpu'));
    report.training = { sampleId: hash(revision + ':' + digest), source: 'player', split: attestation.split, consent: true,
      context: trainingContext(attestation.context), record: matchRecord, ...motionTotals(motion),
      replayEvidence: { revision, expiresAt: tape.expiresAt, tapeSha256: digest, origin: 'reconstructed-local' } };
  }
  return report;
}

function readBounded(file, limit) {
  const fd = openSync(file, 'r');
  try { const size = statSync(file).size; if (size > limit) throw Error('Input exceeds replay budget'); const bytes = readFileSync(fd); if (bytes.length > limit) throw Error('Input exceeds replay budget'); return bytes; }
  finally { closeSync(fd); }
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const { values } = parseArgs({ strict: true, options: { input: { type: 'string' }, output: { type: 'string' }, attestation: { type: 'string' } } });
  if (!values.input || !values.output) throw Error('Usage: --input PRIVATE_REPLAY.json --output PRIVATE_REPORT.json [--attestation PRIVATE_ATTESTATION.json]');
  const git = (...args) => execFileSync('git', args, { encoding: 'utf8', timeout: 10000, maxBuffer: 1024 * 1024 }).trim();
  const root = git('rev-parse', '--show-toplevel'), revision = git('rev-parse', 'HEAD');
  if (root !== realpathSync(process.cwd()) || git('status', '--porcelain=v1', '--untracked-files=all', '--ignore-submodules=none')) throw Error('Exact clean checkout required');
  const input = realpathSync(values.input), output = joinOutput(values.output), attestationFile = values.attestation ? realpathSync(values.attestation) : null;
  if (![input, output, ...(attestationFile ? [attestationFile] : [])].every(file => outside(root, file))) throw Error('Private replay data and report must be outside checkout');
  const [authority, telemetry, highlights] = await Promise.all([import('../src/simulation.js'), import('../src/match-telemetry.js'), import('../src/highlight-desk.js')]);
  const attestation = attestationFile ? JSON.parse(readBounded(attestationFile, 8192)) : null;
  const report = analyzeReplay(readBounded(input, MAX_REPLAY_BYTES), { revision, authority, telemetry, highlights, attestation });
  if (git('rev-parse', 'HEAD') !== revision || git('status', '--porcelain=v1', '--untracked-files=all', '--ignore-submodules=none')) throw Error('Checkout changed during replay');
  if (Date.now() >= report.expiresAt) throw Error('Replay expired before report publication');
  writeFileSync(output, JSON.stringify(report, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
  console.log(JSON.stringify({ revision, endTick: report.endTick, clips: report.clips.length, trainingRow: report.training !== null, expiresAt: report.expiresAt, promotionAuthorized: false }));
}
function joinOutput(file) { const path = resolve(file); return resolve(realpathSync(dirname(path)), basename(path)); }
