// Pose isolated snapshots in chronological order. Never feed display corrections
// back into poseCard's transition history, match, commands or RNG.
import {Vector3,Quaternion} from 'three';
import {poseCard} from '../../src/ensemble.js';
import {solveChain} from '../../src/contact.js';
import {resolveClothContact} from '../../src/cloth-contact.js';
import {fitGroom} from '../../src/closeup.js';
import {shadeContact} from '../../src/athlete.js';
import {surfaceContact} from '../../src/surface-contact.js';
import {meshClimb} from '../../src/support-map.js';
import {supportGrip} from '../../src/grip-fit.js';
import {palmCenter} from '../../src/contact-patches.js';
import {throwStage} from '../../src/performance.js';
import {createPairMotionAudit} from '../../src/pair-motion-audit.js';
import {createPoseMotionAudit} from '../../src/pose-motion-audit.js';
import {createPoseHandoffAudit} from '../../src/pose-handoff-audit.js';
import {createFootSlideAudit} from '../../src/foot-slide-audit.js';

const sides=['left','right'];
export const joints=['pelvis','abdomen','chest','head',...sides.flatMap(side=>
  ['UpperArm','Forearm','Hand','Thigh','Shin','Foot'].map(k=>side+k))];
export const links=[['pelvis','abdomen'],['abdomen','chest'],['chest','head'],...sides.flatMap(s=>
  [['chest',s+'UpperArm'],[s+'UpperArm',s+'Forearm'],[s+'Forearm',s+'Hand'],
   ['pelvis',s+'Thigh'],[s+'Thigh',s+'Shin'],[s+'Shin',s+'Foot']])];
const pos=o=>o.getWorldPosition(new Vector3());
const rot=o=>o.getWorldQuaternion(new Quaternion());
const vector=v=>v.toArray().map(x=>{if(!Number.isFinite(x))throw Error('Nonfinite rig');return x;});

// Includes non-bone parents and facial morph weights for order-independent seeks.
export function rigCache(actors){
  const nodes=[];
  for(const actor of actors)actor.root.traverse(n=>nodes.push(n));
  // Face actions and the hair clock are nested, outside the material's
  // top-level controls. Omitting them pins eyes, mouth and locks at bind.
  const uniforms=actors.flatMap(a=>[
    ...a.surfaces.flatMap(s=>[...Object.values(s),s.face?.eyes,s.face?.mouth]),
    a.hairMotion,a.hairMotion?.clock,a.hairMotion?.amplitude
  ].filter(u=>u && (typeof u.value==='number'||u.value?.isVector2||u.value?.isVector3||u.value?.isVector4)));
  return {
    shape:JSON.stringify([nodes.map(n=>[n.name,n.type,n.morphTargetInfluences?.length??0]),
      uniforms.map(u=>u.value?.constructor.name)]),
    save:()=>({visible:nodes.map(n=>n.visible),nodes:nodes.map(n=>[...vector(n.position),...vector(n.quaternion),...vector(n.scale),
      ...(n.morphTargetInfluences??[])]),uniforms:uniforms.map(u=>u.value.clone?.()??u.value)}),
    restore(snapshot){
      uniforms.forEach((u,i)=>{
        if(typeof u.value==='number')u.value=snapshot.uniforms[i];
        else u.value.copy(snapshot.uniforms[i]);
      });
      nodes.forEach((n,i)=>{
        n.visible=snapshot.visible[i];
        const v=snapshot.nodes[i];
        n.position.fromArray(v);n.quaternion.fromArray(v,3);n.scale.fromArray(v,7);
        n.morphTargetInfluences?.forEach((_,k)=>n.morphTargetInfluences[k]=v[10+k]);
      });
      for(const actor of actors)actor.root.updateWorldMatrix(true,true);
    }
  };
}

// Run the game's own cloth and appearance passes on the final fitted
// pair. Previous-frame sweeps are intentionally off for random access.
// This is display-only. No shader displacement enters the CPU evidence.
export function dressPose(actors,m,reduced=false){
  for(const [i,a] of actors.entries()){
    const f=m.players[i];
    a.rules=m.version;
    fitGroom(a);
    if(reduced&&a.hairMotion){
      a.hairMotion.amplitude.value=0;
      a.hairMotion.value.set(0,0);
    }
    a.ringwear?.update(f,m.tick,reduced,a.lightRig,actors[f.target]?.bones,true);
  }
  resolveClothContact(actors,meshClimb(m),null);
  surfaceContact(actors,m,true);
  shadeContact(actors,m);
}

function fitTip(chain,target,tolerance){
  const {upper,lower,tip}=chain;
  const previous=[upper,lower,tip].map(b=>b.quaternion.clone());
  const start=pos(tip), orientation=rot(tip);
  solveChain(chain,target,pos(lower).sub(pos(upper)));
  tip.quaternion.copy(rot(tip.parent).invert().multiply(orientation));
  const end=pos(tip);
  if(!Number.isFinite(end.length()) || end.distanceTo(target)>tolerance ||
     end.distanceTo(target)>=start.distanceTo(target) ||
     [upper,lower].some((b,i)=>b.quaternion.angleTo(previous[i])>.16)){
    [upper,lower,tip].forEach((b,i)=>b.quaternion.copy(previous[i]));
    return null;
  }
  return vector(end.sub(start));
}

export function footEvidence(actor,f){
  // Bind ankle height is a sole proxy on the flat dome mat, not a mesh collision.
  const gaps=actor.contacts.map(c=>pos(c.leg.tip).y-actor.root.position.y-c.ankle.y);
  const eligible=['grip','held','throw','ready'].includes(f.mode) && !f.flight && !f.outside &&
    !f.rear && f.speed<=.1;
  const near=gaps[0]<=gaps[1]?0:1;
  return {gaps,support:eligible && Math.abs(gaps[near])<=.018?near:null};
}

export function adjust(actor,f,variant,guide=null){
  const edits=[];
  // Optional weak-perspective side-view hint. Keep original depth, reach and
  // hand orientation. No contacts, holds, throws or damage can be inferred.
  if(variant!=='engine' && guide && f.mode==='ready' && !f.flight){
    for(const [i,side] of sides.entries()){
      const wrist=guide[side+'Hand'],hip=guide.pelvis,head=guide.head;
      if(!wrist||!hip||!head||!guide.verifiedSides)continue;
      const scale=Math.hypot(head.x-hip.x,head.y-hip.y);
      if(scale<20 || hip.y<=head.y)continue;
      const origin=pos(actor.bones.pelvis), units=origin.distanceTo(pos(actor.bones.head))/scale;
      const arm=actor.contacts[i].arm,start=pos(arm.tip);
      const goal=new Vector3(origin.x+(wrist.x-hip.x)*units,origin.y+(hip.y-wrist.y)*units,start.z);
      const delta=goal.clone().sub(start);
      if(delta.length()>.35)continue;
      const offset=fitTip(arm,start.clone().add(delta.clampLength(0,.035)),.004);
      if(offset)edits.push({joint:side+'Hand',offset,basis:'inferred-2d-guide',
        source:[hip.kind,head.kind,wrist.kind],errorBeforePx:delta.length()/units,
        errorAfterPx:goal.distanceTo(pos(arm.tip))/units});
    }
  }
  if(variant==='corrected'){
    const {gaps,support:i}=footEvidence(actor,f);
    if(i!==null && gaps[i]>.001){
      const leg=actor.contacts[i].leg, goal=pos(leg.tip);
      goal.y-=gaps[i];
      const offset=fitTip(leg,goal,.001);
      if(offset)edits.push({joint:sides[i]+'Foot',offset,basis:'assumed-support'});
    }
  }
  return edits;
}

export function inspect(actor,f,other,edits=[]){
  const bones={},orientations={};
  actor.root.updateWorldMatrix(true,true);
  for(const k of joints){
    bones[k]=vector(pos(actor.bones[k]));
    orientations[k]=vector(rot(actor.bones[k]));
  }
  const {gaps,support}=footEvidence(actor,f);
  const grip=(actor.qualification?.gripPatches??[]).map(({side,residual,name,weight,goal})=>
    ({side,residual,name,weight,...(goal?{goal:[...goal]}:{})}));
  // Measure the original world goal independently. Keep the conservative
  // displacement charge on the historical offset experiment.
  for(const patch of grip){
    if(patch.goal){
      const palm=palmCenter(actor.contacts[Number(patch.side>0)].arm,new Vector3());
      patch.goalErrorM=palm.distanceTo(new Vector3(...patch.goal));
      if(!Number.isFinite(patch.goalErrorM))throw Error('Invalid palm goal');
    }
    const change=edits.find(e=>e.basis==='experimental-surface-fit'&&e.side===patch.side);
    if(change){
      patch.originalResidual=patch.residual;
      patch.residual+=change.palmM;
      patch.bound='upper-bound-to-original-palm-target';
    }
  }
  if(f.mode==='throw' && !f.rack && throwStage(f)>=.32 && throwStage(f)<=.49){
    for(const [i,c] of actor.contacts.entries()){
      const target=new Vector3();
      if(supportGrip(target,actor,other,f,i)){
        const residual=target.distanceTo(pos(c.arm.tip));
        grip.push({name:'carry',side:c.side,residual,goal:vector(target),goalErrorM:residual});
      }
    }
  }
  return {slot:f.slot,id:f.id,mode:f.mode,age:f.age,instance:f.actionInstance,move:f.action??null,
    hp:f.hp,stamina:f.stamina,x:f.x,z:f.z,angle:f.angle,vx:f.vx,vz:f.vz,speed:f.speed,
    outside:f.outside,root:vector(actor.root.position),bones,orientations,grip,edits,
    soleGapM:gaps,support,supportBasis:support===null?'unknown':'assumed-flat-mat',
    fit:structuredClone(actor.qualification)};
}

export function bakeFrame(row,actors){
  poseCard(actors,structuredClone(row.match),false,false);
  return actors.map((a,i)=>inspect(a,row.match.players[i],actors[1-i]));
}

// Never restore a quaternion snapshot between sequential poseCard calls.
// A quaternion can map to more than one XYZ Euler triple. Restoring it
// while the animator is still advancing corrupts yaw continuity past pi/2.
export function* bakeReplay(ep,actors,cache,observe){
  for(const a of actors)a.qualification={};
  for(const [t,row] of ep.frames.entries()){
    row.players=bakeFrame(row,actors);
    row.snapshot=cache.save();
    observe?.(row);
    yield (t+1)/ep.frames.length;
  }
  for(const row of ep.frames){
    cache.restore(row.snapshot);
    actors.forEach((a,i)=>a.qualification=row.players[i].fit);
    row.fixed=evaluate(row,actors,'corrected');
  }
}

export function evaluate(row,actors,variant,guide){
  if(!['engine','guided','corrected'].includes(variant))throw Error('Unknown variant');
  return actors.map((a,i)=>{
    const f=row.match.players[i];
    const edits=adjust(a,f,variant,guide?.[i]);
    return inspect(a,f,actors[1-i],edits);
  });
}

export function audit(frames){
  const pair=createPairMotionAudit(),pose=createPoseMotionAudit(),handoff=createPoseHandoffAudit(),
    slide=createFootSlideAudit(),alerts=[];
  let supported=0,peakGapM=0,sumGapM=0,peakGripM=0,corrections=0,peakTravelM=0,penetrationM=0;
  for(const [i,{match,players}] of frames.entries()){
    const t=match.tick;
    alerts.push(...pair.sample(match),...pose.sample(t,players),...handoff.sample(t,players),...slide.sample(t,players));
    for(const p of players){
      corrections+=p.edits.length;
      for(const patch of p.grip)if((patch.weight??1)>=.95)peakGripM=Math.max(peakGripM,patch.residual);
      if(p.support===null)continue;
      const gap=p.soleGapM[p.support];
      supported++;peakGapM=Math.max(peakGapM,Math.abs(gap));sumGapM+=Math.abs(gap);
      penetrationM=Math.max(penetrationM,-gap);
      if(Math.abs(gap)>.004)alerts.push({tick:t,slot:p.slot,code:'support-proxy-gap',gap});
      const prev=frames[i-1]?.players[p.slot],key=sides[p.support]+'Foot';
      if(prev?.support===p.support && prev.mode===p.mode){
        const v=prev.bones[key],w=p.bones[key];
        peakTravelM=Math.max(peakTravelM,Math.hypot(v[0]-w[0],v[2]-w[2]));
      }
    }
  }
  return {supported,peakGapM,meanGapM:supported?sumGapM/supported:null,penetrationM,peakTravelM,
    peakGripM,corrections,pair:pair.report(),pose:pose.report(),handoff:handoff.report(),gait:slide.report(),alerts};
}
