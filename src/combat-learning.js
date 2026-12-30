// src/combat-learning.js — Bounded local outcome learning, pinned per match.
import { resolvedStrikeFamily } from "./motion-observer.js";

export const combatLearningPolicy = "brain-v2-learning";
export const combatLearningStorageKey = "combat-learning-v1";
const SOURCE = "local-match-outcomes";
const FAMILIES = ["punch", "kick"];
const OUTCOMES = ["hit", "block", "miss"];
const MAX_BOUTS = 16, MAX_SAMPLES = 64, WINDOW = 1200;
const object = value => value !== null && typeof value === "object" && !Array.isArray(value);
const integer = (value, max) => Number.isSafeInteger(value) && value >= 0 && value <= max;
const blank = () => ({ hit: 0, block: 0, miss: 0 });
const count = stats => stats.hit + stats.block + stats.miss;
const round = value => Math.round(value * 10000) / 10000;
const validId = id => typeof id === "string" && id.length > 0 && id.length <= 96;
const tier = value => ["rookie", "normal", "hard"].includes(value) ? value : "normal";

function stats(value, limit, whole = false) {
  if (!object(value) || Object.keys(value).length !== OUTCOMES.length ||
      OUTCOMES.some(key => !Object.hasOwn(value, key) || !Number.isFinite(value[key]) ||
        value[key] < 0 || value[key] > limit || whole && !Number.isInteger(value[key]))) return null;
  return Object.fromEntries(OUTCOMES.map(key => [key, value[key]]));
}

// Only outcome counters can enter authority. Imported or corrupt records cannot
// add stat modifiers, callbacks, unbounded history or mutable shared references.
export function normalizeCombatLearning(value, ids) {
  const result = { schema: 1, source: SOURCE, entries: [] };
  if (!object(value) || value.schema !== 1 || value.source !== SOURCE ||
      !Array.isArray(value.entries) || value.entries.length > 4 || !Array.isArray(ids)) return result;
  const seen = new Set();
  for (const entry of value.entries) {
    if (!object(entry) || !integer(entry.slot, 3) || seen.has(entry.slot) ||
        ids[entry.slot] !== entry.id || !validId(entry.id) || !integer(entry.bouts, MAX_BOUTS)) continue;
    const punch = stats(entry.punch, 12), kick = stats(entry.kick, 12);
    if (!punch || !kick || count(punch) > 12.0001 || count(kick) > 12.0001) continue;
    seen.add(entry.slot);
    result.entries.push({ slot: entry.slot, id: entry.id, bouts: entry.bouts, punch, kick });
  }
  result.entries.sort((a, b) => a.slot - b.slot);
  return result;
}

function strikeEvent(event) {
  return object(event) && integer(event.n, Number.MAX_SAFE_INTEGER) && event.n > 0 &&
    integer(event.t, Number.MAX_SAFE_INTEGER) && FAMILIES.includes(event.type) &&
    OUTCOMES.includes(event.outcome) && typeof event.move === "string" &&
    integer(event.attacker, 3);
}

// The brain reads resolved events only after its existing reaction delay. Its
// bounded window survives the authority's 24-event tail without reading inputs.
export function observeCpuLearning(match, fighter, delay) {
  if (match.options.cpuPolicy !== combatLearningPolicy || !fighter.cpuBrain) return null;
  const state = fighter.cpuBrain.learning ??= { last: 0, tick: match.tick, samples: [], adjustments: 0, lastChoice: null };
  if (!Number.isFinite(delay) || delay < 0 || match.tick < state.tick) return null;
  state.tick = match.tick;
  const cutoff = match.tick - delay, floor = cutoff - WINDOW;
  for (const event of match.events) {
    if (!integer(event.n, Number.MAX_SAFE_INTEGER) || event.n <= state.last ||
        !integer(event.t, Number.MAX_SAFE_INTEGER) || event.t > cutoff) continue;
    state.last = event.n;
    if (!strikeEvent(event) || event.attacker !== fighter.slot || event.t < floor) continue;
    state.samples.push({ n: event.n, t: event.t, family: event.type, outcome: event.outcome });
    if (state.samples.length > MAX_SAMPLES) state.samples.shift();
  }
  while (state.samples.length && state.samples[0].t < floor) state.samples.shift();
  return state;
}

function evidence(match, fighter, state) {
  const totals = { punch: blank(), kick: blank() };
  const prior = match.options.cpuLearning?.entries?.find(entry => entry.slot === fighter.slot && entry.id === fighter.id);
  // Earlier bouts fade during this match as actual current exchanges arrive.
  const priorWeight = 2 ** (-match.tick / 1800);
  for (const family of FAMILIES) for (const outcome of OUTCOMES)
    totals[family][outcome] = (prior?.[family]?.[outcome] ?? 0) * priorWeight;
  for (const event of state.samples)
    totals[event.family][event.outcome] += 2 ** (-(match.tick - event.t) / 600);
  return totals;
}

// This is a bounded choice between two existing legal proposals. The caller
// retains action-onset, stamina, range, reaction and context gates.
export function learnedStrikeChoice(match, fighter, proposed, state, draw, adaptation = 1) {
  if (!state || !FAMILIES.includes(proposed) || !Number.isFinite(draw) || draw < 0 || draw >= 1) return null;
  const totals = evidence(match, fighter, state);
  const pn = count(totals.punch), kn = count(totals.kick);
  if (pn < 2 || kn < 2 || pn + kn < 6) return null;
  const utility = row => (row.hit + row.block * .15 + 1) / (count(row) + 2);
  const gap = utility(totals.kick) - utility(totals.punch);
  const preferred = gap > 0 ? "kick" : "punch";
  const chance = Math.min(.24, Math.abs(gap) * .5) * Math.max(0, Math.min(1, adaptation));
  if (preferred === proposed || Math.abs(gap) < .15 || draw >= chance) return null;
  state.adjustments = Math.min(10000, state.adjustments + 1);
  state.lastChoice = { tick: match.tick, from: proposed, to: preferred };
  return preferred;
}

function readHistory(value) {
  const history = { schema: 1, episodes: [] };
  if (!object(value) || value.schema !== 1 || !Array.isArray(value.episodes)) return history;
  for (const row of value.episodes.slice(-MAX_BOUTS)) {
    if (!object(row) || !validId(row.id) || tier(row.difficulty) !== row.difficulty) continue;
    const punch = stats(row.punch, 4096, true), kick = stats(row.kick, 4096, true);
    if (!punch || !kick || count(punch) + count(kick) === 0) continue;
    history.episodes.push({ id: row.id, difficulty: row.difficulty, punch, kick });
  }
  return history;
}

function snapshot(history, options) {
  const entries = [];
  for (let slot = 1; slot < options.ids.length; slot++) {
    const id = options.ids[slot], punch = blank(), kick = blank();
    let bouts = 0;
    for (let i = history.episodes.length - 1; i >= 0; i--) {
      const row = history.episodes[i];
      if (row.id !== id || row.difficulty !== tier(options.difficulty)) continue;
      const weight = .8 ** bouts++;
      for (const family of FAMILIES) for (const outcome of OUTCOMES)
        (family === "punch" ? punch : kick)[outcome] += row[family][outcome] * weight;
    }
    for (const family of [punch, kick]) {
      const scale = Math.min(1, 12 / Math.max(1, count(family)));
      for (const key of OUTCOMES) family[key] = round(family[key] * scale);
    }
    if (bouts) entries.push({ slot, id, bouts, punch, kick });
  }
  return normalizeCombatLearning({ schema: 1, source: SOURCE, entries }, options.ids);
}

const eligible = (options, context = {}) => options?.mode === "singles" &&
  Array.isArray(options.ids) && options.ids.length === 2 && options.ids.every(validId) &&
  !context.replay && !context.online && !context.branch && !context.practice && !context.recorded;

// Browser host adapter. No telemetry leaves the device; only completed local
// bouts update this bounded history. Replays pin their original policy/snapshot.
export function createLocalCombatLearning({ read = () => null, write = null, enabled = true } = {}) {
  let history, persistence = typeof write === "function" ? "local" : "memory-only", active = null;
  try { history = readHistory(read()); } catch { history = readHistory(null); persistence = "memory-only"; }
  const persist = () => {
    if (typeof write !== "function") { persistence = "memory-only"; return; }
    try { persistence = write(structuredClone(history)) === false ? "memory-only" : "local"; }
    catch { persistence = "memory-only"; }
  };
  const observe = match => {
    if (!active || active.match !== match || active.done) return;
    for (const event of match.events) {
      if (!integer(event.n, Number.MAX_SAFE_INTEGER) || event.n <= active.last) continue;
      active.last = event.n;
      if (!integer(event.t, match.tick) || event.attacker !== active.cpuSlot) continue;
      const family = resolvedStrikeFamily(event, match.players[event.attacker]);
      if (!family) continue;
      // Keep the v1 storage shape and the replay-pinned in-bout policy.
      const outcome = ["short", "evade"].includes(event.outcome) ? "miss" : event.outcome;
      const row = active[family];
      row[outcome] = Math.min(4096, row[outcome] + 1);
    }
  };
  const status = (match = active?.match) => {
    const current = active?.match === match ? active : null;
    const priorBouts = match?.options.cpuLearning?.entries?.reduce((n, row) => n + row.bouts, 0) ?? 0;
    const observed = current ? count(current.punch) + count(current.kick) : 0;
    const adjustments = match?.players.reduce((n, f) => n + (f.cpuBrain?.learning?.adjustments ?? 0), 0) ?? 0;
    const learningCard = !!current;
    const pinnedLearning = match?.options.cpuPolicy === combatLearningPolicy;
    return { enabled, active: learningCard && !current.done, priorBouts, observed, adjustments, persistence,
      label: !learningCard ? pinnedLearning ? "Recorded CPU choices · history unchanged" : "CPU learning inactive for this card" : current.done
        ? current.saved ? "Local CPU learning updated" : "No resolved CPU strikes to learn from"
        : "CPU learning · " + observed + " resolved strikes",
      detail: !learningCard ? pinnedLearning ? "This bout uses its saved learning snapshot without updating local history."
        : "This card keeps its recorded or mode-specific CPU policy."
        : (current.done && current.saved ? observed + " resolved strikes added to future bouts; this replay stays pinned."
          : priorBouts + " earlier local bouts pinned · " + adjustments + " learned punch/kick choices") +
          (persistence === "memory-only" ? " · This session only" : "") +
          (!enabled ? " · Learning off for new bouts" : "") };
  };
  return {
    prepare(options, context = {}) {
      if (!eligible(options, context) || options.cpuPolicy === "classic") return options;
      if (!enabled) {
        const { cpuLearning, ...card } = options;
        return { ...card, cpuPolicy: "brain-v1" };
      }
      return { ...options, cpuPolicy: combatLearningPolicy, cpuLearning: snapshot(history, options) };
    },
    start(match, context = {}) {
      active = null;
      const humans = context.humanSlots;
      if (eligible(match?.options, context) && match.version === 39 &&
          match.options.cpuPolicy === combatLearningPolicy && match.tick === 0 &&
          Array.isArray(humans) && humans.length === 1 && humans[0] === 0)
        active = { match, cpuSlot: 1, last: 0, done: false, saved: false, punch: blank(), kick: blank() };
      return status(match);
    },
    observe,
    finish(match) {
      if (!active || active.match !== match || active.done || match.phase !== "result" || !match.result) return status(match);
      observe(match);
      active.done = true;
      if (count(active.punch) + count(active.kick)) {
        history.episodes.push({ id: match.players[active.cpuSlot].id, difficulty: tier(match.options.difficulty),
          punch: { ...active.punch }, kick: { ...active.kick } });
        history.episodes = history.episodes.slice(-MAX_BOUTS);
        active.saved = true;
        persist();
      }
      return status(match);
    },
    status,
    setEnabled(value) { enabled = value === true; return enabled; },
    clear() { history = readHistory(null); persist(); return status(); },
  };
}
