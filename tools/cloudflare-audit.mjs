// tools/cloudflare-audit.mjs
// Observe bounded Cloudflare metadata without exporting secrets or changing resources.
import {execFileSync} from 'node:child_process';
import {mkdir, open} from 'node:fs/promises';
import {dirname, resolve} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const api = 'https://api.cloudflare.com';
export const auditTarget = Object.freeze({worker: 'plathorm-frwf-2', hostname: 'frwf2.ja1.io'});
export const auditLimits = Object.freeze({timeoutMs: 10000, responseBytes: 1024 * 1024});
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const name = value => typeof value === 'string' && /^[A-Za-z0-9_.-]{1,128}$/.test(value);
const bool = value => typeof value === 'boolean';
const integer = value => Number.isSafeInteger(value) && value >= 0;
const rate = value => typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1;
const keys = ['deploymentBefore', 'settings', 'schedules', 'subdomain', 'domain', 'deploymentAfter'];
class AuditError extends Error { constructor(code) { super(code); this.code = code; } }
const fail = code => { throw new AuditError(code); };
const check = condition => { if (!condition) fail('unexpected-shape'); };
const cancel = body => { try { void body?.cancel().catch(() => {}); } catch {} };

export function auditSource(cwd = root) {
  try {
    const git = (...args) => execFileSync('git', args, {cwd, encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'], timeout: 5000, maxBuffer: 1024 * 1024}).trim();
    const revision = git('rev-parse', 'HEAD');
    check(/^[a-f0-9]{40}$/.test(revision));
    return {status: 'observed', revision,
      dirty: git('status', '--porcelain=v1', '--untracked-files=normal', '--ignore-submodules=none') !== ''};
  } catch { return {status: 'unobserved', revision: null, dirty: null}; }
}

function settings(result) {
  check(object(result));
  const unknownFields = [];
  const read = (value, valid, path) => {
    if (valid(value)) return value;
    unknownFields.push(path); return null;
  };
  const bindings = read(result.bindings, Array.isArray, 'bindings')?.map(binding => {
    check(object(binding) && name(binding.name) && name(binding.type));
    return {name: binding.name, type: binding.type,
      ...(name(binding.class_name) ? {class_name: binding.class_name} : {}),
      ...(name(binding.script_name) ? {script_name: binding.script_name} : {})};
  }) ?? null;
  const flags = read(result.compatibility_flags, value => Array.isArray(value) && value.every(name), 'compatibility_flags');
  const limits = object(result.limits) ? result.limits : {};
  const obs = object(result.observability) ? result.observability : {};
  const data = {bindings,
    compatibility_date: read(result.compatibility_date, value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value), 'compatibility_date'),
    compatibility_flags: flags,
    limits: {cpu_ms: read(limits.cpu_ms, integer, 'limits.cpu_ms'),
      subrequests: read(limits.subrequests, integer, 'limits.subrequests')},
    observability: {enabled: read(obs.enabled, bool, 'observability.enabled'),
      redact_query_string: read(obs.redact_query_string, bool, 'observability.redact_query_string'),
      head_sampling_rate: read(obs.head_sampling_rate, rate, 'observability.head_sampling_rate')}};
  for (const key of ['logs', 'traces', 'issues']) if (object(obs[key])) {
    const projected = {};
    for (const field of ['enabled', 'invocation_logs', 'persist']) if (Object.hasOwn(obs[key], field))
      projected[field] = read(obs[key][field], bool, `observability.${key}.${field}`);
    if (Object.hasOwn(obs[key], 'head_sampling_rate'))
      projected.head_sampling_rate = read(obs[key].head_sampling_rate, rate, `observability.${key}.head_sampling_rate`);
    data.observability[key] = projected;
  }
  return {data, unknownFields};
}

function deployment(result) {
  check(object(result) && Array.isArray(result.deployments));
  if (!result.deployments.length) return {data: {active: false, id: null, versions: []}};
  const current = result.deployments[0];
  check(object(current) && name(current.id) && Array.isArray(current.versions) && current.versions.length > 0);
  const versions = current.versions.map(version => {
    check(object(version) && name(version.version_id) && rate(version.percentage / 100) && typeof version.percentage === 'number');
    return {version_id: version.version_id, percentage: version.percentage};
  }).sort((a, b) => a.version_id.localeCompare(b.version_id));
  check(new Set(versions.map(version => version.version_id)).size === versions.length);
  check(Math.abs(versions.reduce((total, version) => total + version.percentage, 0) - 100) <= 1e-9);
  return {data: {active: true, id: current.id, versions}};
}

function schedules(result) {
  check(object(result) && Array.isArray(result.schedules));
  return {data: {crons: result.schedules.map(schedule => {
    check(object(schedule) && typeof schedule.cron === 'string' && schedule.cron.length <= 128 && /^[A-Za-z0-9*?,/\s#-]+$/.test(schedule.cron));
    return schedule.cron;
  })}};
}
function subdomain(result) {
  check(object(result) && bool(result.enabled) && bool(result.previews_enabled));
  return {data: {enabled: result.enabled, previews_enabled: result.previews_enabled}};
}
function domain(result, envelope, target) {
  check(Array.isArray(result) && result.every(row => object(row) &&
    typeof row.hostname === 'string' && /^[A-Za-z0-9.-]{1,253}$/.test(row.hostname) && name(row.service)));
  const rows = result.filter(row => object(row) && row.hostname === target.hostname && row.service === target.worker);
  const routes = rows.map(row => {
    check(bool(row.enabled) && bool(row.previews_enabled));
    return {enabled: row.enabled, previews_enabled: row.previews_enabled,
      environment: name(row.environment) ? row.environment : null};
  });
  const morePages = object(envelope.result_info) && envelope.result_info.total_pages > (envelope.result_info.page ?? 1);
  return {data: {hostname: target.hostname, configured: routes.length > 0, routes},
    unknownFields: morePages ? ['remaining-domain-pages'] : []};
}

async function observe(url, project, {token, fetchImpl, timeoutMs, maxBytes}) {
  const controller = new AbortController();
  let timer, reader, httpStatus = null;
  const request = async () => {
    const response = await fetchImpl(url, {method: 'GET', redirect: 'manual', cache: 'no-store',
      credentials: 'omit', headers: {Authorization: `Bearer ${token}`, Accept: 'application/json'}, signal: controller.signal});
    if (controller.signal.aborted) { cancel(response.body); fail('request-timeout'); }
    httpStatus = response.status;
    if (response.status >= 300 && response.status < 400) { cancel(response.body); fail('redirect-refused'); }
    if (!response.ok) { cancel(response.body); fail('http-error'); }
    if (!(response.headers.get('content-type') ?? '').toLowerCase().startsWith('application/json')) { cancel(response.body); fail('unexpected-content-type'); }
    if (Number(response.headers.get('content-length')) > maxBytes) { cancel(response.body); fail('response-too-large'); }
    check(response.body?.getReader);
    reader = response.body.getReader();
    const chunks = []; let size = 0;
    while (true) {
      const {done, value} = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) { cancel(reader); fail('response-too-large'); }
      chunks.push(value);
    }
    let envelope;
    try { envelope = JSON.parse(Buffer.concat(chunks, size).toString('utf8')); }
    catch { fail('invalid-json'); }
    check(object(envelope));
    if (envelope.success !== true) fail('api-error');
    const projected = project(envelope.result, envelope);
    return {status: projected.unknownFields?.length ? 'partial' : 'observed', httpStatus, ...projected};
  };
  try {
    return await Promise.race([request(), new Promise((_, reject) => {
      timer = setTimeout(() => { controller.abort(); cancel(reader); reject(new AuditError('request-timeout')); }, timeoutMs);
    })]);
  } catch (error) {
    return {status: 'unobserved', httpStatus,
      reason: error instanceof AuditError ? error.code : controller.signal.aborted ? 'request-timeout' : 'request-failed'};
  } finally { clearTimeout(timer); }
}

function redact(value, secrets) {
  if (typeof value === 'string') return secrets.reduce((text, secret) => secret ? text.split(secret).join('[redacted]') : text, value);
  if (Array.isArray(value)) return value.map(item => redact(item, secrets));
  if (object(value)) return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, redact(item, secrets)]));
  return value;
}

export async function observeCloudflare({env = process.env, fetchImpl = fetch, source = auditSource(),
  worker = auditTarget.worker, now = () => new Date().toISOString(),
  timeoutMs = auditLimits.timeoutMs, maxBytes = auditLimits.responseBytes} = {}) {
  if (worker !== auditTarget.worker) fail('invalid-target');
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 30000 ||
      !Number.isInteger(maxBytes) || maxBytes < 1 || maxBytes > auditLimits.responseBytes) fail('invalid-options');
  const account = env.CLOUDFLARE_ACCOUNT_ID, token = env.CLOUDFLARE_API_TOKEN;
  const target = {...auditTarget, worker};
  const receipt = {schema: 1, kind: 'cloudflare-metadata-observation', target, source, startedAt: now(),
    status: 'not-run', complete: false, releaseAcceptance: 'not-assessed',
    observations: {}, deploymentConsistency: 'unobserved',
    limitations: ['Metadata only; serving assets, gameplay and release acceptance are not assessed.',
      'Billing, usage, quotas, Worker Builds settings, DNS and certificate health are unobserved.',
      'Independent metadata reads are not an atomic account snapshot.',
      'Absent metadata stays unknown; omitted optional settings are not assigned provider defaults.',
      'Settings and workers.dev reads use documented legacy endpoints; API migration may be needed.']};
  let reason;
  if (!account || !token) reason = 'missing-credentials';
  else if (typeof account !== 'string' || !/^[a-f0-9]{32}$/i.test(account) || typeof token !== 'string' || !/^[\x21-\x7e]{1,512}$/.test(token)) reason = 'invalid-credentials';
  if (reason) {
    for (const key of keys) receipt.observations[key] = {status: 'not-run', reason};
  } else {
    const base = `/client/v4/accounts/${account}/workers`;
    const script = `${base}/scripts/${encodeURIComponent(worker)}`;
    const options = {token, fetchImpl, timeoutMs, maxBytes};
    const read = (path, project) => observe(new URL(path, api), project, options);
    receipt.observations.deploymentBefore = await read(`${script}/deployments`, deployment);
    const independent = [
      ['settings', `${script}/settings`, settings], ['schedules', `${script}/schedules`, schedules],
      ['subdomain', `${script}/subdomain`, subdomain],
      ['domain', `${base}/domains?${new URLSearchParams({service: worker, hostname: target.hostname})}`, (result, envelope) => domain(result, envelope, target)]];
    const rows = await Promise.all(independent.map(async ([key, path, project]) => [key, await read(path, project)]));
    for (const [key, result] of rows) receipt.observations[key] = result;
    receipt.observations.deploymentAfter = await read(`${script}/deployments`, deployment);
    const before = receipt.observations.deploymentBefore, after = receipt.observations.deploymentAfter;
    if (before.status === 'observed' && after.status === 'observed')
      receipt.deploymentConsistency = JSON.stringify(before.data) === JSON.stringify(after.data) ? 'unchanged' : 'changed';
    receipt.complete = source.status === 'observed' && receipt.deploymentConsistency === 'unchanged' &&
      keys.every(key => receipt.observations[key].status === 'observed');
    receipt.status = receipt.complete ? 'observed' : 'partial';
  }
  receipt.finishedAt = now(); receipt.exitCode = receipt.complete ? 0 : 1;
  return redact(receipt, [typeof account === 'string' ? account : '', typeof token === 'string' ? token : '']);
}

export function parseAuditArgs(args) {
  const options = {};
  for (let index = 0; index < args.length; index += 2) {
    const key = args[index], value = args[index + 1];
    if (!['--worker', '--output'].includes(key) || Object.hasOwn(options, key) || !value || value.startsWith('--')) fail('invalid-options');
    options[key] = value;
  }
  if (options['--worker'] !== undefined && options['--worker'] !== auditTarget.worker) fail('invalid-target');
  return {worker: options['--worker'] ?? auditTarget.worker, output: options['--output'] ?? null};
}

export async function writeAudit(file, makeReceipt) {
  await mkdir(dirname(file), {recursive: true});
  const handle = await open(file, 'wx', 0o600);
  try {
    const receipt = await makeReceipt();
    await handle.writeFile(JSON.stringify(receipt, null, 2) + '\n');
    return receipt;
  } finally { await handle.close(); }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const {worker, output} = parseAuditArgs(process.argv.slice(2));
    const file = output ? resolve(output) : resolve(root, 'test-results', `cloudflare-audit-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
    const receipt = await writeAudit(file, () => observeCloudflare({worker}));
    console.log(`Cloudflare metadata: ${receipt.status}; deployment consistency: ${receipt.deploymentConsistency}; receipt: ${file}`);
    process.exitCode = receipt.exitCode;
  } catch (error) {
    const reason = error instanceof AuditError ? error.code : error.code === 'EEXIST' ? 'output-exists' : 'audit-output-failed';
    console.error(`Cloudflare metadata audit: ${reason}. Existing files are never overwritten.`);
    process.exitCode = 2;
  }
}
