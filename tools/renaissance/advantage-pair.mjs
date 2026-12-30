// One matched synthetic intervention. Two fresh rules-39 authorities advance
// serially. Neither branch ever supplies commands, restores a partial state,
// writes a match field, or asks the CPU to sample a second time.
import {createMatch,step,HZ} from '../../src/simulation.js';
import {openTacticalStudy} from '../../src/tactical-probe.js';
import {FEATURES,compilePolicy} from '../refinement-policy.js';
import {delayedObservations,syntheticCard} from '../refinement-sparring.mjs';
import {digest} from '../refinement-training.mjs';
import {hash,leagueOpponent,mirrored,policies,round} from './league.mjs';

const seats=[0,1],distance=FEATURES.indexOf('distance');
export const trialSpec=Object.freeze({
  axes:Object.freeze(['kick','grip']),limits:Object.freeze([32,24]),
  offsets:Object.freeze([0,180,360,540,720]),distanceQ:64,
  wait:40*HZ,horizon:4*HZ,reward:'local-exchange-v1'
});

function createArm(options){
  const m=createMatch(structuredClone(options));
  if(!Number.isInteger(m.limit)||m.limit<=0||m.limit>36000||m.result!==null||
    m.players.some((f,i)=>f.slot!==i||f.id!==options.ids[i])||
    Object.keys(options).some(k=>JSON.stringify(m.options[k])!==JSON.stringify(options[k])))
    throw Error('Unexpected paired authority');
  const vision=delayedObservations(m);
  return {m,vision,limit:m.limit,probe:openTacticalStudy(m),trace:[],events:[]};
}

function advance(arm,signals){
  const {m,probe,limit}=arm,t=m.tick+1,serial=m.serial;
  probe.prepare(...signals);
  step(m);
  if(m.tick!==t||m.tick>limit||m.limit!==limit||m.players.some(f=>
    ![f.x,f.z,f.hp,f.vx,f.vz,f.stamina].every(Number.isFinite))||
    (m.result&&m.result.tick!==t)||(!m.result&&t===limit))
    throw Error('Invalid paired simulator step');
  const mask=probe.reads();
  for(const i of seats)if(signals[i]&&(mask&(1<<i)))arm.trace.push([t,i,...signals[i]]);
  if(serial!==m.serial){
    let n=serial;
    for(const e of m.events)if(e.n>serial){
      if(e.n!==++n||e.t!==t)throw Error('Bad paired event order');
      arm.events.push({n:e.n,t,type:e.type,outcome:e.outcome,move:e.move,seat:e.attacker??e.slot});
    }
    if(n!==m.serial)throw Error('Lost paired event');
  }
  return mask;
}

function start(m,seat){
  const f=m.players[seat];
  if(f.actionStartedAt!==m.tick)return null;
  if(f.mode==='grip')return 'grip';
  if(f.action==='grapple_miss')return 'grip-miss';
  if(f.mode==='attack')return f.strikeKey==='K'?'kick':f.strikeKey==='P'?'punch':null;
  return null;
}

// A short-window training target. Credit both wrestlers, carry the last
// landed move across the boundary, and keep sparse windows well-defined.
// Whole-match validation still uses the original unmodified spar() utility.
export function localExchange(events,from,until){
  const duration=until-from+1;
  if(!Number.isInteger(from)||!Number.isInteger(until)||from<1||duration<1||duration>trialSpec.horizon)
    throw Error('Invalid local exchange window');
  let last=from-1,quiet=0,attempts=0,blocks=0,repeats=0;
  const hits=[0,0],previous=[null,null],moves=new Set();
  for(const {t,seat,move,type,outcome} of events){
    if(t>until)continue;
    if(t>=from&&(type==='grip'||outcome==='hit'||outcome==='block')){
      quiet=Math.max(quiet,t-last);
      last=t;
    }
    if(typeof move!=='string'||!['miss','hit','block'].includes(outcome))continue;
    if(!seats.includes(seat))throw Error('Missing exchange actor');
    if(t>=from){
      attempts++;
      if(outcome==='block')blocks++;
      if(outcome==='hit'){
        hits[seat]++;
        repeats+=Number(previous[seat]===move);
        moves.add(move);
      }
    }
    if(outcome==='hit')previous[seat]=move;
  }
  quiet=Math.max(quiet,until-last);
  const landed=hits[0]+hits[1],distinct=moves.size;
  const score=.25*(landed-repeats)/(landed+1)+.25*Math.min(1,distinct/4)
    +.2*(1-quiet/duration)+.2*2*Math.min(...hits)/(landed+1)+.1*(landed+blocks)/(attempts+1);
  return {hits,repeats,distinct,attempts,blocks,quiet,score:round(score)};
}

// Before the first difference the whole serialized match must agree at
// every exposure. Identical outcomes are counted as inert reads. The first
// change ends exploration immediately, even if a start was denied. Both
// arms then return to the same frozen mappings on their own delayed views.
function intervene(arms,actors,pair,seat,check){
  const [left,right]=arms,axis=trialSpec.axes.indexOf(pair.axis);
  const {seed,rival,offset}=pair;
  const stop=offset+trialSpec.wait;
  let fork=null,reads=0;
  while(!arms.some(a=>a.m.result)&&left.m.tick<(fork?fork.tick+trialSpec.horizon-1:stop)){
    check();
    const inputs=arms.map(a=>a.vision.next());
    const signals=arms.map((a,j)=>actors.map((policy,i)=>
      policy&&inputs[j][i]&&a.m.players[i].mode==='ready'?policy.infer(inputs[j][i]):null));
    const test=!fork&&left.m.tick>=offset&&signals[0][seat]&&
      inputs[0][seat][distance]<=trialSpec.distanceQ;
    let before;
    if(test){
      before=JSON.stringify(left.m);
      if(before!==JSON.stringify(right.m)||JSON.stringify(inputs[0])!==JSON.stringify(inputs[1])||
        JSON.stringify(signals[0])!==JSON.stringify(signals[1]))
        throw Error('Divergence before paired read');
      signals[0][seat][axis]=-trialSpec.limits[axis];
      signals[1][seat][axis]=trialSpec.limits[axis];
    }
    const masks=arms.map((arm,j)=>advance(arm,signals[j]));
    if(!test)continue;
    if((masks[0]^masks[1])&(1<<seat))throw Error('Unpaired tactical read');
    if(!(masks[0]&(1<<seat)))continue;
    reads++;
    if(JSON.stringify(left.m)===JSON.stringify(right.m))continue;
    const starts=arms.map(a=>start(a.m,seat));
    fork={tick:left.m.tick,prefixSha256:digest(before),x:[...inputs[0][seat]],
      starts,signals:signals.map(s=>s[seat]),direct:axis===0?
        starts[0]==='punch'&&starts[1]==='kick':
        ['punch','kick'].includes(starts[0])&&['grip','grip-miss'].includes(starts[1])};
  }
  const ticks=left.m.tick;
  const receipts=arms.map(({m,trace,events,vision})=>({
    delayTicks:vision.delay,traceSha256:hash(trace),eventsSha256:hash(events),stateSha256:hash(m),
    terminal:!!m.result,window:fork?localExchange(events,fork.tick,ticks):null
  }));
  if(ticks!==right.m.tick||(!fork&&receipts[0].stateSha256!==receipts[1].stateSha256))
    throw Error('Unexplained paired drift');
  return {seed,seat,rival,axis:pair.axis,offset,ticks,reads,fork,receipts,
    effect:fork?round(receipts[1].window.score-receipts[0].window.score):0};
}

export function pairedTrial(pair,seat,snapshots,check=()=>{}){
  if(!seats.includes(seat)||!trialSpec.axes.includes(pair.axis)||!trialSpec.offsets.includes(pair.offset)||
    pair.rival==='responsive')throw Error('Invalid training intervention');
  const options=syntheticCard(mirrored(pair,seat)),arms=[];
  const hero=compilePolicy(snapshots.champion);
  let rival;
  try{
    rival=leagueOpponent(pair.rival,snapshots);
    check();
    arms.push(createArm(options));
    arms.push(createArm(options));
    return intervene(arms,policies(hero,rival,seat),pair,seat,check);
  }finally{
    for(const arm of arms)arm.probe.close();
    hero.close();
    rival?.close?.();
  }
}
