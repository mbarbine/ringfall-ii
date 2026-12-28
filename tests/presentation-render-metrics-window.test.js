// tests/presentation-render-metrics-window.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRenderMetrics} from '../src/render-metrics.js';

function fixture(){
  let active=null,ns=0,ready=true,disjoint=false,lost=false,fault=false;
  const owned=new Set();
  const gl={CURRENT_QUERY:3,QUERY_RESULT_AVAILABLE:4,QUERY_RESULT:5,
    getExtension:name=>name==='EXT_disjoint_timer_query_webgl2'?{TIME_ELAPSED_EXT:1,GPU_DISJOINT_EXT:2}:null,
    isContextLost:()=>lost,getParameter:()=>disjoint,getQuery:()=>active,
    createQuery(){const q={};owned.add(q);return q;},beginQuery(_,q){active=q;},endQuery(){active=null;},
    getQueryParameter(q,key){assert.ok(owned.has(q));if(key===4)return ready;
      assert.equal(key,5);assert.ok(ready);if(fault)throw Error('result failure');return ns;},
    deleteQuery(q){assert.ok(owned.delete(q));}};
  const info={autoReset:true,render:{frame:0,calls:0,triangles:0,points:0,lines:0},
    reset(){Object.assign(this.render,{calls:0,triangles:0,points:0,lines:0});}};
  const metrics=createRenderMetrics({info,getContext:()=>gl});
  const frame=(calls=7)=>{metrics.begin();info.render.frame++;info.render.calls+=calls;metrics.end();};
  const sample=value=>{ns=value;for(let i=0;i<6;i++)frame();};
  return {metrics,frame,sample,owned,ready:v=>{ready=v;},disjoint:v=>{disjoint=v;},lost:v=>{lost=v;},fault:v=>{fault=v;}};
}

test('unchanged GPU window needs at most one percentile sort across repeated readouts',()=>{
  const f=fixture();for(let i=0;i<60;i++)f.sample((1+(i*17)%60)*1e6);
  const original=Array.prototype.sort;let sorts=0;const values=[];
  try{
    Array.prototype.sort=function(...args){sorts++;return original.apply(this,args);};
    for(let i=0;i<100;i++)values.push(f.metrics.snapshot());
  }finally{Array.prototype.sort=original;}
  assert.equal(values[0].gpu.count,60);assert.equal(values[0].gpu.meanMs,30.5);assert.equal(values[0].gpu.p95Ms,57);
  assert.ok(values.every(v=>JSON.stringify(v)===JSON.stringify(values[0])));
  assert.ok(sorts<=1,`unchanged window sorted ${sorts} times`);
  f.metrics.dispose();
});

test('full window replacement refreshes statistics even at the same sample count',()=>{
  const f=fixture();for(let i=1;i<=60;i++)f.sample(i*1e6);
  const old=f.metrics.snapshot();f.sample(100e6);const current=f.metrics.snapshot();
  assert.equal(old.gpu.count,60);assert.equal(old.gpu.meanMs,30.5);assert.equal(old.gpu.p95Ms,57);
  assert.equal(current.gpu.count,60);assert.equal(current.gpu.meanMs,32.15);assert.equal(current.gpu.p95Ms,58);
  current.gpu.meanMs=-100;assert.equal(f.metrics.snapshot().gpu.meanMs,32.15);
  f.metrics.dispose();
});

test('live draw counts and pending status are not frozen by cached statistics',()=>{
  const f=fixture();f.sample(20e6);const prior=f.metrics.snapshot();f.ready(false);f.frame(123);
  const now=f.metrics.snapshot();assert.equal(now.presentation.calls,123);assert.equal(prior.presentation.calls,7);
  assert.equal(now.gpu.pending,1);assert.equal(now.gpu.meanMs,20);f.metrics.dispose();
});

for(const [name,invalidate,status] of [
  ['disjoint',f=>{f.disjoint(true);f.frame();},'disjoint'],
  ['lost',f=>{f.lost(true);f.frame();},'context lost'],
  ['invalid result',f=>f.sample(NaN),'invalid result'],
  ['read failure',f=>{f.fault(true);f.sample(1e6);},'unavailable'],
  ['timeout',f=>{f.ready(false);for(let i=0;i<130;i++)f.frame();},'timed out'],
  ['dispose',f=>f.metrics.dispose(),'disabled']
])test(`${name} invalidates cached statistics`,()=>{
  const f=fixture();f.sample(20e6);assert.equal(f.metrics.snapshot().gpu.meanMs,20);
  invalidate(f);const g=f.metrics.snapshot().gpu;
  assert.equal(g.status,status);assert.equal(g.count,0);assert.equal(g.meanMs,null);assert.equal(g.p95Ms,null);
  f.metrics.dispose();assert.equal(f.owned.size,0);
});
