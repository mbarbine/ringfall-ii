// Synthetic only. A single frozen proposal faces the unmodified development
// decision, league evaluation and stress tests. No candidate is installed.
import {digest,fidelity,pairedEstimate} from '../refinement-training.mjs';
import {crossFitDevelopment} from '../refinement-development.mjs';
import {compilePolicy,syntheticModelBytes} from '../refinement-policy.js';
import {hash,methods,mirrored,leaguePlan,leagueRunner,compareLeague,leagueVerdict,replayLeague} from './league.mjs';
import {pairedTrial,trialSpec} from './advantage-pair.mjs';
import {fitResidual,fitSpec} from './advantage-fit.mjs';

export const experiment='paired-advantage-v1';
export const timeout=25*60*1000;
const native='brain-v1';
const difficulties=['rookie','normal','hard'];
const snapshotRoles=['clone','historical','historical'];

export function advantagePlan({revision,slot}){
  const source=leaguePlan({revision,slot});
  const {seed,rules,table,developmentIds,holdoutIds,bounds}=source;
  const cases=(fixtures,offset)=>fixtures.map((card,i)=>({...card,seed:seed+offset+i}));
  const teachers=cases(source.development.teachers,300);
  const curriculum=difficulties.map((difficulty,g)=>{
    const rivals=[native,'clinch','kicks','champion',snapshotRoles[g]];
    return teachers.slice(15*g,15*(g+1)).map((card,i)=>{
      const block=Math.floor(i/5);
      return {...card,seed:seed+700+15*g+i,difficulty,
        rival:rivals[(i+2*block+g)%5],offset:trialSpec.offsets[(i+block+g)%5],
        axis:trialSpec.axes[(i+g)%2]};
    });
  });
  const validation=cases(source.development.validation,1400);
  const primary=cases(source.holdout.primary,2700),population=cases(source.holdout.population,2900);
  const training=[...teachers,...curriculum.flat(),...validation],evaluation=[...primary,...population];
  const key=c=>c.ids.toSorted().join('/');
  if(new Set([...training,...evaluation].map(c=>c.seed)).size!==training.length+evaluation.length||
    new Set([...teachers,...validation].map(key)).size!==105||
    curriculum.flat().some((c,i)=>key(c)!==key(teachers[i]))||
    training.some(c=>c.ids.some(id=>!developmentIds.includes(id)))||
    evaluation.some(c=>c.ids.some(id=>!holdoutIds.includes(id)))||
    2*teachers.length+4*curriculum.flat().length+4*validation.length!==bounds.development||
    4*evaluation.length!==bounds.holdout)
    throw Error('Advantage split integrity failure');
  const plan={schema:1,kind:'synthetic-advantage-plan',experiment,revision,slot,seed,rules,table,
    framework:'node '+process.versions.node,developmentIds,holdoutIds,
    development:{teachers,curriculum,validation},holdout:{primary,population},
    bounds:{...bounds,pairedArms:180,timeout},intervention:trialSpec,fit:fitSpec,
    decision:'one-frozen-proposal-both-axes-plus-league-v1',
    source:'synthetic-only',persistentWeights:false,promotionAuthorized:false};
  return {...plan,sha256:hash(plan)};
}

export function verifyPlan(plan,revision,expected){
  if(!plan||plan.revision!==revision||plan.sha256!==expected)throw Error('Advantage precommitment mismatch');
  const canonical=advantagePlan({revision,slot:plan.slot});
  if(hash(plan)!==hash(canonical))throw Error('Advantage precommitment mismatch');
  return canonical;
}

// Each row in the interval is the mean of both seat orders, including
// a zero for an unchanged trajectory. These are extreme-arm differences,
// never the score of the policy learned from them.
function observations(rows){
  const total=k=>rows.reduce((s,row)=>s+row[k],0);
  const gains=[];
  for(let i=0;i<rows.length;i+=2)gains.push((rows[i].effect+rows[i+1].effect)/2);
  return {pairs:gains.length,arms:rows.length*2,ticks:2*total('ticks'),
    exposedReads:total('reads'),diverged:rows.filter(row=>row.fork).length,
    direct:rows.filter(row=>row.fork?.direct).length,
    directWithEffect:rows.filter(row=>row.fork?.direct&&row.effect!==0).length,
    nonzero:rows.filter(row=>row.effect!==0).length,
    localHighMinusLow:pairedEstimate(gains,rows[0].seed),receiptsSha256:hash(rows)};
}

function develop({teachers,curriculum},seed,run,check){
  const receipts=[],groups=teachers.map(pair=>{
    const rows=[];
    for(const seat of [0,1])receipts.push(run(mirrored(pair,seat),{examples:rows}).receipt);
    return {...pair,rows};
  });
  const examples=groups.flatMap(g=>g.rows);
  const {weights:anchor,crossFit,clone}=crossFitDevelopment(groups,seed,methods);
  const prior=clone.prior,trials=[],rounds=[];
  let champion=anchor,historical=anchor;
  for(const [g,fixtures] of curriculum.entries()){
    const snapshots={champion,historical,clone:clone.weights},batch=[];
    for(const pair of fixtures)for(const seat of [0,1]){
      check();
      batch.push(pairedTrial(pair,seat,snapshots,check));
    }
    trials.push(...batch);
    // Re-estimate relative to the original anchor. Prior rounds influence
    // the next opponent population but cannot ratchet the trust region.
    const {weights,fit}=fitResidual(anchor,prior,examples,trials);
    rounds.push({generation:g,difficulty:fixtures[0].difficulty,
      snapshotSha256:Object.fromEntries(Object.entries(snapshots).map(([k,w])=>[k,hash(w)])),
      byAxis:Object.fromEntries(trialSpec.axes.map(axis=>[axis,observations(batch.filter(r=>r.axis===axis))])),
      byRival:Object.fromEntries([...new Set(batch.map(r=>r.rival))].map(rival=>
        [rival,observations(batch.filter(r=>r.rival===rival))])),
      fit,proposalSha256:hash(weights)});
    historical=champion;
    champion=weights;
  }
  const training={teacherBouts:receipts.length,examples:examples.length,teachersSha256:hash(receipts),
    examplesSha256:hash(examples),crossFit,anchorSha256:hash(anchor),cloneSha256:hash(clone.weights),
    anchor:fidelity(examples,anchor,prior),proposal:fidelity(examples,champion,prior),
    byAxis:Object.fromEntries(trialSpec.axes.map(axis=>[axis,observations(trials.filter(r=>r.axis===axis))])),
    trainingArms:2*trials.length,rounds,proposalSha256:hash(champion)};
  return {weights:champion,prior,training,anchor};
}

// Read-only comparison on observations the candidate actually used. These
// are candidate trajectories, not extra bouts or an anchor utility estimate.
export function compareAdvantage(fixtures,weights,anchor,prior,run){
  const original=compilePolicy(anchor);
  const influence={reads:0,changed:0,byAxis:Object.fromEntries(trialSpec.axes.map(k=>[k,
    {changed:0,absoluteShift:0,anchorAtLimit:0,proposalAtLimit:0}]))};
  function observe(card,options){
    const decisions=[],bout=run(card,{...options,decisions});
    if(decisions.length!==bout.trace.length)throw Error('Incomplete consumed observations');
    for(const [j,x] of decisions.entries()){
      const before=original.infer(x),after=bout.trace[j].slice(2);
      if(!before||!options.policies[bout.trace[j][1]])throw Error('Unexpected validation read');
      influence.reads++;
      influence.changed+=Number(before.some((v,i)=>v!==after[i]));
      for(const [i,axis] of trialSpec.axes.entries()){
        const row=influence.byAxis[axis],cap=trialSpec.limits[i];
        row.changed+=Number(before[i]!==after[i]);
        row.absoluteShift+=Math.abs(before[i]-after[i]);
        row.anchorAtLimit+=Number(Math.abs(before[i])===cap);
        row.proposalAtLimit+=Number(Math.abs(after[i])===cap);
      }
    }
    return bout;
  }
  try{
    const validation=compareLeague(fixtures,weights,prior,observe);
    if(influence.reads!==validation.candidate.signalCount)throw Error('Validation read count drift');
    return {...validation,influence};
  }finally{original.close();}
}

export function advantageDecision(selection,training,influence){
  const final=training.rounds.at(-1).fit;
  const checks={...selection.checks,
    measuredBothAxes:trialSpec.axes.every(k=>training.byAxis[k].directWithEffect>0),
    observedAdjustment:influence.changed>0&&influence.reads>=influence.changed,
    learnedResponse:final.changedCoefficients>0&&final.scale>0&&
      final.candidates.some(v=>v.scale===final.scale&&v.eligible&&v.changed>0&&v.alignment>0)};
  const advanced=selection.advanced===true&&selection.selected==='calibrated'&&
    selection.pinnedRole==='independent-evaluation'&&selection.promotionAuthorized===false&&
    Object.values(checks).every(Boolean);
  return {...selection,checks,advanced,selected:advanced?selection.selected:native,
    pinnedRole:advanced?selection.pinnedRole:'rejected-diagnostic-only',
    authority:native,promotionAuthorized:false};
}

function fitPlan(plan){
  const deadline=performance.now()+timeout;
  function check(){if(performance.now()>=deadline)throw Error('Advantage fitting timed out');}
  const budget=leagueRunner(plan.bounds.development-plan.bounds.pairedArms,deadline);
  const {training,weights,prior,anchor}=develop(plan.development,plan.seed,budget.run,check);
  // Freeze the model and lineage before the first validation observation.
  const artifact=syntheticModelBytes({revision:plan.revision,seed:plan.seed,weights,
    datasetSha256:hash([training.examplesSha256,training.byAxis]),
    configurationSha256:hash([plan.sha256,training.rounds])});
  const modelSha256=digest(artifact);
  artifact.fill(0);
  const validation=compareAdvantage(plan.development.validation,weights,anchor,prior,budget.run);
  if(anchor!==weights)anchor.fill(0);
  validation.selection=advantageDecision(validation.selection,training,validation.influence);
  const developmentBouts=budget.count()+training.trainingArms;
  if(training.trainingArms!==plan.bounds.pairedArms||developmentBouts!==plan.bounds.development)
    throw Error('Incomplete advantage development');
  check();
  const manifest={schema:1,kind:'synthetic-advantage-commitment',experiment,revision:plan.revision,
    plan,modelSha256,training,validation,developmentBouts,source:'synthetic-only',
    holdoutRun:false,baseline:native,rollback:native,persistentWeights:false,promotionAuthorized:false};
  return {manifest,weights,prior};
}

export function trainAdvantage(source,expected){
  const plan=verifyPlan(source,source?.revision,expected);
  const {manifest,weights}=fitPlan(plan);
  weights.fill(0);
  return manifest;
}

export function evaluateAdvantage(source,pin,claim){
  const plan=verifyPlan(source,source?.revision,source?.sha256);
  if(typeof pin!=='string'||!/^[a-f0-9]{64}$/.test(pin)||typeof claim!=='function')
    throw Error('Expected an advantage pin and reservation');
  const {manifest,weights,prior}=fitPlan(plan);
  try{
    if(hash(manifest)!==pin)throw Error('Advantage proposal did not reproduce');
    if(claim()!==true)throw Error('Exclusive seed reservation required');
    const deadline=performance.now()+timeout,budget=leagueRunner(plan.bounds.holdout,deadline);
    const primary=compareLeague(plan.holdout.primary,weights,prior,budget.run,{diagnostics:true});
    const population=compareLeague(plan.holdout.population,weights,prior,budget.run,
      {diagnostics:true,stressTest:true});
    if(budget.count()!==plan.bounds.holdout)throw Error('Incomplete advantage evaluation');
    const selection=manifest.validation.selection;
    const report={schema:1,kind:'synthetic-league-evaluation',experiment,
      revision:plan.revision,planSha256:plan.sha256,modelSha256:manifest.modelSha256,
      developmentSelection:selection,primary,population,deterministicTrainingVerified:true,
      reproducedBouts:manifest.developmentBouts,holdoutBouts:budget.count(),
      holdoutUsedForTraining:false,...leagueVerdict(selection,primary,population)};
    const replay=leagueRunner(plan.bounds.replay,deadline);
    report.replayed=replayLeague(plan,report,replay.run);
    report.replayBouts=replay.count();
    return report;
  }finally{weights.fill(0);}
}
