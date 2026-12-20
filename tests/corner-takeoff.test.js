// tests/corner-takeoff.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {cornerClimb,cornerTakeoffHeight} from '../src/paired-motion.js';
const lift=age=>Math.max(.18,Math.min(1,(age+3)/20));
test('early aerial takeoff matches the authored climb height for recoverable launch ages',()=>{
 for(let age=1;age<17;age++){
  assert.ok(Math.abs(cornerTakeoffHeight(lift(age))-cornerClimb(age).height)<1e-12);
 }
 assert.equal(cornerTakeoffHeight(lift(0)),0);
});
test('full perch and historical missing lift retain the established launch height',()=>{
 for(const age of [20,30,210])assert.equal(cornerTakeoffHeight(lift(age)),1.12);
 for(const value of [undefined,NaN,Infinity])assert.equal(cornerTakeoffHeight(value),1.12);
 assert.equal(cornerTakeoffHeight(-1),0);
});
test('decoded takeoff height remains finite, bounded and monotonic across the recorded range',()=>{
 let previous=0;
 for(let i=0;i<=1000;i++){
  const h=cornerTakeoffHeight(i/1000);
  assert.ok(Number.isFinite(h)&&h>=previous&&h<=1.12);
  previous=h;
 }
});
