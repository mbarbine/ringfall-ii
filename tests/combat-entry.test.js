// tests/combat-entry.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {captureAttackEntry,captureReturnEntry,attackEntryPose,redirectProgress,guardFoot,guardBreakPose} from '../src/combat-entry.js';
const f={rules:39,mode:'ready',x:0,z:0,vx:0,vz:5,outside:false},p={slot:1,x:0,z:1,outside:false},move={category:'quick'};
test('entry follows real velocity, is bounded, and never changes contact-frame pose',()=>{
 for(let i=0;i<360;i++)for(const speed of [1.81,3,5,8]){
  const a=i*Math.PI/180,r=captureAttackEntry({...f,vx:speed*Math.sin(a),vz:speed*Math.cos(a)},p,move);assert.ok(r);
  for(let age=0;age<20;age++){const v=attackEntryPose({mode:'attack',age,attackEntry:r},20);assert.ok(Object.values(v).slice(1).every(Number.isFinite));assert.ok(Math.abs(v.pitch)<=.085&&Math.abs(v.roll)<=.08&&v.drop<=.064);}
  assert.equal(attackEntryPose({mode:'attack',age:20,attackEntry:r},20),null);
 }
 for(const patch of [{mode:'jump'},{guard:true},{rules:38},{vx:0,vz:1},{landingMotion:{}},{wire:{}},{launch:true}])assert.equal(captureAttackEntry({...f,...patch},p,move),null);
 assert.equal(captureAttackEntry(f,p,{category:'flight'}),null);
 const r=captureAttackEntry(f,p,move);assert.equal(attackEntryPose({mode:'attack',age:4,attackEntry:r,flight:{}},20),null);
});
test('return entry requires confirmed same-opponent defensive authority',()=>{
 for(const side of [-1,1])for(const c of [{parry:true},{weave:true,evaded:true}]){
  const r=captureReturnEntry(f,p,{...c,side,attacker:1});assert.ok(r);assert.equal(Math.sign(r.lateral),side);
 }
 assert.equal(captureReturnEntry(f,p,{parry:true,side:1,redirect:-1,attacker:1}).lateral,-.24);
 assert.equal(captureReturnEntry(f,p,{weave:true,side:1,attacker:1}),null);
 assert.equal(captureReturnEntry(f,p,{parry:true,side:1,attacker:0}),null);
});
test('redirect matches discrete authority and alternates support in both directions',()=>{
 let sum=0;for(let k=1;k<=8;k++){sum+=6*(k/8)*(1-k/8)/8;assert.equal(redirectProgress(k),sum);}
 for(let h=0;h<360;h++)for(const side of [-1,1]){
  const a=h*Math.PI/180,dx=.24*side*Math.cos(a),dz=-.24*side*Math.sin(a),c={t:100,redirect:side,start:{x:0,z:0},goal:{x:dx,z:dz}};
  for(let i=0;i<=80;i++){
   const age=i/10,g={...f,angle:a,guardContact:c},l=guardFoot(g,100+age,-1),r=guardFoot(g,100+age,1);
   assert.ok(!(l.swing&&r.swing));for(const s of [l,r])assert.ok(Math.hypot(s.x,s.z)<=.24&&s.y<=.05);
   const support=age<=4?(side===1?l:r):(side===1?r:l),progress=age<=4?0:redirectProgress(8);
   assert.ok(Math.hypot(dx*redirectProgress(age)+support.x-dx*progress,dz*redirectProgress(age)+support.z-dz*progress)<1e-12);
  }
 }
});
test('low check lifts only the defending boot; break is finite and expires with ownership',()=>{
 for(const side of [-1,1]){
  const g={...f,angle:0,guardContact:{check:true,side,t:100}};
  assert.equal(guardFoot(g,106,side).y,0);assert.equal(guardFoot(g,106,-side).y,.12);assert.equal(guardFoot(g,112,side),null);
  const b={mode:'stun',actionStartedAt:100,duration:21,guardContact:{t:100,force:.8,side,brokenGuard:true}};
  for(let t=100;t<121;t++){const r=guardBreakPose(b,t);assert.ok(r.weight>=0&&r.weight<=1&&r.drop<=.065);}
  assert.equal(guardBreakPose(b,121),null);assert.equal(guardBreakPose({...b,actionStartedAt:101},102),null);
 }
});
