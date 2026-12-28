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
  function readClock() {
    const at = now();
    if (!Number.isSafeInteger(at) || at < 0 || at < lastSeen || at > Number.MAX_SAFE_INTEGER - maxPollMs) {
      throw Error('Retention clock invalid or regressed');
    }
    lastSeen = at;
    return at;
  }
  function refresh() {
    if (!running) return false;
    ready = false;
    let retryDelay = maxPollMs;
    try {
      disarm();
      let at = readClock();
      // Maintenance itself consumes wall time. Recheck before authorizing use;
      // bound catch-up so a slow or pathological store cannot spin forever.
      for (let pass = 0; pass < 3; pass++) {
        const result = store.maintain(at);
        const deadline = result?.nextExpiry;
        if (!Number.isSafeInteger(result?.deleted) || result.deleted < 0 ||
            (deadline !== null && (!Number.isSafeInteger(deadline) || deadline <= at))) {
          throw Error('Invalid maintenance result');
        }
        const completedAt = readClock();
        if (deadline !== null && deadline <= completedAt) {
          at = completedAt;
          retryDelay = Math.min(maxPollMs, 1000);
          continue;
        }
        const delay = deadline === null ? maxPollMs : Math.min(maxPollMs, deadline - completedAt);
        arm(completedAt, delay);
        // Registration may consume time before the timer is actually armed.
        // Bound its latest nominal due time using the post-registration clock;
        // do not authorize a timer that could miss the original expiry.
        const armedAt = readClock();
        const latestDue = armedAt + delay;
        if (deadline !== null && latestDue > deadline) {
          disarm();
          at = armedAt;
          retryDelay = Math.min(maxPollMs, 1000, Math.max(1, deadline - armedAt));
          continue;
        }
        nextAt = latestDue;
        ready = true;
        return true;
      }
      throw Error('Retention maintenance could not catch up');
    } catch {
      reportFailure('retention-maintenance-failed');
      try {
        disarm();
        if (running) arm(null, retryDelay);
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
