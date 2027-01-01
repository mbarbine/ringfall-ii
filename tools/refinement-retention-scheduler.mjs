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
  let lastSeen = -1, refreshing = false, timerConsumed = false, knownDeadline = null;
  let clockRecoveryAttempted = false;
  function disarm() {
    generation++;
    const old = timer;
    timer = null;
    nextAt = null;
    if (old !== null) clearTimer(old);
  }
  function arm(at, delay, replace = false) {
    const previousGeneration = generation, previous = timer;
    const token = replace ? previousGeneration + 1 : previousGeneration;
    let installed = false, consumed = false;
    if (!replace) timerConsumed = false;
    const handle = setTimer(() => {
      // Until registration succeeds, a new callback must not invalidate the fallback.
      if (!installed) { consumed = true; return; }
      if (!running || token !== generation) return;
      if (refreshing) { timerConsumed = true; return; }
      refresh();
    }, delay);
    if (handle === null || handle === undefined) throw Error('Timer not scheduled');
    if (!running || previousGeneration !== generation) { clearTimer(handle); return false; }
    if (consumed) {
      if (!replace) timerConsumed = true;
      clearTimer(handle);
      throw Error('Timer consumed during registration');
    }
    if (replace) generation = token;
    timer = handle;
    nextAt = at === null ? null : at + delay;
    installed = true;
    timerConsumed = false;
    // Commit the replacement before retiring the previous timer. A failed
    // registration leaves the previously scheduled callback live.
    if (replace && previous !== null) clearTimer(previous);
    return true;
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
    clockRecoveryAttempted = false;
    return at;
  }
  function refresh() {
    if (!running || refreshing) return false;
    refreshing = true;
    timerConsumed = false;
    ready = false;
    let retryDelay = maxPollMs;
    try {
      disarm();
      if (!running) return false;
      let at = readClock();
      if (!running) return false;
      // Maintenance itself consumes wall time. Recheck before authorizing use;
      // bound catch-up so a slow or pathological store cannot spin forever.
      for (let pass = 0; pass < 3; pass++) {
        if (!running) return false;
        const result = store.maintain(at);
        if (!running) return false;
        const deadline = result?.nextExpiry;
        if (!Number.isSafeInteger(result?.deleted) || result.deleted < 0 ||
            (deadline !== null && (!Number.isSafeInteger(deadline) || deadline <= at))) {
          throw Error('Invalid maintenance result');
        }
        // Keep the last validated cutoff even if later maintenance or registration fails.
        knownDeadline = deadline;
        const completedAt = readClock();
        if (!running) return false;
        if (deadline !== null && deadline <= completedAt) {
          at = completedAt;
          retryDelay = Math.min(maxPollMs, 1000);
          continue;
        }
        const delay = deadline === null ? maxPollMs : Math.min(maxPollMs, deadline - completedAt);
        if (!arm(completedAt, delay)) return false;
        // Registration may consume time before the timer is actually armed.
        // Bound its latest nominal due time using the post-registration clock;
        // do not authorize a timer that could miss the original expiry.
        const armedAt = readClock();
        if (!running) return false;
        if (timerConsumed) throw Error('Timer consumed during readiness check');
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
      if (!running) return false;
      if (timerConsumed) retryDelay = 1;
      reportFailure('retention-maintenance-failed');
      try {
        // disarm invalidates the generation before physical cancellation. A
        // cancellation error must not prevent registration of a viable retry.
        try { disarm(); } catch { /* obsolete callback remains unauthorized */ }
        let retryAt;
        if (running && knownDeadline !== null) {
          // An early failed wake must not replace a known expiry with a later idle poll.
          // A due cutoff gets a bounded short retry rather than a busy loop.
          try { retryAt = readClock(); } catch { /* clock unavailable: retry conservatively */ }
          if (retryAt === undefined && lastSeen < knownDeadline && !clockRecoveryAttempted) {
            // The last trusted cutoff may be imminent. Try once promptly, then
            // back off on a sustained clock outage rather than spinning.
            clockRecoveryAttempted = true;
            retryDelay = 1;
          } else {
            retryDelay = Math.min(retryDelay, retryAt === undefined || knownDeadline <= retryAt ? 1000 : knownDeadline - retryAt);
          }
        }
        let armed = false;
        if (running) {
          try { armed = arm(null, retryDelay); }
          catch {
            // No viable first retry exists. Attempt one bounded replacement,
            // accounting for time spent in the failed registration.
            if (!running) return false;
            if (knownDeadline !== null) {
              try { retryAt = readClock(); } catch { retryAt = undefined; }
              retryDelay = Math.min(retryDelay, retryAt === undefined || knownDeadline <= retryAt ? 1000 : knownDeadline - retryAt);
            }
            if (running) armed = arm(null, retryDelay);
          }
        }
        if (armed && retryAt !== undefined && retryAt < knownDeadline) {
          // Retry registration can consume the remaining retention window too.
          // Make at most one corrective registration; never replace an already
          // overdue wake with another full delay. Readiness remains false.
          let armedAt;
          try { armedAt = readClock(); } catch { /* preserve the existing retry */ }
          if (running && timerConsumed) {
            try { disarm(); } catch { /* obsolete callback remains unauthorized */ }
            if (running) arm(null, 1);
          } else if (running && armedAt !== undefined && armedAt + retryDelay > knownDeadline &&
              armedAt + (armedAt - retryAt) + 1 <= knownDeadline) {
            try { arm(null, 1, true); }
            catch {
              // If the fallback fired during the attempted replacement, it
              // cannot service the retry; make one bounded recovery attempt.
              if (running && timerConsumed) {
                try { disarm(); } catch { /* obsolete callback remains unauthorized */ }
                if (running) arm(null, 1);
              }
            }
          }
        }
      } catch {
        reportFailure('retention-retry-unavailable');
      }
      return false;
    } finally {
      refreshing = false;
    }
  }
  return {
    start() { if (refreshing) return false; running = true; return refresh(); },
    // Call immediately after every admitted row or withdrawal; polling covers idle stores and missed notifications.
    wake() { return refresh(); },
    stop() { running = false; ready = false; disarm(); },
    status() { return {running, ready, nextAt}; },
    // Evidence users must call this immediately before use and fail closed if maintenance is unavailable.
    requireReady() { if (!refresh()) throw Error('Retention maintenance unavailable'); },
  };
}
