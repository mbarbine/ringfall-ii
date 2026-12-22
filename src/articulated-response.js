import {fallTicks} from "./landing-response.js";
import {freeClimb,traversal} from "./climb.js";
import {powerbombReceiverScale} from "./powerbomb-recoil.js";
// src/articulated-response.js
// A bounded articulated secondary layer: fixed-step joint particles, motors,
// segment constraints and surface contacts. The authored torso/root remains
// kinematic, so this is not a replacement for authoritative rigid-body physics.
import {Vector3} from "three";
import {solveChain} from "./contact.js";
import {throwStage} from "./performance.js";
import {smooth} from "./motion.js";
import {lowThrow} from "./chain.js";
import {supportTip,railContact} from "./secondary-motion.js";
import {venues} from "./league.js";
import {impactSurface,coupledRecoil,landingContact,landingObstacle} from "./material-impact.js";
import {bodyRecoil} from "./linked-body-recoil.js";
import {landmarkLift} from "./fall-clearance.js";
const defaultSurface=impactSurface("canvas");

const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));

// Rules 39 crash weighting: a longer flight lands harder, and a heavy
// landing keeps the body down a beat longer. Pure functions of recorded
// fighter state; every other version keeps the released maths exactly.
export const crashScale=(version,duration)=>version>=39?clamp(1+(duration-40)/110,1,1.4):1;
export const settleTicks=(version,down,force)=>version>=39&&down&&force>=1.1?18:0;
const difference=new Vector3(),nearest=new Vector3(),axis=new Vector3();

function lengthConstraint(a,b,length,aWeight,bWeight) {
  difference.subVectors(b,a);
  const distance=difference.length();
  if(distance<1e-8)return;
  difference.multiplyScalar((distance-length)/(distance*(aWeight+bWeight)));
  a.addScaledVector(difference,aWeight);b.addScaledVector(difference,-bWeight);
}

// Project a settled limb out of its torso capsule without pushing it through
// the supporting surface. An exact-center contact takes the limb's own side.
const normal=new Vector3(),defaultOutward=new Vector3(1,0,0);
export function projectLimbCapsule(point,a,b,radius,minY,outward=defaultOutward) {
  axis.subVectors(b,a);
  const t=clamp(nearest.subVectors(point,a).dot(axis)/Math.max(1e-8,axis.lengthSq()),0,1);
  nearest.copy(a).addScaledVector(axis,t);
  difference.subVectors(point,nearest);
  const distance=difference.length();
  if(distance>=radius)return;
  if(distance>1e-6) {
    const scale=radius/distance-1;
    if(point.y+difference.y*scale>=minY) {
      point.addScaledVector(difference,scale);
      return;
    }
  }
  // Stay in the support plane, perpendicular to the capsule axis, so the
  // closest point remains fixed even at either endcap.
  normal.set(-axis.z,0,axis.x);
  if(normal.lengthSq()<=1e-12)normal.set(outward.x,0,outward.z);
  if(normal.lengthSq()<=1e-12)normal.copy(defaultOutward);
  normal.normalize();
  const offset=difference.dot(normal);
  const sign=Math.abs(offset)>1e-6?Math.sign(offset):(outward.dot(normal)<0?-1:1);
  const shift=Math.sqrt(Math.max(0,radius*radius-distance*distance+offset*offset))-sign*offset;
  point.addScaledVector(normal,sign*shift);
}

// Integration starts from the sampled authored pose, never a previous paint.
// That makes pause/seek, skipped frames and two room clients deterministic.
export function integrateLimb(anchor,bend,tip,options) {
  const {time,impulse=new Vector3(),floor=0,first,second,arm=true,body=null,outward=defaultOutward,material=defaultSurface}=options;
  const joint=bend.clone(),end=tip.clone(),homeJoint=bend.clone(),homeEnd=tip.clone();
  const jointVelocity=impulse.clone().multiplyScalar(.63),endVelocity=impulse.clone();
  const oldJoint=new Vector3(),oldEnd=new Vector3();
  const minFlex=arm?.055:.035,maxFlex=arm?2.70:2.62;
  const span=a=>Math.sqrt(first*first+second*second+2*first*second*Math.cos(a));
  const shortest=span(maxFlex),longest=span(minFlex);
  const radius=arm?.052:.087,dt=1/120,steps=Math.ceil(Math.max(0,time)/dt);
  let contacts=0;
  for(let step=0;step<steps;step++) {
    const h=Math.min(dt,time-step*dt);if(h<=0)break;
    oldJoint.copy(joint);oldEnd.copy(end);
    const damping=Math.exp(-material.damping*h),motor=arm?53:71;
    jointVelocity.addScaledVector(difference.subVectors(homeJoint,joint),motor*1.8*h);
    endVelocity.addScaledVector(difference.subVectors(homeEnd,end),motor*h);
    jointVelocity.y-=9.81*h;endVelocity.y-=9.81*h;
    jointVelocity.multiplyScalar(damping);endVelocity.multiplyScalar(damping);
    joint.addScaledVector(jointVelocity,h);end.addScaledVector(endVelocity,h);
    const falling=endVelocity.y;
    let touch=false;
    for(let iteration=0;iteration<6;iteration++) {
      lengthConstraint(anchor,joint,first,0,1);
      lengthConstraint(joint,end,second,.35,.65);
      difference.subVectors(end,anchor);
      const length=difference.length(),reach=clamp(length,shortest,longest);
      if(length>1e-8)end.copy(anchor).addScaledVector(difference,reach/length);
      const minY=floor+radius;
      if(joint.y<minY){joint.y=minY;touch=true;}
      if(end.y<minY){end.y=minY;touch=true;}
      if(body && arm) {
        projectLimbCapsule(joint,body[0],body[1],body[2]+radius,minY,outward);
        projectLimbCapsule(end,body[0],body[1],body[2]+radius*.65,minY,outward);
      }
    }
    jointVelocity.subVectors(joint,oldJoint).multiplyScalar(1/h);
    endVelocity.subVectors(end,oldEnd).multiplyScalar(1/h);
    if(touch) {
      contacts++;
      jointVelocity.x*=material.jointFriction;jointVelocity.z*=material.jointFriction;
      endVelocity.x*=material.tipFriction;endVelocity.z*=material.tipFriction;
      if(end.y<=floor+radius+.0005 && falling<0)endVelocity.y=Math.min(material.maxBounce,-falling*material.restitution);
    }
  }
  return {joint,end,contacts};
}

export function angularImpulse(time,velocity,stiffness=92,damping=13,limit=.27) {
  let angle=0,speed=velocity;
  for(let t=0;t<time;t+=1/120) {
    const h=Math.min(1/120,time-t);
    speed+=(-stiffness*angle-damping*speed)*h;
    angle=clamp(angle+speed*h,-limit,limit);
  }
  return angle;
}

const origin=new Vector3(),knee=new Vector3(),tip=new Vector3(),impulse=new Vector3();
const pelvis=new Vector3(),chest=new Vector3(),pole=new Vector3(),outward=new Vector3();
import {receivedFlight} from "./flight-response.js";
// The active limb solver enters late in flight. Start rail clearance
// earlier on both rigs to keep the switch to constrained joints continuous.
export function anticipateRail(actor,f,m){
  if(f.mode!=="thrown" || lowThrow(f.action))return;
  const stage=throwStage(f);
  if(stage<.34 || stage>=.65 && !actor.lightRig && !f.releaseMove?.escape)return;
  const rail=m.objects?.find(o=>o.kind==="rail" && o.brokenAt==null && o.outside===f.outside);
  if(!rail || Math.abs(f.x-rail.x)>4 || Math.abs(f.z-rail.z)>3)return;
  for(const c of actor.contacts)for(const chain of [c.arm,c.leg]){
    if(!chain)continue;
    chain.tip.getWorldPosition(tip);
    const z=tip.z;
    railContact(m,f,rail,tip,actor.root.position.y,chain===c.arm?.052:c.ankle.y);
    if(tip.z===z)continue;
    tip.z=z+(tip.z-z)*smooth((stage-.34)/.25);
    chain.lower.getWorldPosition(pole).sub(chain.upper.getWorldPosition(origin));
    solveChain(chain,tip,pole);
  }
}
// As the rail buckles the trapped boot can travel through its old footprint.
// Ease that clearance out once, on the recorded break clock on both rigs.
export function releaseRail(actor,f,m){
  if(f.mode!=="down" || !f.landed || f.age>14 || f.matPlay || f.wake || m.pin?.defender===f.slot)return;
  const hit=landingContact(m.events,f.slot,m.tick,f.age);
  if(landingObstacle(m.events,hit)?.kind!=="rail")return;
  const rail=m.objects?.find(o=>o.kind==="rail" && o.brokenAt===hit.t && o.outside===f.outside);
  if(!rail)return;
  const retain=1-smooth((m.tick-hit.t)/13);
  if(!retain)return;
  for(const c of actor.contacts){
    const chain=c.leg;
    if(!chain)continue;
    chain.tip.getWorldPosition(tip);
    const z=tip.z;
    railContact(m,f,rail,tip,actor.root.position.y,c.ankle.y,hit.attacker);
    if(tip.z===z)continue;
    tip.z=z+(tip.z-z)*retain;
    chain.lower.getWorldPosition(pole).sub(chain.upper.getWorldPosition(origin));
    solveChain(chain,tip,pole,{tip:actor.root.position.y+c.ankle.y,bend:actor.root.position.y+.091});
  }
}
export function articulatedFall(actor,f,m,reduced=false) {
  actor.articulatedContacts=0;
  const airborne=f.mode==="thrown" && !lowThrow(f.action) && !f.releaseMove?.escape;
  const down=f.mode==="down" && actor.mat && !f.matPlay && !actor.mat.catchFall;
  if(!airborne && !down)return;
  if(f.wake || m.pin?.defender===f.slot || (actor.mat?.rise??0)>.14)return;
  const stage=airborne?throwStage(f):0;
  if(airborne && stage<.65)return;
  const age=airborne?Math.max(0,(stage-.65)*f.duration):f.age-(f.dropHeight!=null&&freeClimb(m)?fallTicks(f.dropHeight):f.landed?0:24);
  // The window extends to 90 only so a rules 39 heavy landing can settle;
  // past 72 the fade below is already zero at every other version, so
  // entering the longer window changes nothing there.
  if(age<0 || age>90)return;
  const event=landingContact(m.events,f.slot,m.tick,f.age);
  const venue=venues[m.options.venue];
  const base=impactSurface(venue?.floor,venue?.ring,f.outside);
  const obstacle=m.version>=39 && down && f.landed && !reduced && landingObstacle(m.events,event);
  const material=obstacle?{...base,vertical:base.vertical*obstacle.lift,
    maxBounce:base.maxBounce*obstacle.lift,coupling:obstacle.coupling,
    damping:obstacle.damping,restitution:obstacle.restitution}:base;
  const hit=actor.diveReaction??event??(f.landed?f.sell:f.reaction);
  const flight=down && !reduced && m.version>=39 && !f.landed ? receivedFlight(f,m.events) : null;
  const force=clamp((actor.diveReaction?.force??hit?.impulse??(airborne?.72:.56))*Math.sqrt(105/actor.mass),.15,1.7);
  const fall=down && !f.landed ? f.downStrikeFall : null;
  const side=fall?.side??hit?.side??actor.motion.lead;
  const angle=fall?.axis??hit?.landingAxis??hit?.axis??hit?.angle??f.reaction?.angle??actor.root.rotation.y;
  const settle=settleTicks(m.version,down,force);
  const crash=airborne?crashScale(m.version,f.duration??0):1;
  const handoff=actor.mat?.strikePlan&&actor.mat.strikePlan.direction!=="backward"?smooth((f.age-actor.mat.directionalEnd)/6):1;
  const fade=(1-smooth((age-41-settle)/31))*(1-smooth((actor.mat?.rise??0)/.14))*handoff;
  // Hand the limb motors back to the authored breakfall across the last
  // four flight samples. At touchdown the ground impulse starts at zero.
  const release=m.version>=39 && airborne && !reduced && !f.releaseMove ?
    smooth((f.duration-f.age)/4):1;
  const weight=(airborne?smooth((stage-.65)/.16)*release:smooth(age/3))*fade;
  if(!weight)return;
  // The authored throw clock can reach its flat pose before physical
  // contact. Let the free legs trail until the last few authority samples.
  const drop=airborne&&!reduced&&traversal(m)?f.age/f.duration:0;
  const flex=smooth((drop-.73)/.15)*smooth((1-drop)/.135);
  const time=Math.min(age/60,.9);
  if(down) {
    // Rules 39 landmark support is computed from the pose this call was
    // handed, before any articulated rotation is applied, with the lift a
    // previous call left in the pivot taken back out of the measurement.
    // The correction is then a pure function of the recorded pose: a cold
    // seek and a warm run enter with the same pose and receive the same
    // lift, instead of the lift feeding on live world positions that
    // already include this layer's own earlier output.
    let lift39=0,prevLift39=0;
    if(m.version>=39){
      prevLift39=actor.articulatedLift??0;
      actor.root.updateMatrixWorld(true);
      actor.bones.head.getWorldPosition(origin);
      actor.bones.pelvis.getWorldPosition(pelvis);
      actor.bones.chest.getWorldPosition(chest);
      const headLift39=Math.max(0,actor.root.position.y+.125-(origin.y-prevLift39))*smooth(age/4)*fade;
      const torsoLift39=reduced?0:landmarkLift(
        [{y:pelvis.y-prevLift39,radius:.115},{y:chest.y-prevLift39,radius:.135}],
        actor.root.position.y,weight);
      lift39=Math.max(headLift39,torsoLift39);
    }
    const bend=angularImpulse(time,force*1.6),neck=angularImpulse(Math.max(0,time-.022),force*2.1,125,15,.24);
    const accent=!reduced && m.version>=39 && actor.impactAccent;
    const response=(accent?.pulse??0)*weight;
    actor.bones.chest.rotateX(bend*(.52+(accent?.zone==="body"?.28:0)*response)*fade);
    actor.bones.chest.rotateZ(side*bend*.76*fade);
    actor.bones.head.rotateX(-neck*.78*fade);
    actor.bones.head.rotateY(side*neck*(.8+(accent?.zone==="head"?.18:0)*response)*fade);
    if(!reduced){
      // A small coupled angular response transfers load from trunk to neck.
      // The existing head clearance and limb IK remain responsible for contacts.
      const recoil=m.version>=39?bodyRecoil(time,force,material,side):coupledRecoil(time,force,material,side);
      // Apply local recoil to the posed bones without moving the root.
      if(m.version>=39){
        actor.bones.pelvis.rotateX(.45*recoil.pelvis*weight);
        actor.bones.abdomen?.rotateX(.58*recoil.abdomen*weight);
      }
      actor.bones.chest.rotateX(.48*recoil.torso*weight);
      actor.bones.chest.rotateZ(.55*recoil.roll*weight);
      actor.bones.head.rotateX(-.68*recoil.neck*weight);
    }
    if(hit?.branch) {
      // Carry the recorded release lane into this single articulated layer.
      // The wide sling loads one shoulder; the drive loads trunk flexion.
      const sling=hit.branch==="sling";
      const branchTurn=angularImpulse(time,force*(sling?2.8:.7));
      const branchBend=angularImpulse(time,force*(sling?.55:2.4),108,14,.21);
      actor.bones.chest.rotateZ(side*branchTurn*fade);
      actor.bones.chest.rotateX(branchBend*fade);
      actor.bones.head.rotateY(side*neck*(sling?.26:.09)*fade);
    }
    actor.root.updateMatrixWorld(true);
    if(m.version>=39){
      // Apply the entry-computed support as a delta against the lift
      // already in the pivot, so repeating this call at the same recorded
      // pose is idempotent and no history accumulates in the pivot.
      actor.pivot.position.y+=lift39-prevLift39;
      actor.articulatedLift=lift39;
    }else{
      actor.bones.head.getWorldPosition(origin);
      const headLift=Math.max(0,actor.root.position.y+.125-origin.y)*smooth(age/4)*fade;
      actor.pivot.position.y+=headLift;
    }
    actor.pivot.updateWorldMatrix(true,true);
  }
  actor.bones.pelvis.getWorldPosition(pelvis);actor.bones.chest.getWorldPosition(chest);
  const body=[pelvis,chest,Math.min(.205,.146+Math.max(0,actor.mass-80)*.00045)];
  actor.articulatedContacts=0;
  for(const c of actor.contacts)for(const arm of [true,false]) {
    const chain=arm?c.arm:c.leg;
    chain.upper.getWorldPosition(origin);chain.lower.getWorldPosition(knee);chain.tip.getWorldPosition(tip);
    const near=c.side===side;
    const branch=hit?.branch==="drive" && !arm?1.22:hit?.branch==="sling" && arm && !near?1.18:1;
    const scale=(near?.86:1.13)*(arm?1:.76)*force*branch*crash*(flight?.[arm?5:6]??1);
    impulse.set(Math.sin(angle)*.40+c.side*.25,airborne?.12:1.08*(reduced?1:material.vertical),Math.cos(angle)*.37).multiplyScalar(scale);
    if(down&&!arm&&!reduced)impulse.y*=powerbombReceiverScale(event,c.side);
    const facing=actor.root.rotation.y;
    outward.set(c.side*Math.cos(facing),0,-c.side*Math.sin(facing));
    const solved=integrateLimb(origin,knee,tip,{time,impulse,floor:actor.root.position.y,
      first:chain.first,second:chain.second,arm,body,outward,material:down&&!reduced?material:defaultSurface});
    const target=solved.end.lerp(tip,1-weight);
    const tuck=arm?0:flex*(near?.52:1)*Math.min(1.12,Math.sqrt(108/actor.mass));
    if(tuck){
      target.lerp(origin,.22*tuck);
      target.y+=.205*tuck;
      target.addScaledVector(outward,.07*tuck);
    }
    target.y=Math.max(actor.root.position.y+(arm?.052:c.ankle.y),target.y);
    // Preserve the released baseline's rail/table/solid-object projection.
    // The old oscillation solver does not run on top of this joint solve.
    supportTip(m,f,target,actor.root.position.y,arm?.052:c.ankle.y);
    pole.subVectors(solved.joint,origin).lerp(knee.sub(origin),1-weight);
    if(tuck)pole.y+=.54*tuck;
    solveChain(chain,target,pole,arm?null:{tip:actor.root.position.y+c.ankle.y,bend:actor.root.position.y+.091});
    actor.articulatedContacts+=solved.contacts;
  }
}

// A mat victim is still in the paired animation. Keep the trunk, grip and
// protecting forearm authored. Simulate the free arm and delayed boot loads
// over the recorded contact, then blend back before the recovery transition.
export function articulatedMatReaction(actor,f,m) {
  const beat=actor.matBeat, follow=beat?.follow;
  if(!follow || !beat.receiver || f.mode!=="grounded" || actor.reducedMotion ||
     actor.lightRig || beat.bridgeLift || beat.bridgeCatch)return 0;
  const venue=venues[m.options.venue];
  const material=impactSurface(venue?.floor,venue?.ring,f.outside||f.matPlay.id==="pull_out");
  const floor=actor.root.position.y,theta=actor.root.rotation.y;
  const fade=1-smooth((follow.age-follow.end*.55)/(follow.end*.45));
  let count=0;
  for(const c of actor.contacts)for(const arm of [true,false]){
    const near=c.side===beat.side;
    if(arm&&!near)continue;
    const delay=arm?1:near?2:4;
    const elapsed=follow.age-delay;
    if(elapsed<=0)continue;
    const scale=arm?follow.protect:near?follow.near:follow.far;
    const weight=.52*smooth(elapsed/3)*fade;
    if(!weight||!scale)continue;
    const chain=arm?c.arm:c.leg;
    chain.upper.getWorldPosition(origin);
    chain.lower.getWorldPosition(knee);
    chain.tip.getWorldPosition(tip);
    const lateral=c.side*(.15+.56*follow.roll);
    impulse.set(Math.cos(theta)*lateral,material.vertical*Math.min(1.8,scale*(arm?2.2:7)),-Math.sin(theta)*lateral);
    const solved=integrateLimb(origin,knee,tip,{time:elapsed/60,impulse,floor,
      first:chain.first,second:chain.second,arm,material});
    const target=solved.end.lerp(tip,1-weight);
    const radius=arm?.06:c.ankle.y;
    supportTip(m,f,target,floor,radius);
    pole.subVectors(solved.joint,origin).lerp(knee.sub(origin),1-weight);
    solveChain(chain,target,pole,{tip:floor+radius,bend:floor+(arm?.066:.091)});
    count++;
  }
  return count;
}
