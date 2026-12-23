// tests/venue-radiance.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {venueRadiance,immersivePixelRatio} from "../src/venue-radiance.js";
import {observeFrameBudget,frameBudget} from "../src/frame-budget.js";

test("venue reflection maps are deterministic, finite, linear HDR and venue-specific",()=>{
  const names=["dome","turkey_dome","yard","backstage","underground"];
  const maps=names.map(name=>venueRadiance(name,64,32));
  for(let i=0;i<maps.length;i++){
    const m=maps[i];
    assert.equal(m.data.length,64*32*4);
    assert.deepEqual(m.data,venueRadiance(names[i],64,32).data);
    assert.ok(m.data.every(v=>Number.isFinite(v)&&v>=0));
    assert.ok(m.data.some((v,j)=>j%4!==3&&v>2));
    assert.ok(m.data.every((v,j)=>j%4!==3||v===1));
    assert.ok(m.intensity>0&&m.intensity<.5);
  }
  assert.notDeepEqual(maps[0].data,maps[2].data);
  assert.notDeepEqual(maps[0].data,maps[4].data);
  assert.deepEqual(venueRadiance("unknown",64,32).data,maps[0].data);
  assert.throws(()=>venueRadiance("dome",2048,32),RangeError);
});

test("render pixel budget respects display and quality caps",()=>{
  for(const quality of ["auto","cinema","performance"]){
    for(const phone of [true,false]){
      const ratio=immersivePixelRatio(3840,2160,3,2,quality,phone);
      const max=quality==="cinema"?8294400:quality==="performance"?1500000:phone?1600000:3500000;
      assert.ok(ratio>0&&ratio<=2);
      assert.ok(3840*2160*ratio**2<=max+1e-6);
    }
  }
  assert.equal(immersivePixelRatio(800,600,1,2,"auto",false),1);
  assert.equal(immersivePixelRatio(0,600,2,2,"auto",false),1);
});

test("repeated severe stalls retain resolution and shadow-dependent venue detail",()=>{
  const b=frameBudget(false);
  observeFrameBudget(b,.5);
  for(let i=0;i<24;i++)observeFrameBudget(b,.016);
  assert.equal(b.cap,2);
  for(let i=0;i<4;i++)observeFrameBudget(b,.25);
  assert.equal(b.cap,2);
  assert.equal(b.shadows,true);
  assert.equal(b.slow,4);
  const fresh=frameBudget(false);
  for(let i=0;i<8;i++)observeFrameBudget(fresh,5);
  assert.equal(fresh.cap,2);
  assert.equal(fresh.shadows,true);
  assert.equal(fresh.samples,0);
});
