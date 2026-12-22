import {bookedPower} from './signature-cue.js';
import {gripSelection} from "./grip-policy.js";
// src/grip-intent.js
// Throw previews and commitment use the same explicit release grammar.
import {fighters} from "./league.js";
import {throwChoice} from "./movebook.js";
import {chooseThrow} from "./fight-sense.js";

export function gripContest(a,b) {
  const strength=f=>.35*f.stats.power+.5*f.stats.technique+.15*Math.min(100,f.stamina);
  const difference=strength(a)-strength(b);
  return Math.abs(difference)<4?null:difference>0?a:b;
}

export function gripThrow(m,f,p,input) {
  f=gripSelection(m,f,p);
  const dedicated=(input.requestedAct??input.act)==="throw";
  const across=(input.x??0)*Math.cos(f.angle)-(input.z??0)*Math.sin(f.angle);
  const drive=(input.x??0)*Math.sin(f.angle)+(input.z??0)*Math.cos(f.angle);
  if(input.guard && !f.rear)return Math.abs(across)>.47?"arm_drag":"takedown";
  // A confirmed standing string books its power release at acquisition.
  // Explicit Throw and Action keep that earned route after the hand grammar
  // changes; inside strikes and a deliberate takedown keep their own choices.
  if(bookedPower(m,f)) {
    const power=fighters[f.id].style.powerMoves;
    return power[(f.chain+f.kicks)%power.length];
  }
  if(!dedicated && !input.guard && f.hype>=75)return "signature_"+f.id;
  if(f.rear)return Math.abs(across)>.47?"olympic_slam":drive>.47?"full_nelson_slam":"german_suplex";
  const fallback=throwChoice(f.id,{...input,act:"action"});
  return chooseThrow(m,f,p,{...input,act:"action"},fallback)??fighters[f.id].style.powerMoves[0];
}
