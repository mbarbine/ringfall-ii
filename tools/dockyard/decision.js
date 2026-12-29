// The cue, the input receipt and the observed outcome are separate evidence.
// Never steer a match with a prediction or write a win into its state.
import {createMatch,step} from '../../src/simulation.js';
import {gripDefense} from '../../src/grip-defense.js';
import {openExchange,simulate,counterInput} from './episode.js';

export const lastAge=28;

// State and commands are copied before each replay. Keep the same other
// inputs, even after they cease to be effective on the alternate trajectory.
export function* replay(ep,end,change){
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
  for(let age=0;age<=lastAge;age++){
    const events=[],press=start+age;
    const defend=(t,commands)=>{if(t===press)commands[actor]=counterInput();};
    for(const row of replay(ep,beat,defend))events.push(...row.events);
    const hits=events.filter(e=>['throw','reversal'].includes(e.type));
    if(hits.length>1)throw Error('Double outcome');
    const prior=ep.frames[press-1].match;
    const advised=!!gripDefense(prior,prior.players[actor]).reverse;
    trials.push({age,press,advised,outcome:hits[0]?.type??'unresolved',tick:hits[0]?.t??null,
      lift:events.some(e=>e.type==='lift'),credited:hits[0]?.slot??null});
  }
  const openings=trials.filter(x=>x.outcome==='reversal').map(x=>x.age);
  return {seat,approach:ep.approach,start,openings,trials};
}


// Balance initiating seat and distance without consuming the match's random
// stream. A new block covers each pairing once, with a shifted idle lead-in.
export function scenario(round,seed=17){
  if(!Number.isSafeInteger(round)||round<0||round>1e6||!Number.isInteger(seed)||seed<0||seed>0xffffffff)
    throw Error('Invalid practice card');
  const block=Math.floor(round/4);
  const cell=(round+(seed%4)+2*block)%4;
  const wait=26+((seed%43)+17*round+7*block)%43;
  return {seat:cell%2,approach:cell<2,wait};
}

export function counterCue(exchange,seat){
  const match=exchange.row.match,tick=match.tick+1;
  const age=exchange.grip===null?null:tick-exchange.grip;
  const accepting=exchange.pressed===null&&age!==null&&age<=lastAge;
  return {tick,age,accepting,open:accepting&&!!gripDefense(match,match.players[1-seat]).reverse};
}

// The sweep also evaluates age zero. A simultaneous grab can preempt the
// planned attack. The playable branch starts after the observed tie-up.
export function runTrial(card,age=null){
  if(age===null)return simulate(card);
  if(!Number.isInteger(age)||age<1||age>lastAge)throw Error('Invalid intervention');
  const press=simulate(card).marks.find(m=>m.label==='Tie-up').tick+age;
  const game=openExchange(card);
  while(!game.done)game.advance(game.row.match.tick+1===press);
  return game.finish();
}

function pressAt(ep){
  const slot=1-ep.seat;
  const rows=ep.frames.filter(r=>r.commands?.[slot]?.act);
  if(rows.length>1||rows.some(r=>JSON.stringify(r.commands[slot])!==JSON.stringify(counterInput())))
    throw Error('Unexpected defense');
  return rows[0]?.match.tick??null;
}

const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export function compareExchange(a,b,{allowSameOutcome=false}={}){
  if(!same(a.options,b.options)||a.seat!==b.seat||a.approach!==b.approach)throw Error('Different opening');
  const slot=a.seat,press=pressAt(a),alternative=pressAt(b);
  if(press===alternative||(!allowSameOutcome&&a.reversal===b.reversal))
    throw Error('No contrasting outcome');
  const fork=Math.min(press??Infinity,alternative??Infinity),limit=Math.max(a.frames.length,b.frames.length);
  for(let t=0;t<limit;t++){
    const left=a.frames[t],right=b.frames[t];
    if([left,right].some(row=>row&&row.match.tick!==t))throw Error('Non-contiguous exchange');
    if(!same(left?.commands?.[slot]??{},right?.commands?.[slot]??{}))throw Error('Attack input changed');
    if(t!==press&&t!==alternative&&!same(left?.commands?.[1-slot]??{},right?.commands?.[1-slot]??{}))
      throw Error('Secondary input difference');
    if(t<fork&&(!left||!right||!same(left.match,right.match)||!same(left.events,right.events)))
      throw Error('Changed prefix before the decision');
  }
  return {press,alternative,commonThrough:fork-1,firstChangedInput:fork,
    change:press===null?'insert':alternative===null?'omit':'retime'};
}

export function describeTrial(ep,baseline,sweep){
  const press=pressAt(ep),actor=1-ep.seat,age=press===null?null:press-sweep.start;
  const trial=age===null?null:sweep.trials[age];
  const outcome=ep.frames[ep.beat].events.find(e=>e.type===(ep.reversal?'reversal':'throw'));
  if(!outcome||baseline.reversal||ep.seat!==baseline.seat||sweep.seat!==ep.seat||
     sweep.approach!==ep.approach||!sweep.openings.length||
     sweep.start!==ep.marks.find(m=>m.label==='Tie-up').tick||
     (press===null?ep.reversal||ep.beat!==baseline.beat:
       !trial||trial.press!==press||trial.outcome!==outcome.type||trial.tick!==outcome.t))
    throw Error('Decision does not match the independent command sweep');
  const receipt=press===null?null:ep.frames[press].match.players[actor].inputReceipts
    ?.findLast(r=>r.pressId===1&&r.pressedAt===press&&r.act==='grapple')??null;
  const closest=age===null?sweep.openings[Math.floor(sweep.openings.length/2)]:
    sweep.openings.reduce((a,b)=>Math.abs(age-b)<Math.abs(age-a)?b:a);
  return {age,press,actor,closest,deltaTicks:age===null?null:age-closest,
    receipt:receipt&&{status:receipt.status,reason:receipt.reason,tick:receipt.tick},
    outcome:outcome.type,beat:ep.beat,returnToControl:ep.ready[actor],
    creditedTo:outcome.slot,advised:trial?.advised??null};
}

// With no requested age, choose the nearest different outcome. A reviewer
// can also try another tick that leaves the result unchanged. An identical
// command is never accepted as an alternative.
export function contrast(card,ep,requested=undefined){
  const baseline=simulate(card),sweep=defenseSweep(baseline);
  const result=describeTrial(ep,baseline,sweep);
  const age=requested===undefined?(ep.reversal?null:result.closest):requested;
  const other=age===null?baseline:runTrial(card,age);
  const fork=compareExchange(ep,other,{allowSameOutcome:requested!==undefined});
  const alternative=describeTrial(other,baseline,sweep);
  return {result,alternative,sweep,fork,other};
}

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

// Compare two observed fitted trajectories. The first divergent command
// can precede the alternate press or produce no visible motion at all.
export function fittedDifference(a,b,fork){
  const start=fork.firstChangedInput,first=[null,null];
  const end=Math.min(start+45,a.frames.length-1,b.frames.length-1);
  if(!Number.isInteger(start)||start<1||start>end||fork.commonThrough!==start-1)
    throw Error('Invalid common interval');
  for(let t=0;t<=end;t++){
    const left=a.frames[t].players,right=b.frames[t].players;
    if(t<start&&left.some((p,i)=>!same(p.bones,right[i].bones)||!same(p.orientations,right[i].orientations)))
      throw Error('Different fitted opening');
    if(t>=start)observeResponse(first,left,right,t,start);
  }
  return {start,end,first};
}

// Fixed tick sampling. Display speed controls wall time only. A stalled tab
// cannot consume a counter window without presenting a frame. Pause and make
// the interruption explicit. No device or network latency is inferred.
export function beginTrial(card,speed=1){
  if(![.5,1].includes(speed))throw Error('Invalid practice speed');
  const exchange=openExchange(card);
  let stamp=null,partial=0,pending=false,attempt=null,interrupted=false;
  let peakDecisionMs=0,peakPlaybackMs=0,slowFrames=0;
  const cue=()=>counterCue(exchange,card.seat);
  function pause(){
    // A pause inside the lead-in or window grants extra thinking time.
    // Complete the rehearsal, but exclude it from the session score.
    if(stamp!==null&&!exchange.done&&attempt===null&&(cue().age??0)<=lastAge)interrupted=true;
    stamp=null;
  }
  function resume(at){
    if(!Number.isFinite(at)||exchange.done||stamp!==null)throw Error('Invalid resume');
    stamp=at;
  }
  function advance(at,record){
    if(!Number.isFinite(at)||typeof record!=='function')throw Error('Invalid simulation clock');
    if(stamp===null||exchange.done||at<=stamp)return;
    const elapsed=at-stamp;
    const deciding=attempt===null&&(cue().age??0)<=lastAge;
    if(deciding)peakDecisionMs=Math.max(peakDecisionMs,elapsed);
    else peakPlaybackMs=Math.max(peakPlaybackMs,elapsed);
    if(elapsed>150){
      slowFrames++;
      if(deciding){pause();return;}
    }
    // Once the response is fixed there is nothing left to score. Keep every
    // simulation tick, bounding expensive catch-up to prevent a render spiral.
    partial+=(deciding?elapsed:Math.min(50,elapsed))*.06*speed;
    stamp=at;
    while(partial>=1-1e-9&&!exchange.done){
      partial=Math.max(0,partial-1);
      const row=exchange.advance(pending);
      pending=false;
      record(row);
    }
    if(exchange.done)pause();
  }
  function press(at,record){
    if(stamp===null||attempt!==null)return false;
    const presented=cue().accepting;
    advance(at,record);
    if(!presented||stamp===null)return false;
    const next=cue();
    // No speculative command injection before the observed tie-up.
    if(!next.accepting)return false;
    attempt=next.tick;
    pending=true;
    return true;
  }
  return {advance,press,pause,resume,get cue(){return cue();},get row(){return exchange.row;},
    get running(){return stamp!==null;},get done(){return exchange.done;},
    get attempted(){return attempt;},get interrupted(){return interrupted;},
    get timing(){return {peakDecisionMs,peakPlaybackMs,slowFrames};},
    finish:()=>exchange.finish()};
}
