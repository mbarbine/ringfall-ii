// tools/replay-analysis.mjs — Reconstruct a retained local replay, never promote a policy.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { openSync, closeSync, readSync, writeFileSync, fstatSync, lstatSync, realpathSync, constants } from 'node:fs';
import { resolve, dirname, basename, relative, isAbsolute } from 'node:path';
import { parseArgs } from 'node:util';
import { pathToFileURL } from 'node:url';
import { validateReplayTape, createReplayCursor, verifyReplayStart, verifyReplayStep, replayAvailable, MAX_REPLAY_BYTES } from '../src/replay-tape.js';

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
export function analyzeReplay(bytes, { revision, authority, telemetry, highlights, attestation = null, now = Date.now }) {
  if (!(bytes instanceof Uint8Array) || bytes.length > MAX_REPLAY_BYTES || !revisionId(revision)) throw Error('Invalid bounded replay input');
  const snapshot = Buffer.from(bytes);
  // Pin the declared partition and normalized context before invoking external callbacks.
  // This is an immutable analysis input, not independent proof of consent.
  const admitted = attestation === null ? null : {
    schema: attestation?.schema, scope: attestation?.scope, allHumanSeats: attestation?.allHumanSeats,
    tapeSha256: attestation?.tapeSha256, revision: attestation?.revision, split: attestation?.split,
    context: trainingContext(attestation?.context),
  };
  // Bind decoding and provenance to one private byte snapshot.
  let decoded;
  try { decoded = new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(snapshot); }
  catch { throw Error('Invalid UTF-8 replay bytes'); }
  let parsed;
  try { parsed = JSON.parse(decoded); } catch { throw Error('Invalid private replay JSON'); }
  const tape = validateReplayTape(parsed, authority.currentRules);
  if (tape.kind !== 'command-replay') throw Error('Replay is expired or has no recorded outcome');
  let lastSeen = -1;
  const checkRetention = () => {
    const at = now();
    if (!Number.isSafeInteger(at) || at < lastSeen) throw Error('Replay clock regressed or invalid');
    if (!fresh(tape, at)) throw Error('Replay expired during analysis');
    lastSeen = at;
  };
  checkRetention();
  const digest = hash(snapshot), consent = consentValid(admitted, digest, revision);
  if (admitted !== null && !consent) throw Error('Consent attestation does not match replay and revision');
  const cursor = createReplayCursor(tape), game = authority.createMatch({ ...tape.options, rules: tape.v });
  checkRetention();
  if (game.tick !== 0 || game.version !== tape.v || game.result || JSON.stringify(game.options?.ids) !== JSON.stringify(tape.options.ids)) throw Error('Replay authority identity mismatch');
  verifyReplayStart(tape,game);
  checkRetention();
  // No uploaded state, damage, outcome, training labels or highlight timestamps enter the authority.
  const record = consent ? telemetry.createMatchTelemetry() : null;
  checkRetention();
  const desk = new highlights.HighlightDesk();
  checkRetention();
  const events = createHash('sha256');
  let seen = 0, boundary = 'playing';
  while (boundary === 'playing') {
    const tick = game.tick;
    if (tick >= tape.through) throw Error('Recorded replay did not finish');
    checkRetention();
    authority.step(game, { 0: cursor(tick) });
    checkRetention();
    if (game.tick !== tick + 1 || game.version !== tape.v || !game.players.every(p => [p.x, p.z, p.hp, p.stamina].every(Number.isFinite))) throw Error('Replay authority stalled or returned invalid state');
    const delta = game.events.filter(e => e.n > seen);
    for (const e of delta) {
      if (e.n !== seen + 1) throw Error('Replay event history is incomplete');
      seen = e.n; events.update(JSON.stringify(e) + '\n');
    }
    if (game.serial !== seen) throw Error('Replay event history is incomplete');
    // Verify each authority boundary before forwarding its state to consumers.
    verifyReplayStep(tape,game,tick);
    checkRetention();
    if (record) telemetry.observeMatch(record, game);
    checkRetention();
    if (delta.length || game.result) {
      // Telemetry must not pass a changed authority boundary to highlights.
      if (record) verifyReplayStep(tape,game,tick);
      checkRetention();
      desk.observe(game.tick, delta, game.result);
    }
    checkRetention();
    // Recheck after consumers to preserve the existing mutation guard.
    boundary = verifyReplayStep(tape,game,tick) ? 'complete' : 'playing';
    checkRetention();
  }
  if (boundary !== 'complete') throw Error('Replay did not complete');
  checkRetention();
  const clips = desk.rows.map(mark => {
    checkRetention();
    const clip = highlights.makeHighlightClip(mark, game.tick);
    checkRetention();
    return clip;
  }).filter(Boolean);
  const report = { schema: 1, kind: 'frwf2.reconstructed-replay', revision, rules: tape.v, tapeSha256: digest,
    expiresAt: tape.expiresAt, endTick: game.tick, eventCount: seen, eventSha256: events.digest('hex'),
    boundary, clips, training: null, promotionAuthorized: false,
    sourceBoundary: 'Reconstructed local command tape; matching result is not proof of an authenticated original match or consent. Replay-derived rows require independently verified producer attestation.' };
  if (consent) {
    checkRetention();
    const matchRecord = telemetry.finishMatchRecord(record, game, game.players.map(p => p.slot === 0 ? 'human' : 'cpu'));
    checkRetention();
    verifyReplayStep(tape,game,tape.through - 1);
    checkRetention();
    report.training = { sampleId: hash(revision + ':' + digest), source: 'player', split: admitted.split, consent: true,
      context: admitted.context, record: matchRecord, replayEvidence: { revision, expiresAt: tape.expiresAt, tapeSha256: digest, origin: 'reconstructed-local' } };
  }
  checkRetention();
  return report;
}

function readBounded(file, limit) {
  let fd;
  try { fd = openSync(file, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK); }
  catch { throw Error('Private bounded replay input required'); }
  try {
    const info = fstatSync(fd);
    if (!info.isFile() || info.size > limit || (info.mode & 0o077) !== 0 || info.nlink !== 1) throw Error('Private bounded replay input required');
    const bytes = Buffer.allocUnsafe(limit + 1);
    let size = 0;
    while (size < bytes.length) {
      const count = readSync(fd, bytes, size, bytes.length - size, null);
      if (count === 0) break;
      size += count;
    }
    if (size > limit) throw Error('Private bounded replay input required');
    return bytes.subarray(0, size);
  } finally { closeSync(fd); }
}
function privatePath(root, file) {
  const path = resolve(file), parent = realpathSync(dirname(path)), target = resolve(parent, basename(path));
  const info = lstatSync(parent);
  if (!outside(root, target) || !info.isDirectory() || (info.mode & 0o077) !== 0) throw Error('Private external replay directory required');
  return target;
}
function readAttestation(file) {
  const bytes = readBounded(file, 8192);
  try { return JSON.parse(new TextDecoder('utf-8', {fatal:true,ignoreBOM:true}).decode(bytes)); }
  catch { throw Error('Invalid private attestation JSON'); }
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const { values } = parseArgs({ strict: true, options: { input: { type: 'string' }, output: { type: 'string' }, attestation: { type: 'string' } } });
  if (!values.input || !values.output) throw Error('Usage: --input PRIVATE_REPLAY.json --output PRIVATE_REPORT.json [--attestation PRIVATE_ATTESTATION.json]');
  const git = (...args) => execFileSync('git', args, { encoding: 'utf8', timeout: 10000, maxBuffer: 1024 * 1024 }).trim();
  const root = git('rev-parse', '--show-toplevel'), revision = git('rev-parse', 'HEAD');
  if (root !== realpathSync(process.cwd()) || git('status', '--porcelain=v1', '--untracked-files=all', '--ignore-submodules=none')) throw Error('Exact clean checkout required');
  const input = privatePath(root, values.input), output = privatePath(root, values.output), attestationFile = values.attestation ? privatePath(root, values.attestation) : null;
  const [authority, telemetry, highlights] = await Promise.all([import('../src/simulation.js'), import('../src/match-telemetry.js'), import('../src/highlight-desk.js')]);
  const attestation = attestationFile ? readAttestation(attestationFile) : null;
  const report = analyzeReplay(readBounded(input, MAX_REPLAY_BYTES), { revision, authority, telemetry, highlights, attestation });
  if (git('rev-parse', 'HEAD') !== revision || git('status', '--porcelain=v1', '--untracked-files=all', '--ignore-submodules=none')) throw Error('Checkout changed during replay');
  const publicationStarted = Date.now();
  if (!Number.isSafeInteger(publicationStarted) || publicationStarted < 0) throw Error('Replay clock regressed or invalid before report publication');
  if (publicationStarted >= report.expiresAt) throw Error('Replay expired before report publication');
  const serialized = JSON.stringify(report, null, 2) + '\n';
  const publicationAt = Date.now();
  if (!Number.isSafeInteger(publicationAt) || publicationAt < publicationStarted) throw Error('Replay clock regressed or invalid before report publication');
  if (publicationAt >= report.expiresAt) throw Error('Replay expired before report publication');
  writeFileSync(output, serialized, { flag: 'wx', mode: 0o600 });
  console.log(JSON.stringify({ revision, endTick: report.endTick, clips: report.clips.length, trainingRow: report.training !== null, expiresAt: report.expiresAt, promotionAuthorized: false }));
}
