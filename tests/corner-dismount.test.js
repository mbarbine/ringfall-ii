// tests/corner-dismount.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {beginCornerDismount,cornerDismountActive,cornerDismountPlant} from '../src/corner-dismount.js';
const previous={mode:'perched',age:20,tick:100};
const ready={mode:'ready',age:0,speed:0,outside:false};
test('dismount uses the previous climb height and begins on the actual transition',()=>{
 for(const lead of [-1,1]){
  const full=beginCornerDismount(previous,ready,101,lead);
  assert.deepEqual(full,{start:101,duration:14,lead});
  const early=beginCornerDismount({...previous,age:8},ready,101,lead);
  assert.ok(early.duration<full.duration&&early.duration>=8);
  assert.equal(beginCornerDismount({...previous,age:0},ready,101,lead),null);
  assert.equal(beginCornerDismount(previous,{...ready,age:3},104,lead).start,101);
 }
});
test('lead foot plants first; both feet arrive continuously within the visual descent',()=>{
 for(const lead of [-1,1])for(const duration of [8,10,14]){
  const r={start:100,duration,lead};let a=0,b=0;
  for(let i=0;i<=400;i++){
   const t=100+duration*i/400,x=cornerDismountPlant(r,t,lead),y=cornerDismountPlant(r,t,-lead);
   assert.ok(x>=a&&y>=b&&x>=y&&x<=1&&y<=1);assert.ok(x-a<.01&&y-b<.01);a=x;b=y;
  }
  assert.equal(a,1);assert.equal(b,1);
  assert.equal(cornerDismountPlant(r,100,lead),0);
 }
});
test('movement, attack, hit, surface change, seek and elapsed time release the descent',()=>{
 const r=beginCornerDismount(previous,ready,101,1);
 assert.equal(cornerDismountActive(r,ready,101),true);
 for(const patch of [{mode:'attack'},{mode:'stun'},{mode:'down'},{mode:'perched'},{speed:1},{outside:true},{eliminated:true}]){
  const f={...ready,...patch};assert.equal(cornerDismountActive(r,f,102),false);assert.equal(beginCornerDismount(previous,f,101,1),null);
 }
 for(const t of [100,115,200,NaN])assert.equal(cornerDismountActive(r,ready,t),false);
 assert.equal(beginCornerDismount(previous,ready,99,1),null);
 assert.equal(beginCornerDismount(previous,ready,116,1),null);
});
