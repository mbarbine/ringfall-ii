import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {learningArguments} from '../tools/refinement-learning.mjs';
import {learningRegistry} from '../tools/refinement-registry.mjs';
import {studyArguments,studyBudget,openStudyQueue} from '../tools/refinement-study-queue.mjs';
import {compilePolicy,FEATURES} from '../tools/refinement-policy.js';
import {learningPlan,fitImitation,fidelity,pairedEstimate,trainCandidate} from '../tools/refinement-training.mjs';
import {crossFitDevelopment,pairedImitation,developmentDecision,imitationImproved,
  trainDevelopment,developmentEvaluationChecks} from '../tools/refinement-development.mjs';
import {spar} from '../tools/refinement-sparring.mjs';

const options={revision:'a'.repeat(40),slot:0,profile:'development'};
const methods={fitImitation,fidelity,pairedEstimate};
const encounter=row=>row.ids.toSorted().join('/');
const plan=learningPlan(options);
const example=label=>({label,x:FEATURES.map((_,i)=>[127,[-127,127,0][label],label===2?127:0][i]??0)});
const groups=()=>plan.teachers.map(card=>({...card,rows:[0,1,2,0,1,2].map(example)}));

test('development is opt-in and synthetic-only, earlier study plan bytes are unchanged',()=>{
  const revision='69ffbc489ea82b532b57873acfe2b21f26421011';
  assert.equal(learningPlan({revision,slot:Date.parse('2026-12-30T18:00:00Z'),profile:'study'}).sha256,
    'ce905624c26fb4694d7840810bd8541c407e861b097b60ded437576154a393d2');
  assert.deepEqual(learningPlan({revision,slot:0}),learningPlan({revision,slot:0,profile:'pilot'}));
  const args=['--registry','/unused','--slot','1970-01-01T00:00:00Z','--profile','development'];
  assert.equal(learningArguments([...args,'--action','train']).profile,'development');
  assert.equal(studyArguments([...args,'--action','enqueue']).profile,'development');
  assert.throws(()=>learningArguments([...args,'--action','train','--motion','file','--permit','grant']),/synthetic/);
  assert.throws(()=>trainCandidate({...options,motion:{}}),/synthetic/);
});

test('every development matchup occurs once across teaching and validation and never in the holdout',()=>{
  for(const slot of [0,21600000,13*21600000,77*21600000]){
    const p=learningPlan({...options,slot});
    const cards=[...p.teachers,...p.league];
    assert.deepEqual(p,learningPlan(p));
    assert.equal(new Set(cards.map(encounter)).size,105);
    assert.equal(new Set([...cards,...p.audit,...p.holdout].map(c=>c.seed)).size,200);
    assert.ok([...cards,...p.audit].every(c=>c.ids.every(id=>p.developmentIds.includes(id))));
    assert.ok(p.holdout.every(c=>c.ids.every(id=>!p.developmentIds.includes(id))));
    for(let i=0;i<cards.length;i+=15){
      const block=cards.slice(i,i+15);
      assert.equal(new Set(block.map(c=>c.venue+'/'+c.difficulty)).size,15);
      for(const id of p.developmentIds)assert.equal(block.filter(c=>c.ids.includes(id)).length,2);
    }
    const old=learningPlan({...options,slot,profile:'study'});
    assert.ok(p.holdout.every(c=>!old.holdout.some(o=>o.seed===c.seed)));
    assert.equal(2*p.teachers.length+6*p.league.length+12*p.audit.length,studyBudget.maxBouts);
  }
});

test('queue and one-use seed reservations exclude every profile even when revisions differ',t=>{
  const dir=mkdtempSync(join(tmpdir(),'frwf-development-test-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const queue=openStudyQueue(dir,{now:()=>0});
  try{
    const job=queue.enqueue(options);
    assert.equal(job.boutsPerAttempt,510);
    assert.equal(job.holdoutRun,false);
    assert.equal(job.id,plan.sha256);
    assert.throws(()=>queue.enqueue({...options,profile:'study'}),/assigned/);
  }finally{queue.close();}
  const registry=learningRegistry(dir);
  registry.claim('1'.repeat(64),plan);
  for(const profile of ['development','study','pilot']){
    const other=learningPlan({...options,revision:'b'.repeat(40),profile});
    assert.throws(()=>registry.claim('2'.repeat(64),other),/EEXIST/);
  }
});

test('cross-fit keeps both seat orders together and estimates priors from the training partition alone',()=>{
  const data=groups(),owners=new Map(data.flatMap(g=>g.rows.map(row=>[row,g.seed])));
  const fitted=[];
  const source=crossFitDevelopment(data,plan.seed,{...methods,fitImitation(rows){
    fitted.push(new Set(rows.map(row=>owners.get(row))));
    return fitImitation(rows);
  }});
  const {crossFit,weights}=source;
  assert.deepEqual(source,crossFitDevelopment(data,plan.seed,methods));
  assert.equal(fitted.length,4);
  assert.equal(fitted[3].size,45);
  assert.equal(new Set(crossFit.partitions.flatMap(p=>p.validationSeeds)).size,45);
  for(const {fold,validationSeeds,trainingPairs} of crossFit.partitions){
    assert.equal(fitted[fold].size,trainingPairs);
    assert.equal(trainingPairs,30);
    assert.equal(validationSeeds.length,15);
    assert.ok(validationSeeds.every(seed=>!fitted[fold].has(seed)));
  }
  assert.equal(crossFit.candidates.length,9);
  assert.equal(crossFit.chosen,crossFit.candidates.findIndex(c=>c.eligible));
  assert.ok(crossFit.candidates.every(c=>c.temperature>=.8&&c.temperature<=1.25&&
    c.shrinkage>=.5&&c.shrinkage<=1&&c.priorGain.pairs===45));
  assert.ok(imitationImproved(crossFit.candidates[crossFit.chosen],45));
  assert.ok(weights.every(w=>Number.isInteger(w)&&Math.abs(w)<=127));
  const repeated=groups();
  repeated[1].ids=repeated[0].ids.toReversed();
  assert.throws(()=>crossFitDevelopment(repeated,plan.seed,methods),/overlap/);
  const bad=groups();
  bad[4].rows=[];
  assert.throws(()=>crossFitDevelopment(bad,plan.seed,methods),/starts/);
  const league=structuredClone(plan.league);
  league[2].seed=data[2].seed;
  assert.throws(()=>trainDevelopment({groups:data,league,seed:plan.seed},methods),/overlap/);
});

test('many starts from one encounter cannot manufacture paired confidence',()=>{
  const {weights,clone}=crossFitDevelopment(groups(),plan.seed,methods);
  const concentrated=[Array.from({length:100},()=>example(0)),[{...example(0),label:2}]];
  const assessment=pairedImitation(concentrated,weights,clone.prior,plan.seed,methods);
  assert.equal(assessment.samples,101);
  assert.equal(assessment.priorGain.pairs,2);
  assert.ok(assessment.nll<assessment.priorNll);
  assert.equal(imitationImproved(assessment,2),false);
  const empty=pairedImitation([...concentrated,[]],weights,clone.prior,plan.seed,methods);
  assert.equal(empty.missingPairs,1);
  assert.equal(imitationImproved(empty,2),false);
});

test('inconclusive utility, imitation, missing effects or quality defects retain brain-v1',()=>{
  const baseline={bouts:120,repeatRate:.01,worstQuietTicks:300,signalCount:0};
  const gain={pairs:60,mean:.01,interval95:[.001,.019]};
  const imitation={samples:400,missingPairs:0,nll:.9,priorNll:1,priorGain:gain};
  const good={baseline,candidate:{...baseline,signalCount:50},fairness:{passed:true},
    utilityDelta:gain,newFlags:0,changedTrajectories:1,imitation};
  const passed=developmentDecision(good);
  assert.equal(passed.advanced,true);
  assert.equal(passed.authority,'brain-v1');
  assert.equal(passed.promotionAuthorized,false);
  for(const patch of [{newFlags:1},{changedTrajectories:0},{candidate:baseline},
    {candidate:{...good.candidate,repeatRate:.011}},{candidate:{...good.candidate,worstQuietTicks:301}},
    {imitation:{...imitation,nll:1}},{imitation:{...imitation,priorGain:{...gain,interval95:[-.01,.03]}}},
    {utilityDelta:{...gain,pairs:59}},{utilityDelta:{...gain,interval95:[0,.03]}},{fairness:{passed:false}}]){
    const decision=developmentDecision({...good,...patch});
    assert.equal(decision.advanced,false);
    assert.equal(decision.selected,'brain-v1');
    assert.equal(decision.pinnedRole,'rejected-diagnostic-only');
  }
});

test('a calibrated probe on a development card replays through the actual sampler from signals alone',()=>{
  const {weights}=crossFitDevelopment(groups(),plan.seed,methods);
  const card=plan.league[0],policy=compilePolicy(weights);
  let outcome;
  try{outcome=spar(card,{policies:[policy,null]});}
  finally{policy.close();}
  assert.ok(outcome.trace.length>0);
  assert.deepEqual(spar(card,{replay:outcome.trace}),outcome);
});

test('a favorable independent diagnostic cannot reverse a prior rejection or clear a missing encounter',()=>{
  const diagnostic={samples:900,nll:.91,priorNll:.96,missingPairs:0,
    priorGain:{pairs:90,interval95:[.01,.07]}};
  const rejected=Object.freeze({advanced:false,selected:'brain-v1',pinnedRole:'rejected-diagnostic-only',
    checks:{utility:false,imitation:true}});
  assert.deepEqual(developmentEvaluationChecks(rejected,diagnostic),{developmentSelection:false,imitation:true});
  const advanced={advanced:true,selected:'calibrated',pinnedRole:'independent-evaluation',
    checks:{utility:true,imitation:true}};
  assert.deepEqual(developmentEvaluationChecks(advanced,diagnostic),{developmentSelection:true,imitation:true});
  for(const override of [{missingPairs:1},{nll:null},{priorNll:NaN},
    {priorGain:{pairs:89,interval95:[.01,.07]}},{priorGain:{pairs:90,interval95:[-.01,.07]}}])
    assert.equal(developmentEvaluationChecks(advanced,{...diagnostic,...override}).imitation,false);
});
