// tests/gameplay-rope-cancel-retry.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {releaseRopeFollowup,pendingRopeFollowup} from '../src/local-rope-followup.js';
import {noteLocalReservation} from '../src/local-reservation-receipt.js';

function fixture(slot,entering){
 const m={version:39,phase:'live',tick:100,options:{mode:'singles'}};
 const f={slot,mode:entering?'ring-in':'ring-out',age:20,duration:28,actionInstance:4,outside:entering};
 const p={slot:1-slot,mode:'ready',outside:!entering};
 const history=[],events=[];
 const note=(command,status,reason)=>{
  events.push([command.pressId,status,reason]);
  noteLocalReservation(history,command,status,reason);
 };
 const press=(pressId,act='kick')=>{
  history.push({pressId,act,status:'dispatched',at:1000+pressId});
  return {act,pressId,pressedAt:1000+pressId,requestedAct:act,x:1,z:0,run:true};
 };
 const send=(command={})=>releaseRopeFollowup(m,f,p,command,note);
 const ready=()=>{m.tick=108;Object.assign(f,{mode:'ready',age:0,actionInstance:5,outside:!entering});};
 return {m,f,p,history,events,press,send,ready};
}

const endings=[
 ['posture',x=>{x.p.mode='down';},'canceled','target-changed'],
 ['floor',x=>{x.p.outside=!x.p.outside;},'canceled','target-changed'],
 ['expiry',x=>{x.m.tick=110;},'expired','crossing-expired'],
 ['interruption',x=>{x.f.mode='stun';},'canceled','interrupted'],
 ['result',x=>{x.m.result={winner:1};},'canceled','unavailable'],
 ['guard',()=>{},'canceled','defense',{guard:true}],
 ['neutral',()=>{},'canceled','ownership',{neutral:true}],
];
for(const slot of [0,1])for(const entering of [true,false]){
 for(const [name,change,status,reason,controls={}] of endings)test(`retry at ${name} cannot revive canceled rope edge (${slot}/${entering})`,()=>{
  const x=fixture(slot,entering),edge=x.press(1);
  assert.equal(x.send(edge).act,null);
  change(x);
  const retry={...edge,...controls,x:-1,z:1,run:false};
  assert.deepEqual(x.send(retry),{act:null,x:-1,z:1,run:false,...controls});
  assert.deepEqual(x.events,[[1,'queued','rope-crossing'],[1,status,reason]]);
  assert.deepEqual(x.history,[{pressId:1,act:'kick',at:1001,status,reason}]);
  assert.equal(pendingRopeFollowup(x.m,x.f),null);
  x.ready();x.p.mode='ready';x.p.outside=x.f.outside;delete x.m.result;
  assert.equal(x.send().act,undefined);
 });
 test(`old head cannot be revived when an already-open tail loses its target (${slot}/${entering})`,()=>{
  const x=fixture(slot,entering),first=x.press(1,'punch'),second=x.press(2,'kick');
  x.send(first);x.send(second);x.ready();assert.deepEqual(x.send(),first);
  x.f.mode='attack';x.m.tick++;x.p.mode='down';
  assert.deepEqual(x.send(first),{act:null,x:1,z:0,run:true});
  assert.deepEqual(x.events,[[1,'queued','rope-crossing'],[2,'queued','rope-crossing'],[1,'dispatched',undefined],[2,'canceled','target-changed']]);
  assert.equal(x.history[1].status,'canceled');
 });
 test(`a fresh deliberate ground input survives cancellation (${slot}/${entering})`,()=>{
  const x=fixture(slot,entering),old=x.press(1);
  x.send(old);x.ready();x.p.mode='down';
  const fresh=x.press(2,'punch');assert.deepEqual(x.send(fresh),fresh);
  assert.deepEqual(x.history.map(e=>e.status),['canceled','dispatched']);
 });
 test(`another seat's equal press ID is not suppressed (${slot}/${entering})`,()=>{
  const x=fixture(slot,entering),old=x.press(1);x.send(old);
  const other={act:'punch',pressId:1,x:0,z:1};
  assert.deepEqual(releaseRopeFollowup(x.m,x.p,x.f,other),other);
  assert.deepEqual(x.events,[[1,'queued','rope-crossing'],[1,'canceled','target-changed']]);
 });
 test(`valid queued retry still drains one original edge (${slot}/${entering})`,()=>{
  const x=fixture(slot,entering),old=x.press(1);x.send(old);x.ready();
  assert.deepEqual(x.send({...old,x:-1}),old);
  assert.equal(x.send().act,undefined);
  assert.deepEqual(x.events,[[1,'queued','rope-crossing'],[1,'dispatched',undefined]]);
 });
}
