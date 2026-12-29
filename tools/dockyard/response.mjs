// Matched legal command ablations. A fitted divergence is a simulation-clock
// response proxy. It cannot measure device, human or display latency.
import {createMatch,step} from '../../src/simulation.js';
import {createGameplayEvidence} from '../../src/gameplay-evidence.js';
import {fittedActor,preload} from '../grip-continuity.mjs';
import {bakeFrame} from './fit.js';
import {simulate} from './episode.js';

const markers=['leftHand','rightHand','leftFoot','rightFoot','chest','head','pelvis'];
const threshold=.01;

// State and commands are copied before each replay. Keep the same other
// inputs, even after they cease to be effective on the alternate trajectory.
function* replay(ep,end,change){
  const match=createMatch(structuredClone(ep.options));
  yield {match,events:[]};
  for(let t=1;t<=end;t++){
    const commands=structuredClone(ep.frames[t].commands),n=match.serial;
    change(t,commands);
    step(match,commands);
    if(t!==match.tick)throw Error('Counterfactual exchange stalled');
    yield {match,events:match.events.filter(e=>e.n>n)};
  }
}

export function defenseSweep(ep){
  if(ep.reversal)throw Error('Sweep the unopposed Slam');
  const {seat,beat}=ep,actor=1-seat;
  const start=ep.marks.find(m=>m.label==='Tie-up').tick;
  const trials=[];
  for(let age=0;age<=28;age++){
    const events=[],press=start+age;
    const defend=(t,commands)=>{if(t===press)commands[actor]={act:'grapple',guard:true,pressId:1};};
    for(const row of replay(ep,beat,defend))events.push(...row.events);
    const hits=events.filter(e=>['throw','reversal'].includes(e.type));
    if(hits.length>1)throw Error('Double outcome');
    trials.push({age,press,outcome:hits[0]?.type??'unresolved',tick:hits[0]?.t??null,
      lift:events.some(e=>e.type==='lift'),credited:hits[0]?.slot??null});
  }
  const openings=trials.filter(x=>x.outcome==='reversal').map(x=>x.age);
  return {seat,approach:ep.approach,start,openings,trials};
}

function onset(ep,poses,receipt){
  const {pressedAt,slot}=receipt,first=[null,null];
  const actors=ep.options.ids.map(fittedActor);
  const omit=(t,commands)=>{if(t===pressedAt)commands[slot]={};};
  const end=Math.min(ep.frames.length-1,pressedAt+45);
  try{
    for(const row of replay(ep,end,omit)){
      const t=row.match.tick,players=bakeFrame(row,actors);
      for(const [i,p] of players.entries()){
        if(first[i])continue;
        for(const j of markers){
          const expected=poses[t][i].bones[j];
          const gap=Math.hypot(...p.bones[j].map((x,k)=>x-expected[k]));
          if(!Number.isFinite(gap)||t<pressedAt&&gap>1e-7)throw Error('Divergent response prefix');
          if(gap>=threshold){
            first[i]={tick:t,delayTicks:t-pressedAt,joint:j,distanceM:gap};
            break;
          }
        }
      }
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
