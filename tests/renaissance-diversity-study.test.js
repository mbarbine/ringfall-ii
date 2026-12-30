import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readdirSync,rmSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {FEATURES,MODEL_SIZE,compilePolicy} from '../tools/refinement-policy.js';
import {leaguePlan,leagueRunner} from '../tools/renaissance/league.mjs';
import {advantagePlan,compareAdvantage} from '../tools/renaissance/advantage-training.mjs';
import {pairedTrial} from '../tools/renaissance/advantage-pair.mjs';
import {directCredit,contract,fitDiversity} from '../tools/renaissance/diversity-learning.mjs';
import {diversityPlan,diversityStore,withStartCounts} from '../tools/renaissance/diversity-study.mjs';

const revision='a'.repeat(40),slot=0,plan=diversityPlan({revision,slot});
const zero=()=>Array(MODEL_SIZE).fill(0);
const observation=last=>FEATURES.map(name=>name==='bias'?127:name==='last-strike'?last:0);
const all=({development:d,holdout:h})=>[...d.teachers,...d.curriculum.flat(),...d.validation,...h.primary,...h.population];

test('the diversity plan freezes the existing qualification workload and new non-overlapping ranges',()=>{
  const seeds=new Set(all(plan).map(c=>c.seed));
  assert.equal(seeds.size,270);
  assert.deepEqual(diversityPlan(plan),plan);
  for(const previous of [leaguePlan(plan),advantagePlan(plan)]){
    assert.ok(all(previous).every(c=>!seeds.has(c.seed)));
    assert.deepEqual(previous.developmentIds,plan.developmentIds);
    assert.deepEqual(previous.holdoutIds,plan.holdoutIds);
  }
  const {teachers,curriculum,validation}=plan.development;
  const key=c=>c.ids.toSorted().join('/');
  const training=new Set([...teachers,...curriculum.flat()].map(key));
  assert.equal(training.size,45);
  assert.ok(validation.every(c=>!training.has(key(c))));
  assert.equal(teachers.length*2+curriculum.flat().length*4+validation.length*4,510);
  assert.equal(2*plan.bounds.development+plan.bounds.holdout+2*plan.bounds.replay,1532);
});

test('an isolated namespace rejects a modified precommitment and consumed seed block',t=>{
  const dir=mkdtempSync(join(tmpdir(),'frwf-diversity-fixture-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const store=diversityStore(dir,revision);
  assert.throws(()=>store.plan(slot,plan.sha256));
  assert.deepEqual(store.plan(slot),plan);
  assert.deepEqual(store.plan(slot,plan.sha256),plan);
  assert.throws(()=>store.plan(slot,advantagePlan(plan).sha256));
  assert.throws(()=>store.load('../other'));
  assert.throws(()=>store.save({plan,promotionAuthorized:true}));
  const [file]=readdirSync(dir);
  writeFileSync(join(dir,file),JSON.stringify({...plan,decision:'edited'}));
  assert.throws(()=>store.plan(slot,plan.sha256),/mismatch/);
  store.registry.claim('c'.repeat(64),plan);
  assert.throws(()=>store.available(plan),/consumed/);
});

// Directly constructed mathematical inputs. No identities, study artifacts
// or evaluation outcomes are supplied to these unit checks.
function fixture(i){
  const seed=1+Math.floor(i/2),last=seed%2?127:-127;
  const a={hits:[1,1],blocks:0,score:.75,repeats:0,attempts:2,distinct:2,quiet:60};
  const b={...a,score:.5,repeats:1,distinct:1,quiet:160};
  return {seed,seat:i%2,axis:'kick',rival:'brain-v1',ticks:240,offset:0,reads:2,
    fork:{x:observation(last),starts:['punch','kick'],direct:true,tick:1},
    receipts:(last===127?[a,b]:[b,a]).map(window=>({window}))};
}

test('only accepted contrasts with resolved contact get credit, including measured repeat and gap costs',()=>{
  const trial=fixture(0),baseline=directCredit(trial).effect;
  assert.ok(baseline<0);
  assert.ok(directCredit(fixture(2)).effect>0);
  for(const [key,v] of [['repeats',0],['quiet',60]]){
    const adjusted=fixture(0);
    adjusted.receipts[1].window[key]=v;
    assert.ok(directCredit(adjusted).effect>baseline);
  }
  assert.equal(directCredit({...trial,fork:null}).effect,0);
  assert.equal(directCredit({...trial,fork:{...trial.fork,direct:false}}).fork,null);
  for(const r of trial.receipts)r.window.hits=[0,0];
  assert.equal(directCredit(trial).fork,null);
});

test('decreasing grip pressure can leave kick intact while respecting the signed trust region',()=>{
  const anchor=zero();
  anchor[2*FEATURES.length]=-64;
  const adjusted=contract(anchor,anchor,1,.625),x=observation(0);
  const a=compilePolicy(anchor),b=compilePolicy(adjusted);
  try{
    assert.deepEqual(a.infer(x),[0,-24]);
    assert.ok(Math.abs(b.infer(x)[1])<24);
    assert.equal(b.infer(x)[0],0);
    assert.ok(adjusted.every((v,i)=>Number.isInteger(v)&&Math.abs(v-anchor[i])<=16));
  }finally{a.close();b.close();}
  assert.throws(()=>contract(anchor,anchor,.33,.33));
});

test('a learned directional response must survive quantization and beat the equally attenuated control',()=>{
  const trials=Array.from({length:12},(_,i)=>fixture(i));
  const examples=trials.map(r=>({x:r.fork.x,label:r.seed%2?0:1}));
  const result=fitDiversity(zero(),[.4,.4,.2],examples,trials);
  assert.deepEqual(result,fitDiversity(zero(),[.4,.4,.2],examples,trials));
  const [winner]=result.fit.candidates;
  assert.ok(winner.eligible&&winner.alignment>0&&winner.overall.alignment>0);
  assert.equal(result.fit.evaluated,25);
  assert.equal(result.byAxis.kick.directWithEffect,12);
  const model=compilePolicy(result.weights);
  try{
    assert.ok(model.infer(observation(127))[0]<0);
    assert.ok(model.infer(observation(-127))[0]>0);
  }finally{model.close();}
  const inert=fitDiversity(zero(),[.4,.4,.2],examples,trials.map(t=>({...t,fork:null})));
  assert.equal(inert.fit.changedCoefficients,0);
  assert.equal(inert.fit.scale,0);
});

test('real development starts and reactions are counted independently of consumed bias and add no bouts',()=>{
  const fixtures=plan.development.teachers.slice(0,2).map(c=>({...c,rival:'brain-v1'}));
  const budget=leagueRunner(8,performance.now()+120000),proposal=zero();
  proposal[0]=-12;
  proposal[FEATURES.length]=12;
  const result=withStartCounts(budget.run,run=>compareAdvantage(fixtures,proposal,zero(),[.4,.4,.2],run));
  assert.equal(budget.count(),8);
  assert.equal(result.influence.reads,result.candidate.signalCount);
  for(const side of ['baseline','candidate']){
    const r=result.actions[side];
    assert.ok(r.heroReads>=r.heroStarts&&r.heroStarts>0);
    assert.ok(r.families.reduce((a,b)=>a+b,0)>=r.heroStarts);
  }
  assert.equal(result.selection.advanced,false);
  const card=plan.development.curriculum[0][0],snapshots={champion:zero()};
  for(const seat of [0,1]){
    const observed=pairedTrial(card,seat,snapshots),sample=directCredit(observed);
    assert.ok(Math.abs(sample.effect)<=1);
    if(!observed.fork?.direct)assert.equal(sample.fork,null);
  }
});
