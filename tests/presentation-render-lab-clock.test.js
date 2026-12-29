// tests/presentation-render-lab-clock.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {summarizeFrames,frameBudget,runRenderSample} from '../src/render-lab-benchmark.js';

function sample(frames, cpu, options={}) {
  let frame=0, clock=0;
  return runRenderSample({warmup:1,count:1,nextFrame:async()=>frames[frame++],
    now:()=>cpu[clock++],render:()=>{},...options});
}

test('sparse timing windows cannot become measured or on-budget samples',()=>{
  for(const values of [Array(2),[16,,18]]){
    assert.throws(()=>summarizeFrames(values),/nonnegative/);
    assert.throws(()=>frameBudget(values,60),/nonnegative/);
  }
});
test('coercible and nonfinite animation timestamps fail before rendering',async()=>{
  for(const t of ['16',null,false,[16],NaN,Infinity]){
    let renders=0;
    await assert.rejects(sample([t,32],[0,1,2,3],{render:()=>renders++}),/frame clock/);
    assert.equal(renders,0);
  }
});
test('CPU clock endpoints cannot be coerced into evidence',async()=>{
  for(const t of ['2',null,false,[2],NaN,Infinity])
    await assert.rejects(sample([16,32],[0,1,t,3]),/CPU clock/);
});
test('warmup clock regression and inter-frame CPU regression invalidate the window',async()=>{
  await assert.rejects(sample([32,16,48],[0,1,2,3,4,5],{warmup:2}),/frame clock/);
  await assert.rejects(sample([16,32],[10,9,20,21]),/CPU clock/);
  await assert.rejects(sample([16,32],[10,11,5,6]),/CPU clock/);
});
test('cancellation during the final submission never yields a measured report',async()=>{
  let cancelled=false;
  await assert.rejects(sample([16,32],[0,1,2,3],{
    render:i=>{if(i===1)cancelled=true;},interrupted:()=>cancelled,
  }),/cancelled/);
});
test('valid coarse clocks and exact original deadline outputs remain supported',async()=>{
  assert.deepEqual(await sample([16,16],[2,2,2,2],{targetHz:60}),{
    frameIntervalMs:{count:1,p50:0,p95:0,max:0},renderCpuMs:{count:1,p50:0,p95:0,max:0},
    frameBudget:{targetHz:60,budgetMs:1000/60,late:0,total:1,tolerancePercent:8},
  });
});
