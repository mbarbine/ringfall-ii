// tools/check-stabilization-batches.mjs — Account for engineering evidence before the full user pass.
import {readFileSync, realpathSync, statSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {dirname, isAbsolute, relative, resolve, sep} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const contractPath = resolve(root, 'docs/evidence/stabilization-batch-contract.json');
const shaPattern = /^[0-9a-f]{40}$/;
const batchIds = Array.from({length: 11}, (_, index) => `F${String(index).padStart(2, '0')}`);
const stageIds = ['unit', 'controls', 'modern', 'art', 'archive', 'legacy', 'build', 'browser', 'contact', 'fight-lab', 'fight-lab-reciprocal', 'rooms', 'combat-review', 'replay', 'combat-soak', 'rematch-soak'];
const moveCriteria = ['route', 'start', 'defense', 'reaction', 'recovery'];
const layers = new Set(['source', 'component', 'authority', 'rig', 'browser', 'rendered', 'performance', 'replay', 'integration', 'review']);
const outcomes = new Set(['pass', 'fail', 'blocked', 'not-run', 'skipped']);
const inventoryBatches = ['F02', 'F07', 'F10'];
const acceptedStatus = 'accepted, pending user testing';
const scope = 'stabilization-pre-user-testing';
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const text = value => typeof value === 'string' && value.trim().length > 0;
const uniqueStrings = values => Array.isArray(values) && values.every(text) && new Set(values).size === values.length;
const exactSet = (actual, expected) => uniqueStrings(actual) && actual.length === expected.length && expected.every(id => actual.includes(id));
const includes = (values, value) => Array.isArray(values) && values.includes(value);

export function validReference(value) {
  if (!text(value)) return false;
  if (value.startsWith('https://')) {
    try {
      const url = new URL(value);
      return url.protocol === 'https:' && Boolean(url.hostname) && !url.username && !url.password;
    } catch { return false; }
  }
  const path = value.split('#')[0];
  return /^[A-Za-z0-9_.\/-]+$/.test(path) && !isAbsolute(path) && !path.endsWith('/') && path.split('/').every(part => part && part !== '.' && part !== '..');
}

function timestamp(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(value)) return NaN;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) && new Date(parsed).toISOString().slice(0, 19) === value.slice(0, 19) ? parsed : NaN;
}

export function readStabilizationContract() {
  return JSON.parse(readFileSync(contractPath, 'utf8'));
}

function validateContract(contract) {
  if (!object(contract) || contract.schema !== 1 || contract.scope !== scope || contract.acceptedStatus !== acceptedStatus) throw Error('Unsupported stabilization contract.');
  if (!object(contract.inventory) || contract.inventory.expectedCount !== 539 || !uniqueStrings(contract.inventory.ids) || contract.inventory.ids.length !== 539 || !validReference(contract.inventory.source)) throw Error('Contract must pin exactly 539 unique existing move IDs.');
  if (!Array.isArray(contract.batches) || !exactSet(contract.batches.map(batch => batch.id), batchIds)) throw Error('Contract must contain F00–F10 exactly once.');
  if (!Array.isArray(contract.stages) || !exactSet(contract.stages.map(stage => stage.id), stageIds)) throw Error('Contract must preserve the complete required stage inventory.');
  if (!Array.isArray(contract.moveCriteria) || !exactSet(contract.moveCriteria.map(check => check.id), moveCriteria)) throw Error('Contract must preserve all five move criteria.');
  for (const batch of contract.batches) {
    if (!Array.isArray(batch.checks) || !batch.checks.length || !uniqueStrings(batch.checks.map(check => check.id))) throw Error(`Invalid contract checks for ${batch.id}.`);
  }
  for (const check of [...contract.moveCriteria, ...contract.batches.flatMap(batch => batch.checks)]) {
    if (!text(check.criterion) || !uniqueStrings(check.layers) || !check.layers.length || check.layers.some(layer => !layers.has(layer))) throw Error(`Invalid required evidence layers for ${check.id}.`);
    if (check.metrics !== undefined && (!Array.isArray(check.metrics) || check.metrics.some(metric => !text(metric.name) || !['eq', 'gte', 'lte'].includes(metric.operator) || !['number', 'boolean'].includes(typeof metric.value) || (typeof metric.value === 'number' && !Number.isFinite(metric.value))))) throw Error(`Invalid metric contract for ${check.id}.`);
  }
  for (const stage of contract.stages) if (!text(stage.command) || !layers.has(stage.layer)) throw Error(`Invalid stage contract for ${stage.id}.`);
}

/** This checks receipt consistency, not the truth of attestations or human approval. */
export function evaluateStabilizationBatches({revision, receipt, inventoryIds, sourceIdentity, contract = readStabilizationContract(), now = new Date().toISOString()}) {
  validateContract(contract);
  const issues = [];
  let completeMoves = 0;
  let passedStages = 0;
  const add = (code, message, affected = batchIds, invalid = false) => issues.push({code, message, batches: [...affected], invalid});
  const finish = () => {
    const batches = contract.batches.map(batch => {
      const blockers = issues.filter(issue => issue.batches.includes(batch.id));
      return {id: batch.id, title: batch.title, status: blockers.length ? 'not accepted' : acceptedStatus, blockers: blockers.map(issue => ({code: issue.code, message: issue.message}))};
    });
    return {
      schema: 1, scope, revision, status: issues.length ? 'hold' : acceptedStatus,
      accepted: issues.length === 0, exitCode: issues.some(issue => issue.invalid) ? 2 : issues.length ? 1 : 0,
      evidenceAccountingOnly: true, userTesting: 'pending', physicalDeviceTesting: 'pending', releaseApproval: 'pending',
      counts: {acceptedBatches: batches.filter(batch => batch.status === acceptedStatus).length, requiredBatches: 11, completeMoves, requiredMoves: 539, passedStages, requiredStages: stageIds.length},
      batches, issues,
      limitation: 'A consistent receipt records engineering acceptance only. It does not independently validate every artifact, certify physical hardware or human quality, approve production, or replace charter/program gates.'
    };
  };
  if (!shaPattern.test(revision ?? '')) add('revision', 'A full lowercase 40-character candidate SHA is required.', batchIds, true);
  if (!exactSet(inventoryIds, contract.inventory.ids)) add('inventory', 'The candidate inventory must contain exactly the pinned 539 unique IDs, with no missing, added or duplicate row.', inventoryBatches, true);
  if (!receipt) {
    add('receipt-missing', 'No detached candidate receipt was supplied; no batch is accepted.');
    return finish();
  }
  if (!object(receipt) || receipt.schema !== 1 || receipt.scope !== scope || receipt.synthetic === true) {
    add('receipt-schema', 'Unsupported or synthetic receipt; real evidence is required.', batchIds, true);
    return finish();
  }
  if (receipt.revision !== revision) add('receipt-revision', 'Receipt revision does not match the candidate.', batchIds, true);
  const createdAt = timestamp(receipt.createdAt);
  const nowMs = timestamp(now);
  if (!Number.isFinite(createdAt) || !Number.isFinite(nowMs) || createdAt > nowMs) add('receipt-time', 'Receipt creation time must be a valid nonfuture UTC timestamp.', batchIds, true);
  const committedAt = timestamp(sourceIdentity?.committedAt);
  if (!object(sourceIdentity) || sourceIdentity.revision !== revision || !shaPattern.test(sourceIdentity.tree ?? '') || !shaPattern.test(sourceIdentity.inventoryBlob ?? '') || !Number.isFinite(committedAt)) add('source-identity', 'Verified candidate tree, inventory blob and commit time are required.', batchIds, true);
  if (!object(receipt.source) || receipt.source.revision !== revision || receipt.source.tree !== sourceIdentity?.tree || receipt.source.inventoryBlob !== sourceIdentity?.inventoryBlob || receipt.source.clean !== true || receipt.source.completeCheckout !== true || receipt.source.originalAssets !== true || !validReference(receipt.source.reference)) add('source-receipt', 'Receipt source must match the verified clean complete candidate and original assets.', batchIds, true);
  if (Number.isFinite(createdAt) && Number.isFinite(committedAt) && createdAt < committedAt) add('receipt-stale', 'Receipt predates the candidate commit.', batchIds, true);
  if (!object(receipt.handoff) || receipt.handoff.userTesting !== 'pending' || receipt.handoff.physicalDeviceTesting !== 'pending' || receipt.handoff.releaseApproval !== 'pending' || !validReference(receipt.handoff.testGuide)) add('handoff', 'User testing, physical-device acceptance and release approval must remain explicitly pending, with a test guide reference.', ['F10'], true);

  const evidence = new Map();
  const allCheckIds = new Set([...contract.batches.flatMap(batch => batch.checks.map(check => check.id)), ...moveCriteria.map(id => `move.${id}`)]);
  if (!Array.isArray(receipt.evidence)) add('evidence-missing', 'Evidence must be an explicit array.', batchIds, true);
  for (const item of Array.isArray(receipt.evidence) ? receipt.evidence : []) {
    if (!object(item) || !text(item.id) || evidence.has(item.id)) { add('evidence-duplicate', 'Every evidence record needs a unique nonempty ID.', batchIds, true); continue; }
    evidence.set(item.id, item);
    const observed = timestamp(item.observedAt);
    if (item.revision !== revision) add('evidence-revision', `Evidence ${item.id} has a stale or mismatched revision.`, batchIds, true);
    if (!outcomes.has(item.outcome)) add('evidence-outcome', `Evidence ${item.id} has an invalid outcome.`, batchIds, true);
    else if (item.outcome !== 'pass') add('evidence-failed', `Evidence ${item.id} is ${item.outcome}; a passing record cannot hide it.`);
    if (!layers.has(item.layer) || !text(item.summary) || !validReference(item.reference) || !/^[0-9a-f]{64}$/.test(item.artifactSha256 ?? '') || !uniqueStrings(item.sourceReferences) || !item.sourceReferences.length || item.sourceReferences.some(reference => !validReference(reference)) || !uniqueStrings(item.caseIds) || !item.caseIds.length) add('evidence-details', `Evidence ${item.id} needs a valid layer, summary, artifact digest/source references and exact case IDs.`, batchIds, true);
    if (!Number.isFinite(observed) || observed < committedAt || observed > createdAt || observed > nowMs) add('evidence-time', `Evidence ${item.id} predates the candidate or has an invalid/future observation time.`, batchIds, true);
    if (!object(item.scope) || !uniqueStrings(item.scope.batches) || !uniqueStrings(item.scope.moves) || !uniqueStrings(item.scope.checks) || !uniqueStrings(item.scope.stages) || item.scope.batches.some(id => !batchIds.includes(id)) || item.scope.moves.some(id => !contract.inventory.ids.includes(id)) || item.scope.checks.some(id => !allCheckIds.has(id)) || item.scope.stages.some(id => !stageIds.includes(id))) add('evidence-scope', `Evidence ${item.id} has missing, duplicate or unknown scope identities.`, batchIds, true);
    if (item.metrics !== undefined && !object(item.metrics)) add('evidence-metrics', `Evidence ${item.id} metrics must be an object.`, batchIds, true);
  }

  function requireEvidence(refs, requiredLayers, owner, matches, affected, metrics = []) {
    if (!uniqueStrings(refs) || !refs.length) { add('references-missing', `${owner} needs distinct evidence references.`, affected); return; }
    const records = [];
    for (const id of refs) {
      const item = evidence.get(id);
      if (!item) { add('reference-unknown', `${owner} references missing evidence ${id}.`, affected, true); continue; }
      if (!object(item.scope) || !matches(item.scope)) { add('reference-scope', `${owner} references evidence outside its declared scope: ${id}.`, affected, true); continue; }
      if (item.outcome === 'pass' && item.revision === revision) records.push(item);
    }
    for (const layer of requiredLayers) if (!records.some(item => item.layer === layer)) add('layer-missing', `${owner} is missing passing ${layer} evidence.`, affected);
    for (const metric of metrics) {
      const values = records.filter(item => object(item.metrics) && Object.hasOwn(item.metrics, metric.name)).map(item => item.metrics[metric.name]);
      const valid = value => typeof value === typeof metric.value && (typeof value !== 'number' || Number.isFinite(value)) && (metric.operator === 'eq' ? value === metric.value : metric.operator === 'gte' ? value >= metric.value : value <= metric.value);
      if (!values.length || values.some(value => !valid(value))) add('metric', `${owner} requires ${metric.name} ${metric.operator} ${metric.value}; missing or contradictory measurements do not pass.`, affected);
    }
  }

  const suppliedBatches = new Map();
  if (!Array.isArray(receipt.batches)) add('batches-missing', 'Receipt must enumerate all eleven batches.');
  for (const batch of Array.isArray(receipt.batches) ? receipt.batches : []) {
    if (!object(batch) || !batchIds.includes(batch.id) || suppliedBatches.has(batch.id)) { add('batch-identity', 'Unknown or duplicate batch ID.', batchIds, true); continue; }
    suppliedBatches.set(batch.id, batch);
  }
  for (const required of contract.batches) {
    const batch = suppliedBatches.get(required.id);
    if (!batch || !object(batch.checks)) { add('batch-missing', `${required.id} has no complete check map.`, [required.id]); continue; }
    if (Object.keys(batch.checks).some(id => !required.checks.some(check => check.id === id))) add('check-unknown', `${required.id} contains an unknown check.`, [required.id], true);
    for (const check of required.checks) requireEvidence(batch.checks[check.id], check.layers, `${required.id}/${check.id}`, item => includes(item.batches, required.id) && includes(item.checks, check.id), [required.id], check.metrics);
  }

  const suppliedStages = new Map();
  if (!Array.isArray(receipt.stages)) add('stages-missing', 'Receipt must enumerate every required executed stage.', ['F00', 'F10']);
  for (const stage of Array.isArray(receipt.stages) ? receipt.stages : []) {
    if (!object(stage) || !stageIds.includes(stage.id) || suppliedStages.has(stage.id)) { add('stage-identity', 'Unknown or duplicate stage ID.', ['F00', 'F10'], true); continue; }
    suppliedStages.set(stage.id, stage);
  }
  for (const required of contract.stages) {
    const stage = suppliedStages.get(required.id);
    const before = issues.length;
    if (!stage) { add('stage-missing', `Required stage ${required.id} has not been recorded.`, ['F00', 'F10']); continue; }
    if (stage.revision !== revision || !text(stage.command) || (required.command.startsWith('npm ') && stage.command !== required.command)) add('stage-source', `Stage ${required.id} has a mismatched revision or invocation.`, ['F00', 'F10'], true);
    if (stage.executed !== true || stage.outcome !== 'pass' || !Number.isFinite(stage.durationMs) || stage.durationMs <= 0) add('stage-not-passed', `Stage ${required.id} must have actually executed and passed; skipped/not-run stages do not count.`, ['F00', 'F10']);
    requireEvidence(stage.evidence, [required.layer], `stage/${required.id}`, item => includes(item.stages, required.id), ['F00', 'F10']);
    if (issues.length === before) passedStages++;
  }

  const suppliedMoves = new Map();
  if (!Array.isArray(receipt.moves)) add('moves-missing', 'The 539-move evidence ledger is missing.', inventoryBatches);
  for (const move of Array.isArray(receipt.moves) ? receipt.moves : []) {
    if (!object(move) || !contract.inventory.ids.includes(move.id) || suppliedMoves.has(move.id)) { add('move-identity', 'Unknown or duplicate move ID in the evidence ledger.', inventoryBatches, true); continue; }
    suppliedMoves.set(move.id, move);
  }
  for (const id of contract.inventory.ids) {
    const move = suppliedMoves.get(id);
    const before = issues.length;
    if (!move || !object(move.criteria)) { add('move-missing', `Move ${id} has no complete criterion map.`, inventoryBatches); continue; }
    if (!['action', 'conditional-event', 'alias'].includes(move.kind) || !text(move.route) || (move.kind !== 'action' && !text(move.initiatingAction))) add('move-route', `Move ${id} requires an explicit legal route and, for an alias/event, its initiating action.`, inventoryBatches, true);
    if (Object.keys(move.criteria).some(criterion => !moveCriteria.includes(criterion))) add('move-criterion', `Move ${id} contains an unknown criterion.`, inventoryBatches, true);
    for (const criterion of contract.moveCriteria) requireEvidence(move.criteria[criterion.id], criterion.layers, `move/${id}/${criterion.id}`, item => includes(item.moves, id) && includes(item.checks, `move.${criterion.id}`), inventoryBatches);
    if (issues.length === before) completeMoves++;
  }

  if (!Array.isArray(receipt.blockers)) add('blocker-ledger', 'An explicit blocker ledger is required, including an empty array when none remain.');
  const blockerIds = new Set();
  for (const blocker of Array.isArray(receipt.blockers) ? receipt.blockers : []) {
    if (!object(blocker) || !text(blocker.id) || blockerIds.has(blocker.id) || !batchIds.includes(blocker.batch) || !text(blocker.summary)) { add('blocker-invalid', 'Every blocker requires a unique ID, canonical batch and summary.', batchIds, true); continue; }
    blockerIds.add(blocker.id);
    if (blocker.status !== 'resolved') add('blocker-open', `${blocker.id} remains unresolved: ${blocker.summary}`, [blocker.batch, 'F10']);
    else requireEvidence(blocker.evidence, ['review'], `blocker/${blocker.id}`, item => includes(item.batches, blocker.batch), [blocker.batch, 'F10']);
  }
  const pendingPrerequisites = batchIds.filter(id => id !== 'F10' && issues.some(issue => issue.batches.includes(id)));
  if (pendingPrerequisites.length) add('handoff-dependencies', `F10 cannot accept a handoff while ${pendingPrerequisites.join(', ')} remain unaccepted.`, ['F10']);
  return finish();
}

/** Parse IDs without splitting commas or newlines inside quoted CSV cells. */
export function parseInventoryIds(csv) {
  const rows = [];
  let row = [], value = '', quoted = false;
  for (let index = 0; index < csv.length; index++) {
    const char = csv[index];
    if (char === '"') {
      if (quoted && csv[index + 1] === '"') { value += '"'; index++; } else quoted = !quoted;
    } else if (char === ',' && !quoted) { row.push(value); value = ''; }
    else if (char === '\n' && !quoted) { row.push(value.replace(/\r$/, '')); rows.push(row); row = []; value = ''; }
    else value += char;
  }
  if (quoted) throw Error('Unterminated quoted inventory field.');
  if (row.length || value) { row.push(value.replace(/\r$/, '')); rows.push(row); }
  if (!rows.length || rows[0][0].replace(/^\uFEFF/, '') !== 'ID' || rows.slice(1).some(entry => entry.length !== rows[0].length)) throw Error('Invalid move inventory CSV.');
  return rows.slice(1).map(entry => entry[0]);
}

function git(...args) {
  return execFileSync('git', ['-C', root, ...args], {encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 32 * 1024 * 1024}).trim();
}

function verifyLocalReference(reference, revision, committed, artifactSha256) {
  if (!validReference(reference)) throw Error('Invalid artifact or source reference.');
  if (reference.startsWith('https://')) return;
  const path = reference.split('#')[0];
  const absolute = resolve(root, path);
  const actual = realpathSync(absolute);
  if (actual !== root && !actual.startsWith(root + sep)) throw Error('A referenced file resolves outside the checkout.');
  if (!statSync(actual).isFile()) throw Error('A referenced artifact is not a file.');
  if (artifactSha256 && createHash('sha256').update(readFileSync(actual)).digest('hex') !== artifactSha256) throw Error('A referenced artifact does not match its recorded SHA-256.');
  if (committed) git('cat-file', '-e', `${revision}:${path}`);
}

export function runCli(args = process.argv.slice(2)) {
  let revision, receiptPath, json = false;
  try {
    const seen = new Set();
    for (let index = 0; index < args.length; index++) {
      const option = args[index];
      if (seen.has(option)) throw Error(`Repeated option ${option}.`);
      seen.add(option);
      if (option === '--json') json = true;
      else if (option === '--revision' || option === '--receipt') {
        const value = args[++index];
        if (!value || value.startsWith('--')) throw Error(`Missing value for ${option}.`);
        if (option === '--revision') revision = value; else receiptPath = resolve(value);
      } else throw Error(`Unknown option ${option}.`);
    }
    if (!shaPattern.test(revision ?? '')) throw Error('Usage: node tools/check-stabilization-batches.mjs --revision <full SHA> [--receipt <detached JSON>] [--json]');
    const contract = readStabilizationContract();
    const inventoryIds = parseInventoryIds(readFileSync(resolve(root, contract.inventory.source), 'utf8'));
    let receipt, sourceIdentity;
    if (receiptPath) {
      if (statSync(receiptPath).size > 20 * 1024 * 1024) throw Error('Receipt exceeds the 20 MiB limit.');
      receipt = JSON.parse(readFileSync(receiptPath, 'utf8'));
      if (realpathSync(git('rev-parse', '--show-toplevel')) !== realpathSync(root)) throw Error('A real receipt requires this project to be its own Git checkout, not a directory in another repository.');
      if (git('rev-parse', 'HEAD') !== revision || git('status', '--porcelain', '--untracked-files=normal')) throw Error('A real receipt requires a clean checkout at the exact requested HEAD.');
      const localReceipt = relative(root, receiptPath);
      if (!localReceipt.startsWith('..') && !isAbsolute(localReceipt)) {
        try { git('cat-file', '-e', `${revision}:${localReceipt}`); throw Error('The receipt must be detached from the candidate it certifies.'); }
        catch (error) { if (!error.status) throw error; }
      }
      sourceIdentity = {revision, tree: git('rev-parse', 'HEAD^{tree}'), inventoryBlob: git('rev-parse', `${revision}:${contract.inventory.source}`), committedAt: new Date(git('show', '-s', '--format=%cI', revision)).toISOString()};
      if (object(receipt)) {
        verifyLocalReference(receipt.source?.reference, revision, false);
        verifyLocalReference(receipt.handoff?.testGuide, revision, true);
        for (const item of Array.isArray(receipt.evidence) ? receipt.evidence : []) {
          verifyLocalReference(item.reference, revision, false, item.artifactSha256);
          for (const reference of Array.isArray(item.sourceReferences) ? item.sourceReferences : []) verifyLocalReference(reference, revision, true);
        }
      }
    }
    const result = evaluateStabilizationBatches({revision, receipt, inventoryIds, sourceIdentity, contract});
    if (json) process.stdout.write(JSON.stringify(result, null, 2) + '\n');
    else {
      process.stdout.write(`${result.status.toUpperCase()} — ${result.counts.acceptedBatches}/11 batches, ${result.counts.completeMoves}/539 moves, ${result.counts.passedStages}/${stageIds.length} stages\n`);
      for (const batch of result.batches) process.stdout.write(`${batch.id} ${batch.title}: ${batch.status}\n`);
      for (const issue of result.issues.slice(0, 20)) process.stdout.write(`- ${issue.message}\n`);
      if (result.issues.length > 20) process.stdout.write(`- ${result.issues.length - 20} further issues; use --json for the complete ledger.\n`);
      process.stdout.write(result.limitation + '\n');
    }
    return result.exitCode;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (json) process.stdout.write(JSON.stringify({schema: 1, scope, revision, accepted: false, status: 'invalid', exitCode: 2, error: message}) + '\n');
    else process.stderr.write(`Stabilization acceptance error: ${message}\n`);
    return 2;
  }
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) process.exitCode = runCli();
