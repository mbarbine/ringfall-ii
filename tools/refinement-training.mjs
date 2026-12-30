// Reproducible behavior cloning and finite, paired population self-play.
// No clock or unseeded randomness enters a score or an update.
import {createHash} from 'node:crypto';
import {fighters,venues,currentRules} from '../src/league.js';
import {currentDifficultyTableVersion} from '../src/cpu-difficulty-table.js';
import {seedBaseForSlot} from './refinement-runner.mjs';
import {fairnessResult} from './fight-lab-cadence.mjs';
import {spar} from './refinement-sparring.mjs';
import {developmentSpec,developmentEncounter,trainDevelopment,pairedImitation,
  developmentEvaluationChecks} from './refinement-development.mjs';
import {motionRoster,motionExamples,checkMotion} from './refinement-motion.mjs';
import {FEATURES,ACTIONS,FEATURE_SCALE,WEIGHT_SCALE,MODEL_SIZE,DEADLINE_MS,MODEL_BYTES,
  POLICY_VERSION,compilePolicy,syntheticModelBytes,validObservation} from './refinement-policy.js';

export const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const hash=value=>digest(JSON.stringify(value));
const round=x=>Math.round(1e6*x)/1e6;
const mean=xs=>xs.reduce((s,x)=>s+x,0)/xs.length;
const counts=xs=>Object.fromEntries([...new Set(xs)].sort().map(k=>[k,xs.filter(x=>x===k).length]));
const cap=x=>Math.max(-127,Math.min(127,Math.round(x)))||0;
const profiles={
  pilot:{teacherPairs:6,generations:2,leaguePairs:3,auditPairs:3,holdoutPairs:15},
  study:{teacherPairs:30,generations:5,leaguePairs:9,auditPairs:15,holdoutPairs:90},
  development:developmentSpec
};
const optimizer={epochs:48,rate:.65,l2:.01,perturbation:14};
const tiers=['rookie','normal','hard'];
const seats=[0,1];

function stream(seed){
  let state=seed>>>0;
  return ()=>{
    state=(Math.imul(state,1664525)+1013904223)>>>0;
    return state/4294967296;
  };
}

// Reuse the refinement ledger's 20,000-seed UTC blocks. The proxy exporter
// reserves [8000,12000) and [16000,20000). This study occupies [12000,15000).
export function learningPlan({revision,slot,profile='pilot'}){
  if(typeof revision!=='string'||!/^[a-f0-9]{40}$/.test(revision)||
     !Object.hasOwn(profiles,profile)||typeof profile!=='string'||currentRules!==39)
    throw Error('Bad learning revision, rules or profile');
  const seed=seedBaseForSlot(slot)+12000,sites=Object.keys(venues).sort();
  const roster=Object.keys(fighters).sort();
  if(roster.length!==23||sites.length!==5||!motionRoster.every(id=>roster.includes(id)))
    throw Error('Requalify the study catalog');
  // Keep the same eight challengers out of development, including the
  // scripted calibration roster. Rotate pairings while reserving fresh seeds.
  const other=roster.filter(id=>!motionRoster.includes(id));
  const holdoutIds=other.slice(-8),developmentIds=[...motionRoster,...other.slice(0,-8)].sort();
  const spec=profiles[profile],development=profile==='development';
  function pairs(n,offset,ids){
    const rotate=Math.floor(slot/21600000);
    return Array.from({length:n},(_,i)=>{
      const a=(i+rotate)%ids.length;
      const gap=1+(Math.floor(i/ids.length)+rotate+offset)%(ids.length-1);
      const pair=development&&(offset===0||offset===1000)?
        developmentEncounter(ids,i+(offset?spec.teacherPairs:0),rotate):[ids[a],ids[(a+gap)%ids.length]];
      return {ids:pair,seed:seed+offset+i,
        venue:sites[i%sites.length],difficulty:tiers[i%3]};
    });
  }
  const teachers=pairs(spec.teacherPairs,0,developmentIds);
  const league=pairs(spec.leaguePairs*spec.generations,1000,developmentIds);
  const audit=pairs(spec.auditPairs,1800,developmentIds);
  // Separate seed range even in the event of a mistakenly repeated slot.
  // The private registry still reserves the entire block once.
  const holdout=pairs(spec.holdoutPairs,development?2500:2000,holdoutIds);
  const {epochs,rate,l2}=optimizer;
  const plan={schema:1,kind:'refinement-learning-plan',revision,slot,seed,profile,
    rules:currentRules,table:currentDifficultyTableVersion,
    configuration:development?{...spec,epochs,rate,l2}:{...spec,...optimizer},
    developmentIds,holdoutIds,teachers,league,audit,holdout};
  return {...plan,sha256:hash(plan)};
}

function probabilities(weights,x,scale){
  const logits=ACTIONS.map((_,a)=>{
    let z=0;
    for(let j=0;j<FEATURES.length;j++)z+=weights[a*FEATURES.length+j]*x[j];
    return z/(FEATURE_SCALE*scale);
  });
  const max=Math.max(...logits),exp=logits.map(v=>Math.exp(v-max)),sum=exp.reduce((a,b)=>a+b);
  return exp.map(v=>v/sum);
}

export function fitImitation(rows,check=()=>{}){
  if(!Array.isArray(rows)||!rows.length||rows.length>100000)throw Error('Invalid teacher sample size');
  const totals=[0,0,0];
  for(const {x,label,weight=1} of rows){
    if(!validObservation(x)||!Number.isInteger(label)||label<0||label>=ACTIONS.length||
       !Number.isFinite(weight)||weight<=0||weight>rows.length)
      throw Error('Invalid imitation row');
    totals[label]+=weight;
  }
  const mass=totals.reduce((a,b)=>a+b);
  const weights=new Float64Array(MODEL_SIZE),gradient=new Float64Array(MODEL_SIZE);
  for(let epoch=0;epoch<optimizer.epochs;epoch++){
    check();
    gradient.fill(0);
    for(const {x,label,weight=1} of rows){
      const p=probabilities(weights,x,1);
      for(let a=0;a<ACTIONS.length;a++){
        const residual=weight*(p[a]-Number(a===label));
        for(let j=0;j<FEATURES.length;j++)gradient[a*FEATURES.length+j]+=residual*x[j]/FEATURE_SCALE;
      }
    }
    for(let j=0;j<weights.length;j++)
      weights[j]-=optimizer.rate*(gradient[j]/mass+optimizer.l2*weights[j]);
  }
  return {weights:Array.from(weights,w=>cap(w*WEIGHT_SCALE)),prior:totals.map(n=>(1+n)/(mass+3))};
}

// Round robin on fresh development cards. Both policies play each wrestler
// in each seat. Wins describe cyclic matchups and never enter selection.
function populationAudit(plan,clone,selected,check){
  const models=[null,compilePolicy(clone),compilePolicy(selected)];
  const names=['brain-v1','imitation',plan.profile==='development'?'calibrated':'selected'],edges=[];
  try{
    for(const [a,b] of [[0,1],[1,2],[2,0]]){
      const matches=[],points=[];
      for(const pair of plan.audit){
        let score=0;
        for(const reversal of seats)for(const seat of seats){
          const {receipt}=spar(reciprocal(pair,reversal),
            {policies:seatPolicies(models[a],models[b],seat),check});
          matches.push(receipt);
          score+=receipt.winner===null?0:receipt.winner===receipt.ids[seat]?1:-1;
        }
        points.push(score/4);
      }
      edges.push({first:names[a],second:names[b],advantage:pairedEstimate(points,plan.seed),
        distinctTrajectories:new Set(matches.map(m=>m.eventsSha256)).size,
        receiptsSha256:hash(matches),...summaries(matches)});
    }
    const signs=edges.map(edge=>Math.sign(edge.advantage.mean));
    return {edges,cloneChanged:hash(clone)!==hash(selected),
      observedCycle:signs.every(n=>n===1)||signs.every(n=>n===-1),
      influenceOnSelection:false};
  }finally{for(const model of models)model?.close();}
}

export function fidelity(rows,weights,prior){
  if(!rows.length)return {samples:0,nll:null,priorNll:null,agreement:null};
  let nll=0,priorNll=0,agree=0;
  for(const {x,label} of rows){
    const p=probabilities(weights,x,WEIGHT_SCALE);
    nll-=Math.log(p[label]);
    priorNll-=Math.log(prior[label]);
    agree+=Number(p.indexOf(Math.max(...p))===label);
  }
  return {samples:rows.length,nll:round(nll/rows.length),
    priorNll:round(priorNll/rows.length),agreement:round(agree/rows.length)};
}

const reciprocal=(pair,seat)=>({...pair,ids:seat?pair.ids.toReversed():[...pair.ids]});
const seatPolicies=(hero,other,seat)=>seat?[other,hero]:[hero,other];
const fixture=({seed,venue,difficulty,ids})=>({seed,venue,difficulty,ids});
const pairMean=(xs,fn)=>xs.map((x,i)=>i%2?null:(fn(x)+fn(xs[i+1]))/2).filter(v=>v!==null);

// Uncertainty is descriptive. Resample whole paired fixtures, never
// individual steps, decisions or seats as though they were independent.
export function pairedEstimate(values,seed){
  if(!Array.isArray(values)||values.length<2||values.length>1000||!values.every(Number.isFinite))
    throw Error('Invalid paired estimates');
  const random=stream(seed),means=[];
  for(let i=0;i<1000;i++){
    let total=0;
    for(let j=0;j<values.length;j++)total+=values[Math.floor(random()*values.length)];
    means.push(total/values.length);
  }
  means.sort((a,b)=>a-b);
  return {pairs:values.length,mean:round(mean(values)),interval95:[round(means[24]),round(means[974])]};
}

function summaries(rows){
  const total=k=>rows.reduce((s,r)=>s+r[k],0);
  return {bouts:rows.length,ticks:total('ticks'),utility:round(total('utility')/rows.length),
    meanDistinct:round(total('distinct')/rows.length),worstQuietTicks:Math.max(...rows.map(r=>r.quiet)),
    repeats:total('repeat'),opportunities:total('opportunities'),
    repeatRate:round(total('repeat')/Math.max(1,total('opportunities'))),
    signalCount:total('signalCount'),sampled:rows.reduce((s,r)=>s+r.observed[0]+r.observed[1],0),
    started:rows.reduce((s,r)=>s+r.started[0]+r.started[1],0),
    issues:counts(rows.flatMap(r=>r.issues)),venues:counts(rows.map(r=>r.venue)),
    difficulty:counts(rows.map(r=>r.difficulty))};
}

function compareGroup(baseline,candidate,seed){
  const outcome=rows=>{
    const wins=rows.filter((r,i)=>r.winner===r.ids[i%2]).length;
    const draws=rows.filter(r=>r.winner===null).length;
    return {wins,draws,losses:rows.length-wins-draws};
  };
  const differences=pairMean(candidate.map((r,i)=>r.utility-baseline[i].utility),x=>x);
  return {baseline:{...summaries(baseline),challengerSeat:outcome(baseline)},
    candidate:{...summaries(candidate),challengerSeat:outcome(candidate)},
    utilityDelta:pairedEstimate(differences,seed),fairness:fairnessResult(baseline,candidate)};
}

// Keep venue and difficulty visible even if pooling disguises a regression.
// Within each group the two seat orders of every seed stay adjacent.
function stratify(baseline,candidate,field,seed){
  return Object.fromEntries([...new Set(baseline.map(r=>r[field]))].sort().map(value=>{
    const select=r=>r[field]===value;
    return [value,compareGroup(baseline.filter(select),candidate.filter(select),seed)];
  }));
}

function selfPlay(plan,initial,check){
  const {generations,leaguePairs,perturbation}=plan.configuration;
  const random=stream(plan.seed),rounds=[],population=[initial];
  let rehearsal=null;
  for(let g=0;g<generations;g++){
    const parent=population.at(-1);
    const noise=parent.map(()=>random()<.5?-perturbation:perturbation);
    const contenders=[parent,...[1,-1].map(sign=>parent.map((w,j)=>cap(w+sign*noise[j])))];
    const fixtures=plan.league.slice(g*leaguePairs,(g+1)*leaguePairs);
    // Rehearse the selected development policy's weakest encounter on a
    // fresh seed. Never feed an evaluation or holdout result back into fit.
    if(rehearsal)fixtures[0]={...rehearsal,seed:fixtures[0].seed};
    const pool=[parent,initial,null,...population.slice(1,-1)];
    const rivals=fixtures.map((_,i)=>pool[i%pool.length]);
    const scores=contenders.map(weights=>{
      const agent=compilePolicy(weights),matches=[];
      try{
        for(const [i,pair] of fixtures.entries()){
          const rival=rivals[i]&&compilePolicy(rivals[i]);
          try{
            for(const seat of seats)matches.push(spar(reciprocal(pair,seat),
              {policies:seatPolicies(agent,rival,seat),check}).receipt);
          }finally{rival?.close();}
        }
      }finally{agent.close();}
      return {matches,summary:summaries(matches)};
    });
    let selected=0;
    for(const i of [1,2])if(scores[i].summary.utility>scores[selected].summary.utility)selected=i;
    population.push(contenders[selected]);
    const worst=scores[selected].matches.reduce((a,b)=>a.utility<=b.utility?a:b);
    rehearsal=fixture(reciprocal(worst,scores[selected].matches.indexOf(worst)%2));
    rounds.push({generation:g,fixtures,opponents:rivals.map(r=>r?hash(r):'brain-v1'),
      candidates:scores.map(({summary,matches},i)=>({
        weightsSha256:hash(contenders[i]),receiptsSha256:hash(matches),...summary,
        delta:pairedEstimate(pairMean(matches.map((r,j)=>r.utility-scores[0].matches[j].utility),x=>x),plan.seed+g)
      })),selected,weakest:{...rehearsal,utility:worst.utility,issues:worst.issues}});
  }
  return {weights:population.at(-1),rounds};
}

const developmentMethods={fitImitation,fidelity,pairedEstimate,compareGroup};

function train(options){
  const {motion=null}=options;
  const development=options.profile==='development';
  if(development&&motion!==null)throw Error('Development cross-fitting accepts synthetic teachers only');
  const check=()=>{if(motion!==null)checkMotion(motion);};
  check();
  const plan=learningPlan(options);
  const examples=[],teachers=[],groups=[];
  for(const pair of plan.teachers){
    const start=examples.length;
    for(const seat of seats)teachers.push(spar(reciprocal(pair,seat),{examples,check}).receipt);
    if(development)groups.push({...pair,rows:examples.slice(start)});
  }
  if(!examples.length)throw Error('No observed teacher starts');
  const proposal=development?trainDevelopment({groups,seed:plan.seed,league:plan.league},developmentMethods):null;
  const nativeFit=proposal?.clone??fitImitation(examples);
  const demos=motion!==null?motionExamples(motion,examples.length):[];
  const clone=demos.length?fitImitation([...examples,...demos],check):nativeFit;
  const {weights,rounds}=proposal??selfPlay(plan,clone.weights,check);
  const audit=populationAudit(plan,clone.weights,weights,check);
  const dataset={kind:'synthetic-teachers',native:summaries(teachers),classes:counts(examples.map(x=>ACTIONS[x.label])),
    receiptsSha256:hash(teachers),examplesSha256:hash(examples),motion,motionExamples:demos.length,
    motionExamplesSha256:hash(demos),motionWeight:round(demos.reduce((n,d)=>n+d.weight,0)),
    sourceInfluence:clone.weights.filter((w,i)=>w!==nativeFit.weights[i]).length};
  if(motion!==null){
    dataset.kind='paired-motion-and-synthetic-teachers';
    dataset.phaseMeanAbsoluteErrorTicks={
      reference:round(mean(demos.map(d=>d.initialError/3))),
      calibrated:round(mean(demos.map(d=>d.error/3)))};
  }
  const identity={revision:plan.revision,seed:plan.seed,datasetSha256:hash(dataset),
    configurationSha256:hash([plan.sha256,rounds])};
  // A restricted model has a reproducible commitment, but no binary export.
  const binary=motion===null?syntheticModelBytes({...identity,weights}):null;
  const modelSha256=binary?digest(binary):hash(['process-local',identity,weights]);
  const training={clone:fidelity(examples,clone.weights,clone.prior),selected:fidelity(examples,weights,clone.prior)};
  if(development){
    training.calibrated=training.selected;
    if(!rounds[0].selection.advanced)training.selected=null;
  }
  const manifest={schema:1,kind:'refinement-learning-pin',...identity,
    modelId:'frwf2-linear-'+modelSha256,modelSha256,version:POLICY_VERSION,scope:'offline-shadow',
    modelBytes:binary?.length??null,persistentWeights:binary!==null,framework:'node '+process.versions.node,
    baseline:'brain-v1',rollback:'brain-v1',plan,dataset,rounds,audit,
    observations:FEATURES,actions:ACTIONS,budgets:{maxModelBytes:MODEL_BYTES,deadlineMs:DEADLINE_MS},
    training,
    license:motion===null?'Project synthetic evaluation only':'Restricted to the signed-off motion permit',
    status:'IMPLEMENTED, NOT QUALIFIED',promotionAuthorized:false,
    limitations:['No player observations','CPU singles only','Unqualified for live matches']};
  check();
  return {manifest,binary,weights,prior:clone.prior,check};
}

export function trainCandidate(options){
  const {manifest,binary,weights}=train(options);
  weights.fill(0);
  return {manifest,binary};
}

function evaluate({manifest,weights,prior,check}){
  const {plan}=manifest,model=compilePolicy(weights);
  const baseline=[],candidate=[],examples=[],changed=[],regressions=[],replays=[];
  const development=plan.profile==='development',offsets=[];
  let verified=0;
  try{
    for(const pair of plan.holdout)for(const seat of seats){
      check();
      const card=reciprocal(pair,seat);
      if(development&&seat===0)offsets.push(examples.length);
      const before=spar(card,{examples,check}).receipt;
      const {receipt:after,trace}=spar(card,{policies:seatPolicies(model,null,seat),check});
      const different=before.eventsSha256!==after.eventsSha256;
      const issues=after.issues.filter(x=>!before.issues.includes(x));
      if(issues.length)regressions.push({...fixture(card),issues,seat});
      // Verify the first card, first changed trajectory and first new flag
      // from the applied signals. No model weights are loaded on replay.
      if(!verified||different&&!changed.length||issues.length&&regressions.length===1){
        const replay=spar(card,{replay:trace,check}).receipt;
        if(hash(replay)!==hash(after))throw Error('Deterministic study replay mismatch');
        if(manifest.persistentWeights)replays.push({index:candidate.length,trace});
        verified++;
      }
      if(different)changed.push({...fixture(card),seat});
      baseline.push(before);candidate.push(after);
    }
    const {baseline:baselineStats,candidate:candidateStats,fairness,utilityDelta:delta}=
      compareGroup(baseline,candidate,plan.seed);
    const checks={
      observed:changed.length>0&&candidateStats.signalCount>0&&examples.length>0,
      minimumPairCount:delta.pairs>=60,utility:delta.interval95[0]>0,
      repetition:candidateStats.repeatRate<=baselineStats.repeatRate,
      noNewFlags:regressions.length===0,seatFairness:fairness.passed,
      pacing:candidateStats.worstQuietTicks<=baselineStats.worstQuietTicks
    };
    const extra={};
    if(development){
      const groups=offsets.map((start,i)=>examples.slice(start,offsets[i+1]));
      extra.developmentSelection=manifest.rounds[0].selection;
      extra.heldOutPairedImitation=pairedImitation(groups,weights,prior,plan.seed,developmentMethods);
      Object.assign(checks,developmentEvaluationChecks(extra.developmentSelection,extra.heldOutPairedImitation));
    }
    check();
    return {schema:1,kind:'refinement-learning-evaluation',revision:plan.revision,
      planSha256:plan.sha256,modelId:manifest.modelId,modelSha256:manifest.modelSha256,
      deterministicTrainingVerified:true,studyReplaysVerified:verified,replays,
      baseline:baselineStats,candidate:candidateStats,utilityDelta:delta,fairness,
      byVenue:stratify(baseline,candidate,'venue',plan.seed),
      byDifficulty:stratify(baseline,candidate,'difficulty',plan.seed),
      heldOutImitation:fidelity(examples,weights,prior),...extra,
      changedTrajectories:changed.length,firstChanged:changed[0]??null,regressions,
      checks,allStudyChecksPassed:Object.values(checks).every(Boolean),
      receipts:baseline.map((r,i)=>({baseline:r,candidate:candidate[i],slot:i%2})),
      holdoutUsedForTraining:false,reviewRequired:true,promotionAuthorized:false,
      status:'IMPLEMENTED, NOT QUALIFIED'};
  }finally{model.close();}
}

// This is a diagnostic replay, never an ordinary match archive. The private
// registry and caller both pin the evaluation bytes before this function runs.
export function replayStudy(manifest,report){
  if(!manifest.persistentWeights||report.kind!=='refinement-learning-evaluation'||
     report.modelSha256!==manifest.modelSha256||report.planSha256!==manifest.plan.sha256||
     report.revision!==manifest.revision||report.promotionAuthorized!==false||
     !Array.isArray(report.replays)||!report.replays.length||report.replays.length>3||
     report.replays.length!==report.studyReplaysVerified)
    throw Error('Incompatible study replay');
  const indices=new Set();
  for(const {index,trace} of report.replays){
    if(!Number.isSafeInteger(index)||index<0||index>=manifest.plan.holdout.length*2||indices.has(index))
      throw Error('Invalid diagnostic replay index');
    const row=report.receipts[index],seat=index%2;
    const card=reciprocal(manifest.plan.holdout[Math.floor(index/2)],seat);
    if(row?.slot!==seat||!Array.isArray(trace)||hash(trace)!==row.candidate?.traceSha256||
      !trace.every(entry=>entry?.[1]===seat)||
      hash(spar(card).receipt)!==hash(row.baseline)||
      hash(spar(card,{replay:trace}).receipt)!==hash(row.candidate))
      throw Error('Diagnostic replay drift');
    indices.add(index);
  }
  return [...indices];
}

// Reconstruct the whole training run under the same active grant before
// admitting an independent holdout. The CLI reserves each slot once.
export function evaluateCandidate(options,pin,claim){
  const result=train(options);
  try{
    if(hash(result.manifest)!==hash(pin))throw Error('Training pin mismatch');
    if(typeof claim!=='function')throw Error('Holdout reservation required');
    result.check();
    if(claim()!==true)throw Error('Holdout reservation failed');
    result.check();
    return evaluate(result);
  }finally{result.weights.fill(0);}
}
