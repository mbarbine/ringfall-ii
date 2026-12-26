// tests/cloth-shell-separation.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {shellContacts} from '../src/cloth-shell.js';

test('a separating axis beyond shell margin rejects before rest classification',()=>{
 const plane=[0,.015,.015,.015,0,.015,.015,.015,0];
 const points=[...plane,...plane.map(x=>x+.003)];
 const world=Float32Array.from(points),before=world.slice();
 const rest=Float32Array.from(points.map((x,i)=>x+(i>=9?.2:0)));
 let reads=0;
 const tracked=new Proxy(rest,{get(t,k){if(typeof k==='string'&&/^\d+$/.test(k))reads++;return Reflect.get(t,k);}});
 const resolve=shellContacts({world,rest:tracked,graph:{rep:Uint16Array.from([0,1,2,3,4,5])},inside:new Uint8Array(6)},
  {index:{array:Uint32Array.from([0,1,2,3,4,5])}});
 assert.equal(resolve(3),0);
 assert.deepEqual(world,before);
 assert.equal(reads,0,'separated triangles must not consult immutable rest coordinates');
});
