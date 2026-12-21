// tests/ride-review.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {rideSequence as play,rideScenes} from '../tools/ride-sequence.js';
import {qualifyRide} from '../tools/ride-matrix.mjs';
import {holdResponse} from '../src/mat-pose.js';
import {mountBudget} from '../src/free-mount.js';
import {guidance} from '../src/controls.js';
import {callChoices} from '../src/call-pad.js';

for(const slot of [0,1]){
 test('Open Rules keeps its strikes, escapes and recorded press identities in seat '+slot,()=>{
  for(const [i,[,o]] of rideScenes.entries()){
   const r=play({...o,slot});
   qualifyRide(i,r);
   assert.deepEqual(r,play({...o,slot}));
  }
 });
 test('Only one follow-up fits the recovery window and no blocked contact reopens it in seat '+slot,()=>{
  for(const guard of [false,true])for(const tick of [36,37,40]){
   let open;
   const r=play({slot,guard,commands:{28:'punch',[tick]:'kick',68:'dodge'},observe(m,b,a){
    if(m.tick!==tick-1)return;
    const tip=guidance(m,a,{});
    open=callChoices(m,a,b,tip,false).some(c=>c.command.act==='kick');
    assert.equal(tip.grab,'Wait');
    assert.equal(tip.kick,open?'Body hook':'Wait');
   }});
   assert.equal(open,!guard&&tick>=37);
   assert.equal(r.events.some(e=>e.move==='mat_body_hook'),open);
  }
  for(const [next,reason] of [[{commands:{38:'dodge'}},'defense'],[{defend:{38:'dodge'}},'escaped'],[{commands:{41:'smack'}},'replaced']]){
   const r=play({slot,defend:next.defend,commands:{28:'punch',37:'kick',...next.commands,70:'dodge'}});
   assert.equal(r.events.some(e=>e.move==='mat_body_hook'),false);
   assert.equal(r.owner.find(e=>e.pressId===37&&e.status==='canceled')?.reason,reason);
  }
  const r=play({slot,commands:{28:'punch',37:'kick',38:'slam',62:'dodge'}});
  assert.equal(r.owner.find(e=>e.pressId===38).status,'rejected');
  assert.equal(r.events.filter(e=>e.move==='mat_body_hook').length,1);
 });
}
test('The next beat reserves upkeep once, even when the tap arrived before tick 45',()=>{
 for(let age=40;age<=45;age++){
  const matPlay={freestyle:true,landed:true,freeReady:45,freeCount:1};
  assert.equal(mountBudget({age,matPlay,stamina:8}),age<45?7:8);
 }
});
test('Pressure moves both rigs only after a debit, decays on release and respects reduced motion',()=>{
 for(const guard of [false,true]){
  const samples=[];
  play({commands:{28:'grapple',51:'grapple',67:'dodge'},guard,observe(m,b,a){
   if(!a.matPlay)return;
   const sample=holdResponse(a.matPlay,a.age,false);
   assert.equal(holdResponse(a.matPlay,a.age,true),sample*.28);
   samples[m.tick]=sample;
  }});
  assert.equal(samples[45],0);
  assert.equal(samples[49],guard?.48:1);
  assert.ok(samples[51]>samples[52]&&samples[52]>0);
  assert.equal(samples[60],0);
 }
});
