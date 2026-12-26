// tests/stale-authority-receipts.test.js
// Exercise the real scheduler with staged recovery, not native impact or rendering.
import test from 'node:test';
import assert from 'node:assert/strict';
import {commandFor,inputReceipt} from '../src/command-queue.js';

const terminal=['started','rejected','canceled','expired'];
const actions=['punch','kick','headbutt','dodge','jump','grapple'];
function fixture(seat){
 const f={slot:seat,rules:39,mode:'ready',outside:false,stamina:100};
 const p={slot:1-seat,mode:'ready',outside:false};
 const send=(tick,raw={})=>commandFor(f,raw,tick,39,p);
 const rows=id=>(f.inputReceipts??[]).filter(r=>r.pressId===id&&terminal.includes(r.status));
 return {f,p,send,rows};
}
for(const seat of [0,1])for(const act of actions)for(const status of terminal)for(const release of [false,true]){
 test(`seat ${seat}: evicted ${status}/${act} cannot invent another terminal (${release?'queued release':'ready'})`,()=>{
  const {f,send,rows}=fixture(seat);
  const first=send(1,{act,pressId:1});
  assert.equal(first.act,act);assert.equal(first.pressId,1);
  inputReceipt(f,1,first,status,'original');
  assert.deepEqual(rows(1).map(r=>r.status),[status]);
  // Each following edge is genuinely claimed by the scheduler; receipts close it in the fixture.
  for(let id=2;id<=20;id++){
   const cmd=send(id,{act:'punch',pressId:id});
   assert.equal(cmd.pressId,id);assert.equal(cmd.act,'punch');inputReceipt(f,id,cmd,'started');
  }
  assert.equal(rows(1).length,0);assert.equal(f.lastInputPressId,20);
  if(release){
   Object.assign(f,{mode:'attack',action:'jab',strikeKey:'P',age:0,duration:40,continueAt:40,target:1-seat});
   assert.equal(send(21,{act:'kick',pressId:21,x:-1,z:0}).act,null);
   assert.equal(f.pendingPresses.length,1);f.age=39;
  }
  const before=structuredClone(f.inputReceipts),seq=f.inputReceiptSeq,feedback=structuredClone(f.inputFeedback);
  const cmd=send(60,{act,pressId:1,x:1,z:-1,run:true,guard:false});
  assert.equal(f.inputReceiptSeq,seq,'expired receipt window must not resurrect the stale physical ID');
  assert.deepEqual(f.inputReceipts,before);assert.deepEqual(f.inputFeedback,feedback);
  assert.equal(rows(1).length,0);
  if(release){assert.equal(cmd.act,'kick');assert.equal(cmd.pressId,21);assert.equal(cmd.pressedAt,21);assert.equal(cmd.x,-1);inputReceipt(f,60,cmd,'started');}
  else {assert.equal(cmd.act,null);assert.equal(cmd.x,1);assert.equal(cmd.z,-1);assert.equal(cmd.run,true);}
  assert.equal(f.pendingPresses.length,0);f.mode='ready';
  const id=release?22:21,fresh=send(61,{act:'kick',pressId:id});
  assert.equal(fresh.act,'kick');assert.equal(fresh.pressId,id);inputReceipt(f,61,fresh,'started');
  assert.equal(rows(id).length,1);assert.equal(send(62,{act:'kick',pressId:id}).act,null);assert.equal(rows(id).length,1);
 });
}
// Transport and device counters are monotonic, not necessarily contiguous.
for(const seat of [0,1])test(`seat ${seat}: skipped physical IDs remain stale and do not consume the ledger`,()=>{
 const {f,send,rows}=fixture(seat);
 const first=send(1,{act:'punch',pressId:50});inputReceipt(f,1,first,'started');
 const before=structuredClone(f.inputReceipts),seq=f.inputReceiptSeq;
 for(const id of [0,1,10,49,50,1,49])assert.equal(send(2,{act:'kick',pressId:id}).act,null);
 assert.equal(f.inputReceiptSeq,seq);assert.deepEqual(f.inputReceipts,before);
 assert.equal(f.lastInputPressId,50);
 const cmd=send(3,{act:'kick',pressId:51});assert.equal(cmd.pressId,51);inputReceipt(f,3,cmd,'started');assert.equal(rows(51).length,1);
});
