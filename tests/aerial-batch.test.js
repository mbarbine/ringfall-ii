// tests/aerial-batch.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {calls,aliases,situations,aerialSequence} from '../tools/aerial-sequence.js';
import {checkAerial} from '../tools/aerial-matrix.mjs';
import {airRig} from '../tools/aerial-rigs.mjs';
import {slamRate} from '../src/wear.js';
import {diveResponse} from '../src/aerial-response.js';
import {crowdHeat} from '../src/crowd.js';

for(const id of Object.keys(calls)){
 test(id+' has one outcome per command across seat, surface and guard changes',()=>{
  for(const slot of [0,1]){
   const opts={slot,venue:slot?'turkey_dome':'dome',sx:slot?-1:1};
   for(const scenario of [...situations,'twist'])checkAerial(aerialSequence(id,{...opts,scenario}));
   if(aliases[id])checkAerial(aerialSequence(id,{...opts,scenario:'alias',act:aliases[id]}));
  }
 });
 test(id+' pairs the landing with its own hit and releases on recovery',()=>{
  const samples=[];
  for(const scenario of ['standing','worn','down','guard','evade']){
   const seq=aerialSequence(id,{scenario,observe(m,a,b){
    const t=m.tick;
    const response=diveResponse(m,b);
    if(!m.events.some(e=>e.t===t&&e.outcome==='hit')){
     if(['guard','evade'].includes(scenario))assert.equal(response,null);
     return;
    }
    assert.equal(response.id,id);
    assert.equal(response.age,0);
    samples.push(response);
    assert.equal(diveResponse(m,a),null);
    assert.equal(diveResponse(m,{...b,wake:true}),null);
    assert.equal(diveResponse({...m,tick:t+56},b),null);
    assert.equal(diveResponse({...m,version:38},b),null);
    for(const change of [{attacker:1},{move:'jab'},{defender:0},{t:t-1},{loss:0}]){
     const events=m.events.map(e=>e.outcome==='hit'?{...e,...change}:e);
     assert.equal(diveResponse({...m,events},b),null);
    }
    for(const mode of ['online','training'])assert.equal(slamRate({...m,options:{...m.options,mode}},false),1);
    assert.equal(slamRate(m,true),1);
    assert.equal(slamRate({...m,version:38},false),1);
    let last=slamRate(m,false);
    for(let n=1;n<=8;n++){
     const rate=slamRate({...m,tick:t+n},false);
     assert.ok(rate>last&&rate<=1);
     last=rate;
    }
    assert.equal(last,1);
    const now=m.events.filter(e=>e.t===t);
    assert.ok(crowdHeat(now,t)>crowdHeat(now.map(e=>({...e,move:null})),t));
   }});
   checkAerial(seq);
  }
  assert.equal(samples.length,3);
  assert.ok(samples[1].force>samples[0].force&&samples[1].fold>samples[0].fold);
 });
 test(id+' retains a reachable impact through the final joint pass',async()=>{
  for(const light of [false,true])for(const scenario of ['standing','down']){
   const row=await airRig(id,{scenario,light});
   const low=scenario==='down'&&['aerial','aerial_kick'].includes(id);
   assert.ok(low?row.legGap<330:row.gap<400,JSON.stringify(row));
   assert.ok(row.minClearance>=-5&&row.peakStep<370,JSON.stringify(row));
   if(scenario==='standing')assert.ok(row.drop>900);
  }
 });
}
test('the four dives have distinct contact, crowd and recoil profiles',()=>{
 const rows=Object.keys(calls).map(id=>{
  let pose;
  const {heat,rate}=aerialSequence(id,{observe(m,a,b){
   const hit=diveResponse(m,b);
   if(hit?.age===0)pose=hit;
  }});
  return {...pose,heat,rate};
 });
 for(const key of ['rate','heat','roll','fold','force'])assert.equal(new Set(rows.map(r=>r[key])).size,4,key);
});
test('a failed launch cannot turn into a dive or damage the challenger',()=>{
 for(const scenario of ['contest','descent'])for(const slot of [0,1])checkAerial(aerialSequence('aerial',{scenario,slot}));
});
test('a miss retains the diver’s momentum without steering at the escaping opponent',async()=>{
 for(const id of ['aerial','aerial_kick'])for(const slot of [0,1]){
  const row=await airRig(id,{scenario:'evade',slot});
  assert.ok(row.contactStep<240&&row.gap>1500&&row.minClearance>=-5,JSON.stringify(row));
 }
});
test('apron height blends during the final descent',async()=>{
 for(const id of Object.keys(calls)){
  const r=await airRig(id,{scenario:'floor'});
  assert.ok(r.peakStep<330,JSON.stringify(r));
 }
});
