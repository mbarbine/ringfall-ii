// edge/media-cache-budget.js
// Whole-response cloning is optional. Large media and byte ranges remain streamed.
export const maxWholeMediaCacheBytes = 8 * 1024 * 1024;
export function mayCacheWholeMedia(size, method, range, conditional) {
  return method === 'GET' && !range && !conditional && Number.isSafeInteger(size) && size > 0 && size <= maxWholeMediaCacheBytes;
}

// V2 is opt-in. Configuration can reduce the conservative isolate budget,
// including to zero; it cannot raise these hard ceilings.
export const maxMediaFillSlots = 2;
export const maxMediaFillBytes = 2 * maxWholeMediaCacheBytes;
export const mediaCacheV2Enabled = env => env?.FRWF_MEDIA_CACHE_V2 === '1';
function limit(raw, maximum) {
  if (typeof raw !== 'string' || !/^\d{1,12}$/.test(raw)) return maximum;
  const value = Number(raw);
  return Number.isSafeInteger(value) ? Math.min(value, maximum) : maximum;
}
export function mediaFillLimits(env) {
  return { slots: limit(env?.FRWF_MEDIA_CACHE_FILL_SLOTS, maxMediaFillSlots),
    bytes: limit(env?.FRWF_MEDIA_CACHE_FILL_BYTES, maxMediaFillBytes) };
}

// Share counters only across requests in this isolate, never streams,
// promises, storage bindings or request-scoped I/O. Every caller gets its
// own idempotent release function. These are admission bounds, not RSS.
export function createMediaFillBudget() {
  let slots = 0, bytes = 0;
  return {
    reserve(size, env) {
      const bounds = mediaFillLimits(env);
      if (!Number.isSafeInteger(size) || size <= 0 || slots >= bounds.slots || size > bounds.bytes - bytes) return null;
      slots++; bytes += size;
      let released = false;
      return () => { if (!released) { released = true; slots--; bytes -= size; } };
    },
  };
}
