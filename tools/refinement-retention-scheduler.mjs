// tools/refinement-retention-scheduler.mjs — Trusted, idle-safe maintenance of the private evidence store.
// This is a local scheduler, not a hosted cleanup service or a source-tape deletion guarantee.
export function createReplayRetentionScheduler(store, {
  now = Date.now, setTimer = setTimeout, clearTimer = clearTimeout,
  maxPollMs = 60000, onFailure = () => {},
} = {}) {
  if (typeof store?.maintain !== 'function' || typeof now !== 'function' ||
      typeof setTimer !== 'function' || typeof clearTimer !== 'function' || typeof onFailure !== 'function' ||
      !Number.isSafeInteger(maxPollMs) || maxPollMs < 1 || maxPollMs > 60000) {
    throw Error('Invalid retention scheduler configuration');
  }
  let running = false, ready = false, timer = null, generation = 0, nextAt = null;
  let lastSeen = -1;
  function disarm() {
    generation++;
    const old = timer;
    timer = null;
    nextAt = null;
    if (old !== null) clearTimer(old);
  }
  function arm(at, delay) {
    const token = generation;
    timer = setTimer(() => {
      if (running && token === generation) refresh();
    }, delay);
    if (timer === null || timer === undefined) throw Error('Timer not scheduled');
    nextAt = at === null ? null : at + delay;
  }
  function reportFailure(code) {
    // Do not leak exception messages, consent digests, IDs or records into operational telemetry.
    try { onFailure(code); } catch { /* observer failure cannot authorize evidence use */ }
  }
  function refresh() {
    if (!running) return false;
    ready = false;
    let at = null;
    try {
      disarm();
      at = now();
      if (!Number.isSafeInteger(at) || at < 0 || at < lastSeen || at > Number.MAX_SAFE_INTEGER - maxPollMs) {
        throw Error('Retention clock invalid or regressed');
      }
      lastSeen = at;
      const result = store.maintain(at);
      const deadline = result?.nextExpiry;
      if (!Number.isSafeInteger(result?.deleted) || result.deleted < 0 ||
          (deadline !== null && (!Number.isSafeInteger(deadline) || deadline <= at))) {
        throw Error('Invalid maintenance result');
      }
      const delay = deadline === null ? maxPollMs : Math.min(maxPollMs, deadline - at);
      arm(at, delay);
      ready = true;
      return true;
    } catch {
      reportFailure('retention-maintenance-failed');
      try {
        disarm();
        arm(null, maxPollMs);
      } catch {
        reportFailure('retention-retry-unavailable');
      }
      return false;
    }
  }
  return {
    start() { running = true; return refresh(); },
    // Call immediately after every admitted row or withdrawal; polling covers idle stores and missed notifications.
    wake() { return refresh(); },
    stop() { running = false; ready = false; disarm(); },
    status() { return {running, ready, nextAt}; },
    // Evidence users must call this immediately before use and fail closed if maintenance is unavailable.
    requireReady() { if (!refresh()) throw Error('Retention maintenance unavailable'); },
  };
}
