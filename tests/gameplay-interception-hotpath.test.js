// tests/gameplay-interception-hotpath.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {rushBook} from '../src/breakneck.js';
import {rushInterception} from '../src/interception.js';
const f=Object.freeze({x:0,z:0,vx:4,vz:0,outside:false});
const p=Object.freeze({x:1.7,z:.2,vx:1.4,vz:-.5,outside:false,mode:'ready'});
const context=Object.freeze({acceleration:Object.freeze({ax:9,az:-10})});
function countHypots(fn){
 const original=Math.hypot;let calls=0;
 Math.hypot=(...args)=>{calls++;return original(...args);};
 try{return {forecast:fn(),calls};}finally{Math.hypot=original;}
}
test('accelerated contact window shares the terminal velocity across all five samples for every existing rush',()=>{
 const work=Object.keys(rushBook).map(id=>({id,...countHypots(()=>rushInterception(f,p,id,null,context))}));
 assert.equal(work.length,20);
 for(const row of work)assert.ok(row.forecast&&Number.isFinite(row.forecast.bestGap),row.id);
 assert.ok(work.every(row=>row.calls===9),JSON.stringify(work.map(({id,calls})=>({id,calls}))));
});
test('constant velocity and invalid acceleration retain the original forecast without acceleration work',()=>{
 for(const id of Object.keys(rushBook)){
  const plain=countHypots(()=>rushInterception(f,p,id));
  assert.equal(plain.calls,7);
  for(const acceleration of [null,{}, {ax:NaN,az:3},{ax:0,az:Infinity}]){
   const current=countHypots(()=>rushInterception(f,p,id,null,{acceleration}));
   assert.deepEqual(current,plain);
  }
 }
});
test('stationary committed recovery ignores acceleration; short recovery and invalid surface fail closed',()=>{
 for(const [id,row] of Object.entries(rushBook)){
  const recovery={...p,mode:'stun',vx:0,vz:0,duration:row[2]+6,age:0};
  assert.deepEqual(rushInterception(f,recovery,id,null,context),rushInterception(f,recovery,id));
  assert.equal(rushInterception(f,{...recovery,age:1},id,null,context),null);
  assert.equal(rushInterception(f,{...p,outside:true},id,null,context),null);
  assert.equal(rushInterception({...f,x:4},{...p,x:5.5,vx:6,vz:0},id,{ring:true,x:5.75,z:4.25},context),null);
 }
});
