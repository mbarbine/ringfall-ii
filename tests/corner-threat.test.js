// tests/corner-threat.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {cornerThreat,cornerThreatArm,cornerThreatHandWeight} from '../src/corner-threat.js';
const f={mode:'perched',slot:0,x:0,z:0,angle:0,outside:false};
const p={mode:'attack',slot:1,target:0,x:.6,z:.8,angle:Math.atan2(-.6,-.8),age:10,outside:false};
const move={category:'quick',maximumRange:1.4,anticipationDuration:.2,activeDuration:.1};
test('only a visible committed nearby strike toward this climber earns a brace',()=>{
 assert.ok(cornerThreat(f,p,move).weight>.9);
 for(const patch of [{mode:'ready'},{target:2},{eliminated:true},{outside:true},{x:9},{angle:p.angle+Math.PI},{age:0},{age:60},{age:NaN}])assert.equal(cornerThreat(f,{...p,...patch},move),null);
 assert.equal(cornerThreat({...f,mode:'ready'},p,move),null);
 assert.equal(cornerThreat(f,p,{...move,category:'aerial'}),null);
 assert.equal(cornerThreat(f,p,{...move,maximumRange:NaN}),null);
});
test('mirrored threats select the near hand and preserve opposite support',()=>{
 for(const angle of [0,.4,1.8,-2.9])for(const side of [-1,1]){
  const x=side*.6*Math.cos(angle)+.8*Math.sin(angle),z=-side*.6*Math.sin(angle)+.8*Math.cos(angle);
  const t=cornerThreat({...f,angle},{...p,x,z,angle:Math.atan2(-x,-z)},move);
  assert.equal(t.side,side);assert.ok(t.weight>.9);
  assert.deepEqual(cornerThreatArm(t,-side,true,0,0,0),[0,0,0]);
  assert.ok(cornerThreatArm(t,side,true,0,0,0)[0]*side>0);
  assert.equal(cornerThreatHandWeight(t,-side,.8),.8);
  assert.ok(cornerThreatHandWeight(t,side,.8)<.08);
 }
});
test('brace is bounded, deterministic and continuous through the strike clock',()=>{
 let prior=0;
 for(let i=0;i<=400;i++){
  const state={...p,age:i/10},t=cornerThreat(f,state,move),w=t?.weight??0;
  assert.deepEqual(t,cornerThreat(f,state,move));assert.ok(w>=0&&w<=1);assert.ok(Math.abs(w-prior)<.03);prior=w;
  assert.ok(cornerThreatArm(t,1,false,.2,-.4,.3).every(Number.isFinite));
 }
 assert.equal(prior,0);
});
