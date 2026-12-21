// tests/exchange-review.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {exchangeSequence,paths,counters} from '../tools/exchange-sequence.js';
import {checkExchange,variants} from '../tools/exchange-matrix.mjs';
import {catchPreview,parryAdvice} from '../src/controls.js';
import {returnPreview,returnOpen} from '../src/parry.js';
import {callChoices} from '../src/call-pad.js';
import {flightHeat,flightResponse,receivedFlight} from '../src/flight-response.js';
import {impactSettle} from '../src/impact-settle.js';
import {exchangeRig} from '../tools/exchange-rigs.mjs';
import {moves} from '../src/league.js';

test('two seats, real rope loads, interceptions, buffered chains, guard, weave and catches',()=>{
 for(const id of Object.keys({...paths,...counters}))for(const slot of [0,1])
  for(const options of variants(id))checkExchange(exchangeSequence(id,{slot,...options}));
});
test('late directed boot stays a boot through the last legal edge on either side',()=>{
 for(const slot of [0,1])for(const delay of [1,16,17,18,25,26]){
  const r=exchangeSequence('step_kick',{slot,delay});
  checkExchange(r);
  assert.equal(r.presses[1].x,slot?1:-1);
  assert.equal(r.reply-r.events[0].t,delay);
 }
});
test('air catch advice, stamina, arm drag fallback and reply expiration use the next step',()=>{
 for(const slot of [0,1])for(const id of ['eagle_suplex','crater_spinebuster','tide_side_toss']){
  for(const delay of [1,16])checkExchange(exchangeSequence(id,{slot,delay}));
  const late=exchangeSequence(id,{slot,delay:17});
  assert.equal(late.preview,'Arm drag');
  assert.equal(late.events[1].id,'arm_drag');
 }
 const seen=[];
 exchangeSequence('parry',{observe(m,a,b){
  if(!returnOpen(m,b,a))return;
  const age=m.tick-b.guardContact.t;
  seen.push(age);
  assert.equal(returnPreview(m,b,a),age<26);
  assert.equal(!!catchPreview(m,b,a,{}),age<16);
  assert.equal(parryAdvice(m,b,{},true,{})?.stage==='reply',age<26);
  const calls=callChoices(m,b,a,{},false,false);
  assert.equal(calls.some(c=>c?.name==='Arm drag'),age<26);
  if(age!==0)return;
  for(const [id,x,z] of [['eagle_suplex',-1,-1],['tide_side_toss',-.45,0],['crater_spinebuster',-.44,-.44]]){
   const cost=moves[id].staminaCost;
   assert.equal(catchPreview(m,{...b,stamina:cost},a,{x,z}),moves[id].displayName);
   assert.equal(catchPreview(m,{...b,stamina:cost-1},a,{x,z}),undefined);
  }
  assert.equal(catchPreview({...m,objects:[{owner:b.slot}]},b,a),undefined);
  assert.equal(catchPreview(m,b,{...a,x:b.x+1.41}),undefined);
  assert.equal(catchPreview(m,b,{...a,flight:null}),undefined);
 }});
 assert.deepEqual(seen,Array.from({length:27},(_,i)=>i));
});
test('each landed counter has a distinct receipt-bound reaction, independent of simulation state',()=>{
 const profiles=new Set();
 for(const [id,[key]] of Object.entries(counters)){
  if(key==='grapple'||key==='slam')continue;
  const sampled=exchangeSequence(id,{observe(m,a){
   const e=m.events.findLast(ev=>ev.counter&&ev.move===id);
   if(!e||m.tick!==e.t+4)return;
   const effect=receivedFlight(a,m.events);
   assert.ok(effect&&flightHeat(e)>0);
   assert.ok(!receivedFlight({...a,slot:1},m.events));
   for(const patch of [{counter:false},{loss:0},{outcome:'block'},{outcome:'evade'}])
    assert.equal(flightResponse({...e,...patch}),undefined);
   profiles.add(JSON.stringify(effect));
   const recoil=impactSettle(a,m.events,m.tick);
   assert.ok(Object.values(recoil).some(v=>Math.abs(v)>.002));
  }});
  assert.deepEqual(sampled,exchangeSequence(id));
 }
 assert.equal(profiles.size,7);
});

test('shorter counter lands the crescent on a tall runner with a planted support leg',async()=>{
 for(const light of [false,true]){
  const r=await exchangeRig('wheel_kick',{ids:['atlas','chelsea'],light});
  assert.ok(r.gap>=90&&r.gap<=220,JSON.stringify(r));
  assert.ok(r.low>=-2&&r.peak<180);
 }
});
