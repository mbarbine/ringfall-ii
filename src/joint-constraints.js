// src/joint-constraints.js
// Cosmetic anatomical constraints. Authority still owns roots, contacts and damage.
import {Vector3} from "three";

const spineA=new Vector3(),spineB=new Vector3(),axis=new Vector3(),near=new Vector3();
const elbow=new Vector3(),hand=new Vector3(),sample=new Vector3(),candidate=new Vector3();
const best=new Vector3(),normal=new Vector3(),outward=new Vector3();
const angles=[0,.35,-.35,.72,-.72,1.15,-1.15,1.65,-1.65,Math.PI];

// A coarse first step can move an elbow by another 10 cm when the wrist
// passes the ribs on its way back to guard. Try smaller swivels only on
// that transition. Keep the existing clearance test and every fallback.
const guardAngles=[0,.065,-.065,.145,-.145,.235,-.235,...angles.slice(1)];

export function configureJoints(actor,rules) {
  const enabled=rules>=39;
  for(const c of actor.contacts)for(const chain of [c.arm,c.leg]) {
    if(!chain)continue;
    chain.limits=enabled?{min:chain===c.arm?.055:.035,max:chain===c.arm?2.70:2.62}:null;
    chain.body=enabled&&chain===c.arm?actor:null;
    chain.side=c.side;
    chain.middleFixed=undefined;
  }
}

export function jointReach(chain,distance) {
  if(!chain.limits)return distance;
  const {first:a,second:b,limits:{min,max}}=chain;
  const span=angle=>Math.sqrt(a*a+b*b+2*a*b*Math.cos(angle));
  return Math.min(span(min),Math.max(span(max),distance));
}

function gap(point) {
  axis.subVectors(spineB,spineA);
  const t=Math.max(0,Math.min(1,near.subVectors(point,spineA).dot(axis)/axis.lengthSq()));
  return near.copy(spineA).addScaledVector(axis,t).distanceTo(point);
}

// A two-link IK chain has a free swivel angle. Choose the nearest bend plane
// that keeps the elbow and forearm outside the wrestler's own rib capsule.
// This preserves the requested palm contact instead of pushing it away.
export function clearArmPole(chain,origin,direction,bend,reach,along,height,recoveringGuard=false) {
  const actor=chain.body;
  if(!actor || height<.025)return;
  actor.bones.pelvis.getWorldPosition(spineA);
  actor.bones.chest.getWorldPosition(spineB);
  const radius=Math.min(.207,.146+Math.max(0,actor.mass-80)*.00045);
  hand.copy(origin).addScaledVector(direction,reach);
  normal.copy(bend).cross(direction).normalize();
  let cost=Infinity;
  best.copy(bend);
  for(const angle of recoveringGuard?guardAngles:angles) {
    candidate.copy(bend).multiplyScalar(Math.cos(angle)).addScaledVector(normal,Math.sin(angle));
    elbow.copy(origin).addScaledVector(direction,along).addScaledVector(candidate,height);
    let penetration=Math.max(0,radius+.046-gap(elbow));
    for(const t of [.28,.58,.82]) {
      sample.lerpVectors(elbow,hand,t);
      penetration=Math.max(penetration,Math.max(0,radius+.038-gap(sample)));
    }
    // Do not fold the elbow across the torso merely to clear the far side.
    actor.root.worldToLocal(outward.copy(elbow));
    const cross=Math.max(0,.045-chain.side*outward.x);
    const score=penetration*100+cross*20+Math.abs(angle)*.023;
    if(score<cost){cost=score;best.copy(candidate);}
    if(penetration<.0005 && cross===0)break;
  }
  bend.copy(best);
}

export function segmentGap(point,a,b) {
  axis.subVectors(b,a);
  const t=Math.max(0,Math.min(1,near.subVectors(point,a).dot(axis)/Math.max(1e-9,axis.lengthSq())));
  return near.copy(a).addScaledVector(axis,t).distanceTo(point);
}
