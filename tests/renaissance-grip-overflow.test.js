import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {hash} from '../tools/dockyard/workspace.mjs';
import {queueProfile,queueTrialSource,restoreButtons} from '../tools/renaissance/queue-profile.mjs';
import {gripBundle} from '../tools/renaissance/grip-overflow-bundle.mjs';
import {judgeOverflow,evaluateOverflow,overflowSummary} from '../tools/renaissance/grip-overflow.mjs';
import {contextPressure,comparePressure} from '../tools/renaissance/context-pressure.mjs';
import {planContextPair} from '../tools/renaissance/context-play-job.mjs';

const {engine,pin,code}=await gripBundle();

test('the isolated comparison binds one current queue, leaves old paths alone and refuses restored states',async()=>{
  const file='src/command-queue.js',text=await readFile(file,'utf8');
  assert.equal(pin.policy,queueProfile);
  assert.equal(pin.original,hash(text));
  assert.equal(pin.sha256,hash(code));
  assert.deepEqual((await gripBundle()).pin,pin);
  assert.equal(queueTrialSource(text,'src/legacy/rules38/src/command-queue.js','here'),null);
  assert.throws(()=>queueTrialSource(text+text,file,'here'),/Changed/);
  assert.throws(()=>queueTrialSource(text.replace('queue.length>=limit)inputReceipt','other'),file,'here'),/Changed/);
  const {options,local}=planContextPair('collar_slap',0).plans[0];
  const m=engine.open(options,local);
  assert.throws(()=>engine.advance(structuredClone(m),{0:{},1:{}}),/Missing/);
  assert.throws(()=>engine.open({...options,rules:38},false),/opening/);
  assert.throws(()=>engine.open({...options,policy:queueProfile},false),/opening/);
  assert.throws(()=>engine.open({...options,mode:'online'},false),/opening/);
  assert.throws(()=>overflowSummary('a'.repeat(40),pin,[]),/inventory/);
});

test('physical buttons survive overflow and never replace accepted actions or the facing vector',()=>{
  for(const guard of [false,true])for(const run of [false,true]){
    const physical={act:'kung',guard,run,x:.5,z:.3,pressId:12};
    const mapped={...physical,act:'kick',requestedAct:'kung',guard:true,run:false,clinch:'clinching_knee'};
    const controls={...mapped,act:null};
    const before=structuredClone({physical,mapped,controls});
    restoreButtons(physical,mapped,controls);
    assert.deepEqual(controls,{...before.controls,guard,run});
    assert.deepEqual(physical,before.physical);
    assert.deepEqual(mapped,before.mapped);
    for(const other of [{...mapped,requestedAct:'kick'},{...mapped,clinch:null}]){
      const copy={...before.controls};
      restoreButtons(physical,other,copy);
      assert.deepEqual(copy,before.controls);
    }
  }
});

test('all six affected openings retain the original start, response and continuation',()=>{
  for(const id of ['clinching_knee','collar_slap','tie_headbutt'])for(const seat of [0,1]){
    const result=evaluateOverflow(id,seat,engine);
    assert.equal(result.status,'corrected',JSON.stringify(result));
    assert.equal(result.original.status,'held');
    assert.equal(result.candidate.status,'observed');
    assert.deepEqual(result.changed,[79]);
    assert.equal(result.checks.length,2);
    assert.ok(result.checks.every(c=>c.origin&&c.state===null&&c.command===null&&c.decision===null));
    const {sample,plans:[plan]}=planContextPair(id,seat,true);
    assert.equal(contextPressure(sample,plan).status,'held','native rule must remain unchanged');
  }
});

test('a held Guard stays held and changing a receipt or second tick cannot pass as a correction',()=>{
  const {sample,plans:[p]}=planContextPair('collar_slap',0,true);
  for(const run of [false,true]){
    const buttons={attempt:10,guard:true,run};
    const current=comparePressure(sample,p,null,buttons);
    const other=comparePressure(sample,p,engine,buttons);
    assert.deepEqual(other,current);
    assert.equal(other.trace[9].guard,true);
  }
  const before=comparePressure(sample,p),after=comparePressure(sample,p,engine);
  for(const edit of [
    c=>c.trace.pop(),c=>c.trace[8].state='x',c=>c.trace[9].withoutGuard='x',
    c=>c.trace[0].omitted='x',c=>c.result.burst[9].receipts[0].seq++,
    c=>c.result.at++,c=>c.result.edge.act='kick',c=>c.result.end.same=false
  ]){
    const copy=structuredClone(after);
    edit(copy);
    assert.equal(judgeOverflow('collar_slap',0,before,copy).status,'regression');
  }
});

test('other refusals, exclusions and the later-instance whip retain their separate outcomes',()=>{
  for(const [id,status] of [['yard_upper','unchanged'],['dockyard_powerslam','unchanged'],
    ['whip','held'],['finisher','excluded'],['env_bin_crash','excluded']]){
    const r=evaluateOverflow(id,1,engine);
    assert.equal(r.status,status);
    if(status!=='excluded')assert.equal(r.originalSha256,r.candidateSha256);
  }
});
