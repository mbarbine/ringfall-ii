// tests/immediate-neutral-precedence.test.js
// An ownership reset must precede any immediate action mutation or receipt.
import test from 'node:test';
import assert from 'node:assert/strict';
import {commandFor,consumeImmediatePress,inputReceipt} from '../src/command-queue.js';

const paths=[['dodge','started','dive-roll'],['grapple','rejected','hands-full'],['jump','rejected','hands-full'],['corner','rejected','hands-full']];
for(const seat of [0,1])for(const [act,status,reason] of paths)for(const pressId of [undefined,2,3]){
  test(`seat ${seat}: neutral precedes ${reason}/${act}, id ${pressId??'absent'}`,()=>{
    const f={slot:seat,rules:39,mode:'attack',action:'jab',strikeKey:'P',age:0,duration:40,continueAt:40,target:1-seat,outside:false,stamina:100};
    const p={slot:1-seat,mode:'ready',outside:false};
    const send=(raw,tick)=>commandFor(f,raw,tick,39,p);
    send({act:'punch',pressId:1},1);send({act:'kick',pressId:2},2);
    assert.deepEqual(f.pendingPresses.map(e=>e.command.pressId),[1,2]);
    const prior=f.inputReceiptSeq,serial=f.pressSerial,last=f.lastInputPressId;
    const raw={act,neutral:true,x:1,z:-1,guard:true,run:true,...(pressId===undefined?{}:{pressId})};
    let mutations=0;
    const effect=()=>{mutations++;if(reason==='dive-roll')f.stamina-=9;return true;};
    assert.equal(consumeImmediatePress(f,raw,3,effect,status,reason),false);
    assert.equal(mutations,0);assert.equal(f.stamina,100);assert.equal(f.inputReceiptSeq,prior);
    assert.equal(f.pressSerial,serial);assert.equal(f.lastInputPressId,last);
    assert.deepEqual(send(raw,3),{x:0,z:0,guard:false,run:false,act:null,neutral:true});
    assert.equal(f.pendingPresses.length,0);assert.equal(f.inputGuard,false);
    const terminal=(id)=>(f.inputReceipts??[]).filter(r=>r.pressId===id&&['started','rejected','canceled','expired'].includes(r.status));
    for(const id of [1,2])assert.deepEqual(terminal(id).map(r=>[r.status,r.reason]),[['canceled','ownership']]);
    assert.equal(terminal(3).length,0);
    f.mode='ready';
    const fresh={act,pressId:3};
    assert.equal(consumeImmediatePress(f,fresh,4,effect,status,reason),true);
    assert.equal(mutations,1);assert.equal(f.stamina,reason==='dive-roll'?91:100);
    assert.deepEqual(terminal(3).map(r=>[r.status,r.reason,r.pressedAt]),[[status,reason,4]]);
    assert.equal(consumeImmediatePress(f,fresh,5,effect,status,reason),false);
    assert.equal(mutations,1);
    assert.equal(terminal(3).length,1);
  });
}
// A CPU command ordinarily has no physical press ID; neutral must not mutate it either.
for(const seat of [0,1])test(`seat ${seat}: neutral CPU command cannot trigger an immediate effect`,()=>{
  const f={slot:seat,rules:39,mode:'down',stamina:100};let effects=0;
  assert.equal(consumeImmediatePress(f,{cpu:true,neutral:true,act:'dodge'},1,()=>{effects++;return true;},'started','dive-roll'),false);
  assert.equal(effects,0);assert.equal(f.inputReceipts,undefined);
  assert.equal(consumeImmediatePress(f,{cpu:true,act:'dodge'},2,()=>{effects++;return true;},'started','dive-roll'),true);
  assert.equal(effects,1);assert.equal(f.inputReceipts,undefined);
});
