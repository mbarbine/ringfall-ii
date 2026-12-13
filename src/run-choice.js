// src/run-choice.js
import {runningPunch as previousPunch} from "./combat-intent.js";
import { moves, venues } from "./league.js";
import { inStride } from "./running.js";
import { cutsTable, tableOnFloor } from "./table.js";
import { loosePiece } from "./environment.js";

export const runLabel = {rebound:"Line",running_uppercut:"Uppercut",diving_forearm:"Forearm"};
export const leapingPunch = id => id==="running_uppercut" || id==="diving_forearm";

// Select once at commitment, never mid-flight. Both new strikes use an
// ordinary punch window. Guard, parry and a sidestep still decide contact.
export function runningPunch(m,f,p) {
  if(m.version===21 && !m.runway)return previousPunch(f,p);
  if (m.version<22 || m.options.mode==="training" || !inStride(f) ||
      !p || p.outside!==f.outside || !["ready","stun","attack","taunt"].includes(p.mode))
    return "rebound";
  const range=Math.hypot(p.x-f.x,p.z-f.z);
  // A retreat and a lateral run can carry old sprint ticks. Neither
  // should turn into an automatic flying attack at a bystander.
  const toward=(p.x-f.x)*f.vx+(p.z-f.z)*f.vz;
  if(toward<.7*range)return "rebound";
  const v=venues[m.options.venue];
  const corner=v.ring && !p.outside && Math.abs(p.x)>v.x-1.15 && Math.abs(p.z)>v.z-1.15;
  const barrier=tableOnFloor(m,f) && cutsTable(m.table,f,p,.27);
  const last=f.recentStrikes?.at(-1);
  if(!barrier && last!=="diving_forearm" && range>=1.7 && range<=moves.diving_forearm.maximumRange &&
      !corner && !loosePiece(m,p,.98) && f.stamina>=moves.diving_forearm.staminaCost &&
      (f.rebound>0 || f.runTicks>18 || f.coast>0 || (f.read?.rush>.68 && f.read.back>.42)))return "diving_forearm";
  if(!barrier && range>=.85 && range<=moves.running_uppercut.maximumRange &&
     f.stamina>=moves.running_uppercut.staminaCost && last!=="running_uppercut" &&
     (last==="rebound" || p.guard || p.mode==="stun" || corner || loosePiece(m,p,.98)))
    return "running_uppercut";
  return "rebound";
}
