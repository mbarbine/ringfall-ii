// tools/preview-retention-common.mjs
// Keep observation receipts bounded, comparable, and separate from deletion authority.
import {createHash} from 'node:crypto';
import {mkdir, open} from 'node:fs/promises';
import {dirname} from 'node:path';

export const previewTarget = Object.freeze({worker: 'plathorm-frwf-2', repository: 'mbarbine/plathorm-FRWF-2', accountScope: 'pinned-frwf2-account'});
const accountId = 'f1ac50e4b31352abecc790ae1cde443a';
export const previewLimits = Object.freeze({requestTimeoutMs: 10000, durationMs: 120000,
  responseBytes: 1024 * 1024, totalBytes: 16 * 1024 * 1024, requests: 400,
  previews: 250, namespaces: 5000, pages: 50, inputBytes: 8 * 1024 * 1024,
  evidenceRecords: 1000, freshnessMs: 24 * 60 * 60 * 1000});
export const inventorySchema = 'frwf2-preview-inventory-v1';
export const evidenceSchema = 'frwf2-preview-pr-evidence-v1';
export const planSchema = 'frwf2-preview-retention-plan-v1';
export class PreviewError extends Error { constructor(code) { super(code); this.code = code; } }
export const fail = code => { throw new PreviewError(code); };
export const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
export const integer = value => Number.isSafeInteger(value) && value >= 0;
export const sha = value => typeof value === 'string' && /^[a-f0-9]{40}$/.test(value);
export const digest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
export const symbolName = value => typeof value === 'string' && /^[A-Za-z_$][A-Za-z0-9_$]{0,127}$/.test(value);
export const workerName = value => typeof value === 'string' && /^[A-Za-z0-9_.-]{1,128}$/.test(value);
export const refName = value => typeof value === 'string' && value.length <= 256 &&
  /^[A-Za-z0-9](?:[A-Za-z0-9_/.+=-]*[A-Za-z0-9])?$/.test(value) &&
  !value.includes('..') && !value.includes('//') && !value.split('/').some(part => part.endsWith('.lock'));
export const repositoryName = value => typeof value === 'string' && /^[A-Za-z0-9_.-]{1,100}\/[A-Za-z0-9_.-]{1,100}$/.test(value);
export const resourceId = value => typeof value === 'string' && /^[a-f0-9]{32}$/.test(value);
export function normalizeId(value) {
  if (typeof value !== 'string' || !/^(?:[a-f0-9]{32}|[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$/i.test(value)) return null;
  return value.replaceAll('-', '').toLowerCase();
}
export function timestamp(value) {
  if (typeof value !== 'string' || value.length > 40 ||
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?(?:Z|[+-]\d{2}:\d{2})$/.test(value) || !Number.isFinite(Date.parse(value))) return null;
  return new Date(value).toISOString();
}
export function canonical(value) {
  if (value === null || typeof value === 'string' || typeof value === 'boolean' ||
      (typeof value === 'number' && Number.isFinite(value))) return JSON.stringify(value);
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  if (object(value)) return '{' + Object.keys(value).sort().map(key => JSON.stringify(key) + ':' + canonical(value[key])).join(',') + '}';
  fail('invalid-json-value');
}
export const fingerprint = value => createHash('sha256').update(canonical(value)).digest('hex');
export function seal(value) {
  return {...value, integrity: {algorithm: 'sha256-canonical-json-v1', sha256: fingerprint(value)}};
}
export function hasValidSeal(value) {
  if (!object(value) || value.integrity?.algorithm !== 'sha256-canonical-json-v1' || !digest(value.integrity.sha256)) return false;
  const {integrity, ...payload} = value;
  try { return fingerprint(payload) === integrity.sha256; } catch { return false; }
}
export function redact(value, secrets) {
  if (typeof value === 'string') return secrets.reduce((text, secret) => typeof secret === 'string' && secret ? text.split(secret).join('[redacted]') : text, value);
  if (Array.isArray(value)) return value.map(row => redact(row, secrets));
  if (object(value)) return Object.fromEntries(Object.entries(value).map(([key, row]) => [key, redact(row, secrets)]));
  return value;
}
export function credentials(env) {
  const account = env.CLOUDFLARE_ACCOUNT_ID, token = env.CLOUDFLARE_API_TOKEN;
  if (!account || !token) return {reason: 'missing-credentials'};
  if (typeof account !== 'string' || !/^[a-f0-9]{32}$/i.test(account) || typeof token !== 'string' || !/^[\x21-\x7e]{20,512}$/.test(token)) return {reason: 'invalid-credentials'};
  if (account.toLowerCase() !== accountId) return {reason: 'account-target-mismatch'};
  return {account: accountId, token};
}
export function normalizedOptions(overrides = {}) {
  if (!object(overrides)) fail('invalid-options');
  const limits = {...previewLimits};
  for (const [key, value] of Object.entries(overrides)) {
    if (!Object.hasOwn(previewLimits, key) || ['inputBytes', 'evidenceRecords', 'freshnessMs'].includes(key) ||
        !Number.isSafeInteger(value) || value < 1 || value > previewLimits[key]) fail('invalid-options');
    limits[key] = value;
  }
  return limits;
}

export const emptyList = reason => ({state: 'not-run', problem: reason, pages: [], records: []});
export const sortRecords = rows => rows.sort((a, b) => a.id.localeCompare(b.id));
const nullable = (value, check) => value === null || check(value);
export function validPreview(row) {
  return object(row) && resourceId(row.id) && nullable(row.name, refName) &&
    nullable(row.slug, value => typeof value === 'string' && /^[a-z0-9](?:[a-z0-9-]{0,126}[a-z0-9])?$/.test(value)) &&
    nullable(row.createdAt, value => timestamp(value) === value) && nullable(row.updatedAt, value => timestamp(value) === value) &&
    nullable(row.deployedAt, value => timestamp(value) === value) && ['deployed', 'never-deployed', 'unknown'].includes(row.deploymentState) &&
    (row.deploymentState === 'deployed' ? row.deployedAt !== null : row.deployedAt === null);
}
export function validNamespace(row) {
  return object(row) && resourceId(row.id) && ['target', 'other-worker', 'unknown'].includes(row.workerScope) &&
    nullable(row.className, symbolName) && ['sqlite', 'kv', 'unknown'].includes(row.storage) &&
    object(row.previewOwner) && ['observed', 'unknown'].includes(row.previewOwner.state) &&
    (row.previewOwner.state === 'observed' ? resourceId(row.previewOwner.id) : row.previewOwner.id === null);
}

// Recheck page coverage from retained page facts; a supplied complete flag is insufficient.
export function completeList(list, kind) {
  const perPage = kind === 'previews' ? 100 : 1000;
  const maxRecords = kind === 'previews' ? previewLimits.previews : previewLimits.namespaces;
  const valid = kind === 'previews' ? validPreview : validNamespace;
  if (!object(list) || list.state !== 'complete' || list.problem !== null || !Array.isArray(list.pages) ||
      !list.pages.length || list.pages.length > previewLimits.pages || !Array.isArray(list.records) ||
      list.records.length > maxRecords || !list.records.every(valid)) return false;
  const first = list.pages[0];
  if (!object(first) || !integer(first.totalCount) || first.totalCount > maxRecords || !integer(first.totalPages) ||
      first.totalPages !== (first.totalCount === 0 ? first.totalPages : Math.ceil(first.totalCount / perPage)) ||
      (first.totalCount === 0 && ![0, 1].includes(first.totalPages)) || list.pages.length !== Math.max(1, first.totalPages)) return false;
  const ids = [];
  for (let index = 0; index < list.pages.length; index++) {
    const page = list.pages[index], expected = Math.min(perPage, Math.max(0, first.totalCount - index * perPage));
    if (!object(page) || page.page !== index + 1 || page.perPage !== perPage || page.totalCount !== first.totalCount ||
        page.totalPages !== first.totalPages || page.returnedCount !== expected || !Array.isArray(page.ids) ||
        page.ids.length !== expected || !page.ids.every(resourceId)) return false;
    ids.push(...page.ids);
  }
  return ids.length === first.totalCount && ids.length === list.records.length && new Set(ids).size === ids.length &&
    new Set(list.records.map(row => row.id)).size === list.records.length &&
    canonical(ids.sort()) === canonical(list.records.map(row => row.id).sort());
}
export function inventoryCoverage(receipt) {
  if (!object(receipt)) return {complete: false, stability: 'unknown'};
  const complete = ['before', 'after'].every(stage => ['previews', 'namespaces'].every(kind => completeList(receipt[stage]?.[kind], kind)));
  if (!complete) return {complete: false, stability: 'unknown'};
  const unchanged = ['previews', 'namespaces'].every(kind =>
    canonical([...receipt.before[kind].records].sort((a, b) => a.id.localeCompare(b.id))) ===
    canonical([...receipt.after[kind].records].sort((a, b) => a.id.localeCompare(b.id))));
  return {complete: true, stability: unchanged ? 'unchanged' : 'changed'};
}

export async function readBoundedJson(file) {
  const handle = await open(file, 'r');
  try {
    const stat = await handle.stat();
    if (!stat.isFile() || stat.size > previewLimits.inputBytes) fail('input-too-large-or-not-file');
    const chunks = []; let size = 0;
    while (true) {
      const buffer = Buffer.alloc(Math.min(65536, previewLimits.inputBytes + 1 - size));
      const {bytesRead} = await handle.read(buffer);
      if (!bytesRead) break;
      size += bytesRead;
      if (size > previewLimits.inputBytes) fail('input-too-large-or-not-file');
      chunks.push(buffer.subarray(0, bytesRead));
    }
    try { return JSON.parse(Buffer.concat(chunks, size).toString('utf8')); }
    catch { fail('invalid-input-json'); }
  } finally { await handle.close(); }
}
export async function writeReceipt(file, create) {
  await mkdir(dirname(file), {recursive: true});
  const handle = await open(file, 'wx', 0o600);
  try {
    const receipt = await create();
    await handle.writeFile(JSON.stringify(receipt, null, 2) + '\n');
    return receipt;
  } finally { await handle.close(); }
}
export function argumentPairs(args, allowed) {
  const options = {};
  for (let index = 0; index < args.length; index += 2) {
    const key = args[index], value = args[index + 1];
    if (!allowed.includes(key) || Object.hasOwn(options, key) || typeof value !== 'string' || !value || value.startsWith('--')) fail('invalid-options');
    options[key] = value;
  }
  return options;
}
export function publicError(error) {
  return error instanceof PreviewError ? error.code : error?.code === 'EEXIST' ? 'output-exists' : 'file-operation-failed';
}
