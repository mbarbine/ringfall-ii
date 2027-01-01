// tests/presentation-frame-dense-sort.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {FramePhaseSamples} from '../src/frame-phase-timing.js';

const phases=['simulation','arena','hud'];
test('full positive windows avoid temporary typed-array views without changing sparse summaries',()=>{
  const limit=180,samples=new FramePhaseSamples(limit),history=[];
  const original=Float64Array.prototype.subarray;
  let denseViews=0,sparseViews=0,expectedSparse=0,denseWindows=0;
  try{
    for(let i=0;i<900;i++){
      if(i===540){samples.reset();history.length=0;}
      const row=phases.map((_,j)=>i>=360&&i<540&&j===1&&i%3===0?0:((i*37+j*13)%109+1)/7);
      row.forEach((v,j)=>samples.record(phases[j],v));
      samples.frame();history.push(row);if(history.length>limit)history.shift();
      const positive=phases.map((_,j)=>history.filter(r=>r[j]>0).length);
      const dense=positive.every(n=>n===limit);
      if(dense)denseWindows++;
      expectedSparse+=positive.filter(n=>n>1&&n<limit).length;
      Float64Array.prototype.subarray=function(...args){
        if(args[0]===0&&args[1]===limit)denseViews++;else sparseViews++;
        return original.apply(this,args);
      };
      const report=samples.summary();
      delete Float64Array.prototype.subarray;
      const expected=Object.fromEntries(phases.map((name,j)=>{
        const sorted=history.map(r=>r[j]).sort((a,b)=>a-b);
        return [name,{calls:history.length,meanMs:sorted.reduce((a,b)=>a+b,0)/history.length,p95Ms:sorted[Math.ceil(history.length*.95)-1]}];
      }));
      assert.deepEqual(report.phases,expected);
    }
  }finally{delete Float64Array.prototype.subarray;}
  assert.equal(denseWindows,362);
  assert.equal(sparseViews,expectedSparse);
  assert.equal(denseViews,0,`full-window temporary views: ${denseViews}`);
});
