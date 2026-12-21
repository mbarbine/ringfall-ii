import test from 'node:test';
import assert from 'node:assert/strict';
import {roster,venues,moves} from '../src/league.js';
import {createMatch,step} from '../src/simulation.js';

for(const {id:wrestler} of roster)for(const slot of [0,1])
for(const [act,id] of [['kick','aerial_kick'],['punch','aerial_elbow'],['grapple','frog_splash'],['jump','aerial']])
for(const grounded of [false,true])test(`${wrestler} ${id} vs ${grounded?'down':'standing'} (seat ${slot+1})`,()=>{
  const ids=['chad','chad'];
  ids[slot]=wrestler;
  const venue=slot?'turkey_dome':'dome';
  const m=createMatch({mode:'singles',venue,ids,seed:17,spacing:'footwork-v3',directRoutes:'ring-v1'});
  const [a,b]=[m.players[slot],m.players[1-slot]];
  const run=(input={})=>step(m,{[slot]:input,[1-slot]:{}});
  Object.assign(a,{x:venues[venue].x-.35,z:venues[venue].z-.35});
  Object.assign(b,{x:2.2,z:1.4});
  run({act:'action',x:-1,z:-1});
  assert.equal(a.mode,'perched');
  for(let i=0;i<30;i++)run();
  if(grounded)Object.assign(b,{mode:'down',landed:true,age:30,duration:180});
  const hp=b.hp;
  run({act});
  assert.equal(a.action,id);
  const takeoff=m.events.find(e=>e.type==='takeoff'&&e.slot===slot);
  assert.ok(takeoff);
  const ticks=Math.ceil(moves[id].anticipationDuration*60);
  for(let i=0;i<=ticks+1;i++)run();
  const landed=m.events.filter(e=>e.type==='dive-hit'&&e.slot===slot);
  assert.equal(landed.length,1);
  assert.equal(landed[0].target,1-slot);
  assert.equal(landed[0].contact.outcome,'hit');
  assert.ok(Math.abs(landed[0].t-takeoff.t-ticks)<=1);
  assert.ok(m.events.some(e=>e.slot===slot&&e.move===id&&e.outcome==='hit'&&e.t===landed[0].t));
  assert.ok(b.hp<hp);
  assert.ok(!m.events.some(e=>e.type==='dive-miss'&&e.slot===slot));
  for(let i=0;i<200;i++)run();
  assert.equal(a.mode,'ready');
});
