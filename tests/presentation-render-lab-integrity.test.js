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

test('unsupported frame targets reject before scheduling or rendering the default 150 frames',async()=>{
  let requests=0,renders=0,clockReads=0;
  await assert.rejects(runRenderSample({targetHz:59,
    nextFrame:async()=>++requests*16,now:()=>++clockReads,render:()=>renders++,
  }),/Unsupported frame target/);
  assert.deepEqual([requests,renders,clockReads],[0,0,0]);
});
test('unsafe individual or combined sample counts reject before requesting a frame',async()=>{
  for(const [warmup,count] of [[Number.MAX_SAFE_INTEGER+1,1],[1,Number.MAX_SAFE_INTEGER+1],[Number.MAX_SAFE_INTEGER,1]]){
    let requests=0;
    await assert.rejects(runRenderSample({warmup,count,
      nextFrame:async()=>{requests++;throw Error('unexpected frame admission');},now:()=>0,render:()=>{},
    }),RangeError);
    assert.equal(requests,0);
  }
});
test('all supported targets preserve exact measured windows and render counts',async()=>{
  for(const targetHz of [30,60,120]){
    let requests=0,rendered=[],work=0;
    const result=await runRenderSample({targetHz,warmup:2,count:3,
      nextFrame:async()=>++requests*16,now:()=>work,render:i=>{rendered.push(i);work+=2;},
    });
    assert.deepEqual(rendered,[0,1,2,3,4]);assert.equal(requests,5);
    assert.deepEqual(result,{frameIntervalMs:{count:3,p50:16,p95:16,max:16},renderCpuMs:{count:3,p50:2,p95:2,max:2},
      frameBudget:{targetHz,budgetMs:1000/targetHz,late:targetHz===120?3:0,total:3,tolerancePercent:8}});
  }
});
