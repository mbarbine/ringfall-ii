// src/fight-sense.js
import {moves,venues} from "./league.js";
import {blendFor,strikes,throws} from "./spotbook.js";
import {sample} from "./initiative.js";
import {contactZone} from "./impact.js";
import {reachLimit} from "./exchange.js";
import {landingAt} from "./environment.js";
import {cutsTable,tableOnFloor} from "./table.js";

const pools={punch:[],kick:[]};
for(const id of Object.keys(strikes))
  pools[moves[id].animationKey==="kick"?"kick":"punch"].push(id);
const casts=Object.keys(throws);
const clamp=n=>Math.min(1,Math.max(0,n));

// Read the two axes relative to the line of contact, not screen left/right.
// A light drift biases the choice. A deliberate direction stays a direct call.
export function situation(m,f,p,input) {
  const dx=p.x-f.x,dz=p.z-f.z,d=Math.hypot(dx,dz)||.001;
  const ux=dx/d,uz=dz/d;
  const x=input.x??0,z=input.z??0;
  const drive=x*ux+z*uz,across=x*uz-z*ux;
  const closing=((f.vx-p.vx)*ux+(f.vz-p.vz)*uz);
  const side=Math.sin(p.angle-Math.atan2(-ux,-uz));
  const v=venues[m.options.venue];
  const edge=f.outside?2.6:0;
  const room=Math.min(v.x+edge-Math.abs(p.x),v.z+edge-Math.abs(p.z));
  const near=m.objects?.some(o=>o.outside===f.outside && !o.flight && o.owner==null &&
    o.brokenAt==null && (o.x-p.x)**2+(o.z-p.z)**2<1.46**2);
  const wall=room<1.08 || near || (tableOnFloor(m,f) && cutsTable(m.table,f,p,.35));
  return {d,drive,across,closing,side,wall};
}

function ticket(m,f,id,index,epoch,score) {
  // Exponential race, with one independent stable stream per candidate.
  // Higher affinity increases probability without turning into a fixed list.
  const u=sample(m,f,epoch,12739+index*257);
  const repeat=f.recentStrikes?.includes(id) || f.recentThrows?.includes(id);
  return -Math.log(1-u)*Math.exp(-score)*(repeat?16:1);
}

export function chooseStrike(m,f,p,input,fallback) {
  if(m.version<22 || m.options.mode==="training" || input.guard ||
    f.outside!==p.outside || !["attack","stun","ready","taunt"].includes(p.mode) ||
    Math.max(Math.abs(input.x??0),Math.abs(input.z??0))>=.48)return fallback;
  const {d,drive,across,closing,side,wall}=situation(m,f,p,input);
  const epoch=f.chain+f.kicks+f.throws*17;
  // Preserve a settled wrestler's opening jab. A moving entry or an
  // opponent already in trouble is a distinct opening.
  if(!epoch && f.speed<.3 && !wall && p.mode==="ready" &&
    d>=.96 && Math.abs(drive)+Math.abs(across)<.05)return fallback;
  const weights=blendFor(f), kick=input.act==="kick";
  const pocket=clamp((1.26-d)/.52), rush=clamp(closing*.28+drive);
  const last=f.recentStrikes?.at(-1);
  const fresh=last && contactZone(last);
  let best=fallback;
  let low=ticket(m,f,fallback,100,epoch,1.62);
  for(const [i,id] of pools[input.act].entries()) {
    const move=moves[id],s=strikes[id];
    if(last===id || f.stamina<s.cost || d<move.minimumRange ||
      d>Math.min(move.maximumRange,reachLimit(move)+(kick?.48:.36)))continue;
    const large=s.wind>20 || Math.abs(s.coil)>.4;
    if(large && (wall || d<.88 || f.stamina<s.cost+5))continue;
    const zone=contactZone(id);
    const pressure=p.mode==="attack" && !p.hit;
    const torque=Math.sign(s.coil)*(.64*side+1.65*across);
    const opening=p.guard ? zone==="head"?-.97:zone==="leg"?.84:.32 :
      p.mode==="stun" && zone==="head"?.65:0;
    const style=weights[s.style];
    const affinity=[.55*rush+.42*(1-pocket),.86*Math.abs(across)+.56*(1-pocket),
      .74*pocket+(p.guard?.4:0),.86*pocket+(wall?.74:0)][s.style];
    const tempo=pressure?(16-s.wind)*.155:(p.mode==="stun" || rush>.38?(s.wind-15)*.09:0);
    const value=2*Math.log(style/5)+affinity+opening+tempo+torque+
      (fresh===zone?-.61:.27)+(last && strikes[last]?.style===s.style?-.34:0)-
      (f.stamina-s.cost<9?1.55:0);
    const t=ticket(m,f,id,i+(kick?45:0),epoch,value);
    if(t<low){best=id;low=t;}
  }
  return best;
}

// Only chain a confirmed opener on the same rival. The second beat still
// needs a second press. An explicit combination keeps the authored route.
export function linkStrike(m,f,p,input,prefix,fallback) {
  const last=f.recentStrikes?.at(-1),prev=strikes[last];
  if(!prev || f.combo?.opener!==last || m.version<22 || m.options.mode==="training" || input.guard || input.run ||
     prefix.length!==1 || f.combo?.target!==p.slot || f.combo.until<m.tick ||
     f.outside!==p.outside || !["ready","stun","attack","taunt"].includes(p.mode) ||
     Math.max(Math.abs(input.x??0),Math.abs(input.z??0))>=.48)return fallback;
  const {d,drive,across,wall,closing}=situation(m,f,p,input);
  const weights=blendFor(f),first=contactZone(last);
  const epoch=61+f.chain+f.kicks*19+f.throws*139;
  let best=fallback,low=ticket(m,f,fallback,320,epoch,1.87);
  for(const [i,id] of pools[input.act].entries()) {
    const next=strikes[id],move=moves[id];
    if(id===last || f.stamina<next.cost || next.wind>21 || (wall && Math.abs(next.coil)>.32) ||
       d<move.minimumRange || d>Math.min(move.maximumRange,reachLimit(move)+.32))continue;
    const zone=contactZone(id);
    // Reward a counter-rotation or a change of level. A retreating rival
    // shortens the available window and favors the quicker return.
    const turn=prev.coil*next.coil<0?.87:-.43;
    const level=first!==zone?.72:-.52;
    const score=turn+level+Math.log(weights[next.style]/5)+
      (prev.style===next.style?.73:0)+2*across*Math.sign(next.coil)+
      .26*drive+(16-next.wind)*(closing<0?.19:.072);
    const bid=ticket(m,f,id,330+i+(input.act==="kick"?46:0),epoch,score);
    if(bid<low){best=id;low=bid;}
  }
  return best;
}

export function castShape(id) {
  const profile=throws[id];
  if(!profile)return;
  const arch=/suplex|gutwrench/.test(id), turn=/side|whirl/.test(id);
  return {turn:(arch?Math.PI:turn?1.72:0)+profile.angle,reach:profile.reach};
}

// A front tie can use the open floor, feed the near side or turn toward
// scenery. Score the actual endpoint used by the room, including its rim.
export function chooseThrow(m,f,p,input,fallback) {
  if(m.version<22 || m.options.mode==="training" || input.guard || input.run ||
     Math.max(Math.abs(input.x??0),Math.abs(input.z??0))>=.48)return fallback;
  const {across,drive,wall,side}=situation(m,f,p,input);
  if(!f.throws && !wall && !across && !drive && input.act!=="action")return fallback;
  const v=venues[m.options.venue],extra=f.outside?2.6:0;
  const weights=blendFor(f),epoch=31+f.throws*109+f.chain+3*f.kicks;
  let best=fallback,low=ticket(m,f,fallback,200,epoch,1.53);
  for(const [i,id] of casts.entries()) {
    const s=throws[id], shape=castShape(id);
    if(id===f.recentThrows?.at(-1) || (f.stamina<12 && s.ticks>50))continue;
    const yaw=f.angle+shape.turn;
    const x=f.x+shape.reach*Math.sin(yaw),z=f.z+shape.reach*Math.cos(yaw);
    if(Math.abs(x)>v.x+extra-.14 || Math.abs(z)>v.z+extra-.14 ||
      (f.outside && Math.abs(x)<v.x+.18 && Math.abs(z)<v.z+.18))continue;
    const lands=landingAt(m,x,z,p.outside,yaw+Math.PI);
    const intent=drive*Math.cos(shape.turn)+across*Math.sin(shape.turn);
    const fit=input.act==="kick"?s.grip==="sleeve"||s.grip==="bridge":
      input.act==="punch"?s.grip==="collar"||s.grip==="waist":s.ticks>=50;
    const value=2*Math.log(weights[s.style]/5)+intent*3+.48*s.side*side+
      (lands?2.65:0)+(fit?1.02:0)+(p.poise<35 && s.damage>18?.65:0);
    const t=ticket(m,f,id,150+i,epoch,value);
    if(t<low){best=id;low=t;}
  }
  return best;
}
