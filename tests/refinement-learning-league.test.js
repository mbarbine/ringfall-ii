import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {learningPlan} from '../tools/refinement-training.mjs';
import {FEATURES,MODEL_SIZE} from '../tools/refinement-policy.js';
import {leagueArguments,leagueStore} from '../tools/refinement-learning-league.mjs';
import {leaguePlan,leagueOpponent,leagueRunner,mirrored,compareLeague,leagueVerdict,
  pairedUtility,replayLeague} from '../tools/renaissance/league.mjs';
import {evaluateLeague,leagueProposal,trainingAdvantage} from '../tools/renaissance/league-training.mjs';

const options={revision:'a'.repeat(40),slot:0};
const plan=leaguePlan(options),pin='b'.repeat(64);
const neutral=()=>Array(MODEL_SIZE).fill(0);
const input=FEATURES.map((_,i)=>i?0:127);

test('league accepts three manual actions and excludes grant, provider and promotion inputs',()=>{
  const registry=['--registry','/unused'];
  const train=[...registry,'--action','train','--slot','1970-01-01T00:00:00Z'];
  const evaluate=[...registry,'--action','evaluate','--pin',pin];
  const replay=[...registry,'--action','replay','--pin',pin,'--report','c'.repeat(64)];
  assert.equal(leagueArguments(train).slot,0);
  assert.equal(leagueArguments([...evaluate,'--gate']).gate,true);
  assert.equal(leagueArguments(replay).report,'c'.repeat(64));
  for(const bad of [[...train,'--profile','study'],[...train,'--motion','x','--permit','y'],
    [...train,'--provider','online'],[...train,'--weights','x'],[...evaluate,'--slot','0'],
    [...evaluate,'--promote'],[...replay,'--gate'],[...registry,'--action','promote']])
    assert.throws(()=>leagueArguments(bad));
});

test('league uses fresh, non-overlapping seeds, whole encounters, roster partitions and hard bout limits',()=>{
  for(const slot of [0,21600000,29*21600000]){
    const p=leaguePlan({...options,slot}),{teachers,curriculum,validation}=p.development;
    assert.deepEqual(leaguePlan(p),p);
    const rehearsal=curriculum.flat(),development=[...teachers,...rehearsal,...validation];
    const unseen=[...p.holdout.primary,...p.holdout.population];
    const seeds=new Set([...development,...unseen].map(c=>c.seed));
    assert.equal(seeds.size,development.length+unseen.length);
    assert.ok(development.every(row=>row.ids.every(id=>p.developmentIds.includes(id))));
    assert.ok(unseen.every(row=>row.ids.every(id=>!p.developmentIds.includes(id))));
    const key=row=>row.ids.toSorted().join('/');
    const known=new Set([...teachers,...rehearsal].map(key));
    assert.equal(known.size,45);
    assert.ok(validation.every(row=>!known.has(key(row))));
    assert.equal(2*teachers.length+6*rehearsal.length+4*validation.length,p.bounds.development);
    assert.equal(4*unseen.length,p.bounds.holdout);
    assert.ok(p.bounds.holdout+p.bounds.replay<=510);
    for(const profile of ['pilot','study','development']){
      const prior=learningPlan({...options,slot,profile});
      assert.ok([...prior.teachers,...prior.league,...prior.audit,...prior.holdout].every(c=>!seeds.has(c.seed)));
    }
    assert.deepEqual(curriculum.map(rows=>[...new Set(rows.map(r=>r.difficulty))]),
      [['rookie'],['normal'],['hard']]);
    for(const stage of curriculum){
      assert.equal(new Set(stage.map(row=>row.venue)).size,5);
      for(const name of ['brain-v1','clinch','kicks'])assert.ok(stage.some(row=>row.rival===name));
    }
    assert.ok(rehearsal.some(row=>row.rival==='champion'));
    assert.ok(rehearsal.some(row=>row.rival==='historical'));
    assert.ok(rehearsal.every(row=>row.rival!=='responsive'));
    assert.ok(p.holdout.primary.every(row=>row.rival==='brain-v1'));
    for(const name of ['clinch','kicks','responsive'])
      assert.equal(p.holdout.population.filter(row=>row.rival===name).length,10);
  }
});

test('league shares the exclusive seed reservation with prior profiles and rejects altered plans before fitting',t=>{
  const dir=mkdtempSync(join(tmpdir(),'frwf-league-test-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const store=leagueStore(dir);
  store.available(plan);
  assert.throws(()=>store.load('../other',options.revision));
  assert.throws(()=>store.commit({kind:'synthetic-league-commitment',promotionAuthorized:true},options.revision));
  const other=learningPlan({...options,profile:'development'});
  store.registry.claim(pin,other);
  assert.throws(()=>store.available(plan),/consumed/);
  assert.throws(()=>store.registry.claim(pin,plan),/EEXIST/);
  const changed=structuredClone(plan);
  changed.holdout.primary[0].seed=changed.development.teachers[0].seed;
  assert.throws(()=>evaluateLeague(changed,pin,()=>true),/commitment/);
  assert.throws(()=>evaluateLeague(plan,pin,null),/commitment/);
  assert.throws(()=>replayLeague(plan,{kind:'refinement-learning-evaluation'},null),/Unexpected/);
});

test('curriculum directions are symmetric before clipping and cannot mutate a historical opponent',()=>{
  const origin=neutral();
  for(let g=0;g<3;g++){
    const a=leagueProposal(origin,origin,g,1),b=leagueProposal(origin,origin,g,-1);
    assert.ok(a.some(x=>x!==0));
    assert.ok(a.every((v,i)=>v===-b[i]&&Number.isInteger(v)&&Math.abs(v)<=24));
    let p=a;
    for(let j=0;j<10;j++)p=leagueProposal(origin,p,g,1);
    assert.ok(p.every(x=>Math.abs(x)<=24));
  }
  assert.deepEqual(origin,neutral());
  assert.throws(()=>leagueProposal(origin,origin,4,1));
  const historical=leagueOpponent('historical',{historical:origin});
  origin.fill(127,0,FEATURES.length);
  assert.deepEqual(historical.infer(input),[0,0]);
  historical.close();
  assert.equal(historical.infer(input),null);
  assert.equal(leagueOpponent('brain-v1'),null);
  assert.throws(()=>leagueOpponent('spoof'));
  assert.throws(()=>leagueOpponent('responsive').infer([1]));
  assert.notDeepEqual(leagueOpponent('clinch').infer(input),leagueOpponent('kicks').infer(input));
  const recent=[...input];
  recent[FEATURES.indexOf('last-strike')]=127;
  assert.notDeepEqual(leagueOpponent('responsive').infer(input),leagueOpponent('responsive').infer(recent));
});

test('a volatile or one-opponent gain carries less training weight than a consistent gain',()=>{
  const rivals=plan.development.curriculum[1].map(p=>p.rival);
  const stable=trainingAdvantage(Array(10).fill(.01),rivals,1,.7,.7);
  const noisy=trainingAdvantage(rivals.map(name=>name==='clinch'?-.07:.03),rivals,1,.7,.7);
  const drift=trainingAdvantage(Array(10).fill(.01),rivals,1,.74,.7);
  assert.equal(stable.delta.mean,noisy.delta.mean);
  assert.ok(stable.score>noisy.score&&stable.score>drift.score);
  assert.ok(noisy.byRival.clinch<0);
  assert.throws(()=>trainingAdvantage([.1],rivals,1,.7,.7));
});

test('primary, population and development decisions are all binding even on a favorable pooled average',()=>{
  const selected={advanced:true,selected:'calibrated',pinnedRole:'independent-evaluation',checks:{utility:true}};
  const fixture=pairs=>({candidate:{bouts:2*pairs,signalCount:100,repeatRate:.01,worstQuietTicks:300},
    baseline:{bouts:2*pairs,repeatRate:.01,worstQuietTicks:300},utilityDelta:{pairs,interval95:[.001,.01]},
    changedTrajectories:25,newFlags:0,fairness:{passed:true}});
  const primary={...fixture(90),imitation:{nll:.8,priorNll:.9,missingPairs:0,samples:900,
    priorGain:{pairs:90,interval95:[.01,.1]}}};
  const population={...fixture(30),byRival:Object.fromEntries(['clinch','kicks','responsive'].map(name=>
    [name,{pairs:10,newFlags:0,changed:1,delta:{mean:.01}}]))};
  const verdict=leagueVerdict(selected,primary,population);
  assert.equal(verdict.allStudyChecksPassed,true);
  assert.equal(verdict.promotionAuthorized,false);
  assert.equal(verdict.authority,'brain-v1');
  const rejected={...selected,advanced:false,selected:'brain-v1'};
  assert.equal(leagueVerdict(rejected,primary,population).allStudyChecksPassed,false);
  for(const fail of [{newFlags:1},{fairness:{passed:false}},{changedTrajectories:0},
    {utilityDelta:{pairs:90,interval95:[0,.01]}},{imitation:{...primary.imitation,nll:1}}])
    assert.equal(leagueVerdict(selected,{...primary,...fail},population).allStudyChecksPassed,false);
  population.byRival.responsive.delta.mean=-.001;
  assert.equal(leagueVerdict(selected,primary,population).allStudyChecksPassed,false);
});

test('development controls replay real rival and challenger signals without counting rival work as hero decisions',()=>{
  // Development cards only. This test never opens an experimental holdout.
  const fixtures=plan.development.validation.slice(0,2).map(c=>({...c,rival:'kicks'}));
  const weights=neutral();
  weights[0]=32;
  const budget=leagueRunner(10,performance.now()+120000);
  const result=compareLeague(fixtures,weights,null,budget.run,{diagnostics:true,stressTest:true});
  assert.equal(result.utilityDelta.pairs,2);
  assert.ok(result.candidate.signalCount>0);
  assert.equal(result.baseline.signalCount,0);
  const {index,before,after}=result.replays[0],row=result.rows[index];
  const card=mirrored(fixtures[Math.floor(index/2)],index%2);
  assert.ok(before.length&&before.every(signal=>signal[1]!==row.seat));
  assert.equal(after.filter(signal=>signal[1]===row.seat).length,row.heroSignals);
  assert.deepEqual(budget.run(card,{replay:before}).receipt,row.baseline);
  assert.deepEqual(budget.run(card,{replay:after}).receipt,row.candidate);
  assert.equal(budget.count(),10);
  assert.throws(()=>budget.run(card,{}),/budget/);
  assert.throws(()=>leagueRunner(511,0));
  assert.throws(()=>leagueRunner(1,0).run(card,{}),/time budget/);
  assert.throws(()=>pairedUtility(result.rows.toReversed(),1),/reciprocal/);
  assert.throws(()=>pairedUtility([...result.rows,...result.rows],1),/reciprocal/);
});
