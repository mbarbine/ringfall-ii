// Local leg IK for an offline road-case study. No mutation of the match,
// foot planner, original recording, object, actor root or opposing rig.
import {Quaternion,Vector3} from 'three';
import {solveChain} from '../../src/contact.js';
import {recoveryStep} from '../../src/contact-recovery.js';

export const limits=Object.freeze({
  liftM:.005,clearanceM:.006,displacementM:.14,stepM:.064,ankleSpeedMps:9.6,vertexSpeedMps:10.8,
  accelerationM:.10,kneeStepM:.08,kneeM:.17,ankleErrorM:.001,
  floorDriftM:.002,segmentErrorM:.00001,turnErrorRad:.001
});
const point=b=>b.getWorldPosition(new Vector3());
const rotation=b=>b.getWorldQuaternion(new Quaternion());
const separation=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
export function swingPhase(actor,f,tick,source,event){
  const left=actor.contacts[0];
  if(left.side!==-1||actor.contacts[1].side!==1||!left.leg.limits)
    throw Error('Expected a fitted rules-39 leg pair.');
  const hit=f.reaction;
  const active=tick>source.t&&f.mode==='stun'&&!f.guard&&hit?.t===source.t&&
    hit.zone==='body'&&hit.mode==='check'&&!hit.collapse?.fall;
  const liftM=active?recoveryStep(hit,tick-hit.t,left.side,actor.motion.lead,f.angle,f.duration).y:0;
  const withdrawal=source.move==='split_boot_kick'?1:0;
  return {tick,liftM,movable:tick>source.t+withdrawal&&tick<event.t&&liftM>=limits.liftM,
    ankleM:point(left.leg.tip).toArray()};
}

// Minimize extra acceleration over the entire motion. A state stores the
// last two displacement samples, so a landing is constrained by both its
// incoming and returning foot speed. Every locked sample has one option.
export function swingPath(rows){
  if(rows.length<3||rows.length>32||rows.some((r,i)=>
    !Number.isSafeInteger(r.tick)||i&&r.tick!==rows[i-1].tick+1||
    !Number.isFinite(r.minimumM)||r.minimumM<0||r.ankleM?.length!==3||!r.ankleM.every(Number.isFinite)||
    typeof r.movable!=='boolean')||rows[0].movable||rows.at(-1).movable)
    throw Error('Invalid swing interval.');
  const grid=.002,max=Math.round(limits.displacementM/grid),step=Math.round(limits.stepM/grid);
  let states=[{a:0,b:0,cost:0,path:[]}];
  for(const [i,r] of rows.entries()){
    const floor=Math.ceil(r.minimumM/grid),ceiling=r.movable?max:0;
    if(floor>ceiling)return null;
    const next=new Map();
    for(const state of states){
      const {a,b}=state;
      for(let c=Math.max(floor,b-step);c<=Math.min(ceiling,b+step);c++){
        const curve=c-2*b+a;
        if(Math.abs(curve)*grid>limits.accelerationM+1e-10)continue;
        if(i&&(b||c)){
          const old=rows[i-1].ankleM;
          const speed=separation([old[0]+(c-b)*grid,old[1],old[2]],r.ankleM)*60;
          if(speed>limits.ankleSpeedMps)continue;
        }
        const key=b*(max+1)+c;
        const cost=state.cost+10*curve**2+2*(c-b)**2+c*c;
        if(next.has(key)&&next.get(key).cost<=cost)continue;
        next.set(key,{a:b,b:c,cost,path:[...state.path,c*grid]});
      }
    }
    states=[...next.values()];
    if(!states.length)return null;
  }
  return states.sort((a,b)=>a.cost-b.cost)[0].path;
}

export function withSwing(actor,distance,read){
  if(!Number.isFinite(distance)||distance<0||distance>limits.displacementM)
    throw Error('Swing offset outside the motion budget.');
  const leg=actor.contacts[0].leg;
  const bones=[leg.upper,leg.lower,leg.tip],saved=bones.map(b=>b.quaternion.clone());
  const [hip,knee,ankle]=bones.map(point),orientation=rotation(leg.tip);
  const goal=ankle.clone();
  goal.x-=distance;
  const sync=()=>{
    actor.root.updateMatrixWorld(true);
    actor.root.traverseVisible(node=>{if(node.isSkinnedMesh)node.skeleton.update();});
  };
  try{
    if(distance){
      const pole=knee.clone().sub(hip.clone().lerp(ankle,.5)).normalize();
      solveChain(leg,goal,pole);
      leg.tip.quaternion.copy(rotation(leg.lower).invert()).multiply(orientation);
      sync();
    }
    const bend=point(leg.lower),end=point(leg.tip);
    const metrics={ankleM:end.toArray(),goalM:goal.toArray(),kneeM:bend.toArray(),
      kneeDeltaM:bend.clone().sub(knee).toArray(),errorM:end.distanceTo(goal),
      turnRad:rotation(leg.tip).angleTo(orientation),segmentM:Math.max(
        Math.abs(hip.distanceTo(bend)-leg.first),Math.abs(bend.distanceTo(end)-leg.second))};
    if(!Object.values(metrics).flat().every(Number.isFinite))throw Error('Nonfinite swing pose.');
    return read(metrics);
  }finally{
    bones.forEach((bone,i)=>bone.quaternion.copy(saved[i]));
    sync();
  }
}
