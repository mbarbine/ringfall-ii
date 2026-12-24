// tests/preview-retention-plan.test.js
// Lifecycle evidence can nominate manual review, never authorize a remote change.
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {planPreviewRetention, parsePlanArgs} from '../tools/preview-retention-plan.mjs';
import {hasValidSeal, previewTarget} from '../tools/preview-retention-common.mjs';
import {collectedAt, commit, deployment, deploymentId, fixtureInventory, githubAt, githubEvidence, id, namespace,
  namespaceId, plannedAt, preview, previewId, reseal, token} from './preview-retention-fixtures.mjs';

async function fixture() {
  const {inventory} = await fixtureInventory();
  return {inventory, evidence: githubEvidence(inventory), now: plannedAt};
}
function held(result, reason) {
  assert.equal(result.summary.manualReviewCandidates, 0);
  assert.ok(result.records.every(row => row.disposition === 'retain' && row.classification === 'held'));
  if (reason) assert.ok(result.records[0].holdReasons.includes(reason), JSON.stringify(result.records[0].holdReasons));
  assert.equal(result.summary.appliedChanges, 0); assert.equal(result.summary.guaranteedNamespaceSavings, null);
}

test('an exact old merged match is only a manual-review candidate and remains retained', async () => {
  const input = await fixture();
  const previousFetch = globalThis.fetch;
  globalThis.fetch = () => {throw Error('Offline planner attempted network');};
  let result;
  try { result = planPreviewRetention(input); } finally { globalThis.fetch = previousFetch; }
  assert.equal(result.status, 'review-only'); assert.equal(result.exitCode, 0); assert.ok(hasValidSeal(result));
  assert.equal(result.summary.manualReviewCandidates, 1); assert.equal(result.summary.retained, 1);
  assert.deepEqual(result.records[0].holdReasons, []); assert.equal(result.records[0].classification, 'manual-review-candidate');
  assert.equal(result.records[0].disposition, 'retain'); assert.equal(result.records[0].deletionAuthorized, false);
  assert.equal(result.records[0].activityAssessment, 'unobserved'); assert.equal(result.records[0].storedDataAssessment, 'unobserved');
  assert.equal(result.records[0].dependencyExclusivity, 'unverified');
  assert.deepEqual(result.records[0].observedOwnedNamespaceIds, [namespaceId]);
  assert.equal(result.records[0].latestDeploymentId, deploymentId); assert.equal(result.records[0].currentBranchExists, true);
  assert.ok(result.records[0].reviewRequired.includes('resource-specific-owner-approval'));
});

test('missing, legacy or incomplete GitHub evidence never upgrades a historical lookup into a candidate', async () => {
  for (const mutate of [input => {delete input.evidence;}, input => {input.evidence = {schema: 'frwf2-merged-pr-preview-lookup-v1'};},
    input => {input.evidence.openPullRequests.complete = false;}, input => {delete input.evidence.retention;},
    input => {delete input.evidence.openPullRequests.totalCount;}]) {
    const input = await fixture(); mutate(input);
    const result = planPreviewRetention(input); held(result); assert.equal(result.status, 'blocked');
  }
});

test('a changed receipt, changed inventory digest or fabricated complete flag remains blocked', async () => {
  for (const change of ['edited-without-seal', 'new-inventory', 'fabricated-complete']) {
    const input = await fixture();
    if (change === 'edited-without-seal') input.inventory.before.previews.records[0].name = 'other-name';
    else if (change === 'new-inventory') {
      for (const stage of ['before', 'after']) input.inventory[stage].previews.records[0].updatedAt = '2026-12-05T12:00:00.000Z';
      input.inventory = reseal(input.inventory);
    } else {
      input.inventory.before.previews.pages[0].totalCount = 2;
      input.inventory.before.previews.state = 'complete'; input.inventory.coverage = {complete: true, stability: 'unchanged'};
      input.inventory = reseal(input.inventory); input.evidence.inventorySha256 = input.inventory.integrity.sha256;
    }
    const result = planPreviewRetention(input); held(result);
    assert.ok(result.globalHoldReasons.includes(change === 'edited-without-seal' ? 'inventory-integrity-invalid'
      : change === 'new-inventory' ? 'github-evidence-inventory-mismatch' : 'inventory-pagination-incomplete'));
  }
});

test('open or explicitly unmerged PRs remain held under the merged-only review policy', async () => {
  const open = await fixture();
  Object.assign(open.evidence.pullRequests[0], {state: 'open', merged: false, closedAt: null, mergedAt: null});
  held(planPreviewRetention(open), 'pull-request-open');
  const unmerged = await fixture();
  Object.assign(unmerged.evidence.pullRequests[0], {merged: false, mergedAt: null});
  held(planPreviewRetention(unmerged), 'merged-pull-request-required');
});

test('another open PR on the same branch blocks an older merged preview, even with a different commit', async () => {
  const input = await fixture();
  input.evidence.openPullRequests.records.push({number: 200, state: 'open', headRepository: previewTarget.repository,
    headRef: 'upgrade/old-match', headSha: 'b'.repeat(40)});
  input.evidence.openPullRequests.totalCount = 1;
  held(planPreviewRetention(input), 'open-pull-request-on-branch');
});

test('branch reuse is held when the current tip changes or later closed-PR evidence exists', async () => {
  const changed = await fixture(); changed.evidence.branches[0].headSha = 'b'.repeat(40);
  held(planPreviewRetention(changed), 'branch-tip-changed');
  const reused = await fixture();
  reused.evidence.pullRequests.push({...reused.evidence.pullRequests[0], number: 41, headSha: 'c'.repeat(40),
    closedAt: '2026-12-04T12:00:00.000Z', mergedAt: '2026-12-04T12:00:00.000Z'});
  held(planPreviewRetention(reused), 'branch-reuse-evidence');
});

test('an explicitly absent branch is distinct from missing branch evidence', async () => {
  const absent = await fixture(); Object.assign(absent.evidence.branches[0], {exists: false, headSha: null});
  const result = planPreviewRetention(absent);
  assert.equal(result.summary.manualReviewCandidates, 1); assert.equal(result.records[0].currentBranchExists, false);
  const missing = await fixture(); missing.evidence.branches = [];
  held(planPreviewRetention(missing), 'current-branch-unverified');
});

test('duplicate PRs, duplicate branch observations and contradictory open coverage are ambiguous', async () => {
  for (const mutate of [input => input.evidence.pullRequests.push({...input.evidence.pullRequests[0]}),
    input => input.evidence.branches.push({...input.evidence.branches[0]}),
    input => {input.evidence.openPullRequests.records = [{number: 200, state: 'closed', headRepository: previewTarget.repository,
      headRef: 'upgrade/old-match', headSha: commit}]; input.evidence.openPullRequests.totalCount = 1;}]) {
    const input = await fixture(); mutate(input); held(planPreviewRetention(input));
  }
});

test('deployment/PR/repository/name mismatches remain retained rather than guessed from slugs', async () => {
  for (const mutate of [input => {input.evidence.pullRequests[0].headSha = 'b'.repeat(40);},
    input => {input.evidence.pullRequests[0].headRepository = 'another/repository';},
    input => {input.evidence.pullRequests[0].headRef = 'upgrade/other-match';},
    input => {input.evidence.pullRequests[0].baseRef = 'experimental';}]) {
    const input = await fixture(); mutate(input); held(planPreviewRetention(input), 'pull-request-identity-conflict');
  }
  const {inventory} = await fixtureInventory({deploymentFor: () => deployment({annotations: {'workers/message': 'PR #40 upgrade/old-match'}})});
  held(planPreviewRetention({inventory, evidence: githubEvidence(inventory), now: plannedAt}), 'deployment-provenance-unknown-or-conflicting');
});

test('protected and active refs, previews and namespaces always remain held', async () => {
  for (const [key, value] of [['protectedRefs', 'upgrade/old-match'], ['activeRefs', 'upgrade/old-match'],
    ['protectedPreviewIds', previewId], ['activePreviewIds', previewId], ['protectedNamespaceIds', namespaceId], ['activeNamespaceIds', namespaceId]]) {
    const input = await fixture(); input.evidence.retention[key].push(value);
    held(planPreviewRetention(input));
  }
  const protectedBranch = await fixture(); protectedBranch.evidence.branches[0].protected = true;
  held(planPreviewRetention(protectedBranch), 'protected-current-branch');
  const main = await fixtureInventory({previews: [preview({name: 'main', slug: 'main'})]});
  const evidence = githubEvidence(main.inventory); evidence.retention.protectedRefs = [];
  evidence.pullRequests[0].headRef = 'main'; evidence.branches[0].headRef = 'main';
  held(planPreviewRetention({inventory: main.inventory, evidence, now: plannedAt}), 'protected-preview-or-ref');
});

test('new deployments and updates reset review age even when the PR was merged weeks ago', async () => {
  const recent = '2026-12-24T11:30:00.000Z';
  const {inventory} = await fixtureInventory({previews: [preview({updated_on: recent, deployed_on: recent})],
    deploymentFor: () => deployment({created_on: recent})});
  const result = planPreviewRetention({inventory, evidence: githubEvidence(inventory), now: plannedAt});
  held(result, 'retention-age-not-met'); assert.equal(result.records[0].lastRelevantAt, recent);
});

test('stale evidence, evidence preceding the inventory and unknown timing remain held', async () => {
  for (const mutate of [input => {input.now = '2026-12-26T12:30:00.000Z';},
    input => {input.evidence.observedAt = '2026-12-24T11:00:00.000Z';},
    input => {input.evidence.branches[0].observedAt = '2026-12-24T11:00:00.000Z';},
    input => {delete input.evidence.pullRequests[0].observedAt;},
    input => {input.evidence.retention.observedAt = '2026-12-25T12:30:00.000Z';}]) {
    const input = await fixture(); mutate(input); held(planPreviewRetention(input));
  }
});

test('missing or failed latest deployments and duplicate deployment evidence are held', async () => {
  for (const mutate of [input => {input.inventory.deployments = [];},
    input => {input.inventory.deployments[0].state = 'unobserved';},
    input => {input.inventory.deployments.push({...input.inventory.deployments[0]});},
    input => {input.inventory.deployments.push(null);}]) {
    const input = await fixture(); mutate(input);
    input.inventory = reseal(input.inventory); input.evidence.inventorySha256 = input.inventory.integrity.sha256;
    held(planPreviewRetention(input));
  }
});

test('namespace references cannot substitute for ownership, and known shared references are held', async () => {
  for (const binding of [
    {type: 'durable_object_namespace', name: 'LAB', class_name: 'FightLab', namespace_id: id(9000)},
    {type: 'durable_object_namespace', name: 'LAB', class_name: 'FightLab', namespace_id: namespaceId, script_name: 'another-worker'},
  ]) {
    const {inventory} = await fixtureInventory({deploymentFor: () => deployment({bindings: [binding]})});
    held(planPreviewRetention({inventory, evidence: githubEvidence(inventory), now: plannedAt}));
  }
  const {inventory} = await fixtureInventory({previews: [preview(), preview({id: id(2), name: 'another-preview', slug: 'another-preview'})],
    namespaces: [namespace(), namespace({id: id(1002), preview: {id: id(2)}})],
    deploymentFor: p => deployment({id: p === previewId ? deploymentId : id(2002)})});
  const result = planPreviewRetention({inventory, evidence: githubEvidence(inventory), now: plannedAt});
  assert.ok(result.records.find(row => row.previewId === previewId).holdReasons.includes('namespace-referenced-by-another-preview'));
  assert.equal(result.summary.manualReviewCandidates, 0);
});

test('legacy, empty and malformed inputs fail closed without trusting complete flags', () => {
  for (const inventory of [undefined, null, {}, {schema: 'frwf2-preview-inventory-v1'},
    {coverage: {complete: true, stability: 'unchanged'}, deployments: [null]}]) {
    const result = planPreviewRetention({inventory, now: plannedAt});
    assert.equal(result.status, 'blocked'); assert.equal(result.summary.manualReviewCandidates, 0);
    assert.equal(result.summary.appliedChanges, 0); assert.ok(hasValidSeal(result));
  }
});

test('planner arguments have no apply mode and local CLI consumes only bounded explicit files', async t => {
  for (const args of [['--apply', 'yes'], ['--delete', previewId], ['--api', 'https://other.invalid'], ['--minimum-age-days', '-1'],
    ['--inventory', 'x', '--output', 'x', '--minimum-age-days', '366']]) assert.throws(() => parsePlanArgs(args));
  assert.throws(() => planPreviewRetention({now: plannedAt, minimumAgeDays: -1}), /invalid-options/);
  assert.equal(parsePlanArgs(['--inventory', 'a', '--output', 'b']).minimumAgeDays, 7);
  const directory = await mkdtemp(join(tmpdir(), 'preview-plan-'));
  t.after(() => rm(directory, {recursive: true, force: true}));
  const {inventory} = await fixture();
  const inventoryPath = join(directory, 'inventory.json'), output = join(directory, 'plan.json');
  await writeFile(inventoryPath, JSON.stringify(inventory));
  const command = fileURLToPath(new URL('../tools/preview-retention-plan.mjs', import.meta.url));
  const run = spawnSync(process.execPath, [command, '--inventory', inventoryPath, '--output', output],
    {encoding: 'utf8', timeout: 5000, env: {PATH: process.env.PATH, CLOUDFLARE_API_TOKEN: token}});
  assert.equal(run.status, 1, run.stderr);
  const result = JSON.parse(await readFile(output, 'utf8'));
  held(result); assert.ok(result.globalHoldReasons.includes('github-evidence-missing-or-unrecognized'));
  assert.equal((run.stdout + run.stderr + JSON.stringify(result)).includes(token), false);
  const again = spawnSync(process.execPath, [command, '--inventory', inventoryPath, '--output', output],
    {encoding: 'utf8', timeout: 5000, env: {PATH: process.env.PATH}});
  assert.equal(again.status, 1); assert.match(again.stderr, /output-exists/);
});
