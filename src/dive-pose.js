// src/dive-pose.js
import {Vector3,Quaternion,Euler} from 'three';
import {smooth} from './motion.js';
import {moves} from './league.js';
import {solveChain,aimAt} from './contact.js';

const target=new Vector3(),tip=new Vector3(),pole=new Vector3(),hip=new Vector3();
const chest=new Vector3(),axis=new Vector3(),world=new Quaternion(),inverse=new Quaternion();
const delta=new Vector3(),turn=new Quaternion(),angles=new Euler();
const point=(bone,v)=>bone.getWorldPosition(v);
function shift(actor,offset){
 actor.pivot.position.add(offset.applyQuaternion(inverse));
 actor.pivot.updateWorldMatrix(true,true);
}
function orient(actor,pitch,bank,weight){
 const p=actor.pivot;
 hip.copy(actor.hipBind).applyQuaternion(p.quaternion).add(p.position);
 turn.setFromEuler(angles.set(pitch,0,bank,'YXZ'));
 p.quaternion.slerp(turn,weight);
 p.position.copy(hip).sub(tip.copy(actor.hipBind).applyQuaternion(p.quaternion));
 p.updateWorldMatrix(false,true);
}
function reach(chain,x,y,z,s,weight,floor,arm){
 point(chain.tip,tip);
 delta.set(x,y,z).applyQuaternion(world).add(hip);
 tip.lerp(delta,weight);
 const min=floor+(arm?.073:.104);
 tip.y=Math.max(min,tip.y);
 pole.set(s*.48,arm?-.8:1,arm?.4:.65).applyQuaternion(world);
 solveChain(chain,tip,pole,{tip:min,bend:floor+(arm?.075:.095)});
}

// At ringside the apron can stop a roll early. Measure both heads after
// the receiver's articulated fall and recoil, independent of roster order.
// Preserve the original fall window and move only the diver, vertically.
export function supportSplash(actor,f,receiver,p,tick){
 if(!f.airFrom?.connected || !receiver || p?.mode!=='down' || p.wake ||
    f.outside!==p.outside)return;
 const age=f.age-Math.ceil(moves.frog_splash.anticipationDuration*60);
 if(age<=9 || age>=42 || p.actionStartedAt!==tick-age)return;
 const gap=point(actor.bones.head,delta).sub(point(receiver.bones.head,target));
 const lateral=Math.hypot(gap.x,gap.z);
 const cushion=smooth((age-9)/6)*(1-smooth((age-33)/9))*(1-smooth((lateral-.16)/.11));
 actor.pivot.position.y+=cushion*Math.max(0,Math.min(.21,.235-gap.y));
 actor.pivot.updateWorldMatrix(false,true);
}

// Keep the closing path tied to the takeoff line. Only confirmed contacts
// borrow a receiver landmark. Release before a wake, new action or sidestep.
export function fitDive(actor,f,receiver,p,m){
 if(actor.rules<39)return;
 // Evading a straight launch immediately clears airFrom. Finish the
 // diver's descent independently using the miss on this exact stun.
 if(f.mode==='stun'&&f.age<29){
  const miss=m.events.findLast(e=>e.t===f.actionStartedAt&&e.t===m.tick-f.age&&
   e.type==='dive-miss'&&e.slot===f.slot&&e.outcome==='miss'&&
   (e.move==='aerial'||e.move==='aerial_kick'));
  if(miss)straightDive(actor,m.tick,miss.move,f.age,1-smooth((f.age-12)/17),false,null,true);
  return;
 }
 if(!receiver||!p||f.mode!=='attack'||!f.airFrom)return;
 const id=f.action,air=f.airFrom;
 if(id==='frog_splash'){
  const age=f.age-Math.ceil(moves[id].anticipationDuration*60);
  const braced=age>=0 && f.hit && !air.connected && !air.miss;
  shoulderLanding(actor,age,true,air.grounded,braced);
  return;
 }
 if(!['aerial','aerial_kick','aerial_elbow'].includes(id))return;
 const at=Math.ceil(moves[id].anticipationDuration*60),age=f.age-at;
 if(age<=-16||age>=f.duration-at-4)return;
 const onMat=p.mode==='down'&&p.landed&&!p.wake;
 const landed=age>=0&&f.hit&&p.mode==='down'&&p.actionStartedAt===m.tick-age&&
  m.events.some(e=>e.t===m.tick-age&&e.move===id&&e.attacker===f.slot&&e.defender===p.slot&&e.outcome==='hit');
 const block=age>=0&&f.hit&&!landed&&m.events.some(e=>e.t===m.tick-age&&e.move===id&&e.attacker===f.slot&&e.defender===p.slot&&e.outcome==='block');
 if(age>=0&&!landed&&!block)return;
 const load=smooth((age+16)/14),release=1-smooth((age-(block?1:21))/(block?10:f.duration-at-25));
 const side=actor.motion.lead;
 actor.root.getWorldQuaternion(world);inverse.copy(world).invert();
 const weight=load*release;
 const fall=onMat?1:smooth(age/22);

 if(id==='aerial_elbow'){
  // On a standing opponent the old forearm only arrived half way into
  // the fall. Keep the planted elbow through the final joint-limit pass.
  if(air.miss)return;
  const arm=actor.contacts.find(c=>c.side===side).arm;
  const fit=smooth((age+8)/8)*release;
  if(!fit)return;
  if(!landed&&!air.grounded&&age<0){
   // Lead with the shoulder during the last part of the descent.
   delta.set(-side*.10,0,.13).applyQuaternion(world);
   shift(actor,delta.multiplyScalar(fit));
  }
  point(arm.upper,chest);
  if(landed){
   point(receiver.bones.chest,target).lerp(point(receiver.bones.pelvis,hip),.22);
   axis.set(0,fall*.21,-.20*(1-fall)).applyQuaternion(world);
   target.add(axis);
  }else{
   target.copy(chest).add(axis.set(-side*.15,-.12,.31).applyQuaternion(world));
  }
  axis.subVectors(target,chest);
  const d=axis.length();
  if(landed&&d>.001){
   delta.copy(axis).multiplyScalar((d-arm.first)/d).clampLength(0,.19);
   shift(actor,delta.multiplyScalar(fit));
  }
  point(arm.lower,tip).lerp(target,fit);
  aimAt(arm.upper,arm.lower,tip);
  arm.middleFixed=m.tick;
  point(arm.lower,tip);
  target.copy(tip).add(axis.set(-side*.29,.13,.02).applyQuaternion(world));
  point(arm.tip,tip).lerp(target,fit);
  aimAt(arm.lower,arm.tip,tip);
  clearSoles(actor,actor.root.position.y);
  return;
 }
 straightDive(actor,m.tick,id,age,weight,onMat,landed?receiver:null,false);
 if(id==='aerial')shoulderLanding(actor,age,false,false,block);
}
// Take the landing over one shoulder. The lead comes from the diver's
// stance, never from tracking a moving or evading receiver. Rotate about
// the hips and use the same release on mat and concrete.
function shoulderLanding(actor,age,splash,grounded=false,braced=false){
 const load=splash?smooth((age+14)/11):smooth((age-4)/10);
 const weight=load*(1-smooth((age-27)/15))*(grounded?.58:1);
 const rebound=braced?smooth(age/7)*(1-smooth((age-(splash?54:15))/(splash?11:13))):0;
 if(!weight&&!rebound)return;
 const pivot=actor.pivot,side=-actor.motion.lead;
 hip.copy(actor.hipBind).applyQuaternion(pivot.quaternion).add(pivot.position);
 const yaw=side*weight*(splash?.25:.13);
 turn.setFromEuler(angles.set(0,yaw,-side*weight*(splash?.17:.06),'YXZ'));
 pivot.quaternion.premultiply(turn);
 pivot.position.copy(hip).sub(tip.copy(actor.hipBind).applyQuaternion(pivot.quaternion));
 const wind=splash&&!grounded?1-smooth((age+6)/6):0;
 pivot.position.x+=side*weight*(splash?.135+.14*wind:.083);
 pivot.position.z-=.235*rebound;
 pivot.updateWorldMatrix(false,true);
}
function straightDive(actor,tick,id,age,weight,onMat,receiver,miss){
 const side=actor.motion.lead,floor=actor.root.position.y;
 actor.root.getWorldQuaternion(world);inverse.copy(world).invert();
 const arc=Math.max(0,-age/16),kick=id==='aerial_kick';
 const closing=smooth((age+15)/15);
 const lower=onMat?closing:smooth(age/(miss?12:18));
 const settle=smooth((age-2)/(miss?10:14));
 const reachWeight=weight*(kick?1-smooth((age-3)/16):1);
 const bank=kick?side*.14:side*(1.17-.91*lower);
 orient(actor,kick?-.34+.50*settle:1.12+.4*lower,bank,weight);
 point(actor.bones.pelvis,hip);
 // Cross the receiver's thighs on a low target. A straight launch aims
 // at the feet, unlike the elbow and frog splash which aim at the ribs.
 const z=kick?(onMat?.56:.03):onMat?1.27:.26+.77*lower;
 const y=kick?(onMat?.67:1.14-(miss?.44:.22)*settle):1.22-(miss?.98:.79)*lower;
 const lateral=kick?0:side*.22*(1-lower);
 target.set(lateral,y+arc*1.66,z).applyQuaternion(world).add(actor.root.position);
 delta.subVectors(target,hip).clampLength(0,1.48);
 shift(actor,delta.multiplyScalar(weight));
 point(actor.bones.pelvis,hip);
 if(!kick){
  // Keep the chest supported as the opponent rolls onto the mat.
  if(receiver&&!onMat){
   point(receiver.bones.chest,target).lerp(point(receiver.bones.pelvis,tip),.22);
   target.add(axis.set(0,.31*lower,-.32*(1-lower)).applyQuaternion(world));
   point(actor.bones.chest,chest).lerp(hip,.22);
   delta.subVectors(target,chest).clampLength(0,.7);
   delta.y=Math.max(delta.y,floor+.32-hip.y);
   shift(actor,delta.multiplyScalar(weight*smooth((age+2)/6)));
   point(actor.bones.pelvis,hip);
  }
  for(const c of actor.contacts){
   const s=c.side;
   reach(c.arm,s*.72,-.06-.23*lower,.52,s,weight,floor,true);
   reach(c.leg,s*.24,-.16-.18*lower,-.91,s,weight,floor,false);
  }
  clearSoles(actor,floor);
  return;
 }
 const lead=actor.contacts.find(c=>c.side===side);
 for(const c of actor.contacts){
  const s=c.side;
  reach(c.arm,s*.53,.36,-.14,s,reachWeight,floor,true);
  if(c!==lead)reach(c.leg,s*.22,-.55-.4*settle,-.38,s,reachWeight,floor,false);
 }
 {
  const shin=lead.leg;
  target.set(onMat?side*.225:side*.09,onMat?.22:1.27-.30*settle,onMat?1.36:.57).applyQuaternion(world).add(actor.root.position);
  target.y+=arc*.93;
  if(receiver&&!onMat){
   point(receiver.bones.chest,chest).lerp(point(receiver.bones.pelvis,tip),.22);
   chest.add(delta.set(side*.075,0,-.18).applyQuaternion(world));
   target.lerp(chest,1-smooth((age-2)/6));
  }
  point(shin.tip,tip).lerp(target,reachWeight);
  pole.set(side*.44,1,.26).applyQuaternion(world);
  solveChain(shin,tip,pole,{tip:floor+lead.ankle.y,bend:floor+.10});
  actor.kickTarget=tick;
 }
 clearSoles(actor,floor);
}
function clearSoles(actor,floor){
 // The recovery blend can lower the pelvis faster than the trailing
 // boot retracts. Retain the knee plane when the sole reaches the mat.
 for(const c of actor.contacts){
  const leg=c.leg,min=floor+c.ankle.y;
  point(leg.tip,tip);
  if(tip.y>=min)continue;
  pole.copy(point(leg.lower,axis)).sub(point(leg.upper,delta));
  tip.y=min;
  solveChain(leg,tip,pole,{tip:min,bend:floor+.095});
 }
}
