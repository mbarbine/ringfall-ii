// tests/visual-action-audit.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {createVisualActionAudit} from '../src/visual-action-audit.js';
const rig=()=>({bones:Object.fromEntries(['pelvis','leftHand','rightHand','leftFoot','rightFoot','head','chest'].map(n=>[n,{matrixWorld:{elements:Array(16).fill(0)}}]))});
const receipt=(id,status='started',act='punch')=>({seq:id,pressId:id,act,status,move:'jab',actionInstance:id});
test('ten distinct punch starts require ten distinct presented limb motions',()=>{
 const a=createVisualActionAudit(),actor=rig();
 for(let id=1;id<=10;id++){
  a.receipts({inputReceipts:[receipt(id)]});
  const f={actionInstance:id,action:'jab',strikeKey:'P'};
  for(let n=0;n<3;n++){
   actor.bones.leftHand.matrixWorld.elements[12]=n*.15;
   a.frame(f,actor,id*100+n*16);
  }
 }
 const r=a.report();assert.equal(r.rows.length,10);assert.equal(r.invalid,0);
 assert.ok(r.rows.every(x=>x.frames===3&&x.kind==='P'&&x.motion>=.29));
});
test('clock progress, wrong action, root translation and rejected commands are not strike motion',()=>{
 const a=createVisualActionAudit(),actor=rig();
 a.receipts({inputReceipts:[receipt(1),receipt(2,'rejected','slam')]});
 for(let n=0;n<5;n++){
  for(const b of Object.values(actor.bones))b.matrixWorld.elements[12]=n;
  a.frame({actionInstance:1,action:'jab',strikeKey:'P'},actor,n*16);
 }
 a.frame({actionInstance:1,action:'high_kick',strikeKey:'K'},actor,90);
 const r=a.report();assert.equal(r.rows[0].motion,0);assert.equal(r.rows[0].frames,5);
 assert.equal(r.rows[1].frames,0);assert.equal(r.frames,6);
});
test('invalid rig samples and long frame gaps are visible, storage is bounded and reset works',()=>{
 const a=createVisualActionAudit(2),actor=rig();
 a.receipts({inputReceipts:[receipt(1),receipt(2),receipt(3)]});
 actor.bones.leftFoot.matrixWorld.elements[13]=NaN;
 a.frame({actionInstance:3,action:'jab'},actor,0);a.frame({},actor,500);
 assert.deepEqual(a.report().rows.map(r=>r.pressId),[2,3]);
 assert.equal(a.report().invalid,2);assert.equal(a.report().maxGapMs,500);
 a.reset();assert.deepEqual(a.report(),{frames:0,invalid:0,maxGapMs:0,rows:[]});
});
