// tools/capture-cloudflare-capacity.mjs
import {isAccountId as validId,isCount as integer,accountScope,readCredentials,readProviderJson,successfulEnvelope} from './capture-cloudflare-transport.mjs';
// Collect account-wide capacity without changing provider resources or assuming ownership.
const bad = reason => ({status: 'unverified', reason, count: null});

export async function observeNamespaceCapacity({env = process.env, fetchImpl = fetch,
  now = Date.now, pageSize = 100, maxPages = 100, timeoutMs = 10000, scanTimeoutMs = 30000} = {}) {
  const credentials=readCredentials(env);
  if(credentials.status==='unverified')return bad(credentials.reason);
  if (!integer(pageSize) || pageSize < 1 || pageSize > 100 || !integer(maxPages) || maxPages < 1 || maxPages > 100 || !integer(timeoutMs) || timeoutMs < 1 || timeoutMs > 30000 || !integer(scanTimeoutMs) || scanTimeoutMs < 1 || scanTimeoutMs > 60000) return bad('invalid-bounds');
  const scope = accountScope(credentials.account);
  const ids = new Set();
  const startedAt = now();
  let total, pages, perPage;
  const scanStart = performance.now();
  for (let page = 1; page <= maxPages; page++) {
    try {
      const remaining = Math.floor(scanTimeoutMs - (performance.now() - scanStart));
      if (remaining < 1) return bad('scan-timeout');
      const response=await readProviderJson('/workers/durable_objects/namespaces',{credentials,query:{page:String(page),per_page:String(pageSize)},fetchImpl,timeoutMs:Math.min(timeoutMs,remaining),maxBytes:1024*1024});
      if(response.status==='unverified')return bad(response.reason);
      const {body}=response;
      if(!successfulEnvelope(body))return bad('invalid-provider-envelope');
      const info = body.result_info, rows = body.result;
      if (!Array.isArray(rows) || !info || info.page !== page || !integer(info.total_count) || !integer(info.total_pages) || !integer(info.per_page) || info.per_page < 1 || info.per_page > pageSize || info.count !== rows.length || rows.length > info.per_page) return bad('invalid-pagination');
      if (page === 1) {
        total = info.total_count; pages = info.total_pages; perPage = info.per_page;
        if (pages !== Math.ceil(total / perPage) && !(total === 0 && pages === 1)) return bad('invalid-pagination');
        if (pages > maxPages) return bad('page-budget-exceeded');
      }
      if (total !== info.total_count || pages !== info.total_pages || perPage !== info.per_page || page > Math.max(1, pages)) return bad('inventory-changed');
      for (const row of rows) {
        if (!validId(row?.id) || ids.has(row.id.toLowerCase())) return bad('invalid-or-duplicate-namespace');
        ids.add(row.id.toLowerCase());
      }
      if (page === Math.max(1, pages)) {
        if (ids.size !== total) return bad('incomplete-inventory');
        if (performance.now() - scanStart > scanTimeoutMs) return bad('scan-timeout');
        const finishedAt = now();
        if (!integer(startedAt) || !integer(finishedAt) || finishedAt < startedAt) return bad('invalid-clock');
        return {status: 'observed', scope, count: ids.size, startedAt, finishedAt, pages: page,
          ownership: 'unverified', atomic: false};
      }
    } catch { return bad('request-or-response-failed'); }
  }
  return bad('page-budget-exceeded');
}

// An admission recommendation, not a distributed lock or provider enforcement.
export function assessPreviewCapacity({inventory, limit, newNamespaces, reserved, allocationVerified, reservationVerified,
  now = Date.now(), maxAgeMs = 120000, maxScanMs = 30000} = {}) {
  const hold = reason => ({decision: 'hold', reason});
  if (!inventory || inventory.status !== 'observed' || typeof inventory.scope !== 'string' || !/^[a-f0-9]{64}$/.test(inventory.scope) || !integer(inventory.count) || !integer(inventory.startedAt) || !integer(inventory.finishedAt) || !integer(now) || !integer(maxAgeMs) || !integer(maxScanMs) || inventory.finishedAt < inventory.startedAt || now < inventory.finishedAt || now - inventory.finishedAt > maxAgeMs || inventory.finishedAt - inventory.startedAt > maxScanMs) return hold('inventory-unverified-or-stale');
  // The effective account limit must come from independently verified provider evidence.
  if (!limit || limit.verified !== true || limit.scope !== inventory.scope || !integer(limit.value) || limit.value < 1 || !integer(limit.observedAt) || limit.observedAt > now || now - limit.observedAt > maxAgeMs) return hold('limit-unverified');
  if (allocationVerified !== true || reservationVerified !== true || !integer(newNamespaces) || !integer(reserved)) return hold('allocation-unverified');
  const projected = inventory.count + newNamespaces + reserved;
  if (!integer(projected)) return hold('invalid-projection');
  const result = {count: inventory.count, projected, limit: limit.value, free: limit.value - projected};
  if (projected > limit.value) return {...result, decision: 'hold', reason: 'insufficient-capacity'};
  if (newNamespaces > 0 && projected / limit.value >= 0.8) return {...result, decision: 'hold', reason: 'preview-capacity-reserve'};
  return {...result, decision: 'eligible', reason: projected / limit.value >= 0.7 ? 'capacity-warning' : 'within-budget'};
}
