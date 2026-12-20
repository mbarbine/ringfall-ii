// tests/defensive-step.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {defensiveStep,slowGuard} from '../src/defensive-step.js';
const fighter={mode:'dodge',duration:17,age:0,angle:0};
test('rear step precedes lead step, with no double swing and neutral endpoints',()=>{
 for(const lead of [-1,1])for(let i=0;i<=170;i++){
  const f={...fighter,age:i/10},front=defensiveStep(f,lead,lead),rear=defensiveStep(f,-lead,lead);
  assert.ok(!(front.swing&&rear.swing));
  assert.ok(front.y>=0&&rear.y>=0&&front.y<=.075&&rear.y<=.075);
  if(i<85)assert.equal(front.swing,false);
  if(i>85)assert.equal(rear.swing,false);
  if(i===0||i===170){assert.equal(front.z,0);assert.equal(rear.z,0);assert.equal(front.y,0);assert.equal(rear.y,0);}
 }
});
test('support is stationary on unobstructed travel and offsets are rotationally bounded',()=>{
 for(let h=0;h<360;h++)for(const lead of [-1,1]){
  const angle=h*Math.PI/180;
  for(let i=0;i<=170;i++){
   const f={...fighter,angle,age:i/10},side=i<=85?lead:-lead,s=defensiveStep(f,side,lead);
   assert.ok(Math.hypot(s.x,s.z)<=.34+1e-12);
   const world=-2.4*f.age/60+s.x*Math.sin(angle)+s.z*Math.cos(angle);
   const expected=i<=85?0:-.68;
   assert.ok(Math.abs(world-expected)<1e-12);
  }
 }
});
test('weave, other modes, invalid times and invalid feet do not acquire ownership',()=>{
 for(const patch of [{mode:'ready'},{mode:'attack'},{guardContact:{weave:true}},{duration:16},{age:18},{age:-1},{angle:NaN},{launch:true},{eliminated:true}])assert.equal(defensiveStep({...fighter,...patch},1,-1),null);
 assert.equal(defensiveStep(fighter,0,1),null);assert.equal(defensiveStep(fighter,1,0),null);
});

test('repeated blocks break guard and reset the brace count',()=>{
 const defender={poise:5},move={damage:10};
 assert.equal(slowGuard({tick:1},defender,move),false);
 assert.equal(slowGuard({tick:2},defender,move),false);
 assert.equal(slowGuard({tick:3},defender,move),true);
 assert.equal(defender.braced,0);
 assert.equal(defender.poise,12);
});
