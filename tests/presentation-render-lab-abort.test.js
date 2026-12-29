// tests/presentation-render-lab-abort.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {runRenderSample} from '../src/render-lab-benchmark.js';

function setup() {
  const controller=new AbortController();
  let requested=0,cancelled=0,rendered=0,resolveFrame;
  const options={warmup:1,count:1,signal:controller.signal,
    interrupted:()=>controller.signal.aborted,
    nextFrame:()=>{requested++;return new Promise(resolve=>{resolveFrame=resolve;});},
    cancelFrame:()=>cancelled++,now:()=>0,render:()=>rendered++};
  return {controller,options,resolve:t=>resolveFrame(t),counts:()=>[requested,cancelled,rendered]};
}
function bounded(promise) {
  let timer;
  return Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('frame wait did not settle')),100);})])
    .finally(()=>clearTimeout(timer));
}

test('aborting a suspended animation-frame wait settles immediately and cancels the outstanding request',async()=>{
  const h=setup(),result=runRenderSample(h.options);
  h.controller.abort();
  await assert.rejects(bounded(result),/Benchmark cancelled/);
  assert.deepEqual(h.counts(),[1,1,0]);
  h.resolve(16);
  await Promise.resolve();
  assert.deepEqual(h.counts(),[1,1,0]);
});
test('already aborted sampling never schedules a frame even without an interrupted callback',async()=>{
  const h=setup(); h.controller.abort();
  await assert.rejects(bounded(runRenderSample({...h.options,interrupted:undefined})),/Benchmark cancelled/);
  assert.deepEqual(h.counts(),[0,0,0]);
});
test('completed frames remove the cancellation hook and preserve exact timing output',async()=>{
  const h=setup();
  let clock=0;
  const result=await runRenderSample({...h.options,nextFrame:async()=>clock+=16});
  h.controller.abort();
  assert.deepEqual(h.counts(),[0,0,2]);
  assert.deepEqual(result,{frameIntervalMs:{count:1,p50:16,p95:16,max:16},renderCpuMs:{count:1,p50:0,p95:0,max:0}});
});
test('frame request rejection is preserved and does not retain a cancellation hook',async()=>{
  const h=setup();
  await assert.rejects(runRenderSample({...h.options,nextFrame:()=>Promise.reject(new Error('request failed'))}),/request failed/);
  h.controller.abort();
  assert.deepEqual(h.counts(),[0,0,0]);
});
