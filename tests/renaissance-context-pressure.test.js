import test from 'node:test';
import assert from 'node:assert/strict';
import {planContextPair} from '../tools/renaissance/context-play-job.mjs';
import {contextPressure,pressureRow,summarizePressure} from '../tools/renaissance/context-pressure.mjs';

const job={hz:60,rules:39,releaseAuthorized:false};
const pair=(id,seat=0)=>planContextPair(id,seat,true);

test('a repeated clean edge gets new IDs, a real refusal and an omission control in both seats',()=>{
  for(const seat of [0,1]){
    for(const [id,reason,attempts] of [
      ['dockyard_powerslam','busy',1],['yard_upper','queue-full',10],
      ['env_chair_sweep','busy',1],['pull_out','busy',1],['runway_kick','queue-full',10]
    ]){
      const {sample,plans:[plan]}=pair(id,seat);
      const baseline=structuredClone({sample,plan});
      const r=contextPressure(sample,plan);
      assert.equal(r.id,id);
      assert.equal(r.seat,seat);
      assert.equal(r.status,'observed',id);
      assert.equal(r.reason,reason,id);
      assert.equal(r.burst.length,attempts,id);
      assert.deepEqual(r.burst.map(e=>e.pressId),Array.from({length:attempts},(_,i)=>r.edge.pressId+1+i));
      assert.equal(r.at,r.start+attempts);
      assert.equal(r.burst.at(-1).receipts.at(-1).status,'rejected');
      assert.equal(r.originalInstance,true);
      assert.equal(r.refused,true);
      assert.equal(r.observed,r.control);
      assert.equal(r.end.observed,r.end.control);
      assert.ok(r.through>=r.at&&r.settled);
      assert.deepEqual(r.history,[]);
      assert.deepEqual(contextPressure(sample,plan),r);
      assert.deepEqual({sample,plan},baseline);
    }
  }
});

test('a single changed guard tick still holds the grip study after convergence',()=>{
  for(const seat of [0,1]){
    for(const id of ['clinching_knee','collar_slap','tie_headbutt']){
      const {sample,plans:[plan]}=pair(id,seat);
      const r=contextPressure(sample,plan);
      assert.equal(r.status,'held');
      assert.equal(r.reason,'queue-full');
      assert.equal(r.refused,true);
      assert.equal(r.originalInstance,true);
      assert.equal(r.at,79);
      assert.equal(r.difference,r.at);
      assert.equal(r.lastDifference,r.at);
      assert.notEqual(r.observed,r.control);
      assert.deepEqual(r.history,[{tick:r.at,fields:['players.'+seat+'.guardHeld']}]);
      assert.equal(r.end.same,true);
    }
    const {sample,plans:[plan]}=pair('whip',seat);
    const r=contextPressure(sample,plan);
    assert.equal(r.reason,'busy');
    assert.equal(r.refused,true);
    assert.equal(r.originalInstance,false);
    assert.equal(r.status,'held');
    assert.notEqual(r.burst.at(-1).instance,r.instance);
  }
});

test('a wrong origin, private arithmetic, a defense, or a changed command or state cannot enter a trial',()=>{
  const {sample,plans:[plan,reply]}=pair('dockyard_powerslam');
  for(const p of [reply,{...plan,seat:1},{...plan,origin:''},{...plan,arithmetic:{}}])
    assert.throws(()=>contextPressure(sample,p),/Paired refusal/);
  for(const change of [
    t=>t.plan.tape[0].value.packet[0].z=.7,
    t=>t.plan.states[0]='x',
    t=>t.plan.tape[0].tick++,
    t=>t.sample.card.id='whip',
    t=>t.sample.analysis.main.start.sent.act='kick',
    t=>t.sample.analysis.main.start.decision.seq++,
    t=>t.sample.clean.pressId++
  ]){
    const t=structuredClone({sample,plan});
    change(t);
    assert.throws(()=>contextPressure(t.sample,t.plan),/Paired refusal/);
  }
});

test('native refusals, changed states, changed instances and excluded starts stay separate',()=>{
  const rows=['dockyard_powerslam','collar_slap','whip'].map(id=>{
    const {sample,plans}=pair(id);
    return pressureRow(sample,plans[0]);
  });
  rows.push({id:'finisher',seat:0,unplanned:'comparison'});
  const r=summarizePressure(job,rows);
  assert.deepEqual([r.attempted,r.observed,r.held,r.changed,r.differentInstance,r.unplanned],[3,1,2,1,1,1]);
  assert.equal(r.browserObserved,false);
  assert.equal(r.activationAllowed,false);
  assert.deepEqual(r.reasons,{busy:2,'queue-full':1});
  for(const bad of [{arithmetic:{}},{rules:38},{hz:30},{releaseAuthorized:true}])
    assert.throws(()=>summarizePressure({...job,...bad},rows),/native study/);
  assert.throws(()=>summarizePressure(job,[...rows,rows[0]]),/schedule/);
  for(const bad of [{trialSha256:'x'},{through:0},{refused:false},{same:false},{control:''},{attempts:2},
    {history:[{tick:1}]},{end:{same:false}},{originalInstance:false}])
    assert.throws(()=>summarizePressure(job,[{...rows[0],...bad}]),/incomplete/);
  assert.throws(()=>summarizePressure(job,[{...rows[1],status:'observed'}]),/incomplete/);
});
