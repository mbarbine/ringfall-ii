// tests/rope-review.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {ropeSequence as play} from '../tools/rope-sequence.js';
import {cases,qualify} from '../tools/rope-matrix.mjs';
import {canCover} from '../src/simulation.js';
import {ropeAdvice,checkOnPress,slipOnPress} from '../src/rope-exchange.js';

for(const slot of [0,1]){
 test('Whip and splash resolve once with the correct initiator, seat '+slot,()=>{
  for(const [name,opts] of Object.entries(cases)){
   const run=play({...opts,slot,live:true});
   qualify(name,run);
   assert.deepEqual(run,play({...opts,slot,live:true}));
   assert.equal(run.events[2].tick,opts.corner?95:82);
   if(run.launch)assert.equal(run.launch.tick,129);
  }
 });
 test('Check and slip hints predict each legal boundary, seat '+slot,()=>{
  for(const [key,name,first,last,type] of [['check','Stop short',119,165,'rush-check'],['slip','Slip',166,185,'pad-crash']]){
   for(const t of [first-1,first,last,last+1]){
    let offer;
    const run=play({slot,corner:true,[key]:t,observe(m,b,a){
     if(m.tick===t-1){
      offer=(key==='check'?ropeAdvice(m,a,b):ropeAdvice(m,b,a))?.name;
      assert.equal(key==='check'?checkOnPress(m,a):slipOnPress(m,b),offer===name);
     }
    }});
    const legal=t>=first&&t<=last;
    assert.equal(offer===name,legal);
    assert.equal(run.events.at(-1).type,legal?type:'splash');
    assert.equal((key==='check'?run.owner:run.target).at(-1).status,legal?'started':'rejected');
   }
  }
 });
 test('Corner paths clear the attacker, preserve the pin and stay continuous, seat '+slot,()=>{
  for(const x of [-1,1])for(const z of [-1,1])for(const slip of [0,175]){
   let previous,cover=false,closest=Infinity,travel=0;
   const r=play({slot,corner:true,slip,direction:{x,z},live:true,observe(m,b,a){
    if(m.tick<175||m.tick>220)return;
    closest=Math.min(closest,Math.hypot(a.x-b.x,a.z-b.z));
    if(previous)travel=Math.max(travel,Math.hypot(b.x-previous[0],b.z-previous[1]),Math.hypot(a.x-previous[2],a.z-previous[3]));
    previous=[b.x,b.z,a.x,a.z];
    cover ||= canCover(m,a,b);
   }});
   assert.ok(closest>.48 && travel<.13,JSON.stringify({x,z,slip,closest,travel}));
   assert.equal(!!cover,!slip);
   assert.equal(r.events.at(-1).type,slip?'pad-crash':'splash');
  }
 });
}
test('Return input keeps its identity, resists duplicates and can be canceled up to launch',()=>{
 const r=play({reply:121,defend:{122:{act:'punch'}}});
 assert.deepEqual(r.target.map(e=>[e.pressId,e.status]),[[121,'queued'],[122,'rejected'],[121,'started']]);
 assert.equal(r.launch.press,121);
 assert.equal(r.events.filter(e=>e.type==='rally').length,1);
 const cancel=play({reply:121,cancel:129});
 assert.equal(cancel.launch,undefined);
 assert.equal(cancel.target.at(-1).reason,'defense');
 for(const opts of [{reply:121,observe(m,b,a){if(m.tick===122)a.x-=1.5;}},{reply:119}]){
  const miss=play(opts);
  assert.equal(miss.ownerLoss,0);
  assert.equal(miss.launch,undefined);
  assert.ok(['range','out-of-range'].includes(miss.target.at(-1).reason));
 }
});
test('Previous singles policy keeps its original rope clock and early miss',()=>{
 const r=play({policy:'entry-only-v4',reply:121});
 assert.equal(r.events[2].tick,81);
 assert.equal(r.events.at(-1).type,'miss');
 assert.equal(r.ownerLoss,0);
 assert.equal(r.target.length,0);
});

test('the practice cue respects the longer lesson and the defender seat',()=>{
 for(const slot of [0,1]){
  const attacker={slot:1-slot,mode:'rush',rush:{},age:0,duration:80};
  const defender={slot,mode:'cornered',target:1-slot};
  const m={version:39,players:slot?[attacker,defender]:[defender,attacker],options:{mode:'training',drill:'slip'}};
  for(const left of [38,37,23,22,3,2]){
   attacker.age=80-left-slot;
   assert.equal(slipOnPress(m,defender),left>=3&&left<=37);
   assert.equal(slipOnPress({...m,options:{mode:'training',drill:'timing'}},defender),left>=3&&left<=22);
  }
  attacker.rush.check={};
  attacker.age=65;
  assert.equal(slipOnPress(m,defender),false);
 }
});
