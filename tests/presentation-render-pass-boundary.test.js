// tests/presentation-render-pass-boundary.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRenderMetrics} from '../src/render-metrics.js';

function fixture(autoReset=true){
  const owned=new Set(),deleted=[],reads=[];
  let current=null,id=0,ns=12000000;
  const gl={CURRENT_QUERY:3,QUERY_RESULT_AVAILABLE:4,QUERY_RESULT:5,
    getExtension:name=>name==='EXT_disjoint_timer_query_webgl2'?{TIME_ELAPSED_EXT:1,GPU_DISJOINT_EXT:2}:null,
    isContextLost:()=>false,getParameter:()=>false,getQuery:()=>current,
    createQuery(){const query={id:++id,ns};owned.add(query);return query;},
    beginQuery(_,query){assert.equal(current,null);current=query;},
    endQuery(){assert.ok(owned.has(current));current=null;},
    getQueryParameter(query,key){assert.ok(owned.has(query));if(key===4)return true;
      assert.equal(key,5);reads.push(query.id);return query.ns;},
    deleteQuery(query){assert.ok(owned.delete(query));deleted.push(query.id);}};
  const info={autoReset,render:{frame:0,calls:0,triangles:0,points:0,lines:0},
    reset(){Object.assign(this.render,{calls:0,triangles:0,points:0,lines:0});}};
  const metrics=createRenderMetrics({info,getContext:()=>gl});
  const draw=(passes=1,succeeded=true)=>{metrics.begin();info.render.frame+=passes;
    if(passes>0){info.render.calls+=7;info.render.triangles+=42;}metrics.end(succeeded);};
  return {metrics,info,owned,deleted,reads,draw,value(v){ns=v;},active:()=>current};
}

test('a successful callback without a render pass retires the query without publishing workload or timing',()=>{
  const f=fixture();f.draw(0);
  assert.equal(f.metrics.snapshot().presentation,null);
  assert.equal(f.metrics.snapshot().gpu.pending,0);
  assert.deepEqual(f.deleted,[1]);assert.equal(f.active(),null);assert.equal(f.info.autoReset,true);
  f.draw();assert.equal(f.metrics.snapshot().gpu.count,0);assert.deepEqual(f.reads,[]);
  f.metrics.dispose();assert.equal(f.owned.size,0);
});

test('a regressed or malformed render counter is not a completed presentation',()=>{
  for(const counter of [-1,NaN,Infinity,0.5,Number.MAX_SAFE_INTEGER+1]){
    const f=fixture(false);f.metrics.begin();f.info.render.frame=counter;f.metrics.end(true);
    assert.equal(f.metrics.snapshot().presentation,null,`counter ${counter}`);
    assert.equal(f.metrics.snapshot().gpu.pending,0);assert.deepEqual(f.deleted,[1]);
    assert.equal(f.info.autoReset,false);f.metrics.dispose();assert.equal(f.owned.size,0);
  }
});

test('a no-pass interval cannot contaminate an earlier valid GPU window',()=>{
  const f=fixture();f.draw();f.draw();assert.equal(f.metrics.snapshot().gpu.meanMs,12);
  for(let i=0;i<4;i++)f.draw(); // sequence 6
  f.value(99000000);f.draw(0); // sequence 7 would sample an empty callback
  assert.equal(f.metrics.snapshot().presentation,null);
  f.draw();const {gpu}=f.metrics.snapshot();assert.equal(gpu.count,1);assert.equal(gpu.meanMs,12);
  assert.deepEqual(f.reads,[1]);assert.deepEqual(f.deleted,[1,2]);f.metrics.dispose();
});

test('real multipass renders and legitimate zero-duration GPU results remain exact',()=>{
  const f=fixture(false);f.value(0);f.draw(3);f.draw(2);
  const {gpu,presentation}=f.metrics.snapshot();
  assert.equal(gpu.status,'measured');assert.equal(gpu.count,1);assert.equal(gpu.meanMs,0);
  assert.deepEqual(presentation,{renders:2,calls:7,triangles:42,points:0,lines:0});
  assert.equal(f.info.autoReset,false);assert.equal(f.info.render.calls,14);f.metrics.dispose();
});

test('an explicitly failed callback still discards a submitted timer',()=>{
  const f=fixture();f.draw(1,false);assert.equal(f.metrics.snapshot().presentation,null);
  assert.equal(f.metrics.snapshot().gpu.pending,0);assert.deepEqual(f.deleted,[1]);
  f.draw();assert.deepEqual(f.reads,[]);assert.equal(f.metrics.snapshot().gpu.count,0);f.metrics.dispose();
});
