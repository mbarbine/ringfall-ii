// tests/table-fragments.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {tableFragment} from "../src/table-fragments.js";
const table={broken:true,x:2,z:-1,brokeAt:100};
test("table fragments remain above the actual support surface and are seekable",()=>{
 for(const ground of [0,-.67])for(let i=0;i<12;i++)for(let t=100;t<=220;t++){
   const a=tableFragment(table,i,t,ground);
   assert.ok(Object.values(a).every(v=>typeof v==="boolean"||Number.isFinite(v)));
   assert.ok(a.y>=ground+a.support);
   assert.deepEqual(a,tableFragment(table,i,t,ground));
 }
 assert.equal(tableFragment(table,0,99),null);
 assert.equal(tableFragment(table,12,100),null);
});
test("settled and reduced-motion fragments are stationary with visible metal accents",()=>{
 for(let i=0;i<12;i++){
  const a=tableFragment(table,i,220);
  assert.deepEqual(a,tableFragment(table,i,1000));
  assert.deepEqual(a,tableFragment(table,i,100,0,true));
  assert.equal(a.metal,i>=9);
  assert.ok(Math.abs(a.y-a.support-.004)<1e-9);
 }
});

test("each rotated corner of every fragment stays above the floor in YXZ order",()=>{
 for(const ground of [0,-.67])for(let i=0;i<12;i++)for(let t=100;t<=220;t++){
  const a=tableFragment(table,i,t,ground);
  let bottom=Infinity;
  for(const sx of [-1,1])for(const sy of [-1,1])for(const sz of [-1,1]){
   const x=sx*a.sx/2,y=sy*a.sy/2,z=sz*a.sz/2;
   // Rotate around local Z, then X, then world Y. Y cannot affect height.
   const height=(x*Math.sin(a.rz)+y*Math.cos(a.rz))*Math.cos(a.rx)-z*Math.sin(a.rx);
   bottom=Math.min(bottom,height);
   assert.ok(a.y+height>=ground+.004-1e-9);
  }
  assert.ok(Math.abs(a.support+bottom)<1e-9);
 }
});
