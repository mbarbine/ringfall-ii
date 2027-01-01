// tests/presentation-frame-warmup-buckets.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {FramePhaseSamples} from '../src/frame-phase-timing.js';

const phases=['simulation','arena','hud'];

test('phase bucket warm-up and resets avoid temporary entry arrays',()=>{
  const original=Object.fromEntries;
  let entries=0;
  try{
    Object.fromEntries=function(...args){entries++;return original.apply(this,args);};
    for(const limit of [1,2,17,180]){
      const samples=new FramePhaseSamples(limit);
      for(let cycle=0;cycle<3;cycle++){
        assert.equal(samples.summary(),null);
        for(let i=0;i<limit+3;i++){
          samples.record(phases[i%3],i+1);samples.frame();
        }
        samples.reset();
      }
    }
  }finally{Object.fromEntries=original;}
  assert.equal(entries,0);
});

test('warm-up, reset and independent instances preserve exact phase data',()=>{
  for(const limit of [1,2,17,180]){
    const samples=new FramePhaseSamples(limit),other=new FramePhaseSamples(limit);
    for(let cycle=0;cycle<3;cycle++){
      assert.equal(samples.summary(),null);
      let history=[];
      for(let i=0;i<limit+3;i++){
        const frame=phases.map((_,j)=>({calls:(i+j)%3,ms:0}));
        for(let j=0;j<3;j++)for(let k=0;k<frame[j].calls;k++){
          const ms=[0,0.1,Number.MIN_VALUE,3.5,1e16][(i+j+k)%5];
          frame[j].ms+=ms;samples.record(phases[j],ms);
        }
        other.record('arena',999);other.frame();
        samples.frame();history.push(frame);if(history.length>limit)history.shift();
        const expected={};
        for(let j=0;j<3;j++){
          const sorted=history.map(f=>f[j].ms).sort((a,b)=>a-b);
          expected[phases[j]]={calls:history.reduce((sum,f)=>sum+f[j].calls,0),meanMs:sorted.reduce((sum,ms)=>sum+ms,0)/history.length,p95Ms:sorted[Math.ceil(history.length*.95)-1]};
        }
        assert.deepEqual(samples.summary(),{frames:history.length,phases:expected});
      }
      samples.record('hud',123);samples.reset();
      assert.equal(other.summary().phases.arena.meanMs,999);
    }
  }
});
