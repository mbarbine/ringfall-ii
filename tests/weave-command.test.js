// tests/weave-command.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {reserveWeaveReply,releaseWeaveReply} from '../src/weave-command.js';
const fixture=(side=1,evaded=true,open=true,accepted=true)=>{
 const f={mode:'dodge',slot:side===1?0:1,guardContact:{impact:100,side,evaded}},p={slot:1-f.slot},rows=[];
 const receipt=(_f,t,cmd,status,reason,detail)=>rows.push({t,id:cmd.pressId,status,reason,...detail});
 let completed=0;
 const api={ready(f){assert.equal(f.weaveReply,null);f.mode='ready';f.guardContact=null;},returnOpen:()=>open,inputReceipt:receipt,
  answerParry(m,f,p,cmd){assert.equal(f.activePressId,cmd.pressId);if(!accepted)return false;f.mode='attack';f.action='return_high_cross';f.target=p.slot;f.actionInstance=7;return true;},completeTransition(){completed++;}};
 return {f,p,rows,api,receipt,completed:()=>completed};
};
test('each seat retains the first eligible physical return without overwriting it',()=>{
 for(const side of [-1,1]){
  const {f,p,rows,api,receipt,completed}=fixture(side);
  reserveWeaveReply(f,{act:'kick',pressId:1},100,receipt);
  const cmd={act:'punch',pressId:2,x:1};reserveWeaveReply(f,cmd,101,receipt);cmd.x=0;
  reserveWeaveReply(f,{act:'kick',pressId:3},102,receipt);
  assert.equal(f.weaveReply.pressId,2);assert.equal(f.weaveReply.x,1);
  releaseWeaveReply({tick:109},f,p,f.guardContact,api);
  assert.deepEqual(rows.map(r=>[r.id,r.status]),[[1,'rejected'],[2,'queued'],[3,'rejected'],[2,'started']]);
  assert.equal(rows.at(-1).actionInstance,7);assert.equal(f.activePressId,null);assert.equal(completed(),1);
 }
});
test('unconfirmed, expired and unaffordable returns close once and cannot create a phantom attack',()=>{
 for(const [evaded,open,accepted,status] of [[false,true,true,'canceled'],[true,false,true,'canceled'],[true,true,false,'rejected']]){
  const {f,p,rows,api,receipt,completed}=fixture(1,evaded,open,accepted);
  reserveWeaveReply(f,{act:'punch',pressId:8},101,receipt);
  releaseWeaveReply({tick:109},f,p,f.guardContact,api);
  assert.deepEqual(rows.map(r=>r.status),['queued',status]);assert.equal(f.mode,'ready');assert.equal(f.weaveReply,null);assert.equal(completed(),0);
 }
});
