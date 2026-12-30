// src/carry-clearance.js
import {Vector3,Quaternion} from 'three';
import {aimAt,plantBoot} from './contact.js';
import {supportGrip} from './grip-fit.js';
import {choreography} from './movebook.js';
import {throws} from './spotbook.js';
import {throwStage} from './performance.js';
import {lowThrow} from './chain.js';
import {smooth} from './motion.js';
import {chamberMinimum,freightHinge} from './knee-hinge.js';

const base=new Vector3(),axis=new Vector3(),joint=new Vector3(),tip=new Vector3();
const radial=new Vector3(),link=new Vector3(),goal=new Vector3(),push=new Vector3();
const side=new Vector3(),left=new Vector3(),right=new Vector3();
const samples=[.36,.6,.84,1];

function trunk(actor){
  actor.bones.pelvis.getWorldPosition(base);
  actor.bones.chest.getWorldPosition(axis).sub(base);
  actor.bones.leftUpperArm.getWorldPosition(left);
  actor.bones.rightUpperArm.getWorldPosition(right);
  return left.distanceTo(right);
}

// Rotate the free link about its socket. A deep crossing can point almost
// directly down the spine, so retain the outside of the original shoulder
// as the escape direction if the closest-point normal becomes ambiguous.
function clear(chain,radius,outward,gain=1){
  chain.upper.getWorldPosition(joint);
  chain.lower.getWorldPosition(tip);
  link.subVectors(tip,joint);
  const length=link.length(),denom=axis.lengthSq();
  if(length<1e-6||denom<1e-8)return;
  for(let pass=0;pass<5;pass++){
    push.set(0,0,0);
    let worst=0;
    for(const t of samples){
      radial.subVectors(joint,base).addScaledVector(link,t);
      radial.addScaledVector(axis,-Math.min(1.12,Math.max(0,radial.dot(axis)/denom)));
      const distance=radial.length();
      const depth=(radius-distance)/t;
      if(depth<=worst)continue;
      worst=depth;
      radial.normalize();
      if(outward&&radial.dot(outward)<.4)radial.addScaledVector(outward,.4-radial.dot(outward)).normalize();
      push.copy(radial).multiplyScalar(depth);
    }
    if(worst<.0001)break;
    link.add(push).setLength(length);
  }
  goal.copy(joint).add(link).lerp(tip,1-gain);
  if(goal.distanceToSquared(tip)>1e-10){
    const angle=link.angleTo(push.subVectors(tip,joint));
    if(angle>1.15)goal.lerp(tip,1-1.15/angle);
    aimAt(chain.upper,chain.lower,goal);
  }
}

// Clear legs before the carrier solves hand targets. The receiver's arms
// are free during the rack and can swing clear after the final wrist IK.
export function clearCarryLegs(receiver,owner){
  const width=trunk(owner);
  const radius=.46*width+.32*receiver.contacts[0].leg.first;
  for(const c of receiver.contacts)clear(c.leg,radius);
}
export function clearCarryArms(receiver){
  const width=trunk(receiver);
  for(const c of receiver.contacts){
    side.subVectors(right,left).normalize().multiplyScalar(c.side);
    clear(c.arm,width*.52,side);
  }
}

// Split excess axial roll at the shoulder or hip. Counter-rotate the
// next link to keep both the elbow/knee and the hand/boot on target.
const relative=new Quaternion(),twist=new Quaternion();
export function releaseTwist(actor){
  for(const c of actor.contacts)for(const {upper,lower} of [c.arm,c.leg]){
    relative.copy(actor.rest.get(upper)).invert().multiply(upper.quaternion);
    link.copy(lower.position).normalize();
    const projection=relative.x*link.x+relative.y*link.y+relative.z*link.z;
    const angle=2*Math.atan2(projection*Math.sign(relative.w||1),Math.abs(relative.w));
    // A signed clamp jumps between +1.1 and -1.1 at a half turn.
    // Keep the fitted Freight thigh continuous through that wrap and
    // within the hinge's single-tick swivel envelope.
    const fitted=upper===c.leg.upper && freightHinge(actor,c) && c.leg.kickPlane?.tick===actor.transition.tick;
    if(!fitted && Math.abs(angle)<=1.1)continue;
    const bounded=fitted ? .36*Math.sin(angle) : Math.sign(angle)*1.1;
    twist.setFromAxisAngle(link,bounded-angle);
    upper.quaternion.multiply(twist);
    lower.quaternion.premultiply(twist.invert());
    upper.updateWorldMatrix(true,true);
  }
}

const lift=new Vector3(),other=new Vector3();
export function clearThrow(receiver,owner,f,carrier){
  if(!owner||f.rack||lowThrow(f.action))return;
  const u=throwStage(f);
  const gain=smooth((u-.14)/.18)*(1-smooth((u-.63)/.21));
  if(!gain)return;
  const width=trunk(owner);
  const span=receiver.contacts[0].leg.first;
  const family=choreography(f.action);
  const spinning=family==='helicopter',cast=throws[f.action];
  // A waist grip or a low bridge routes the inverted rib cage past
  // the carrier's shoulder. High arches already clear it on their own.
  const bridge=family==='bridge'&&(cast?.grip==='waist'||(cast?.grip==='bridge'&&cast.lift<.18));
  if(spinning&&!f.rear){
    // During a full turn the root stays on the mat. Carry the load in
    // front of the turning shoulders so the wrists need not pass through
    // the carrier's back to keep the hold.
    receiver.bones.pelvis.getWorldPosition(joint);
    receiver.bones.chest.getWorldPosition(other);
    side.subVectors(right,left).cross(turnAxis).normalize();
    goal.copy(base).add(axis).addScaledVector(side,.45);
    goal.y+=.14;
    joint.lerp(other,.45);
    lift.subVectors(goal,joint).multiplyScalar(gain);
    if(u>.63){
      // Follow the shoulder around the release arc. A chord towards the
      // landing point would pull the receiver back through the carrier.
      radial.subVectors(joint,base).sub(axis);radial.y=0;
      const angle=Math.atan2(side.z*radial.x-side.x*radial.z,side.dot(radial));
      side.applyAxisAngle(turnAxis,angle*(1-gain)).multiplyScalar(.45*gain+radial.length()*(1-gain));
      lift.x=side.x-radial.x;lift.z=side.z-radial.z;
    }
    receiver.pivot.position.add(lift.applyQuaternion(receiver.root.getWorldQuaternion(relative).invert()));
    receiver.pivot.updateWorldMatrix(true,true);
  }
  if(f.rear&&spinning){
    // Route the receiver over the shoulder on the way through a rear turn.
    receiver.bones.chest.getWorldPosition(other);
    const height=Math.max(0,base.y+axis.y+.35-other.y);
    lift.set(0,Math.min(.5,height)*gain,0);
    receiver.pivot.position.add(lift.applyQuaternion(receiver.root.getWorldQuaternion(relative).invert()));
    receiver.pivot.updateWorldMatrix(true,true);
  }
  // Preserve a gap for the shoulder where a spinning load sweeps
  // across the chest. Apply the translation before fitting the palms.
  receiver.bones.pelvis.getWorldPosition(joint);
  receiver.bones.chest.getWorldPosition(link).sub(joint);
  const reach=link.lengthSq();
  if(reach>1e-6){
    lift.set(0,0,0);
    for(const p of [left,right,base,other.copy(base).add(axis)]){
      const t=Math.max(0,Math.min(1,radial.subVectors(p,joint).dot(link)/reach));
      radial.copy(joint).addScaledVector(link,t).add(lift).sub(p);
      const shoulder=p===left||p===right;
      const min=width*(bridge ? (shoulder ? .83 : 1.18) : (shoulder ? .63 : .81));
      const distance=radial.length();
      if(distance<min)lift.addScaledVector(radial.normalize(),min-distance);
    }
    const travel=bridge ? (cast.grip==='waist' ? .41 : .40) : .19;
    lift.clampLength(0,travel).multiplyScalar(gain);
    receiver.pivot.position.add(lift.applyQuaternion(receiver.root.getWorldQuaternion(relative).invert()));
    receiver.pivot.updateWorldMatrix(true,true);
  }
  for(const c of receiver.contacts)clear(c.leg,.46*width+.32*span,null,gain);
  if(!f.rear&&carrier&&spinning){
    for(let pass=0;pass<4;pass++){
      let distance=0;
      for(const [i,c] of owner.contacts.entries()){
        if(!supportGrip(goal,owner,receiver,carrier,i))continue;
        const arm=c.arm;
        arm.upper.getWorldPosition(joint);
        link.subVectors(joint,goal);
        const excess=link.length()-.99*(arm.first+arm.second);
        if(excess>distance){distance=excess;lift.copy(link);}
      }
      if(distance<1e-4)break;
      lift.setLength(Math.min(.055,distance)*gain);
      receiver.pivot.position.add(lift.applyQuaternion(receiver.root.getWorldQuaternion(relative).invert()));
      receiver.pivot.updateWorldMatrix(true,true);
    }
  }
}

const socket=new Vector3(),end=new Vector3(),bend=new Vector3(),pole=new Vector3();
const centre=new Vector3(),toTip=new Vector3(),swing=new Quaternion(),orientation=new Quaternion();
// Swivel about the socket-to-tip axis. Unlike displacing the palm or the
// ankle, this leaves both planted boots and both support grips in place.
function swivel(chain,normal,minimum){
  const {upper,lower,tip}=chain;
  upper.getWorldPosition(socket);lower.getWorldPosition(bend);tip.getWorldPosition(end);
  toTip.subVectors(end,socket).normalize();
  centre.copy(socket).addScaledVector(toTip,link.subVectors(bend,socket).dot(toTip));
  radial.subVectors(bend,centre);
  const reach=radial.length();
  if(reach<.005||link.dot(normal)>=minimum)return;
  pole.copy(normal).addScaledVector(toTip,-normal.dot(toTip));
  const length=pole.length();
  if(length<.001)return;
  pole.divideScalar(length);
  const target=Math.min(1,(minimum-link.subVectors(centre,socket).dot(normal))/(length*reach));
  const angle=Math.acos(Math.max(-1,target));
  if(radial.angleTo(pole)<=angle)return;
  if(radial.cross(pole).dot(toTip)>0)pole.applyAxisAngle(toTip,-angle);
  else pole.applyAxisAngle(toTip,angle);
  goal.copy(centre).addScaledVector(pole,reach);
  swing.setFromUnitVectors(bend.sub(socket).normalize(),goal.sub(socket).normalize());
  upper.getWorldQuaternion(orientation).premultiply(swing);
  tip.getWorldQuaternion(relative);
  upper.quaternion.copy(upper.parent.getWorldQuaternion(swing).invert()).multiply(orientation);
  upper.updateWorldMatrix(false,true);
  aimAt(lower,tip,end);
  tip.quaternion.copy(lower.getWorldQuaternion(swing).invert()).multiply(relative);
  tip.updateWorldMatrix(false,true);
}

const turnAxis=new Vector3(0,1,0),heading=new Quaternion(),step=new Vector3();
function turnSteps(actor,f){
  if(choreography(f.action)!=='helicopter')return;
  const beat=8*smooth((throwStage(f)-.13)/.8);
  if(beat<=0||beat>=8)return;
  actor.root.getWorldQuaternion(heading);
  for(const foot of actor.contacts){
    const phase=beat-(foot.side===actor.motion.lead?0:1);
    const index=Math.max(0,Math.floor(phase/2));
    const swing=Math.min(1,Math.max(0,phase-2*index));
    const yaw=(index+smooth(swing))*Math.PI/2;
    // Use the same authored full turn as the load. Each quarter step
    // leaves the other boot supporting the wrestler on the mat.
    step.copy(foot.placed);
    foot.placed.copy(foot.ankle);
    foot.placed.x+=foot.side*(actor.motion.width??0);
    foot.placed.z+=foot.side*(actor.motion.stagger??.105);
    foot.placed.applyAxisAngle(turnAxis,yaw);
    foot.placed.y+=.064*Math.sin(Math.PI*swing);
    actor.root.localToWorld(foot.placed);
    const prior=foot.yaw;
    foot.yaw=yaw;
    plantBoot(foot,heading);
    foot.yaw=prior;
    foot.placed.copy(step);
  }
}
export function openStance(actor,f){
  turnSteps(actor,f);
  for(const name of ['leg','arm']){
    const a=actor.contacts[0][name],b=actor.contacts[1][name];
    a.upper.getWorldPosition(left);b.upper.getWorldPosition(right);
    side.subVectors(left,right);const width=side.length();side.normalize();
    const minimum=-width*(name==='leg'?.13:.085);
    swivel(a,side,minimum);
    swivel(b,side.negate(),minimum);
  }
}

// Keep the chamber on the striking side without moving a planted boot.
export function clearChamber(actor){
  const c=actor.contacts.find(c=>c.side===actor.kickingSide);
  if(!c)return;
  const leg=c.leg;
  leg.upper.getWorldPosition(left);
  leg.lower.getWorldPosition(right);
  actor.bones.chest.getWorldPosition(axis);
  actor.bones.pelvis.getWorldPosition(base);
  axis.sub(base).normalize();
  const rise=link.subVectors(right,left).dot(axis)/leg.first;
  if(rise<=-.35)return;
  const other=actor.contacts.find(o=>o!==c);
  other.leg.upper.getWorldPosition(right);
  side.subVectors(left,right).normalize();
  // Rotate around the hip-to-ankle line. A confirmed knee hit opts out
  // so that its impact point, rather than the boot, owns the final bend.
  swivel(leg,side,chamberMinimum(leg.first,rise));
}

// Absorb excess forward lean before wrist IK. Never push the pelvis
// behind its starting line just because the opponent moved closer.
export function limitDrive(actor,partner){
  const width=trunk(actor);
  actor.root.getWorldPosition(joint);
  partner.root.getWorldPosition(other);
  side.subVectors(other,joint);side.y=0;
  if(side.lengthSq()<.01)return;
  side.normalize();
  const drive=base.dot(side)-joint.dot(side);
  if(drive<=0)return;
  partner.bones.pelvis.getWorldPosition(joint);
  partner.bones.chest.getWorldPosition(other);
  if(axis.y<.14||other.y-joint.y<.14)return;
  const gap=Math.min(joint.dot(side),other.dot(side))-base.dot(side)-Math.max(0,axis.dot(side));
  const shift=Math.min(drive,.49,1.06*width-gap);
  if(shift<=0)return;
  actor.pivot.position.add(side.multiplyScalar(-shift).applyQuaternion(actor.root.getWorldQuaternion(relative).invert()));
  actor.pivot.updateWorldMatrix(true,true);
  actor.root.getWorldQuaternion(orientation);
  for(const foot of actor.contacts)if(foot.phase!=null)plantBoot(foot,orientation,foot.roll??0);
}
