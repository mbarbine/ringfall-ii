// tools/balance-harness.mjs
// Self-play balance + fairness harness for the AI combat pass
// (docs/ai-combat-pass.md). Plays CPU-vs-CPU and player-proxy-vs-CPU
// matches with the real authority and reports, per configuration:
// win rates, move diversity, move-sequence uniqueness, environment
// interaction rate, spot frequency and match-length spread. Its event
// schema IS the production telemetry schema (src/match-telemetry.js).
//
//   node tools/balance-harness.mjs [--matches 4] [--seed-base 1000]
//                                  [--json out.json] [--gate]
//
// --gate additionally asserts the structural fairness invariants:
// shipped tables are schema-valid, brain matches are deterministic,
// and every bout completes with finite state. Win-rate bands are
// reported for the human promotion decision, never asserted on small
// samples.
import { createMatch, step, bot, HZ } from "../src/simulation.js";
import { createMatchTelemetry, observeMatch, finishMatchRecord, createTelemetryAggregate, absorbRecord } from "../src/match-telemetry.js";
import { analyzeAggregate } from "../src/telemetry-analysis.js";
import { archetypeOf } from "../src/cpu-personalities.js";
import { DIFFICULTY_TABLES, validateDifficultyTable } from "../src/cpu-difficulty-table.js";

const args = process.argv.slice(2);
const opt = (name, dflt) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : dflt;
};
const MATCHES = Number(opt("--matches", 4));
const SEED_BASE = Number(opt("--seed-base", 1000));
const GATE = args.includes("--gate");
const JSON_OUT = opt("--json", null);

// One representative per archetype.
const CAST = ["chad", "nova", "dale", "vex", "steve", "sonny", "mondo", "brick"];
const PAIRS = [
  ["chad", "sonny"], ["nova", "dale"], ["vex", "steve"], ["mondo", "brick"],
  ["dale", "chad"], ["sonny", "vex"],
];
const TIERS = ["rookie", "normal", "hard"];
const VENUES = ["dome", "backstage", "fairground"];

function runBout(options, proxy = null) {
  const m = createMatch(options);
  const telemetry = createMatchTelemetry();
  const seq = { 0: [], 1: [] };
  let seen = 0;
  const cap = m.limit + 3600;
  while (!m.result && m.tick < cap) {
    if (proxy) step(m, { 0: proxy(m) });
    else step(m);
    observeMatch(telemetry, m);
    for (const e of m.events) {
      if (e.n <= seen) continue;
      seen = Math.max(seen, e.n);
      if (e.outcome === "hit" && e.move) seq[e.attacker ?? e.slot]?.push(e.move);
    }
  }
  if (!m.result) throw Error("Bout did not finish: " + JSON.stringify(options));
  if (!m.players.every((p) => [p.x, p.z, p.hp, p.stamina].every(Number.isFinite)))
    throw Error("Non-finite state: " + JSON.stringify(options));
  return { m, telemetry, seq };
}

// Player proxies: legal commands only, from visible state only.
// "veteran" is the classic policy itself driving seat 0 — the strongest
// honest stand-in for a returning player this repo can field offline.
const proxies = {
  veteran: (m) => bot(m, m.players[0]),
  repeater: (m) => {
    const f = m.players[0], p = m.players[1];
    const d = Math.hypot(p.x - f.x, p.z - f.z) || 1;
    if (f.mode !== "ready") return {};
    if (d > 1.25) return { x: (p.x - f.x) / d, z: (p.z - f.z) / d, run: d > 3 };
    return { act: "punch" };
  },
};

function summarize(records, seqs) {
  const agg = createTelemetryAggregate();
  for (const r of records) absorbRecord(agg, r);
  const grams = new Set();
  let total = 0;
  for (const s of seqs) for (const seq of Object.values(s))
    for (let i = 0; i + 3 <= seq.length; i++) { grams.add(seq.slice(i, i + 3).join(">")); total++; }
  const report = analyzeAggregate(agg);
  const seat1Wins = records.filter((r) => r.result?.winner === 1).length;
  return {
    matches: records.length,
    seat1WinRate: records.length ? +(seat1Wins / records.length).toFixed(3) : 0,
    meanSeconds: records.length
      ? +(records.reduce((n, r) => n + r.lengthTicks, 0) / records.length / HZ).toFixed(1) : 0,
    meanDistinctMoves: report.byTier[records[0]?.difficulty]?.meanDistinctMoves ?? 0,
    envPerMatch: records.length
      ? +(records.reduce((n, r) => n + r.fighters.reduce((a, f) => a + f.stats.env, 0), 0) / records.length).toFixed(2) : 0,
    spotsPerMatch: records.length
      ? +(records.reduce((n, r) => n + r.fighters.reduce((a, f) => a + f.stats.taunts + f.stats.signatures + f.stats.dives, 0), 0) / records.length).toFixed(2) : 0,
    uniqueSequenceRate: total ? +(grams.size / total).toFixed(3) : 0,
  };
}

const out = { matchesPerCell: MATCHES, cpuVsCpu: {}, proxy: {}, determinism: null };
let failures = 0;

// CPU vs CPU: policy x tier, fixed pairings and seeds.
for (const policy of ["classic", "brain"]) {
  for (const tier of TIERS) {
    const records = [], seqs = [];
    PAIRS.forEach(([a, b], pi) => {
      for (let s = 0; s < MATCHES; s++) {
        const { m, telemetry, seq } = runBout({
          ids: [a, b], venue: VENUES[(pi + s) % VENUES.length],
          seed: SEED_BASE + pi * 131 + s * 17, difficulty: tier,
          cpuPolicy: policy === "brain" ? "brain-v1" : "classic",
        });
        records.push(finishMatchRecord(telemetry, m));
        seqs.push(seq);
      }
    });
    out.cpuVsCpu[`${policy}/${tier}`] = summarize(records, seqs);
  }
}

// Player proxy vs CPU: proxy in seat 0 (human commands), CPU in seat 1.
for (const [proxyName, proxy] of Object.entries(proxies)) {
  for (const policy of ["classic", "brain"]) {
    for (const tier of TIERS) {
      const records = [], seqs = [];
      PAIRS.slice(0, 3).forEach(([a, b], pi) => {
        for (let s = 0; s < MATCHES; s++) {
          const { m, telemetry, seq } = runBout({
            ids: [a, b], venue: VENUES[(pi + s) % VENUES.length],
            seed: SEED_BASE + 5000 + pi * 131 + s * 17, difficulty: tier,
            cpuPolicy: policy === "brain" ? "brain-v1" : "classic",
          }, proxy);
          records.push(finishMatchRecord(telemetry, m, ["proxy", "cpu"]));
          seqs.push(seq);
        }
      });
      const proxyWins = records.filter((r) => r.result?.winner === 0).length;
      out.proxy[`${proxyName}/${policy}/${tier}`] = {
        ...summarize(records, seqs),
        proxyWinRate: records.length ? +(proxyWins / records.length).toFixed(3) : 0,
      };
    }
  }
}

// Determinism: the same brain match twice must be bit-identical in
// outcome and event count (F5).
{
  const options = { ids: ["chad", "sonny"], venue: "dome", seed: SEED_BASE + 999,
    difficulty: "normal", cpuPolicy: "brain-v1" };
  const a = runBout(options).m, b = runBout(options).m;
  out.determinism = {
    sameResult: a.result.winner === b.result.winner && a.result.method === b.result.method &&
      a.result.tick === b.result.tick,
    sameEvents: a.serial === b.serial,
  };
  if (GATE && (!out.determinism.sameResult || !out.determinism.sameEvents)) {
    console.error("GATE FAIL: brain match is not deterministic");
    failures++;
  }
}

if (GATE) {
  for (const [version, table] of Object.entries(DIFFICULTY_TABLES)) {
    const problems = validateDifficultyTable(table);
    if (problems.length) { console.error(`GATE FAIL: ${version}: ${problems.join("; ")}`); failures++; }
  }
}

console.log(JSON.stringify(out, null, 1));
if (JSON_OUT) {
  const { writeFileSync } = await import("node:fs");
  writeFileSync(JSON_OUT, JSON.stringify(out, null, 1));
}
if (failures) process.exit(1);
