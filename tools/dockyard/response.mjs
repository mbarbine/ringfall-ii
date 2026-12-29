// Matched legal command ablations. A fitted divergence is a simulation-clock
// response proxy. It cannot measure device, human or display latency.
import {replay,defenseSweep} from './decision.js';
export {defenseSweep};
import {createGameplayEvidence} from '../../src/gameplay-evidence.js';
import {fittedActor,preload} from '../grip-continuity.mjs';
import {bakeFrame} from './fit.js';
import {simulate} from './episode.js';

export const markers=['leftHand','rightHand','leftFoot','rightFoot','chest','head','pelvis'];
export const threshold=.01;

export function observeResponse(first,players,baseline,t,pressedAt){
  for(const [i,p] of players.entries()){
    if(first[i])continue;
    for(const j of markers){
      const expected=baseline[i].bones[j];
      const gap=Math.hypot(...p.bones[j].map((x,k)=>x-expected[k]));
      if(!Number.isFinite(gap)||t<pressedAt&&gap>1e-7)throw Error('Divergent response prefix');
      if(gap>=threshold){
        first[i]={tick:t,delayTicks:t-pressedAt,joint:j,distanceM:gap};
        break;
      }
    }
  }
}

function onset(ep,poses,receipt){
  const {pressedAt,slot}=receipt,first=[null,null];
  const actors=ep.options.ids.map(fittedActor);
  const omit=(t,commands)=>{if(t===pressedAt)commands[slot]={};};
  const end=Math.min(ep.frames.length-1,pressedAt+45);
  try{
    for(const row of replay(ep,end,omit)){
      const t=row.match.tick,players=bakeFrame(row,actors);
      observeResponse(first,players,poses[t],t,pressedAt);
      if(first.every(Boolean))break;
    }
    return {first,checkedThrough:first.every(Boolean)?Math.max(...first.map(p=>p.tick)):end};
  }finally{actors.forEach(a=>a.release());}
}

export async function responses(ep){
  const audit=createGameplayEvidence();
  await preload(ep.options.ids);
  const actors=ep.options.ids.map(fittedActor);
  let poses;
  try{
    poses=ep.frames.slice(0,ep.beat+46).map(row=>bakeFrame(row,actors));
  }finally{actors.forEach(a=>a.release());}
  for(const row of ep.frames)audit.authority(row.match);
  const {receipts,receiptTotals}=audit.report();
  const actions=receipts.filter(r=>r.tick===r.pressedAt).map(r=>{
    const path=receipts.filter(s=>s.slot===r.slot&&s.pressId===r.pressId);
    const terminal=path.at(-1),accepted=terminal.status==='started';
    // The canceled queue has no start. Resolve it separately from the
    // defensive command that interrupted it.
    return {slot:r.slot,pressId:r.pressId,act:r.act,pressed:r.tick,status:path.map(s=>s.status),
      resolved:terminal.tick,reason:terminal.reason??null,accepted,
      startDelayTicks:accepted?terminal.tick-r.tick:null,
      ...onset(ep,poses,r)};
  });
  return {seat:ep.seat,reversal:ep.reversal,approach:ep.approach,beat:ep.beat,
    ready:ep.ready,recoveryTicks:ep.ready.map(t=>t-ep.beat),receiptTotals,actions};
}

export async function feelBaseline(){
  const exchanges=[],defense=[];
  for(const approach of [true,false])for(const seat of [0,1])for(const reversal of [false,true]){
    const ep=simulate({seat,approach,reversal});
    exchanges.push(await responses(ep));
    if(!reversal)defense.push(defenseSweep(ep));
  }
  return {schema:'frwf2.dockyard.response.v1',hz:60,thresholdM:threshold,markers,
    definition:'First fitted joint displacement from an identical replay omitting one command, through +45 ticks. No hardware latency.',
    defenseDefinition:'One Guard + Grapple at each integer age after tie-up. Other inputs unchanged.',
    exchanges,defense,training_eligible:false,canPublish:false};
}
