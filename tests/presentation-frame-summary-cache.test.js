// tests/presentation-frame-summary-cache.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {FramePhaseSamples} from '../src/frame-phase-timing.js';

test('unchanged completed window is sorted once, with live unavailable accounting and detached results',()=>{
  const samples=new FramePhaseSamples(3);
  for(let i=1;i<=3;i++){
    for(const phase of ['simulation','arena','hud'])samples.record(phase,i);
    samples.frame();
  }
  const original=Float64Array.prototype.sort, array=Array.prototype.sort;
  let sorts=0;
  try{
    Float64Array.prototype.sort=function(...args){sorts++;return original.apply(this,args);};
    Array.prototype.sort=function(...args){sorts++;return array.apply(this,args);};
    const first=samples.summary();
    first.phases.arena.meanMs=-1;first.phases.hud.calls=-1;
    samples.record('arena',9);samples.noteUnavailable();
    for(let i=0;i<20;i++){
      const report=samples.summary();
      assert.equal(report.unavailable,1);
      assert.deepEqual(report.phases.arena,{calls:3,meanMs:2,p95Ms:3});
      assert.deepEqual(report.phases.hud,{calls:3,meanMs:2,p95Ms:3});
    }
    assert.equal(sorts,3);
    samples.frame();
    assert.deepEqual(samples.summary().phases.arena,{calls:3,meanMs:14/3,p95Ms:9});
    assert.equal(sorts,6);
    samples.reset();assert.equal(samples.summary(),null);
    samples.record('hud',5);samples.frame();
    assert.deepEqual(samples.summary(),{frames:1,phases:{simulation:{calls:0,meanMs:0,p95Ms:0},arena:{calls:0,meanMs:0,p95Ms:0},hud:{calls:1,meanMs:5,p95Ms:5}}});
  }finally{
    delete Float64Array.prototype.sort;
    Array.prototype.sort=array;
  }
});
