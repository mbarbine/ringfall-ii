// tests/presentation-phase-sparse-summary.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {FramePhaseSamples,framePhaseCaption} from '../src/frame-phase-timing.js';

function summarizeWithSortLengths(samples){
  const originalArray=Array.prototype.sort,originalNumeric=Float64Array.prototype.sort,lengths=[];
  const numericDescriptor=Object.getOwnPropertyDescriptor(Float64Array.prototype,'sort');
  let summary;
  try{
    // Observe both numeric storage choices without weakening the sparse-work boundary.
    Array.prototype.sort=function(...args){lengths.push(this.length);return originalArray.apply(this,args);};
    Float64Array.prototype.sort=function(...args){lengths.push(this.length);return originalNumeric.apply(this,args);};
    summary=samples.summary();
  }finally{
    Array.prototype.sort=originalArray;
    if(numericDescriptor)Object.defineProperty(Float64Array.prototype,'sort',numericDescriptor);
    else delete Float64Array.prototype.sort;
  }
  return {summary,lengths};
}

test('absent and measured-zero phases avoid sorting without losing call counts',()=>{
  const samples=new FramePhaseSamples(180);
  for(let i=0;i<180;i++){
    samples.record('hud',0);samples.frame();
  }
  const {summary,lengths}=summarizeWithSortLengths(samples);
  assert.deepEqual(summary.phases,{simulation:{calls:0,meanMs:0,p95Ms:0},arena:{calls:0,meanMs:0,p95Ms:0},hud:{calls:180,meanMs:0,p95Ms:0}});
  assert.match(framePhaseCaption(summary),/local sim none · arena none · HUD 0\.0\/0\.0/);
  assert.deepEqual(lengths,[]);
});

test('sparse phase keeps the full-window nearest-rank percentile and sorts only positive durations',()=>{
  const samples=new FramePhaseSamples(180);
  for(let i=0;i<180;i++){
    if(i<9)samples.record('simulation',i+1);
    if(i<10)samples.record('hud',i+1);
    samples.record('arena',1);samples.frame();
  }
  const {summary,lengths}=summarizeWithSortLengths(samples);
  assert.deepEqual(summary.phases,{simulation:{calls:9,meanMs:45/180,p95Ms:0},arena:{calls:180,meanMs:1,p95Ms:1},hud:{calls:10,meanMs:55/180,p95Ms:1}});
  assert.deepEqual(lengths,[9,180,10]);
});

test('a singleton positive sample needs no sort and remains visible at the percentile',()=>{
  const samples=new FramePhaseSamples(1);
  samples.record('arena',0);samples.record('arena',3.5);samples.frame();
  const {summary,lengths}=summarizeWithSortLengths(samples);
  assert.deepEqual(summary.phases.arena,{calls:2,meanMs:3.5,p95Ms:3.5});
  assert.deepEqual(lengths,[]);
});
