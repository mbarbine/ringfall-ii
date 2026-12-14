import {recipesFor as recipes30} from "./legacy/rules30/src/impact.js";
import {recipesFor as recipes31} from "./legacy/rules31/src/impact.js";
import {recipesFor as recipes32} from "./legacy/rules32/src/impact.js";
import {recipesFor as recipes33} from "./legacy/rules33/src/impact.js";
import {recipesFor as recipes34} from "./legacy/rules34/src/impact.js";
import {recipesFor as recipes35} from "./legacy/rules35/src/impact.js";
import {recipesFor as recipes36} from "./legacy/rules36/src/impact.js";
import {recipesFor as recipes37} from "./legacy/rules37/src/impact.js";
import {recipesFor as recipes38} from "./legacy/rules38/src/impact.js";
import {variation} from "./variations.js";
import {strikes} from "./spotbook.js";
import {profiles} from "./breakaway.js";
import { fighters } from "./league.js";
const limit = (value, low, high) => Math.min(high, Math.max(low, value));

// Confirmed-hit recipes from FRWF-1 hitCombos.ts at 7b11c651; timings are in FRWF-2 ticks.
export const recipes = {
  PPPPPP: {
    name: "SIX PACK",
    move: "uppercut",
  },
  PPPPPK: {
    name: "SKYLINE FLYING KNEE",
    move: "flying_knee_strike",
  },
  PPK: {
    name: "ONE-TWO BOOT",
    move: "front_kick",
  },
  PKPP: {
    name: "RIB RATTLE",
    move: "side_kick",
  },
  PKPK: {
    name: "CYCLONE ROUNDHOUSE",
    move: "spinning_roundhouse",
  },
  KPPK: {
    name: "SWITCH SNAP BOOT",
    move: "switch_kick",
  },
  PPPPK: {
    name: "FIVE STAR",
    move: "spin_side_kick",
  },
  PPPK: {
    name: "SHINING WIZARD RUSH",
    move: "shining_wizard_kick",
  },
  KPK: {
    name: "CYCLONE COMBO",
    move: "question_mark_kick",
  },
  PKK: {
    name: "LEAPING PISTON BOOT",
    move: "jumping_front_kick",
  },
  KKP: {
    name: "SHIN CHOPPER RUSH",
    move: "low_shin_kick",
  },
  KKKK: {
    name: "TORNADO HEEL SPLIT",
    move: "tornado_heel_kick",
  },
  KPPP: {
    name: "PRISM DRIVE",
    move: "sweep_kick",
  },
  KKKP: {
    name: "HALO OVERHEAD",
    move: "overhead_kick",
  },
};
// Preserve the fourteen learned input paths while matching each hand ending
// to a hand strike. Historical cards retain the original finishing choices.
const modernRecipes={
  ...recipes,
  PKPP:{name:"RIB RATTLE",move:"shovel_hook"},
  KKP:{name:"CHOP AND CROSS",move:"rail_cross"},
  KPPP:{name:"PRISM DRIVE",move:"right_hook"},
  KKKP:{name:"HALO UPPERCUT",move:"uppercut"},
};
export const recipesFor=rules=>rules===30?recipes30(rules):rules===31?recipes31(rules):rules===32?recipes32(rules):rules===33?recipes33(rules):rules===34?recipes34(rules):rules===35?recipes35(rules):rules===36?recipes36(rules):rules===37?recipes37(rules):rules===38?recipes38(rules):rules>=39?modernRecipes:recipes;
export function comboPrefix(f, target, tick, rules=25) {
  const c = f.combo;
  return c &&
    c.target === target &&
    tick <= c.until &&
    !recipesFor(rules)[c.code] &&
    c.code.length < 6
    ? c.code
    : "";
}
export function strikeZone(action = "") {
  if (/calf|shin_|sweep|reap|low_kick/.test(action)) return "leg";
  if (/high|hook|uppercut|head|roundhouse|superkick|axe|wheel_kick|heel_drop|crescent/.test(action))
    return "head";
  return "body";
}
export function contactZone(action) {
  if (action==="pendulum_sweep" || action==="backspin_sweep")return "leg";
  if (action==="shovel_hook" || action==="short_hook" || action==="tie_knee") return "body";
  if (action==="rail_cross" || action==="arc_kick" || action==="shining_wizard_kick") return "head";
  return strikeZone(action);
}
export function hitBalance(f, p, move, tick, rules = 2) {
  const physics = fighters[p.id]?.physics,
    source = fighters[f.id]?.physics;
  const load =
    rules >= 3 && physics && source
      ? limit(
          Math.sqrt(source.massKg / physics.massKg) *
            (0.78 + source.muscleStrength * 0.25),
          0.71,
          1.31,
        )
      : 1;
  const reserve = p.poise ?? 100,
    fatigue = 1 - Math.min(1, p.stamina / 86);
  const running = p.runTicks > 12 ? 1.16 : 1;
  const cost =
    (8 + move.damage * 0.42 + move.knockdownStrength * 19) *
    (1 + fatigue * 0.22) *
    running *
    load;
  p.poise = Math.max(0, reserve - cost);
  const fall =
    move.category === "finisher" ||
    (p.poise <= 2 && (move.knockdownStrength >= 0.24 || p.hp < 35));
  const mode = fall
    ? "fall"
    : p.poise < 36
      ? "reel"
      : p.poise < 65
        ? "stagger"
        : "check";
  const duration = { fall: 25, reel: 21, stagger: 14, check: 8 }[mode]+(f.flight?Math.round(7*move.knockdownStrength):0);
  const zone = contactZone(f.action);
  const motion=rules>=26 && variation(f);
  const contactSpeed=rules>=26?Math.min(1.24,1+(f.stepIn?.travel??0)*.18+Math.min(4,p.speed??0)*.014):1;
  p.reaction = {
    t: tick,
    angle: f.angle,
    ...(f.flight?{flight:profiles[f.action].sell}:{}),
    ...(rules>=33 && (move.id.endsWith("_slap") || move.id==="headbutt")?
      {direct:move.id==="headbutt"?"brow":"palm"}:{}),
    ...(rules>=25 && strikes[f.action]?.sell?{accent:strikes[f.action].sell}:{}),
    ...(motion?{accent:motion.sell}:{}),
    side:f.flight?f.flight.side:
      rules >= 3 && /^(left|right)_hook$/.test(f.action)
        ? f.action === "left_hook"
          ? -1
          : 1
        : (rules>=25?(f.strikeKey==="K"?f.kicks:f.chain):f.chain + f.kicks) % 2
          ? 1
          : -1,
    zone,
    mode,
    duration,
    travel:
      Math.min(0.52, 0.025 + move.knockback * 0.13) * (fall ? 0.65 : 1) * load,
  };
  if (rules >= 3) {
    const reaction = p.reaction;
    reaction.impulse = limit(cost * contactSpeed / 27, 0.36, 1.26);
    reaction.settle = Math.round(
      11 + (1 - (physics?.balanceRecovery ?? 0.7)) * 12 + fatigue * 5,
    );
  }
  return { fall, duration };
}
export function recoverBalance(f, tick, rules = 2) {
  const hit = f.reaction;
  if (hit) {
    const age = tick - hit.t;
    if (
      age > 0 &&
      age <= hit.duration &&
      (f.mode === "stun" || f.mode === "down")
    ) {
      const ease = (t) => 1 - (1 - t) ** 3;
      const d =
        hit.travel *
        (ease(age / hit.duration) - ease((age - 1) / hit.duration));
      f.x += Math.sin(hit.angle) * d;
      f.z += Math.cos(hit.angle) * d;
    }
    if (age < 64) return;
  }
  if (f.mode === "ready")
    f.poise = Math.min(
      100,
      f.poise +
        (f.guard ? 0.26 : 0.19) *
          (0.82 + (f.stats?.stamina ?? 55) * 0.003) *
          (rules >= 3
            ? 0.67 + (fighters[f.id]?.physics.balanceRecovery ?? 0.7) * 0.46
            : 1),
    );
  if (f.mode === "down") f.poise = Math.min(55, f.poise + 0.32);
}
