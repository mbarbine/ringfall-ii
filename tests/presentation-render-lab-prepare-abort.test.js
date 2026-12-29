// tests/presentation-render-lab-prepare-abort.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

// Execute the actual page's measure function with isolated renderer/DOM boundaries.
const source=readFileSync(new URL('../src/render-lab.js',import.meta.url),'utf8');
const start=source.indexOf('async function measure(');
const end=source.indexOf('\ndownload.addEventListener',start);
assert.ok(start>=0&&end>start,'measure source boundary');
const measureSource=source.slice(start,end);
function deferred(){let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject};}
function harness({load,compile,advance,closeFight,closeScene}={}){
 const controller=new AbortController(),calls=[];
 const fight={advance:()=>calls.push('fight pose'),close:()=>{calls.push('fight close');closeFight?.();}};
 const renderer={domElement:{},setPixelRatio:()=>{},setSize:()=>{},
  compileAsync:()=>{calls.push('compile');return compile?.()??Promise.resolve();},
  info:{render:{drawCalls:2,triangles:30}}};
 const measure=runInNewContext(`(${measureSource})`,{
  preview:{append:()=>calls.push('append')},T:{ACESFilmicToneMapping:4},
  fixture:()=>({scene:{},camera:{},advance:()=>{calls.push('pose');advance?.();},close:()=>{calls.push('scene close');closeScene?.();}}),
  addFightFixture:async()=>{calls.push('load');await load?.();return fight;},
  runRenderSample:async()=>{calls.push('sample');return {frameIntervalMs:{count:120,p95:16},renderCpuMs:{count:120,p95:2}};},
 });
 return {controller,calls,run:()=>measure(renderer,controller,960,540,60,'fighters')};
}
const cancelled=/Benchmark cancelled or tab hidden/;
test('pre-cancelled preparation admits no fixture work',async()=>{
 const h=harness();h.controller.abort();await assert.rejects(h.run(),cancelled);assert.deepEqual(h.calls,[]);
});
test('cancel during actor load closes late fixture without pose or compile',async()=>{
 const wait=deferred(),h=harness({load:()=>wait.promise});const result=h.run();h.controller.abort();
 assert.deepEqual(h.calls,['append','load']);wait.resolve();await assert.rejects(result,cancelled);
 assert.deepEqual(h.calls,['append','load','fight close','scene close']);
});
test('cancel during compile waits for settlement, then cleans without sampling',async()=>{
 const entered=deferred(),wait=deferred(),h=harness({compile:()=>{entered.resolve();return wait.promise;}});
 const result=h.run();await entered.promise;h.controller.abort();assert.deepEqual(h.calls,['append','load','pose','fight pose','compile']);
 wait.resolve();await assert.rejects(result,cancelled);assert.deepEqual(h.calls,['append','load','pose','fight pose','compile','fight close','scene close']);
});
test('uncancelled preparation retains order, submitted geometry and timing',async()=>{
 const h=harness();const result=await h.run();assert.deepEqual(JSON.parse(JSON.stringify(result)),{frameIntervalMs:{count:120,p95:16},renderCpuMs:{count:120,p95:2},drawCalls:2,triangles:30});
 assert.deepEqual(h.calls,['append','load','pose','fight pose','compile','sample','fight close','scene close']);
});
test('compile rejection preserves original error and closes fixture',async()=>{
 const error=new Error('compile failed'),h=harness({compile:()=>Promise.reject(error)});
 await assert.rejects(h.run(),e=>e===error);assert.deepEqual(h.calls,['append','load','pose','fight pose','compile','fight close','scene close']);
});

test('a failed actor cleanup still closes the scene and rejects the sample',async()=>{
 const error=new Error('actor cleanup failed'),h=harness({closeFight:()=>{throw error;}});
 await assert.rejects(h.run(),e=>e===error);
 assert.deepEqual(h.calls,['append','load','pose','fight pose','compile','sample','fight close','scene close']);
});
test('compile failure remains primary even if both fixture disposers fail',async()=>{
 const error=new Error('compile failed'),h=harness({compile:()=>Promise.reject(error),closeFight:()=>{throw Error('actor cleanup');},closeScene:()=>{throw Error('scene cleanup');}});
 await assert.rejects(h.run(),e=>e===error);
 assert.deepEqual(h.calls,['append','load','pose','fight pose','compile','fight close','scene close']);
});
test('scene cleanup failure alone cannot admit measured output',async()=>{
 const error=new Error('scene cleanup failed'),h=harness({closeScene:()=>{throw error;}});
 await assert.rejects(h.run(),e=>e===error);
 assert.deepEqual(h.calls,['append','load','pose','fight pose','compile','sample','fight close','scene close']);
});
