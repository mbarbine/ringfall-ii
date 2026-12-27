// src/match-telemetry.js
// One record per finished match (docs/ai-combat-pass.md). The match
// authority keeps only the last 24 events, so records are accumulated
// incrementally: a host calls observeMatch after each step (the
// card-lab pattern) and finishMatchRecord at the result. The record
// holds aggregate counters and histograms only — no inputs, no
// free-text player data, no identifiers. The balance harness emits
// this exact schema. Schema compatibility does not establish provenance:
// public client records remain separate from scheduled evaluation evidence.
import { archetypeOf } from "./cpu-personalities.js";
import { mergeProxyTier } from "./proxy-evidence.js";

export const TELEMETRY_SCHEMA = "frwf2.match-telemetry";
export const TELEMETRY_VERSION = 1;
const BUCKET = 600; // 10 seconds at 60 Hz

const blankStats = () => ({
  attempts: {}, hits: {}, blocks: {}, counters: 0, parries: 0,
  env: 0, taunts: 0, signatures: 0, dives: 0, landed: 0,
});

export function createMatchTelemetry() {
  return { last: 0, fighters: new Map(), buckets: new Map() };
}

function statsFor(t, slot) {
  if (!t.fighters.has(slot))
    t.fighters.set(slot, { stats: blankStats(), sequence: [] });
  return t.fighters.get(slot);
}

export function observeMatch(t, m) {
  for (const e of m.events) {
    if (e.n <= t.last) continue;
    t.last = Math.max(t.last, e.n);
    const atkSlot = e.attacker ?? e.slot;
    const atk = atkSlot != null ? statsFor(t, atkSlot) : null;
    const def = e.defender != null ? statsFor(t, e.defender) : null;
    if (e.type === "taunt" && atk) atk.stats.taunts++;
    if (e.type === "signature" && atk) atk.stats.signatures++;
    if (e.type === "dive-hit" && atk) atk.stats.dives++;
    if (e.type === "parry" && def) def.stats.parries++;
    if (atk && (e.moveId?.startsWith("env_") || e.move?.startsWith("env_") ||
        e.type === "prop")) atk.stats.env++;
    if (!atk || typeof e.move !== "string" ||
        !["hit", "block", "miss"].includes(e.outcome)) continue;
    atk.stats.attempts[e.move] = (atk.stats.attempts[e.move] ?? 0) + 1;
    if (e.outcome === "hit") {
      atk.stats.hits[e.move] = (atk.stats.hits[e.move] ?? 0) + 1;
      atk.stats.landed++;
      atk.sequence.push(e.move);
      if (e.counter) atk.stats.counters++;
      const b = Math.floor(e.t / BUCKET);
      t.buckets.set(b, (t.buckets.get(b) ?? 0) + 1);
    }
    if (e.outcome === "block" && def)
      def.stats.blocks[e.move] = (def.stats.blocks[e.move] ?? 0) + 1;
  }
  return t;
}

function repetition(sequence) {
  if (!sequence.length) return { topShare: 0, longestRun: 0 };
  const counts = new Map();
  let longest = 1, run = 1;
  for (let i = 0; i < sequence.length; i++) {
    counts.set(sequence[i], (counts.get(sequence[i]) ?? 0) + 1);
    if (i && sequence[i] === sequence[i - 1]) { run++; longest = Math.max(longest, run); }
    else run = 1;
  }
  return { topShare: Math.max(...counts.values()) / sequence.length, longestRun: longest };
}

// controls: optional per-slot "cpu" | "human" | "proxy" labels from the
// host (harness / Fight Lab know their seats; default is all CPU).
export function finishMatchRecord(t, m, controls = null) {
  observeMatch(t, m);
  const fighters = m.players.map((f, i) => {
    const seen = t.fighters.get(f.slot) ?? { stats: blankStats(), sequence: [] };
    return {
      slot: f.slot, id: f.id, archetype: archetypeOf(f.id).key,
      control: controls?.[i] ?? "cpu", stats: seen.stats,
      repetition: repetition(seen.sequence),
    };
  });
  const timeline = [...t.buckets.entries()].sort((a, b) => a[0] - b[0])
    .map(([bucket, hits]) => ({ bucket, hits }));
  return {
    schema: TELEMETRY_SCHEMA, v: TELEMETRY_VERSION,
    seed: m.options.seed, rules: m.version,
    cpuPolicy: m.options.cpuPolicy ?? "classic",
    difficulty: m.options.difficulty ?? "normal",
    difficultyTable: m.options.difficultyTable ?? null,
    venue: m.options.venue, mode: m.options.mode, format: m.options.format,
    lengthTicks: m.result?.tick ?? m.tick,
    result: m.result
      ? { winner: m.result.winner, winnerId: m.options.ids[m.result.winner] ?? null,
          method: m.result.method }
      : null,
    timeline,
    fighters,
  };
}

// Convenience for hosts that only hold a finished match: observes the
// events the authority still retains (its bounded tail window). Hosts
// that step the match should use the incremental observer instead.
export function buildMatchRecord(m, controls = null) {
  return finishMatchRecord(createMatchTelemetry(), m, controls);
}

export function createTelemetryAggregate() {
  return { schema: TELEMETRY_SCHEMA, v: TELEMETRY_VERSION, matches: 0,
    ticks: 0, byTier: {}, byArchetype: {}, proxy: { matches: 0, proxyWins: 0 } };
}

// Sum one aggregate into another (Fight Lab rotations fold each card's
// aggregate into the running store). Key sets are bounded by the tier
// and archetype enums, so aggregates never grow without limit.
export function mergeAggregate(agg, other) {
  if (!other || other.schema !== TELEMETRY_SCHEMA) return agg;
  agg.matches += other.matches ?? 0;
  agg.ticks += other.ticks ?? 0;
  for (const [tier, t] of Object.entries(other.byTier ?? {})) {
    const into = agg.byTier[tier] ??=
      { matches: 0, ticks: 0, distinct: 0, env: 0, spots: 0, cpuWins: 0 };
    for (const k of Object.keys(into)) into[k] += t[k] ?? 0;
  }
  for (const [key, a] of Object.entries(other.byArchetype ?? {})) {
    const into = agg.byArchetype[key] ??= { matches: 0, wins: 0 };
    into.matches += a.matches ?? 0;
    into.wins += a.wins ?? 0;
  }
  const incoming = other.proxy?.matches ?? 0;
  if (incoming) {
    const source = mergeProxyTier(agg.proxy.matches, agg.proxyTier, incoming, other.proxyTier);
    if (source) agg.proxyTier = source;
    else delete agg.proxyTier;
  }
  agg.proxy.matches += incoming;
  agg.proxy.proxyWins += other.proxy?.proxyWins ?? 0;
  return agg;
}

export function absorbRecord(agg, record) {
  if (!record || record.schema !== TELEMETRY_SCHEMA) return agg;
  agg.matches++;
  agg.ticks += record.lengthTicks;
  const tier = agg.byTier[record.difficulty] ??=
    { matches: 0, ticks: 0, distinct: 0, env: 0, spots: 0, cpuWins: 0 };
  tier.matches++;
  tier.ticks += record.lengthTicks;
  const moves = new Set();
  let env = 0, spots = 0;
  for (const f of record.fighters) {
    for (const move of Object.keys(f.stats.attempts)) moves.add(move);
    env += f.stats.env;
    spots += f.stats.taunts + f.stats.signatures + f.stats.dives;
    const arch = agg.byArchetype[f.archetype] ??= { matches: 0, wins: 0 };
    arch.matches++;
    if (record.result?.winner === f.slot) arch.wins++;
    if (f.control === "cpu" && record.result?.winner === f.slot) tier.cpuWins++;
  }
  tier.distinct += moves.size;
  tier.env += env;
  tier.spots += spots;
  const proxy = record.fighters.find((f) => f.control === "proxy");
  const cpu = record.fighters.find((f) => f.control === "cpu");
  if (proxy && cpu && record.result) {
    const source = mergeProxyTier(agg.proxy.matches, agg.proxyTier, 1, record.difficulty);
    if (source) agg.proxyTier = source;
    else delete agg.proxyTier;
    agg.proxy.matches++;
    if (record.result.winner === proxy.slot) agg.proxy.proxyWins++;
  }
  return agg;
}
