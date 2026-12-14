// src/combat-intent.js
// Neutral presses choose a fitting authored strike. Directions, momentum and
// confirmed strings are resolved before this choice; no random draw is used.
import {fighters,moves} from "./league.js";
import {contactZone} from "./impact.js";
import {reachLimit} from "./exchange.js";

export function matchesButton(id,act) {
  const move=moves[id];
  if(!move)return false;
  if(act==="punch")return id==="rebound" || ["jab","heavyStrike"].includes(move.animationKey) && id!=="headbutt";
  return act==="kick" && move.animationKey==="kick" && id!=="rebound";
}

export function runningPunch(f,p) {
  const range=Math.hypot(p.x-f.x,p.z-f.z);
  const toward=((p.x-f.x)*f.vx+(p.z-f.z)*f.vz)/(range||1);
  const prior=f.recentStrikes??[];
  const close=range<1.25;
  const pool=close?["running_uppercut","rebound"]:
    ["rebound","diving_forearm","running_uppercut"];
  const eligible=pool.filter(id=>f.stamina>=moves[id].staminaCost &&
    (id==="rebound" || toward>.7 && range>.84 && range<=moves[id].maximumRange));
  return eligible.sort((a,b)=>{
    const score=id=>(close && id==="running_uppercut"?4:id==="rebound"?2:0)-
      prior.reduce((sum,old,i)=>sum+(old===id?3+i:0),0);
    return score(b)-score(a);
  })[0]??"rebound";
}

export function contextualStrike(f,p,input) {
  if(input.guard || Math.max(Math.abs(input.x??0),Math.abs(input.z??0))>=.48)return;
  const punch=input.act==="punch",fighter=fighters[f.id];
  const authored=punch?fighter.style.chain:fighter.kicks;
  const fallback=punch?"jab":"front_kick";
  const pool=[...new Set([...authored,...(punch?["jab","left_hook","right_hook","uppercut","low_punch"]:
    ["front_kick","calf_kick"])])];
  const range=Math.hypot(p.x-f.x,p.z-f.z);
  const side=Math.sin(p.angle-Math.atan2(f.x-p.x,f.z-p.z));
  const momentum=Math.hypot(f.vx,f.vz);
  const recent=f.recentStrikes??[];
  const eligible=pool.filter(id=>{
    const move=moves[id];
    if(!matchesButton(id,input.act) || id==="combo" || f.stamina<move.staminaCost)return false;
    const advance=punch?.38:.55;
    if(range>Math.min(move.maximumRange,reachLimit(move)+advance))return false;
    if(/jump|fly|tornado|spin|bicycle|scissor|overhead|enzuigiri|capoeira|dragon|scorpion/.test(id) &&
      (range<1.2 || f.stamina<move.staminaCost+6 ||
        momentum<1.5 && !["stun","taunt"].includes(p.mode)))return false;
    return true;
  });
  const score=id=>{
    const zone=contactZone(id),short=/hook|uppercut|low_punch|knee|shin|calf/.test(id);
    let value=id===authored[0]?6:authored.includes(id)?1.2:0;
    if(range<.94)value+=short?3:-.5;
    if(range>1.3)value+=short?-2:1;
    if(p.guard)value+=zone==="leg"?2.5:zone==="body"?1.3:-1.2;
    if(id==="left_hook" && side<-.3 || id==="right_hook" && side>.3)value+=1.5;
    if(f.stamina-moves[id].staminaCost<12)value-=3;
    recent.forEach((prior,i)=>{if(prior===id)value-=(5-recent.length+1+i)*1.5;});
    return value;
  };
  // Outside every legal reach, show a plain attempt and let contact report
  // the miss. Never fabricate travel or silently turn a punch into a kick.
  return eligible.sort((a,b)=>score(b)-score(a) || pool.indexOf(a)-pool.indexOf(b))[0]??fallback;
}
