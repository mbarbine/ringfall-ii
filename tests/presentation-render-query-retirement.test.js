// tests/presentation-render-query-retirement.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRenderMetrics} from '../src/render-metrics.js';

function fixture({autoReset=true}={}){
  const owned=new Set(),deleted=[],reads=[];
  let current=null,next=0,failResult=false,failAvailability=false,resultNs=16000000;
  const gl={CURRENT_QUERY:3,QUERY_RESULT_AVAILABLE:4,QUERY_RESULT:5,
    getExtension(name){return name==='EXT_disjoint_timer_query_webgl2'?{TIME_ELAPSED_EXT:1,GPU_DISJOINT_EXT:2}:null;},
    isContextLost:()=>false,getParameter:()=>false,getQuery:()=>current,
    createQuery(){const q={id:++next,ready:false};owned.add(q);return q;},
    beginQuery(_,q){assert.equal(current,null);current=q;},
    endQuery(){assert.ok(current);current=null;},
    getQueryParameter(q,key){assert.ok(owned.has(q));if(key===4){if(failAvailability)throw Error('availability fault');return q.ready;}
      assert.equal(key,5);assert.equal(q.ready,true);reads.push(q.id);if(failResult)throw Error('result read fault');return resultNs;},
    deleteQuery(q){assert.ok(owned.delete(q),'delete exactly once');deleted.push(q.id);}};
  const info={autoReset,render:{frame:0,calls:0,triangles:0,points:0,lines:0},reset(){Object.assign(this.render,{calls:0,triangles:0,points:0,lines:0});}};
  const metrics=createRenderMetrics({info,getContext:()=>gl});
  const frame=()=>{metrics.begin();info.render.frame++;info.render.calls+=7;info.render.triangles+=12;metrics.end();};
  return {metrics,info,owned,deleted,reads,frame,ready(){for(const q of owned)q.ready=true;},
    result(ns){resultNs=ns;},failResult(){failResult=true;},failAvailability(){failAvailability=true;}};
}
function assertRetired(f,ids){assert.equal(f.owned.size,0);assert.deepEqual(f.deleted,ids);assert.equal(f.metrics.snapshot().gpu.pending,0);}

test('a ready query is retired even when its result read throws',()=>{
  const f=fixture();f.frame();f.ready();f.failResult();f.frame();
  assert.equal(f.metrics.snapshot().gpu.status,'unavailable');assertRetired(f,[1]);
  assert.equal(f.info.autoReset,true);assert.deepEqual(f.metrics.snapshot().presentation,{renders:1,calls:7,triangles:12,points:0,lines:0});
  f.metrics.dispose();assertRetired(f,[1]);
});
test('result failure retires both pending queries without duplicate deletion',()=>{
  const f=fixture();for(let i=0;i<7;i++)f.frame();assert.equal(f.owned.size,2);
  f.ready();f.failResult();f.frame();assertRetired(f,[1,2]);assert.deepEqual(f.reads,[1]);
  for(let i=0;i<15;i++)f.frame();f.metrics.dispose();assertRetired(f,[1,2]);
});
test('result failure invalidates an earlier measured sample',()=>{
  const f=fixture();f.frame();f.ready();f.frame();assert.equal(f.metrics.snapshot().gpu.meanMs,16);
  for(let i=0;i<5;i++)f.frame();f.ready();f.failResult();f.frame();
  assert.equal(f.metrics.snapshot().gpu.meanMs,null);assert.equal(f.metrics.snapshot().gpu.count,0);assertRetired(f,[1,2]);
});
test('ordinary successful timing and draw accounting remain identical',()=>{
  const f=fixture({autoReset:false});f.frame();f.ready();f.frame();assertRetired(f,[1]);
  assert.equal(f.info.autoReset,false);assert.equal(f.info.render.calls,14);assert.equal(f.metrics.snapshot().presentation.calls,7);
  assert.deepEqual(f.metrics.snapshot().gpu,{status:'measured',count:1,pending:0,meanMs:16,p95Ms:16,samplingEvery:6,scope:'presentation commands; excludes compositor and display'});
});
test('unready queries are never read synchronously',()=>{
  const f=fixture();for(let i=0;i<13;i++)f.frame();assert.deepEqual(f.reads,[]);assert.equal(f.owned.size,2);
  f.metrics.dispose();assertRetired(f,[1,2]);
});
test('availability failure still retires all pending ownership',()=>{
  const f=fixture();f.frame();f.failAvailability();f.frame();assertRetired(f,[1]);assert.deepEqual(f.reads,[]);
  assert.equal(f.metrics.snapshot().gpu.status,'unavailable');
});

for(const ns of [NaN,Infinity,-1])test(`invalid GPU result ${ns} invalidates the previous window and recovers`,()=>{
  const f=fixture();f.frame();f.ready();f.frame();
  assert.equal(f.metrics.snapshot().gpu.meanMs,16);
  for(let i=0;i<5;i++)f.frame();f.ready();f.result(ns);f.frame();
  assertRetired(f,[1,2]);
  const invalid=f.metrics.snapshot();
  assert.equal(invalid.gpu.status,'invalid result');assert.equal(invalid.gpu.count,0);
  assert.equal(invalid.gpu.meanMs,null);assert.equal(invalid.gpu.p95Ms,null);
  assert.equal(invalid.presentation.calls,7);assert.equal(f.info.autoReset,true);
  for(let i=0;i<5;i++)f.frame();f.ready();f.result(0);f.frame();
  assertRetired(f,[1,2,3]);
  assert.equal(f.metrics.snapshot().gpu.status,'measured');
  assert.equal(f.metrics.snapshot().gpu.count,1);assert.equal(f.metrics.snapshot().gpu.meanMs,0);
  f.metrics.dispose();assertRetired(f,[1,2,3]);
});
