// tests/corner-ascent.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {cornerClimb} from '../src/paired-motion.js';
const keys=[[0,0],[4,.09],[8,.44],[12,.79],[16,1.04],[20,1.12]];
test('intermediate climb keys retain positive continuous vertical velocity',()=>{
  const dt=.0001;
  for(const [t] of keys.slice(1,-1)){
    const h=cornerClimb(t).height;
    const left=(h-cornerClimb(t-dt).height)/dt;
    const right=(cornerClimb(t+dt).height-h)/dt;
    assert.ok(left>.005&&right>.005,`ascent stalls at ${t}: ${left}, ${right}`);
    assert.ok(Math.abs(left-right)<.00001);
  }
});
test('ascent preserves every authored height, monotonicity and bounded speed',()=>{
  for(const [t,h] of keys)assert.equal(cornerClimb(t).height,h);
  let previous=0;
  for(let i=1;i<=2000;i++){
    const h=cornerClimb(i/100).height;
    assert.ok(h>=previous&&h<=1.12);
    assert.ok((h-previous)*100<.14);
    previous=h;
  }
  assert.equal(cornerClimb(210).height,1.12);
  assert.equal(cornerClimb(-1).height,0);
});
test('takeoff and perch remain stationary at their boundaries; seeking is deterministic',()=>{
  assert.ok(cornerClimb(.0001).height/.0001<.00001);
  assert.ok((1.12-cornerClimb(19.9999).height)/.0001<.00001);
  const times=Array.from({length:201},(_,i)=>i/10);
  assert.deepEqual(times.map(t=>cornerClimb(t)),times.toReversed().map(t=>cornerClimb(t)).reverse());
  for(const t of times){
    const a=cornerClimb(t),b=cornerClimb(t,-1);
    assert.equal(a.height,b.height);assert.equal(a.roll,-b.roll||0);
  }
});
