// edge/telemetry-policy.js
import { fighters, currentRules } from "../src/league.js";
import { archetypeOf } from "../src/cpu-personalities.js";
import { TELEMETRY_SCHEMA, TELEMETRY_VERSION } from "../src/match-telemetry.js";

export const telemetryMaxBytes = 64 * 1024;
const maxTicks = 36000;
const controls = new Set(["cpu", "human", "proxy"]);
const tiers = new Set(["rookie", "normal", "hard"]);
const statNames = ["env", "taunts", "signatures", "dives"];
const object = value => value !== null && typeof value === "object" && !Array.isArray(value);
const count = value => Number.isSafeInteger(value) && value >= 0 && value <= maxTicks;

// Copy only aggregate inputs into bounded, known namespaces. Client records are
// unverified observations and never become scheduled-evaluation evidence.
export function normalizeTelemetryRecord(record) {
  if (!object(record) || record.schema !== TELEMETRY_SCHEMA ||
      record.v !== TELEMETRY_VERSION || record.rules !== currentRules ||
      !count(record.lengthTicks) || !tiers.has(record.difficulty) ||
      !Array.isArray(record.fighters) || record.fighters.length < 2 ||
      record.fighters.length > 4) return null;
  const slots = new Set(), normalized = [];
  for (const fighter of record.fighters) {
    if (!object(fighter) || !Number.isSafeInteger(fighter.slot) ||
        fighter.slot < 0 || fighter.slot >= record.fighters.length || slots.has(fighter.slot) ||
        typeof fighter.id !== "string" || !Object.hasOwn(fighters, fighter.id) ||
        fighter.archetype !== archetypeOf(fighter.id).key || !controls.has(fighter.control) ||
        !object(fighter.stats) || !object(fighter.stats.attempts)) return null;
    const entries = Object.entries(fighter.stats.attempts);
    if (entries.length > 240 || entries.some(([move, value]) =>
        !/^[a-z][a-z0-9_]{0,95}$/.test(move) ||
        ["constructor", "prototype"].includes(move) || !count(value))) return null;
    if (statNames.some(name => !count(fighter.stats[name]))) return null;
    slots.add(fighter.slot);
    normalized.push({slot: fighter.slot, id: fighter.id, archetype: fighter.archetype,
      control: fighter.control, stats: {attempts: Object.fromEntries(entries),
        ...Object.fromEntries(statNames.map(name => [name, fighter.stats[name]]))}});
  }
  const result = record.result;
  if (result !== null && (!object(result) ||
      result.winner !== null && !slots.has(result.winner))) return null;
  return {schema: TELEMETRY_SCHEMA, v: TELEMETRY_VERSION, rules: currentRules,
    lengthTicks: record.lengthTicks, difficulty: record.difficulty, fighters: normalized,
    result: result === null ? null : {winner: result.winner}};
}
