// tests/flight-review.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {flightSequence,routes,finishes,situations} from '../tools/flight-sequence.js';
import {checkFlight,variants} from '../tools/flight-matrix.mjs';
import {flightRig} from '../tools/flight-rigs.mjs';
import {flightHeat,flightRate,receivedFlight} from '../src/flight-response.js';
import {impactSettle} from '../src/impact-settle.js';
import {rushRoute,rushBook} from '../src/breakneck.js';
import {localCombatAdvice} from '../src/local-combat-context.js';
import {guidance} from '../src/controls.js';
import {slamRate} from '../src/wear.js';
import {moves,venues} from '../src/league.js';

test('every catalog flight and five running routes retain one outcome through recovery',()=>{
 const ids=Object.keys(moves).filter(id=>moves[id].category==='flight');
 assert.deepEqual(Object.keys(routes).filter(id=>moves[id].category==='flight').sort(),ids.sort());
 assert.equal(Object.keys(routes).length,43);
 for(const id in routes)for(const [name,opts] of variants(id)){
  const r=flightSequence(id,opts);
  checkFlight(r,opts.finish);
  if(name==='assisted')assert.equal(r.command,routes[id].act);
  if(name==='clean'&&ids.includes(id))assert.equal(r.takeoff,r.started);
  if(name==='evade')assert.equal(r.damage,0);
 }
});
test('catch binds one throw from either seat, held guard cannot receive that throw',()=>{
 for(const slot of [0,1])for(const finish in finishes)for(const scenario of ['clean','guard','evade']){
  checkFlight(flightSequence('flying_clinch',{slot,finish,scenario}),finish);
 }
});
test('local labels follow diagonal input, held direction and unassisted air choices',()=>{
 for(const [id,label] of [['pendulum_sweep','Sweep'],['orbit_high_kick','Orbit Kick'],['jetstream_kick','Jetstream Boot']]){
  const t=flightSequence(id).press;
  let seen;
  flightSequence(id,{observe(m,a){
   if(m.tick===t-1)seen=guidance(m,a,{},routes[id]).kick;
  }});
  assert.equal(seen,label);
 }
 for(const id of ['canyon_hook','ridge_high_punch','switchback_kick','skyline_high_kick']){
  const opts=variants(id).find(([name])=>name==='assisted')[1];
  const t=flightSequence(id,opts).press;
  let advice;
  flightSequence(id,{...opts,observe(m,a,b){
   if(m.tick===t-1)advice=localCombatAdvice(m,a,b,opts.route,venues.dome,undefined,undefined,{},rushRoute);
  }});
  assert.equal(advice?.[opts.route.act],rushBook[id][0]);
 }
});
test('recoil follows five distinct impact families and only the matching recipient',()=>{
 const samples=new Set();
 for(const id of ['thunder_high_punch','hawk_hook','scythe_sweep','rail_crossbody','runway_kick']){
  let reacted=false;
  flightSequence(id,{observe(m,a,b){
   if(b.mode!=='stun'||m.tick-b.reaction.t!==4)return;
   assert.ok(receivedFlight(b,m.events));
   assert.ok(!receivedFlight({...b,slot:a.slot},m.events));
   assert.ok(!receivedFlight({...b,reaction:{...b.reaction,t:b.reaction.t-1}},m.events));
   const pose=impactSettle(b,m.events,m.tick);
   assert.ok(Object.values(pose).some(Boolean));
   assert.deepEqual(pose,impactSettle(b,m.events,m.tick));
   samples.add(JSON.stringify(pose));reacted=true;
  }});
  assert.ok(reacted,id);
 }
 assert.equal(samples.size,5);
});
test('only confirmed high impact moves slow local presentation and release within six ticks',()=>{
 for(const id of ['faultline_kick','summit_high_kick','rockslide_cross','eclipse_hook','spear','runway_kick']){
  for(const scenario of situations){
   const r=flightSequence(id,{scenario,observe(m){
    const e=m.events.findLast(e=>e.outcome);
    if(!e)return;
    const rate=slamRate(m,false);
    if(e.outcome!=='hit'){
     assert.equal(flightHeat(e),0);
     assert.equal(flightRate(e),1);
    }
    if(m.tick>=e.t+6)assert.equal(rate,1);
    assert.equal(slamRate(m,true),1);
    for(const mode of ['online','training'])assert.equal(slamRate({...m,options:{...m.options,mode}},false),1);
   }});
   assert.equal(r.minRate<1,r.where==='hit'&&id!=='runway_kick');
  }
 }
});
test('tall and short rigs hold contact, clear the floor and rise without a hip snap',async()=>{
 const ids=['atlas','chelsea'];
 for(const slot of [0,1]){
  for(const id of ['rail_crossbody','falling_cross','rockslide_cross','canyon_press','runway_kick','scythe_sweep',
    'orbit_sweep','backspin_sweep','pendulum_sweep','spring_uppercut','hawk_hook','meteor_high_punch','thunder_high_punch']){
   const r=await flightRig(id,{ids,slot});
   assert.ok(r.floor>=-2&&r.step<255,JSON.stringify(r));
   if(id==='runway_kick')assert.ok(r.gap<210&&r.other<210,JSON.stringify(r));
   if(['hawk_hook','meteor_high_punch','thunder_high_punch'].includes(id))assert.ok(r.gap<218,JSON.stringify(r));
   if(['rail_crossbody','falling_cross','rockslide_cross','canyon_press'].includes(id))
    assert.ok(r.gap>=210&&r.gap<395,JSON.stringify(r));
  }
 }
});
