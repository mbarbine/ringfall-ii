// tests/presentation-frame-window.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {FramePhaseSamples,createFrameCaptureLifecycle,measureFramePhase,framePhaseCaption} from '../src/frame-phase-timing.js';

const phases=['simulation','arena','hud'];
const bucket=()=>Object.fromEntries(phases.map(p=>[p,{ms:0,calls:0}]));
function expected(frames,unavailable){
  if(!frames.length)return null;
  return {frames:frames.length,...(unavailable?{unavailable}:{}),phases:Object.fromEntries(phases.map(p=>{
    const durations=frames.map(f=>f[p].ms).sort((a,b)=>a-b);
    return [p,{calls:frames.reduce((n,f)=>n+f[p].calls,0),meanMs:durations.reduce((n,ms)=>n+ms,0)/frames.length,p95Ms:durations[Math.ceil(.95*frames.length)-1]}];
  }))};
}
for(const limit of [1,2,17,180])test(`exact rolling summary and reset at window ${limit}`,()=>{
  const samples=new FramePhaseSamples(limit);let frames=[],pending=bucket(),unavailable=0;
  for(let i=0;i<limit*7+17;i++){
    if(i===limit*3+2){samples.record('hud',123);samples.reset();frames=[];pending=bucket();unavailable=0;}
    if(i%11===0){samples.noteUnavailable();unavailable++;}
    for(let j=0;j<i%6;j++){
      const phase=phases[(i+j)%3],ms=(i*31+j*7)%137/3;
      assert.equal(samples.record(phase,ms),true);
      pending[phase].ms+=ms;pending[phase].calls++;
    }
    assert.deepEqual(samples.summary(),expected(frames,unavailable));
    samples.frame();frames.push(pending);if(frames.length>limit)frames.shift();pending=bucket();
    const actual=samples.summary();assert.deepEqual(actual,expected(frames,unavailable));
    actual.phases.arena.calls=-1;
    assert.deepEqual(samples.summary(),expected(frames,unavailable));
  }
});

test('steady-state frame rotation performs no array shift or fresh phase bucket construction',()=>{
  const samples=new FramePhaseSamples(180);
  for(let i=0;i<180;i++){samples.record('arena',i);samples.frame();}
  const originalShift=Array.prototype.shift,originalEntries=Object.fromEntries;
  let shifts=0,entries=0;
  try{
    Array.prototype.shift=function(...args){shifts++;return originalShift.apply(this,args);};
    Object.fromEntries=function(...args){entries++;return originalEntries.apply(this,args);};
    for(let i=0;i<540;i++){samples.record('arena',i);samples.frame();}
  }finally{Array.prototype.shift=originalShift;Object.fromEntries=originalEntries;}
  assert.deepEqual({shifts,entries},{shifts:0,entries:0});
  assert.equal(samples.summary().phases.arena.calls,180);
});

test('recycled phase buckets preserve timer work, zero values and unavailable diagnostics',()=>{
  const samples=new FramePhaseSamples(2);
  const capture=createFrameCaptureLifecycle(()=>samples.reset());
  capture(true);
  for(let i=0;i<9;i++){
    let reads=0;
    assert.equal(measureFramePhase(true,samples,'simulation',()=>i,()=>reads++===0?5:8),i);
    samples.record('hud',0);samples.frame();
  }
  assert.deepEqual(samples.summary().phases,{simulation:{calls:2,meanMs:3,p95Ms:3},arena:{calls:0,meanMs:0,p95Ms:0},hud:{calls:2,meanMs:0,p95Ms:0}});
  measureFramePhase(true,samples,'arena',()=>42,()=>NaN);
  assert.match(framePhaseCaption(samples.summary()),/incomplete \(1 unavailable measurements\)/);
  samples.record('hud',99);capture(false);capture(true);samples.frame();
  assert.deepEqual(samples.summary(),expected([bucket()],0));
});
