import test from 'node:test';
import assert from 'node:assert/strict';
import {directionBundle,profile,referenceProfile} from '../tools/renaissance/direction-bundle.mjs';
import {planContextPair,contextForecast} from '../tools/renaissance/context-play-job.mjs';
import {referenceContextPlan} from '../tools/renaissance/context-play-plan.mjs';
import {contextIds} from '../tools/renaissance/routes-context-cards.mjs';
import {contextRequest,compareContextPlay} from '../tools/renaissance/context-play-evidence.mjs';
import {withPlayBrowser} from '../tools/renaissance/standing-play-run.mjs';
import {sealPlay,comparePlay} from '../tools/renaissance/standing-play-evidence.mjs';
import {planPlay,playScripts,forecast} from '../tools/renaissance/standing-play-plan.mjs';
import {hash} from '../tools/dockyard/workspace.mjs';

const b=await directionBundle(referenceProfile);
const reference={origin:true,command:null,state:null,decision:null};

test('the private reference entry is fixed at bundle time and accepts only new controlled openings',async()=>{
  assert.equal(b.pin.profile,'arm-reference-v1');
  assert.equal(b.pin.sha256,hash(b.code));
  assert.deepEqual((await directionBundle(referenceProfile)).pin,b.pin);
  const other=await directionBundle(profile);
  assert.notEqual(b.pin.sha256,other.pin.sha256);
  assert.doesNotMatch(b.code,/compareDirection|withDirections|observeWear/);
  await assert.rejects(directionBundle('native'),/Unknown/);
  const {options}=planContextPair('env_chair_sweep',0).plans[0];
  const {open,advance,send}=b.engine;
  const fresh=open(options,false);
  assert.equal(fresh.options.venue,'yard');
  assert.throws(()=>other.engine.open(options,false),/opening/);
  assert.throws(()=>other.engine.advance(fresh,{}),/stale/);
  assert.throws(()=>advance(structuredClone(fresh),{}),/stale/);
  assert.throws(()=>send(fresh,2,{}),/seat/);
  for(const change of [{ids:['chad','unknown']},{gripPolicy:'other'},{mode:'training'},{format:'brawl'},
    {impactPolicy:undefined},{rules:38},{ringside:null},{recording:{}},{arithmetic:profile}]){
    assert.throws(()=>open({...options,...change},false),/opening/);
  }
  advance(fresh,{});
  assert.equal(fresh.tick,1);
  fresh.tick++;
  assert.throws(()=>advance(fresh,{}),/stale/);
});

test('each direction is measured from the original packet and keeps its first separate difference',()=>{
  const [p]=planContextPair('aerial',1,true).plans;
  const original=structuredClone(p);
  const trial=referenceContextPlan(p,b);
  assert.deepEqual(p,original);
  assert.equal(trial.arithmetic,b.pin.sha256);
  assert.deepEqual(trial.comparison,referenceContextPlan(p,b).comparison);
  const bad=structuredClone(p);
  bad.origin='changed';
  bad.tape[0].value.packet[0].x=3;
  assert.notEqual(bad.tape[0].value.raw[0].x,3);
  bad.states[0]=bad.states[1]='changed';
  bad.decisions[0]='changed';
  assert.deepEqual(referenceContextPlan(bad,b).comparison,
    {origin:false,command:1,state:1,decision:1});
  assert.throws(()=>referenceContextPlan(trial,b),/unmodified/);
  assert.throws(()=>referenceContextPlan(p,{...b,pin:{...b.pin,profile}}),/unmodified/);
  assert.throws(()=>referenceContextPlan({...p,tape:p.tape.slice(1)},b),/contiguous/);
  assert.throws(()=>referenceContextPlan({...p,tape:p.tape.slice(0,-1)},b),/Incomplete/);
});

test('a forecast cannot count as a browser observation or drop one branch of an exchange',()=>{
  const job={arithmetic:b.pin};
  const rows=contextIds.flatMap(id=>[0,1].map(seat=>({id,seat,reason:'held',plans:[]})));
  const first=rows.find(r=>r.id==='dockyard_powerslam');
  const arm={source:'1'.repeat(64),commands:'2'.repeat(64),ticks:15,comparison:reference};
  first.reason=undefined;
  first.plans=[arm,{...arm,comparison:{...reference,state:9}}];
  const result=contextForecast(job,rows);
  assert.equal(result.branches,2);
  assert.equal(result.ticks,30);
  assert.equal(result.planned,1);
  assert.equal(result.differences,1);
  assert.equal(result.browserObserved,false);
  assert.throws(()=>contextForecast({},rows),/complete/);
  assert.throws(()=>contextForecast(job,rows.slice(1)),/schedule/);
  first.plans[1].comparison.state=16;
  assert.throws(()=>contextForecast(job,rows),/Incomplete/);
  first.plans.pop();
  assert.throws(()=>contextForecast(job,rows),/complete/);
});

test('a matched keyboard reference needs submitted frames and identical authority and forecast',
  {skip:process.env.FRWF_REFERENCE_PLAY_BROWSER!=='1',timeout:300000},async()=>{
    await withPlayBrowser(async collect=>{
      const {sample,plans}=planContextPair('dockyard_powerslam',0,true);
      const fixed=plans.map(p=>referenceContextPlan(p,b)),receipts=[];
      await assert.rejects(collect(contextRequest(sample.card,plans[0]),plans[0]),/Unmatched/);
      for(const p of fixed){
        const receipt=await collect(contextRequest(sample.card,p),p);
        receipts.push(JSON.parse(JSON.stringify(sealPlay(receipt))));
      }
      const inspect=()=>compareContextPlay(sample,fixed,receipts);
      const result=inspect();
      assert.equal(result.status,'observed',JSON.stringify(result));
      assert.ok(result.rows.every(r=>r.crossEngine.identical&&r.frames>0));
      for(const p of fixed)assert.deepEqual(p.comparison,reference);
      fixed[0].comparison.state=1;
      assert.ok(inspect().rows[0].issues.includes('reference-source'));
      fixed[0].comparison.state=null;
      receipts[0].states[0]=receipts[0].replayed[0]='1'.repeat(64);
      assert.ok(inspect().rows[0].issues.includes('reference-replay'));

      const scripts=playScripts('smoke',0);
      const card=planPlay('smoke',0).cases.find(c=>c.host==='harness');
      const both=[false,true].map(g=>forecast(scripts[card.trial],card.beat,g,b));
      const web=[];
      for(const p of both)web.push(JSON.parse(JSON.stringify(sealPlay(await collect(card,p)))));
      const pair=comparePlay(card,web,both);
      assert.equal(pair.status,'observed',JSON.stringify(pair));
      assert.ok(pair.rows.every(r=>r.crossEngine.status==='identical'));
    },b);
  });
