// Detached tie-up study. An interior sample cannot authorize entry, release,
// an altered gameplay goal, training data or replacement motion in a take.
import {Vector3} from 'three';
import {applyPose,capturePair,finish} from './native.js';
import {applySkin,gripNodes,planSkin} from './grip.js';
import {betweenPoses} from './support-sweep.mjs';
import {angle,stepRad,shiftM} from './support-path.mjs';
import {studyEntry} from './tie-entry.mjs';
import {coupledStarts,fitCoupled} from './coupled-grip.mjs';
import {fitLink,tieBounds,tieContact,tieRoutes} from './tie-search.mjs';

const roles=['collar','forearm','shoulder','sleeve'];
const regionList=row=>row.geometry.flatMap((g,i)=>g.hands.map(({name,side})=>({i,side,name})));
const own=(a,b)=>a.i===b.i&&a.side===b.side&&a.name===b.name;
const matches=(list,links)=>list.length===4&&links.every(link=>list.some(h=>own(link,h)));

// Infer actual handedness from the recorded exchange. Both opponents must
// keep all four distinct roles on one continuous run.
export function tieWindow(ep,base,track){
  if(ep.reversal||![0,1].includes(ep.seat)||track.variant!=='transfer'||
    track.frames.length!==ep.frames.length||track.frames.some((f,t)=>f.tick!==t||
      f.local.length!==2||f.local.some((p,i)=>p.id!==base.actors[i].id)||ep.frames[t].match.tick!==t))
    throw Error('Expected a matched Slam transfer');
  const active=row=>regionList(row).some(h=>h.name!=='carry');
  const run=track.frames.filter(active),start=run[0]?.tick,end=run.at(-1)?.tick;
  if(run.length<2||run.length!==end-start+1||start<1||end>=track.frames.length-1||
    ep.frames.filter(active).length!==run.length)throw Error('Expected one continuous tie');
  const stamp=regionList(run[0]),holder=ep.seat;
  const links=roles.map((name,j)=>{
    const i=j===0||j===3?holder:1-holder,hand=stamp.find(h=>h.i===i&&h.name===name);
    if(!hand||![-1,1].includes(hand.side))throw Error('Missing tie role');
    return {...hand,k:Number(hand.side>0)};
  });
  if(links[0].side!==links[2].side||links[1].side!==links[3].side||links[0].side===links[1].side||
    run.some(row=>!matches(regionList(row),links)||!matches(regionList(ep.frames[row.tick]),links)))
    throw Error('Changing tie roles');
  return {start,end,links};
}

function restore(base,frame,next,u=0){
  base.actors.forEach((a,i)=>{
    a.qualification=frame.players[i].fit;
    applyPose(a,base.rigs[i],u?betweenPoses(frame.local[i],next.local[i],u):frame.local[i]);
  });
}

function choose(base,track,skin,window,links,log){
  const {start,end}=window;
  for(const [index,route] of tieRoutes[links[0].name].entries()){
    const result=[];
    for(let t=start;t<=end;t++){
      restore(base,track.frames[t]);
      const fitted=fitLink(base,links,skin[t],route);
      if(!fitted){log.push({index,blocked:t});break;}
      result.push(fitted);
    }
    if(result.length===end-start+1){
      log.push({index,blocked:null});
      return result;
    }
  }
  // Solve from either endpoint without skipping a pose or changing the
  // recording's order. Only continue a successful path from its prior fit.
  for(const [index,seed] of coupledStarts[links[0].name].entries()){
    const result=[],{backward}=seed;
    let angles=seed.angles,blocked=null;
    for(let j=0;j<=end-start;j++){
      const t=backward?end-j:start+j;
      restore(base,track.frames[t]);
      const fit=fitCoupled(base,links,skin[t],angles);
      if(!fit){blocked=t;break;}
      result[t-start]=fit.plan;
      angles=fit.angles;
    }
    log.push({solver:'coupled',index,backward,blocked});
    if(blocked===null)return result;
  }
  return null;
}

function point(base,h){
  const actor=base.actors[h.i],arm=actor.contacts[h.k].arm;
  const q=gripNodes(actor,h.k,false).map(n=>n.quaternion.clone());
  const at=b=>b.getWorldPosition(new Vector3()),position=at(arm.tip),elbow=at(arm.lower);
  const flex=elbow.clone().sub(at(arm.upper)).angleTo(position.clone().sub(elbow));
  const legal=arm.limits&&flex>=arm.limits.min-1e-6&&flex<=arm.limits.max+1e-6;
  return {q,position,flex,legal,...tieContact(base.probes,h,arm)};
}

function tally(){
  return {samples:0,clear:0,crossed:0,enclosed:0,uncertain:0,minGapM:null,maxGapM:null,
    minHandM:null,minArmM:null};
}
function count(row,v){
  row.samples++;
  if(v.clear)row.clear++;
  if(v.armM===0||v.handM===0)row.crossed++;
  if([v.wrist,v.palm].includes('inside'))row.enclosed++;
  if([v.wrist,v.palm].includes('uncertain'))row.uncertain++;
  row.minGapM=Math.min(row.minGapM??Infinity,v.gapM);
  row.maxGapM=Math.max(row.maxGapM??0,v.gapM);
  row.minHandM=Math.min(row.minHandM??Infinity,v.handM);
  row.minArmM=Math.min(row.minArmM??Infinity,v.armM);
}

function auditTie(base,track,frames,window){
  const {start,end,links}=window;
  const report={peakTravelM:0,peakTurnRad:0,peakStepM:0,peakStepRad:0,peakGoalErrorM:0,
    minFlexRad:Infinity,maxFlexRad:0,
    native:{before:tally(),after:tally()},between:{before:tally(),after:tally()},
    regions:Object.fromEntries(roles.map(role=>[role,tally()])),issues:[]};
  const previous=new Map();
  // Reload the actual local rotations. This includes mutual effects that a
  // single-arm trial misses and measures the entire hand and forearm again.
  for(let j=start*4;j<=end*4;j++){
    const t=Math.floor(j/4),u=j/4-t,part=u?report.between:report.native;
    restore(base,track.frames[t],track.frames[t+1],u);
    const before=links.map(h=>point(base,h));
    restore(base,frames[t],frames[t+1],u);
    for(const [m,h] of links.entries()){
      const {name,i,side}=h,b=before[m],p=point(base,h);
      count(part.before,b);count(part.after,p);count(report.regions[name],p);
      report.minFlexRad=Math.min(report.minFlexRad,p.flex);
      report.maxFlexRad=Math.max(report.maxFlexRad,p.flex);
      if(!p.legal)report.issues.push({at:j/4,name,reason:'elbow flexion',flexRad:p.flex});
      if(!p.clear)report.issues.push({at:j/4,name,gapM:p.gapM,handM:p.handM,armM:p.armM,
        wrist:p.wrist,palm:p.palm});
      const diff=p.position.sub(b.position),dq=p.q.map((q,k)=>b.q[k].invert().multiply(q).normalize());
      report.peakTravelM=Math.max(report.peakTravelM,diff.length());
      report.peakTurnRad=Math.max(report.peakTurnRad,angle(dq));
      if(u)continue;
      const get=f=>f.players[i].grip.find(g=>g.side===side&&g.name===name);
      const old=get(track.frames[t]),trial=get(frames[t]);
      if(!old||!trial||JSON.stringify(old.goal)!==JSON.stringify(trial.goal))
        throw Error('Changed tie goal');
      if(old.goal){
        if(!Number.isFinite(trial.goalErrorM))throw Error('Missing tie residual');
        report.peakGoalErrorM=Math.max(report.peakGoalErrorM,trial.goalErrorM);
      }
      const last=previous.get(name);
      if(last){
        report.peakStepM=Math.max(report.peakStepM,diff.distanceTo(last.diff));
        report.peakStepRad=Math.max(report.peakStepRad,angle(dq,last.dq));
      }
      previous.set(name,{diff,dq});
    }
  }
  if(!(report.peakTurnRad<=tieBounds.turnRad&&report.peakTravelM<=tieBounds.travelM&&
    report.peakStepRad<=stepRad&&report.peakStepM<=shiftM))report.issues.push({reason:'offset envelope'});
  return report;
}

export function studyTie(ep,base,track,guide,{entry=false}={}){
  if(typeof entry!=='boolean')throw Error('Expected a tie entry choice');
  const window=tieWindow(ep,base,track),{start,end,links}=window;
  const report={start,end,canPublish:false,trainingEligible:false,sampledClear:false,
    routes:{collar:[],shoulder:[]},holds:['experimental hand targets','entry and release unverified']};
  const snapshot=base.cache.save(),fits=base.actors.map(a=>a.qualification);
  try{
    const skin=base.skin??finish(planSkin(ep,base));
    const first=choose(base,track,skin,window,links.slice(0,2),report.routes.collar);
    const second=choose(base,track,skin,window,links.slice(2),report.routes.shoulder);
    if(!first||!second){
      report.holds.push('incomplete linked contact');
      return {report,candidate:null};
    }
    const frames=track.frames.slice();
    for(let t=start;t<=end;t++){
      const source=track.frames[t],edits=source.players.map(p=>p.edits.slice());
      restore(base,source);
      applySkin(base.actors,[...first[t-start],...second[t-start]],edits);
      frames[t]=capturePair(base,ep.frames[t],edits,guide,frames[t-1]);
    }
    report.audit=auditTie(base,track,frames,window);
    report.sampledClear=report.audit.issues.length===0;
    if(!report.sampledClear)report.holds.push('sampled grip or motion limit');
    const candidate={frames,rigs:base.rigs,variant:'experimental-tie'};
    if(entry&&report.sampledClear){
      const approach=studyEntry(ep,base,track,candidate,guide,window);
      report.entry=approach.report;
      if(approach.candidate){
        report.holds=['experimental hand targets','release unverified'];
        return {report,candidate:approach.candidate};
      }
      report.holds.push('approach blocked');
    }
    return {report,candidate};
  }finally{
    base.cache.restore(snapshot);
    base.actors.forEach((a,i)=>{a.qualification=fits[i];});
  }
}
