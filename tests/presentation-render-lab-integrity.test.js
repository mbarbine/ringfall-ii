// tests/presentation-render-lab-integrity.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {compareRenderResults,runRenderSample} from '../src/render-lab-benchmark.js';
const measured=()=>({status:'measured',triangles:7536,drawCalls:18,
  frameIntervalMs:{count:120,p50:16,p95:18,max:20},
  renderCpuMs:{count:120,p50:1,p95:2,max:3}});
const both=(patch)=>[Object.assign(measured(),patch),Object.assign(measured(),patch)];
test('unreported or invalid submitted geometry cannot establish equal work',()=>{
  for(const patch of [{triangles:undefined},{drawCalls:undefined},{triangles:0},{drawCalls:-1},{triangles:Infinity},{drawCalls:1.5}])
    assert.equal(compareRenderResults(...both(patch)).status,'incomplete');
});
test('both frame and CPU sample counts must be positive safe integers',()=>{
  for(const count of [undefined,0,-1,1.5,Infinity,NaN])for(const key of ['frameIntervalMs','renderCpuMs']){
    const a=measured(),b=measured();a[key].count=b[key].count=count;
    assert.equal(compareRenderResults(a,b).status,'incomplete');
  }
});
test('CPU and frame observations must cover the same sample window',()=>{
  const a=measured(),b=measured(); b.renderCpuMs.count=119;
  assert.equal(compareRenderResults(a,b).status,'different-workload');
  a.renderCpuMs.count=119;
  assert.equal(compareRenderResults(a,b).status,'different-workload');
});
test('negative or nonfinite p95 timings are not comparable',()=>{
  for(const p95 of [-1,NaN,Infinity])for(const key of ['frameIntervalMs','renderCpuMs']){
    const a=measured(),b=measured(); b[key].p95=p95;
    assert.equal(compareRenderResults(a,b).status,'incomplete');
  }
});
test('actual sampler outputs retain exact deltas and geometry mismatch semantics',async()=>{
  const make=async(frame,cpu)=>{
    let tick=0,work=0;
    const timing=await runRenderSample({warmup:2,count:120,nextFrame:async()=>tick+=frame,now:()=>work,render:()=>{work+=cpu;}});
    return {status:'measured',triangles:7536,drawCalls:18,...timing};
  };
  const a=await make(16,2),b=await make(18,1);
  assert.deepEqual(compareRenderResults(a,b),{status:'matched-submission',webGpuMinusWebGlFrameP95Ms:2,webGpuMinusWebGlCpuP95Ms:-1});
  assert.equal(compareRenderResults(a,{...b,drawCalls:19}).status,'different-workload');
});
