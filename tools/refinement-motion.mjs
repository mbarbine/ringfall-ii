// A rights-checked temporal demonstration. Raw media, ineligible review
// episodes, player tapes and pose arrays have no admission path here.
import {createHash} from 'node:crypto';
import {createMatch,step} from '../src/simulation.js';
import {motionLabOptions,motionLabAttackInput} from '../src/motion-lab-exchange.js';
import {delayedObservations} from './refinement-sparring.mjs';

const permits=new WeakMap();
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const hash=value=>typeof value==='string'&&/^[0-9a-f]{64}$/.test(value);
const ages=[2,24,30,36,42,48,54,60,66,72];
export const motionRoster=Object.freeze(['chad','dale','chelsea','wrecking_ball']);
// Coarse ingress bound before the compiler validates its exact binary layout.
export const motionBytes=192*1024;

export function validateTarget(summary){
  const s=summary??{};
  const ticks=[s.gripTick,s.liftTick,s.impactTick,s.recoveryTick];
  if(s.schema!==1||s.action!=='dockyard_powerslam'||s.hz!==60||
     !['engine-simulation','authorized-video'].includes(s.source)||
     !hash(s.sha256)||!hash(s.sourceGroup)||s.split!=='development'||s.trainingEligible!==true||
     !ticks.every((v,i)=>Number.isSafeInteger(v)&&v>=0&&v<=36000&&(!i||v>ticks[i-1]))||
     !Number.isFinite(s.confidence)||s.confidence<=0||s.confidence>1||
     ![s.peakGripGapM,s.peakSolePenetrationM].every(v=>Number.isFinite(v)&&v>=0&&v<=1))
    throw Error('Invalid or ineligible paired motion');
  return [s.liftTick-s.gripTick,s.impactTick-s.liftTick,s.recoveryTick-s.impactTick];
}

export async function admitMotion(artifact,permit){
  if(!(artifact instanceof Uint8Array)||artifact.byteLength===0||artifact.byteLength>motionBytes||
     permit?.split!=='development'||permit.reviewed!==true||permit.trainingApproved!==true||
     Object.keys(permit).length!==7||
     !hash(permit.sourceGroup)||!hash(permit.sha256)||typeof permit.rightsRef!=='string'||
     !/^[A-Za-z0-9_-]{1,64}$/.test(permit.rightsRef)||typeof permit.expiresAt!=='string'||
     !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/.test(permit.expiresAt))
    throw Error('A separate, reviewed training permit is required');
  const bytes=new Uint8Array(artifact);
  const {sha256,sourceGroup,split,expiresAt,trainingApproved,reviewed,rightsRef}=permit;
  const grant={sha256,sourceGroup,split,expiresAt,trainingApproved,reviewed,rightsRef};
  const deadline=Date.parse(grant.expiresAt);
  let last=Date.now(),active=true;
  const check=()=>{
    const now=Date.now();
    if(!active||!Number.isSafeInteger(now)||!Number.isFinite(deadline)||now<last||now>=deadline){
      active=false;
      throw Error('Expired or invalid training clock');
    }
    last=now;
  };
  check();
  if(sha(bytes)!==grant.sha256)throw Error('Motion bytes do not match the permit');
  const {learningSummary}=await import('./dockyard/learning.mjs');
  const summary=await learningSummary(bytes,grant);
  validateTarget(summary);
  if(summary.sha256!==grant.sha256||summary.sourceGroup!==grant.sourceGroup)
    throw Error('Motion lineage does not match the permit');
  check();
  const token=Object.freeze({sha256:grant.sha256,sourceGroup:grant.sourceGroup,source:summary.source,
    permitSha256:sha(JSON.stringify(grant)),expiresAt:grant.expiresAt});
  permits.set(token,{check,summary:structuredClone(summary)});
  return token;
}

export function checkMotion(token){
  if(!permits.has(token))throw Error('Unverified learning source');
  permits.get(token).check();
}

export function releaseMotion(token){
  permits.delete(token);
}

// Use original legal inputs on a new match. The only fitted variable is
// *when* to press Slam after a confirmed grip. Physics and every transition,
// including the complete recovery, remain owned by the 60 Hz simulator.
export function rehearseSlam({ids,seat,pressAge}){
  if(![0,1].includes(seat)||!ages.includes(pressAge)||!Array.isArray(ids)||ids.length!==2||
     !ids.every(id=>motionRoster.includes(id))||ids[0]===ids[1])throw Error('Invalid rehearsal');
  const match=createMatch(motionLabOptions({ids,approach:true}));
  const vision=delayedObservations(match);
  let grip=null,lift=null,impact=null,entry=null,x=null;
  while(match.tick<480){
    const serial=match.serial,t=match.tick,view=vision.next(),commands=[{},{}];
    if(t>=24&&entry===null){
      if(match.players[1].x-match.players[0].x>1.1){
        commands[0]={x:1};commands[1]={x:-1};
      }else{
        entry=t;
        commands[seat]=motionLabAttackInput(0);
        x=view[seat];
      }
    }
    if(grip!==null&&t+1===grip+pressAge)commands[seat]=motionLabAttackInput(2);
    step(match,commands);
    if(match.tick!==t+1)throw Error('Rehearsal stopped');
    for(const e of match.events){
      if(e.n<=serial)continue;
      if(e.type==='grip'&&e.slot===seat&&e.target===1-seat)grip=e.t;
      if(e.type==='lift'&&e.slot===seat&&e.target===1-seat)lift=e.t;
      if(e.type==='throw'){
        if(impact!==null||e.slot!==seat||e.target!==1-seat||e.outcome!=='hit'||
           e.move!=='dockyard_powerslam')throw Error('Unexpected motion demonstration');
        impact=e.t;
      }
    }
    if(impact!==null&&match.players.every(f=>f.mode==='ready')){
      if(!x||grip!==entry+1||!lift||lift<=grip||impact<=lift||match.tick<=impact)
        throw Error('Incomplete motion phases');
      return {x,label:2,phases:[lift-grip,impact-lift,match.tick-impact]};
    }
  }
  throw Error('Incomplete Dockyard recovery');
}

export function motionExamples(token,count){
  checkMotion(token);
  const {summary,check}=permits.get(token);
  const target=validateTarget(summary);
  const rows=[];
  for(const ids of [motionRoster.slice(0,2),motionRoster.slice(2)])for(const seat of [0,1]){
    let best,initialError;
    for(const pressAge of ages){
      check();
      const demo=rehearseSlam({ids,seat,pressAge});
      const error=demo.phases.reduce((s,n,i)=>s+Math.abs(n-target[i]),0);
      initialError??=error;
      if(!best||error<best.error)best={...demo,pressAge,error};
    }
    rows.push({...best,initialError});
  }
  // Four mirrored rehearsals share ONE source. Together they receive at
  // most 5% of the synthetic teachers' weight, discounted for uncertainty,
  // residual contact/ground error, and disagreement with the source phases.
  const reliability=summary.confidence/(1+summary.peakGripGapM/.1+summary.peakSolePenetrationM/.03);
  return rows.map(({x,label,error,pressAge,initialError})=>({x,label,pressAge,error,initialError,
    weight:.05*count/rows.length*reliability/(1+error/30)}));
}
