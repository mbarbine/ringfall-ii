import test from "node:test";
import assert from "node:assert/strict";
import {qualifyWebGPU,runRenderSample,summarizeFrames} from "../src/render-lab-benchmark.js";

test("keeps cold frames out and reports frame time separately from CPU submission",async()=>{
  let time=0, n=0, work=0;
  const timing=await runRenderSample({warmup:2,count:3,
    nextFrame:async()=>{time+=[84,61,16,17,24][n++];return time;},
    now:()=>work, render:i=>{work+=[100,92,1,2,3][i];},
  });
  assert.deepEqual(timing,{frameIntervalMs:{count:3,p50:17,p95:24,max:24},
    renderCpuMs:{count:3,p50:2,p95:3,max:3}});
  assert.throws(()=>summarizeFrames([NaN]),/nonnegative/);
});

test("stops measuring when cancellation happens during the next-frame wait",async()=>{
  let cancelled=false, frames=0;
  await assert.rejects(runRenderSample({warmup:1,count:1,
    nextFrame:async()=>{cancelled=true;return 20;},
    render:()=>frames++, now:()=>0,interrupted:()=>cancelled,
  }),/cancelled/);
  assert.equal(frames,0);
});

test("only initialized native WebGPU qualifies; unsupported and silent fallback stay distinct",async()=>{
  let created=0, disposed=0;
  const renderer={kind:"WebGL"};
  const stub={supported:true, create:async()=>{created++;return renderer;},
    native:r=>r.kind==="WebGPU", initialize:async()=>{},dispose:r=>{assert.equal(r,renderer);disposed++;}};
  assert.equal((await qualifyWebGPU({...stub,supported:false})).status,"unavailable");
  assert.equal(created,0);
  assert.match((await qualifyWebGPU(stub)).reason,/fallback backend/);
  assert.equal(disposed,1);
  assert.match((await qualifyWebGPU({...stub,initialize:async()=>{throw Error("device lost");}})).reason,/device lost/);
  assert.equal(disposed,2);
  renderer.kind="WebGPU";
  assert.deepEqual(await qualifyWebGPU(stub),{status:"ready",renderer});
  assert.equal(disposed,2);
});
