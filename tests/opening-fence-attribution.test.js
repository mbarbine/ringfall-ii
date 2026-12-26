// tests/opening-fence-attribution.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {waitForOpeningFrame,createOpeningPreparationEvidence} from '../src/opening-frame.js';
import {checkOpeningPreparation} from '../tools/opening-evidence.mjs';

function fixture(t,{context=0,setup=0,flush=0,yieldMs=16,poll=0,cleanup=0,code=0x911A}={}){
 let now=0;
 const calls=[],fence={};
 t.mock.method(performance,'now',()=>now);
 t.mock.method(globalThis,'setTimeout',(resolve,ms)=>{
  assert.equal(ms,16);calls.push('yield');now+=yieldMs;queueMicrotask(resolve);
 });
 const gl={SYNC_GPU_COMMANDS_COMPLETE:0x9117,ALREADY_SIGNALED:0x911A,TIMEOUT_EXPIRED:0x911B,CONDITION_SATISFIED:0x911C,WAIT_FAILED:0x911D,
  isContextLost(){calls.push('context');now+=context;return false;},
  fenceSync(condition,flags){assert.equal(condition,0x9117);assert.equal(flags,0);calls.push('fence');now+=setup;return fence;},
  flush(){calls.push('flush');now+=flush;},
  clientWaitSync(sync,flags,timeout){assert.equal(sync,fence);assert.equal(flags,0);assert.equal(timeout,0);calls.push('poll');now+=poll;return code;},
  deleteSync(sync){assert.equal(sync,fence);calls.push('delete');now+=cleanup;}
 };
 return {gl,current:()=>true,calls,now:()=>now};
}
const summary={status:'signaled',elapsedMs:5016,polls:1};
const stages={contextCheckMaxMs:0,fenceSetupMs:0,flushMs:0,pollMaxMs:0,yieldMaxMs:16,cleanupMs:0,beforeFirstYieldMs:0,syncSegmentMaxMs:0};
const expectedCalls=['context','fence','flush','context','yield','context','poll','delete'];
function report(fence){const e=createOpeningPreparationEvidence();e.record(1,12,fence);return {openingPreparation:e.report(1)};}

test('unchanged default API cannot distinguish an injected five-second synchronous flush from a delayed timer',async t=>{
 const f=fixture(t,{flush:5000});
 assert.deepEqual(await waitForOpeningFrame(f.gl,f.current),summary);
 assert.deepEqual(f.calls,expectedCalls);
});
test('unchanged default API has the identical receipt for a delayed timer',async t=>{
 const f=fixture(t,{yieldMs:5016});
 assert.deepEqual(await waitForOpeningFrame(f.gl,f.current),summary);
 assert.deepEqual(f.calls,expectedCalls);
});
for(const [stage,config] of [['fenceSetupMs',{setup:5000}],['flushMs',{flush:5000}],['pollMaxMs',{poll:5000}]])test(`opt-in observer attributes five seconds to ${stage} rather than a GPU-only wait`,async t=>{
 const f=fixture(t,config),r=await waitForOpeningFrame(f.gl,f.current,{diagnostics:true});
 assert.deepEqual(r,{...summary,...stages,[stage]:5000,beforeFirstYieldMs:stage==='pollMaxMs'?0:5000,syncSegmentMaxMs:5000});
 assert.deepEqual(f.calls,expectedCalls);
 assert.deepEqual(checkOpeningPreparation(report(r),{requireFenceAttribution:true}),[{path:'openingPreparation.fence.'+stage,reason:'opening synchronous fence operation exceeded smoke limit'}]);
});
test('a delayed timer stays separate from synchronous fence operations',async t=>{
 const f=fixture(t,{yieldMs:5016}),r=await waitForOpeningFrame(f.gl,f.current,{diagnostics:true});
 assert.deepEqual(r,{...summary,...stages,yieldMaxMs:5016});
 assert.deepEqual(f.calls,expectedCalls);
 assert.deepEqual(checkOpeningPreparation(report(r),{requireFenceAttribution:true}),[{path:'openingPreparation.fence.yieldMaxMs',reason:'opening asynchronous yield exceeded smoke limit'}]);
});
test('cleanup timing is retained separately without changing original pre-cleanup duration',async t=>{
 const f=fixture(t,{cleanup:5000}),r=await waitForOpeningFrame(f.gl,f.current,{diagnostics:true});
 assert.deepEqual(r,{status:'signaled',elapsedMs:16,polls:1,...stages,cleanupMs:5000,syncSegmentMaxMs:5000});
 assert.equal(f.now(),5016);assert.deepEqual(f.calls,expectedCalls);
 assert.deepEqual(checkOpeningPreparation(report(r),{requireFenceAttribution:true}),[{path:'openingPreparation.fence.cleanupMs',reason:'opening synchronous fence operation exceeded smoke limit'}]);
});
test('context-check timing is independent from poll and yield',async t=>{
 const f=fixture(t,{context:1700}),r=await waitForOpeningFrame(f.gl,f.current,{diagnostics:true});
 assert.deepEqual(r,{status:'signaled',elapsedMs:5116,polls:1,...stages,contextCheckMaxMs:1700,beforeFirstYieldMs:3400,syncSegmentMaxMs:3400});
 assert.deepEqual(f.calls,expectedCalls);
});
test('a previous receipt with no timing attribution cannot certify a new required observation',()=>{
 const issues=checkOpeningPreparation(report(summary),{requireFenceAttribution:true});
 assert.equal(issues.length,8);assert.ok(issues.every(i=>i.reason==='missing or invalid fence timing evidence'));
});

test('individually sub-threshold fence calls can block one continuous synchronous segment',async t=>{
 const f=fixture(t,{setup:2600,flush:2400}),r=await waitForOpeningFrame(f.gl,f.current,{diagnostics:true});
 assert.equal(r.beforeFirstYieldMs,5000);assert.equal(r.syncSegmentMaxMs,5000);
 assert.deepEqual(checkOpeningPreparation(report(r),{requireFenceAttribution:true}),[{path:'openingPreparation.fence.syncSegmentMaxMs',reason:'opening continuous synchronous fence work exceeded smoke limit'}]);
});
test('draw and fence setup share the initial synchronous segment before the first yield',async t=>{
 const f=fixture(t,{flush:2700}),r=await waitForOpeningFrame(f.gl,f.current,{diagnostics:true});
 const evidence=createOpeningPreparationEvidence();evidence.record(1,2300,r);
 assert.deepEqual(checkOpeningPreparation({openingPreparation:evidence.report(1)},{requireFenceAttribution:true}),[{path:'openingPreparation.drawMs',reason:'combined first draw and pre-yield fence work exceeded smoke limit'}]);
});
test('post-yield synchronous polling and cleanup retain their combined segment',async t=>{
 const f=fixture(t,{poll:2500,cleanup:2500}),r=await waitForOpeningFrame(f.gl,f.current,{diagnostics:true});
 assert.equal(r.beforeFirstYieldMs,0);assert.equal(r.syncSegmentMaxMs,5000);
 assert.equal(r.elapsedMs,2516);assert.equal(f.now(),5016);
 assert.deepEqual(checkOpeningPreparation(report(r),{requireFenceAttribution:true}),[{path:'openingPreparation.fence.syncSegmentMaxMs',reason:'opening continuous synchronous fence work exceeded smoke limit'}]);
});
test('cancel before the first yield still records cleanup and never admits the card',async t=>{
 const f=fixture(t,{setup:120,flush:80,cleanup:50}),r=await waitForOpeningFrame(f.gl,()=>false,{diagnostics:true});
 assert.equal(r.status,'canceled');assert.equal(r.polls,0);assert.equal(r.elapsedMs,200);
 assert.equal(r.beforeFirstYieldMs,250);assert.equal(r.syncSegmentMaxMs,250);
 assert.deepEqual(f.calls,['context','fence','flush','delete']);
});
