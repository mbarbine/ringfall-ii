// tests/stabilization-batches.test.js — Synthetic accounting cases, never gameplay acceptance receipts.
import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync, spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {evaluateStabilizationBatches, parseInventoryIds, readStabilizationContract, validReference} from '../tools/check-stabilization-batches.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const contract = readStabilizationContract();
const revision = 'a'.repeat(40);
const sourceIdentity = {revision, tree: 'b'.repeat(40), inventoryBlob: 'c'.repeat(40), committedAt: '2026-12-22T10:00:00.000Z'};
const now = '2026-12-22T11:00:00.000Z';

// Construct hypothetical records in memory to test the evaluator. No game is executed here.
function fixture() {
  const allLayers = [...new Set([...contract.batches.flatMap(batch => batch.checks.flatMap(check => check.layers)), ...contract.moveCriteria.flatMap(check => check.layers), ...contract.stages.map(stage => stage.layer)])];
  const checks = [...new Set([...contract.batches.flatMap(batch => batch.checks.map(check => check.id)), ...contract.moveCriteria.map(check => `move.${check.id}`)])];
  const metrics = Object.fromEntries(contract.batches.flatMap(batch => batch.checks.flatMap(check => check.metrics ?? [])).map(metric => [metric.name, metric.value]));
  metrics.activeSeconds = 1800;
  metrics.wallSeconds = 1800;
  return {
    schema: 1, scope: contract.scope, revision, createdAt: '2026-12-22T10:45:00.000Z',
    source: {...sourceIdentity, clean: true, completeCheckout: true, originalAssets: true, reference: 'test-results/synthetic-source.json'},
    handoff: {userTesting: 'pending', physicalDeviceTesting: 'pending', releaseApproval: 'pending', testGuide: 'docs/TESTING.md'},
    evidence: allLayers.map(layer => ({
      id: `fixture-${layer}`, revision, outcome: 'pass', layer, observedAt: '2026-12-22T10:30:00.000Z',
      reference: 'test-results/synthetic-evidence.json', artifactSha256: createHash('sha256').update('{}').digest('hex'), sourceReferences: ['package.json'], caseIds: [`synthetic-${layer}`],
      summary: 'Synthetic unit-test object: no game, device or production system was exercised.',
      scope: {batches: contract.batches.map(batch => batch.id), moves: [...contract.inventory.ids], checks: [...checks], stages: contract.stages.map(stage => stage.id)},
      metrics: {...metrics}
    })),
    batches: contract.batches.map(batch => ({id: batch.id, checks: Object.fromEntries(batch.checks.map(check => [check.id, check.layers.map(layer => `fixture-${layer}`)]))})),
    stages: contract.stages.map(stage => ({id: stage.id, revision, command: stage.command.startsWith('npm ') ? stage.command : `node tools/synthetic-${stage.id}.mjs`, executed: true, outcome: 'pass', durationMs: 10, evidence: [`fixture-${stage.layer}`]})),
    moves: contract.inventory.ids.map(id => ({id, kind: 'action', route: `synthetic command route for ${id}`, criteria: Object.fromEntries(contract.moveCriteria.map(check => [check.id, check.layers.map(layer => `fixture-${layer}`)]))})),
    blockers: []
  };
}

function evaluate(receipt = fixture(), overrides = {}) {
  return evaluateStabilizationBatches({revision, receipt, sourceIdentity, inventoryIds: [...contract.inventory.ids], contract, now, ...overrides});
}

function rejects(mutator, code, invalid = false) {
  const receipt = fixture();
  mutator(receipt);
  const result = evaluate(receipt);
  assert.equal(result.accepted, false);
  assert.equal(result.status, 'hold');
  assert.equal(result.exitCode, invalid ? 2 : 1);
  assert.ok(result.issues.some(issue => issue.code === code), JSON.stringify(result.issues.slice(0, 4)));
  return result;
}

test('complete hypothetical accounting reaches only the pre-user-testing state', () => {
  const result = evaluate();
  assert.equal(result.accepted, true);
  assert.equal(result.exitCode, 0);
  assert.equal(result.status, 'accepted, pending user testing');
  assert.deepEqual(result.counts, {acceptedBatches: 11, requiredBatches: 11, completeMoves: 539, requiredMoves: 539, passedStages: 16, requiredStages: 16});
  assert.equal(result.evidenceAccountingOnly, true);
  assert.equal(result.userTesting, 'pending');
  assert.equal(result.physicalDeviceTesting, 'pending');
  assert.equal(result.releaseApproval, 'pending');
});

test('no receipt holds every batch without manufacturing evidence', () => {
  const result = evaluate(null);
  assert.equal(result.exitCode, 1);
  assert.equal(result.counts.acceptedBatches, 0);
  assert.ok(result.batches.every(batch => batch.status === 'not accepted'));
});

test('F08 AV cannot disappear, be duplicated, or be replaced by a different batch', () => {
  const missing = rejects(receipt => { receipt.batches = receipt.batches.filter(batch => batch.id !== 'F08'); }, 'batch-missing');
  assert.equal(missing.batches.find(batch => batch.id === 'F08').status, 'not accepted');
  assert.equal(missing.batches.find(batch => batch.id === 'F10').status, 'not accepted');
  assert.ok(missing.issues.some(issue => issue.code === 'handoff-dependencies'));
  rejects(receipt => receipt.batches.push(structuredClone(receipt.batches[8])), 'batch-identity', true);
  rejects(receipt => { receipt.batches[8].id = 'F11'; }, 'batch-identity', true);
  rejects(receipt => { receipt.batches[8].status = 'accepted, pending user testing'; receipt.batches[8].checks = {}; }, 'references-missing');
});

test('U18 engineering evidence is explicit in F09 and missing PWA accounting holds F10', () => {
  const required = ['pwa-automated-contracts', 'pwa-browser-lifecycle'];
  const integration = contract.batches.find(batch => batch.id === 'F09');
  assert.deepEqual(integration.checks.filter(check => check.id.startsWith('pwa-')).map(check => check.id), required);
  for (const id of required) {
    const result = rejects(receipt => { delete receipt.batches.find(batch => batch.id === 'F09').checks[id]; }, 'references-missing');
    assert.equal(result.batches.find(batch => batch.id === 'F09').status, 'not accepted');
    assert.equal(result.batches.find(batch => batch.id === 'F10').status, 'not accepted');
    assert.ok(result.issues.some(issue => issue.code === 'handoff-dependencies'));
    assert.equal(result.userTesting, 'pending');
    assert.equal(result.physicalDeviceTesting, 'pending');
    assert.equal(result.releaseApproval, 'pending');
  }
});

test('PWA build/component and browser evidence retain their distinct required layers and scope', () => {
  for (const refs of [['fixture-source'], ['fixture-component']]) {
    rejects(receipt => { receipt.batches.find(batch => batch.id === 'F09').checks['pwa-automated-contracts'] = refs; }, 'layer-missing');
  }
  rejects(receipt => { receipt.batches.find(batch => batch.id === 'F09').checks['pwa-browser-lifecycle'] = ['fixture-component']; }, 'layer-missing');
  rejects(receipt => {
    const browser = receipt.evidence.find(item => item.layer === 'browser');
    browser.scope.checks = browser.scope.checks.filter(id => id !== 'pwa-browser-lifecycle');
  }, 'reference-scope', true);
});

test('PWA failures, skips and missing measurements cannot be hidden by aggregate stage passes', () => {
  for (const metric of ['pwaContractFailures', 'pwaContractSkipped', 'pwaBrowserFailures', 'pwaBrowserSkipped']) {
    rejects(receipt => { for (const item of receipt.evidence) item.metrics[metric] = 1; }, 'metric');
    rejects(receipt => { for (const item of receipt.evidence) delete item.metrics[metric]; }, 'metric');
  }
});

test('receipt, individual evidence, stages and verified source must pin the candidate', () => {
  rejects(receipt => { receipt.revision = 'd'.repeat(40); }, 'receipt-revision', true);
  rejects(receipt => { receipt.evidence[0].revision = 'd'.repeat(40); }, 'evidence-revision', true);
  rejects(receipt => { receipt.stages[0].revision = 'd'.repeat(40); }, 'stage-source', true);
  rejects(receipt => { receipt.source.tree = 'd'.repeat(40); }, 'source-receipt', true);
  rejects(receipt => { receipt.source.inventoryBlob = 'd'.repeat(40); }, 'source-receipt', true);
  assert.equal(evaluate(fixture(), {sourceIdentity: undefined}).exitCode, 2);
  assert.equal(evaluate(fixture(), {revision: 'main'}).exitCode, 2);
});

test('stale, future and invalid calendar timestamps are rejected', () => {
  for (const observedAt of ['2026-12-22T09:59:59Z', '2026-12-22T12:00:00Z', '2026-02-30T10:30:00Z', 'yesterday']) {
    rejects(receipt => { receipt.evidence[0].observedAt = observedAt; }, 'evidence-time', true);
  }
  rejects(receipt => { receipt.createdAt = '2026-12-22T12:00:00Z'; }, 'receipt-time', true);
});

test('a pass cannot hide a failing, blocked, skipped or unexecuted record', () => {
  for (const outcome of ['fail', 'blocked', 'not-run', 'skipped']) {
    rejects(receipt => receipt.evidence.push({...structuredClone(receipt.evidence[0]), id: `extra-${outcome}`, outcome}), 'evidence-failed');
  }
  rejects(receipt => { receipt.stages[0].executed = false; }, 'stage-not-passed');
  rejects(receipt => { receipt.stages[0].outcome = 'skipped'; }, 'stage-not-passed');
});

test('complete and unambiguous stage inventory is mandatory', () => {
  rejects(receipt => { receipt.stages = receipt.stages.filter(stage => stage.id !== 'rooms'); }, 'stage-missing');
  rejects(receipt => receipt.stages.push(structuredClone(receipt.stages[0])), 'stage-identity', true);
  rejects(receipt => { receipt.stages[0].command = 'npm run test:controls'; }, 'stage-source', true);
  rejects(receipt => { receipt.stages[0].durationMs = 0; }, 'stage-not-passed');
});

test('Fight Lab receipt stages must execute the existing offline variety guardrails in gating mode', () => {
  assert.equal(contract.stages.find(stage => stage.id === 'fight-lab').command, 'npm run test:fight-lab -- --policy variety --gate');
  assert.equal(contract.stages.find(stage => stage.id === 'fight-lab-reciprocal').command, 'npm run test:fight-lab:reciprocal -- --gate');
  for (const [id, command] of [
    ['fight-lab', 'npm run test:fight-lab'],
    ['fight-lab', 'npm run test:fight-lab -- --policy variety'],
    ['fight-lab', 'npm run test:fight-lab -- --policy cadence --gate'],
    ['fight-lab-reciprocal', 'npm run test:fight-lab:reciprocal'],
    ['fight-lab-reciprocal', 'npm run test:fight-lab:reciprocal -- --policy variety']
  ]) rejects(receipt => { receipt.stages.find(stage => stage.id === id).command = command; }, 'stage-source', true);
});

test('exact inventory rejects missing, additional and duplicate existing IDs', () => {
  const variants = [contract.inventory.ids.slice(1), [...contract.inventory.ids, 'invented_move'], [...contract.inventory.ids.slice(1), contract.inventory.ids[1]]];
  for (const inventoryIds of variants) {
    const result = evaluate(fixture(), {inventoryIds});
    assert.equal(result.exitCode, 2);
    assert.ok(result.issues.some(issue => issue.code === 'inventory'));
  }
  rejects(receipt => receipt.moves.pop(), 'move-missing');
  rejects(receipt => receipt.moves.push(structuredClone(receipt.moves[0])), 'move-identity', true);
  rejects(receipt => { receipt.moves[0].id = 'invented_move'; }, 'move-identity', true);
});

test('every move requires route, start, defense, reaction and recovery evidence at the proper layer', () => {
  for (const criterion of ['route', 'start', 'defense', 'reaction', 'recovery']) {
    rejects(receipt => { delete receipt.moves[0].criteria[criterion]; }, 'references-missing');
  }
  rejects(receipt => { receipt.moves[0].criteria.start = ['fixture-authority']; }, 'layer-missing');
  rejects(receipt => { receipt.moves[0].criteria.reaction = ['fixture-authority']; }, 'layer-missing');
  rejects(receipt => { receipt.moves[0].criteria.recovery = ['fixture-rendered']; }, 'layer-missing');
  rejects(receipt => { receipt.moves[0].kind = 'alias'; }, 'move-route', true);
});

test('an artifact cannot be borrowed from a different move, check or stage', () => {
  rejects(receipt => { receipt.evidence.find(item => item.layer === 'rendered').scope.moves.shift(); }, 'reference-scope', true);
  rejects(receipt => { receipt.evidence.find(item => item.layer === 'browser').scope.checks = ['context-controls']; }, 'reference-scope', true);
  rejects(receipt => { receipt.evidence.find(item => item.layer === 'integration').scope.stages = []; }, 'reference-scope', true);
});

test('unknown, duplicate and malformed evidence never promotes acceptance', () => {
  rejects(receipt => receipt.evidence.push(structuredClone(receipt.evidence[0])), 'evidence-duplicate', true);
  rejects(receipt => { receipt.moves[0].criteria.route = ['does-not-exist']; }, 'reference-unknown', true);
  rejects(receipt => { receipt.evidence[0].scope.batches = 8; }, 'evidence-scope', true);
  rejects(receipt => { receipt.evidence[0].sourceReferences = []; }, 'evidence-details', true);
  rejects(receipt => { receipt.evidence[0].caseIds = []; }, 'evidence-details', true);
  rejects(receipt => { delete receipt.evidence[0].artifactSha256; }, 'evidence-details', true);
});

test('performance, soak and quality-preservation measurements cannot be omitted or contradicted', () => {
  for (const [name, value] of [['eligiblePressToStartP95Ms', 101], ['activeSeconds', 599], ['runtimeErrors', 1], ['resolutionPreserved', false], ['distinctRenderedAttempts', 9]]) {
    rejects(receipt => { for (const item of receipt.evidence) item.metrics[name] = value; }, 'metric');
  }
  rejects(receipt => { for (const item of receipt.evidence) delete item.metrics.activeSeconds; }, 'metric');
  rejects(receipt => { receipt.evidence.find(item => item.layer === 'browser').metrics.unexplainedStalls = 1; }, 'metric');
  rejects(receipt => { for (const item of receipt.evidence) item.metrics.eligiblePressToStartP95Ms = '90'; }, 'metric');
});

test('unresolved blockers and unsupported resolution claims hold the handoff', () => {
  rejects(receipt => receipt.blockers.push({id: 'freeze', batch: 'F01', status: 'open', summary: 'Unexplained freeze remains.'}), 'blocker-open');
  rejects(receipt => receipt.blockers.push({id: 'freeze', batch: 'F01', status: 'resolved', summary: 'Claimed repaired.', evidence: []}), 'references-missing');
  rejects(receipt => { delete receipt.blockers; }, 'blocker-ledger');
});

test('human, physical and production acceptance cannot be smuggled into this milestone', () => {
  for (const key of ['userTesting', 'physicalDeviceTesting', 'releaseApproval']) rejects(receipt => { receipt.handoff[key] = 'approved'; }, 'handoff', true);
  rejects(receipt => { receipt.synthetic = true; }, 'receipt-schema', true);
});

test('the contract itself cannot omit a batch, stage or move criterion', () => {
  for (const field of ['batches', 'stages', 'moveCriteria']) {
    const broken = structuredClone(contract);
    broken[field].pop();
    assert.throws(() => evaluate(fixture(), {contract: broken}), /Contract must/);
  }
});

test('CSV inventory handles quotes and embedded line breaks without losing identity', () => {
  assert.deepEqual(parseInventoryIds('"ID","Move"\r\n"a","First, move"\r\n"b","A ""quote""\nand newline"\r\n'), ['a', 'b']);
  assert.throws(() => parseInventoryIds('ID,Move\na,"unclosed'), /Unterminated/);
  assert.throws(() => parseInventoryIds('ID,Move\na\n'), /Invalid/);
  assert.equal(parseInventoryIds(readFileSync(resolve(root, contract.inventory.source), 'utf8')).length, 539);
});

test('references reject unsafe paths and credentials', () => {
  for (const value of ['/tmp/report.json', '../report.json', 'docs/../report.json', 'file:///tmp/report.json', 'https://user:secret@example.test/report', 'javascript:alert(1)', '']) assert.equal(validReference(value), false, value);
  for (const value of ['docs/TESTING.md', 'test-results/run/report.json', 'src/main.js#L12', 'https://example.test/evidence.json']) assert.equal(validReference(value), true, value);
});

test('CLI without a receipt returns an honest hold; invalid arguments cannot pass', () => {
  const tool = resolve(root, 'tools/check-stabilization-batches.mjs');
  const missing = spawnSync(process.execPath, [tool, '--revision', revision, '--json'], {cwd: root, encoding: 'utf8'});
  assert.equal(missing.status, 1, missing.stderr);
  assert.equal(JSON.parse(missing.stdout).counts.acceptedBatches, 0);
  const invalid = spawnSync(process.execPath, [tool, '--revision', 'main', '--json'], {cwd: root, encoding: 'utf8'});
  assert.equal(invalid.status, 2);
  assert.equal(JSON.parse(invalid.stdout).accepted, false);
});

test('CLI refuses a synthetic real-receipt invocation on a different checkout revision', () => {
  const temporary = mkdtempSync(resolve(tmpdir(), 'frwf-acceptance-test-'));
  try {
    const path = resolve(temporary, 'synthetic-unit-test-only.json');
    writeFileSync(path, JSON.stringify({...fixture(), synthetic: true}));
    const run = spawnSync(process.execPath, [resolve(root, 'tools/check-stabilization-batches.mjs'), '--revision', revision, '--receipt', path, '--json'], {cwd: root, encoding: 'utf8'});
    assert.equal(run.status, 2);
    assert.equal(JSON.parse(run.stdout).accepted, false);
  } finally { rmSync(temporary, {recursive: true, force: true}); }
});

test('CLI checks a real Git boundary, detached receipts and existing local artifacts', () => {
  const temporary = mkdtempSync(resolve(tmpdir(), 'frwf-acceptance-git-test-'));
  const git = (...args) => execFileSync('git', ['-C', temporary, ...args], {encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe']}).trim();
  try {
    for (const path of ['tools', 'docs/evidence', 'test-results']) mkdirSync(resolve(temporary, path), {recursive: true});
    copyFileSync(resolve(root, 'tools/check-stabilization-batches.mjs'), resolve(temporary, 'tools/check-stabilization-batches.mjs'));
    copyFileSync(resolve(root, 'docs/evidence/stabilization-batch-contract.json'), resolve(temporary, 'docs/evidence/stabilization-batch-contract.json'));
    copyFileSync(resolve(root, contract.inventory.source), resolve(temporary, contract.inventory.source));
    writeFileSync(resolve(temporary, 'package.json'), '{"private":true}\n');
    writeFileSync(resolve(temporary, 'docs/TESTING.md'), 'Synthetic CLI boundary fixture.\n');
    writeFileSync(resolve(temporary, '.gitignore'), 'test-results/\n');
    git('init');
    git('config', 'user.name', 'Synthetic Acceptance Test');
    git('config', 'user.email', 'test@example.invalid');
    git('add', '.');
    git('-c', 'commit.gpgSign=false', 'commit', '-m', 'Synthetic CLI fixture only');
    const candidate = git('rev-parse', 'HEAD');
    const receiptPath = resolve(temporary, 'test-results/receipt.json');
    const receipt = {...fixture(), synthetic: true};
    writeFileSync(receiptPath, JSON.stringify(receipt));
    writeFileSync(resolve(temporary, receipt.source.reference), '{}');
    writeFileSync(resolve(temporary, receipt.evidence[0].reference), '{}');
    const run = (head = candidate, path = receiptPath) => {
      const result = spawnSync(process.execPath, [resolve(temporary, 'tools/check-stabilization-batches.mjs'), '--revision', head, '--receipt', path, '--json'], {cwd: temporary, encoding: 'utf8'});
      assert.equal(result.status, 2, result.stderr);
      return JSON.parse(result.stdout);
    };
    assert.ok(run().issues.some(issue => issue.code === 'receipt-schema'), 'A clean checkout reaches the explicit synthetic rejection.');
    const nested=resolve(temporary,'test-results/nested');
    for(const path of ['tools','docs/evidence'])mkdirSync(resolve(nested,path),{recursive:true});
    for(const path of ['tools/check-stabilization-batches.mjs','docs/evidence/stabilization-batch-contract.json',contract.inventory.source])
      copyFileSync(resolve(temporary,path),resolve(nested,path));
    const inherited=spawnSync(process.execPath,[resolve(nested,'tools/check-stabilization-batches.mjs'),'--revision',candidate,'--receipt',receiptPath,'--json'],{cwd:nested,encoding:'utf8'});
    assert.equal(inherited.status,2);
    assert.match(JSON.parse(inherited.stdout).error,/own Git checkout/,'A surrounding workspace must not supply the candidate HEAD.');
    writeFileSync(resolve(temporary, 'package.json'), '{"private":true,"changed":true}\n');
    assert.match(run().error, /clean checkout/);
    git('restore', 'package.json');
    writeFileSync(resolve(temporary, receipt.evidence[0].reference), '{"changed":true}');
    assert.match(run().error, /SHA-256/);
    rmSync(resolve(temporary, receipt.evidence[0].reference));
    assert.match(run().error, /ENOENT/);
    writeFileSync(resolve(temporary, receipt.evidence[0].reference), '{}');
    const trackedReceipt = resolve(temporary, 'tracked-receipt.json');
    writeFileSync(trackedReceipt, JSON.stringify(receipt));
    git('add', 'tracked-receipt.json');
    git('-c', 'commit.gpgSign=false', 'commit', '-m', 'Synthetic invalid tracked receipt');
    assert.match(run(git('rev-parse', 'HEAD'), trackedReceipt).error, /detached/);
  } finally { rmSync(temporary, {recursive: true, force: true}); }
});
