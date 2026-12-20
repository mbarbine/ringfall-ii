// src/cpu-brain.js
// The personality decision layer for CPU seats (docs/ai-combat-pass.md).
// It post-processes the classic policy's proposal at the step() seam:
// bot()/decide() stay byte-identical, and every command emitted here is
// that proposal, the proposal with its act held or swapped between
// punch and kick, a guard, or a taunt (fairness invariant F7).
//
// Fairness by construction:
//  - It never receives the commands object, so it cannot read pending
//    player input (F1). Its evidence is the committed event log, the
//    intent-model reads and physical fighter state.
//  - Adaptation and reaction decisions use only events at least
//    reactionDelayTicks old (F2).
//  - Difficulty comes from the pinned, versioned table and touches
//    decision parameters only (F3). Comeback pressure waives
//    hesitation/error — decision quality, never numbers (F4).
//  - All randomness is initiative.js sample() streams keyed by the
//    match seed; the outcome RNG is never drawn (F5).
//  - Interventions happen only at act onsets or on movement-only
//    ticks; a committed action is never rewritten (F6).
import { sample } from "./initiative.js";
import { currentRules, moves } from "./league.js";
import { archetypeOf } from "./cpu-personalities.js";
import { currentDifficultyTableVersion, tierParams } from "./cpu-difficulty-table.js";
import { heldPiece } from "./environment.js";

const STRIKES = new Set(["punch", "kick"]);
const ONSET_ACTS = new Set(["punch", "kick", "grapple", "headbutt"]);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function rivalOf(m, f) {
  let best = null, range = Infinity;
  for (const p of m.players) {
    if (p === f || p.eliminated) continue;
    if (m.options.mode === "tag" && p.slot % 2 === f.slot % 2) continue;
    const d = Math.hypot(p.x - f.x, p.z - f.z);
    if (d < range) { range = d; best = p; }
  }
  return best;
}

// Committed evidence available to a fair opponent: events at least
// `delay` ticks old, inside a bounded 720-tick window. Returns the
// rival's most repeated move and family (decay-weighted) and the tick
// of their last committed action.
function delayedRead(m, rival, delay) {
  const cutoff = m.tick - delay, floor = cutoff - 720;
  const moves = new Map(), families = new Map();
  let lastActionAt = -Infinity, lastFamily = null;
  for (let i = m.events.length - 1; i >= 0; i--) {
    const e = m.events[i];
    if (e.t > cutoff) continue;
    if (e.t < floor) break;
    if ((e.attacker ?? e.slot) !== rival.slot) continue;
    if (!["hit", "block", "miss"].includes(e.outcome) || typeof e.move !== "string") continue;
    if (lastFamily === null) { lastActionAt = e.t; lastFamily = e.type; }
    const w = Math.exp(-(cutoff - e.t) / 300);
    moves.set(e.move, (moves.get(e.move) ?? 0) + w);
    families.set(e.type, (families.get(e.type) ?? 0) + w);
  }
  let topMove = 0, topFamily = 0;
  for (const v of moves.values()) topMove = Math.max(topMove, v);
  for (const v of families.values()) topFamily = Math.max(topFamily, v);
  return { topMove, topFamily, lastActionAt, lastFamily };
}

function moodOf(m, f) {
  return {
    agg: .85 + .3 * sample(m, f, 0, 7717),
    spot: .7 + .6 * sample(m, f, 0, 7723),
    patience: Math.round(4 * sample(m, f, 0, 7731)) - 2,
  };
}

export function cpuCommand(m, f, cmd) {
  if (!cmd || typeof cmd !== "object") return cmd;
  if (m.version < currentRules || m.phase !== "live") return cmd;
  if (m.options.cpuPolicy === "classic" || m.options.mode === "training") return cmd;
  const params = tierParams(m.options.difficultyTable ?? currentDifficultyTableVersion,
    m.options.difficulty ?? "normal");
  if (!params || f.eliminated) return cmd;

  const brain = f.cpuBrain ??= { mood: moodOf(m, f), lastAct: null, tauntAt: -540 };
  const persona = archetypeOf(f.id);
  const rival = rivalOf(m, f);
  const issue = (out) => { brain.lastAct = out?.act ?? null; return out; };
  if (!rival) return issue(cmd);

  const delay = Math.max(0, params.reactionDelayTicks + persona.patience + brain.mood.patience);
  const dist = Math.hypot(rival.x - f.x, rival.z - f.z) || 1;
  const dx = (f.x - rival.x) / dist, dz = (f.z - rival.z) / dist;
  const behind = (rival.hp - f.hp) / 100;
  const desperate = behind >= persona.desperation && m.tick > (m.limit ?? Infinity) * .4;
  const holding = heldPiece(m, f.slot);

  // Movement-only tick: the one place a showboat spot may appear. It
  // never replaces an attack, a cover or a committed action.
  if (!cmd.act) {
    if (rival.mode === "down" && f.mode === "ready" && dist > 1.2 && f.stamina > 30 &&
        m.tick - brain.tauntAt > 540 &&
        sample(m, f, m.tick, 9119) < params.spotRate * persona.taunt * brain.mood.spot * .012) {
      brain.tauntAt = m.tick;
      return issue({ act: "taunt" });
    }
    return issue(cmd);
  }

  // A committed action from an earlier tick is never rewritten (F6),
  // and neither is any decision made outside the standing game.
  if (brain.lastAct || f.mode !== "ready") return issue(cmd);
  // Environment gate: a prop proposal is kept or vetoed by the
  // archetype's env propensity before any other shaping.
  if (cmd.act === "prop") {
    if (sample(m, f, m.tick, 9127) < (1 - persona.env) * .55)
      return issue({ x: cmd.x, z: cmd.z, run: cmd.run });
    return issue(cmd);
  }
  // Only plain offensive onsets are shaped; covers, releases, throws in
  // the grip, dives and contextual actions belong to the classic policy.
  if (!ONSET_ACTS.has(cmd.act)) return issue(cmd);

  // Environment improvisation: a fighter holding a piece keeps its
  // swing for improviser personalities — the env move is the spot.
  if (holding && persona.env >= .5) return issue(cmd);

  const read = delayedRead(m, rival, delay);
  const rivalFamily = rival.mode === "attack"
    ? (moves[rival.action]?.animationKey === "kick" ? "kick" : "punch") : null;

  // Adaptation: the rival is visibly committed to the family the
  // delayed evidence says they repeat. Convert to a guard + step.
  if (!desperate && rivalFamily && rival.age >= 2 && dist < 1.6 &&
      read.lastFamily === rivalFamily &&
      (read.topMove >= 2.2 || read.topFamily >= 3.4) &&
      sample(m, f, m.tick, 9107) < clamp(params.adaptationRate * persona.adapt * .5, 0, .6)) {
    return issue({ guard: true, x: dx * .3, z: dz * .3 });
  }

  // Hesitation: the rival's attack just visibly started inside the
  // reaction window — too soon for a fair counter-poke. Hold the act,
  // keep the feet moving.
  if (!desperate && rival.mode === "attack" && rival.age < delay && dist < 2.2) {
    return issue({ x: cmd.x, z: cmd.z, run: cmd.run });
  }

  // Execution error: a human-like misread. Movement only — an error
  // never becomes a different damaging act.
  if (!desperate &&
      sample(m, f, m.tick, 9101) < params.errorRate * persona.composure) {
    const side = sample(m, f, m.tick, 9103) < .5 ? -1 : 1;
    return issue({ x: -dz * side * .6 + dx * .2, z: dx * side * .6 + dz * .2 });
  }

  // Personality tilt between the two strike families.
  if (STRIKES.has(cmd.act) && persona.family && cmd.act !== persona.family &&
      sample(m, f, m.tick, 9113) <
        Math.min(persona.tilt * brain.mood.agg * (desperate ? 1.5 : 1), params.tiltCap)) {
    return issue({ ...cmd, act: persona.family });
  }

  return issue(cmd);
}
