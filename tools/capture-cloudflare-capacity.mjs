// tools/capture-cloudflare-capacity.mjs
import {createHash} from 'node:crypto';
// Collect account-wide capacity without changing provider resources or assuming ownership.
const api = 'https://api.cloudflare.com/client/v4';
const integer = n => Number.isSafeInteger(n) && n >= 0;
const validId = x => typeof x === 'string' && /^[a-f0-9]{32}$/i.test(x);
const bad = reason => ({status: 'unverified', reason, count: null});

export async function observeNamespaceCapacity({env = process.env, fetchImpl = fetch,
  now = Date.now, pageSize = 100, maxPages = 100, timeoutMs = 10000, scanTimeoutMs = 30000} = {}) {
  const account = env.CLOUDFLARE_ACCOUNT_ID, token = env.CLOUDFLARE_API_TOKEN;
  if (!account || !token) return bad('missing-credentials');
  if (!validId(account) || typeof token !== 'string' || !/^[\x21-\x7e]{1,512}$/.test(token)) return bad('invalid-credentials');
  if (!integer(pageSize) || pageSize < 1 || pageSize > 100 || !integer(maxPages) || maxPages < 1 || maxPages > 100 || !integer(timeoutMs) || timeoutMs < 1 || timeoutMs > 30000 || !integer(scanTimeoutMs) || scanTimeoutMs < 1 || scanTimeoutMs > 60000) return bad('invalid-bounds');
  const scope = createHash('sha256').update(account.toLowerCase()).digest('hex');
  const ids = new Set();
  const startedAt = now();
  let total, pages, perPage;
  const scanStart = performance.now();
  for (let page = 1; page <= maxPages; page++) {
    try {
      const remaining = Math.floor(scanTimeoutMs - (performance.now() - scanStart));
      if (remaining < 1) return bad('scan-timeout');
      const url = new URL(`${api}/accounts/${account}/workers/durable_objects/namespaces`);
      url.search = new URLSearchParams({page: String(page), per_page: String(pageSize)});
      const response = await fetchImpl(url, {method: 'GET', redirect: 'error', credentials: 'omit', signal: AbortSignal.timeout(Math.min(timeoutMs, remaining)), headers: {Authorization: `Bearer ${token}`, Accept: 'application/json'}});
      if (!response.ok) return bad(`http-${response.status}`);
      const reader = response.body?.getReader();
      if (!reader) return bad('invalid-response');
      let size = 0; const chunks = [];
      try {
        while (true) {
          const {done, value} = await reader.read();
          if (done) break;
          size += value.byteLength;
          if (size > 1024 * 1024) { await reader.cancel(); return bad('response-too-large'); }
          chunks.push(value);
        }
      } finally { reader.releaseLock(); }
      const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      const info = body.result_info, rows = body.result;
      if (body.success !== true || !Array.isArray(rows) || !info || info.page !== page || !integer(info.total_count) || !integer(info.total_pages) || !integer(info.per_page) || info.per_page < 1 || info.per_page > pageSize || info.count !== rows.length || rows.length > info.per_page) return bad('invalid-pagination');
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
