// src/impact-tempo.js
// Optional wall-clock pacing for ordinary local singles. The match object,
// action ages, input leases and all network and replay clocks remain untouched.
export function createImpactTempo() {
  let game = null, lastTick = -1, start = -Infinity, length = 0, minimum = 1;
  function reset() {
    game = null;
    lastTick = -1;
    start = -Infinity;
  }
  function rate(match) {
    if (!match || match !== game || match.phase !== 'live') return 1;
    const age = match.tick - start;
    if (age < 0 || age >= length) return 1;
    // Spend two ticks on the contact, then ease out to the original cadence.
    const u = Math.max(0, (age - 1) / (length - 1));
    return minimum + (1 - minimum) * u*u*(3 - 2*u);
  }
  function observe(match) {
    if (game !== match || match.tick < lastTick) reset();
    game = match;
    lastTick = match.tick;
    // Contacts in a chain share one accent. A miss, block, stale event
    // or unconfirmed wind-up must never slow the next action.
    if (match.tick - start >= 45) {
      const hit = match.events.findLast(e => e.t === match.tick && e.outcome === 'hit' &&
        (e.type === 'throw' || e.type === 'signature' ||
         ['punch','kick'].includes(e.type) && (e.counter || e.pressure >= 2 || e.impulse >= .7)));
      if (hit) {
        const heavy = hit.type === 'throw' || hit.type === 'signature';
        start = match.tick;
        minimum = heavy ? .35 : .55;
        length = heavy ? 12 : 8;
      }
    }
    return rate(match);
  }
  return {reset, rate, observe};
}

export function allowImpactTempo(match, settings, tuning, pace, replay, network, practice) {
  return settings.impactSlowMotion === true && !settings.reduced && !network && !replay && !practice &&
    match?.version === 39 && match.options.mode === 'singles' && match.phase === 'live' &&
    pace === 1 && tuning.speed === 1 && tuning.hands === 1 && !tuning.hold && !tuning.slam;
}
