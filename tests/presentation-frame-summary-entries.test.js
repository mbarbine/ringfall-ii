// tests/presentation-frame-summary-entries.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {FramePhaseSamples} from '../src/frame-phase-timing.js';

const phases=['simulation','arena','hud'];
test('completed and cached frame reports avoid transient entry lists',()=>{
  const samples=new FramePhaseSamples(180);
  for(let i=0;i<180;i++){samples.record('arena',i);samples.frame();}
  const original=Object.fromEntries;
  let entries=0;
  try{
    Object.fromEntries=function(...args){entries++;return original.apply(this,args);};
    for(let i=0;i<1200;i++){
      samples.record('arena',i%33);samples.frame();
      samples.summary();samples.summary();
    }
  }finally{Object.fromEntries=original;}
  assert.equal(entries,0);
});

test('detached phase reports match an independent ordered-window reference',()=>{
  for(const limit of [1,2,17,180]){
    const samples=new FramePhaseSamples(limit);let history=[],unavailable=0;
    for(let i=0;i<512;i++){
      if(i===301){samples.reset();history=[];unavailable=0;}
      if(i%13===0){samples.noteUnavailable();unavailable++;}
      const frame=phases.map((_,j)=>({calls:(i+j)%4,ms:0}));
      for(let j=0;j<3;j++)for(let k=0;k<frame[j].calls;k++){
        const n=[0,0.1,1e-20,1e16,3.75][(i*3+j+k)%5];
        samples.record(phases[j],n);frame[j].ms+=n;
      }
      samples.frame();history.push(frame);if(history.length>limit)history.shift();
      const expected={frames:history.length,...(unavailable?{unavailable}:{}),phases:{}};
      for(let j=0;j<3;j++){
        const sorted=history.map(f=>f[j].ms).sort((a,b)=>a-b);
        expected.phases[phases[j]]={calls:history.reduce((n,f)=>n+f[j].calls,0),meanMs:sorted.reduce((n,v)=>n+v,0)/history.length,p95Ms:sorted[Math.ceil(history.length*.95)-1]};
      }
      const result=samples.summary();assert.deepEqual(result,expected);
      assert.deepEqual(Object.keys(result.phases),phases);
      result.phases.arena.calls=-1;delete result.phases.hud;
      assert.deepEqual(samples.summary(),expected);
    }
  }
});
