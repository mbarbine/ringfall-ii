// tests/impact-settle.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {impactSettle} from '../src/impact-settle.js';
const zero={chestX:0,chestZ:0,headX:0,headY:0};
test('brief deterministic zone-specific secondary motion returns to zero before recovery ends',()=>{
 let count=0;
 for(const zone of ['head','body','leg'])for(const side of [-1,1])for(const duration of [5,12,18,30])for(const impulse of [.25,.8,1.6,9]){
  const f=Object.freeze({mode:'stun',reaction:Object.freeze({zone,side,duration,impulse,t:100,mode:'reel'})});
  for(let q=0;q<=120;q++){
   const t=100+q/4,r=impactSettle(f,[],t),mirror=impactSettle({...f,reaction:{...f.reaction,side:-side}},[],t);
   assert.deepEqual(r,impactSettle(f,[],t));
   assert.ok(Object.values(r).every(v=>Number.isFinite(v)&&Math.abs(v)<=.216));
   assert.ok(Math.abs(r.chestZ+mirror.chestZ)<1e-12&&Math.abs(r.headY+mirror.headY)<1e-12);
   if(q===0||q/4>=Math.min(18,duration))assert.deepEqual(r,zero);
   count++;
  }
 }
 assert.equal(count,11616);
 const f={mode:'stun',reaction:{zone:'head',side:1,duration:18,impulse:1,t:100,mode:'reel'}};
 assert.notDeepEqual(impactSettle(f,[],106),impactSettle({...f,reaction:{...f.reaction,zone:'body'}},[],106));
});
test('only a current resolved attack generates delayed recoil, not a previous identical move',()=>{
 const f={slot:0,mode:'attack',strikeKey:'K',action:'front_kick',actionStartedAt:100,duration:30,hit:true};
 const e={attacker:0,move:f.action,t:110,outcome:'hit',impulse:1.2};
 assert.deepEqual(impactSettle(f,[e],110),zero);
 assert.deepEqual(impactSettle(f,[e],114),zero);
 assert.notDeepEqual(impactSettle(f,[e],117),zero);
 assert.deepEqual(impactSettle(f,[e],117,118),zero);
 assert.notDeepEqual(impactSettle(f,[e],120,118),zero);
 for(const event of [{...e,t:99},{...e,move:'other'},{...e,attacker:1},{...e,outcome:'miss'}])assert.deepEqual(impactSettle(f,[event],117),zero);
 for(const state of [{mode:'ready'},{guard:true},{flight:{}},{hit:false},{mode:'thrown'}])assert.deepEqual(impactSettle({...f,...state},[e],117),zero);
 assert.deepEqual(impactSettle(f,[e],130),zero);
});
test('only damage on the struck side amplifies a standing reaction',()=>{
 const f={mode:'stun',reaction:{zone:'body',side:-1,duration:18,impulse:.8,t:100,mode:'reel'}};
 const pose=body=>impactSettle({...f,damageMap:{body}},[],104);
 assert.deepEqual(pose([0,1]),pose([0,0]));
 assert.ok(Math.abs(pose([1,0]).chestX)>Math.abs(pose([0,0]).chestX));
 assert.deepEqual(pose([1,0]),pose([7,0]));
});
