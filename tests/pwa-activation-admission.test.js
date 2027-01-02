// tests/pwa-activation-admission.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../src/pwa.js',import.meta.url),'utf8');
const start=source.indexOf('  async function activateUpdate() {');
const end=source.indexOf('  function reload()',start);
assert.ok(start>=0&&end>start);
const method=source.slice(start,end);
function fixture(change=()=>{},response=()=>Promise.resolve({ok:true})) {
  const state={error:'',message:''},worker={},events=[];
  const model={idle:true,disposed:false,lease:null,registration:{waiting:worker},maintenance:null};
  const fn=Function('model','state','events','change','response',`
    let mutationRevision=0;
    const safeIdle=()=>model.idle&&!model.disposed;
    const invalidateStatus=()=>{};
    const setError=message=>{state.error=message;};
    const notify=()=>{if(!model.disposed)change(model);};
    const request=(worker,type)=>{events.push(['request',worker,type]);return response();};
    const commitUpdate=worker=>events.push(['commit',worker]);
    return async()=>{with(model){${method}\nreturn activateUpdate();}};
  `)(model,state,events,change,response);
  return {model,state,events,worker,run:fn};
}
for(const [name,change] of [
  ['play begins',m=>{m.idle=false;}],
  ['waiting worker replaced',m=>{m.registration={waiting:{}};}],
  ['maintenance lease acquired',m=>{m.lease={};}],
  ['controller disposed',m=>{m.disposed=true;}],
]) test(`activation withheld when ${name} during publication`,async()=>{
  const f=fixture(m=>{if(m.maintenance==='activate')change(m);});
  await f.run();assert.deepEqual(f.events,[]);assert.equal(f.model.maintenance,null);
});
test('late successful reply after disposal does not commit',async()=>{
  let resolve;const f=fixture(()=>{},()=>new Promise(r=>{resolve=r;}));
  const task=f.run();f.model.disposed=true;resolve({ok:true});await task;
  assert.deepEqual(f.events,[['request',f.worker,'FRWF_PWA_ACTIVATE']]);
});
test('late rejected reply after disposal does not mutate error',async()=>{
  let resolve;const f=fixture(()=>{},()=>new Promise(r=>{resolve=r;}));
  const task=f.run();f.model.disposed=true;resolve({ok:false,error:'late error'});await task;
  assert.equal(f.state.error,'');
});
test('ordinary activation requests and commits exactly once',async()=>{
  const f=fixture();await f.run();assert.deepEqual(f.events,[['request',f.worker,'FRWF_PWA_ACTIVATE'],['commit',f.worker]]);assert.equal(f.model.maintenance,null);
});
test('worker refusal remains visible without commit',async()=>{
  const f=fixture(()=>{},()=>Promise.resolve({ok:false,error:'other window busy'}));await f.run();assert.equal(f.state.error,'other window busy');assert.equal(f.events.length,1);
});
