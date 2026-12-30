import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {FEATURES} from '../tools/refinement-policy.js';
import {spar} from '../tools/refinement-sparring.mjs';
import {leagueRunner,mirrored,policies,hash} from '../tools/renaissance/league.mjs';
import {diversityPlan} from '../tools/renaissance/diversity-study.mjs';
import {options,spec,actor,fitHierarchy,predict,loss} from '../tools/renaissance/tactics-policy.mjs';
import {episode,credit,probePanel} from '../tools/renaissance/tactics-panel.mjs';
import {assess,selectTactics} from '../tools/renaissance/tactics-evaluate.mjs';
import {tacticsPlan,tacticsStore,verifyTacticsPlan} from '../tools/renaissance/tactics-study.mjs';

const revision='a'.repeat(40),slot=0,plan=tacticsPlan({revision,slot});
const input=values=>FEATURES.map(k=>k==='bias'?127:values[k]??0);
const head=(name,value)=>Array.from({length:FEATURES.length+spec.interactions.length},
  (_,i)=>FEATURES[i]===name?value:0);
// Isolated numerical witnesses only. No external datasets or pins are read.
const witness={p:[.4,.4,.2],q:[.5,.5,.5],tie:head('stamina',-80),kick:head('preferred-strike',80),
  response:[head('closing',-100),head('closing',100),head('quiet',100)],
  calibration:{imitation:1,outcome:1,feedback:1}};

test('the plan freezes 30 teaching, 15 probe and 60 validation matchups with independent fixtures',()=>{
  const {teachers,exploration}=plan.training,all=[...teachers,...plan.panel,...plan.validation];
  const key=c=>c.ids.toSorted().join('/');
  assert.equal(new Set(all.map(key)).size,105);
  assert.deepEqual(teachers.map(key),exploration.map(key));
  assert.ok(all.every(c=>c.ids.every(id=>plan.developmentIds.includes(id))));
  const independent=[...plan.holdout.primary,...plan.holdout.population];
  assert.ok(independent.every(c=>c.ids.every(id=>!plan.developmentIds.includes(id))));
  const seeds=new Set([...all,...exploration,...independent].map(c=>c.seed));
  assert.equal(seeds.size,255);
  const {development:d,holdout:h}=diversityPlan(plan);
  assert.ok([...d.teachers,...d.curriculum.flat(),...d.validation,...h.primary,...h.population]
    .every(c=>!seeds.has(c.seed)));
  assert.equal(teachers.length*6+plan.panel.length*6+plan.validation.length*4,510);
  assert.equal(plan.bounds.holdout+2*plan.bounds.development+2*plan.bounds.replay,1532);
  const altered=structuredClone(plan);
  altered.training.teachers[0].seed=plan.validation[0].seed;
  const {sha256:ignored,...body}=altered;
  altered.sha256=hash(body);
  assert.throws(()=>verifyTacticsPlan(altered,revision,altered.sha256),/Changed/);
});

test('private tactical plan refuses cross-slot substitution and shares one-use reservations',t=>{
  const dir=mkdtempSync(join(tmpdir(),'frwf-tactics-fixture-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const store=tacticsStore(dir,revision);
  assert.throws(()=>store.plan(slot,plan.sha256));
  assert.deepEqual(store.plan(slot),plan);
  assert.deepEqual(store.plan(slot,plan.sha256),plan);
  assert.throws(()=>store.load('../other'));
  assert.throws(()=>store.save({plan,promotionAuthorized:true}));
  const other=tacticsPlan({revision,slot:21600000});
  writeFileSync(join(dir,'tactics-plan-'+plan.seed+'.json'),JSON.stringify(other));
  assert.throws(()=>store.plan(slot,other.sha256));
  assert.throws(()=>store.plan(slot,plan.sha256));
  store.registry.claim('b'.repeat(64),plan);
  assert.throws(()=>store.available(plan),/consumed/);
});

test('hierarchy can defer, prefer a tie, or choose a strike in response to predicted contact',()=>{
  const quiet=input({}),closing=input({closing:127});
  assert.equal(actor(witness).infer(quiet),null);
  assert.equal(predict(witness,input({stamina:-127})).option,3);
  assert.equal(actor(witness,false).infer(closing),null);
  assert.ok(actor(witness).infer(closing)[0]>0);
  assert.ok(actor(witness).infer(input({closing:-127}))[0]<0);
  assert.equal(actor(witness).infer(input({distance:100,closing:127})),null);
  assert.throws(()=>predict(witness,[127]));
  for(const pair of options.slice(1)){
    assert.ok(pair.every(Number.isInteger));
    assert.ok(Math.abs(pair[0])<=32&&Math.abs(pair[1])<=24);
  }
});

test('only the first follow-up contact by the same actor can earn timely nonrepeating credit',()=>{
  const first={tick:3,success:0},second={tick:4,success:0};
  const pending=[first,second],previous=['jab',null];
  credit(pending,previous,{t:4,slot:0,type:'grip'});
  credit(pending,previous,{t:7,attacker:0,move:'jab',outcome:'hit'});
  credit(pending,previous,{t:10,attacker:0,move:'cross',outcome:'hit'});
  assert.equal(first.contactAt,7);
  assert.equal(first.success,0);
  credit(pending,previous,{t:124,slot:0,attacker:1,move:'kick',outcome:'block'});
  assert.equal(second.success,1);
  const late={tick:5,success:0};
  credit([late,null],previous,{t:126,slot:0,move:'kick',outcome:'hit'});
  assert.equal(late.success,0);
  assert.equal(late.contactAt,undefined);
});

test('the learned response and conditional family heads cross-fit whole groups reproducibly',()=>{
  const native=[];
  for(const label of [0,1,2])for(const closing of [-127,127]){
    const x=input({closing,stamina:label===2?-127:127,'preferred-strike':[-127,127,0][label]});
    native.push({x,label,success:Number((closing>0)===(label===1))});
  }
  const groups=Array.from({length:30},(_,i)=>({key:String(i),native,explored:native}));
  const result=fitHierarchy(groups);
  assert.deepEqual(fitHierarchy(groups),result);
  assert.equal(new Set(result.fit.folds.flatMap(f=>f.held)).size,30);
  assert.equal(result.fit.scores.length,27);
  assert.ok(result.fit.bytes<=spec.maxBytes);
  const score=loss(native,result.model);
  assert.ok(score.nll<score.priorNll&&score.contact<score.priorContact&&score.joint<score.priorJoint);
  assert.throws(()=>fitHierarchy([...groups.slice(1),groups[1]]));
  assert.throws(()=>loss([{x:input({}),label:9}],result.model));
  assert.throws(()=>fitHierarchy(groups,()=>{throw Error('deadline');}),/deadline/);
});

test('instrumented synthetic choices reproduce canonical sparring and keep control arms separate',()=>{
  const card=plan.training.teachers[0];
  const panel=probePanel([card],witness,(pair,seat,arm,model)=>{
    const result=episode(pair,seat,arm,model);
    if(seat===1&&arm!=='imitation'){
      const examples=[],agent=arm==='ordinary'?null:actor(model);
      const {receipt}=spar(mirrored(pair,seat),{policies:policies(agent,null,seat),examples});
      for(const key of ['ticks','eventsSha256','stateSha256','traceSha256'])
        assert.equal(result.receipt[key],receipt[key]);
      assert.deepEqual(result.rows.map(({x,label})=>({x,label})),examples);
    }
    return result;
  });
  assert.equal(panel.bouts,6);
  assert.equal(panel.checks.allPairs,false);
  assert.ok(panel.totals.ordinary.samples>0);
  assert.equal(panel.commonViews.samples,panel.totals.ordinary.samples);
  assert.equal(panel.totals.ordinary.reads.slice(1).reduce((a,b)=>a+b),0);
  const cycle=arm=>episode(plan.training.exploration[0],0,arm,null).receipt;
  assert.notEqual(cycle('cycle-a').traceSha256,cycle('cycle-b').traceSha256);
  assert.throws(()=>episode(card,0,'cycle-a',null));
});

test('a genuine development comparison replays the chosen options without inference and cannot pass on two pairs',()=>{
  const cards=plan.training.teachers.slice(0,2).map(c=>({...c,rival:'brain-v1'}));
  const budget=leagueRunner(10,performance.now()+120000);
  const evidence=assess(cards,witness,budget.run,{diagnostics:true});
  assert.equal(evidence.utilityDelta.pairs,2);
  assert.equal(evidence.optionReads.slice(1).reduce((a,b)=>a+b),evidence.candidate.signalCount);
  assert.ok(evidence.candidate.signalCount>0&&evidence.imitation.samples>0);
  const {index,before,after}=evidence.replays[0],row=evidence.rows[index];
  const fixture=mirrored(cards[Math.floor(index/2)],index%2);
  assert.deepEqual(budget.run(fixture,{replay:before}).receipt,row.baseline);
  assert.deepEqual(budget.run(fixture,{replay:after}).receipt,row.candidate);
  assert.equal(budget.count(),10);
  const selected=selectTactics(evidence,{bouts:0,checks:{}});
  assert.equal(selected.advanced,false);
  assert.equal(selected.selected,'brain-v1');
  assert.equal(selected.promotionAuthorized,false);
});
