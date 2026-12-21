// tests/continuity-review.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {continuitySequence,targets} from '../tools/continuity-sequence.js';
import {sample} from '../tools/continuity-rigs.mjs';
import {landingContact,landingObstacle} from '../src/material-impact.js';
import {railContact} from '../src/secondary-motion.js';

test('ringside grip can throw from zero reserve and only the struck fixture responds',()=>{
 const kinds=new Set();
 for(const id of targets)for(const ids of [['atlas','chelsea'],['chelsea','wrecking_ball']])for(const slot of [0,1]){
  const seen=new Set();
  const r=continuitySequence(id,{ids,slot,observe(m,receiver){
   if(receiver.mode!=='down' || !receiver.landed || m.tick-receiver.sell.t>=12)return;
   const hit=landingContact(m.events,receiver.slot,m.tick,receiver.age);
   const contact=landingObstacle(m.events,hit);
   assert.equal(contact?.kind,id.replace('Left',''));
   kinds.add(contact.lift);
   seen.add(m.tick);
  }});
  assert.deepEqual([...seen],Array.from({length:12},(_,i)=>r.events.find(e=>e.type==='throw').t+i));
  assert.ok(r.done>69);
  assert.deepEqual(r.events.filter(e=>e.type==='break').map(e=>e.prop),[id]);
  assert.equal(r.events.find(e=>e.type==='throw').id,'crater_spinebuster');
 }
 assert.equal(kinds.size,targets.length);
});

test('a board may break on descent, stale, unrelated and future impacts are ignored',()=>{
 const hit={type:'throw',attacker:0,defender:1,t:69,airTicks:45,outcome:'hit'};
 const board={type:'break',slot:0,target:1,t:64,prop:'table',moveId:'env_table_crash'};
 assert.equal(landingObstacle([board,hit],hit).kind,'table');
 for(const invalid of [{t:70},{t:30},{target:3},{slot:2},{type:'grip'},
  {prop:'rail',moveId:'env_rail_crash'},{moveId:'env_rail_crash'},{moveId:null}])
  assert.equal(landingObstacle([{...board,...invalid}],hit),null);
 for(const wrong of [{outcome:'block'},{type:'punch'},{airTicks:3}])
  assert.equal(landingObstacle([board],{...hit,...wrong}),null);
});

test('the leading boot stays on the approach side across both halves of the barricade',()=>{
 for(const side of [1,-1]){
  const m={players:[{z:side}]},f={target:0,z:-side};
  for(const z of [-.22,0,.22]){
   const p={x:0,y:.25,z};
   railContact(m,f,{x:0,z:0},p,0,.08);
   assert.ok(Math.abs(side*p.z-.44)<1e-6);
  }
  const high={x:0,y:1.7,z:0};
  railContact(m,f,{x:0,z:0},high,0,.08);
  assert.equal(high.z,0);
 }
});

test('the parried running boot returns to support through check and reel',async()=>{
 for(const [ids,slot] of [[['sonny','wrecking_ball'],0],[['atlas','chelsea'],0],[['atlas','chelsea'],1]]){
  for(const worn of [false,true]){
   const id='return_sweep_kick';
   assert.equal(continuitySequence(id,{ids,slot,worn}).events.at(-1).reaction,worn?'reel':'check');
   const r=await sample(id,ids,slot,false,false,worn);
   assert.ok(r.peak<210 && r.feet<250 && r.low>=-3,JSON.stringify(r));
  }
  const hook=await sample('check_hook',ids,slot);
  assert.ok(hook.gap<155 && hook.feet<250,JSON.stringify(hook));
 }
});

test('side toss rotates through release, transfers onto the floor and stays grounded',async()=>{
 for(const [ids,slot] of [[['sonny','wrecking_ball'],1],[['atlas','chelsea'],0],[['atlas','chelsea'],1]]){
  const r=await sample('tide_side_toss',ids,slot);
  assert.ok(r.peak<260 && r.turn<26 && r.head<405 && r.seam<10 && r.low>=-3,JSON.stringify(r));
 }
});
test('rail clearance stays continuous through solver activation and the chair lift shares its load',async()=>{
 for(const [light,reduced] of [[false,false],[true,false],[false,true]]){
  const r=await sample('rail',['atlas','chelsea'],1,light,reduced);
  assert.ok(r.feet<340 && r.seam<10 && r.landing<130,JSON.stringify(r));
 }
 const r=await sample('chair',['chelsea','wrecking_ball'],0);
 assert.ok(r.peak<250 && r.low>=-3,JSON.stringify(r));
});
