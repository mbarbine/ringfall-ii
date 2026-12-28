// tests/gameplay-rope-press-identity.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {releaseRopeFollowup,pendingRopeFollowup} from '../src/local-rope-followup.js';

// Stage crossing boundaries; this harness does not execute match authority.
function fixture(seat,entering){
 const m={version:39,phase:'live',tick:100,options:{mode:'singles'}};
 const f={slot:seat,mode:entering?'ring-in':'ring-out',duration:30,age:22,actionInstance:7,outside:entering};
 const p={slot:1-seat,mode:'ready',outside:!entering};
 const notes=[];
 const note=(cmd,status,reason)=>notes.push([cmd.pressId,cmd.act,status,reason??null]);
 const send=cmd=>releaseRopeFollowup(m,f,p,cmd??{},note);
 const open=()=>{m.tick+=8;Object.assign(f,{mode:'ready',age:0,actionInstance:8,outside:!entering});};
 return {m,f,p,notes,send,open};
}
for(const seat of [0,1])for(const entering of [true,false]){
 const scope=`seat ${seat} ${entering?'entering':'exiting'}`;
 test(`${scope}: duplicate grapple does not rebook the reserved edge`,()=>{
  const {m,f,send,open,notes}=fixture(seat,entering);
  assert.equal(send({act:'grapple',pressId:8,x:1}).act,null);
  m.tick++;f.age++;
  assert.deepEqual(send({act:'grapple',pressId:8,x:-1}),{x:-1,act:null});
  assert.deepEqual(notes,[[8,'grapple','queued','rope-crossing']]);
  open();assert.deepEqual(send(),{act:'grapple',pressId:8,x:1});
  assert.deepEqual(notes,[[8,'grapple','queued','rope-crossing'],[8,'grapple','dispatched',null]]);
 });
 test(`${scope}: stale incompatible action cannot replace queued strikes`,()=>{
  const {m,f,send,open,notes}=fixture(seat,entering);
  send({act:'punch',pressId:8});send({act:'kick',pressId:9});
  assert.deepEqual(send({act:'jump',pressId:8,run:true}),{run:true,act:null});
  assert.equal(pendingRopeFollowup(m,f),'punch');
  open();assert.deepEqual(send({act:'grapple',pressId:9}),{act:'punch',pressId:8});
  m.tick++;f.age++;assert.deepEqual(send(),{act:'kick',pressId:9});
  assert.deepEqual(notes,[[8,'punch','queued','rope-crossing'],[9,'kick','queued','rope-crossing'],[8,'punch','dispatched',null],[9,'kick','dispatched',null]]);
 });
 test(`${scope}: a genuinely newer incompatible action still replaces the reservation`,()=>{
  const {m,f,send,notes}=fixture(seat,entering);
  send({act:'punch',pressId:8});assert.deepEqual(send({act:'jump',pressId:9}),{act:'jump',pressId:9});
  assert.equal(pendingRopeFollowup(m,f),null);
  assert.deepEqual(notes,[[8,'punch','queued','rope-crossing'],[8,'punch','canceled','replaced']]);
 });
 test(`${scope}: physical Guard still cancels a reserved action even with a repeated ID`,()=>{
  const {m,f,send,notes}=fixture(seat,entering);
  send({act:'punch',pressId:8});assert.deepEqual(send({act:'punch',pressId:8,guard:true}),{act:'punch',pressId:8,guard:true});
  assert.equal(pendingRopeFollowup(m,f),null);
  assert.deepEqual(notes,[[8,'punch','queued','rope-crossing'],[8,'punch','canceled','defense']]);
 });
}
