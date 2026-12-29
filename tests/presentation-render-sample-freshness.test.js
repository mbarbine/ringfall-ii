// tests/presentation-render-sample-freshness.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRenderMetrics,renderMetricsText} from '../src/render-metrics.js';

function fixture(){
  const owned=new Set(),foreign={id:'foreign'};
  let current=null,allocate=true,ready=true,ns=12000000,ended=0,deleted=0;
  const gl={CURRENT_QUERY:3,QUERY_RESULT_AVAILABLE:4,QUERY_RESULT:5,
    getExtension:name=>name==='EXT_disjoint_timer_query_webgl2'?{TIME_ELAPSED_EXT:1,GPU_DISJOINT_EXT:2}:null,
    isContextLost:()=>false,getParameter:()=>false,getQuery:()=>current,
    createQuery(){if(!allocate)return null;const q={ns};owned.add(q);return q;},
    beginQuery(_,q){assert.equal(current,null);current=q;},
    endQuery(){assert.ok(owned.has(current));ended++;current=null;},
    getQueryParameter(q,key){assert.ok(owned.has(q));if(key===4)return ready;
      assert.equal(key,5);assert.ok(ready);return q.ns;},
    deleteQuery(q){assert.ok(owned.delete(q));deleted++;}};
  const info={autoReset:true,render:{frame:0,calls:0,triangles:0,points:0,lines:0},
    reset(){Object.assign(this.render,{calls:0,triangles:0,points:0,lines:0});}};
  const metrics=createRenderMetrics({info,getContext:()=>gl});
  const frame=(n=1)=>{for(let i=0;i<n;i++){
    metrics.begin();info.render.frame++;info.render.calls+=7;info.render.triangles+=42;metrics.end();
  }};
  return {metrics,frame,info,owned,foreign,block(v){current=v?foreign:null;},allocate(v){allocate=v;},
    ready(v){ready=v;},value(v){ns=v;},state:()=>({current,ended,deleted})};
}

for(const reason of ['foreign observer','allocation refusal'])test(`GPU timing expires when fresh queries are prevented by ${reason}`,()=>{
  const f=fixture();f.frame(2);
  assert.equal(f.metrics.snapshot().gpu.meanMs,12);
  const original=f.metrics.snapshot().presentation;
  if(reason==='foreign observer')f.block(true);else f.allocate(false);
  f.frame(119); // sequence 121: originating query is exactly 120 frames old.
  assert.equal(f.metrics.snapshot().gpu.meanMs,12);
  f.frame(); // sequence 122: too old, even without an expired pending query.
  const stale=f.metrics.snapshot();
  assert.equal(stale.gpu.status,'timed out');assert.equal(stale.gpu.count,0);
  assert.equal(stale.gpu.meanMs,null);assert.equal(stale.gpu.p95Ms,null);
  assert.deepEqual(stale.presentation,original);assert.equal(f.info.autoReset,true);
  assert.match(renderMetricsText(f.metrics),/GPU commands timed out/);
  assert.deepEqual(f.state(),{current:reason==='foreign observer'?f.foreign:null,ended:1,deleted:1});
  assert.equal(f.owned.size,0);
  f.block(false);f.allocate(true);f.value(22000000);f.frame(7);
  assert.equal(f.metrics.snapshot().gpu.status,'measured');
  assert.equal(f.metrics.snapshot().gpu.count,1);assert.equal(f.metrics.snapshot().gpu.meanMs,22);
  f.metrics.dispose();assert.equal(f.owned.size,0);
});

test('freshness is measured from query submission, not a delayed result read',()=>{
  const f=fixture();f.ready(false);f.frame();f.block(true);f.frame(119);
  f.ready(true);f.frame(); // sequence 121, the last admissible read.
  assert.equal(f.metrics.snapshot().gpu.meanMs,12);
  f.frame();assert.equal(f.metrics.snapshot().gpu.count,0);
  assert.equal(f.metrics.snapshot().gpu.status,'timed out');
  f.metrics.dispose();assert.equal(f.state().current,f.foreign);
});

test('a newly completed query resets the window across a stale interval',()=>{
  const f=fixture();f.frame(2);f.allocate(false);f.frame(116); // sequence 118
  f.allocate(true);f.value(30000000);f.ready(false);f.frame(3); // submit at 121
  f.ready(true);f.frame(); // sequence 122, prior sample expired, fresh result available
  const now=f.metrics.snapshot().gpu;
  assert.equal(now.status,'measured');assert.equal(now.count,1);assert.equal(now.meanMs,30);
  f.metrics.dispose();
});

test('regular measurements preserve the rolling window and exact accounting',()=>{
  const f=fixture();for(let i=1;i<=60;i++){f.value(i*1000000);f.frame(6);}
  const {gpu,presentation}=f.metrics.snapshot();
  assert.deepEqual({count:gpu.count,meanMs:gpu.meanMs,p95Ms:gpu.p95Ms},{count:60,meanMs:30.5,p95Ms:57});
  assert.deepEqual(presentation,{renders:1,calls:7,triangles:42,points:0,lines:0});
  f.metrics.dispose();assert.equal(f.owned.size,0);
});
