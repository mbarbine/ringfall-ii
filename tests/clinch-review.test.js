// tests/clinch-review.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {calls,clinchSequence} from '../tools/clinch-sequence.js';
import {scenarios,verifyClinch} from '../tools/clinch-matrix.mjs';
import {arcs} from '../src/infighting.js';
import {createMatch,step} from '../src/simulation.js';
import {gripPolicy} from '../src/grip-policy.js';
import {guidance} from '../src/controls.js';
import {callChoices} from '../src/call-pad.js';
import {sample} from '../tools/clinch-rigs.mjs';

test('every clinch arc has a player input including the three positional shortcuts',()=>{
 assert.deepEqual(Object.keys(calls).sort(),Object.keys(arcs).sort());
 const r=clinchSequence('short_hook');
 assert.throws(()=>verifyClinch({...r,events:[...r.events,r.events[0]]},r.id));
 assert.throws(()=>verifyClinch(r,'tie_knee'));
});
for(const id in calls)test(id+' from either seat, early queue, zero reserve slam and both counters',()=>{
 for(const slot of [0,1])scenarios(id,slot);
});

test('three clean hits earn one finish, a new strike starts over and expired links cannot score',()=>{
 const three=['punch','kick','headbutt'],four=[...three,'punch'];
 const run=opts=>clinchSequence('short_hook',{sequence:three,...opts});
 const chain=r=>r.events.filter(e=>e.outcome==='hit').map(e=>e.link);
 assert.deepEqual(chain(run()),[1,2,3,4]);
 assert.deepEqual(chain(run({sequence:four})),[1,2,3,1,null]);
 assert.deepEqual(chain(run({spacing:18})),[1,2,3,4]);
 assert.deepEqual(chain(run({spacing:19})),[1,1,1,null]);
 for(const policy of ['entry-only-v1','entry-only-v2'])
  assert.deepEqual(chain(run({policy,sequence:four})),[1,2,3,4,4]);
});

test('the post-block window closes after 16 ticks and the ordinary tap is not a paid reversal',()=>{
 for(const reply of ['escape','reverse']){
  const r=clinchSequence('collar_slap',{block:true,delay:17,reply});
  assert.deepEqual(r.counter,{a:'grip',b:'held',rear:false});
  assert.equal(r.events.length,1);
 }
});

function grip(slot=0){
 const m=createMatch({mode:'singles',venue:'dome',gripPolicy,seed:17});
 const a=m.players[slot],b=m.players[1-slot];
 Object.assign(a,{x:-.5,z:0,angle:Math.PI/2});
 Object.assign(b,{x:.5,z:0,angle:-Math.PI/2});
 const play=(edge={},reply={})=>step(m,{[slot]:edge,[1-slot]:reply});
 const tip=()=>guidance(m,b,{});
 const choices=()=>callChoices(m,b,a,tip(),false,null);
 const names=()=>choices().map(c=>c.name);
 play({act:'grapple'});
 return {a,b,m,play,tip,choices,names};
}

test('guard cost, reversal cost and caught-arm escape agree with the buttons in both seats',()=>{
 for(const slot of [0,1])for(const reserve of [3,4,8,9,11,12]){
  const {m,a,b,play,tip,choices,names}=grip(slot);
  while(m.tick<24)play();
  b.stamina=reserve;
  play({act:'smack'},{guard:true});
  assert.equal(tip().cue.includes('Guard the strike'),reserve>=4);
  for(let i=0;i<arcs.collar_slap.contact;i++)play({},{guard:true});
  assert.equal(a.inside.outcome,reserve<4?'hit':'block');
  assert.deepEqual(names(),reserve<9?['Tap to escape']:reserve<12?['Escape']:['Reverse','Escape']);
  assert.equal(tip().counter,reserve>=9);
  play({},choices()[0].command);
  if(reserve<9){
   assert.equal(b.breakout.points,1);
   assert.deepEqual(names(),[]);
   play();play();assert.deepEqual(names(),['Tap to escape']);
  }else if(reserve<12)assert.deepEqual([a.mode,b.mode],['stun','ready']);
  else assert.ok(b.rear&&b.mode==='grip');
 }
});
test('escape taps release a held wrestler and early reversal can only switch twice',()=>{
 const {play,a,b,m,choices,names}=grip();
 while(m.tick<5)play();
 assert.deepEqual(names(),['Reverse','Tap to escape']);
 const reverse=choices()[0].command;
 play({},reverse);
 assert.equal(b.switches,1);
 while(b.age<11)play();
 play(reverse);
 assert.equal(a.switches,2);
 while(a.age<11)play();
 assert.deepEqual(names(),['Tap to escape']);
 play({},reverse);
 assert.equal(b.mode,'held');
 assert.equal(b.breakout.points,1);
 while(b.mode==='held'&&m.tick<80){
  play();play();
  const tap=choices().find(c=>c.name==='Tap to escape');
  if(tap)play({},tap.command);
 }
 assert.equal(b.mode,'ready');
 assert.ok(m.tick<80);
});
test('extreme sizes keep their height match on entry and shorten the slap windup',async()=>{
 for(const ids of [['atlas','chelsea'],['wrecking_ball','chelsea'],['chelsea','wrecking_ball']]){
  for(const id of ['collar_slap','tie_headbutt','clinching_knee']){
   const r=await sample(id,{ids,slot:1});
   assert.equal(r.move,id);
   assert.ok(r.entry<12&&r.hip<90&&r.hand<190&&r.rest<15,JSON.stringify(r));
  }
 }
});

test('long thighs clear the torso axis at contact on short opponents',async()=>{
 for(const [ids,slot] of [[['chelsea','thomas'],1],[['wrecking_ball','gil'],0],[['chelsea','wrecking_ball'],0]]){
  for(const call of ['tie_knee','lotus_knee','meia_knee','anchor_knee','clinching_knee']){
   const r=await sample(call,{ids,slot});
   assert.ok(arcs[r.move].knee);
   assert.ok(r.gap>=145&&r.gap<=215,JSON.stringify(r));
  }
 }
});
