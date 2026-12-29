// tests/cloudflare-audit.test.js
// Exercise the real read-only observer with bounded local HTTP response fixtures.
import test from 'node:test';
import assert from 'node:assert/strict';
import {copyFile, mkdir, mkdtemp, readFile, rm} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {auditSource, auditTarget, observeCloudflare, parseAuditArgs, writeAudit} from '../tools/cloudflare-audit.mjs';

const account = 'ab'.repeat(16), token = 'test-only-bearer-' + 't'.repeat(24);
const credentials = {CLOUDFLARE_ACCOUNT_ID: account, CLOUDFLARE_API_TOKEN: token};
const source = {status: 'observed', revision: 'b1f125d7a36c9ed2082195bf81d57494839ec39e', dirty: true};
const now = () => '2026-12-24T19:00:00.000Z';
const deployed = {deployments: [{id: 'deployment-a', versions: [{version_id: 'version-a', percentage: 100}],
  author_email: 'private@example.test', annotations: {message: 'private deployment message'}}]};
const fixtures = {
  deployments: deployed,
  settings: {bindings: [
    {name: 'LAB', type: 'durable_object_namespace', class_name: 'FightLab', script_name: auditTarget.worker, namespace_id: 'private-namespace'},
    {name: 'PUBLIC_VALUE', type: 'plain_text', text: 'private plain text'},
    {name: 'JSON_VALUE', type: 'json', json: {private: 'private JSON'}},
    {name: 'API_SECRET', type: 'secret_text', text: token}],
    compatibility_date: '2026-12-01', compatibility_flags: ['nodejs_compat'],
    limits: {cpu_ms: 30000, subrequests: 1000, private: token},
    observability: {enabled: true, head_sampling_rate: .1, redact_query_string: false,
      logs: {enabled: true, head_sampling_rate: .2, invocation_logs: false, destinations: ['private-log-sink']},
      traces: {enabled: false, head_sampling_rate: 0, persist: false, destinations: [token]}},
    annotations: {message: token}, account_id: account},
  schedules: {schedules: [{cron: '0 */6 * * *', created_on: 'private timestamp'}]},
  subdomain: {enabled: false, previews_enabled: true, account_id: account},
  domains: [{hostname: auditTarget.hostname, service: auditTarget.worker, enabled: true, previews_enabled: false,
    environment: 'production', cert_id: 'private-certificate', zone_id: account},
    {hostname: 'unrelated.example.test', service: 'unrelated-worker', enabled: true, previews_enabled: true}],
};
function transport(transform = (_key, response) => response) {
  const calls = [];
  return {calls, fetchImpl: async (url, options) => {
    assert.equal(url.origin, 'https://api.cloudflare.com');
    assert.equal(options.method, 'GET'); assert.equal(options.redirect, 'manual');
    assert.equal(options.cache, 'no-store'); assert.equal(options.credentials, 'omit');
    assert.equal(options.headers.Authorization, `Bearer ${token}`);
    assert.equal(options.headers.Accept, 'application/json'); assert.ok(options.signal instanceof AbortSignal);
    assert.equal(options.body, undefined);
    calls.push(url);
    const key = url.pathname.split('/').at(-1);
    assert.ok(Object.hasOwn(fixtures, key));
    return transform(key, Response.json({success: true, result: structuredClone(fixtures[key])}), calls, options);
  }};
}
const observe = fetchImpl => observeCloudflare({env: credentials, fetchImpl, source, now});

test('audits only narrow GET endpoints and exports an allowlisted redacted receipt', async () => {
  const {calls, fetchImpl} = transport();
  const receipt = await observe(fetchImpl);
  assert.equal(receipt.status, 'observed'); assert.equal(receipt.exitCode, 0);
  assert.equal(receipt.complete, true); assert.equal(receipt.releaseAcceptance, 'not-assessed');
  assert.equal(receipt.deploymentConsistency, 'unchanged'); assert.deepEqual(receipt.source, source);
  assert.equal(calls.length, 6);
  const script = `/client/v4/accounts/${account}/workers/scripts/${auditTarget.worker}/`;
  assert.equal(calls[0].pathname, script + 'deployments'); assert.equal(calls.at(-1).pathname, script + 'deployments');
  assert.deepEqual(calls.slice(1, -1).map(url => url.pathname).sort(), [
    script + 'settings', script + 'schedules', script + 'subdomain', `/client/v4/accounts/${account}/workers/domains`].sort());
  const domains = calls.find(url => url.pathname.endsWith('/domains'));
  assert.deepEqual([...domains.searchParams], [['service', auditTarget.worker], ['hostname', auditTarget.hostname]]);
  const settings = receipt.observations.settings.data;
  assert.deepEqual(settings.bindings[0], {name: 'LAB', type: 'durable_object_namespace', class_name: 'FightLab', script_name: auditTarget.worker});
  assert.deepEqual(settings.bindings[1], {name: 'PUBLIC_VALUE', type: 'plain_text'});
  assert.equal(settings.observability.logs.invocation_logs, false);
  assert.equal(settings.observability.redact_query_string, false);
  assert.deepEqual(receipt.observations.subdomain.data, {enabled: false, previews_enabled: true});
  assert.deepEqual(receipt.observations.deploymentBefore.data.versions, [{version_id: 'version-a', percentage: 100}]);
  const serialized = JSON.stringify(receipt);
  for (const secret of [token, account, 'private', 'unrelated.example.test', 'unrelated-worker', 'author_email', 'namespace_id', 'annotations', 'destinations'])
    assert.equal(serialized.includes(secret), false, secret);
});

test('missing or invalid scoped credentials perform no network requests and ignore global credentials', async () => {
  let calls = 0;
  for (const env of [{}, {CLOUDFLARE_API_KEY: token, CLOUDFLARE_EMAIL: 'private@example.test'},
    {CLOUDFLARE_ACCOUNT_ID: account}, {...credentials, CLOUDFLARE_ACCOUNT_ID: '../another-account'},
    {...credentials, CLOUDFLARE_API_TOKEN: 'bad\nheader'}]) {
    const receipt = await observeCloudflare({env, source, now, fetchImpl: () => {calls++; throw Error('must not fetch');}});
    assert.equal(receipt.status, 'not-run'); assert.equal(receipt.exitCode, 1);
    assert.equal(receipt.complete, false); assert.equal(receipt.deploymentConsistency, 'unobserved');
    assert.ok(Object.values(receipt.observations).every(row => row.status === 'not-run'));
    assert.equal(JSON.stringify(receipt).includes(token), false);
    assert.equal(JSON.stringify(receipt).includes(account), false);
  }
  assert.equal(calls, 0);
});

for (const [label, replace, reason] of [
  ['forbidden', () => Response.json({errors: [{message: token + account}]}, {status: 403}), 'http-error'],
  ['redirect', () => new Response(null, {status: 302, headers: {location: 'https://other.test/' + token}}), 'redirect-refused'],
  ['invalid JSON', () => new Response('{secret:' + token, {headers: {'content-type': 'application/json'}}), 'invalid-json'],
  ['API error', () => Response.json({success: false, errors: [{message: token}]}), 'api-error'],
  ['malformed bindings', () => Response.json({success: true, result: {...fixtures.settings, bindings: [null]}}), 'unexpected-shape'],
  ['network error', () => {throw Error('private transport failure ' + token);}, 'request-failed'],
]) test(`${label} remains a partial observation without raw errors or implicit outage claims`, async () => {
  const {calls, fetchImpl} = transport((key, response) => key === 'settings' ? replace() : response);
  const receipt = await observe(fetchImpl);
  assert.equal(receipt.status, 'partial'); assert.equal(receipt.exitCode, 1); assert.equal(calls.length, 6);
  assert.equal(receipt.observations.settings.status, 'unobserved');
  assert.equal(receipt.observations.settings.reason, reason);
  assert.equal(receipt.observations.schedules.status, 'observed');
  assert.equal(JSON.stringify(receipt).includes(token), false);
  assert.equal(JSON.stringify(receipt).includes('outage'), false);
});

test('response byte limits cancel a stream even when Content-Length understates its size', async () => {
  let canceled = false;
  const {fetchImpl} = transport((key, response) => key === 'settings' ? new Response(new ReadableStream({
    start(controller) {controller.enqueue(new Uint8Array(2049));}, cancel() {canceled = true;},
  }), {headers: {'content-type': 'application/json', 'content-length': '1'}}) : response);
  const receipt = await observeCloudflare({env: credentials, source, fetchImpl, now, maxBytes: 2048});
  assert.equal(receipt.observations.settings.reason, 'response-too-large');
  assert.equal(receipt.exitCode, 1); assert.equal(canceled, true);
});

test('deadline bounds both fetch and streamed-body stalls and leaves other observations intact', async () => {
  for (const stage of ['fetch', 'body']) {
    let signal, canceled = false;
    const {fetchImpl} = transport((key, response, _calls, options) => {
      if (key !== 'settings') return response;
      signal = options.signal;
      return stage === 'fetch' ? new Promise(() => {}) : new Response(new ReadableStream({
        cancel() {canceled = true;},
      }), {headers: {'content-type': 'application/json'}});
    });
    const receipt = await observeCloudflare({env: credentials, source, fetchImpl, now, timeoutMs: 10});
    assert.equal(receipt.observations.settings.reason, 'request-timeout');
    assert.equal(receipt.observations.deploymentAfter.status, 'observed');
    assert.equal(signal.aborted, true); assert.equal(receipt.exitCode, 1);
    if (stage === 'body') assert.equal(canceled, true);
  }
});

test('a deployment change across the observation window prevents a coherent snapshot claim', async () => {
  let deployments = 0;
  const {fetchImpl} = transport((key, response) => key === 'deployments' && ++deployments === 2
    ? Response.json({success: true, result: {deployments: [{id: 'deployment-b', versions: [{version_id: 'version-b', percentage: 100}]}]}}) : response);
  const receipt = await observe(fetchImpl);
  assert.equal(receipt.deploymentConsistency, 'changed');
  assert.equal(receipt.status, 'partial'); assert.equal(receipt.complete, false); assert.equal(receipt.exitCode, 1);
});

test('malformed or duplicate deployment allocations cannot establish a coherent active deployment', async () => {
  const malformed = [
    [{version_id: 'v1', percentage: 80}],
    [{version_id: 'v1', percentage: 110}, {version_id: 'v2', percentage: -10}],
    [{version_id: 'v1', percentage: 50}, {version_id: 'v1', percentage: 50}],
    [{version_id: 'v1', percentage: '100'}],
    [{version_id: 'v1', percentage: null}],
  ];
  for (const versions of malformed) {
    const {fetchImpl} = transport((key, response) => key === 'deployments'
      ? Response.json({success: true, result: {deployments: [{id: 'deployment-a', versions}]}}) : response);
    const receipt = await observe(fetchImpl);
    assert.equal(receipt.observations.deploymentBefore.reason, 'unexpected-shape');
    assert.equal(receipt.deploymentConsistency, 'unobserved'); assert.equal(receipt.exitCode, 1);
  }
  const {fetchImpl} = transport((key, response) => key === 'deployments'
    ? Response.json({success: true, result: {deployments: [{id: 'deployment-a', versions: [
      {version_id: 'retired', percentage: 0}, {version_id: 'canary', percentage: 12.5},
      {version_id: 'stable', percentage: 87.5}]}]}}) : response);
  assert.equal((await observe(fetchImpl)).status, 'observed', 'Valid canary and zero-traffic entries retain their actual allocation');
});

test('query-string redaction is observed as a boolean and never inferred from a missing field', async () => {
  for (const flag of [true, false, undefined, 'true']) {
    const result = structuredClone(fixtures.settings);
    if (flag === undefined) delete result.observability.redact_query_string;
    else result.observability.redact_query_string = flag;
    const {fetchImpl} = transport((key, response) => key === 'settings' ? Response.json({success: true, result}) : response);
    const receipt = await observe(fetchImpl);
    const known = typeof flag === 'boolean';
    assert.equal(receipt.observations.settings.data.observability.redact_query_string, known ? flag : null);
    assert.equal(receipt.observations.settings.status, known ? 'observed' : 'partial');
    assert.equal(receipt.exitCode, known ? 0 : 1);
    if (!known) assert.ok(receipt.observations.settings.unknownFields.includes('observability.redact_query_string'));
  }
});

test('missing settings and paginated domain metadata remain explicitly unknown', async () => {
  const {fetchImpl} = transport((key, response) => key === 'settings' ? Response.json({success: true, result: {bindings: []}})
    : key === 'domains' ? Response.json({success: true, result: fixtures.domains, result_info: {page: 1, total_pages: 2}}) : response);
  const receipt = await observe(fetchImpl);
  assert.equal(receipt.observations.settings.status, 'partial');
  assert.equal(receipt.observations.settings.data.observability.enabled, null);
  assert.ok(receipt.observations.settings.unknownFields.includes('limits.cpu_ms'));
  assert.deepEqual(receipt.observations.domain.unknownFields, ['remaining-domain-pages']);
  assert.equal(receipt.status, 'partial'); assert.equal(receipt.exitCode, 1);
});

test('observed absence and disabled metadata are inventory results, never release acceptance', async () => {
  const {fetchImpl} = transport((key, response) => key === 'deployments' ? Response.json({success: true, result: {deployments: []}})
    : key === 'domains' ? Response.json({success: true, result: []}) : response);
  const receipt = await observe(fetchImpl);
  assert.equal(receipt.status, 'observed'); assert.equal(receipt.observations.domain.data.configured, false);
  assert.equal(receipt.observations.deploymentAfter.data.active, false);
  assert.equal(receipt.releaseAcceptance, 'not-assessed');
});

test('CLI arguments cannot replace the API origin, credentials or endpoint path', async () => {
  assert.deepEqual(parseAuditArgs([]), {worker: auditTarget.worker, output: null});
  for (const args of [['--api', 'https://other.test'], ['--token', token], ['--output'], ['--worker', 'one', '--worker', 'two']])
    assert.throws(() => parseAuditArgs(args), /invalid-options/);
  assert.throws(() => parseAuditArgs(['--worker', 'unrelated-worker']), /invalid-target/);
  assert.deepEqual(parseAuditArgs(['--worker', auditTarget.worker]), {worker: auditTarget.worker, output: null});
  let calls = 0;
  for (const worker of ['../wrong', 'unrelated-worker'])
    await assert.rejects(observeCloudflare({env: credentials, source, worker, fetchImpl: () => {calls++;}}), /invalid-target/);
  assert.equal(calls, 0);
});

test('receipt creation refuses overwrites before any observation starts and CLI records missing credentials', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'frwf-cloudflare-audit-'));
  t.after(() => rm(directory, {recursive: true, force: true}));
  const file = join(directory, 'observation.json'); let reads = 0;
  await writeAudit(file, async () => {reads++; return {retained: true};});
  await assert.rejects(writeAudit(file, async () => {reads++; return {retained: false};}), {code: 'EEXIST'});
  assert.equal(reads, 1); assert.deepEqual(JSON.parse(await readFile(file, 'utf8')), {retained: true});
  const command = fileURLToPath(new URL('../tools/cloudflare-audit.mjs', import.meta.url));
  // Source observation belongs to an actual isolated checkout, so exported
  // source trees can exercise the CLI without inventing a repository identity.
  assert.equal(auditSource(directory).status,'unobserved');
  await mkdir(join(directory,'tools'));
  const fixtureCommand=join(directory,'tools','cloudflare-audit.mjs');
  await copyFile(command,fixtureCommand);
  const git=(...args)=>{
    const result=spawnSync('git',args,{cwd:directory,encoding:'utf8'});
    assert.equal(result.status,0,result.stderr);
    return result.stdout.trim();
  };
  git('init','--quiet');git('add','tools/cloudflare-audit.mjs');
  git('-c','user.name=Audit Fixture','-c','user.email=audit@example.test',
    '-c','commit.gpgsign=false','commit','--quiet','-m','Isolated CLI source observation');
  const revision=git('rev-parse','HEAD');
  const output = resolve(directory, 'missing.json');
  const run = spawnSync(process.execPath, [fixtureCommand, '--output', output], {encoding: 'utf8', timeout: 10000,
    env: {...process.env, CLOUDFLARE_ACCOUNT_ID: '', CLOUDFLARE_API_TOKEN: '', CLOUDFLARE_API_KEY: token}});
  assert.equal(run.status, 1, run.stderr);
  const receipt = JSON.parse(await readFile(output, 'utf8'));
  assert.equal(receipt.status, 'not-run'); assert.equal(receipt.source.status, 'observed');
  assert.equal(receipt.source.revision,revision);
  assert.match(receipt.source.revision, /^[a-f0-9]{40}$/); assert.equal(typeof receipt.source.dirty, 'boolean');
  assert.equal((run.stdout + run.stderr).includes(token), false);
});
