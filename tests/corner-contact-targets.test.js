// tests/corner-contact-targets.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {cornerContactTargets,cornerFitWeight} from '../src/corner-contact-targets.js';
const venue={ring:true,x:5.7,z:4.3};
const f={mode:'perched',outside:false,x:5.4,z:4,age:20};
test('all corners and both leads use distinct real rope spans and top support',()=>{
 for(const v of [venue,{ring:true,x:4.8,z:4.2}])for(const sx of [-1,1])for(const sz of [-1,1])for(const lead of [-1,1]){
  const state={...f,x:sx*(v.x-.3),z:sz*(v.z-.3)};
  const targets=cornerContactTargets(v,state,lead);
  assert.equal(targets.length,2);
  for(const row of targets){
   for(const c of [row.hand,row.foot]){
    assert.ok(Math.abs(c.x)===v.x||Math.abs(c.z)===v.z);
    assert.equal(Math.sign(c.x),sx);assert.equal(Math.sign(c.z),sz);
   }
   assert.equal(row.foot.y,1.354);assert.equal(row.foot.weight,1);assert.equal(row.hand.weight,0);
  }
  assert.notEqual(targets[0].foot.x,targets[1].foot.x);
  assert.notEqual(targets[0].foot.z,targets[1].foot.z);
 }
});
test('rung switches release support and the climb starts with no imposed contact',()=>{
 for(const lead of [-1,1]){
  let previous=cornerContactTargets(venue,{...f,age:0},lead);
  assert.ok(previous.every(c=>c.hand.weight===0&&c.foot.weight===0));
  for(let i=1;i<=2000;i++){
   const current=cornerContactTargets(venue,{...f,age:i/100},lead);
   for(let j=0;j<2;j++){
    const a=previous[j].foot,b=current[j].foot;
    assert.ok(b.weight>=0&&b.weight<=1);
    if(a.y!==b.y)assert.ok(a.weight<.001&&b.weight<.001);
   }
   previous=current;
  }
 }
});
test('interruptions, dismounts, distant positions and invalid states cannot retain support',()=>{
 for(const patch of [{mode:'attack'},{mode:'ready'},{mode:'stun'},{mode:'down'},{outside:true},{eliminated:true},{x:0},{z:0},{age:NaN}])assert.deepEqual(cornerContactTargets(venue,{...f,...patch},1),[]);
 assert.deepEqual(cornerContactTargets({...venue,ring:false},f,1),[]);
});
test('fit weights are bounded and fade beyond reach and tip displacement',()=>{
 assert.equal(cornerFitWeight(1,1,.5,.1),1);
 assert.equal(cornerFitWeight(1,1,1.06,.1),0);
 assert.equal(cornerFitWeight(1,1,.5,.91),0);
 let prev=1;
 for(let i=0;i<=200;i++){
  const w=cornerFitWeight(1,1,i/100,.1);
  assert.ok(w>=0&&w<=prev);prev=w;
 }
 for(const args of [[NaN,1,.5,.1],[1,0,.5,.1],[1,1,Infinity,.1],[1,1,.5,-1]])assert.equal(cornerFitWeight(...args),0);
});
