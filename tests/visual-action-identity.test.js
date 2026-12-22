// tests/visual-action-identity.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {createVisualActionAudit} from '../src/visual-action-audit.js';
const rig=()=>({bones:Object.fromEntries(['pelvis','leftHand','rightHand','leftFoot','rightFoot','head','chest'].map(n=>[n,{matrixWorld:{elements:[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]}}]))});
const receipt=(seq,pressId,actionInstance)=>({seq,pressId,actionInstance,act:'punch',status:'started',move:'jab'});
const fighter={actionInstance:7,actionPressId:1,action:'jab',strikeKey:'P'};
test('two physical presses cannot share a rendered action instance',()=>{
 const audit=createVisualActionAudit(),actor=rig();
 audit.receipts({inputReceipts:[receipt(1,1,7)]});
 audit.frame(fighter,actor,0);
 actor.bones.leftHand.matrixWorld.elements[12]=.2;
 audit.frame(fighter,actor,16);
 audit.receipts({inputReceipts:[receipt(2,2,7)]});
 audit.frame(fighter,actor,32);
 actor.bones.leftHand.matrixWorld.elements[12]=.4;
 audit.frame(fighter,actor,48);
 const r=audit.report();
 assert.equal(r.invalid,1);
 assert.equal(r.rows.length,2);
 assert.equal(r.rows[0].frames,4);
 assert.equal(r.rows[1].frames,0);
 assert.equal(r.rows[1].motion,0);
});
test('a started press without a valid instance cannot silently qualify',()=>{
 for(const id of [null,undefined,NaN,Infinity,1.5]){
  const audit=createVisualActionAudit();
  audit.receipts({inputReceipts:[receipt(1,1,id)]});
  assert.equal(audit.report().invalid,1);
  assert.equal(audit.report().rows[0].frames,0);
 }
});
test('nonfinite sequence numbers cannot poison subsequent receipt processing',()=>{
 const audit=createVisualActionAudit();
 audit.receipts({inputReceipts:[receipt(NaN,1,7),receipt(2,2,8)]});
 audit.receipts({inputReceipts:[receipt(2,3,9)]});
 assert.equal(audit.report().invalid,1);
 assert.deepEqual(audit.report().rows.map(r=>r.pressId),[2]);
});
test('a matching move and instance cannot credit a different or absent physical press',()=>{
 for(const owner of [99,null,undefined,'1']){
  const audit=createVisualActionAudit(),actor=rig();
  audit.receipts({inputReceipts:[receipt(1,1,7)]});
  const wrong={...fighter,actionPressId:owner};
  audit.frame(wrong,actor,0);
  actor.bones.leftHand.matrixWorld.elements[12]=.4;
  audit.frame(wrong,actor,16);
  const r=audit.report();
  assert.equal(r.invalid,2);
  assert.equal(r.rows[0].frames,0);
  assert.equal(r.rows[0].motion,0);
 }
});
test('a mismatched press breaks pose continuity without stealing the next valid sample',()=>{
 const audit=createVisualActionAudit(),actor=rig();
 audit.receipts({inputReceipts:[receipt(1,1,7)]});
 audit.frame(fighter,actor,0);
 actor.bones.leftHand.matrixWorld.elements[12]=4;
 audit.frame({...fighter,actionPressId:99},actor,16);
 actor.bones.leftHand.matrixWorld.elements[12]=8;
 audit.frame(fighter,actor,32);
 assert.equal(audit.report().rows[0].motion,0);
 actor.bones.leftHand.matrixWorld.elements[12]=8.25;
 audit.frame(fighter,actor,48);
 const r=audit.report();
 assert.equal(r.invalid,1);
 assert.equal(r.rows[0].frames,3);
 assert.equal(r.rows[0].motion,.25);
});
