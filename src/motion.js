import {staminaCap} from "./kinetic-recovery.js";
// Individual silhouettes use the original style and an authored stance, cadence and way off the mat.
import { fighters } from "./league.js";
import { gaitProfile } from "./locomotion.js";
import { locomotionProfile } from "./locomotion-profiles.js";

function style(name, lead, guard, width, lean, gait, gesture, recovery, tempo) {
  return { name, lead, guard, width, lean, gait, gesture, recovery, tempo };
}
export const motion = {
  chad: style("Claw lead", -1, 0.62, 0.05, 0.17, "stalk", "claw", "post", 0.9),
  holly_claw: style(
    "Low collar tie",
    1,
    0.61,
    0.12,
    0.27,
    "drive",
    "reach",
    "kneel",
    1.02,
  ),
  chad_young: style(
    "Spring-loaded claw",
    1,
    0.78,
    0.02,
    0.12,
    "skip",
    "claw",
    "spring",
    1.23,
  ),
  dale: style(
    "Jungle march",
    1,
    0.22,
    0.13,
    -0.055,
    "march",
    "square",
    "kneel",
    0.78,
  ),
  dale_young: style(
    "Shoulder feint",
    -1,
    0.5,
    0.08,
    0.03,
    "drive",
    "shrug",
    "roll",
    1.1,
  ),
  thomas: style(
    "High collar",
    -1,
    0.88,
    0.08,
    0.12,
    "march",
    "reach",
    "post",
    0.84,
  ),
  atlas: style(
    "Wide orbit",
    1,
    0.4,
    0.17,
    -0.09,
    "rock",
    "orbit",
    "brace",
    0.72,
  ),
  sonny: style(
    "Sixxshot shuffle",
    -1,
    0.94,
    0.015,
    0.08,
    "shuffle",
    "flick",
    "spring",
    1.32,
  ),
  sonny_young: style(
    "Switch-foot spring",
    1,
    0.74,
    0.025,
    0.15,
    "skip",
    "switch",
    "roll",
    1.43,
  ),
  wrecking_ball: style(
    "Ballast",
    1,
    0.19,
    0.18,
    0.21,
    "stomp",
    "square",
    "brace",
    0.68,
  ),
  steve: style(
    "Lightning check",
    1,
    0.9,
    0.045,
    0.02,
    "skip",
    "flick",
    "post",
    1.17,
  ),
  vex: style(
    "Sidewinder",
    -1,
    0.7,
    0.055,
    -0.05,
    "glide",
    "switch",
    "roll",
    1.3,
  ),
  john: style(
    "Locomotive",
    -1,
    0.38,
    0.12,
    0.29,
    "drive",
    "pump",
    "brace",
    0.95,
  ),
  justin: style(
    "Chef's flourish",
    1,
    0.58,
    0.04,
    -0.08,
    "glide",
    "orbit",
    "post",
    1.08,
  ),
  mondo: style(
    "Mask feint",
    -1,
    0.56,
    0.135,
    0.24,
    "rock",
    "switch",
    "roll",
    1.19,
  ),
  nova: style(
    "Wrist trap",
    1,
    0.69,
    0.095,
    0.22,
    "stalk",
    "reach",
    "kneel",
    0.98,
  ),
  gil: style(
    "Field step",
    -1,
    0.81,
    0.07,
    0.16,
    "march",
    "check",
    "spring",
    1.13,
  ),
  josh: style(
    "Counter shell",
    1,
    0.98,
    0.105,
    0.14,
    "stalk",
    "check",
    "brace",
    0.91,
  ),
  chelsea: style(
    "Whiplash sway",
    -1,
    0.58,
    0.035,
    -0.07,
    "glide",
    "flick",
    "spring",
    1.26,
  ),
  brick: style(
    "Mercy stance",
    -1,
    0.37,
    0.15,
    0.09,
    "stomp",
    "shrug",
    "post",
    0.83,
  ),
  britt: style(
    "Cross-step trap",
    1,
    0.73,
    0.065,
    0.18,
    "shuffle",
    "reach",
    "roll",
    1.15,
  ),
  beer_bandit_bill: style(
    "Bandit slip",
    -1,
    0.52,
    0.08,
    -0.055,
    "shuffle",
    "orbit",
    "spring",
    1.06,
  ),
  beer_bandit_ted: style(
    "Last-call sway",
    1,
    0.34,
    0.14,
    0.065,
    "rock",
    "shrug",
    "kneel",
    0.88,
  ),
};
const gaits = {
  stalk: [0.94, 0.055, 0.012, 0.045],
  drive: [1.02, 0.09, 0.034, 0.07],
  march: [0.96, 0.17, 0.042, 0.065],
  skip: [0.85, 0.16, 0.065, 0.065],
  shuffle: [0.72, 0.075, 0.037, 0.11],
  rock: [0.88, 0.09, 0.023, 0.15],
  glide: [1.02, 0.055, 0.012, 0.09],
  stomp: [0.82, 0.145, 0.045, 0.1],
};
export const smooth = (v) => {
  const t = Math.max(0, Math.min(1, v));
  return t * t * (3 - 2 * t);
};
// Blend authored rows in the fighter's local frame. Keep a single gait
// clock for all directions and fade the directional bias away at rest.
export function directionalGait(gait,f,run) {
  const forward=f.vx*Math.sin(f.angle)+f.vz*Math.cos(f.angle);
  const lateral=f.vx*Math.cos(f.angle)-f.vz*Math.sin(f.angle);
  const total=Math.max(.6,Math.abs(forward)+Math.abs(lateral));
  const side=Math.abs(lateral)/total,back=Math.max(0,-forward)/total;
  const tired=Math.max(smooth((60-f.hp)/20),smooth((.5-f.stamina/staminaCap(f))/.4));
  const result={lift:0,bounce:0,sway:0,dutyShift:0};
  function add(family,w){
    if(w<=0)return;
    const a=locomotionProfile(family,gait),b=locomotionProfile(family,gait,true);
    result.lift+=w*(a.lift+(b.lift-a.lift)*tired);
    result.bounce+=w*(a.bounce+(b.bounce-a.bounce)*tired);
    result.sway+=w*(a.sway+(b.sway-a.sway)*tired);
    result.dutyShift+=w*(a.dutyShift+(b.dutyShift-a.dutyShift)*tired);
  }
  add("gait",(1-side-back)*(1-run));
  add("backpedal",back*(1-run));
  add("lateral",side*(1-run));
  add("sprint",run);
  return result;
}

export function movement(id, tick, distance, speed, hp = 100, gaitPhase, walker=null) {
  const p = motion[id],
    source = fighters[id].style;
  const [length, oldLift, oldBounce, sway] = gaits[p.gait];
  const gait=Number.isFinite(gaitPhase)?gaitProfile(id,speed):null;
  // Locomotion profiles own the visible lift, bounce and sway for the
  // context this call is in (sprint at speed, the tired variant late in a
  // match); gaitProfile keeps the phase clock, stride length and duty
  // base it already owned, with the profile's duty shift applied.
  const profile=walker && gait ? directionalGait(p.gait,walker,gait.run)
    : locomotionProfile(speed>=3?"sprint":"gait",p.gait,(100-hp)/100>=.5);
  const lift=profile?.lift??gait?.lift??oldLift, bounce=profile?.bounce??gait?.bounce??oldBounce;
  const swayBase=profile?.sway??sway;
  const strideLength = gait?.strideLength??length * source.stride,
    swing = Math.sin((gait?gaitPhase:distance/strideLength)*2*Math.PI);
  const rhythm = (tick / 60) * p.tempo,
    breath = Math.sin(rhythm * 3.2),
    pulse = Math.sin(rhythm * 4.3);
  const drive = smooth(speed / 2.3),
    tired = (100 - hp) / 100;
  const accent = (0.5 + 0.5 * Math.sin(rhythm * 2.4)) ** 5;
  return {
    ...p,
    strideLength,
    duty:gait?.duty==null?undefined:Math.min(.95,Math.max(.05,gait.duty+(profile?.dutyShift??0))),
    lift,
    travel: drive,
    swing,
    breath,
    pulse,
    accent,
    height:
      -0.072 -
      0.43 * p.width -
      0.067 * p.lean -
      0.025 * tired +
      0.012 * breath * (1 - drive) +
      bounce * drive * (gait?Math.cos((gaitPhase+.09)*4*Math.PI)*.5:swing*swing-.38),
    sway: swayBase * (drive * swing + 0.22 * pulse * (1 - drive)),
    twist:
      source.turn * 0.42 +
      p.lead * (0.13 + 0.1 * p.guard) +
      swing * drive * 0.12 * source.armSwing,
    stagger: p.lead * (0.07 + 0.1 * p.guard),
    recoveryTicks: Math.round(
      (p.recovery === "spring"
        ? 28
        : p.recovery === "roll"
          ? 36
          : p.recovery === "kneel"
            ? 47
            : 41) / p.tempo,
    ),
  };
}
export function handAccent(style, side) {
  const lead = side === style.lead,
    a = style.accent,
    b = style.breath;
  switch (style.gesture) {
    case "claw":
      return lead ? [0.12 * a, 0.22 * a, 0.47 + 0.28 * a] : [0, 0.08 * b, 0];
    case "reach":
      return lead ? [0.12, 0.1 * b, 0.44] : [-0.06, 0.1, 0.12];
    case "flick":
      return lead ? [-0.15 * a, 0.26 * a, 0.34 * a] : [-0.1, 0.2, 0];
    case "square":
      return [0.21, 0.04 * b, -0.15];
    case "orbit":
      return lead
        ? [0.23 * style.pulse, 0.18 * b, 0.2 + 0.22 * a]
        : [0.12, 0.05, 0];
    case "shrug":
      return [0.09, 0.28 * a, 0.08];
    case "pump":
      return [0, 0.16 * side * b, 0.2 * side * style.pulse];
    case "switch":
      return [0.1 * side * b, 0.17 * side * style.pulse, 0.23 * side * b];
    default:
      return [-0.14, 0.2 + 0.1 * b, lead ? 0.2 : 0];
  }
}
export function recoveryPose(kind, progress, lead) {
  const u = smooth(progress),
    arch = Math.sin(Math.PI * u);
  const fold =
    kind === "kneel"
      ? 0.63
      : kind === "post"
        ? 0.49
        : kind === "roll"
          ? 0.35
          : kind === "brace"
            ? 0.58
            : 0.2;
  const twist = {
    post: 0.48,
    roll: 1.18,
    spring: -0.26,
    brace: 0.11,
    kneel: -0.5,
  }[kind];
  return {
    pitch: -1.49 * (1 - u) + fold * arch,
    roll: lead * twist * arch,
    yaw: -lead * twist * 0.5 * arch,
    height:
      0.16 * (1 - u) -
      fold * 0.39 * arch +
      (kind === "spring"
        ? 0.21 * Math.sin(Math.PI * smooth((u - 0.4) / 0.6))
        : 0),
    brace: arch,
    knee: kind === "spring" ? arch * 0.65 : arch,
  };
}
