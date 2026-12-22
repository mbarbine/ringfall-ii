// src/guard-response.js
import {moveAt,venues} from "./league.js";
import {inStride} from "./running.js";
import {contactZone} from "./impact.js";
import {deflectable,weaveTicks} from "./parry.js";
import {cutsTable,tableOnFloor} from "./table.js";

export const guardPolicy="read-v1";
export const readsGuard=m=>m?.version===39 && m.options?.guardPolicy===guardPolicy;
export const slipTravel=.43;

// The original guard edge still owns the eight-tick catch and thirty-tick
// cooldown. A second short tap during cooldown can only buy ordinary cover.
export function coverTap(m,f,input) {
  if(f.mode!=="ready" || input.act || input.run || f.launch || f.wire || f.rebound ||
     f.stamina<4 || input.neutral){
    delete f.coverUntil;
    return;
  }
  if(input.guard && !f.guardHeld)f.coverUntil=m.tick+4;
  if(m.tick>f.coverUntil)delete f.coverUntil;
}

// Only the first deliberate press can change lanes. Project onto the line
// between the fighters so switching sides never inverts forward and away.
// The touch stick sets run at its rim. Only an actual sprint needs braking.
export function guardEvasion(m,f,p,input) {
  if(!readsGuard(m) || m.options.mode!=="singles" || f.guardStart!==m.tick ||
     !input.guard || input.act || inStride(f) || input.neutral || input.cpu ||
     f.mode!=="ready" || !f.guard || f.launch || f.rebound || f.wire || f.outside ||
     f.stamina<8 || !p || p.outside || p.target!==f.slot || p.flight ||
     !deflectable(p) || m.lock || m.pin || m.standCount)return null;
  const left=Math.ceil(moveAt(p.action,m.version).anticipationDuration*60)-p.age;
  if(left<3 || left>weaveTicks)return null;
  const x=p.x-f.x,z=p.z-f.z,d=Math.hypot(x,z);
  if(!d || d>1.42 || Math.cos(f.angle-Math.atan2(x,z))<.5 ||
     -x*Math.sin(p.angle)-z*Math.cos(p.angle)<.12 ||
     Math.abs(x*Math.cos(p.angle)-z*Math.sin(p.angle))>.62)return null;
  const across=(input.x*z-input.z*x)/d,away=-(input.x*x+input.z*z)/d;
  const table=tableOnFloor(m,f);
  if(table && cutsTable(m.table,f,p))return null;
  // A rising fist, downward heel or body shot must still meet a block.
  if(away>=.76 && away>Math.abs(across) && contactZone(p.action)==="head" &&
     !/uppercut|axe|heel_drop|hammer|overhand/.test(p.action)){
    const side=p.action==="left_hook"?-1:p.action==="right_hook"?1:
      (p.strikeKey==="K"?p.kicks:p.chain)%2?1:-1;
    return {side,duck:true};
  }
  if(Math.abs(across)<.76 || Math.abs(across)<=Math.abs(away))return null;
  const side=Math.sign(across),v=venues[m.options.venue];
  const end={x:f.x+side*slipTravel*z/d,z:f.z-side*slipTravel*x/d};
  if(Math.abs(end.x)>v.x-.52 || Math.abs(end.z)>v.z-.52 ||
     table && cutsTable(m.table,f,end,.38))return null;
  return {side,duck:false};
}

export function guardStatus(m,f){
  if(!readsGuard(m))return;
  const c=f.guardContact;
  if(f.mode==="dodge" && c?.weave && c.duck!=null)return c.duck?"Ducking":"Slipping";
  if(f.mode!=="ready")return;
  if(c?.read && m.tick>=c.t && m.tick-c.t<16 && !c.brokenGuard)
    return c.check?"Shin check":c.redirect?"Redirect":c.parry?"Timed block":
      c.read.zone==="leg"?"Low block":c.read.zone==="body"?"Body block":"High block";
  if(f.guard)return "Guard up";
}

// The HUD follows the defender on the painted tick, including seats we
// don't control. Never infer a successful defense from a button being held.
export function defenseBadge(m,f){
  if(m.version<39 || m.phase!=="live" || f.eliminated)return "";
  if(f.mode==="grounded"){
    const g=f.matPlay;
    if(g?.bridge||g?.evade)return "";
    if(g?.block && f.age>=g.impact && f.age-g.impact<16)return "Blocked";
    return f.guard && f.stamina>=4 && !["hair_drag","leg_drag","pull_out"].includes(g?.id)?"Guard up":"";
  }
  const contact=f.guardContact;
  const age=m.tick-contact?.t;
  if(age>=0 && age<16 && contact.brokenGuard)return "Guard broken";
  if(f.mode==="dodge")return guardStatus(m,f)??"Dodging";
  if(f.mode!=="ready")return "";
  if(age>=0 && age<16){
    if(contact.parry)return "Parried";
    if(contact.evaded)return "Evaded";
    if(contact.read && readsGuard(m))return guardStatus(m,f);
    if(m.events.some(e=>e.t===contact.t && e.defender===f.slot && e.outcome==="block"))return "Blocked";
  }
  return f.guard?"Guard up":"";
}
