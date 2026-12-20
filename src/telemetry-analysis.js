// src/telemetry-analysis.js
// The offline half of the refinement loop (docs/ai-combat-pass.md):
// aggregate telemetry -> a balance report and, when the evidence is
// strong enough, a PROPOSED difficulty table. A proposal is data for a
// human to gate and commit; nothing here is applied to the sim, and
// the only knobs a proposal may touch are the five decision parameters
// (fairness invariant F3), each moved at most ±10% per cycle.
import { DECISION_PARAMETERS, validateDifficultyTable } from "./cpu-difficulty-table.js";

const round = (n, p = 3) => Math.round(n * 10 ** p) / 10 ** p;
const MIN_PROXY_MATCHES = 40;   // per tier, before parity may move a knob
const MIN_ARCHETYPE_MATCHES = 30;
const MAX_DRIFT = .1;           // ±10% per parameter per cycle

export function analyzeAggregate(agg) {
  const byTier = {};
  for (const [tier, t] of Object.entries(agg?.byTier ?? {})) {
    byTier[tier] = {
      matches: t.matches,
      meanSeconds: t.matches ? round(t.ticks / t.matches / 60, 1) : 0,
      meanDistinctMoves: t.matches ? round(t.distinct / t.matches, 1) : 0,
      envPerMatch: t.matches ? round(t.env / t.matches, 1) : 0,
      spotsPerMatch: t.matches ? round(t.spots / t.matches, 1) : 0,
    };
  }
  const byArchetype = {};
  const flags = [];
  for (const [key, a] of Object.entries(agg?.byArchetype ?? {})) {
    const winRate = a.matches ? round(a.wins / a.matches) : 0;
    byArchetype[key] = { matches: a.matches, winRate };
    if (a.matches >= MIN_ARCHETYPE_MATCHES && (winRate > .65 || winRate < .35))
      flags.push(`archetype ${key} win rate ${winRate} over ${a.matches} matches — ` +
        "a personalities-table question for a human, never auto-tuned");
  }
  const proxy = agg?.proxy ?? { matches: 0, proxyWins: 0 };
  const proxyWinRate = proxy.matches ? round(proxy.proxyWins / proxy.matches) : null;
  if (proxy.matches >= MIN_PROXY_MATCHES && proxyWinRate !== null &&
      (proxyWinRate < .45 || proxyWinRate > .55))
    flags.push(`player-proxy win rate ${proxyWinRate} over ${proxy.matches} matches — outside the .45–.55 parity band`);
  return { matches: agg?.matches ?? 0, byTier, byArchetype,
    proxy: { matches: proxy.matches, winRate: proxyWinRate }, flags };
}

// Bounded proposal: nudge the tiers that have enough proxy evidence
// toward the parity band. Returns null when there is nothing defensible
// to propose. The result still has to pass validateDifficultyTable and
// the harness gate before a human commits it as a new table version.
export function proposeTable(currentTable, agg, nextVersion) {
  const report = analyzeAggregate(agg);
  const tiers = {};
  let moved = false;
  for (const [tier, row] of Object.entries(currentTable?.tiers ?? {})) {
    const next = { ...row };
    // Parity evidence is global in the aggregate (the proxy pool plays
    // the shipped default tier mix); only move a tier when the report
    // flags parity and the tier is the one the pool measured. Callers
    // pass single-tier aggregates from the harness for per-tier moves.
    if (report.proxy.matches >= MIN_PROXY_MATCHES && report.proxy.winRate !== null &&
        agg?.proxyTier === tier) {
      const rate = report.proxy.winRate;
      if (rate < .45) {          // CPU too strong for the proxy: soften decisions
        next.errorRate = round(row.errorRate * (1 + MAX_DRIFT), 4);
        next.adaptationRate = round(row.adaptationRate * (1 - MAX_DRIFT), 4);
        moved = true;
      } else if (rate > .55) {   // CPU too soft: sharpen decisions slightly
        next.errorRate = round(row.errorRate * (1 - MAX_DRIFT), 4);
        next.adaptationRate = round(row.adaptationRate * (1 + MAX_DRIFT), 4);
        moved = true;
      }
    }
    tiers[tier] = next;
  }
  if (!moved) return null;
  const proposal = { version: nextVersion, source: "telemetry-proposal", tiers };
  const problems = validateDifficultyTable(proposal);
  if (problems.length) return null;
  for (const tier of Object.keys(tiers))
    for (const key of DECISION_PARAMETERS) {
      const from = currentTable.tiers[tier][key], to = tiers[tier][key];
      if (from > 0 && Math.abs(to - from) / from > MAX_DRIFT + 1e-9) return null;
    }
  return proposal;
}
