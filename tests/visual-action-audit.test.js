// tests/visual-action-audit.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {createVisualActionAudit} from '../src/visual-action-audit.js';
import {createMatch,step} from '../src/simulation.js';
import {kineticPolicy} from '../src/kinetic-recovery.js';
import {gripPolicy} from '../src/grip-policy.js';
const rig=()=>({bones:Object.fromEntries(['pelvis','leftHand','rightHand','leftFoot','rightFoot','head','chest'].map(n=>[n,{matrixWorld:{elements:[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]}}]))});
const receipt=(id,status='started',act='punch',move='jab')=>({seq:id,pressId:id,act,status,move,actionInstance:id});
test('ten distinct punch starts require ten distinct presented limb motions',()=>{
 const a=createVisualActionAudit(),actor=rig();
 for(let id=1;id<=10;id++){
  a.receipts({inputReceipts:[receipt(id)]});
  const f={actionInstance:id,actionPressId:id,action:'jab',strikeKey:'P'};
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
  a.frame({actionInstance:1,actionPressId:1,action:'jab',strikeKey:'P'},actor,n*16);
 }
 a.frame({actionInstance:1,actionPressId:1,action:'high_kick',strikeKey:'K'},actor,90);
 const r=a.report();assert.equal(r.rows[0].motion,0);assert.equal(r.rows[0].frames,5);
 assert.equal(r.rows[1].frames,0);assert.equal(r.frames,6);
});
test('invalid rig samples and long frame gaps are visible, storage is bounded and reset works',()=>{
 const a=createVisualActionAudit(2),actor=rig();
 a.receipts({inputReceipts:[receipt(1),receipt(2),receipt(3)]});
 actor.bones.leftFoot.matrixWorld.elements[13]=NaN;
 a.frame({actionInstance:3,actionPressId:3,action:'jab'},actor,0);a.frame({},actor,500);
 assert.deepEqual(a.report().rows.map(r=>r.pressId),[2,3]);
 assert.equal(a.report().invalid,2);assert.equal(a.report().maxGapMs,500);
 a.reset();assert.deepEqual(a.report(),{frames:0,invalid:0,maxGapMs:0,rows:[]});
});
test('rigid turning, translation and scale do not count as attack motion',()=>{
 const a=createVisualActionAudit(),actor=rig();
 a.receipts({inputReceipts:[receipt(1)]});
 const f={actionInstance:1,actionPressId:1,action:'jab',strikeKey:'P'};
 for(let n=0;n<8;n++){
  const c=Math.cos(n*.4),s=Math.sin(n*.4),scale=1+n*.1;
  actor.bones.pelvis.matrixWorld.elements=[c*scale,0,-s*scale,0,0,scale,0,0,s*scale,0,c*scale,0,n,2,-n,1];
  for(const [i,b] of Object.entries(actor.bones).filter(([name])=>name!=='pelvis').entries()){
   const x=i*.2,z=.4;
   b[1].matrixWorld.elements.splice(12,3,n+scale*(c*x+s*z),2+scale*.5,-n+scale*(-s*x+c*z));
  }
  a.frame(f,actor,n*16);
 }
 assert.equal(a.report().invalid,0);assert.ok(a.report().rows[0].motion<1e-10);
});
test('resolved headbutt uses head motion, not hand motion or original command',()=>{
 for(const move of ['headbutt','tie_headbutt','mat_headbutt','head_bop']){
  const a=createVisualActionAudit(),actor=rig();
  a.receipts({inputReceipts:[receipt(1,'started','punch',move)]});
  const f={actionInstance:1,actionPressId:1,action:move,strikeKey:'P'};
  a.frame(f,actor,0);
  actor.bones.leftHand.matrixWorld.elements[12]=.5;a.frame(f,actor,16);
  assert.equal(a.report().rows[0].motion,0);
  actor.bones.head.matrixWorld.elements[14]=.25;a.frame(f,actor,32);
  assert.equal(a.report().rows[0].motion,.25);assert.equal(a.report().rows[0].kind,'P');
 }
});
test('kick motion excludes hands and head',()=>{
 const a=createVisualActionAudit(),actor=rig();
 a.receipts({inputReceipts:[receipt(1,'started','kick','high_kick')]});
 const f={actionInstance:1,actionPressId:1,action:'high_kick',strikeKey:'K'};
 a.frame(f,actor,0);actor.bones.head.matrixWorld.elements[12]=.8;actor.bones.rightHand.matrixWorld.elements[12]=.9;a.frame(f,actor,16);
 assert.equal(a.report().rows[0].motion,0);
 actor.bones.rightFoot.matrixWorld.elements[13]=.3;a.frame(f,actor,32);
 assert.equal(a.report().rows[0].motion,.3);
});
test('singular root matrices reject samples and do not bridge missing poses',()=>{
 const a=createVisualActionAudit(),actor=rig();
 a.receipts({inputReceipts:[receipt(1)]});const f={actionInstance:1,actionPressId:1,action:'jab',strikeKey:'P'};
 a.frame(f,actor,0);actor.bones.pelvis.matrixWorld.elements[0]=0;a.frame(f,actor,16);
 actor.bones.pelvis.matrixWorld.elements[0]=1;actor.bones.leftHand.matrixWorld.elements[12]=5;a.frame(f,actor,32);
 assert.equal(a.report().invalid,1);assert.equal(a.report().rows[0].motion,0);
 actor.bones.leftHand.matrixWorld.elements[12]=5.25;a.frame(f,actor,48);
 assert.equal(a.report().rows[0].motion,.25);
});

test('nonmatching action or an intervening action cannot bridge unrelated pose samples',()=>{
 const a=createVisualActionAudit(),actor=rig();
 a.receipts({inputReceipts:[receipt(1),receipt(2)]});
 const f={actionInstance:1,actionPressId:1,action:'jab',strikeKey:'P'};
 a.frame(f,actor,0);
 a.frame({...f,action:'high_kick'},actor,16);
 actor.bones.leftHand.matrixWorld.elements[12]=4;
 a.frame(f,actor,32);
 assert.equal(a.report().rows[0].motion,0);
 a.frame({actionInstance:2,actionPressId:2,action:'jab',strikeKey:'P'},actor,48);
 actor.bones.leftHand.matrixWorld.elements[12]=8;
 a.frame(f,actor,64);
 assert.equal(a.report().rows[0].motion,0);
 actor.bones.leftHand.matrixWorld.elements[12]=8.25;
 a.frame(f,actor,80);
 assert.equal(a.report().rows[0].motion,.25);
});
test('invalid and reversed clocks cannot contribute fake motion or poison max gap',()=>{
 const a=createVisualActionAudit(),actor=rig(),f={actionInstance:1,actionPressId:1,action:'jab',strikeKey:'P'};
 a.receipts({inputReceipts:[receipt(1)]});a.frame(f,actor,10);
 actor.bones.leftHand.matrixWorld.elements[12]=3;a.frame(f,actor,NaN);
 a.frame(f,actor,20);
 actor.bones.leftHand.matrixWorld.elements[12]=6;a.frame(f,actor,15);
 a.frame(f,actor,40);
 assert.equal(a.report().invalid,2);assert.equal(a.report().rows[0].motion,0);
 assert.ok(Number.isFinite(a.report().maxGapMs));
});
test('receipt replacement cannot keep a detached action instance in the audit',()=>{
 const a=createVisualActionAudit(1),actor=rig();
 a.receipts({inputReceipts:[receipt(1)]});
 a.receipts({inputReceipts:[{...receipt(1),seq:2,actionInstance:2}]});
 const old={actionInstance:1,actionPressId:1,action:'jab',strikeKey:'P'};
 a.frame(old,actor,0);
 const current={...old,actionInstance:2,actionPressId:2};
 a.frame(current,actor,16);
 actor.bones.leftHand.matrixWorld.elements[12]=.25;a.frame(current,actor,32);
 assert.equal(a.report().rows.length,1);assert.equal(a.report().rows[0].actionInstance,1);
 assert.equal(a.report().rows[0].frames,1);
 assert.equal(a.report().rows[0].motion,0);
 assert.equal(a.report().invalid,1);
});

test('grip escape taps record effort without borrowing the next Kick animation',()=>{
 const m=createMatch({kineticPolicy,gripPolicy,spacing:'footwork-v3',closeStart:true});
 const audit=createVisualActionAudit(),actor=rig(),f=m.players[0];
 for(let i=0;i<=11;i++){
  step(m,[i%3===1?{act:'kick',pressId:i}:{},i?{}:{act:'grapple'}]);
  audit.receipts(f);
  actor.bones.leftFoot.matrixWorld.elements[12]=i*.2;
  audit.frame(f,actor,i*16);
 }
 const {rows,invalid}=audit.report();
 assert.equal(invalid,0);
 assert.deepEqual(rows.slice(0,3).map(r=>[r.kind,r.points,r.reason,r.frames,r.motion]),[
  ['effort',1,'struggle',0,0],['effort',2,'struggle',0,0],['effort',3,'escaped',0,0]
 ]);
 assert.equal(rows[3].kind,'K');
 assert.ok(rows[3].frames===2 && rows[3].motion>.1);
});

test('a malformed effort or a strike without a valid instance still fails qualification',()=>{
 const effort={move:'escape-effort',points:1,required:3,reason:'struggle',actionInstance:undefined};
 for(const bad of [{...effort,points:4},{...effort,reason:'escaped'},{...effort,actionInstance:1},
   {...effort,points:NaN},{...effort,move:'jab'}]){
  const audit=createVisualActionAudit();
  audit.receipts({inputReceipts:[{...receipt(1),...bad}]});
  assert.equal(audit.report().invalid,1);
 }
});

test("hold timing is an accepted adjustment only on the correct side of the scoring window",()=>{
  for(const pressure of [false,true]){
    const row={seq:1,pressId:1,status:"started",age:20,beat:0,
      act:pressure?"action":"grapple",reason:pressure?"hold-pressure":"hold-escape",
      move:pressure?"hold-pressure":"escape-effort"};
    const audit=createVisualActionAudit();
    audit.receipts({inputReceipts:[row]});
    assert.equal(audit.report().invalid,0);
    assert.equal(audit.report().rows[0].kind,"beat");
    for(const invalid of [{age:1},{age:20.5},{beat:1},{act:"punch"},{actionInstance:0},{move:"jab"}]){
      audit.reset();audit.receipts({inputReceipts:[{...row,...invalid}]});
      assert.equal(audit.report().invalid,1);
      assert.equal(audit.report().rows[0].frames,0);
    }
  }
});
