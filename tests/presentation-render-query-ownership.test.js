// tests/presentation-render-query-ownership.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRenderMetrics} from '../src/render-metrics.js';

function fixture(){
  const owned=new Set(),foreign={foreign:true};
  let current=null,mode='normal',ends=0,deleted=0;
  const gl={CURRENT_QUERY:3,QUERY_RESULT_AVAILABLE:4,QUERY_RESULT:5,
    getExtension:name=>name==='EXT_disjoint_timer_query_webgl2'?{TIME_ELAPSED_EXT:1,GPU_DISJOINT_EXT:2}:null,
    isContextLost:()=>false,getParameter:()=>false,getQuery:()=>current,
    createQuery(){const q={};owned.add(q);return q;},
    beginQuery(_,q){
      if(mode==='foreign-on-begin'){current=foreign;throw Error('begin interrupted');}
      if(mode==='silent-refusal')return;
      current=q;
    },
    endQuery(){ends++;current=null;if(mode==='foreign-on-end'){current=foreign;throw Error('end interrupted');}},
    getQueryParameter(q,key){assert.ok(owned.has(q));return key===4?true:12000000;},
    deleteQuery(q){assert.ok(owned.delete(q));deleted++;}};
  const info={autoReset:true,render:{frame:0,calls:0,triangles:0,points:0,lines:0},
    reset(){Object.assign(this.render,{calls:0,triangles:0,points:0,lines:0});}};
  const metrics=createRenderMetrics({info,getContext:()=>gl});
  const draw=()=>{info.render.frame++;info.render.calls+=7;info.render.triangles+=42;};
  const frame=()=>{metrics.begin();draw();metrics.end();};
  return {metrics,info,foreign,owned,frame,draw,setMode:v=>{mode=v;},replace:()=>{current=foreign;},state:()=>({current,ends,deleted})};
}
function assertUnavailable(f,ends,current){
  assert.deepEqual(f.state(),{current,ends,deleted:1});
  assert.equal(f.owned.size,0);
  const {gpu,presentation}=f.metrics.snapshot();
  assert.equal(gpu.status,'unavailable');assert.equal(gpu.pending,0);assert.equal(gpu.count,0);
  assert.equal(gpu.meanMs,null);assert.equal(gpu.p95Ms,null);
  assert.deepEqual(presentation,{renders:1,calls:7,triangles:42,points:0,lines:0});
  assert.equal(f.info.autoReset,true);
}
test('failed begin cannot terminate a foreign timer',()=>{
  const f=fixture();f.setMode('foreign-on-begin');f.frame();assertUnavailable(f,0,f.foreign);f.metrics.dispose();
});
test('silent begin refusal cannot publish an elapsed sample',()=>{
  const f=fixture();f.setMode('silent-refusal');f.frame();assertUnavailable(f,0,null);f.metrics.dispose();
});
test('lost query ownership at presentation end preserves the foreign timer',()=>{
  const f=fixture();f.metrics.begin();f.replace();f.draw();f.metrics.end();assertUnavailable(f,0,f.foreign);f.metrics.dispose();
});
test('failed end cannot retry against a replacement foreign timer',()=>{
  const f=fixture();f.setMode('foreign-on-end');f.frame();assertUnavailable(f,1,f.foreign);f.metrics.dispose();
});
test('normal timing and workload remain identical',()=>{
  const f=fixture();f.frame();f.frame();assert.deepEqual(f.state(),{current:null,ends:1,deleted:1});
  assert.deepEqual(f.metrics.snapshot().gpu,{status:'measured',count:1,pending:0,meanMs:12,p95Ms:12,samplingEvery:6,scope:'presentation commands; excludes compositor and display'});
  assert.deepEqual(f.metrics.snapshot().presentation,{renders:1,calls:7,triangles:42,points:0,lines:0});f.metrics.dispose();
});
