// Search a small, declared set of tactical directions with common random
// numbers. The promotion samples never enter the search or calibration.
import {crossFitDevelopment} from '../refinement-development.mjs';
import {fidelity,pairedEstimate,digest} from '../refinement-training.mjs';
import {FEATURES,compilePolicy,syntheticModelBytes} from '../refinement-policy.js';
import {hash,methods,mean,round,mirrored,policies,leagueOpponent,leaguePlan,
  compareLeague,leagueRunner,leagueVerdict,replayLeague} from './league.mjs';

const timeout=25*60*1000;
// Coordinates are [leg versus hand, grip versus strike]. Positive and
// negative directions are both simulated, including the unchanged parent.
const curriculum=[
  {name:'spacing',features:{distance:[16,-5],closing:[-9,3],retreat:[12,-4],rush:[-8,4]}},
  {name:'variety',features:{'last-strike':[-12,0],'failed-strikes':[4,6],'grip-share':[0,-7],shell:[0,5]}},
  {name:'tempo',features:{stamina:[4,5],quiet:[9,4],'opponent-strikes':[-8,3],pace:[-8,-4]}}
];

export function leagueProposal(anchor,parent,generation,direction){
  const axis=curriculum[generation];
  if(!axis||![1,-1].includes(direction))throw Error('Invalid league step');
  const proposed=[...parent];
  for(const [feature,[leg,grip]] of Object.entries(axis.features)){
    const index=FEATURES.indexOf(feature);
    if(index<0)throw Error('Unknown league observation');
    for(const [action,delta] of [-leg-grip,leg-grip,2*grip].entries()){
      const i=action*FEATURES.length+index;
      proposed[i]=Math.max(-127,anchor[i]-24,Math.min(127,anchor[i]+24,parent[i]+direction*delta))||0;
    }
  }
  return proposed;
}

// A training score only. Penalize uncertainty, degradation against the
// weakest rival and deterioration of the teacher predictions. The frozen
// policy must separately pass every original qualification check.
export function trainingAdvantage(gains,opponents,seed,nll,anchorNll){
  if(gains.length!==10||opponents.length!==gains.length||!gains.every(Number.isFinite)||
    ![nll,anchorNll].every(Number.isFinite))throw Error('Incomplete league comparisons');
  const average=mean(gains);
  const standardError=Math.sqrt(gains.reduce((s,v)=>s+(v-average)**2,0)/(gains.length*(gains.length-1)));
  const byRival=Object.fromEntries([...new Set(opponents)].map(name=>
    [name,round(mean(gains.filter((_,i)=>opponents[i]===name)))]));
  const worst=Math.min(0,...Object.values(byRival));
  const cost=.05*Math.max(0,nll-anchorNll);
  return {delta:pairedEstimate(gains,seed),byRival,standardError:round(standardError),
    score:round(average-standardError+.25*worst-cost)};
}

function rehearse(weights,fixtures,snapshots,run){
  const agent=compilePolicy(weights),receipts=[];
  let heroSignals=0,rivalSignals=0;
  try{
    for(const pair of fixtures){
      const rival=leagueOpponent(pair.rival,snapshots);
      try{
        for(const seat of [0,1]){
          const {receipt,trace}=run(mirrored(pair,seat),{policies:policies(agent,rival,seat)});
          const own=trace.filter(signal=>signal[1]===seat).length;
          heroSignals+=own;
          rivalSignals+=trace.length-own;
          receipts.push(receipt);
        }
      }finally{rival?.close?.();}
    }
  }finally{agent.close();}
  return {receipts,heroSignals,rivalSignals};
}

function optimize(fit,examples,fixtures,run){
  const anchor=fit.weights,prior=fit.clone.prior;
  const anchorNll=fidelity(examples,anchor,prior).nll;
  const rounds=[];
  let champion=anchor,historical=anchor;
  for(const [g,pairs] of fixtures.entries()){
    // None of these snapshots changes while a challenger is being assessed.
    const snapshots={champion,historical,clone:fit.clone.weights};
    const population=[champion,...[1,-1].map(sign=>leagueProposal(anchor,champion,g,sign))];
    const trials=population.map(weights=>rehearse(weights,pairs,snapshots,run));
    const base=trials[0].receipts;
    const models=trials.map(({receipts,heroSignals,rivalSignals},i)=>{
      const gains=pairs.map((_,k)=>mean([0,1].map(seat=>
        receipts[2*k+seat].utility-base[2*k+seat].utility)));
      const imitation=fidelity(examples,population[i],prior);
      const newFlags=receipts.filter((r,j)=>r.issues.some(flag=>!base[j].issues.includes(flag))).length;
      const evidence=trainingAdvantage(gains,pairs.map(p=>p.rival),pairs[0].seed,imitation.nll,anchorNll);
      return {model:hash(population[i]),receiptsSha256:hash(receipts),direction:[0,1,-1][i],
        bouts:receipts.length,heroSignals,rivalSignals,imitation,newFlags,
        changed:receipts.filter((r,j)=>r.eventsSha256!==base[j].eventsSha256).length,
        eligible:!newFlags&&imitation.nll<imitation.priorNll&&imitation.nll<=anchorNll+.05,
        ...evidence};
    });
    let selected=0;
    for(const i of [1,2])if(models[i].eligible&&models[i].score>Math.max(0,models[selected].score))selected=i;
    if(models[1].eligible&&models[2].eligible&&models[1].score===models[2].score)selected=0;
    rounds.push({generation:g,axis:curriculum[g].name,difficulty:pairs[0].difficulty,
      opponentSnapshots:Object.fromEntries(Object.entries(snapshots).map(([role,w])=>[role,hash(w)])),
      models,selected});
    historical=champion;
    champion=population[selected];
  }
  return {weights:champion,rounds};
}

function develop({teachers,curriculum:fixtures,validation},seed,run){
  const receipts=[],groups=teachers.map(pair=>{
    const rows=[];
    for(const seat of [0,1])receipts.push(run(mirrored(pair,seat),{examples:rows}).receipt);
    return {...pair,rows};
  });
  const examples=groups.flatMap(g=>g.rows);
  const fit=crossFitDevelopment(groups,seed,methods);
  const {weights,rounds}=optimize(fit,examples,fixtures,run);
  const prior=fit.clone.prior;
  const training={teacherBouts:receipts.length,examples:examples.length,teachersSha256:hash(receipts),
    examplesSha256:hash(examples),crossFit:fit.crossFit,cloneSha256:hash(fit.clone.weights),
    anchorSha256:hash(fit.weights),selectedSha256:hash(weights),rounds,
    changedCoefficients:weights.filter((w,i)=>w!==fit.weights[i]).length,
    calibrated:fidelity(examples,fit.weights,prior),league:fidelity(examples,weights,prior)};
  // No fallback search or refitting after this point. Capture the exact
  // calibrated proposal even if development keeps the existing CPU.
  const assessment=compareLeague(validation,weights,prior,run);
  return {weights,prior,training,assessment};
}

function fitLeague(plan){
  const budget=leagueRunner(plan.bounds.development,performance.now()+timeout);
  const {training,weights,prior,assessment}=develop(plan.development,plan.seed,budget.run);
  if(budget.count()!==plan.bounds.development)throw Error('Incomplete league development');
  const artifact=syntheticModelBytes({revision:plan.revision,seed:plan.seed,weights,
    datasetSha256:training.examplesSha256,configurationSha256:hash([plan.sha256,curriculum,training.rounds])});
  const modelSha256=digest(artifact);
  artifact.fill(0);
  const manifest={schema:1,kind:'synthetic-league-commitment',revision:plan.revision,plan,
    framework:'node '+process.versions.node,training,validation:assessment,modelSha256,
    developmentBouts:budget.count(),source:'synthetic-only',persistentWeights:false,
    promotionAuthorized:false,baseline:'brain-v1',rollback:'brain-v1',holdoutRun:false};
  return {manifest,weights,prior};
}

export function trainLeague(options){
  const {manifest,weights}=fitLeague(leaguePlan(options));
  weights.fill(0);
  return manifest;
}

export function evaluateLeague(commitment,expectedPin,claim){
  const plan=leaguePlan(commitment);
  if(hash(plan)!==hash(commitment)||typeof expectedPin!=='string'||!/^[a-f0-9]{64}$/.test(expectedPin)||
     typeof claim!=='function')throw Error('Invalid league evaluation commitment');
  const {manifest,weights,prior}=fitLeague(plan);
  try{
    if(hash(manifest)!==expectedPin)throw Error('League development pin did not reproduce');
    if(claim()!==true)throw Error('One-time league reservation required');
    const deadline=performance.now()+timeout;
    const budget=leagueRunner(plan.bounds.holdout,deadline);
    const primary=compareLeague(plan.holdout.primary,weights,prior,budget.run,{diagnostics:true});
    const population=compareLeague(plan.holdout.population,weights,prior,budget.run,
      {diagnostics:true,stressTest:true});
    if(budget.count()!==plan.bounds.holdout)throw Error('Incomplete league assessment');
    const selection=manifest.validation.selection;
    const report={schema:1,kind:'synthetic-league-evaluation',revision:plan.revision,planSha256:plan.sha256,
      modelSha256:manifest.modelSha256,developmentSelection:selection,primary,population,
      deterministicTrainingVerified:true,reproducedBouts:manifest.developmentBouts,
      holdoutBouts:budget.count(),holdoutUsedForTraining:false,...leagueVerdict(selection,primary,population)};
    const replay=leagueRunner(plan.bounds.replay,deadline);
    report.replayed=replayLeague(plan,report,replay.run);
    report.replayBouts=replay.count();
    return report;
  }finally{weights.fill(0);}
}
