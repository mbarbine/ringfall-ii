// tests/weave-retransmission.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {commandFor,inputReceipt} from '../src/command-queue.js';
import {reserveWeaveReply,releaseWeaveReply} from '../src/weave-command.js';
for(const slot of [0,1])test('duplicate reserved weave command retains ownership, seat '+slot,()=>{
 const f={slot,rules:39,mode:'dodge',guardContact:{impact:100,evaded:true},pendingPresses:[],inputReceipts:[]},p={slot:1-slot};
 const input={act:'punch',pressId:2};
 reserveWeaveReply(f,commandFor(f,input,101,39,p),101,inputReceipt);
 for(let tick=102;tick<=105;tick++){
  assert.equal(commandFor(f,input,tick,39,p).act,null);
  assert.equal(f.inputReceipts.length,1);
 }
 releaseWeaveReply({tick:109},f,p,f.guardContact,{ready:f=>{f.mode='ready';f.guardContact=null;},returnOpen:()=>true,
  answerParry:(m,f)=>{assert.equal(f.activePressId,2);f.mode='attack';f.action='return_high_cross';f.actionInstance=3;return true;},
  inputReceipt,completeTransition:()=>{}});
 assert.deepEqual(f.inputReceipts.map(r=>[r.pressId,r.status,r.reason]),[[2,'queued','weave-return'],[2,'started','weave-return']]);
 assert.equal(f.inputReceipts[1].pressedAt,101);
 assert.equal(f.inputReceipts[1].actionInstance,3);
});
