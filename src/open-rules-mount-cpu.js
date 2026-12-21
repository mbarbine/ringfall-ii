import {freeEscapeOpen,mountedTiming} from "./free-mount.js";
// src/open-rules-mount-cpu.js
// Only the explicitly opted-in local Open Rules runner invokes these policies.
import {sample} from "./initiative.js";
export function mountDecision(f,roll=.5){
 const g=f.matPlay;
 if(f.mode!=="mat"||g?.id!=="mount"||!g.landed||g.evade)return;
 if(g.bridge||g.freeStrike)return {};
 const next=f.age+1,count=g.freeCount??0,since=next-(g.impact??next);
 if(g.freeHold)return next-g.freeHold.at>=36?{act:"dodge"}:{};
 if(f.stamina<7||count>=3&&since>=16)return {act:"dodge"};
 if(count>=3||since<18||next<(g.freeReady??0))return {};
 // A defended exchange keeps its reliable alternating sequence.
 if(!count||g.block)return {act:count%2===0?"punch":"kick"};
 const previous=g.impacts?.at(-1),technique=f.stats?.technique??70;
 // Heavy routes are local-only and never replace the first or blocked beat.
 if(count===1&&f.stamina>=20&&(f.stats?.power??0)>=80){
   if(roll<.20&&!previous?.brow)return {act:"headbutt"};
   if(roll<.45&&!previous?.elbow)return {act:"slam"};
 }
 if(count===2&&technique>=85&&f.stamina>=22&&roll<.35)return {act:"grapple"};
 if(count===2&&!previous?.smack&&f.stamina>=10&&roll<.72)return {act:"smack"};
 return {act:previous?.body?"punch":"kick"};
}
export function defenseDecision(f,roll=.5){
 const g=f.matPlay;
 if(f.mode!=="grounded"||g?.id!=="mount"||!g.landed||g.evade)return;
 if(g.bridge)return {};
 if(!g.freestyle)return {};
 const next=f.age+1,after=next-(g.impact??next);
 const skill=Math.min(.9,Math.max(.2,.35+((f.stats?.technique??70)-70)*.012));
 if(g.freeHold){
   // With only one escape left, react before pressure drains the last
   // point on tick 18. Better-rested defenders retain the normal cadence.
   const elapsed=next-g.freeHold.at;
   const react=elapsed===20 || (elapsed===16 && f.stamina<7);
   if(react && freeEscapeOpen(f,g,next) && roll<skill)return {act:"grapple"};
   return {guard:f.stamina>=4};
 }
 if(g.freeStrike){
   const until=g.freeStrike.at-next;
   // Read the long, visible elbow/headbutt gather. With little reserve,
   // one early escape avoids a block that would strand us under the rider.
   const {windup}=mountedTiming(g.freeStrike.brow,g.freeStrike.elbow);
   if(windup>6 && until===windup-4 && f.stamina<10 && freeEscapeOpen(f,g,next) && roll<skill)
     return {act:"dodge"};
   // Commit defense only after the first two visible wind-up ticks.
   return {guard:until>=0&&until<=4&&f.stamina>=4&&roll<skill};
 }
 if(g.block&&(g.freeCount??0)>0&&after===6&&f.stamina>=9&&roll<skill)return {act:"grapple",guard:true};
 if((g.freeCount??0)>0&&after===14&&f.stamina>=6&&roll<skill*.55)return {act:"dodge"};
 return {};
}
export function openRulesMountCPU(f,m){
  const g=f.matPlay;
  if(g?.id!=="mount")return;
  const epoch=m.tick-f.age+(g.freeStrike?.at??g.freeHold?.at??g.impact??0);
  const roll=sample(m,f,epoch,48029);
  return f.mode==="grounded"?defenseDecision(f,roll):mountDecision(f,roll);
}
