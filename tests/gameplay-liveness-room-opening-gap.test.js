// tests/gameplay-liveness-room-opening-gap.test.js
// Missing opening snapshots do not suspend an eligible room's service clock.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createCombatLiveness} from '../src/combat-liveness.js';

test('missing or malformed opening packets preserve frame/input service and the full render gap',()=>{
 const p=createCombatLiveness(),id={};
 p.matchActivity({tick:0},true,0,false,id);p.sample('render',0,0);
 for(let at=16;at<=5120;at+=16){
  p.matchActivity(at%48===0?{tick:NaN}:at%48===16?null:{tick:0},true,at,false,id);
  p.sample('frame',at);p.sample('input',at);
 }
 const r=p.report(5120);
 assert.equal(r.opening,true);assert.equal(r.active,false);
 assert.equal(r.openingChannels.frame.samples,320);
 assert.equal(r.openingChannels.input.samples,320);
 assert.equal(r.openingChannels.input.maxGapMs,16);
 assert.equal(r.openingChannels.render.ageMs,5120);
 assert.equal(r.openingChannels.render.maxGapMs,5120);
 p.matchActivity({tick:1},true,5136,false,id);p.sample('authority',5136,1);
 const live=p.report(5136);
 assert.equal(live.active,true);assert.equal(live.opening,false);
 assert.equal(live.openingChannels.render.maxGapMs,5136);
 assert.equal(live.channels.authority.advances,1);
});

test('missing same-epoch opening packet does not erase a completed synchronous stage',()=>{
 let clock=0;const p=createCombatLiveness({now:()=>clock}),id={};
 p.matchActivity({tick:0},true,0,false,id);
 p.measureStage('input',()=>{clock=5000;p.matchActivity(null,true,clock,false,id);});
 const r=p.report(clock);
 assert.equal(r.opening,true);assert.equal(r.openingStages.input.samples,1);
 assert.equal(r.openingStages.input.maxSelfMs,5000);
});

test('unobserved room, replacement epoch, and explicit suspension never inherit opening admission',()=>{
 const p=createCombatLiveness(),a={},b={};
 p.matchActivity(null,true,0,false,a);assert.equal(p.report(0).opening,false);
 p.matchActivity({tick:0},true,16,false,a);
 p.matchActivity(null,true,32,false,b);assert.equal(p.report(32).opening,false);
 p.matchActivity({tick:0},true,48,false,b);
 p.matchActivity(null,false,64,false,b);assert.equal(p.report(64).opening,false);
 p.matchActivity(null,true,5000,false,b);assert.equal(p.report(5000).opening,false);
 p.matchActivity({tick:0},true,5016,false,b);assert.equal(p.report(5016).opening,true);
 assert.equal(p.report(5016).openingChannels.input.ageMs,0);
});

test('local invalid opening tick preserves existing local observation semantics',()=>{
 const p=createCombatLiveness(),match={tick:0};
 p.matchActivity(match,true,0);match.tick=NaN;
 p.matchActivity(match,true,16);assert.equal(p.report(16).opening,false);
});
