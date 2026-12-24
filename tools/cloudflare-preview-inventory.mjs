// tools/cloudflare-preview-inventory.mjs
// Inventory only the fixed FRWF2 target; never turn a metadata read into a mutation.
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {PreviewError, argumentPairs, credentials, emptyList, fail, integer, inventoryCoverage,
  inventorySchema, normalizeId, normalizedOptions, object, previewTarget, publicError, redact,
  refName, seal, sha, sortRecords, symbolName, timestamp, workerName, writeReceipt} from './preview-retention-common.mjs';

const api = 'https://api.cloudflare.com';
const cancel = stream => { try { void stream?.cancel().catch(() => {}); } catch {} };
const check = condition => { if (!condition) fail('unexpected-shape'); };
const readField = (value, valid, field, unknown) => {
  if (valid(value)) return value;
  unknown.push(field); return null;
};

function projectPreview(row) {
  check(object(row) && normalizeId(row.id));
  const unknownFields = [];
  const date = (value, field) => readField(timestamp(value), value => value !== null, field, unknownFields);
  const deployedAt = row.deployed_on === null ? null : date(row.deployed_on, 'deployed_on');
  return {id: normalizeId(row.id),
    name: readField(row.name, refName, 'name', unknownFields),
    slug: readField(row.slug, value => typeof value === 'string' && /^[a-z0-9](?:[a-z0-9-]{0,126}[a-z0-9])?$/.test(value), 'slug', unknownFields),
    createdAt: date(row.created_on, 'created_on'), updatedAt: date(row.updated_on, 'updated_on'), deployedAt,
    deploymentState: row.deployed_on === null ? 'never-deployed' : deployedAt ? 'deployed' : 'unknown', unknownFields};
}
function projectNamespace(row) {
  check(object(row) && normalizeId(row.id));
  const unknownFields = [];
  const workerScope = row.script === previewTarget.worker ? 'target' : workerName(row.script) ? 'other-worker' : 'unknown';
  if (workerScope === 'unknown') unknownFields.push('script');
  const ownerId = object(row.preview) ? normalizeId(row.preview.id) : null;
  if (!ownerId) unknownFields.push('preview-owner');
  const storage = typeof row.use_sqlite === 'boolean' ? row.use_sqlite ? 'sqlite' : 'kv' : 'unknown';
  if (storage === 'unknown') unknownFields.push('use_sqlite');
  return {id: normalizeId(row.id), workerScope,
    className: workerScope === 'target' ? readField(row.class, symbolName, 'class', unknownFields) : null,
    storage, previewOwner: {state: ownerId ? 'observed' : 'unknown', id: ownerId}, unknownFields};
}
function repositoryAnnotation(value) {
  if (typeof value !== 'string' || value.length > 256) return null;
  try {
    const url = new URL(value);
    const path = url.pathname.replace(/\/$/, '').replace(/\.git$/, '');
    return url.protocol === 'https:' && url.hostname === 'github.com' && !url.port && !url.username && !url.password && !url.search && !url.hash &&
      path.toLowerCase() === '/' + previewTarget.repository.toLowerCase() ? previewTarget.repository : null;
  } catch { return null; }
}
function projectBindings(result, unknown) {
  let source;
  if (Array.isArray(result.bindings)) source = result.bindings;
  else if (object(result.env)) source = Object.entries(result.env).map(([name, value]) => object(value) ? {...value, name} : null);
  else { unknown.push('bindings'); return null; }
  if (source.length > 256 || source.some(binding => !object(binding) || !workerName(binding.type))) {
    unknown.push('bindings'); return null;
  }
  const bindings = source.filter(binding => binding.type === 'durable_object_namespace').map(binding => {
    const namespaceId = normalizeId(binding.namespace_id);
    if (binding.namespace_id !== undefined && !namespaceId) unknown.push('durable-object-namespace-id');
    let scriptScope = 'omitted';
    if (Object.hasOwn(binding, 'script_name')) {
      scriptScope = binding.script_name === previewTarget.worker ? 'self' : workerName(binding.script_name) ? 'external' : 'unknown';
      if (scriptScope === 'unknown') unknown.push('durable-object-script');
    }
    return {name: readField(binding.name, symbolName, 'durable-object-name', unknown),
      className: ['omitted', 'self'].includes(scriptScope)
        ? readField(binding.class_name, symbolName, 'durable-object-class', unknown) : null,
      namespaceId, scriptScope};
  });
  if (new Set(bindings.map(binding => binding.name)).size !== bindings.length) unknown.push('duplicate-durable-object-binding');
  return bindings.sort((a, b) => (a.name ?? '').localeCompare(b.name ?? ''));
}
function projectDeployment(row) {
  check(object(row));
  const unknownFields = [];
  const annotations = object(row.annotations) ? row.annotations : {};
  const number = annotations['workers/pull_request_number'];
  const pullRequestNumber = typeof number === 'string' && /^[1-9][0-9]{0,9}$/.test(number) ? Number(number) : null;
  const repository = repositoryAnnotation(annotations['workers/repository_url']);
  if (!pullRequestNumber) unknownFields.push('pull-request-number');
  if (!repository) unknownFields.push('repository');
  let pullRequestUrlMatches = null;
  if (Object.hasOwn(annotations, 'workers/pull_request_url')) {
    pullRequestUrlMatches = annotations['workers/pull_request_url'] === `https://github.com/${previewTarget.repository}/pull/${pullRequestNumber}`;
    if (!pullRequestUrlMatches) unknownFields.push('pull-request-url-conflict');
  }
  const data = {id: readField(normalizeId(row.id), value => value !== null, 'id', unknownFields),
    createdAt: readField(timestamp(row.created_on), value => value !== null, 'created_on', unknownFields),
    provenance: {repository, pullRequestNumber, pullRequestUrlMatches,
      commitSha: readField(annotations['workers/commit_sha'], sha, 'commit-sha', unknownFields)},
    durableObjectBindings: projectBindings(row, unknownFields)};
  return {...data, unknownFields: [...new Set(unknownFields)].sort()};
}

function createReader({account, token, fetchImpl, limits, monotonicNow}) {
  const deadline = monotonicNow() + limits.durationMs;
  const transport = {requests: 0, receivedBytes: 0, limits};
  const read = async (path, project) => {
    if (transport.requests >= limits.requests) return {state: 'not-run', problem: 'request-budget-exhausted', httpStatus: null};
    if (transport.receivedBytes >= limits.totalBytes) return {state: 'not-run', problem: 'byte-budget-exhausted', httpStatus: null};
    const remaining = deadline - monotonicNow();
    if (remaining <= 0) return {state: 'not-run', problem: 'inventory-deadline', httpStatus: null};
    const url = new URL(path, api);
    check(url.origin === api && url.pathname.startsWith(`/client/v4/accounts/${account}/workers/`));
    const controller = new AbortController();
    let timer, reader, httpStatus = null;
    const request = async () => {
      transport.requests++;
      const response = await fetchImpl(url, {method: 'GET', redirect: 'manual', cache: 'no-store', credentials: 'omit',
        headers: {Authorization: `Bearer ${token}`, Accept: 'application/json'}, signal: controller.signal});
      if (controller.signal.aborted) { cancel(response.body); fail('request-timeout'); }
      httpStatus = response.status;
      if (response.status >= 300 && response.status < 400) { cancel(response.body); fail('redirect-refused'); }
      if (!response.ok) { cancel(response.body); fail('http-error'); }
      if (!(response.headers.get('content-type') ?? '').toLowerCase().startsWith('application/json')) { cancel(response.body); fail('unexpected-content-type'); }
      if (Number(response.headers.get('content-length')) > limits.responseBytes) { cancel(response.body); fail('response-too-large'); }
      check(response.body?.getReader);
      reader = response.body.getReader();
      const chunks = []; let size = 0;
      while (true) {
        const {done, value} = await reader.read();
        if (controller.signal.aborted) fail('request-timeout');
        if (done) break;
        size += value.byteLength; transport.receivedBytes += value.byteLength;
        if (size > limits.responseBytes || transport.receivedBytes > limits.totalBytes) {
          cancel(reader); fail(size > limits.responseBytes ? 'response-too-large' : 'byte-budget-exhausted');
        }
        chunks.push(value);
      }
      let envelope;
      try { envelope = JSON.parse(Buffer.concat(chunks, size).toString('utf8')); } catch { fail('invalid-json'); }
      check(object(envelope));
      if (envelope.success !== true) fail('api-error');
      return {state: 'observed', problem: null, httpStatus, data: project(envelope)};
    };
    try {
      return await Promise.race([request(), new Promise((_, reject) => {
        timer = setTimeout(() => { controller.abort(); cancel(reader); reject(new PreviewError('request-timeout')); }, Math.max(1, Math.min(limits.requestTimeoutMs, remaining)));
      })]);
    } catch (error) {
      return {state: 'unobserved', problem: error instanceof PreviewError ? error.code : controller.signal.aborted ? 'request-timeout' : 'request-failed', httpStatus};
    } finally { clearTimeout(timer); }
  };
  return {read, transport};
}

async function enumerate(read, path, kind, limits) {
  const perPage = kind === 'previews' ? 100 : 1000;
  const project = kind === 'previews' ? projectPreview : projectNamespace;
  const list = {state: 'partial', problem: null, pages: [], records: []};
  const ids = new Set(); let first;
  for (let page = 1; page <= limits.pages; page++) {
    const query = new URLSearchParams({page: String(page), per_page: String(perPage)});
    if (kind === 'previews') { query.set('order_by', 'slug'); query.set('order', 'asc'); }
    const result = await read(`${path}?${query}`, envelope => {
      check(Array.isArray(envelope.result) && envelope.result.length <= perPage);
      const info = envelope.result_info;
      if (!object(info) || !['page', 'per_page', 'count', 'total_count', 'total_pages'].every(key => integer(info[key]))) fail('pagination-unknown');
      if (info.page !== page || info.per_page !== perPage || info.count !== envelope.result.length ||
          info.total_count > limits[kind] || info.total_pages > limits.pages) fail('pagination-inconsistent-or-over-limit');
      const expectedPages = Math.ceil(info.total_count / perPage);
      if ((info.total_count === 0 ? ![0, 1].includes(info.total_pages) : info.total_pages !== expectedPages) ||
          envelope.result.length !== Math.min(perPage, Math.max(0, info.total_count - (page - 1) * perPage))) fail('pagination-inconsistent');
      const records = envelope.result.map(project);
      return {page: {page, perPage, returnedCount: info.count, totalCount: info.total_count, totalPages: info.total_pages, ids: records.map(row => row.id)}, records};
    });
    if (result.state !== 'observed') { list.problem = result.problem; break; }
    const current = result.data;
    if (first && (current.page.totalCount !== first.totalCount || current.page.totalPages !== first.totalPages)) { list.problem = 'pagination-total-changed'; break; }
    if (current.records.some(row => ids.has(row.id)) || new Set(current.page.ids).size !== current.page.ids.length) { list.problem = 'duplicate-record-id'; break; }
    first ??= current.page;
    list.pages.push(current.page); list.records.push(...current.records);
    for (const row of current.records) ids.add(row.id);
    if (page >= first.totalPages) { list.state = 'complete'; break; }
  }
  if (list.state !== 'complete' && !list.problem) list.problem = 'page-budget-exhausted';
  sortRecords(list.records);
  return list;
}

export async function observePreviews({env = process.env, fetchImpl = fetch, worker = previewTarget.worker,
  now = () => new Date().toISOString(), monotonicNow = () => performance.now(), limits: overrides = {}} = {}) {
  if (worker !== previewTarget.worker) fail('invalid-target');
  const limits = normalizedOptions(overrides);
  const startedAt = timestamp(now());
  if (!startedAt) fail('invalid-clock');
  const auth = credentials(env);
  const receipt = {schema: inventorySchema, target: {...previewTarget}, startedAt, finishedAt: null,
    status: 'not-run', coverage: {complete: false, stability: 'unknown'},
    before: {previews: emptyList(auth.reason ?? 'not-started'), namespaces: emptyList(auth.reason ?? 'not-started')},
    deployments: [], after: {previews: emptyList(auth.reason ?? 'not-started'), namespaces: emptyList(auth.reason ?? 'not-started')},
    transport: {requests: 0, receivedBytes: 0, limits}, deletionAuthorized: false,
    limitations: ['GET metadata only; no production settings, data, objects, activity or billing are read.',
      'Two complete enumeration passes are not an atomic account snapshot or a lock against future builds.',
      'Namespace preview ownership is an optional API extension also consumed by installed Wrangler; absent ownership stays unknown.',
      'A namespace binding proves a reference, not exclusive ownership or disposable stored data.',
      'Other Worker names/classes, free-form tags, URLs, author data, binding values, modules and raw errors are omitted.',
      'A receipt hash detects accidental input changes; it does not authenticate remote evidence or authorize deletion.']};
  if (!auth.reason) {
    const {read, transport} = createReader({...auth, fetchImpl, limits, monotonicNow});
    receipt.transport = transport;
    const base = `/client/v4/accounts/${auth.account}/workers`;
    const previewPath = `${base}/workers/${previewTarget.worker}/previews`;
    const namespacePath = `${base}/durable_objects/namespaces`;
    receipt.before.previews = await enumerate(read, previewPath, 'previews', limits);
    receipt.before.namespaces = await enumerate(read, namespacePath, 'namespaces', limits);
    const beforeComplete = receipt.before.previews.state === 'complete' && receipt.before.namespaces.state === 'complete';
    for (const preview of receipt.before.previews.records) {
      const common = {previewId: preview.id, observedAt: timestamp(now()), httpStatus: null, data: null};
      if (!beforeComplete) receipt.deployments.push({...common, state: 'not-run', problem: 'incomplete-before-inventory'});
      else if (preview.deploymentState === 'never-deployed') receipt.deployments.push({...common, state: 'never-deployed', problem: 'explicit-null-deployed-on'});
      else if (preview.deploymentState !== 'deployed') receipt.deployments.push({...common, state: 'unobserved', problem: 'deployment-state-unknown'});
      else {
        const result = await read(`${previewPath}/${preview.id}/deployments/latest`, envelope => projectDeployment(envelope.result));
        receipt.deployments.push({...common, ...result, observedAt: timestamp(now()),
          state: result.state === 'observed' && result.data.unknownFields.length ? 'partial' : result.state});
      }
    }
    receipt.after.previews = await enumerate(read, previewPath, 'previews', limits);
    receipt.after.namespaces = await enumerate(read, namespacePath, 'namespaces', limits);
    receipt.coverage = inventoryCoverage(receipt);
    const fieldsKnown = ['before', 'after'].every(stage => ['previews', 'namespaces'].every(kind =>
      receipt[stage][kind].records.every(row => row.unknownFields.length === 0)));
    receipt.status = receipt.coverage.complete && receipt.coverage.stability === 'unchanged' && fieldsKnown &&
      receipt.deployments.every(row => ['observed', 'never-deployed'].includes(row.state)) ? 'complete' : 'partial';
  }
  receipt.finishedAt = timestamp(now());
  if (!receipt.finishedAt) fail('invalid-clock');
  receipt.exitCode = receipt.status === 'complete' ? 0 : 1;
  return seal(redact(receipt, [env.CLOUDFLARE_ACCOUNT_ID, auth.account, env.CLOUDFLARE_API_TOKEN]));
}

export function parseInventoryArgs(args) {
  const options = argumentPairs(args, ['--worker', '--output']);
  if (options['--worker'] !== undefined && options['--worker'] !== previewTarget.worker) fail('invalid-target');
  if (!options['--output']) fail('output-required');
  return {worker: options['--worker'] ?? previewTarget.worker, output: resolve(options['--output'])};
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const {worker, output} = parseInventoryArgs(process.argv.slice(2));
    const receipt = await writeReceipt(output, () => observePreviews({worker}));
    console.log(`Preview inventory: ${receipt.status}; enumeration: ${receipt.coverage.complete ? 'complete' : 'incomplete'}; stability: ${receipt.coverage.stability}.`);
    process.exitCode = receipt.exitCode;
  } catch (error) { console.error(`Preview inventory: ${publicError(error)}.`); process.exitCode = 1; }
}
