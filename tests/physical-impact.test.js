// tests/physical-impact.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {surfaceResponse,collisionVelocity,recoilAccent} from "../src/physical-impact.js";
import {auditBout} from "../tools/match-audit-metrics.mjs";
test("floor contacts are dissipative and bounded on each material",()=>{
  const profiles=["canvas","rubber","yardTurf","concrete"].map(x=>surfaceResponse(x));
  assert.equal(new Set(profiles.map(JSON.stringify)).size,4);
  for(const p of profiles)for(let i=0;i<100;i++){
    const v=collisionVelocity({x:2,y:-i,z:-3},-i,p);
    assert.ok(v.y>=0&&v.y<=p.maxBounce&&Math.abs(v.x)<=2&&Math.abs(v.z)<=3);
  }
  assert.deepEqual(surfaceResponse("canvas",true,true),surfaceResponse("concrete"));
  assert.deepEqual(surfaceResponse("unknown"),surfaceResponse("canvas"));
});
test("regional recoil is seekable, bounded and settles completely",()=>{
  const hit={duration:16,settle:12,impulse:1.4,side:1,zone:"head"};
  const a=recoilAccent(hit,5);
  assert.notDeepEqual(a,recoilAccent({...hit,zone:"body"},5));
  assert.equal(a.twist,-recoilAccent({...hit,side:-1},5).twist);
  for(let age=-1;age<=28;age++){
    const value=recoilAccent(hit,age);
    assert.deepEqual(value,recoilAccent(hit,age));
    assert.ok(Object.values(value).every(x=>Number.isFinite(x)&&Math.abs(x)<.25));
  }
  assert.ok(Object.values(recoilAccent(hit,28)).every(x=>x===0));
});
test("full-match audit separates hits, blocks, misses, duplicates and inactivity",()=>{
  const a={n:1,t:15,attacker:0,move:"jab",outcome:"hit"},b={...a,n:2,t:30};
  const [x,y]=auditBout([a,b,{...a,n:3,t:40,outcome:"block"},{...a,n:4,t:50,attacker:1,outcome:"miss"},a],120);
  assert.equal(x.attempts,3);assert.equal(x.landed,2);assert.equal(x.blocked,1);
  assert.equal(x.repeatRate,1);assert.equal(x.distinct,1);assert.equal(y.missed,1);assert.equal(y.maxLullSeconds,2);
  assert.equal(y.firstContactSeconds,null);assert.equal(y.repeatRate,null);
  const special=auditBout([{...a,move:"__proto__"}],120)[0];
  assert.equal(special.moves["__proto__"],1);
});
