// tests/presentation-frame-summary-scratch.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {FramePhaseSamples} from '../src/frame-phase-timing.js';

const phases=['simulation','arena','hud'];
const data=(i,j)=>i%7===0?0:((i*37+j*13)%109)/7;

test('summary reuses one bounded numeric workspace across phases and changing windows',()=>{
  const samples=new FramePhaseSamples(180);
  for(let i=0;i<180;i++){
    for(let j=0;j<3;j++)samples.record(phases[j],data(i,j));
    samples.frame();
  }
  const originalArraySort=Array.prototype.sort,originalNumericSort=Float64Array.prototype.sort;
  const buffers=new Set();let arraySorts=0,numericSorts=0;
  try{
    Array.prototype.sort=function(...args){arraySorts++;return originalArraySort.apply(this,args);};
    Float64Array.prototype.sort=function(...args){
      numericSorts++;buffers.add(this.buffer);
      assert.ok(this.length<=180);
      return originalNumericSort.apply(this,args);
    };
    for(let i=180;i<270;i++){
      for(let j=0;j<3;j++)samples.record(phases[j],data(i,j));
      samples.frame();samples.summary();
    }
  }finally{
    Array.prototype.sort=originalArraySort;
    delete Float64Array.prototype.sort;
  }
  assert.deepEqual({arraySorts,numericSorts,buffers:buffers.size},{arraySorts:0,numericSorts:270,buffers:1});
  assert.equal([...buffers][0].byteLength,180*8);
});

test('numeric scratch preserves exact ordered sums, zero ranks and detached outputs across resets and instances',()=>{
  const samples=new FramePhaseSamples(17),other=new FramePhaseSamples(2);
  const extreme=[0,-0,Number.MIN_VALUE,1e-20,1,1,0.1,1e16];
  let history=[];
  for(let i=0;i<130;i++){
    if(i===89){samples.reset();history=[];}
    const frame=phases.map((_,j)=>extreme[(i*3+j)%extreme.length]);
    frame.forEach((value,j)=>samples.record(phases[j],value));
    samples.frame();history.push(frame);if(history.length>17)history.shift();
    other.record('arena',i);other.frame();other.summary();
    const expected=Object.fromEntries(phases.map((p,j)=>{
      const sorted=history.map(f=>f[j]).sort((a,b)=>a-b);
      return [p,{calls:history.length,meanMs:sorted.reduce((a,b)=>a+b,0)/history.length,p95Ms:sorted[Math.ceil(history.length*.95)-1]===0?0:sorted[Math.ceil(history.length*.95)-1]}];
    }));
    const report=samples.summary();assert.deepEqual(report.phases,expected);
    report.phases.hud.meanMs=-1;assert.deepEqual(samples.summary().phases,expected);
  }
});
