// src/cpu-difficulty-table.js
// Difficulty as versioned data. The offline refinement loop (Fight Lab
// telemetry -> src/telemetry-analysis.js) may only ever PROPOSE a new
// table version; promotion is a harness-gated, versioned commit of a
// new entry in this registry (docs/ai-combat-pass.md). Matches pin the
// version they were created with in match.options.difficultyTable, so
// a promoted table never changes how an old replay resolves.
//
// A tier may contain ONLY the five decision parameters below. They
// shape what the CPU chooses and how human its timing is — never
// damage, health, stamina, stats or resolution odds. validateDifficulty
// Table enforces that whitelist structurally (fairness invariant F3).
export const DECISION_PARAMETERS = [
  "reactionDelayTicks", // evidence age before the brain may act on it
  "errorRate",          // execution-imprecision probability at act onset
  "adaptationRate",     // speed of in-match adaptation, 0..1
  "spotRate",           // seeded-spot frequency scalar, 0..1
  "tiltCap",            // cap on personality tilt probability, 0..1
];

const RANGES = {
  reactionDelayTicks: [0, 30],
  errorRate: [0, .6],
  adaptationRate: [0, 1],
  spotRate: [0, 1],
  tiltCap: [0, .5],
};

export const DIFFICULTY_TABLES = {
  // Hand-authored v1. Delay values mirror the repo's own bot delay
  // table (rookie 14 / normal 10 / hard 7 ticks); the spread between
  // tiers comes from decision parameters only.
  "cpu-diff-v1": {
    version: "cpu-diff-v1",
    source: "hand-authored (ai-combat-pass, Dec 19 2026)",
    tiers: {
      rookie: { reactionDelayTicks: 14, errorRate: .3, adaptationRate: .35, spotRate: .5, tiltCap: .12 },
      normal: { reactionDelayTicks: 10, errorRate: .18, adaptationRate: .65, spotRate: .75, tiltCap: .22 },
      hard: { reactionDelayTicks: 7, errorRate: .1, adaptationRate: 1, spotRate: 1, tiltCap: .32 },
    },
  },
};

export const currentDifficultyTableVersion = "cpu-diff-v1";

export function difficultyTable(version) {
  return Object.hasOwn(DIFFICULTY_TABLES, version) ? DIFFICULTY_TABLES[version] : null;
}

export function tierParams(version, tier) {
  const table = difficultyTable(version);
  return table?.tiers?.[tier] ?? null;
}

// Structural fairness gate: returns a list of violations (empty = valid).
// Any key outside DECISION_PARAMETERS — in particular anything that
// smells like a stat (damage, hp, health, stamina, odds, power) — is a
// violation, as is a missing tier or an out-of-range value.
export function validateDifficultyTable(table) {
  const problems = [];
  if (!table || typeof table !== "object") return ["table is not an object"];
  if (typeof table.version !== "string" || !table.version)
    problems.push("table.version missing");
  const tiers = table.tiers;
  if (!tiers || typeof tiers !== "object") return [...problems, "table.tiers missing"];
  for (const tier of ["rookie", "normal", "hard"]) {
    const row = tiers[tier];
    if (!row || typeof row !== "object") { problems.push(`tier ${tier} missing`); continue; }
    for (const key of Object.keys(row)) {
      if (!DECISION_PARAMETERS.includes(key))
        problems.push(`tier ${tier} carries non-decision parameter "${key}"`);
    }
    for (const key of DECISION_PARAMETERS) {
      const value = row[key];
      if (!Number.isFinite(value)) { problems.push(`tier ${tier}.${key} missing/not finite`); continue; }
      const [lo, hi] = RANGES[key];
      if (value < lo || value > hi)
        problems.push(`tier ${tier}.${key}=${value} outside [${lo}, ${hi}]`);
    }
  }
  for (const key of Object.keys(tiers))
    if (!["rookie", "normal", "hard"].includes(key))
      problems.push(`unknown tier "${key}"`);
  return problems;
}
