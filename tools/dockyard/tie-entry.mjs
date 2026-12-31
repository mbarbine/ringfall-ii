// Survey the unloaded approach to a solved four-hand tie. Transforms are
// relative to the matching transfer tick. The original packet and every
// grip, hold, release and action boundary remain separate from this study.
import {Vector3,Quaternion} from 'three';
import {solveChain} from '../../src/contact.js';
import {applyPose,capturePair} from './native.js';
import {gripNodes,applySkin} from './grip.js';
import {betweenPoses} from './support-sweep.mjs';
import {angle,moveM,shiftM,stepRad} from './support-path.mjs';
import {handQuery,supportQuery} from './surface.mjs';
import {inspectHandVolume} from './skin-volume.js';
import {armPose,approachFrame,approachTicks,solveApproach} from './arm-approach.mjs';

const position=b=>b.getWorldPosition(new Vector3());
const rotation=b=>b.getWorldQuaternion(new Quaternion());
const turnRad=.72;
function restore(base,frames,t,u=0){
  base.actors.forEach((actor,i)=>{
    actor.qualification=frames[t].players[i].fit;
    const local=frames[t].local[i];
    applyPose(actor,base.rigs[i],u?betweenPoses(local,frames[t+1].local[i],u):local);
  });
}

function prepare(base,track,candidate,{start,links}){
  const {actors,probes}=base;
  restore(base,track.frames,start);
  const before=armPose(actors,links);
  restore(base,candidate.frames,start);
  const goal=armPose(actors,links);
  const post=links.find(h=>h.name==='shoulder');
  const hit=handQuery(probes,post.i,post.k,post.name)();
  const normal=new Vector3(...hit.from).sub(new Vector3(...hit.to)).normalize();
  const samples=Array.from({length:approachTicks+1},(_,j)=>{
    restore(base,track.frames,start-approachTicks+j);
    return approachFrame(actors,links,before,goal,j);
  });
  return {samples,normal};
}

// Back the contact hand out along the actual post normal when a finger
// crosses the chest just before the loaded sample. Hold its world attitude.
function withdraw(base,{i,k},q,normal,d){
  const actor=base.actors[i],arm=actor.contacts[k].arm,nodes=gripNodes(actor,k,true);
  const old=nodes.map(n=>n.quaternion.clone());
  try{
    nodes.forEach((n,j)=>n.quaternion.multiply(q[j]).normalize());
    arm.upper.updateWorldMatrix(true,true);
    const face=rotation(arm.tip),target=position(arm.tip).addScaledVector(normal,d);
    solveChain(arm,target,position(arm.lower).sub(position(arm.upper)));
    arm.tip.quaternion.copy(rotation(arm.tip.parent).invert().multiply(face)).normalize();
    return nodes.map((n,j)=>old[j].clone().invert().multiply(n.quaternion).normalize());
  }finally{
    nodes.forEach((n,j)=>n.quaternion.copy(old[j]));
    arm.upper.updateWorldMatrix(true,true);
  }
}

function bake(ep,base,track,candidate,guide,window,path,normal,back){
  const {start,links}=window,begin=start-approachTicks,frames=candidate.frames.slice();
  for(let t=begin+1;t<start;t++){
    const j=t-begin,left=start-t;
    restore(base,track.frames,t);
    const plan=links.map((h,n)=>{
      let q=path[j][n];
      if(back&&left<4&&h.name==='shoulder')q=withdraw(base,h,q,normal,back*(4-left)/3);
      return {...h,q};
    });
    const edits=track.frames[t].players.map(p=>p.edits.slice());
    applySkin(base.actors,plan,edits);
    frames[t]=capturePair(base,ep.frames[t],edits,guide,frames[t-1]);
  }
  return {frames,rigs:base.rigs,variant:'experimental-tie-entry'};
}

function summary(){
  return {native:0,between:0,handCrossings:0,armCrossings:0,buried:0,uncertain:0,blocked:0};
}

function audit(base,reference,current,{start,links},stopEarly){
  const {actors,probes}=base;
  const result={samples:summary(),peakMoveM:0,peakStepM:0,peakTurnRad:0,peakStepRad:0,
    peakWristStepM:0,minFlexRad:Infinity,maxFlexRad:0,firstIssue:null};
  const prev=[];
  const issue=(at,h,reason)=>{result.firstIssue??={at,name:h.name,reason};};
  // Include both joins. Count only the unloaded samples, as the first
  // loaded pose is independently audited with its three other grips.
  for(let j=(start-approachTicks)*4;j<=start*4;j++){
    const at=j/4,t=Math.floor(at),u=at-t;
    restore(base,reference,t,u);
    const a=armPose(actors,links);
    restore(base,current,t,u);
    const b=armPose(actors,links);
    for(const [n,h] of links.entries()){
      const {i,k}=h,arm=actors[i].contacts[k].arm;
      const wrist=b[n].tip,offset=wrist.clone().sub(a[n].tip);
      const correction=a[n].q.slice(0,3).map((q,m)=>q.invert().multiply(b[n].q[m]).normalize());
      const move=offset.length(),turn=angle(correction);
      const flex=b[n].elbow.clone().sub(b[n].shoulder).angleTo(wrist.clone().sub(b[n].elbow));
      result.peakMoveM=Math.max(result.peakMoveM,move);
      result.peakTurnRad=Math.max(result.peakTurnRad,turn);
      result.minFlexRad=Math.min(result.minFlexRad,flex);
      result.maxFlexRad=Math.max(result.maxFlexRad,flex);
      if(!(move<=moveM&&turn<=turnRad))issue(at,h,'offset envelope');
      if(!(arm.limits&&flex>=arm.limits.min-1e-6&&flex<=arm.limits.max+1e-6))
        issue(at,h,'elbow flexion');
      if(!u){
        if(prev[n]){
          const step=offset.distanceTo(prev[n].offset),change=angle(correction,prev[n].correction);
          result.peakWristStepM=Math.max(result.peakWristStepM,wrist.distanceTo(prev[n].wrist));
          result.peakStepM=Math.max(result.peakStepM,step);
          result.peakStepRad=Math.max(result.peakStepRad,change);
          if(!(step<=shiftM&&change<=stepRad))issue(at,h,'step envelope');
        }
        prev[n]={wrist,offset,correction};
      }
      if(at<start){
        const counter=result.samples;
        counter[u?'between':'native']++;
        const query=supportQuery(probes,i,k),{handHit,armHit}=query.crossings();
        const {buried,uncertain}=inspectHandVolume(probes[1-i].skin,arm);
        if(handHit)counter.handCrossings++;
        if(armHit)counter.armCrossings++;
        if(buried)counter.buried++;
        if(uncertain)counter.uncertain++;
        if(handHit||armHit||buried||uncertain){
          counter.blocked++;
          issue(at,h,handHit?'hand':armHit?'forearm':buried?'inside':'uncertain');
        }
      }
      if(stopEarly&&result.firstIssue)return result;
    }
  }
  return result;
}

export function studyEntry(ep,base,track,candidate,guide,window){
  const {start}=window,begin=start-approachTicks;
  const report={begin,end:start,sampledClear:false,trials:[]};
  const held=reason=>({report:{...report,reason},candidate:null});
  if(begin<1||track.frames.slice(begin,start).some(f=>f.geometry.some(g=>g.hands.length)))
    return held('no complete free approach');
  const {samples,normal}=prepare(base,track,candidate,window);
  report.before=audit(base,track.frames,track.frames,window,false);
  let route=0;
  for(const path of solveApproach(samples)){
    for(const back of [0,.016,.032]){
      const trial=bake(ep,base,track,candidate,guide,window,path,normal,back);
      const measured=audit(base,track.frames,trial.frames,window,true);
      const issue=measured.firstIssue??(measured.peakWristStepM>report.before.peakWristStepM+1e-7?
        {at:start,name:'path',reason:'increased peak wrist movement'}:null);
      report.trials.push({route,withdrawM:back,issue});
      if(!issue){
        report.after=measured;
        report.sampledClear=true;
        return {report,candidate:trial};
      }
      if(issue.at<=start-4||issue.name!=='shoulder')break;
    }
    route++;
  }
  return held('no clear approach within the transition limits');
}
