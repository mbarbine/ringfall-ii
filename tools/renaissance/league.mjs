// A synthetic-only league. The roster partition is shared with the existing
// studies. Every seed range is new, including both independent evaluations.
import {archetypeOf} from '../../src/cpu-personalities.js';
import {learningPlan,digest,pairedEstimate,fitImitation,fidelity} from '../refinement-training.mjs';
import {pairedImitation,developmentDecision,developmentEvaluationChecks} from '../refinement-development.mjs';
import {fairnessResult} from '../fight-lab-cadence.mjs';
import {compilePolicy,FEATURES,validObservation} from '../refinement-policy.js';
import {spar} from '../refinement-sparring.mjs';

export const hash=value=>digest(JSON.stringify(value));
export const methods=Object.freeze({pairedEstimate,fitImitation,fidelity});
export const round=v=>Math.round(v*1e6)/1e6;
export const mean=values=>values.reduce((s,v)=>s+v,0)/values.length;
const native='brain-v1';
const rivals=[
  [native,native,native,'clinch','kicks'],
  [native,'clinch','kicks','clone','champion'],
  [native,'clinch','kicks','historical','champion']
];
const stress=['clinch','kicks','responsive'];
const tiers=['rookie','normal','hard'];
const rosterCase=(ids,i,rotation)=>{
  const a=(rotation+i)%ids.length;
  const gap=1+(rotation+Math.floor(i/ids.length))%(ids.length-1);
  return [ids[a],ids[(a+gap)%ids.length]];
};

export function leaguePlan({revision,slot}){
  const source=learningPlan({revision,slot,profile:'development'});
  const {seed,developmentIds,holdoutIds,rules,table}=source;
  const rotation=slot/21600000;
  const teachers=source.teachers.map((card,i)=>({...card,seed:seed+200+i}));
  // Rehearse teaching matchups on new seeds. No development validation
  // pairing or independent fighter is available to the population search.
  const curriculum=rivals.map((population,g)=>Array.from({length:10},(_,i)=>{
    const card=teachers[15*g+i];
    return {...card,seed:seed+500+10*g+i,difficulty:tiers[g],
      rival:population[(i+Math.floor(i/5)+g)%population.length]};
  }));
  const validation=source.league.map((card,i)=>({...card,seed:seed+1200+i,rival:native}));
  const independent=(n,offset)=>Array.from({length:n},(_,i)=>({
    ids:rosterCase(holdoutIds,i,rotation+offset),seed:seed+offset+i,
    venue:teachers[i%15].venue,difficulty:tiers[i%3],
    rival:offset===2600?native:stress[Math.floor(i/10)]
  }));
  const primary=independent(90,2600),population=independent(30,2800);
  const development={teachers,curriculum,validation},holdout={primary,population};
  const training=[...teachers,...curriculum.flat(),...validation],evaluation=[...primary,...population];
  const key=f=>f.ids.toSorted().join('/');
  if(new Set([...training,...evaluation].map(c=>c.seed)).size!==training.length+evaluation.length||
    new Set([...teachers,...validation].map(key)).size!==105||
    training.some(c=>c.ids.some(id=>!developmentIds.includes(id)))||
    evaluation.some(c=>c.ids.some(id=>!holdoutIds.includes(id))))
    throw Error('League split integrity failure');
  const plan={schema:1,kind:'synthetic-league-plan',revision,slot,seed,rules,table,
    development,holdout,developmentIds,holdoutIds,bounds:{development:510,holdout:480,replay:16}};
  return {...plan,sha256:hash(plan)};
}

// Four opponent conditions leave the CPU in place. The two fixed
// rivals tilt different choices. The responsive rival is evaluation-only.
export function leagueOpponent(name,snapshots={}){
  if(name===native)return null;
  if(['clone','historical','champion'].includes(name))return compilePolicy(snapshots[name]);
  if(!['clinch','kicks','responsive'].includes(name))throw Error('Unknown league opponent');
  const last=FEATURES.indexOf('last-strike'),failed=FEATURES.indexOf('failed-strikes');
  return {infer(x){
    if(!validObservation(x))throw Error('Invalid tactical observation');
    if(name==='clinch')return [-16,20];
    if(name==='kicks')return [28,-16];
    return [x[last]>0?-16:16,x[failed]>30?16:-8];
  }};
}

export const mirrored=(pair,seat)=>({...pair,ids:seat?pair.ids.toReversed():[...pair.ids]});
export const policies=(agent,rival,seat)=>seat?[rival,agent]:[agent,rival];

// Do not inflate interventions by counting the rival's signals. A signal
// need not start a move and a start need not change a terminal result.
function summarize(rows,key){
  const matches=rows.map(r=>r[key]),sum=k=>matches.reduce((s,r)=>s+r[k],0);
  const wins=matches.filter((r,i)=>r.winner===r.ids[rows[i].seat]).length;
  const draws=matches.filter(r=>r.winner===null).length;
  return {bouts:rows.length,ticks:sum('ticks'),utility:round(sum('utility')/rows.length),
    wins,draws,losses:rows.length-wins-draws,distinct:round(sum('distinct')/rows.length),
    repeats:sum('repeat'),opportunities:sum('opportunities'),
    repeatRate:round(sum('repeat')/Math.max(1,sum('opportunities'))),
    worstQuietTicks:Math.max(...matches.map(m=>m.quiet)),
    signalCount:key==='candidate'?rows.reduce((s,r)=>s+r.heroSignals,0):0,
    issueCount:matches.reduce((s,m)=>s+m.issues.length,0)};
}

export function pairedUtility(rows,seed){
  const gains=[],seeds=new Set();
  for(let i=0;i<rows.length;i+=2){
    const a=rows[i],b=rows[i+1];
    if(!b||a.seat!==0||b.seat!==1||a.rival!==b.rival||a.baseline.seed!==b.baseline.seed||
       seeds.has(a.baseline.seed)||a.candidate.seed!==a.baseline.seed||b.candidate.seed!==b.baseline.seed||
       a.baseline.ids[0]!==b.baseline.ids[1]||a.baseline.ids[1]!==b.baseline.ids[0])
      throw Error('Expected complete reciprocal league encounters');
    seeds.add(a.baseline.seed);
    gains.push(((a.candidate.utility-a.baseline.utility)+(b.candidate.utility-b.baseline.utility))/2);
  }
  return pairedEstimate(gains,seed);
}

function strata(rows,field,seed){
  return Object.fromEntries([...new Set(rows.map(field))].sort().map(name=>{
    const group=rows.filter(r=>field(r)===name);
    return [name,{pairs:group.length/2,delta:group.length>=4?pairedUtility(group,seed):null,
      changed:group.filter(r=>r.changed).length,newFlags:group.filter(r=>r.newFlags.length).length}];
  }));
}

// All comparisons reuse the exact opponent and policy, once in each seat.
// Teacher labels are collected from untouched baseline bouts only.
export function compareLeague(fixtures,weights,prior,run,{diagnostics=false,stressTest=false}={}){
  const agent=compilePolicy(weights),rows=[],groups=[],replays=[];
  const recorded=new Set(),seed=fixtures[0].seed;
  let firstChanged=false,firstFlag=false;
  try{
    for(const pair of fixtures){
      const rival=leagueOpponent(pair.rival),examples=[];
      if(stressTest?!stress.includes(pair.rival):pair.rival!==native)
        throw Error('Unexpected league comparison population');
      for(const seat of [0,1]){
        const card=mirrored(pair,seat);
        const before=run(card,{policies:policies(null,rival,seat),examples:stressTest?null:examples});
        const after=run(card,{policies:policies(agent,rival,seat)});
        const baseline=before.receipt,candidate=after.receipt;
        const changed=baseline.eventsSha256!==candidate.eventsSha256;
        const newFlags=candidate.issues.filter(flag=>!baseline.issues.includes(flag));
        if(diagnostics&&(!recorded.has(pair.rival)||changed&&!firstChanged||newFlags.length&&!firstFlag)){
          replays.push({index:rows.length,before:before.trace,after:after.trace});
          recorded.add(pair.rival);
        }
        firstChanged||=changed;
        firstFlag||=newFlags.length>0;
        rows.push({seat,rival:pair.rival,opponent:archetypeOf(pair.ids[1]).key,baseline,candidate,
          changed,newFlags,heroSignals:after.trace.filter(entry=>entry[1]===seat).length});
      }
      if(!stressTest)groups.push(examples);
    }
  }finally{agent.close();}
  const summary={baseline:summarize(rows,'baseline'),candidate:summarize(rows,'candidate'),
    utilityDelta:pairedUtility(rows,seed),newFlags:rows.filter(r=>r.newFlags.length).length,
    changedTrajectories:rows.filter(r=>r.changed).length,
    fairness:fairnessResult(rows.map(r=>r.baseline),rows.map(r=>r.candidate)),
    imitation:stressTest?null:pairedImitation(groups,weights,prior,seed,methods),
    byOpponent:strata(rows,r=>r.opponent,seed),byRival:strata(rows,r=>r.rival,seed),
    byDifficulty:strata(rows,r=>r.baseline.difficulty,seed),byVenue:strata(rows,r=>r.baseline.venue,seed),
    receiptsSha256:hash(rows)};
  if(!diagnostics)return {...summary,selection:developmentDecision(summary)};
  return {...summary,rows,replays};
}

function checks(result,pairs){
  const {candidate,baseline,utilityDelta}=result;
  return {observed:candidate.signalCount>0&&result.changedTrajectories>0,
    complete:utilityDelta.pairs===pairs&&baseline.bouts===2*pairs&&candidate.bouts===2*pairs,
    utility:utilityDelta.interval95[0]>0,repetition:candidate.repeatRate<=baseline.repeatRate,
    noNewFlags:result.newFlags===0,seatFairness:result.fairness.passed===true,
    pacing:candidate.worstQuietTicks<=baseline.worstQuietTicks};
}

export function leagueVerdict(selection,primary,population){
  const independent={...checks(primary,90),...developmentEvaluationChecks(selection,primary.imitation)};
  const stressChecks={...checks(population,30),styles:stress.every(name=>{
    const row=population.byRival[name];
    return row?.pairs===10&&row.changed>0&&row.newFlags===0&&row.delta?.mean>=0;
  })};
  return {independent,stress:stressChecks,
    allStudyChecksPassed:[...Object.values(independent),...Object.values(stressChecks)].every(Boolean),
    promotionAuthorized:false,authority:native,reviewRequired:true};
}

// No model or live observations are consulted. Replay both sides of each
// chosen intervention because stress controls can also carry rival signals.
export function replayLeague(plan,evaluation,run){
  if(evaluation.kind!=='synthetic-league-evaluation'||evaluation.revision!==plan.revision||
     evaluation.planSha256!==plan.sha256||evaluation.promotionAuthorized!==false)
    throw Error('Unexpected league evaluation');
  const result={};
  for(const split of ['primary','population']){
    const {rows,replays,receiptsSha256}=evaluation[split],fixtures=plan.holdout[split];
    const indices=new Set();
    if(rows.length!==2*fixtures.length||hash(rows)!==receiptsSha256||
       !replays.length||replays.length>(split==='primary'?3:5))throw Error('Invalid league receipts');
    for(const {index,before,after} of replays){
      if(!Number.isSafeInteger(index)||index<0||index>=rows.length||indices.has(index))
        throw Error('Invalid league replay index');
      const row=rows[index],seat=index%2,card=mirrored(fixtures[Math.floor(index/2)],seat);
      if(row.seat!==seat||card.rival!==row.rival||hash(before)!==row.baseline.traceSha256||
        hash(after)!==row.candidate.traceSha256||before.some(entry=>entry[1]===seat)||
        hash(run(card,{replay:before}).receipt)!==hash(row.baseline)||
        hash(run(card,{replay:after}).receipt)!==hash(row.candidate))
        throw Error('League diagnostic replay drift');
      indices.add(index);
    }
    result[split]=[...indices];
  }
  return result;
}

// One process and one serial simulator. Wall time may interrupt execution,
// never influence policy selection or change a score.
export function leagueRunner(maxBouts,deadline){
  if(!Number.isInteger(maxBouts)||maxBouts<1||maxBouts>510||!Number.isFinite(deadline))
    throw Error('Invalid league budget');
  let bouts=0;
  const check=()=>{if(performance.now()>=deadline)throw Error('League time budget exhausted');};
  const run=(card,options)=>{
    if(++bouts>maxBouts)throw Error('League bout budget exhausted');
    check();
    return spar(card,{...options,check});
  };
  return {run,count:()=>bouts};
}
