import {kinetic,responsive,timing} from "./kinetic-recovery.js";
import {opening as counterWindow} from "./crossfire.js";
import {paceFootwork,exitLane} from "./kinetic-footwork.js";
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
import { currentRules, moves, venues } from "./league.js";
import { archetypeOf } from "./cpu-personalities.js";
import { currentDifficultyTableVersion, tierParams } from "./cpu-difficulty-table.js";
import { heldPiece } from "./environment.js";
import { observeCpuLearning, learnedStrikeChoice } from "./combat-learning.js";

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

// Keep a short-lived movement decision across ticks. A retreat can open
// space before the CPU reads the new heading. Never buffer an attack.
function footwork(m,f,rival,cmd,brain,dist,dx,dz,delay) {
  // Read only the previous physics step. Hold the current line briefly
  // when the rival breaks away, then let normal pursuit resume.
  const measured=m.options.spacing==="footwork-v2" || m.options.spacing==="footwork-v3";
  const retreat=measured && rival.vx*dx+rival.vz*dz < -1.1;
  if(f.mode!=="ready" || rival.mode!=="ready" || f.outside || rival.outside ||
     f.launch || f.reserveGoal || cmd.guard || f.runTicks || (cmd.run && !retreat) ||
     dist>2.35 || dist<.01) {
    delete brain.stepPlan;
    return cmd;
  }
  const inward=-dx*(cmd.x||0)-dz*(cmd.z||0);
  if(inward<-.05)return cmd;
  let plan=brain.stepPlan;
  const breakaway=m.options.spacing==="footwork-v3" && retreat && dist<1.98 &&
    m.tick>=(brain.readAgain??0) && plan && plan.x*dx+plan.z*dz<0;
  if(!plan || plan.slot!==rival.slot || plan.until<=m.tick || breakaway) {
    const tired=f.stamina<24;
    const roll=sample(m,f,m.tick,9161);
    const hesitate=retreat && dist<1.98 && m.tick>=(brain.readAgain??0);
    if(hesitate)brain.readAgain=m.tick+45;
    const reset=dist<1.02 || (dist<1.65 && (tired || roll<.24));
    const side=sample(m,f,m.tick,9163)<.5?-1:1;
    const lateral=reset ? .22 : dist<1.55 && roll<.51 ? .43 : 0;
    const radial=hesitate ? 0 : reset ? (tired ? .69 : .45) : lateral ? 0 : -Math.max(0,inward);
    if(measured && cmd.run && !hesitate)return cmd;
    plan=brain.stepPlan={slot:rival.slot,until:m.tick+Math.max(6,Math.min(16,delay+(reset?5:0))),
      x:dx*radial-dz*side*lateral,z:dz*radial+dx*side*lateral};
  }
  // Brake before the ropes and before walking through a stationary guard.
  const v=venues[m.options.venue];
  const blocked=dist<.99 && plan.x*dx+plan.z*dz<0;
  return {...cmd,...(measured?{run:false}:{}),x:blocked || Math.abs(f.x)>v.x-.48 && f.x*plan.x>0?0:plan.x,
    z:blocked || Math.abs(f.z)>v.z-.48 && f.z*plan.z>0?0:plan.z};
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
  const issue = (out) => { if(out?.act && brain.stepPlan)delete brain.stepPlan;
    brain.lastAct = out?.act ?? null; return out; };
  if (!rival) return issue(cmd);

  const delay = Math.max(0, params.reactionDelayTicks + persona.patience + brain.mood.patience);
  const learning = observeCpuLearning(m, f, delay);
  const dist = Math.hypot(rival.x - f.x, rival.z - f.z) || 1;
  const dx = (f.x - rival.x) / dist, dz = (f.z - rival.z) / dist;
  // Give the bell and a simultaneous return to neutral a reaction beat.
  // Established pressure, counters and booked actions keep their priority.
  const opening=m.tick<=Math.max(9,Math.min(15,delay));
  const reset=f.age<7 && rival.age<7 && !f.pendingPresses?.length &&
    !f.combo?.code?.length && !f.wire && !f.reserveGoal && !f.rebound;
  if(m.options.spacing==="footwork-v3" && (opening || reset) &&
     dist<1.85 && f.mode==="ready" && rival.mode==="ready" &&
     !heldPiece(m,f.slot) && !f.commit && !f.launch && !f.runTicks &&
     !f.outside && !rival.outside && !cmd.guard)return issue({});
  const behind = (rival.hp - f.hp) / 100;
  const desperate = behind >= persona.desperation && m.tick > (m.limit ?? Infinity) * .4;
  const holding = heldPiece(m, f.slot);
  if(kinetic(m) && !holding && !opening) {
    const step=paceFootwork(m,f,rival,cmd,brain,dist,dx,dz,persona,desperate);
    if(step)return issue(step);
    const canReact=responsive(m) && !desperate && rival.mode==="attack" && rival.target===f.slot &&
      !rival.flight && !rival.airFrom && !rival.launch && f.mode==="ready" && !brain.lastAct &&
      !f.pendingPresses?.length && !f.combo?.code && !f.commit && !f.buffer && !f.launch &&
      !f.wire && !f.rebound && !f.runTicks && !f.reserveGoal && !cmd.run && !cmd.guard &&
      (!cmd.act || STRIKES.has(cmd.act)) && !m.pin && !m.lock && !m.standCount && !f.outside && !rival.outside;
    // The block or miss must belong to this swing. A previous exchange
    // cannot let the CPU anticipate a new attack.
    if(canReact && timing(m) && dist<1.9 && rival.age>=delay && rival.duration>rival.age &&
       (f.stamina<6 || !cmd.act && f.stamina>=12 && dist>1.35 && rival.duration-rival.age>=10)){
      const window=counterWindow(m,f,rival);
      if(window && 26-window.ticks>=delay && 26-window.ticks<=rival.age){
        if(f.stamina<6)
          return issue(exitLane(m,f,dx,dz,dist,sample(m,f,rival.actionStartedAt,9203)<.5?-1:1));
        if((cmd.x??0)*dx+(cmd.z??0)*dz>=0)
          return issue({x:-dx*.68,z:-dz*.68});
      }
    }
    // Read one visible wind-up once, never reroll every frame until it
    // succeeds. Respect the existing delay, move ownership and stamina.
    if(canReact && dist<1.47 && rival.strikeKey && !rival.hit &&
       rival.age>=Math.max(2,delay) && rival.age<Math.ceil(60*moves[rival.action]?.anticipationDuration) &&
       f.stamina>=8 && sample(m,f,rival.actionStartedAt??m.tick-rival.age,9197)<
         Math.min(.46,.38*params.adaptationRate*persona.adapt))
      return issue({guard:true,x:dx*.21,z:dz*.21});
  }
  // A standing grab needs a visible reach decision. Recheck distance on
  // the next proposal instead of pulling a retreating rival into a tie.
  if(m.options.spacing==="footwork-v3" && f.mode==="ready" && rival.mode==="ready" &&
     !f.commit && !f.pendingPresses?.length && !f.runTicks && !f.launch &&
     !cmd.run && !cmd.guard && !heldPiece(m,f.slot) && !f.reserveGoal &&
     !f.combo?.code?.length && !f.wire && cmd.act==="grapple" && dist<=1.4){
    const read=brain.gripRead;
    if(!read || read.slot!==rival.slot || m.tick>read.until+12){
      brain.gripRead={slot:rival.slot,until:m.tick+Math.max(4,Math.min(8,delay))};
      return issue({});
    }
    if(m.tick<read.until)return issue({});
    delete brain.gripRead;
  }
  // Movement-only tick: the one place a showboat spot may appear. It
  // never replaces an attack, a cover or a committed action.
  if (!cmd.act) {
    if (rival.mode === "down" && f.mode === "ready" && dist > 1.2 && f.stamina > 30 &&
        m.tick - brain.tauntAt > 540 &&
        sample(m, f, m.tick, 9119) < params.spotRate * persona.taunt * brain.mood.spot * .012) {
      brain.tauntAt = m.tick;
      return issue({ act: "taunt" });
    }
    // Corner challenge: the rival is on the top rope. The brain gets
    // the same range, cues, timing and recovery as the player — it
    // reads only visible state (the climber's mode and perch age,
    // distance, angle, its own stamina and recovery), reacts only
    // once the perch is at least the tier's reaction delay old, and
    // shapes movement only: rush the corner, wait in the landing
    // lane to bait the dive, or back out of the lane. It never
    // originates an act here, and a slow read means it sometimes
    // arrives too late — the dive launches on the climber's clock,
    // not the challenger's.
    if (rival.mode === "perched" && f.mode === "ready" &&
        !m.pin && !m.lock && !m.standCount &&
        f.outside === rival.outside && f.stamina >= 9) {
      const perchStart = m.tick - Math.floor(rival.age);
      let plan = brain.cornerPlan;
      if (!plan || plan.perchStart !== perchStart || plan.slot !== rival.slot) {
        const weights = [persona.risk, persona.adapt * .8, 1 - persona.risk];
        const pick = (draw) => {
          const total = weights[0] + weights[1] + weights[2];
          let roll = draw * total;
          for (let i = 0; i < 3; i++) { roll -= weights[i]; if (roll <= 0) return i; }
          return 2;
        };
        let station = pick(sample(m, f, perchStart, 9141));
        // A weaker reader more often settles on the wrong station.
        if (sample(m, f, perchStart, 9143) > params.adaptationRate * Math.min(persona.adapt, 1))
          station = pick(sample(m, f, perchStart, 9147));
        // A sloppy read is also a late one.
        const late = sample(m, f, perchStart, 9151) < params.errorRate * persona.composure ? 12 : 0;
        plan = brain.cornerPlan =
          { perchStart, slot: rival.slot, station, holdUntil: perchStart + delay + late };
      }
      if (m.tick >= plan.holdUntil) {
        const lane = Math.hypot(rival.x, rival.z) || 1;
        const lx = -rival.x / lane, lz = -rival.z / lane;
        const reach = [1.0, 2.2, 4.2][plan.station];
        const v = venues[m.options.venue] ?? venues.dome;
        const tx = clamp(rival.x + lx * reach, -v.x + .5, v.x - .5);
        const tz = clamp(rival.z + lz * reach, -v.z + .5, v.z - .5);
        const mx = tx - f.x, mz = tz - f.z, gap = Math.hypot(mx, mz);
        if (gap < .3) return issue({ x: 0, z: 0 });
        return issue({ x: mx / gap, z: mz / gap, run: gap > 2.4 });
      }
    } else if (brain.cornerPlan) brain.cornerPlan = null;
    if((m.options.spacing==="footwork-v1" || m.options.spacing==="footwork-v2" || m.options.spacing==="footwork-v3") && !holding)
      return issue(footwork(m,f,rival,cmd,brain,dist,dx,dz,delay));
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

  const rivalFamily = rival.mode === "attack"
    ? (moves[rival.action]?.animationKey === "kick" ? "kick" : "punch") : null;

  // Adaptation: the rival is visibly committed to the family the
  // delayed evidence says they repeat. Convert to a guard + step.
  // Do not raise a late guard after an attack has connected or missed.
  const threat=!kinetic(m) ? rival.age>=2 : rival.age>=Math.max(2,delay) &&
    rival.target===f.slot && !rival.hit &&
    rival.age<=Math.ceil(60*moves[rival.action]?.anticipationDuration);
  const read=!desperate && rivalFamily && threat && dist<1.6 ? delayedRead(m,rival,delay) : null;
  if (read && read.lastFamily === rivalFamily &&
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

  // Keep a tired, close-range reply compact after a visible block or
  // miss. Act, timing and distance still have to come from the proposal.
  if(kinetic(m) && STRIKES.has(cmd.act) && !holding && !cmd.run && !cmd.guard &&
     dist<=1.21 && rivalFamily){
    const window=counterWindow(m,f,rival);
    // Use the opponent's remaining recovery only after the block or miss
    // has been visible for the reaction delay. Preserve earlier proposals.
    if(window && (responsive(m) ? 26-window.ticks>=delay &&
       (f.stamina<18 || rival.duration-rival.age<=14) : f.stamina<18))
      return issue({...cmd,act:"punch"});
  }

  // Personality tilt between the two strike families.
  // Local learned cards may use resolved, delayed outcomes to vary a neutral
  // standing reply. Keep deliberate routes, commitments and counter timing.
  if (learning && STRIKES.has(cmd.act) && !holding && !cmd.run && !cmd.guard &&
      !f.commit && !f.pendingPresses?.length && !f.buffer && !f.launch && !f.wire &&
      !f.rebound && !f.runTicks && !f.reserveGoal && !f.combo?.code?.length &&
      !m.pin && !m.lock && !m.standCount && !f.outside && !rival.outside &&
      rival.mode === "ready" && dist >= .8 && dist <= 1.2 && f.stamina >= 18) {
    const learned = learnedStrikeChoice(m, f, cmd.act, learning,
      sample(m, f, m.tick, 9179), params.adaptationRate);
    if (learned) return issue({ ...cmd, act: learned });
  }

  if (STRIKES.has(cmd.act) && persona.family && cmd.act !== persona.family &&
      sample(m, f, m.tick, 9113) <
        Math.min(persona.tilt * brain.mood.agg * (desperate ? 1.5 : 1), params.tiltCap)) {
    return issue({ ...cmd, act: persona.family });
  }

  return issue(cmd);
}
