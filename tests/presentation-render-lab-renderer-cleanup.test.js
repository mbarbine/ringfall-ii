// tests/presentation-render-lab-renderer-cleanup.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {qualifyWebGPU} from '../src/render-lab-benchmark.js';

const source=readFileSync(new URL('../src/render-lab.js',import.meta.url),'utf8');
const entry=source.slice(source.indexOf('start.addEventListener("click",async()=>{'));
function harness({removeError,disposeError,measureError,gpuFirst=false,gpuProbe}={}){
 const calls=[],listeners=new Map();
 const element=()=>({disabled:false,addEventListener(){},removeEventListener(){}});
 const start={...element(),addEventListener:(event,fn)=>listeners.set(event,fn)};
 const stop=element(),output={},download=element();
 const renderer={domElement:{remove(){calls.push('remove');if(removeError)throw removeError;}},dispose(){calls.push('dispose');if(disposeError)throw disposeError;}};
 const context={start,stop,output,download,reverse:{...element(),checked:gpuFirst},profileSelect:{...element(),value:'standard'},targetSelect:{...element(),value:'60'},fixtureSelect:{...element(),value:'deck'},
  benchmarking:false,exporting:false,lastReport:null,benchmarkController:null,AbortController,
  pwa:{canNavigate:()=>true,refresh(){}},document:{hidden:false,addEventListener(){},removeEventListener(){}},navigator:{gpu:true},
  renderLabProfiles:{standard:[960,540]},T:{WebGLRenderer:class{constructor(){return renderer;}}},
  qualifyWebGPU:async options=>{calls.push('gpu');return gpuProbe?gpuProbe(options):{status:'unavailable',reason:'fixture'};},
  measure:async()=>{calls.push('measure');if(measureError)throw measureError;return {drawCalls:2,triangles:30};},
  compareRenderResults:(a,b)=>({status:a?.status==='measured'&&b?.status==='measured'?'matched-submission':'incomplete'}),
 };
 runInNewContext(entry,context);
 return {calls,start,stop,download,context,run:async()=>{await listeners.get('click')();return JSON.parse(output.textContent);}};
}
test('canvas removal failure still attempts renderer disposal and holds the remaining backend',async()=>{
 const h=harness({removeError:Error('remove failed')});const r=await h.run();
 assert.deepEqual(h.calls,['measure','remove','dispose']);assert.equal(r.WebGL.status,'failed');assert.equal(r.WebGL.reason,'remove failed');assert.equal(r.partial,true);assert.equal(r.comparison.status,'incomplete');assert.equal(h.start.disabled,false);assert.equal(h.stop.disabled,true);
});
test('renderer disposal failure preserves the primary measurement error and marks the report partial',async()=>{
 const h=harness({measureError:Error('compile failed'),disposeError:Error('dispose failed')});const r=await h.run();
 assert.deepEqual(h.calls,['measure','remove','dispose']);assert.equal(r.WebGL.status,'failed');assert.equal(r.WebGL.reason,'compile failed');assert.deepEqual(r.WebGL.cleanupErrors,['dispose failed']);assert.equal(r.partial,true);assert.equal(r.comparison.status,'incomplete');
});
test('both cleanup failures remain visible and prevent a measured comparison',async()=>{
 const h=harness({removeError:Error('remove failed'),disposeError:Error('dispose failed')});const r=await h.run();
 assert.deepEqual(h.calls,['measure','remove','dispose']);assert.equal(r.WebGL.status,'failed');assert.deepEqual(r.WebGL.cleanupErrors,['remove failed','dispose failed']);assert.equal(r.partial,true);
});
test('successful cleanup preserves measured output and continues to the second backend',async()=>{
 const h=harness();const r=await h.run();assert.deepEqual(h.calls,['measure','remove','dispose','gpu']);assert.deepEqual(r.WebGL,{status:'measured',drawCalls:2,triangles:30});assert.equal(r.WebGPU.status,'unavailable');assert.equal(r.partial,undefined);
});

// Use the real qualification helper; only device creation/initialization are controlled.
function failedProbe({initError,native=false,disposeError,cancel=false}={}){
 const calls=[];
 const probe=options=>qualifyWebGPU({...options,create:async()=>({dispose(){calls.push('gpu dispose');if(disposeError)throw disposeError;}}),
  initialize:async()=>{if(cancel)controller.abort();if(initError)throw initError;},native:()=>native});
 let controller;
 const h=harness({gpuFirst:true,gpuProbe:options=>{controller=h.context.benchmarkController;return probe(options);}});
 return {...h,probeCalls:calls};
}
test('failed WebGPU initialization with failed disposal holds WebGL admission',async()=>{
 const h=failedProbe({initError:Error('device lost'),disposeError:Error('dispose failed')});const r=await h.run();
 assert.deepEqual(h.probeCalls,['gpu dispose']);assert.deepEqual(h.calls,['gpu']);assert.equal(r.WebGL,undefined);
 assert.deepEqual(r.WebGPU,{status:'failed',reason:'device lost',cleanupErrors:['dispose failed']});assert.equal(r.partial,true);assert.equal(r.comparison.status,'incomplete');
});
test('fallback WebGPU disposal failure remains visible and holds WebGL',async()=>{
 const h=failedProbe({disposeError:Error('fallback dispose failed')});const r=await h.run();
 assert.deepEqual(h.probeCalls,['gpu dispose']);assert.deepEqual(h.calls,['gpu']);assert.equal(r.WebGPU.status,'failed');assert.match(r.WebGPU.reason,/fallback backend/);assert.deepEqual(r.WebGPU.cleanupErrors,['fallback dispose failed']);assert.equal(r.partial,true);
});
test('cancelled WebGPU initialization preserves cancellation and records failed disposal',async()=>{
 const h=failedProbe({cancel:true,disposeError:Error('cancel dispose failed')});const r=await h.run();
 assert.deepEqual(h.probeCalls,['gpu dispose']);assert.deepEqual(h.calls,['gpu']);assert.deepEqual(r.WebGPU,{status:'cancelled',reason:'Benchmark cancelled or tab hidden',cleanupErrors:['cancel dispose failed']});assert.equal(r.partial,true);
});
test('failed WebGPU initialization with successful disposal still permits WebGL',async()=>{
 const h=failedProbe({initError:Error('device lost')});const r=await h.run();
 assert.deepEqual(h.probeCalls,['gpu dispose']);assert.deepEqual(h.calls,['gpu','measure','remove','dispose']);assert.deepEqual(r.WebGPU,{status:'unavailable',reason:'device lost'});assert.deepEqual(r.WebGL,{status:'measured',drawCalls:2,triangles:30});assert.equal(r.partial,undefined);
});
