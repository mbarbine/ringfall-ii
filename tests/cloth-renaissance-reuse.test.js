import assert from "node:assert/strict";
import test from "node:test";
import {sweepPair,sweepShell,volumeRoots} from "../src/cloth-sweep.js";

test("ordered root brackets retain tangencies, reverse signs and a final endpoint only once",()=>{
 const roots=(...terms)=>{
  const times=[];
  volumeRoots(...terms,t=>times.push(t));
  return times;
 };
 assert.deepEqual(roots(0,4,-4,1),[.5]);
 assert.deepEqual(roots(0,0,-1,1),[1]);
 assert.deepEqual(roots(0,0,1,0),[]);
 assert.deepEqual(roots(1,-1,0,0),[1]);
 // (t - 1/4)^2 (t - 3/4) has a double root on a stationary point
 // and a separate crossing inside the last interval. Reversing orientation
 // swaps the order of the quadratic formula's two candidates.
 const terms=[1,-1.25,.4375,-.046875];
 const steps=roots(...terms);
 assert.deepEqual(steps,roots(...terms.map(n=>-n)));
 assert.equal(steps.length,2);
 assert.equal(steps[0],.25);
 assert(Math.abs(steps[1]-.75)<1e-9);
});

function panel(height,span){
 const points=[];
 for(const x of [-.27,.27])points.push(x-span,height,-span,x+span,height,-span,x,height,span);
 const world=Float32Array.from(points);
 const mesh={world,rest:world.slice(),inside:new Uint8Array(6),graph:{rep:[0,1,2,3,4,5]}};
 mesh.sweep=sweepShell(mesh,{index:{array:[0,1,2,3,4,5]}});
 mesh.sweep(8);mesh.sweep(9);
 return mesh;
}

function exchange(){
 const first=panel(-.011,.07),second=panel(.011,.025);
 const solve=sweepPair(first,second);
 return mask=>{
  for(const mesh of [first,second]){
   mesh.world.set(mesh.rest);
   for(let i=1;i<mesh.world.length;i+=3){
    if(mask&(i<9?1:2))mesh.world[i]*=-1;
   }
  }
  const hits=solve();
  assert.equal(hits>0,mask!==0);
  for(const mesh of [first,second]){
   assert.deepEqual(mesh.sweep.from,mesh.rest);
   if(!(mask&1))assert.deepEqual(mesh.world.subarray(0,9),mesh.rest.subarray(0,9));
   if(!(mask&2))assert.deepEqual(mesh.world.subarray(9),mesh.rest.subarray(9));
  }
  return {hits,one:first.world.slice(),two:second.world.slice()};
 };
}

test("reusing a sweep leaves no impulse after an empty pass or a same-tick change of contact",()=>{
 const reused=exchange();
 const fresh=[0,1,2,3].map(mask=>exchange()(mask));
 for(const mask of [0,0,3,2,0,1,2,2,0,3,1,0,0,3])assert.deepEqual(reused(mask),fresh[mask]);
});
