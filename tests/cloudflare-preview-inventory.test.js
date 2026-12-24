// tests/cloudflare-preview-inventory.test.js
// Exercise bounded metadata reads with synthetic responses, never account access.
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, readFile, rm, stat, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {observePreviews, parseInventoryArgs} from '../tools/cloudflare-preview-inventory.mjs';
import {hasValidSeal, previewLimits, previewTarget, readBoundedJson, writeReceipt} from '../tools/preview-retention-common.mjs';
import {planPreviewRetention} from '../tools/preview-retention-plan.mjs';
import {account, collectedAt, deployment, env, fixtureInventory, githubEvidence, id, namespace, namespaceId,
  plannedAt, preview, previewId, token, transport} from './preview-retention-fixtures.mjs';

const plan = inventory => planPreviewRetention({inventory, evidence: githubEvidence(inventory), now: plannedAt});

test('fixed GET-only inventory retains a redacted allowlist and compares complete passes', async () => {
  const {inventory, calls} = await fixtureInventory();
  assert.equal(inventory.status, 'complete'); assert.equal(inventory.exitCode, 0);
  assert.deepEqual(inventory.coverage, {complete: true, stability: 'unchanged'});
  assert.equal(calls.length, 5); assert.ok(hasValidSeal(inventory));
  assert.deepEqual(calls.map(call => call.kind), ['previews', 'namespaces', 'deployment', 'previews', 'namespaces']);
  assert.equal(inventory.after.namespaces.records[0].previewOwner.id, previewId);
  assert.equal(inventory.deployments[0].data.durableObjectBindings[0].namespaceId, namespaceId);
  assert.equal(inventory.deletionAuthorized, false);
  const serialized = JSON.stringify(inventory);
  for (const forbidden of [account, token, 'private-tag', 'private-message', 'private-namespace-name', 'private@example',
    'private-module', 'private-jwt', 'PRIVATE_TOKEN', 'PRIVATE_ACCOUNT', 'preview.example.invalid']) assert.equal(serialized.includes(forbidden), false, forbidden);
  for (const call of calls.filter(call => call.kind === 'previews')) {
    assert.equal(call.url.searchParams.get('order_by'), 'slug'); assert.equal(call.url.searchParams.get('order'), 'asc');
  }
});

test('pagination exhausts both preview and namespace lists, including the final partial pages', async () => {
  const previews = Array.from({length: 101}, (_, index) => preview({id: id(index + 1), name: `branch-${index}`, slug: `branch-${index}`, deployed_on: null}));
  const namespaces = Array.from({length: 1001}, (_, index) => namespace({id: id(index + 10000),
    script: 'private-unrelated-worker', class: 'PrivateClass', preview: {id: id(8000)}}));
  const {inventory, calls} = await fixtureInventory({previews, namespaces});
  assert.deepEqual(inventory.coverage, {complete: true, stability: 'unchanged'});
  assert.equal(inventory.after.previews.records.length, 101); assert.equal(inventory.after.namespaces.records.length, 1001);
  assert.deepEqual(inventory.after.previews.pages.map(page => page.returnedCount), [100, 1]);
  assert.deepEqual(inventory.after.namespaces.pages.map(page => page.returnedCount), [1000, 1]);
  assert.equal(calls.length, 8); assert.equal(inventory.deployments.every(row => row.state === 'never-deployed'), true);
  assert.equal(JSON.stringify(inventory).includes('private-unrelated-worker'), false);
  assert.equal(JSON.stringify(inventory).includes('PrivateClass'), false);
});

test('deployment bindings omit external or unknown Worker classes while preserving self review evidence', async () => {
  for (const [scope, script] of [['omitted', undefined], ['self', previewTarget.worker],
    ['external', 'private-external-worker'], ['unknown', 'private/unknown-worker']]) {
    const self = scope === 'omitted' || scope === 'self';
    const binding = {type: 'durable_object_namespace', name: 'LAB', namespace_id: namespaceId,
      class_name: self ? 'FightLab' : 'PrivateForeignClass'};
    if (script !== undefined) binding.script_name = script;
    const {inventory} = await fixtureInventory({deploymentFor: () => deployment({bindings: [binding]})});
    const projected = inventory.deployments[0].data.durableObjectBindings[0];
    assert.equal(projected.scriptScope, scope);
    assert.equal(projected.className, self ? 'FightLab' : null);
    const serialized = JSON.stringify(inventory);
    assert.equal(serialized.includes('PrivateForeignClass'), false);
    if (!self) assert.equal(serialized.includes(script), false);
    const result = plan(inventory);
    assert.equal(result.records[0].classification, self ? 'manual-review-candidate' : 'held');
    assert.equal(result.records[0].disposition, 'retain');
    assert.equal(result.records[0].deletionAuthorized, false);
    assert.equal(result.summary.appliedChanges, 0);
    assert.equal(result.summary.manualReviewCandidates, self ? 1 : 0);
  }
});

for (const [label, rewrite] of [
  ['missing page metadata', envelope => {delete envelope.result_info;}],
  ['missing total count', envelope => {delete envelope.result_info.total_count;}],
  ['wrong page', envelope => {envelope.result_info.page = 2;}],
  ['wrong result count', envelope => {envelope.result_info.count = 2;}],
  ['unreported remaining page', envelope => {envelope.result_info.total_pages = 2;}],
]) test(`${label} is incomplete even when the same partial result repeats`, async () => {
  const {inventory} = await fixtureInventory({override: ({kind, envelope}) => {
    if (kind !== 'previews') return;
    rewrite(envelope); envelope.next = `https://other.invalid/${token}`; return Response.json(envelope);
  }});
  assert.equal(inventory.coverage.complete, false); assert.equal(inventory.coverage.stability, 'unknown');
  assert.equal(inventory.status, 'partial'); assert.equal(plan(inventory).summary.manualReviewCandidates, 0);
  assert.ok(plan(inventory).globalHoldReasons.includes('inventory-pagination-incomplete'));
  assert.equal(JSON.stringify(inventory).includes(token), false);
});

test('duplicate IDs, repeated pages and changed totals cannot masquerade as exhaustive inventories', async () => {
  const duplicates = await fixtureInventory({previews: [preview(), preview()]});
  assert.equal(duplicates.inventory.before.previews.problem, 'duplicate-record-id');
  const previews = Array.from({length: 101}, (_, index) => preview({id: id(index + 1), name: `branch-${index}`, slug: `branch-${index}`, deployed_on: null}));
  for (const mode of ['repeated', 'total-changed']) {
    const {inventory} = await fixtureInventory({previews, override: ({kind, page, envelope}) => {
      if (kind !== 'previews' || page !== 2) return;
      if (mode === 'repeated') envelope.result_info.page = 1;
      else {
        envelope.result.push(preview({id: id(102), name: 'new-branch', slug: 'new-branch', deployed_on: null}));
        envelope.result_info.total_count = 102; envelope.result_info.count = 2;
      }
      return Response.json(envelope);
    }});
    assert.equal(inventory.coverage.complete, false);
    assert.equal(inventory.before.previews.problem, mode === 'repeated' ? 'pagination-inconsistent-or-over-limit' : 'pagination-total-changed');
  }
});

test('failed later namespace pages remain incomplete without inventing a zero or cleanup count', async () => {
  const namespaces = Array.from({length: 1001}, (_, index) => namespace({id: id(10000 + index)}));
  const {inventory} = await fixtureInventory({namespaces, override: ({kind, page}) =>
    kind === 'namespaces' && page === 2 ? Response.json({error: token}, {status: 403}) : undefined});
  assert.equal(inventory.before.namespaces.records.length, 1000);
  assert.equal(inventory.before.namespaces.state, 'partial'); assert.equal(inventory.coverage.complete, false);
  assert.equal(inventory.deployments[0].problem, 'incomplete-before-inventory');
  assert.equal(plan(inventory).summary.guaranteedNamespaceSavings, null);
});

test('changing a preview or namespace during enumeration prevents a stable snapshot claim', async () => {
  for (const type of ['preview-time', 'preview-added', 'namespace-owner']) {
    const {inventory} = await fixtureInventory({
      previews: pass => pass === 1 ? [preview()] : type === 'preview-time' ? [preview({updated_on: '2026-12-04T12:00:00Z'})]
        : type === 'preview-added' ? [preview(), preview({id: id(2), name: 'new-branch', slug: 'new-branch', deployed_on: null})] : [preview()],
      namespaces: pass => [namespace(pass === 2 && type === 'namespace-owner' ? {preview: {id: id(2)}} : {})],
    });
    assert.deepEqual(inventory.coverage, {complete: true, stability: 'changed'});
    const result = plan(inventory);
    assert.ok(result.globalHoldReasons.includes('inventory-changed')); assert.equal(result.summary.manualReviewCandidates, 0);
    assert.ok(result.records.every(row => row.disposition === 'retain'));
    if (type === 'preview-added') assert.equal(result.summary.observedPreviews, 2, 'Retain rows seen on either pass');
  }
});

test('missing scoped credentials, a wrong account or another Worker never starts a request', async () => {
  let calls = 0;
  const fetchImpl = () => {calls++; throw Error('network forbidden');};
  for (const credentials of [{}, {CLOUDFLARE_API_KEY: token, CLOUDFLARE_EMAIL: 'private@example.invalid'},
    {...env, CLOUDFLARE_ACCOUNT_ID: id(999)}, {...env, CLOUDFLARE_API_TOKEN: token + '\n'}, {...env, CLOUDFLARE_ACCOUNT_ID: '../other'}]) {
    const inventory = await observePreviews({env: credentials, fetchImpl, now: () => collectedAt});
    assert.equal(inventory.status, 'not-run'); assert.equal(inventory.transport.requests, 0);
    assert.equal(inventory.coverage.complete, false); assert.ok(hasValidSeal(inventory));
    assert.equal(JSON.stringify(inventory).includes(token), false);
  }
  await assert.rejects(observePreviews({env, worker: 'other-worker', fetchImpl}), /invalid-target/);
  assert.equal(calls, 0);
});

for (const [label, replace, problem] of [
  ['redirect', () => new Response(null, {status: 302, headers: {Location: `https://other.invalid/${token}`}}), 'redirect-refused'],
  ['forbidden', () => Response.json({message: token + account}, {status: 403}), 'http-error'],
  ['invalid JSON', () => new Response('{private:' + token, {headers: {'content-type': 'application/json'}}), 'invalid-json'],
  ['API error', () => Response.json({success: false, errors: [{message: token}]}), 'api-error'],
  ['wrong content type', () => new Response(token, {headers: {'content-type': 'text/html'}}), 'unexpected-content-type'],
  ['network error', () => {throw Error(token + account);}, 'request-failed'],
]) test(`${label} records an opaque failure and never exports raw response data`, async () => {
  const {inventory} = await fixtureInventory({override: ({kind}) => kind === 'deployment' ? replace() : undefined});
  assert.equal(inventory.deployments[0].state, 'unobserved'); assert.equal(inventory.deployments[0].problem, problem);
  assert.equal(inventory.coverage.complete, true); assert.equal(plan(inventory).summary.manualReviewCandidates, 0);
  assert.equal(JSON.stringify(inventory).includes(token), false); assert.equal(JSON.stringify(inventory).includes(account), false);
});

test('actual streamed bytes are bounded even when Content-Length lies', async () => {
  let canceled = false;
  const {inventory} = await fixtureInventory({override: ({kind}) => kind === 'deployment' ? new Response(new ReadableStream({
    start(controller) {controller.enqueue(new Uint8Array(2049));}, cancel() {canceled = true;},
  }), {headers: {'content-type': 'application/json', 'content-length': '1'}}) : undefined}, {limits: {responseBytes: 2048}});
  assert.equal(inventory.deployments[0].problem, 'response-too-large'); assert.equal(canceled, true);
  assert.equal(inventory.coverage.stability, 'unchanged'); assert.equal(plan(inventory).summary.manualReviewCandidates, 0);
});

test('fetch and body stalls are canceled at the request deadline', async () => {
  for (const stage of ['fetch', 'body']) {
    let canceled = false, signal;
    const {inventory} = await fixtureInventory({override: ({kind, options}) => {
      if (kind !== 'deployment') return;
      signal = options.signal;
      return stage === 'fetch' ? new Promise(() => {}) : new Response(new ReadableStream({cancel() {canceled = true;}}),
        {headers: {'content-type': 'application/json'}});
    }}, {limits: {requestTimeoutMs: 10}});
    assert.equal(inventory.deployments[0].problem, 'request-timeout'); assert.equal(signal.aborted, true);
    assert.equal(inventory.coverage.complete, true);
    if (stage === 'body') assert.equal(canceled, true);
  }
});

test('overall request, byte, duration and record budgets fail closed without retries', async () => {
  const limited = await fixtureInventory({}, {limits: {requests: 2}});
  assert.equal(limited.calls.length, 2); assert.equal(limited.inventory.coverage.complete, false);
  assert.equal(limited.inventory.after.previews.problem, 'request-budget-exhausted');
  const bytes = await fixtureInventory({}, {limits: {totalBytes: 1}});
  assert.equal(bytes.calls.length, 1); assert.equal(bytes.inventory.coverage.complete, false);
  let clock = 0;
  const duration = await fixtureInventory({}, {limits: {durationMs: 5}, monotonicNow: () => {clock += 10; return clock;}});
  assert.equal(duration.calls.length, 0); assert.equal(duration.inventory.before.previews.problem, 'inventory-deadline');
  const records = await fixtureInventory({previews: [preview(), preview({id: id(2)})]}, {limits: {previews: 1}});
  assert.equal(records.inventory.before.previews.problem, 'pagination-inconsistent-or-over-limit');
  await assert.rejects(observePreviews({env: {}, limits: {requests: previewLimits.requests + 1}}), /invalid-options/);
});

test('never-deployed, missing deployed_on and latest 404 remain distinct retained states', async () => {
  const never = await fixtureInventory({previews: [preview({deployed_on: null})]});
  assert.equal(never.calls.some(call => call.kind === 'deployment'), false);
  assert.equal(never.inventory.deployments[0].state, 'never-deployed');
  assert.ok(plan(never.inventory).records[0].holdReasons.includes('never-deployed-retain'));
  const missing = preview(); delete missing.deployed_on;
  const unknown = await fixtureInventory({previews: [missing]});
  assert.equal(unknown.inventory.before.previews.records[0].deploymentState, 'unknown');
  assert.equal(unknown.inventory.deployments[0].state, 'unobserved');
  const absent = await fixtureInventory({override: ({kind}) => kind === 'deployment' ? Response.json({error: token}, {status: 404}) : undefined});
  assert.equal(absent.inventory.deployments[0].state, 'unobserved');
  assert.equal(absent.inventory.deployments[0].httpStatus, 404);
  assert.equal(plan(absent.inventory).summary.manualReviewCandidates, 0);
});

test('namespace references do not manufacture missing ownership or production ownership', async () => {
  for (const overrides of [{preview: undefined}, {script: 'another-worker'}, {preview: {id: id(50)}}]) {
    const {inventory} = await fixtureInventory({namespaces: [namespace(overrides)]});
    assert.equal(inventory.coverage.complete, true);
    assert.equal(plan(inventory).summary.manualReviewCandidates, 0);
  }
});

test('CLI cannot change credentials/origin or request apply, and exclusive files stop before observations', async t => {
  for (const args of [['--apply', 'true'], ['--delete', previewId], ['--account', account], ['--token', token],
    ['--api', 'https://other.invalid'], ['--output'], ['--output', 'a', '--output', 'b']]) assert.throws(() => parseInventoryArgs(args), /invalid-options/);
  assert.throws(() => parseInventoryArgs(['--worker', 'other-worker', '--output', 'x']), /invalid-target/);
  assert.throws(() => parseInventoryArgs([]), /output-required/);
  const directory = await mkdtemp(join(tmpdir(), 'preview-inventory-'));
  t.after(() => rm(directory, {recursive: true, force: true}));
  const output = join(directory, 'receipt.json'); let reads = 0;
  await writeReceipt(output, async () => {reads++; return {retained: true};});
  await assert.rejects(writeReceipt(output, async () => {reads++; return {retained: false};}), {code: 'EEXIST'});
  assert.equal(reads, 1); assert.equal((await stat(output)).mode & 0o777, 0o600);
  const command = fileURLToPath(new URL('../tools/cloudflare-preview-inventory.mjs', import.meta.url));
  const missingFile = join(directory, 'missing.json');
  const run = spawnSync(process.execPath, [command, '--output', missingFile], {encoding: 'utf8', timeout: 5000,
    env: {PATH: process.env.PATH, CLOUDFLARE_API_KEY: token, CLOUDFLARE_EMAIL: 'private@example.invalid'}});
  assert.equal(run.status, 1, run.stderr); assert.equal(JSON.parse(await readFile(missingFile, 'utf8')).status, 'not-run');
  assert.equal((run.stdout + run.stderr).includes(token), false);
  const huge = join(directory, 'large.json'); await writeFile(huge, Buffer.alloc(previewLimits.inputBytes + 1));
  await assert.rejects(readBoundedJson(huge), /input-too-large-or-not-file/);
});
