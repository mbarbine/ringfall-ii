// src/scenery-impact.js
import {equipment,updatePiece} from "./environment.js";
import {damageFactor} from "./endurance.js";
import {envImpactMove} from "./environment-moves.js";
import {stressKit} from "./wear.js";

// Sweep the receiver, not the attacker's reach. A grapple release, carry
// landing or table break already owns its damage, so those never enter here.
export function sceneryImpact(m,victim,emit) {
  if(m.version<22 || m.options.mode==="training" || victim.eliminated ||
     !m.objects || m.intermission || m.phase!=="live")return;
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
    return source;
  }
}
