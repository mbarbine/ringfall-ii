import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readdirSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {FEATURES,MODEL_SIZE,validObservation,compilePolicy} from '../tools/refinement-policy.js';
import {learningPlan} from '../tools/refinement-training.mjs';
import {developmentDecision} from '../tools/refinement-development.mjs';
import {hash,leaguePlan,leagueRunner} from '../tools/renaissance/league.mjs';
import {advantageStore,advantageArguments} from '../tools/renaissance/advantage.mjs';
import {advantagePlan,advantageDecision,verifyPlan,trainAdvantage,evaluateAdvantage,compareAdvantage}
  from '../tools/renaissance/advantage-training.mjs';
import {pairedTrial,trialSpec,localExchange} from '../tools/renaissance/advantage-pair.mjs';
import {fitResidual,fitSpec} from '../tools/renaissance/advantage-fit.mjs';

const revision='a'.repeat(40),pin='b'.repeat(64),slot=0;
const plan=advantagePlan({revision,slot});
const neutral=()=>Array(MODEL_SIZE).fill(0);
const snapshots={champion:neutral(),historical:neutral(),clone:neutral()};
const x=FEATURES.map((_,i)=>i?0:127);

test('advantage CLI requires a separate plan, a matching pin for evaluation, and an explicit gate',()=>{
  const common=['--registry','/unused','--action'];
  const stamp=['--slot','1970-01-01T00:00:00Z'];
  const planning=[...common,'plan',...stamp];
  const training=[...common,'train',...stamp,'--plan',plan.sha256];
  const evaluation=[...common,'evaluate','--pin',pin,'--gate'];
  const replay=[...common,'replay','--pin',pin,'--report',pin];
  assert.equal(advantageArguments(planning).slot,0);
  assert.equal(advantageArguments(training).plan,plan.sha256);
  assert.equal(advantageArguments(evaluation).gate,true);
  assert.equal(advantageArguments(replay).report,pin);
  for(const bad of [[...common,'train',...stamp],[...common,'promote'],[...planning,...stamp],
    [...planning,'--permit','local'],[...training,'--motion','x'],[...training,'--weights','x'],
    [...training,'--profile','study'],[...training,'--input','receipt'],
    evaluation.slice(0,-1),[...evaluation,...stamp],[...evaluation,'--provider','remote'],
    [...replay,'--gate'],[...common,'plan','--slot','1970-01-01T03:00:00Z']])
    assert.throws(()=>advantageArguments(bad));
});

test('the frozen schedule partitions complete encounters, separates rosters and uses new seed ranges',()=>{
  for(const slot of [0,21600000,43*21600000]){
    const p=advantagePlan({revision,slot});
    verifyPlan(p,revision,p.sha256);
    const {teachers,curriculum,validation}=p.development;
    const training=[...teachers,...curriculum.flat()],evaluation=[...p.holdout.primary,...p.holdout.population];
    const key=c=>c.ids.toSorted().join('/');
    const trained=new Set(training.map(key));
    assert.equal(trained.size,45);
    assert.equal(new Set(validation.map(key)).size,60);
    assert.ok(validation.every(c=>!trained.has(key(c))));
    assert.ok([...training,...validation].every(c=>c.ids.every(id=>p.developmentIds.includes(id))));
    assert.ok(evaluation.every(c=>c.ids.every(id=>!p.developmentIds.includes(id))));
    const seeds=new Set([...training,...validation,...evaluation].map(c=>c.seed));
    assert.equal(seeds.size,270);
    const {development:d,holdout:h}=leaguePlan({revision,slot});
    assert.ok([...d.teachers,...d.curriculum.flat(),...d.validation,...h.primary,...h.population]
      .every(c=>!seeds.has(c.seed)));
    for(const profile of ['pilot','study','development']){
      const other=learningPlan({revision,slot,profile});
      assert.ok([...other.teachers,...other.league,...other.audit,...other.holdout].every(c=>!seeds.has(c.seed)));
    }
    for(const stage of curriculum){
      assert.equal(stage.length,15);
      assert.equal(new Set(stage.map(c=>c.venue)).size,5);
      assert.equal(new Set(stage.map(c=>c.offset)).size,5);
      for(const axis of trialSpec.axes)assert.ok(stage.filter(c=>c.axis===axis).length>=7);
      for(const rival of ['brain-v1','clinch','kicks','champion'])
        assert.equal(stage.filter(c=>c.rival===rival).length,3);
      assert.ok(!stage.some(c=>c.rival==='responsive'));
    }
    assert.equal(4*curriculum.flat().length,p.bounds.pairedArms);
    assert.equal(2*teachers.length+p.bounds.pairedArms+4*validation.length,p.bounds.development);
    assert.equal(4*evaluation.length,p.bounds.holdout);
  }
});

test('a fresh private directory pins one plan and shares the one-use seed reservation',t=>{
  const dir=mkdtempSync(join(tmpdir(),'frwf-advantage-test-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const store=advantageStore(dir);
  assert.throws(()=>store.planned(revision,slot,plan.sha256));
  assert.deepEqual(store.precommit(revision,slot),plan);
  assert.deepEqual(store.precommit(revision,slot),plan);
  assert.deepEqual(store.planned(revision,slot,plan.sha256),plan);
  assert.throws(()=>store.precommit('c'.repeat(40),slot),/Conflicting/);
  assert.throws(()=>store.planned(revision,slot,pin),/digest/);
  assert.throws(()=>store.load('../other',revision));
  assert.throws(()=>store.commit({promotionAuthorized:true},revision));
  const [file]=readdirSync(dir);
  assert.equal(file,'advantage-plan-'+plan.seed+'.json');
  writeFileSync(join(dir,file),JSON.stringify({...plan,decision:'changed'}));
  assert.throws(()=>store.planned(revision,slot,plan.sha256),/precommitment/);
  store.registry.claim(pin,leaguePlan({revision,slot}));
  assert.throws(()=>store.available(plan),/consumed/);
  assert.throws(()=>store.registry.claim(pin,plan),/EEXIST/);
});

test('tampered fixtures and optimizer options fail before any claim or training can start',()=>{
  const tampered=structuredClone(plan);
  tampered.development.validation[0].seed=tampered.development.teachers[0].seed;
  const {sha256:ignored,...body}=tampered;
  tampered.sha256=hash(body);
  assert.throws(()=>trainAdvantage(tampered,tampered.sha256),/precommitment/);
  assert.throws(()=>trainAdvantage(plan,pin),/precommitment/);
  assert.throws(()=>verifyPlan({...plan,fit:{...fitSpec,maxChange:127}},revision,plan.sha256));
  let claims=0;
  assert.throws(()=>evaluateAdvantage(tampered,pin,()=>++claims),/precommitment/);
  assert.throws(()=>evaluateAdvantage(plan,pin,null),/reservation/);
  assert.equal(claims,0);
});

test('local utility carries previous contact over the fork and counts both seats and empty windows',()=>{
  const hit=(t,seat,move)=>({t,seat,move,outcome:'hit'});
  const prior=hit(1,0,'a'),first=hit(3,0,'a');
  const repeated=localExchange([prior,first,hit(20,0,'a')],3,30);
  const varied=localExchange([prior,first,hit(20,1,'b'),hit(31,1,'c')],3,30);
  assert.equal(repeated.repeats,2);
  assert.equal(varied.repeats,1);
  assert.deepEqual(varied.hits,[1,1]);
  assert.ok(varied.score>repeated.score);
  assert.equal(localExchange([],4,33).score,0);
  assert.equal(localExchange([{t:6,type:'grip'}],4,33).quiet,27);
  assert.throws(()=>localExchange([hit(6,2,'x')],4,33));
  assert.throws(()=>localExchange([],1,trialSpec.horizon+1));
});

// Mathematical examples exercise sign, saturation and abstention. These
// hand-constructed rows never enter a simulation receipt or study registry.
function examples(axis,effect){
  return Array.from({length:12},(_,i)=>({seat:i%2,seed:1+Math.floor(i/2),axis,
    offset:0,rival:'brain-v1',effect,fork:{x}}));
}
test('ridge learns both signs on both tactical axes without changing the other coordinate',()=>{
  const prior=[.33,.33,.34];
  for(const [axis,index] of [['kick',0],['grip',1]])for(const sign of [-1,1]){
    const trials=examples(axis,sign*.25),anchor=neutral();
    const label=sign<0?0:index+1;
    const first=fitResidual(anchor,prior,[{x,label}],trials);
    const second=fitResidual(anchor,prior,[{x,label}],trials);
    assert.deepEqual(first,second);
    const model=compilePolicy(first.weights);
    assert.ok(sign*model.infer(x)[index]>0);
    assert.equal(model.infer(x)[1-index],0);
    model.close();
    assert.ok(first.fit.scale>0);
    assert.ok(first.weights.every(w=>Number.isInteger(w)&&Math.abs(w)<=fitSpec.maxChange));
    assert.deepEqual(anchor,neutral());
    assert.equal(first.fit.pairs,6);
  }
});

test('opposite effects can cancel in the pooled mean while teaching different responses by context',()=>{
  const feature=FEATURES.indexOf('last-strike');
  const trials=examples('kick',0).map(row=>{
    const sign=row.seed%2?1:-1,context=[...x];
    context[feature]=sign*127;
    return {...row,effect:sign*.25,fork:{x:context}};
  });
  assert.equal(trials.reduce((s,r)=>s+r.effect,0),0);
  const teachers=trials.map(r=>({x:r.fork.x,label:r.effect>0?1:0}));
  const {weights,fit}=fitResidual(neutral(),[.4,.4,.2],teachers,trials);
  const model=compilePolicy(weights);
  try{
    assert.ok(fit.scale>0);
    assert.ok(trials.every(r=>model.infer(r.fork.x)[0]*r.effect>0));
    assert.equal(model.infer(x)[0],0);
    const {settings,chosen,zeroMse}=fit.calibration;
    assert.ok(settings[chosen].mse<zeroMse);
  }finally{model.close();}
});

test('inert treatments, bad predictions, duplicate seeds and missing reciprocal seats cannot buy a step',()=>{
  const teacher=[{x,label:0}],prior=[.4,.3,.3],anchor=neutral();
  const rows=examples('kick',0).map(r=>({...r,fork:null}));
  assert.equal(fitResidual(anchor,prior,teacher,rows).fit.scale,0);
  assert.equal(fitResidual(anchor,prior,teacher,examples('kick',.25)).fit.scale,0);
  assert.throws(()=>fitResidual(anchor,prior,teacher,rows.slice(1)));
  assert.throws(()=>fitResidual(anchor,prior,teacher,[...rows,...rows]));
  rows[0].effect=1;
  assert.throws(()=>fitResidual(anchor,prior,teacher,rows));
});

test('a policy can never advance on training alone or recover from an earlier rejection',()=>{
  const selection=developmentDecision({
    candidate:{bouts:120,signalCount:10,repeatRate:.1,worstQuietTicks:300},
    baseline:{bouts:120,repeatRate:.1,worstQuietTicks:300},
    utilityDelta:{pairs:60,interval95:[.01,.02]},newFlags:0,changedTrajectories:1,
    fairness:{passed:true},imitation:{samples:60,missingPairs:0,nll:1,priorNll:1.1,
      priorGain:{pairs:60,interval95:[.01,.2]}}
  });
  const fit={scale:1,changedCoefficients:2,candidates:[{scale:1,eligible:true,changed:2,alignment:.1}]};
  const training={rounds:[{fit}],byAxis:{kick:{directWithEffect:1},grip:{directWithEffect:1}}};
  const influence={reads:10,changed:4};
  const positive=advantageDecision(selection,training,influence);
  assert.equal(positive.advanced,true);
  assert.equal(positive.promotionAuthorized,false);
  for(const rejected of [{...selection,advanced:false},{...selection,checks:{utility:false}}])
    assert.equal(advantageDecision(rejected,training,influence).selected,'brain-v1');
  assert.equal(advantageDecision(selection,training,{reads:10,changed:0}).advanced,false);
  fit.changedCoefficients=0;
  assert.equal(advantageDecision(selection,training,influence).selected,'brain-v1');
  fit.changedCoefficients=2;
  training.byAxis.grip.directWithEffect=0;
  assert.equal(advantageDecision(selection,training,influence).pinnedRole,'rejected-diagnostic-only');
});

test('read-only anchor diagnostics count only consumed signals and use no additional bouts',()=>{
  const fixtures=plan.development.teachers.slice(0,2).map(c=>({...c,rival:'brain-v1'}));
  const budget=leagueRunner(8,performance.now()+120000),proposal=neutral();
  proposal[0]=-32;
  proposal[FEATURES.length]=32;
  const validation=compareAdvantage(fixtures,proposal,neutral(),[.34,.33,.33],budget.run);
  const {reads,changed,byAxis}=validation.influence;
  assert.equal(budget.count(),8);
  assert.equal(reads,validation.candidate.signalCount);
  assert.ok(reads>0);
  assert.equal(changed,reads);
  assert.equal(byAxis.kick.absoluteShift,32*reads);
  assert.equal(byAxis.kick.proposalAtLimit,reads);
  assert.equal(byAxis.kick.anchorAtLimit,0);
  assert.equal(byAxis.grip.changed,0);
  assert.equal(validation.selection.advanced,false);
});

test('real reciprocal development branches reproduce, use one legal coordinate and stop at the common horizon',()=>{
  const trials=[],fixtures=plan.development.curriculum[0].slice(0,3);
  for(const [fixture,card] of fixtures.entries())for(const seat of [0,1]){
    const result=pairedTrial(card,seat,snapshots);
    // Repeat one inert and one direct witness from independent fresh starts.
    if(seat===0&&fixture>0)assert.deepEqual(pairedTrial(card,seat,snapshots),result);
    trials.push(result);
    const {fork,ticks,reads,receipts}=result;
    if(!fork){
      assert.equal(receipts[0].stateSha256,receipts[1].stateSha256);
      assert.equal(result.effect,0);
      continue;
    }
    assert.ok(reads>0&&fork.tick>card.offset);
    assert.ok(fork.tick<=card.offset+trialSpec.wait);
    assert.ok(validObservation(fork.x));
    assert.ok(fork.x[FEATURES.indexOf('distance')]<=trialSpec.distanceQ);
    const i=trialSpec.axes.indexOf(card.axis);
    assert.deepEqual(fork.signals.map(s=>s[i]),[-trialSpec.limits[i],trialSpec.limits[i]]);
    assert.equal(fork.signals[0][1-i],fork.signals[1][1-i]);
    assert.ok(receipts.every(r=>r.delayTicks>0&&r.window.score>=0&&r.window.score<=1));
    assert.ok(receipts.some(r=>r.terminal)||ticks===fork.tick+trialSpec.horizon-1);
    assert.equal(result.effect,Math.round((receipts[1].window.score-receipts[0].window.score)*1e6)/1e6);
  }
  assert.ok(trials.some(row=>row.reads>0&&row.fork===null));
  assert.ok(trials.some(row=>row.fork&&!row.fork.direct));
  assert.ok(trials.some(row=>row.fork?.direct&&row.effect!==0));
  const card=plan.development.curriculum[0][0];
  assert.throws(()=>pairedTrial({...card,rival:'responsive'},0,snapshots));
  assert.throws(()=>pairedTrial({...card,axis:'speed'},1,snapshots));
  let checks=0;
  assert.throws(()=>pairedTrial(card,0,snapshots,()=>{if(++checks===2)throw Error('budget');}),/budget/);
});
