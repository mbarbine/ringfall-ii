// src/scenery-impact.js
import {equipment,updatePiece} from "./environment.js";
import {damageFactor} from "./endurance.js";
import {envImpactMove} from "./environment-moves.js";
import {ringside} from "./ringside-kit.js";
import {tableGap,tableOnFloor} from "./table.js";
import {looseRadius} from "./prop-clearance.js";
import {stressKit} from "./wear.js";

// A confirmed strike can compress the receiver against an intact surface.
// The clear space around a loose object includes boot room. Traverse
// that space first. Only the solid face can own a second event.
function braceImpact(m,victim,emit){
  const reaction=victim.reaction;
  if(!ringside(m) || !reaction || reaction.scenery || !["down","stun"].includes(victim.mode))return false;
  const pending=reaction.brace;
  if(reaction.t!==m.tick && (!pending || m.tick-reaction.t>=reaction.duration))return false;
  const hit=m.events.findLast(e=>e.t===reaction.t && e.outcome==="hit" &&
    e.defender===victim.slot && ["punch","kick"].includes(e.type));
  if(!hit || hit.mat || !hit.flight && reaction.impulse<.82)return false;
  const source=m.players[hit.attacker];
  if(!source || source===victim || source.outside!==victim.outside)return false;
  const yaw=pending?reaction.angle:Math.atan2(victim.x-source.x,victim.z-source.z);
  const x=Math.sin(yaw),z=Math.cos(yaw);
  let best=Infinity,contact;
  function consider(kind,o){
    const id=envImpactMove(kind,false);
    if(!id || pending && kind!==pending)return;
    const dx=o.x-victim.x,dz=o.z-victim.z,dist=Math.hypot(dx,dz);
    if(dx*x+dz*z<Math.max(.12,dist*.5))return;
    const spec=equipment[kind];
    const gap=kind==="table"?tableGap(o,victim):
      Math.hypot(Math.max(0,Math.abs(dx)-spec.rx),Math.max(0,Math.abs(dz)-spec.rz));
    if(spec?.portable){
      if(o.restTilt || (!pending && dist-looseRadius[kind]>.54))return;
      if(gap>.79 || pending && gap>.28)return;
    }else if(gap>(kind==="table" ? .54 : .355))return;
    if(gap>=best)return;
    best=gap;contact={kind,id};
  }
  if(tableOnFloor(m,victim))consider("table",m.table);
  for(const o of m.objects){
    if(o.owner!=null || o.pickup || o.flight || o.brokenAt!=null || o.outside!==victim.outside)continue;
    // Established driven scenery collisions retain their break and damage.
    if(!hit.flight && !equipment[o.kind].portable && o.kind!=="pallet")continue;
    consider(o.kind,o);
  }
  if(!contact)return false;
  const {kind,id}=contact,leap=!!hit.flight;
  const portable=equipment[kind]?.portable;
  if(portable && !pending && best>.28){
    victim.reaction={...reaction,brace:kind,angle:yaw,travel:Math.min(.66,best-.125)};
    return true;
  }
  const response={struck:m.tick,bend:yaw,...(portable?{bracedBy:victim.slot}:{})};
  if(kind==="table")m.table={...m.table,...response};
  else updatePiece(m,kind,response);
  const impulse=Math.min(1.24,reaction.impulse*(leap?1:.71));
  const {brace,...base}=reaction;
  victim.reaction={...base,scenery:true,angle:yaw+Math.PI,travel:leap?.29:.14,
    settle:leap?18:12,impulse};
  const name=equipment[kind]?.name??"Table";
  Object.assign(emit(m,"scenery-hit",source,victim,name+(leap?" · airborne impact":" · checked against surface")),
    {prop:kind,x:victim.x,z:victim.z,axis:yaw,impulse,zone:hit.zone,
      moveId:leap?id.replace(/_slam$/,"_leap"):id,sourceMove:hit.move});
  return true;
}

// Sweep the receiver, not the attacker's reach. A grapple release, carry
// landing or table break already owns its damage, so those never enter here.
export function sceneryImpact(m,victim,emit) {
  if(m.version<22 || m.options.mode==="training" || victim.eliminated ||
     !m.objects || m.intermission || m.phase!=="live")return;
  if(braceImpact(m,victim,emit))return;
  const whipped=victim.mode==="whipped" && victim.whip;
  const hit=victim.reaction;
  const stagger=victim.mode==="stun" && hit && m.tick-hit.t<=12 &&
    hit.impulse>=.87 && !hit.scenery;
  if(!whipped && !stagger)return;
  const source=m.players[whipped?victim.target:
    m.events.findLast(e=>e.outcome==="hit" && e.defender===victim.slot && e.t===hit.t)?.attacker];
  if(!source || source===victim || source.eliminated)return;
  const yaw=whipped?victim.angle:hit.angle;
  const x=Math.sin(yaw),z=Math.cos(yaw);
  for(const o of m.objects) {
    if(o.outside!==victim.outside || o.owner!=null || o.flight || o.brokenAt!=null)continue;
    const spec=equipment[o.kind];
    if(!spec || spec.portable || o.kind==="pallet")continue;
    const dx=o.x-victim.x,dz=o.z-victim.z;
    const gap=Math.hypot(Math.max(0,Math.abs(dx)-spec.rx),Math.max(0,Math.abs(dz)-spec.rz));
    if(gap>.355 || dx*x+dz*z<.16)continue;
    const force=whipped?1.18:hit.impulse;
    const breaks=force>=1.08 || o.kind.startsWith("lamp");
    updatePiece(m,o.kind,{struck:m.tick,bend:yaw,...(breaks?{brokenAt:m.tick}:{})});
    const damage=Math.round(spec.bonus*(breaks?.86:.4)*damageFactor(m,victim));
    victim.hp=Math.max(0,victim.hp-damage);
    victim.poise=Math.max(0,victim.poise-11*force);
    stressKit(victim,.09*force);
    victim.reaction={t:m.tick,duration:20,angle:yaw+Math.PI,travel:breaks?.17:.34,
      impulse:force,side:dx*x>dz*z?1:-1,mode:"reel",zone:"body",settle:14,scenery:true};
    const e=emit(m,breaks?"break":"scenery-hit",source,victim,
      spec.name+(breaks?" gives way":" impact"));
    Object.assign(e,{prop:o.kind,x:o.x,z:o.z,axis:yaw,zone:"body",impulse:force,...(m.version>=39?{moveId:envImpactMove(o.kind,breaks)}:{})});
    if(ringside(m) && stagger)e.sourceMove=m.events.findLast(event=>
      event.outcome==="hit" && event.defender===victim.slot && event.t===hit.t)?.move;
    return source;
  }
}
