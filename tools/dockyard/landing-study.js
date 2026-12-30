// A separate, bounded reconstruction of one landing. The original fitted
// take and the live 60 Hz solution remain immutable. Reuse the game's
// capsules, masses, joint cones, impulse solver and fictional floor response.
import {Vector3,Quaternion} from 'three';
import {fitBodies} from '../../src/rigid-ragdoll.js';
import {integrateBodies} from '../../src/rigid-solver.js';
import {impactSurface} from '../../src/material-impact.js';
import {venues} from '../../src/league.js';
import {links} from './fit.js';
import {applyPose} from './native.js';

const v=a=>new Vector3(...a);
const smooth=x=>(x=Math.max(0,Math.min(1,x)),x*x*(3-2*x));
const world=b=>b.origin.clone().applyQuaternion(b.q).add(b.center);

// First entry of two linearly swept sphere centres. This tests the full
// interval, including two disjoint endpoints. It is a broad-phase warning
// for the fitted study, never a stamped hit or a measured skin contact.
export function sweptEntry(a,b,c,d,radius){
  if(!Number.isFinite(radius)||radius<0||![a,b,c,d].every(p=>Array.isArray(p)&&p.length===3&&p.every(Number.isFinite)))
    throw Error('Invalid sweep.');
  const start=v(a).sub(v(c)),velocity=v(b).sub(v(d)).sub(start);
  const C=start.lengthSq()-radius**2;
  if(C<=0)return 0;
  const A=velocity.lengthSq(),B=start.dot(velocity);
  if(A<=1e-16||B>=0)return null;
  const disc=B*B-A*C;
  if(disc<0)return null;
  const t=C/(-B+Math.sqrt(disc));
  return t>=0&&t<=1?t:null;
}

function motionRisk(previous,next,profiles){
  let travel=0,through=0,first=null;
  for(const [slot,profile] of profiles.entries()){
    for(const b of profile){
      const a=previous[slot].bones[b.key],z=next[slot].bones[b.key];
      travel=Math.max(travel,v(a).distanceTo(v(z))/b.radius);
    }
  }
  for(const left of profiles[0])for(const right of profiles[1]){
    const a=previous[0].bones[left.key],b=next[0].bones[left.key];
    const c=previous[1].bones[right.key],d=next[1].bones[right.key];
    const radius=left.radius+right.radius,entry=sweptEntry(a,b,c,d,radius);
    if(entry>0&&v(b).distanceTo(v(d))>radius){
      through++;
      if(!first||entry<first.fraction)first={fraction:entry,pair:[left.key,right.key]};
    }
  }
  return {through,first,steps:Math.min(8,Math.max(2,Math.ceil(travel*1.25),through?6:0))};
}

function drive(link,prior,h){
  if(!prior)return;
  // Integrate residual displacement relative to the new animated target.
  // This preserves the authored root trajectory and its translation speed.
  const error=prior.center.clone().sub(prior.home).clampLength(0,.12);
  link.center.add(error);
  link.q.copy(prior.q);
  const frequency=link.parent?33:66,denominator=(1+h*frequency)**2;
  link.velocity.copy(prior.velocity).addScaledVector(error,-h*frequency**2)
    .divideScalar(denominator).clampLength(0,7);
  const q=link.q,twist=new Vector3(q.x,q.y,q.z);
  twist.normalize().multiplyScalar(2*Math.acos(Math.min(1,Math.abs(q.w)))*Math.sign(q.w||1));
  link.spin.copy(prior.spin).addScaledVector(twist,-h*frequency**2)
    .divideScalar(denominator).clampLength(0,15);
}

// Transfer the response by connected FK. Displayed limbs keep the actual
// fitted lengths, even when the iterative contact constraints have residuals.
function pose(reference,body,weight,diagnostics){
  const bones={},rotations={};
  for(const b of body){
    const offset=world(b).sub(v(reference.bones[b.key]));
    if(!Number.isFinite(offset.length())||!Number.isFinite(b.q.length())||Math.abs(b.q.lengthSq()-1)>1e-5)
      throw Error('Nonfinite landing solve.');
    diagnostics.peakResponseM=Math.max(diagnostics.peakResponseM,offset.length());
    rotations[b.key]=new Quaternion().slerp(b.q,weight);
    if(!b.parent){
      bones[b.key]=v(reference.bones[b.key]).addScaledVector(offset.clampLength(0,.10),weight).toArray();
      continue;
    }
    const parent=b.parent.key;
    const delta=v(reference.bones[b.key]).sub(v(reference.bones[parent]));
    const candidate=delta.applyQuaternion(rotations[parent]).add(v(bones[parent]));
    bones[b.key]=candidate.toArray();
    const gap=world(b).distanceTo(b.arm.clone().applyQuaternion(b.parent.q).add(b.parent.center));
    diagnostics.peakConstraintGapM=Math.max(diagnostics.peakConstraintGapM,gap);
  }
  for(const [a,b] of links){
    const length=map=>v(map[a]).distanceTo(v(map[b]));
    diagnostics.peakLengthErrorM=Math.max(diagnostics.peakLengthErrorM,
      Math.abs(length(bones)-length(reference.bones)));
  }
  return {bones};
}

export function landingWindow(ep){
  // The lifter can be ready on the impact tick itself. The body landing
  // is the receiver. End the window before the receiver regains control.
  const release=ep.ready?.[1-ep.seat];
  if(ep.reversal||![0,1].includes(ep.seat)||!Number.isInteger(ep.beat)||
     !Number.isInteger(release)||release<=ep.beat+1||release>ep.frames.length)
    throw Error('No physical window.');
  return {start:Math.max(1,ep.beat-8),end:Math.min(release-1,ep.beat+32)};
}

export function* landingStudy(ep,base,track,{adaptive=true}={}){
  if(ep.hz!==60||track.frames.length!==ep.frames.length||base.actors.length!==2||
     track.rigs.some((r,i)=>r.id!==base.actors[i].id))throw Error('Require a complete fitted study.');
  const {start,end}=landingWindow(ep);
  const venue=venues[ep.options.venue],frames=Array(ep.frames.length).fill(null);
  const totals={start,end,adaptive,substeps:0,ground:0,self:0,pair:0,sweptThrough:0,
    peakConstraintGapM:0,peakResponseM:0,peakLengthErrorM:0};
  let prior=null;
  try{
    for(let tick=start;tick<=end;tick++){
      const row=ep.frames[tick],frame=track.frames[tick];
      base.cache.restore(row.snapshot);
      const profiles=base.actors.map((actor,i)=>{
        applyPose(actor,track.rigs[i],frame.local[i]);
        return fitBodies(actor);
      });
      const risk=motionRisk(track.frames[tick-1].players,frame.players,profiles);
      const steps=adaptive?risk.steps:2,seconds=1/(60*steps);
      const bodies=profiles.map((links,i)=>{
        for(const [j,link] of links.entries())drive(link,prior?.[i][j],1/60);
        const outside=!!row.match.players[i].outside;
        return {links,seconds,floor:0,layer:outside,passes:5,gravity:9.81,drive:1,
          material:impactSurface(venue.floor,venue.ring,outside)};
      });
      const diagnostics={steps,ground:0,self:0,pair:0,sweptThrough:risk.through,firstSweep:risk.first,
        peakConstraintGapM:0,peakResponseM:0,peakLengthErrorM:0};
      for(let i=0;i<steps;i++){
        const result=integrateBodies(bodies);
        diagnostics.ground+=result[0].contacts+result[1].contacts;
        diagnostics.self+=result[0].self+result[1].self;
        diagnostics.pair+=result[0].external;
      }
      const weight=smooth((tick-start)/8)*smooth((end-tick)/10);
      const players=profiles.map((links,i)=>{
        const influence=weight*(i===ep.seat?.23*smooth((ep.ready[i]-tick)/5):.65);
        return pose(frame.players[i],links,influence,diagnostics);
      });
      if(diagnostics.peakLengthErrorM>1e-6)throw Error('Physical comparison changed fitted lengths.');
      frames[tick]={players,diagnostics};
      totals.substeps+=steps;
      for(const key of ['ground','self','pair','sweptThrough'])totals[key]+=diagnostics[key];
      for(const key of ['peakConstraintGapM','peakResponseM','peakLengthErrorM'])
        totals[key]=Math.max(totals[key],diagnostics[key]);
      prior=profiles;
      yield (tick-start+1)/(end-start+1);
    }
    return {frames,totals};
  }finally{base.cache.restore(ep.frames[0].snapshot);}
}
