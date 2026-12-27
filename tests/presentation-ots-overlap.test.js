// tests/presentation-ots-overlap.test.js
import {test} from "node:test";
import assert from "node:assert/strict";
import {otsFrame} from "../src/match-cinema.js";

const close=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-12,`${actual} != ${expected}`);

test("coincident ring positions retain the authored shoulder and back offsets",()=>{
  const a={x:2,z:-3},b={...a};
  const f=otsFrame(a,b);
  assert.deepEqual(f.forward,{x:1,z:0});
  close(f.position.x,a.x-1.55);
  close(f.position.z,a.z+.62);
  assert.equal(f.position.y,1.52);
  assert.deepEqual(f.target,{x:2,y:1.15,z:-3});
});

test("overlap fallback respects custom lens offsets without modifying fighters",()=>{
  const a=Object.freeze({x:-4,z:7}),b=Object.freeze({...a});
  const f=otsFrame(a,b,{back:2.4,side:-.9,height:2});
  close(Math.hypot(f.position.x-a.x,f.position.z-a.z),Math.hypot(2.4,.9));
  close(f.position.x,-6.4);
  close(f.position.z,6.1);
  assert.equal(f.position.y,2);
  assert.deepEqual(f.target,{x:-4,y:1.15,z:7});
});

test("noncoincident positions retain even very short authored sightlines",()=>{
  const f=otsFrame({x:0,z:0},{x:0,z:-1e-12});
  assert.deepEqual(f.forward,{x:0,z:-1});
  close(f.position.x,.62);
  close(f.position.z,1.55);
});
