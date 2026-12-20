// tests/kinetic-match.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {createMatch,step} from '../src/simulation.js';
import {movementDefaults,movementV2Defaults} from '../src/kinetic-movement.js';
import {packFrame,readFrame,sampleAction} from '../src/broadcast.js';
function card(tuning){
 const m=createMatch({mode:'training',drill:'timing',venue:'dome',ids:['chad','dale'],seed:17,...(tuning?{movementTuning:tuning}:{})});
 Object.assign(m.players[0],{x:0,z:0});Object.assign(m.players[1],{x:4,z:2});
 return m;
}
function tick(m,cmd={}){step(m,{0:cmd,1:{}});}
test('walk speed and release stopping distance affect actual fixed-step movement',()=>{
 const slow=card({...movementDefaults,walkSpeed:1.8,stoppingDistance:.15}),fast=card({...movementDefaults,walkSpeed:3.6,stoppingDistance:.9});
 for(let i=0;i<15;i++){tick(slow,{x:-1});tick(fast,{x:-1});}
 assert.ok(fast.players[0].speed>slow.players[0].speed*1.7);
 const a=slow.players[0].x,b=fast.players[0].x;
 for(let i=0;i<60;i++){tick(slow);tick(fast);}
 assert.ok(Math.abs(fast.players[0].x-b)>Math.abs(slow.players[0].x-a));assert.equal(fast.players[0].speed,0);
});
test('standing and sprinting jumps use recorded takeoff speed; transport and action history retain the apex',()=>{
 const standing=card(movementDefaults),running=card(movementDefaults);
 tick(standing,{act:'jump'});
 for(let i=0;i<15;i++)tick(running,{x:-1,run:true});
 const before=structuredClone(running);
 tick(running,{x:-1,run:true,act:'jump'});
 const a=standing.players[0],b=running.players[0];
 assert.equal(a.mode,'jump');assert.equal(b.mode,'jump');assert.equal(a.duration,34);assert.equal(b.duration,34);
 assert.equal(a.jumpMotion.height,movementDefaults.jumpHeight);assert.ok(b.jumpMotion.height>a.jumpMotion.height);
 assert.deepEqual(b.actionTransitions.at(-1).jumpMotion,b.jumpMotion);
 assert.deepEqual(sampleAction(before.players[0],b,before.tick,running.tick,running.tick).jumpMotion,b.jumpMotion);
 assert.deepEqual(readFrame(before,JSON.parse(JSON.stringify(packFrame(running)))).players[0].jumpMotion,b.jumpMotion);
});
test('legacy defaults and online cards remain untuned; identical options and commands replay identically',()=>{
 const classic=card(),online=createMatch({mode:'online',movementTuning:movementDefaults});
 assert.equal(classic.options.movementTuning,undefined);assert.equal(online.options.movementTuning,undefined);
 tick(classic,{act:'jump'});assert.equal(classic.players[0].jumpMotion,undefined);
 const a=card(movementDefaults),b=card(a.options.movementTuning);
 for(const cmd of [...Array(15).fill({x:-1,run:true}),{},{},{x:1},{act:'jump'},...Array(40).fill({})]){
  tick(a,cmd);tick(b,cmd);
 }
 assert.deepEqual(a,b);
});

test('v2 running jump retains takeoff vector and enters nonblocking landing recovery',()=>{
 const m=card(movementV2Defaults),f=m.players[0];
 for(let i=0;i<16;i++)tick(m,{x:-1,run:true});
 const before=f.x;
 tick(m,{x:-1,run:true,act:'jump'});
 assert.equal(f.mode,'jump');assert.equal(f.jumpMotion.kineticVersion,2);assert.ok(f.vx<0);
 for(let i=0;i<10;i++)tick(m);
 assert.ok(f.x<before-.2);assert.equal(f.mode,'jump');
 for(let i=0;i<30&&!f.landingMotion;i++)tick(m);
 assert.equal(f.mode,'ready');assert.ok(f.landingMotion);
 assert.ok(f.landingMotion.vx<0);assert.ok(Number.isFinite(f.landingMotion.vz));
 tick(m,{x:1});assert.ok(Number.isFinite(f.vx));
});

test('tuned running jump into explicit punch or kick retains the current jump envelope',()=>{
 for(const act of ['punch','kick']){
  const m=card(movementV2Defaults),f=m.players[0];
  for(let i=0;i<15;i++)tick(m,{x:-1,run:true});
  tick(m,{act:'jump',x:-1,run:true});
  for(let i=0;i<8;i++)tick(m);
  assert.equal(f.mode,'jump');
  const height=f.jumpMotion.height,age=f.age,duration=f.duration;
  tick(m,{act});
  assert.equal(f.mode,'attack');assert.ok(f.flight);
  const u=(age+1)/duration;
  assert.ok(Math.abs(f.flight.start-height*4*u*(1-u))<1e-9);
 }
});

for(const seat of [0,1])test("sprint–kick–sprint–punch–kick preserves explicit receipts and deterministic replay, seat "+seat,()=>{
 const setup=()=>{
  const m=createMatch({rules:39,mode:"training",drill:"timing",venue:"dome",ids:["chad","dale"],seed:17,movementTuning:movementV2Defaults});
  Object.assign(m.players[seat],{x:0,z:0});Object.assign(m.players[1-seat],{x:3,z:0});
  return m;
 };
 const m=setup(),f=m.players[seat],tape=[],closed=new Map();
 const play=(cmd={})=>{
  const packet={[seat]:cmd,[1-seat]:{}};tape.push(packet);step(m,packet);
  for(const r of f.inputReceipts??[])if(r.pressId!=null&&["started","rejected","canceled","expired"].includes(r.status)){
   if(closed.has(r.pressId))assert.equal(closed.get(r.pressId).seq,r.seq);
   else closed.set(r.pressId,r);
  }
 };
 for(const [index,act] of ["kick","punch","kick"].entries()){
  for(let i=0;i<100&&f.mode!=="ready";i++)play();
  assert.equal(f.mode,"ready");
  const z=index%2===0?-1:1;
  for(let i=0;i<20;i++)play({z,run:true});
  assert.ok(f.speed>2.75,"sprint must actually occur");
  play({act,pressId:index+1,z,run:true});
  for(let i=0;i<100&&!closed.has(index+1);i++)play();
  const r=closed.get(index+1);assert.equal(r?.status,"started",JSON.stringify(r));assert.equal(r.act,act);
  assert.ok(Number.isSafeInteger(r.actionInstance));
 }
 assert.equal(new Set([...closed.values()].map(r=>r.actionInstance)).size,3);
 const replay=setup();for(const packet of tape)step(replay,packet);
 assert.deepEqual(m,replay);
});
