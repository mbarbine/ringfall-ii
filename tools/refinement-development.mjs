// Opt-in synthetic study. Fitting sees only teacher starts grouped by
// unordered encounter. Validation compares a frozen proposal with brain-v1.
import {createHash} from 'node:crypto';
import {FEATURES,WEIGHT_SCALE,compilePolicy} from './refinement-policy.js';
import {spar} from './refinement-sparring.mjs';

const hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const round=x=>Math.round(1e6*x)/1e6;
const mean=xs=>xs.reduce((s,x)=>s+x,0)/xs.length;
const width=15;
export const developmentSpec=Object.freeze({
  teacherPairs:45,generations:1,leaguePairs:60,auditPairs:5,holdoutPairs:90,
  folds:3,shrinkage:Object.freeze([.5,.75,1]),temperature:Object.freeze([1,1.25,.8]),
  selection:'paired-one-standard-error-v1',validation:'independent-encounters-v1'
});

// Seven cyclic distances cover every unordered pair of the 15 development
// wrestlers once. The first three blocks fit the model and the last four
// validate it. Rotate the lead across the venue/tier columns on each block.
export function developmentEncounter(ids,index,rotation){
  if(ids.length!==width||!Number.isInteger(index)||index<0||index>=105)
    throw Error('Invalid development encounter');
  const block=Math.floor(index/width),a=(index+rotation+4*block)%width;
  const gap=1+(rotation+block)%7;
  return [ids[a],ids[(a+gap)%width]];
}

function checkEncounters(fixtures,n){
  if(fixtures.length!==n||new Set(fixtures.map(f=>f.seed)).size!==n||
     fixtures.some(f=>!Number.isSafeInteger(f.seed)||f.ids.length!==2||f.ids[0]===f.ids[1])||
     new Set(fixtures.map(f=>JSON.stringify(f.ids.toSorted()))).size!==n)
    throw Error('Development encounters or seeds overlap');
}

// Shrink the ridge fit toward its own training-fold class distribution.
// Temperature is bounded before rounding. Score the exact deployed-format
// integers, including saturation, rather than an unquantized surrogate.
function calibrate({weights,prior},{shrinkage,temperature}){
  const logits=prior.map(p=>Math.log(p)),center=mean(logits);
  return weights.map((w,j)=>{
    const anchor=j%FEATURES.length===0?(logits[j/FEATURES.length]-center)*WEIGHT_SCALE:0;
    const value=(anchor+shrinkage*(w-anchor))/temperature;
    return Math.max(-127,Math.min(127,Math.round(value)))||0;
  });
}

function aggregate(scores,seed,pairedEstimate){
  const measured=scores.filter(s=>s.samples>0);
  const samples=measured.reduce((s,x)=>s+x.samples,0);
  const pooled=k=>samples?round(measured.reduce((s,x)=>s+x[k]*x.samples,0)/samples):null;
  const gains=measured.map(s=>s.priorNll-s.nll);
  return {samples,nll:pooled('nll'),priorNll:pooled('priorNll'),agreement:pooled('agreement'),
    missingPairs:scores.length-measured.length,
    priorGain:gains.length>=2?pairedEstimate(gains,seed):null};
}

export function pairedImitation(groups,weights,prior,seed,{fidelity,pairedEstimate}){
  return aggregate(groups.map(rows=>fidelity(rows,weights,prior)),seed,pairedEstimate);
}

// Compare log loss differences on the same reciprocal encounter, not a
// pooled standard error treating every attack as an independent sample.
function oneStandardError(losses,best){
  const differences=losses.map((v,i)=>v-best[i]),delta=mean(differences);
  const n=losses.length;
  const se=Math.sqrt(differences.reduce((s,v)=>s+(v-delta)**2,0)/(n*(n-1)));
  return {excess:round(delta),standardError:round(se),eligible:delta<=se};
}

export function crossFitDevelopment(groups,seed,{fitImitation,fidelity,pairedEstimate}){
  const {folds,teacherPairs,shrinkage,temperature}=developmentSpec;
  checkEncounters(groups,teacherPairs);
  if(groups.some(g=>!Array.isArray(g.rows)||!g.rows.length))
    throw Error('Every teacher encounter needs observed starts');
  const grid=shrinkage.flatMap(s=>temperature.map(t=>({shrinkage:s,temperature:t})));
  const scores=grid.map(()=>[]),partitions=[];
  for(let fold=0;fold<folds;fold++){
    const held=i=>Math.floor(i/width)===fold;
    const training=groups.filter((_,i)=>!held(i)),validation=groups.filter((_,i)=>held(i));
    const rows=training.flatMap(g=>g.rows),fit=fitImitation(rows);
    partitions.push({fold,trainingPairs:training.length,trainingStarts:rows.length,
      trainingSeedsSha256:hash(training.map(g=>g.seed)),validationSeeds:validation.map(g=>g.seed),
      validationStarts:validation.reduce((n,g)=>n+g.rows.length,0)});
    for(const [i,point] of grid.entries()){
      const weights=calibrate(fit,point);
      for(const group of validation)scores[i].push(fidelity(group.rows,weights,fit.prior));
    }
  }
  const losses=scores.map(values=>values.map(v=>v.nll)),means=losses.map(mean);
  const best=means.indexOf(Math.min(...means));
  // Fixed tie order prefers stronger shrinkage and then unit temperature.
  const candidates=grid.map((point,i)=>({...point,encounterNll:round(means[i]),
    ...aggregate(scores[i],seed,pairedEstimate),...oneStandardError(losses[i],losses[best])}));
  const chosen=candidates.findIndex(row=>row.eligible);
  const fit=fitImitation(groups.flatMap(g=>g.rows));
  return {clone:fit,weights:calibrate(fit,grid[chosen]),crossFit:{partitions,candidates,best,chosen}};
}

export function imitationImproved(summary,minimum){
  const lower=summary.priorGain?.interval95?.[0];
  return summary.missingPairs===0&&summary.samples>0&&Number.isFinite(summary.nll)&&
    Number.isFinite(summary.priorNll)&&summary.nll<summary.priorNll&&
    summary.priorGain?.pairs>=minimum&&Number.isFinite(lower)&&lower>0;
}

export function developmentDecision({baseline,candidate,utilityDelta,fairness,
  newFlags,changedTrajectories,imitation}){
  const n=developmentSpec.leaguePairs;
  const checks={
    observed:candidate.signalCount>0&&changedTrajectories>0,
    minimumPairCount:utilityDelta.pairs===n&&baseline.bouts===2*n&&candidate.bouts===2*n,
    utility:utilityDelta.interval95[0]>0,
    imitation:imitationImproved(imitation,n),
    repetition:candidate.repeatRate<=baseline.repeatRate,
    noNewFlags:newFlags===0,seatFairness:fairness.passed===true,
    pacing:candidate.worstQuietTicks<=baseline.worstQuietTicks
  };
  const advanced=Object.values(checks).every(Boolean);
  return {checks,advanced,selected:advanced?'calibrated':'brain-v1',
    pinnedRole:advanced?'independent-evaluation':'rejected-diagnostic-only',
    authority:'brain-v1',promotionAuthorized:false};
}

// The holdout measures the pinned probe even after a development rejection.
// Its result has no route back to the precommitted choice.
export function developmentEvaluationChecks(selection,imitation){
  return {developmentSelection:selection.advanced===true&&selection.selected==='calibrated'&&
      selection.pinnedRole==='independent-evaluation'&&Object.values(selection.checks).every(Boolean),
    imitation:imitationImproved(imitation,developmentSpec.holdoutPairs)};
}

// Match the original queue's six bouts per league fixture. The uncalibrated
// clone is a diagnostic control. Only the prespecified proposal can advance.
export function trainDevelopment({groups,league,seed},methods){
  checkEncounters([...groups,...league],developmentSpec.teacherPairs+developmentSpec.leaguePairs);
  const {clone,weights,crossFit}=crossFitDevelopment(groups,seed,methods);
  const variants=[null,clone.weights,weights],agents=variants.map(w=>w&&compilePolicy(w));
  const receipts=agents.map(()=>[]),examples=[];
  try{
    for(const pair of league){
      const rows=[];
      for(const seat of [0,1]){
        const card={...pair,ids:seat?pair.ids.toReversed():[...pair.ids]};
        for(const [i,agent] of agents.entries()){
          const policies=seat?[null,agent]:[agent,null];
          receipts[i].push(spar(card,{policies,examples:i===0?rows:null}).receipt);
        }
      }
      examples.push(rows);
    }
  }finally{for(const agent of agents)agent?.close();}
  const names=['brain-v1','imitation','calibrated'];
  const candidates=receipts.map((matches,i)=>{
    const {candidate,utilityDelta,fairness}=methods.compareGroup(receipts[0],matches,seed);
    return {policy:names[i],weightsSha256:i?hash(variants[i]):null,receiptsSha256:hash(matches),
      ...candidate,delta:utilityDelta,fairness,
      newFlags:matches.filter((m,j)=>m.issues.some(k=>!receipts[0][j].issues.includes(k))).length,
      changedTrajectories:matches.filter((m,j)=>m.eventsSha256!==receipts[0][j].eventsSha256).length,
      imitation:i?pairedImitation(examples,variants[i],clone.prior,seed,methods):null};
  });
  const [baseline,,candidate]=candidates;
  const selection=developmentDecision({baseline,candidate,utilityDelta:candidate.delta,
    fairness:candidate.fairness,newFlags:candidate.newFlags,
    changedTrajectories:candidate.changedTrajectories,imitation:candidate.imitation});
  const rounds=[{generation:0,fixtures:league,opponents:league.map(()=>'brain-v1'),
    validationExamplesSha256:hash(examples),crossFit,candidates,selected:selection.advanced?2:0,
    pinned:2,selection}];
  return {clone,weights,rounds};
}
