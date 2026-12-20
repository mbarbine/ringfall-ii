// tests/perch-reach.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {beginPerchReach,ownsPerchReach} from '../src/perch-reach.js';
const fixture=(slot=0)=>({f:{slot,target:1-slot,mode:'attack',action:'grapple_miss',actionInstance:5,x:0,z:0,outside:false},p:{slot:1-slot,mode:'perched',actionInstance:9,x:1,z:0,outside:false}});
test('both seats retain one committed reach across all corner orientations and the legal range',()=>{
 for(const slot of [0,1])for(const angle of [0,Math.PI/2,Math.PI,Math.PI*1.5])for(const d of [.5,1,1.39,1.4]){
  const {f,p}=fixture(slot);p.x=d*Math.sin(angle);p.z=d*Math.cos(angle);
  const record=beginPerchReach(f,p);assert.ok(record);assert.equal(ownsPerchReach(record,f,p),true);
  assert.deepEqual(record,{slot:p.slot,perchInstance:9,reachInstance:5});
 }
});
test('a dismount and re-climb cannot inherit a previous reach, nor can a restarted challenger action',()=>{
 const {f,p}=fixture(),record=beginPerchReach(f,p);
 assert.equal(ownsPerchReach(record,f,{...p,mode:'ready'}),false);
 assert.equal(ownsPerchReach(record,f,{...p,actionInstance:11}),false);
 assert.equal(ownsPerchReach(record,{...f,actionInstance:6},p),false);
 assert.equal(ownsPerchReach(record,{...f,target:2},p),false);
 assert.equal(ownsPerchReach(record,f,{...p,slot:2}),false);
 assert.ok(beginPerchReach(f,{...p,actionInstance:11}));
});
test('resolution rejects separation, surface changes, invalid identities and stale numeric records',()=>{
 const {f,p}=fixture(),record=beginPerchReach(f,p);
 for(const patch of [{x:1.4001},{x:NaN},{outside:true},{eliminated:true},{mode:'attack'},{actionInstance:NaN}]){
  const q={...p,...patch};assert.equal(ownsPerchReach(record,f,q),false);assert.equal(beginPerchReach(f,q),null);
 }
 for(const patch of [{outside:true},{eliminated:true},{mode:'ready'},{action:'jab'},{actionInstance:undefined}]){
  const q={...f,...patch};assert.equal(ownsPerchReach(record,q,p),false);assert.equal(beginPerchReach(q,p),null);
 }
 for(const r of [null,1,{}, {...record,perchInstance:undefined}])assert.equal(ownsPerchReach(r,f,p),false);
});
