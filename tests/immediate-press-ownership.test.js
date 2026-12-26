// tests/immediate-press-ownership.test.js
// Verify the actual early-edge admission and scheduler; the effect is a bounded double.
import test from 'node:test';
import assert from 'node:assert/strict';
import {commandFor,consumeImmediatePress,inputReceipt} from '../src/command-queue.js';
const terminal=new Set(['started','rejected','canceled','expired']);
const fixture=seat=>({slot:seat,rules:39,mode:'ready',outside:false,stamina:100});
const rival=seat=>({slot:1-seat,mode:'ready',outside:false});
const rows=(f,id)=>(f.inputReceipts??[]).filter(r=>r.pressId===id&&terminal.has(r.status));
const send=(f,p,raw,tick)=>commandFor(f,raw,tick,39,p);
for(const seat of [0,1]){
  for(const [act,status,reason] of [['dodge','started','dive-roll'],['grapple','rejected','hands-full'],['jump','rejected','hands-full'],['corner','rejected','hands-full']]){
    const label=`seat ${seat}: ${reason}/${act}`;
    test(`${label} claims a physical edge and does not execute a retransmission`,()=>{
      const f=fixture(seat),p=rival(seat),raw={act,pressId:17,x:1,z:0,run:true};
      let effects=0;
      const attempt=()=>{effects++;return true;};
      assert.equal(consumeImmediatePress(f,raw,4,attempt,status,reason),true);
      assert.equal(effects,1);
      assert.equal(f.lastInputPressId,17);assert.equal(f.pressSerial,17);
      assert.deepEqual(rows(f,17).map(r=>[r.status,r.reason,r.pressedAt]),[[status,reason,4]]);
      for(const tick of [5,29,63]){
        assert.equal(consumeImmediatePress(f,raw,tick,attempt,status,reason),false);
        const cmd=send(f,p,raw,tick);assert.equal(cmd.act,null);assert.equal(cmd.x,1);assert.equal(cmd.run,true);
      }
      assert.equal(effects,1);assert.equal(rows(f,17).length,1);
      assert.equal(consumeImmediatePress(f,{...raw,pressId:18},64,attempt,status,reason),true);
      assert.equal(effects,2);assert.equal(rows(f,18).length,1);
    });
  }
  test(`seat ${seat}: prior ordinary defense cannot pay for another dive roll`,()=>{
    const f=fixture(seat),p=rival(seat),raw={act:'dodge',pressId:1};
    const first=send(f,p,raw,1);assert.equal(first.act,'dodge');inputReceipt(f,1,first,'started');
    f.mode='down';
    const roll=()=>{f.stamina-=9;return true;};
    assert.equal(consumeImmediatePress(f,raw,40,roll,'started','dive-roll',{move:'roll'}),false);
    assert.equal(f.stamina,100);assert.equal(rows(f,1).length,1);
    assert.equal(consumeImmediatePress(f,{...raw,pressId:2},41,roll,'started','dive-roll',{move:'roll'}),true);
    assert.equal(f.stamina,91);assert.equal(rows(f,2)[0].move,'roll');
  });
  test(`seat ${seat}: failed early attempt leaves physical press for normal scheduling`,()=>{
    const f=fixture(seat),p=rival(seat),raw={act:'dodge',pressId:4};
    assert.equal(consumeImmediatePress(f,raw,9,()=>false,'started','dive-roll'),false);
    assert.equal(f.lastInputPressId,undefined);assert.equal(f.pressSerial,undefined);
    assert.equal(f.inputReceiptSeq,undefined);
    const cmd=send(f,p,raw,9);assert.equal(cmd.pressId,4);assert.equal(cmd.pressedAt,9);assert.equal(cmd.act,'dodge');
    inputReceipt(f,9,cmd,'started');assert.equal(rows(f,4).length,1);
  });
  test(`seat ${seat}: an early hands-full retry cannot close a queued physical edge`,()=>{
    const f={...fixture(seat),mode:'attack',action:'jab',strikeKey:'P',age:1,duration:40,continueAt:40,target:1-seat},p=rival(seat);
    const raw={act:'grapple',pressId:2};
    assert.equal(send(f,p,raw,2).act,null);assert.equal(f.pendingPresses.length,1);
    assert.equal(consumeImmediatePress(f,raw,3,()=>true,'rejected','hands-full'),false);
    assert.equal(rows(f,2).length,0);assert.equal(send(f,p,raw,3).act,null);
    assert.equal(f.pendingPresses[0].command.pressId,2);
    send(f,p,{neutral:true},4);
    assert.deepEqual(rows(f,2).map(r=>[r.status,r.reason]),[['canceled','ownership']]);
  });
  test(`seat ${seat}: no-id immediate human presses share the existing serial`,()=>{
    const f=fixture(seat),p=rival(seat);
    assert.equal(consumeImmediatePress(f,{act:'dodge'},1,()=>true,'started','dive-roll'),true);
    assert.equal(f.pressSerial,1);assert.equal(rows(f,1)[0].pressedAt,1);
    const next=send(f,p,{act:'dodge'},2);assert.equal(next.pressId,2);assert.equal(next.pressedAt,2);
  });
  test(`seat ${seat}: old early edge cannot mutate after receipt history rolls over`,()=>{
    const f=fixture(seat),p=rival(seat),raw={act:'dodge',pressId:1};
    assert.equal(consumeImmediatePress(f,raw,1,()=>true,'started','dive-roll'),true);
    for(let id=2;id<=20;id++)inputReceipt(f,id,send(f,p,{act:'dodge',pressId:id},id),'started');
    assert.equal(rows(f,1).length,0);
    let effects=0;
    assert.equal(consumeImmediatePress(f,raw,22,()=>{effects++;return true;},'started','dive-roll'),false);
    assert.equal(effects,0);
  });
  test(`seat ${seat}: automatic CPU roll retains effect without a human receipt`,()=>{
    const f=fixture(seat);
    assert.equal(consumeImmediatePress(f,{act:null,cpu:true},4,()=>{f.stamina-=9;return true;},'started','dive-roll'),true);
    assert.equal(f.stamina,91);assert.equal(f.inputReceiptSeq,undefined);assert.equal(f.pressSerial,undefined);
  });
}
