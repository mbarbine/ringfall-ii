// src/motion-observer.js
// The offline observer and on-device outcome prior share strike attribution.
// Only the original v2 learner runs inside the authority.
const strikeFamilies = ['punch', 'kick'];
const outcomes = ['hit', 'block', 'miss', 'short', 'evade'];
const validSeat = slot => slot === 0 || slot === 1;

export function resolvedStrikeFamily(event, fighter) {
  if (!validSeat(event.attacker) || event.defender !== 1 - event.attacker ||
      typeof event.move !== 'string' || !event.move || !outcomes.includes(event.outcome)) return null;
  if (strikeFamilies.includes(event.type)) return event.type;
  // Guard events credit the defender. An unrelated miss (prop, grab, etc.)
  // cannot borrow a later action's strike key.
  if (!(event.type === 'miss' && ['miss', 'short', 'evade'].includes(event.outcome) ||
        ['block', 'parry'].includes(event.type) && event.outcome === 'block')) return null;
  if (fighter?.slot !== event.attacker || fighter.mode !== 'attack' || fighter.action !== event.move ||
      fighter.target !== event.defender || !(fighter.actionStartedAt <= event.t)) return null;
  return fighter.strikeKey === 'P' ? 'punch' : fighter.strikeKey === 'K' ? 'kick' : null;
}

function sample(match, previous) {
  const [a,b] = match.players;
  const rangeM = Math.hypot(a.x - b.x, a.z - b.z);
  if (!Number.isFinite(rangeM)) throw Error('Invalid Motion Lab coordinates');
  return { tick: match.tick, rangeM, closingMps: previous ? (previous.rangeM - rangeM) * 60 : null,
    players: match.players.map(({slot, mode, action, actionStartedAt, target, strikeKey, guard}) =>
      ({slot, mode, action, actionStartedAt, target, strikeKey, guard: !!guard})) };
}

function resolution(event, before) {
  const reversal = event.type === 'reversal';
  const attacker = reversal ? event.slot : event.attacker;
  const defender = reversal ? event.target : event.defender;
  if (!validSeat(attacker) || defender !== 1 - attacker ||
      !reversal && !outcomes.includes(event.outcome)) return null;
  const strike = resolvedStrikeFamily(event, before.players[attacker]);
  const family = strike ?? (reversal ? 'reversal' : event.type === 'throw' ? 'throw' : 'other');
  return {serial:event.n, tick:event.t, family, attacker, defender,
    move:event.move ?? null, zone:event.zone ?? null,
    outcome:reversal ? 'reversal' : event.type === 'parry' ? 'parry' : event.outcome,
    rangeM:before.rangeM, closingMps:before.closingMps,
    startTick:null, recoveryTick:null, defenderReadyTick:null};
}

// Observe consecutive states of a single fresh authority. Only exchange rows
// in the requested interval are kept. A late recovery can follow the window.
export function createMotionObserver(game, {start = 0, end = Infinity} = {}) {
  if (game?.version !== 39 || game.options?.mode !== 'singles' || game.tick !== 0 ||
      game.players.length !== 2 || game.players.some((p,i) => p.slot !== i))
    throw Error('Motion Lab requires a fresh rules-39 singles match');
  let before = sample(game), serial = game.serial, grip = null;
  const attacks = [null,null], waiting = [[],[]], rows = [];

  function observe(match) {
    if (match !== game || match.tick !== before.tick + 1) throw Error('Motion Lab tick gap or changed match');
    const after = sample(match, before);
    for (const event of match.events) {
      if (event.n <= serial) continue;
      if (event.n !== serial + 1 || event.t !== match.tick) throw Error('Motion Lab event gap');
      serial = event.n;
      if (event.type === 'grip') grip = {tick:event.t, owner:event.slot};
      const row = resolution(event, before);
      if (!row) continue;
      const attack = attacks[row.attacker];
      if (row.family === 'throw' || row.family === 'reversal') {
        const owner = row.family === 'throw' ? row.attacker : row.defender;
        if (grip?.owner === owner) row.startTick = grip.tick;
        grip = row.family === 'reversal' ? {tick:event.t, owner:row.attacker} : null;
      } else if (attack && attack.move === row.move && attack.target === row.defender &&
                 before.players[row.attacker].actionStartedAt === attack.tick) {
        row.startTick = attack.tick;
        row.opening = attack.opening;
      }
      if (row.tick < start || row.tick > end) continue;
      rows.push(row);
      waiting[row.attacker].push(row);
      waiting[row.defender].push(row);
    }
    if (serial !== match.serial) throw Error('Motion Lab event history incomplete');
    for (const p of after.players) {
      if (p.mode === 'ready' && !match.players[p.slot].eliminated) {
        for (const row of waiting[p.slot])
          row[row.attacker === p.slot ? 'recoveryTick' : 'defenderReadyTick'] = match.tick;
        waiting[p.slot].length = 0;
        grip = null;
      }
      if (p.mode !== 'attack') attacks[p.slot] = null;
      else if (p.actionStartedAt === match.tick && p.target === 1 - p.slot) {
        // Predictors are frozen *before* commitment. Even the first tick of
        // wind-up could disclose the defender's response to a proposed strike.
        attacks[p.slot] = {tick:match.tick, move:p.action, target:p.target,
          opening:{tick:before.tick, family:p.strikeKey === 'P' ? 'punch' : p.strikeKey === 'K' ? 'kick' : null,
            rangeM:before.rangeM, closingMps:before.closingMps,
            guarding:before.players[p.target].guard}};
      }
    }
    before = after;
  }
  return Object.freeze({observe, rows:() => structuredClone(rows)});
}
