// tests/presentation-render-lab-init-abort.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {qualifyWebGPU} from '../src/render-lab-benchmark.js';

function deferred(){let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject};}
function harness(){
  const controller=new AbortController(),renderer={},calls=[];
  const options={supported:true,signal:controller.signal,
    create:async()=>{calls.push('create');return renderer;},
    initialize:async r=>{assert.equal(r,renderer);calls.push('init');},
    native:r=>{assert.equal(r,renderer);calls.push('native');return true;},
    dispose:r=>{assert.equal(r,renderer);calls.push('dispose');}};
  return {controller,renderer,calls,options};
}
const cancelled={status:'cancelled',reason:'Benchmark cancelled or tab hidden'};

test('already cancelled qualification performs no device work',async()=>{
  const h=harness();h.controller.abort();
  assert.deepEqual(await qualifyWebGPU(h.options),cancelled);
  assert.deepEqual(h.calls,[]);
});
test('cancellation during creation skips initialization and disposes late renderer once',async()=>{
  const h=harness(),creation=deferred();
  const result=qualifyWebGPU({...h.options,create:()=>{h.calls.push('create');return creation.promise;}});
  h.controller.abort();assert.deepEqual(h.calls,['create']);
  creation.resolve(h.renderer);
  assert.deepEqual(await result,cancelled);
  assert.deepEqual(h.calls,['create','dispose']);
});
test('cancellation during initialization waits for safe ownership cleanup and never reports ready',async()=>{
  const h=harness(),init=deferred(),entered=deferred();
  const result=qualifyWebGPU({...h.options,initialize:r=>{assert.equal(r,h.renderer);h.calls.push('init');entered.resolve();return init.promise;}});
  await entered.promise;h.controller.abort();
  assert.deepEqual(h.calls,['create','init']);
  init.resolve();
  assert.deepEqual(await result,cancelled);
  assert.deepEqual(h.calls,['create','init','dispose']);
});
test('late initialization failure after cancellation still releases the owned renderer',async()=>{
  const h=harness(),init=deferred(),entered=deferred();
  const result=qualifyWebGPU({...h.options,initialize:()=>{h.calls.push('init');entered.resolve();return init.promise;}});
  await entered.promise;h.controller.abort();init.reject(new Error('device lost'));
  assert.deepEqual(await result,cancelled);
  assert.deepEqual(h.calls,['create','init','dispose']);
});
test('uncancelled qualification preserves ready and original failure outcomes',async()=>{
  const h=harness();assert.deepEqual(await qualifyWebGPU(h.options),{status:'ready',renderer:h.renderer});
  assert.deepEqual(h.calls,['create','init','native']);
  const f=harness();assert.deepEqual(await qualifyWebGPU({...f.options,initialize:async()=>{throw Error('device lost');}}),{status:'unavailable',reason:'device lost'});
  assert.deepEqual(f.calls,['create','dispose']);
});
