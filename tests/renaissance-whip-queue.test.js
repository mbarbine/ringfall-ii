import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {outboundGrab,whipProfile,whipTrialSource} from '../tools/renaissance/whip-profile.mjs';
import {outboundPatterns,outboundStudy} from '../tools/renaissance/whip-queue-study.mjs';
import {hash} from '../tools/dockyard/workspace.mjs';
import {gripBundle} from '../tools/renaissance/grip-overflow-bundle.mjs';
import {evaluateOverflow} from '../tools/renaissance/grip-overflow.mjs';
import {planContextPair} from '../tools/renaissance/context-play-job.mjs';

const {engine,pin,code}=await gripBundle(whipProfile);

test('the second private profile pins selection and queuing and stays out of archives',async()=>{
  const entry='src/simulation.js';
  const text=await readFile(entry,'utf8');
  assert.equal(pin.simulation,hash(text));
  assert.equal(pin.original,hash(await readFile('src/command-queue.js','utf8')));
  assert.equal(pin.sha256,hash(code));
  assert.equal(pin.policy,whipProfile);
  assert.equal(whipTrialSource(text,'src/legacy/rules38/src/simulation.js','x'),null);
  assert.throws(()=>whipTrialSource(text+text,entry,'x'),/selection binding/);
  assert.throws(()=>whipTrialSource(text.replace('selectTarget(m,f,raw)','x'),entry,'x'),/selection binding/);
  await assert.rejects(gripBundle('unknown'),/queue profile/);
  const {options,local}=planContextPair('whip',1,true).plans[0];
  assert.throws(()=>engine.open({...options,mode:'online'},local),/opening/);
  const m=engine.open(options,local);
  assert.throws(()=>engine.advance(structuredClone(m),{0:{},1:{}}),/Missing/);
});

test('the rule leaves the rope turn, release tick, held defense and other edges alone',()=>{
  const f={rules:39,slot:0,mode:'stun',age:0,duration:12};
  const target={mode:'whipped',target:0,whip:{remaining:2,corner:false,over:false,returning:false}};
  const press={act:'grapple',guard:false,run:true,pressId:4};
  assert.equal(outboundGrab(f,target,press),true);
  assert.equal(outboundGrab({...f,age:10},target,press),true);
  for(const diff of [{rules:38},{slot:1},{mode:'ready'},{duration:14},{age:11},{age:-1},{outside:true},
    {commit:{}},{buffer:{}},{surge:{}},{pendingPresses:[{}]},{eliminated:true}])
    assert.equal(outboundGrab({...f,...diff},target,press),false);
  for(const diff of [{act:'kick'},{guard:true},{cpu:true},{run:false},{pressId:null},{pressId:-1}])
    assert.equal(outboundGrab(f,target,{...press,...diff}),false);
  for(const diff of [{mode:'ready'},{outside:true},{eliminated:true},{target:1},{whip:null}])
    assert.equal(outboundGrab(f,{...target,...diff},press),false);
  for(const diff of [{over:true},{corner:true},{returning:true},{remaining:NaN},{remaining:0},{remaining:2*5.8/60+.001}])
    assert.equal(outboundGrab(f,{...target,whip:{...target.whip,...diff}},press),false);
});

test('both seats replace one-tick cancellations with immediate owned refusals',()=>{
  const patterns=outboundPatterns();
  assert.equal(patterns.length,38);
  assert.equal(new Set(patterns.map(p=>p.join())).size,38);
  for(const seat of [0,1]){
    const r=evaluateOverflow('whip',seat,engine);
    assert.equal(r.status,'immediate');
    assert.equal(r.original.originalInstance,false);
    assert.equal(r.original.at,39);
    assert.equal(r.candidate.at,27);
    assert.equal(r.candidate.through,38);
    assert.equal(r.candidate.originalInstance,true);
    assert.equal(r.candidate.reason,'target-changed');
    assert.equal(r.candidate.same,true);
    assert.equal(r.series.ticks,38*55);
    assert.equal(r.series.canceled,88);
    assert.equal(r.series.failed,0);
    assert.deepEqual(r.series.rows.map(row=>row.presses),patterns);
    assert.ok(r.checks.every(c=>c.origin&&c.state===null&&c.command===null&&c.decision===null));
    for(const branch of r.series.rows){
      assert.deepEqual(branch.issued,branch.canceled);
      assert.equal(branch.issued.length,branch.presses.filter(p=>p<=11).length);
      assert.equal(branch.firstFault,null);
      assert.equal(branch.release,branch.presses.includes(12)?'grapple_miss':null);
    }
  }
  assert.equal(evaluateOverflow('collar_slap',0,engine).status,'corrected');
  assert.equal(evaluateOverflow('dockyard_powerslam',0,engine).status,'unchanged');
});

test('a rejected press cannot leave a tactical read or replace another move in the trial',()=>{
  const {sample,plans:[plan]}=planContextPair('whip',0,true);
  const changed={...engine,advance(m,packet){
    engine.advance(m,packet);
    if(m.tick===27&&packet[0].act==='grapple')m.players[0].intentChoice={at:m.tick};
  }};
  const bad=outboundStudy(sample,plan,changed);
  assert.ok(bad.failed>0);
  assert.deepEqual(bad.rows[1].firstFault,{tick:27,reason:'omission'});
  assert.equal(evaluateOverflow('whip',0,changed).status,'regression');
});
