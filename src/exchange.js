// src/exchange.js
import {strikes} from "./spotbook.js";
// Shared by the room authority, local input buffer and the contact solver.
// Keep the swept limb active only while it is near full extension.
export function contactEnd(move) {
  return move.anticipationDuration +
    Math.min(move.activeDuration, move.animationKey === "kick" ? .15 : .105);
}

// The contact solver uses seconds derived from integer ticks. Reuse its
// exact comparison (not a rounded wind-up) to avoid scheduling pre-contact
// work without changing any authored contact boundary.
export function strikeWindow(move,age,hz=60){
 const last=Math.floor(contactEnd(move)*hz);
 if(age===last+1)return "expire";
 return age<=last&&age*(1/hz)>=move.anticipationDuration?"active":"idle";
}
export function linkTime(move, version) {
  // Use the actual contact window. A second press can start on retraction,
  // with extra recovery still owed for a miss, an evade or a block.
  if(version>=31 && ["quick","heavy"].includes(move.category) && !["spear","rebound","running_uppercut","diving_forearm","jumping_knee"].includes(move.id)) {
    const extra=strikes[move.id]?.since===31 ? 0 : move.damage>=14 ? 4 : 2;
    return (Math.floor(contactEnd(move)*60)+1+extra)/60;
  }
  return version >= 9 ? contactEnd(move) + .107 :
    move.anticipationDuration + move.activeDuration + .04;
}

export function followUp(prefix, input, version) {
  // A clean opening earns one alternate second beat. A direction
  // still takes priority and a blocked opener earns no shortcut.
  if(version>=13 && input.guard && !input.run && Math.hypot(input.x,input.z)<.48) {
    if(prefix==="P") return input.act==="punch"?"check_hook":"switch_low_kick";
    if(prefix==="K") return input.act==="punch"?"corkscrew_uppercut":"pendulum_high_kick";
  }
  if (version < 9 || input.guard || input.run || Math.hypot(input.x,input.z) >= .48) return;
  if (prefix === "P") return input.act === "punch" ? "rail_cross" : "step_kick";
  if (prefix === "K") return input.act === "punch" ? "shovel_hook" : "arc_kick";
}

// The original event keeps its type for archived highlights and challenges.
// A guard event belongs to the blocker. The attacker is always explicit here.
export function resolveStrike(event, f, p, outcome, before) {
  return Object.assign(event, {
    outcome, attacker:f.slot, defender:p.slot, move:f.action,
    axis:f.angle, loss:Math.round(Math.max(0,before-p.hp)*100)/100,
  });
}

export function exchangeLabel(event, seat) {
  if (!event.outcome) return event.label;
  const local = event.attacker === seat;
  const defending = event.defender === seat;
  const outcome = event.outcome;
  const call = event.weave ? (defending ? "Stepped outside" : "Slipped past") : event.type==="parry" ? (defending ? "Parry" : "Turned aside") :
    event.counter && outcome==="hit" ? (defending ? "Counter taken" : "Counter landed") :
    outcome === "hit" ? (defending ? "Hit taken" : "Landed") :
    outcome === "block" ? (defending ? "Guarded" : "Blocked") :
    outcome === "evade" ? (defending ? "Evaded" : "Dodged") :
    outcome === "short" ? "Out of reach" : "Miss";
  const who = local || (defending && ["hit","evade","block"].includes(outcome)) ? "" :
    defending ? "Rival · " : "P"+(event.attacker+1)+" ";
  return who + call + " · " + event.label;
}

// Shorten the contact volume to the limb doing the work. Range left after
// footwork is measured heel-to-heel, independently of camera or mesh quality.
export function reachLimit(move) {
  // The slip cross is thrown on the short side of the stance. It can
  // reach after stepping into a parry, but not after the opponent retreats.
  // Switch hands use a shorter final step. Only score when the wrist can
  // cross the target plane on the shortest fitted reach.
  // The low switch and short calf cut reach less far than their source
  // motions. Use the same bound in assisted selection and scoring.
  if(move.id==="shuffle_punch")return .90;
  if(move.id==="sparrow_low_kick")return 1.10;
  if (strikes[move.id]?.since>=25 && move.animationKey!=="kick") return Math.min(1.075,move.maximumRange);
  if (move.id==="return_high_cross") return 1.04;
  if (move.id==="spear") return .98;
  if (move.id==="headbutt") return .89;
  if (/knee|wizard/.test(move.id)) return .89;
  if (move.animationKey!=="kick" || move.id==="rebound") return move.maximumRange;
  if (/high|roundhouse|hook|arc_kick|axe|superkick|wheel_kick|heel_drop|crescent/.test(move.id)) return .97;
  if (/calf|shin_|sweep|reap|low_kick/.test(move.id)) return 1.26;
  return 1.12;
}
