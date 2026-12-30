// Instrumented development trajectories. No match writes or replacement
// commands. Full qualifying comparisons and replay use the original spar().
import {createHash} from 'node:crypto';
import {createMatch,step} from '../../src/simulation.js';
import {openTacticalStudy} from '../../src/tactical-probe.js';
import {syntheticCard,delayedObservations} from '../refinement-sparring.mjs';
import {pairedEstimate} from '../refinement-training.mjs';
import {hash,mirrored,round} from './league.mjs';
import {loss,predict,options,spec} from './tactics-policy.mjs';

const seats=[0,1],arms=['ordinary','imitation','hierarchy'],explore=['cycle-a','cycle-b'];
const family=f=>f.mode==='grip'?2:f.mode==='attack'?
  (f.strikeKey==='P'?0:f.strikeKey==='K'?1:null):null;
const zero=()=>options.map(()=>0);

// First contact after a sampled start, before that wrestler's next sampled
// start. A grip alone does not earn a success. Unresolved actions score zero.
export function credit(pending,previous,event){
  if(!event.move||!['hit','block'].includes(event.outcome))return;
  const i=event.attacker??event.slot;
  if(!seats.includes(i))throw Error('Missing tactical contact source');
  const row=pending[i];
  if(row&&event.t>row.tick){
    if(event.t-row.tick<=spec.lookahead){
      row.success=Number(event.move!==previous[i]);
      row.contactAt=event.t;
    }
    pending[i]=null;
  }
  if(event.outcome==='hit')previous[i]=event.move;
}

export function episode(card,seat,arm,model,check=()=>{}){
  const cycle=explore.indexOf(arm);
  if(!seats.includes(seat)||cycle<0&&!arms.includes(arm)||
    cycle>=0&&(!Number.isInteger(card.offset)||card.offset<0||card.offset>=options.length))
    throw Error('Unexpected development condition');
  const config=syntheticCard(mirrored(card,seat)),m=createMatch(structuredClone(config));
  const vision=delayedObservations(m),events=createHash('sha256'),limit=m.limit;
  if(!Number.isInteger(limit)||limit<1||limit>36000||m.result!==null||
    Object.keys(config).some(k=>JSON.stringify(config[k])!==JSON.stringify(m.options[k])))
    throw Error('Unexpected tactical authority');
  const pending=[null,null],previous=[null,null],reads=[zero(),zero()],rows=[],trace=[];
  const probe=openTacticalStudy(m),turn=[0,0];
  try{
    while(!m.result&&m.tick<limit){
      check();
      const inputs=vision.next(),tick=m.tick+1,serial=m.serial;
      const chosen=seats.map(i=>{
        if(!inputs[i]||m.players[i].mode!=='ready')return 0;
        if(cycle>=0)return (card.offset+3*cycle+2*i+turn[i])%options.length;
        if(i!==seat||arm==='ordinary')return 0;
        return predict(model,inputs[i],arm==='hierarchy').option;
      });
      probe.prepare(options[chosen[0]],options[chosen[1]]);
      step(m);
      if(m.tick!==tick||m.limit!==limit||m.players.some((f,i)=>f.id!==config.ids[i]||f.slot!==i||
        ![f.x,f.z,f.vx,f.vz,f.hp,f.stamina].every(Number.isFinite)))throw Error('Invalid tactical step');
      const mask=probe.reads();
      for(const i of seats){
        if(!(mask&(1<<i))||!inputs[i])continue;
        const option=chosen[i],f=m.players[i],label=family(f);
        reads[i][option]++;
        turn[i]++;
        if(option)trace.push([tick,i,...options[option]]);
        if(label===null||f.actionStartedAt!==tick)continue;
        pending[i]={tick,seat:i,option,label,x:[...inputs[i]],success:0,contactAt:null};
        rows.push(pending[i]);
      }
      if(serial===m.serial)continue;
      let n=serial;
      for(const e of m.events)if(e.n>serial){
        if(e.n!==++n||e.t!==tick)throw Error('Incomplete action events');
        events.update(JSON.stringify(e)+'\n');
        credit(pending,previous,e);
      }
      if(n!==m.serial)throw Error('Missing tactical event');
    }
    if(!m.result||m.result.tick!==m.tick||m.phase!=='result'||!m.result.method||
       ![0,1,null].includes(m.result.winner))throw Error('Incomplete development trajectory');
    return {rows,receipt:{...config,arm,seat,reads,ticks:m.tick,delay:vision.delay,
      eventsSha256:events.digest('hex'),traceSha256:hash(trace),stateSha256:hash(m),startsSha256:hash(rows)}};
  }finally{probe.close();}
}

const frequencies=rows=>[0,1,2].map(k=>rows.filter(r=>r.label===k).length);
function coverage(rows){
  return {samples:rows.length,families:frequencies(rows),successes:rows.filter(r=>r.success).length,
    withContact:rows.filter(r=>r.contactAt!==null).length,
    acceptedByOption:options.map((_,i)=>frequencies(rows.filter(r=>r.option===i)))};
}

export function collect({teachers,exploration},run){
  const receipts=[];
  const groups=teachers.map((teacher,j)=>{
    const native=[],explored=[],key=teacher.ids.toSorted().join('/');
    const card=exploration[j];
    if(key!==card.ids.toSorted().join('/'))throw Error('Mismatched exploration fixture');
    for(const seat of seats)for(const arm of ['ordinary',...explore]){
      const {receipt,rows}=run(arm==='ordinary'?teacher:card,seat,arm);
      receipts.push(receipt);
      (arm==='ordinary'?native:explored).push(...rows);
    }
    return {key,native,explored};
  });
  const training={bouts:receipts.length,native:coverage(groups.flatMap(g=>g.native)),
    explored:coverage(groups.flatMap(g=>g.explored)),receiptsSha256:hash(receipts)};
  return {groups,training};
}

// A new panel on disjoint pairings, first consulted after the full policy
// is fixed. A changed length alone never counts as switching a family.
export function probePanel(fixtures,model,run){
  const observations=[],receipts=[],gains=[],scores=[],actions={},changes={};
  const commonViews={samples:0,imitation:zero(),hierarchy:zero(),different:0};
  for(const arm of arms){
    actions[arm]={reads:zero(),starts:[]};
    if(arm!=='hierarchy')changes[arm]={sequence:0,family:0};
  }
  for(const pair of fixtures){
    const native=[];
    for(const seat of seats){
      const sequences={};
      for(const arm of arms){
        const {receipt,rows}=run(pair,seat,arm,model);
        receipts.push(receipt);
        if(arm==='ordinary')native.push(...rows);
        const own=rows.filter(row=>row.seat===seat);
        // Compare on the exact same accepted observations as well as on
        // the three separate realized trajectories.
        if(arm==='ordinary')for(const {x} of own){
          const copy=predict(model,x,false).option,full=predict(model,x).option;
          commonViews.samples++;
          commonViews.imitation[copy]++;
          commonViews.hierarchy[full]++;
          commonViews.different+=Number(copy!==full);
        }
        actions[arm].starts.push(...own);
        for(const [i,n] of receipt.reads[seat].entries())actions[arm].reads[i]+=n;
        sequences[arm]=own.map(r=>r.label);
      }
      for(const arm of Object.keys(changes)){
        const trial=sequences.hierarchy,control=sequences[arm];
        changes[arm].sequence+=Number(hash(trial)!==hash(control));
        changes[arm].family+=Number(trial.some((k,i)=>i<control.length&&control[i]!==k));
      }
    }
    if(native.length){
      const score=loss(native,model);
      observations.push(...native);
      gains.push(score.priorJoint-score.joint);
      scores.push(score);
    }
  }
  const totals=Object.fromEntries(arms.map(k=>[k,{reads:actions[k].reads,...coverage(actions[k].starts)}]));
  const jointGain=gains.length>=2?pairedEstimate(gains,fixtures[0].seed):null;
  const measured=loss(observations,model);
  const used=totals.hierarchy.acceptedByOption.slice(1).filter(a=>a.some(Boolean)).length;
  const checks={allPairs:jointGain?.pairs===15,betterPrediction:jointGain?.interval95[0]>0&&
      measured.joint<measured.priorJoint,outcomeCalibration:measured.brier<=measured.priorBrier,
    distinctOptions:used>=2,changedFromNeutral:changes.ordinary.family>0&&commonViews.hierarchy.slice(1).some(Boolean),
    changedFromImitation:changes.imitation.family>0&&commonViews.different>0};
  return {bouts:receipts.length,totals,changes,commonViews,measured,jointGain,checks,
    meanJointGain:jointGain?round(jointGain.mean):null,receiptsSha256:hash(receipts),scoresSha256:hash(scores)};
}
