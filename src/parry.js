// src/parry.js
import { moves, moveAt } from "./league.js";
import { contactZone } from "./impact.js";
import { sample } from "./initiative.js";

export const parryTicks=8, returnTicks=26;
const cooldown=30;
export const weaving=m=>m.version>=19 && m.options.mode==="training" && m.options.drill==="weave";
export const rehearsing=m=>weaving(m) || (m.options.mode==="training" && m.options.drill==="parry");
export const weaveTicks=6;

// Project the stick onto the tangent of the line between the wrestlers.
export function weaveSide(m,f,p,input) {
  if(input.act!=="dodge" || f.mode!=="ready" || f.stamina<7 || !p ||
      p.target!==f.slot || !deflectable(p) || f.outside!==p.outside)return 0;
  const left=Math.ceil(moveAt(p.action,m.version).anticipationDuration*60)-p.age;
  if(left<1 || left>weaveTicks)return 0;
  const dx=p.x-f.x, dz=p.z-f.z, d=Math.hypot(dx,dz);
  if(!d || d>1.42)return 0;
  const lateral=(input.x*dz-input.z*dx)/d;
  return Math.abs(lateral)>=.48 ? Math.sign(lateral) : 0;
}

// Sample both guard edges before either seat advances. A tap stays live for
// the whole catch window, but a held button cannot pay out twice.
export function guardEdge(m,f,input) {
  if(m.options.mode==="training" && (!rehearsing(m) || weaving(m)))return;
  if(f.mode==="ready" && input.guard && !f.guardHeld && !input.act &&
      f.stamina>=8 && m.tick-(f.lastGuard??-cooldown)>=cooldown) {
    f.guardStart=f.lastGuard=m.tick;
  }
  f.guardHeld=input.guard;
  if(input.act || f.mode!=="ready" || m.tick-f.guardStart>=parryTicks) f.guardStart=null;
  if(f.guardStart!=null) input.guard=true;
}

export function deflectable(f) {
  return f.mode==="attack" && f.strikeKey && !f.hit &&
    ["quick","heavy","flight"].includes(moves[f.action]?.category) && contactZone(f.action)!=="leg" &&
    !/knee|wizard|spear|head|stiff_arm|rebound|prop/.test(f.action);
}
export function catchStrike(m,defender,attacker) {
  const side=attacker.flight?attacker.flight.side:attacker.action==="left_hook"?-1:attacker.action==="right_hook"?1:
    (moves[attacker.action].animationKey==="kick"?attacker.kicks:attacker.chain)%2?1:-1;
  defender.guardStart=null;
  defender.guardContact={parry:true,t:m.tick,until:m.tick+returnTicks,
    attacker:attacker.slot,side,force:.54};
  defender.blocks++;
  defender.stamina=Math.max(0,defender.stamina-3);
  defender.combo=attacker.combo=attacker.buffer=null;
  // Hold the original recovery pose until the last possible catch-and-drag.
  attacker.duration=Math.max(attacker.duration,attacker.age+returnTicks+2);
}

export function returnOpen(m,f,p) {
  const c=f.guardContact;
  return !!(c?.parry || c?.weave && c.evaded) && c.t<=m.tick && m.tick<=c.until && f.mode==="ready" &&
    p?.slot===c.attacker && !p.eliminated && p.mode==="attack" && p.hit && p.target===f.slot &&
    p.outside===f.outside && Math.hypot(f.x-p.x,f.z-p.z)<=1.4;
}

// An edge issued after painting this frame is consumed on the next step.
// Keep returnOpen inclusive for authority, recorded input and CPU decisions.
export function returnPreview(m,f,p) {
  return returnOpen(m,f,p) && (m.version<39 || m.tick<f.guardContact.until);
}

// Resolve the same response for the controls, local simulation and room.
// Low stamina falls back to the neutral return at its normal cost.
const neutral={punch:{id:"return_high_cross",label:"Cross"},kick:{id:"return_sweep_kick",label:"Sweep"}};
const up={punch:{id:"corkscrew_uppercut",label:"Uppercut"},kick:{id:"wheel_kick",label:"Crescent"}};
const across={punch:{id:"check_hook",label:"Hook"},kick:{id:"step_kick",label:"Boot"}};
const down={punch:{id:"shovel_hook",label:"Shovel"},kick:neutral.kick};
export function returnOptions(m,f,{x=0,z=0}={}) {
  if(m.version<15 || Math.max(Math.abs(x),Math.abs(z))<.48)return neutral;
  const row=Math.abs(x)>Math.abs(z) ? across : z<0 ? up : down;
  const afford=key=>f.stamina>=moves[row[key].id].staminaCost ? row[key] : neutral[key];
  return {punch:afford("punch"),kick:afford("kick")};
}

// A sparring partner teaches the same timing used by the room server.
export function trainingPartner(m,f,p) {
  if(f.mode!=="ready" || p.mode!=="ready")return {};
  const d=Math.hypot(f.x-p.x,f.z-p.z);
  if(d>1.12)return {x:(p.x-f.x)/d,z:(p.z-f.z)/d};
  // Align contact with the lesson marker, including the faster uppercut.
  const start=m.version>=38?78-Math.ceil(moveAt("uppercut",m.version).anticipationDuration*60):60;
  return m.tick%120===start?{act:"punch",z:-1}:{};
}

export function defend(m,f,p) {
  if(f.mode!=="ready" || m.options.mode==="training")return;
  if(returnOpen(m,f,p)) {
    const t=f.guardContact.t, roll=sample(m,f,t,811);
    const delay={rookie:20,normal:14,hard:9}[m.options.difficulty];
    if(m.tick-t<delay+Math.floor(roll*7))return {guard:true};
    if(m.version>=28) {
      const last=m.events.findLast(e=>e.attacker===f.slot && e.outcome==="hit")?.move;
      const d=Math.hypot(p.x-f.x,p.z-f.z);
      const time=f.guardContact.until-m.tick;
      const choices=[
        {act:"punch"},{act:"punch",z:1},{act:"punch",z:-1},{act:"punch",x:f.guardContact.side},
        {act:"kick"},{act:"kick",x:f.guardContact.side},{act:"kick",z:-1}
      ];
      // Late parries reward compact replies. Keep the drag as a change
      // of pace and the cross as a last resort on low stamina.
      if(f.stamina>=moves.arm_drag.staminaCost && last!=="arm_drag" &&
         sample(m,f,t,844)<.26)return {act:"grapple"};
      let best,score=-Infinity;
      for(const [i,cmd] of choices.entries()) {
        const {id}=returnOptions(m,f,cmd)[cmd.act],a=moves[id];
        if(f.stamina<a.staminaCost || (i && id===neutral[cmd.act].id && (cmd.z || cmd.x)))continue;
        const gap=d-(cmd.act==="punch"?1.23:1.42);
        const value=sample(m,f,t,853+i)-(id===last?2:0)-
          Math.max(0,a.anticipationDuration*60-time)*.046-Math.max(0,gap)*5;
        if(value>score){best=cmd;score=value;}
      }
      return best ?? {};
    }
    const answer=sample(m,f,t,817);
    if(m.version>=15 && f.stamina>=14 && answer>=.34) {
      // Short answers land sooner. A late catch gives the rival a chance
      // to recover before a longer arc makes contact.
      const act=answer<.61?"punch":"kick";
      const lane=sample(m,f,t,821);
      if(lane<.37)return {act,z:-1};
      if(lane<.68)return {act,x:f.guardContact.side};
      if(act==="punch" && lane<.83)return {act,z:1};
      return {act};
    }
    return {act:answer<.34 && f.stamina>=11?"grapple":answer<.69?"punch":"kick"};
  }
  if(!deflectable(p) || p.target!==f.slot || p.age<6 || f.guardHeld || f.stamina<16 ||
     f.outside!==p.outside || Math.hypot(f.x-p.x,f.z-p.z)>1.32)return;
  const remaining=Math.ceil(60*moveAt(p.action,m.version).anticipationDuration)-p.age;
  if(remaining>6 || remaining<2 || m.tick-(f.lastGuard??-cooldown)<cooldown)return;
  const odds={rookie:.04,normal:.14,hard:.24}[m.options.difficulty];
  if(m.version>=19 && sample(m,f,m.tick-p.age,827)<odds*.65) {
    const side=sample(m,f,m.tick-p.age,829)<.5?-1:1;
    const angle=Math.atan2(p.x-f.x,p.z-f.z);
    return {act:"dodge",x:side*Math.cos(angle),z:-side*Math.sin(angle)};
  }
  if(sample(m,f,m.tick-p.age,809)<odds)return {guard:true};
}
