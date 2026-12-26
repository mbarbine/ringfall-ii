// tests/target-selector-integration.test.js
// Exercise the actual committed-target module through the current directional selector.
// These are deliberately modeled actor states, not simulation or physical-input journeys.
import test from 'node:test';
import assert from 'node:assert/strict';
import {committedOpponent} from '../src/target-ownership.js';
import {selectTarget} from '../src/intent-model.js';

const pairs=[['grip','held'],['throw','thrown'],['carrier','carried'],['lock','trapped'],
 ['mat','grounded'],['cover','covered'],['snare','caught']];
const transits=['over-rope','apron','climb-in','spilling','ropehang'];
const contexts=['royale','tag'].flatMap(mode=>[0,1].map(seat=>[mode,seat]));
function fixture(mode,seat,left,right){
 const players=Array.from({length:4},(_,slot)=>({slot,id:'fighter-'+slot,mode:'ready',target:null,
   x:0,z:0,angle:0,outside:false,eliminated:false}));
 const f=players[seat],p=players[1-seat];
 const decoy=players[mode==='tag'?3-seat:2];
 const remaining=players.find(actor=>![f,p,decoy].includes(actor));
 Object.assign(f,{mode:left,target:p.slot,intentTarget:decoy.slot});
 Object.assign(p,{mode:right,target:f.slot,x:-3});
 Object.assign(decoy,{x:.45});
 // Tag teammate is even closer than the directional decoy; never legal.
 Object.assign(remaining,{x:.1,eliminated:mode!=='tag'});
 return {m:{version:39,tick:100,options:{mode},players},f,p,decoy,remaining};
}
const directed={act:'kick',x:1,z:0,run:false,guard:false};

for(const [owner,receiver] of pairs)test(`${owner}/${receiver}: selector preserves reciprocal ownership, then reacquires after loss`,()=>{
 for(const [mode,seat] of contexts)for(const [a,b] of [[owner,receiver],[receiver,owner]]){
   const {m,f,p,decoy}=fixture(mode,seat,a,b);
   const before=structuredClone(m);
   assert.equal(selectTarget(m,f,directed),p);
   assert.deepEqual(m,before,'committed selection cannot rewrite paired state');
   p.outside=true;
   assert.equal(selectTarget(m,f,directed),p,'paired boundary straddle');
   p.target=decoy.slot;
   assert.equal(committedOpponent(m,f),null);
   assert.equal(selectTarget(m,f,directed),decoy,'lost reciprocal pair falls back to legal directional selection');
   assert.equal(f.intentChoice.target,decoy.slot);
   assert.equal(f.target,p.slot,'selector must not rewrite authoritative paired target');
   p.eliminated=true;
   assert.equal(selectTarget(m,f,directed),decoy);
   // Recovery releases ownership; new acquisition is independently legal.
   f.mode='ready';
   assert.equal(selectTarget(m,f,directed),decoy);
   assert.equal(f.intentTarget,decoy.slot);
 }
});

for(const action of ['attack','rush'])test(`${action}: stable ownership, recovery, elimination and rope invalidation`,()=>{
 for(const [mode,seat] of contexts){
   const {m,f,p,decoy}=fixture(mode,seat,action,'ready');
   for(const rivalMode of ['ready','attack','stun','taunt','dodge','jump','down']){
     p.mode=rivalMode;
     assert.equal(selectTarget(m,f,directed),p,'same-surface committed action');
   }
   for(const transit of transits){
     p.mode=transit;
     assert.equal(committedOpponent(m,f),null);
     assert.equal(selectTarget(m,f,directed),decoy);
   }
   p.mode='ready';p.outside=true;
   assert.equal(committedOpponent(m,f),null);
   assert.equal(selectTarget(m,f,directed),decoy);
   p.outside=false;p.eliminated=true;
   assert.equal(selectTarget(m,f,directed),decoy);
   p.eliminated=false;f.mode='ready';
   assert.equal(selectTarget(m,f,directed),decoy);
 }
});

test('all invalid rivals return null, and a fresh legal candidate is reacquired in either seat',()=>{
 for(const [mode,seat] of contexts){
   const {m,f,p,decoy,remaining}=fixture(mode,seat,'ready','ready');
   p.eliminated=true;decoy.eliminated=true;
   assert.equal(selectTarget(m,f,directed),null);
   if(mode==='tag')assert.equal(remaining.eliminated,false);
   decoy.eliminated=false;
   assert.equal(selectTarget(m,f,directed),decoy);
   assert.equal(f.intentChoice.category,'kick');
   assert.equal(f.intentChoice.confidence,1);
 }
});

test('fresh selection remains deterministic and does not write authoritative action ownership',()=>{
 for(const [mode,seat] of contexts){
   const {m,f}=fixture(mode,seat,'ready','ready');
   const duplicate=structuredClone(m);
   const first=selectTarget(m,f,directed);
   const second=selectTarget(duplicate,duplicate.players[seat],directed);
   assert.equal(first.slot,second.slot);
   assert.deepEqual(m,duplicate);
   assert.equal(f.target,1-seat);
   assert.equal(f.mode,'ready');
 }
});
